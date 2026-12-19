-- Tighten field visit assignment and verification immutability.
begin;
create or replace function public.prepare_loan_verification_check()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then new.created_by:=coalesce(auth.uid(),new.created_by);
  else
    if new.created_by is distinct from old.created_by then raise exception 'Verification creator cannot be changed'; end if;
    if not (private.has_role('super_admin') or private.has_role('business_owner'))
       and (new.submission_id is distinct from old.submission_id or new.verification_type is distinct from old.verification_type or new.is_mandatory is distinct from old.is_mandatory) then
      raise exception 'Only administrators can change verification scope or mandatory status';
    end if;
  end if;
  new.updated_by:=coalesce(auth.uid(),new.updated_by,new.created_by); new.updated_at:=now();
  if new.verification_status in ('verified','rejected','waived') then
    new.checked_by:=coalesce(auth.uid(),new.checked_by,new.updated_by); new.checked_at:=coalesce(new.checked_at,now());
  else new.checked_by:=null; new.checked_at:=null; end if;
  return new;
end; $$;
create or replace function public.validate_loan_field_visit_link()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_submission_lead uuid;
begin
  if tg_op='UPDATE' then
    if new.created_by is distinct from old.created_by then raise exception 'Field visit creator cannot be changed'; end if;
    if not (private.has_role('super_admin') or private.has_role('business_owner'))
       and (new.lead_id is distinct from old.lead_id or new.submission_id is distinct from old.submission_id or new.assigned_to is distinct from old.assigned_to) then
      raise exception 'Only administrators can reassign or relink a field visit';
    end if;
  end if;
  if new.submission_id is not null then
    select a.lead_id into v_submission_lead from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id where s.id=new.submission_id;
    if v_submission_lead is null or v_submission_lead<>new.lead_id then raise exception 'Field visit lead must match the selected loan submission'; end if;
  end if;
  new.updated_at:=now();
  if new.visit_status='completed' then new.completed_at:=coalesce(new.completed_at,now()); end if;
  return new;
end; $$;
drop policy if exists loan_field_visits_select_scope on public.loan_field_visits;
create policy loan_field_visits_select_scope on public.loan_field_visits for select to authenticated using (
 private.has_role('super_admin') or private.has_role('business_owner') or
 ((private.has_role('partner') or private.has_role('staff')) and (assigned_to=(select auth.uid()) or exists(select 1 from public.leads l where l.id=loan_field_visits.lead_id and (l.created_by=(select auth.uid()) or l.assigned_to=(select auth.uid())))))
);
commit;