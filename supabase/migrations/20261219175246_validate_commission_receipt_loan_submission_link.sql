-- Ensure commission receipt and lender submission always refer to the same lead.
begin;
create or replace function public.validate_business_commission_loan_submission_link()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $$
declare v_submission_lead uuid;
begin
  if new.loan_submission_id is not null then
    select a.lead_id into v_submission_lead
    from public.loan_lender_submissions s
    join public.service_applications a on a.id=s.service_application_id
    where s.id=new.loan_submission_id;
    if v_submission_lead is null or v_submission_lead<>new.lead_id then
      raise exception 'Commission receipt lead must match the linked lender submission lead';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_validate_business_commission_loan_submission_link on public.business_commission_receipts;
create trigger trg_validate_business_commission_loan_submission_link
before insert or update of loan_submission_id,lead_id
on public.business_commission_receipts
for each row execute function public.validate_business_commission_loan_submission_link();
commit;