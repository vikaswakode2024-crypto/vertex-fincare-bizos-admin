-- Vertex FinCare BizOS: DSA + Loan Management Engine foundation
-- Safe additive migration. Existing customer, lead, application and revenue data is retained.
begin;
create table if not exists public.loan_lender_submissions (
  id uuid primary key default gen_random_uuid(),
  service_application_id uuid not null references public.service_applications(id) on delete restrict,
  lender_id uuid not null references public.lenders(id) on delete restrict,
  lender_product_id uuid references public.lender_loan_products(id) on delete restrict,
  lender_application_reference text,
  requested_amount numeric(14,2) not null check (requested_amount > 0),
  approved_amount numeric(14,2) check (approved_amount is null or approved_amount >= 0),
  interest_rate numeric(7,4) check (interest_rate is null or interest_rate between 0 and 100),
  tenure_months integer check (tenure_months is null or tenure_months > 0),
  pipeline_stage text not null default 'draft' check (pipeline_stage in ('draft','documents_pending','ready_for_submission','submitted_to_lender','lender_verification','field_verification','credit_assessment','approved','sanctioned','disbursed','rejected','on_hold','withdrawn')),
  status_note text, submitted_at timestamptz, decision_at timestamptz, disbursed_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_loan_lender_submissions_application on public.loan_lender_submissions(service_application_id);
create index if not exists idx_loan_lender_submissions_lender_stage on public.loan_lender_submissions(lender_id,pipeline_stage);
create index if not exists idx_loan_lender_submissions_product on public.loan_lender_submissions(lender_product_id);
create table if not exists public.loan_lender_stage_history (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.loan_lender_submissions(id) on delete restrict,
  previous_stage text, new_stage text not null,
  changed_by uuid not null references auth.users(id) on delete restrict,
  change_reason text, changed_at timestamptz not null default now()
);
create index if not exists idx_loan_lender_stage_history_submission on public.loan_lender_stage_history(submission_id,changed_at desc);
create table if not exists public.loan_verification_checks (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.loan_lender_submissions(id) on delete restrict,
  verification_type text not null check (verification_type in ('identity_kyc','address','income','employment','bank_statement','credit_bureau','property','vehicle','field_visit','other')),
  verification_status text not null default 'pending' check (verification_status in ('pending','in_progress','verified','rejected','waived')),
  is_mandatory boolean not null default true, review_notes text,
  checked_by uuid references auth.users(id) on delete restrict, checked_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_loan_verification_checks_submission on public.loan_verification_checks(submission_id,verification_status);
create table if not exists public.loan_verification_history (
  id uuid primary key default gen_random_uuid(),
  verification_check_id uuid not null references public.loan_verification_checks(id) on delete restrict,
  previous_status text, new_status text not null,
  changed_by uuid not null references auth.users(id) on delete restrict,
  change_reason text, changed_at timestamptz not null default now()
);
create index if not exists idx_loan_verification_history_check on public.loan_verification_history(verification_check_id,changed_at desc);
create table if not exists public.loan_field_visits (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  submission_id uuid references public.loan_lender_submissions(id) on delete restrict,
  assigned_to uuid not null references auth.users(id) on delete restrict,
  scheduled_at timestamptz not null,
  visit_type text not null default 'customer_visit' check (visit_type in ('customer_visit','property_verification','office_visit','document_collection','other')),
  visit_status text not null default 'scheduled' check (visit_status in ('scheduled','in_progress','completed','cancelled','missed')),
  visit_address text, visit_outcome text, visit_notes text, completed_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_loan_field_visits_assignee_date on public.loan_field_visits(assigned_to,scheduled_at);
create index if not exists idx_loan_field_visits_lead_date on public.loan_field_visits(lead_id,scheduled_at desc);
alter table public.business_commission_receipts add column if not exists loan_submission_id uuid references public.loan_lender_submissions(id) on delete restrict;
create index if not exists idx_business_commission_receipts_loan_submission on public.business_commission_receipts(loan_submission_id) where loan_submission_id is not null;

create or replace function public.prepare_loan_lender_submission() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then new.created_by:=coalesce(auth.uid(),new.created_by);
  elsif new.created_by is distinct from old.created_by then raise exception 'Loan submission creator cannot be changed'; end if;
  new.updated_by:=coalesce(auth.uid(),new.updated_by,new.created_by); new.updated_at:=now();
  if new.pipeline_stage='submitted_to_lender' and (tg_op='INSERT' or old.pipeline_stage is distinct from new.pipeline_stage) then new.submitted_at:=coalesce(new.submitted_at,now()); end if;
  if new.pipeline_stage in ('approved','sanctioned','rejected') and (tg_op='INSERT' or old.pipeline_stage is distinct from new.pipeline_stage) then new.decision_at:=coalesce(new.decision_at,now()); end if;
  if new.pipeline_stage='disbursed' and (tg_op='INSERT' or old.pipeline_stage is distinct from new.pipeline_stage) then new.disbursed_at:=coalesce(new.disbursed_at,now()); end if;
  return new;
end; $$;
create or replace function public.log_loan_lender_stage_change() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_actor uuid;
begin
  v_actor:=coalesce(auth.uid(),new.updated_by,new.created_by);
  if tg_op='INSERT' then
    insert into public.loan_lender_stage_history(submission_id,previous_stage,new_stage,changed_by,change_reason) values(new.id,null,new.pipeline_stage,v_actor,new.status_note);
  elsif old.pipeline_stage is distinct from new.pipeline_stage then
    insert into public.loan_lender_stage_history(submission_id,previous_stage,new_stage,changed_by,change_reason) values(new.id,old.pipeline_stage,new.pipeline_stage,v_actor,new.status_note);
  end if;
  return new;
end; $$;
create or replace function public.prepare_loan_verification_check() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then new.created_by:=coalesce(auth.uid(),new.created_by);
  elsif new.created_by is distinct from old.created_by then raise exception 'Verification creator cannot be changed'; end if;
  new.updated_by:=coalesce(auth.uid(),new.updated_by,new.created_by); new.updated_at:=now();
  if new.verification_status in ('verified','rejected','waived') then new.checked_by:=coalesce(auth.uid(),new.checked_by,new.updated_by); new.checked_at:=coalesce(new.checked_at,now());
  else new.checked_by:=null; new.checked_at:=null; end if;
  return new;
end; $$;
create or replace function public.log_loan_verification_change() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_actor uuid;
begin
  v_actor:=coalesce(auth.uid(),new.updated_by,new.created_by);
  if tg_op='INSERT' then
    insert into public.loan_verification_history(verification_check_id,previous_status,new_status,changed_by,change_reason) values(new.id,null,new.verification_status,v_actor,new.review_notes);
  elsif old.verification_status is distinct from new.verification_status then
    insert into public.loan_verification_history(verification_check_id,previous_status,new_status,changed_by,change_reason) values(new.id,old.verification_status,new.verification_status,v_actor,new.review_notes);
  end if;
  return new;
end; $$;
create or replace function public.validate_loan_field_visit_link() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_submission_lead uuid;
begin
  if new.submission_id is not null then
    select a.lead_id into v_submission_lead from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id where s.id=new.submission_id;
    if v_submission_lead is null or v_submission_lead<>new.lead_id then raise exception 'Field visit lead must match the selected loan submission'; end if;
  end if;
  new.updated_at:=now();
  if new.visit_status='completed' then new.completed_at:=coalesce(new.completed_at,now()); end if;
  return new;
end; $$;
drop trigger if exists trg_prepare_loan_lender_submission on public.loan_lender_submissions;
create trigger trg_prepare_loan_lender_submission before insert or update on public.loan_lender_submissions for each row execute function public.prepare_loan_lender_submission();
drop trigger if exists trg_log_loan_lender_stage_change on public.loan_lender_submissions;
create trigger trg_log_loan_lender_stage_change after insert or update of pipeline_stage on public.loan_lender_submissions for each row execute function public.log_loan_lender_stage_change();
drop trigger if exists trg_prepare_loan_verification_check on public.loan_verification_checks;
create trigger trg_prepare_loan_verification_check before insert or update on public.loan_verification_checks for each row execute function public.prepare_loan_verification_check();
drop trigger if exists trg_log_loan_verification_change on public.loan_verification_checks;
create trigger trg_log_loan_verification_change after insert or update of verification_status on public.loan_verification_checks for each row execute function public.log_loan_verification_change();
drop trigger if exists trg_validate_loan_field_visit_link on public.loan_field_visits;
create trigger trg_validate_loan_field_visit_link before insert or update on public.loan_field_visits for each row execute function public.validate_loan_field_visit_link();

alter table public.loan_lender_submissions enable row level security;
alter table public.loan_lender_stage_history enable row level security;
alter table public.loan_verification_checks enable row level security;
alter table public.loan_verification_history enable row level security;
alter table public.loan_field_visits enable row level security;

drop policy if exists loan_lender_submissions_select_scope on public.loan_lender_submissions;
create policy loan_lender_submissions_select_scope on public.loan_lender_submissions for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or
 ((private.has_role('partner') or private.has_role('staff')) and exists(select 1 from public.service_applications a join public.leads l on l.id=a.lead_id where a.id=loan_lender_submissions.service_application_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid()))))
);
drop policy if exists loan_lender_submissions_insert_scope on public.loan_lender_submissions;
create policy loan_lender_submissions_insert_scope on public.loan_lender_submissions for insert to authenticated with check (
 created_by=(select auth.uid()) and (private.has_role('super_admin') or private.has_role('business_owner') or
 ((private.has_role('partner') or private.has_role('staff')) and exists(select 1 from public.service_applications a join public.leads l on l.id=a.lead_id where a.id=loan_lender_submissions.service_application_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);
drop policy if exists loan_lender_submissions_update_scope on public.loan_lender_submissions;
create policy loan_lender_submissions_update_scope on public.loan_lender_submissions for update to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or
 ((private.has_role('partner') or private.has_role('staff')) and exists(select 1 from public.service_applications a join public.leads l on l.id=a.lead_id where a.id=loan_lender_submissions.service_application_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid()))))
) with check (
 updated_by=(select auth.uid()) and (private.has_role('super_admin') or private.has_role('business_owner') or
 ((private.has_role('partner') or private.has_role('staff')) and exists(select 1 from public.service_applications a join public.leads l on l.id=a.lead_id where a.id=loan_lender_submissions.service_application_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);

drop policy if exists loan_lender_stage_history_select_scope on public.loan_lender_stage_history;
create policy loan_lender_stage_history_select_scope on public.loan_lender_stage_history for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id join public.leads l on l.id=a.lead_id where s.id=loan_lender_stage_history.submission_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
);
drop policy if exists loan_lender_stage_history_insert_scope on public.loan_lender_stage_history;
create policy loan_lender_stage_history_insert_scope on public.loan_lender_stage_history for insert to authenticated with check (
 changed_by=(select auth.uid()) and exists(select 1 from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id join public.leads l on l.id=a.lead_id where s.id=loan_lender_stage_history.submission_id and (private.has_role('super_admin') or private.has_role('business_owner') or ((private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);

drop policy if exists loan_verification_checks_select_scope on public.loan_verification_checks;
create policy loan_verification_checks_select_scope on public.loan_verification_checks for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id join public.leads l on l.id=a.lead_id where s.id=loan_verification_checks.submission_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
);
drop policy if exists loan_verification_checks_insert_scope on public.loan_verification_checks;
create policy loan_verification_checks_insert_scope on public.loan_verification_checks for insert to authenticated with check (
 created_by=(select auth.uid()) and exists(select 1 from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id join public.leads l on l.id=a.lead_id where s.id=loan_verification_checks.submission_id and (private.has_role('super_admin') or private.has_role('business_owner') or ((private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);
drop policy if exists loan_verification_checks_update_scope on public.loan_verification_checks;
create policy loan_verification_checks_update_scope on public.loan_verification_checks for update to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id join public.leads l on l.id=a.lead_id where s.id=loan_verification_checks.submission_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
) with check (
 updated_by=(select auth.uid()) and exists(select 1 from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id join public.leads l on l.id=a.lead_id where s.id=loan_verification_checks.submission_id and (private.has_role('super_admin') or private.has_role('business_owner') or ((private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);

drop policy if exists loan_verification_history_select_scope on public.loan_verification_history;
create policy loan_verification_history_select_scope on public.loan_verification_history for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.loan_verification_checks c join public.loan_lender_submissions s on s.id=c.submission_id join public.service_applications a on a.id=s.service_application_id join public.leads l on l.id=a.lead_id where c.id=loan_verification_history.verification_check_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
);
drop policy if exists loan_verification_history_insert_scope on public.loan_verification_history;
create policy loan_verification_history_insert_scope on public.loan_verification_history for insert to authenticated with check (
 changed_by=(select auth.uid()) and exists(select 1 from public.loan_verification_checks c join public.loan_lender_submissions s on s.id=c.submission_id join public.service_applications a on a.id=s.service_application_id join public.leads l on l.id=a.lead_id where c.id=loan_verification_history.verification_check_id and (private.has_role('super_admin') or private.has_role('business_owner') or ((private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);

drop policy if exists loan_field_visits_select_scope on public.loan_field_visits;
create policy loan_field_visits_select_scope on public.loan_field_visits for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or assigned_to=(select auth.uid()) or ((private.has_role('partner') or private.has_role('staff')) and exists(select 1 from public.leads l where l.id=loan_field_visits.lead_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid()))))
);
drop policy if exists loan_field_visits_insert_scope on public.loan_field_visits;
create policy loan_field_visits_insert_scope on public.loan_field_visits for insert to authenticated with check (
 created_by=(select auth.uid()) and (private.has_role('super_admin') or private.has_role('business_owner') or (assigned_to=(select auth.uid()) and (private.has_role('partner') or private.has_role('staff')) and exists(select 1 from public.leads l where l.id=loan_field_visits.lead_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);
drop policy if exists loan_field_visits_update_scope on public.loan_field_visits;
create policy loan_field_visits_update_scope on public.loan_field_visits for update to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or (assigned_to=(select auth.uid()) and exists(select 1 from public.leads l where l.id=loan_field_visits.lead_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid()))))
) with check (
 private.has_role('super_admin') or private.has_role('business_owner') or (assigned_to=(select auth.uid()) and exists(select 1 from public.leads l where l.id=loan_field_visits.lead_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid()))))
);

drop policy if exists service_applications_select_scope on public.service_applications;
create policy service_applications_select_scope on public.service_applications for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.leads l where l.id=service_applications.lead_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
);
drop policy if exists service_applications_insert_scope on public.service_applications;
create policy service_applications_insert_scope on public.service_applications for insert to authenticated with check (
 created_by=(select auth.uid()) and (private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.leads l where l.id=service_applications.lead_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid()))))
);
drop policy if exists service_applications_update_scope on public.service_applications;
create policy service_applications_update_scope on public.service_applications for update to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.leads l where l.id=service_applications.lead_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())) and private.has_permission('leads.update'))
) with check (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.leads l where l.id=service_applications.lead_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())) and private.has_permission('leads.update'))
);

