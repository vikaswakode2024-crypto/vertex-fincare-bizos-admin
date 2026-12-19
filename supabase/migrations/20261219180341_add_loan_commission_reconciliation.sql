-- Track expected lender commission separately from actual receipts and expose admin-only reconciliation.
begin;
alter table public.loan_lender_submissions
  add column if not exists expected_commission_amount numeric(14,2);
do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.loan_lender_submissions'::regclass and conname='loan_lender_submissions_expected_commission_nonnegative') then
    alter table public.loan_lender_submissions add constraint loan_lender_submissions_expected_commission_nonnegative
      check(expected_commission_amount is null or expected_commission_amount>=0);
  end if;
end $$;

create or replace function public.get_loan_commission_reconciliation(p_submission_id uuid)
returns table(
  loan_submission_id uuid,
  expected_commission_amount numeric,
  actual_received_amount numeric,
  variance_amount numeric,
  receipt_count bigint,
  reconciliation_status text
)
language plpgsql
security invoker
set search_path=''
as $function$
begin
  if (select auth.uid()) is null
     or not (private.has_role('super_admin') or private.has_role('business_owner')) then
    raise exception 'Only Super Admin and Business Owner can view business commission reconciliation';
  end if;
  return query
    select s.id,
      s.expected_commission_amount,
      coalesce(sum(r.gross_amount),0)::numeric,
      case when s.expected_commission_amount is null then null
           else (coalesce(sum(r.gross_amount),0)-s.expected_commission_amount)::numeric end,
      count(r.id),
      case
        when s.expected_commission_amount is null then 'expected_not_set'
        when coalesce(sum(r.gross_amount),0)=0 then 'not_received'
        when coalesce(sum(r.gross_amount),0)=s.expected_commission_amount then 'matched'
        when coalesce(sum(r.gross_amount),0)<s.expected_commission_amount then 'under_received'
        else 'over_received'
      end
    from public.loan_lender_submissions s
    left join public.business_commission_receipts r on r.loan_submission_id=s.id
    where s.id=p_submission_id
    group by s.id,s.expected_commission_amount;
end;
$function$;
revoke all on function public.get_loan_commission_reconciliation(uuid) from public,anon;
grant execute on function public.get_loan_commission_reconciliation(uuid) to authenticated;
commit;