-- Validate lender/product/service alignment and lender-specific amount/rate/tenure constraints.
begin;
create or replace function public.prepare_loan_lender_submission()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare
  v_service_id uuid;
  v_product record;
begin
  if tg_op='INSERT' then
    new.created_by:=coalesce(auth.uid(),new.created_by);
  else
    if new.created_by is distinct from old.created_by then raise exception 'Loan submission creator cannot be changed'; end if;
  end if;
  select service_id into v_service_id from public.service_applications where id=new.service_application_id;
  if v_service_id is null then raise exception 'Service application not found'; end if;
  if new.lender_product_id is not null then
    select lender_id,service_id,is_active,min_loan_amount,max_loan_amount,interest_rate_min,interest_rate_max,tenure_min_months,tenure_max_months
      into v_product from public.lender_loan_products where id=new.lender_product_id;
    if not found then raise exception 'Lender product not found'; end if;
    if v_product.lender_id<>new.lender_id then raise exception 'Selected lender product belongs to a different lender'; end if;
    if v_product.service_id<>v_service_id then raise exception 'Selected lender product does not match the service application'; end if;
    if not v_product.is_active then raise exception 'Selected lender product is inactive'; end if;
    if v_product.min_loan_amount is not null and new.requested_amount<v_product.min_loan_amount then raise exception 'Requested amount is below lender product minimum'; end if;
    if v_product.max_loan_amount is not null and new.requested_amount>v_product.max_loan_amount then raise exception 'Requested amount exceeds lender product maximum'; end if;
    if new.interest_rate is not null and v_product.interest_rate_min is not null and new.interest_rate<v_product.interest_rate_min then raise exception 'Interest rate is below lender product range'; end if;
    if new.interest_rate is not null and v_product.interest_rate_max is not null and new.interest_rate>v_product.interest_rate_max then raise exception 'Interest rate exceeds lender product range'; end if;
    if new.tenure_months is not null and v_product.tenure_min_months is not null and new.tenure_months<v_product.tenure_min_months then raise exception 'Tenure is below lender product minimum'; end if;
    if new.tenure_months is not null and v_product.tenure_max_months is not null and new.tenure_months>v_product.tenure_max_months then raise exception 'Tenure exceeds lender product maximum'; end if;
  end if;
  if new.pipeline_stage in ('approved','sanctioned','disbursed') and coalesce(new.approved_amount,0)<=0 then
    raise exception 'Approved amount must be recorded before approval, sanction or disbursement';
  end if;
  new.updated_by:=coalesce(auth.uid(),new.updated_by,new.created_by);
  new.updated_at:=now();
  if new.pipeline_stage='submitted_to_lender' and (tg_op='INSERT' or old.pipeline_stage is distinct from new.pipeline_stage) then new.submitted_at:=coalesce(new.submitted_at,now()); end if;
  if new.pipeline_stage in ('approved','sanctioned','rejected') and (tg_op='INSERT' or old.pipeline_stage is distinct from new.pipeline_stage) then new.decision_at:=coalesce(new.decision_at,now()); end if;
  if new.pipeline_stage='disbursed' and (tg_op='INSERT' or old.pipeline_stage is distinct from new.pipeline_stage) then new.disbursed_at:=coalesce(new.disbursed_at,now()); end if;
  return new;
end; $$;
commit;