drop policy if exists application_documents_select_scope on public.application_documents;
create policy application_documents_select_scope on public.application_documents for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.service_applications a join public.leads l on l.id=a.lead_id where a.id=application_documents.application_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
);
drop policy if exists application_documents_insert_scope on public.application_documents;
create policy application_documents_insert_scope on public.application_documents for insert to authenticated with check (
 exists(select 1 from public.service_applications a join public.leads l on l.id=a.lead_id where a.id=application_documents.application_id and (private.has_role('super_admin') or private.has_role('business_owner') or ((private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);
drop policy if exists application_documents_update_scope on public.application_documents;
create policy application_documents_update_scope on public.application_documents for update to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.service_applications a join public.leads l on l.id=a.lead_id where a.id=application_documents.application_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())) and private.has_permission('leads.update'))
) with check (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.service_applications a join public.leads l on l.id=a.lead_id where a.id=application_documents.application_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())) and private.has_permission('leads.update'))
);

drop policy if exists lead_document_checklist_select_scope on public.lead_document_checklist;
create policy lead_document_checklist_select_scope on public.lead_document_checklist for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.leads l where l.id=lead_document_checklist.lead_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
);
drop policy if exists lead_assignment_history_select on public.lead_assignment_history;
create policy lead_assignment_history_select on public.lead_assignment_history for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.leads l where l.id=lead_assignment_history.lead_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
);
drop policy if exists lead_status_history_select on public.lead_status_history;
create policy lead_status_history_select on public.lead_status_history for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or exists(select 1 from public.leads l where l.id=lead_status_history.lead_id and (private.has_role('partner') or private.has_role('staff')) and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))
);
grant select,insert,update on public.loan_lender_submissions to authenticated;
grant select,insert on public.loan_lender_stage_history to authenticated;
grant select,insert,update on public.loan_verification_checks to authenticated;
grant select,insert on public.loan_verification_history to authenticated;
grant select,insert,update on public.loan_field_visits to authenticated;
commit;
