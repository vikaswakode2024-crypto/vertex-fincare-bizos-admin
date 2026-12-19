-- Add lender-product eligibility rules evaluation and immutable assessment snapshots.
begin;
alter table public.loan_eligibility_assessments add column if not exists loan_submission_id uuid references public.loan_lender_submissions(id) on delete restrict;
create index if not exists idx_loan_eligibility_assessments_submission on public.loan_eligibility_assessments(loan_submission_id) where loan_submission_id is not null;
create or replace function public.validate_loan_eligibility_assessment_link()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_customer uuid; v_service uuid; v_product uuid;
begin
  if new.loan_submission_id is not null then
    select a.customer_id,a.service_id,s.lender_product_id into v_customer,v_service,v_product
    from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id where s.id=new.loan_submission_id;
    if not found then raise exception 'Loan submission not found for eligibility assessment'; end if;
    if new.customer_id is distinct from v_customer or new.service_id is distinct from v_service then raise exception 'Eligibility assessment customer and service must match the loan application'; end if;
    if new.lender_product_id is distinct from v_product then raise exception 'Eligibility assessment product must match the lender submission product'; end if;
  end if;
  return new;
end; $$;
drop trigger if exists trg_validate_loan_eligibility_assessment_link on public.loan_eligibility_assessments;
create trigger trg_validate_loan_eligibility_assessment_link before insert or update of loan_submission_id,customer_id,service_id,lender_product_id on public.loan_eligibility_assessments for each row execute function public.validate_loan_eligibility_assessment_link();
create or replace function public.evaluate_lender_eligibility(p_submission_id uuid,p_notes text default null)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 v_customer uuid; v_service uuid; v_product uuid; v_applicant jsonb; v_rule record; v_actual jsonb; v_expected jsonb;
 v_matched boolean; v_any_failed boolean:=false; v_mandatory_failed boolean:=false; v_has_rules boolean:=false;
 v_snapshot jsonb:='[]'::jsonb; v_matched_rules jsonb:='[]'::jsonb; v_failed_rules jsonb:='[]'::jsonb;
 v_item jsonb; v_actual_num numeric; v_expected_num numeric; v_status text; v_assessment_id uuid;
begin
 if auth.uid() is null or not private.has_permission('loan_assessments.create') then raise exception 'Not authorized to run lender eligibility assessment'; end if;
 select a.customer_id,a.service_id,coalesce(a.form_data,'{}'::jsonb),s.lender_product_id into v_customer,v_service,v_applicant,v_product
 from public.loan_lender_submissions s join public.service_applications a on a.id=s.service_application_id where s.id=p_submission_id;
 if not found then raise exception 'Loan submission is unavailable or not accessible'; end if;
 if v_product is null then raise exception 'Select a lender product before running eligibility'; end if;
 for v_rule in select id,rule_code,rule_name,rule_category,field_key,operator,rule_value,is_mandatory from public.lender_eligibility_rules
  where lender_product_id=v_product and is_active=true and (effective_from is null or effective_from<=current_date) and (effective_to is null or effective_to>=current_date)
  order by rule_category,rule_code loop
  v_has_rules:=true; v_actual:=v_applicant->v_rule.field_key; v_expected:=v_rule.rule_value; v_matched:=false;
  case lower(v_rule.operator)
   when 'eq' then v_matched:=v_actual is not null and v_actual=v_expected;
   when 'equals' then v_matched:=v_actual is not null and v_actual=v_expected;
   when '=' then v_matched:=v_actual is not null and v_actual=v_expected;
   when 'neq' then v_matched:=v_actual is not null and v_actual is distinct from v_expected;
   when 'not_equals' then v_matched:=v_actual is not null and v_actual is distinct from v_expected;
   when '!=' then v_matched:=v_actual is not null and v_actual is distinct from v_expected;
   when 'exists' then v_matched:=v_actual is not null and v_actual<>'null'::jsonb;
   when 'not_exists' then v_matched:=v_actual is null or v_actual='null'::jsonb;
   when 'in' then v_matched:=v_actual is not null and jsonb_typeof(v_expected)='array' and v_expected @> jsonb_build_array(v_actual);
   when 'not_in' then v_matched:=v_actual is not null and jsonb_typeof(v_expected)='array' and not (v_expected @> jsonb_build_array(v_actual));
   when 'contains' then
    if v_actual is not null and jsonb_typeof(v_actual)='array' then v_matched:=v_actual @> jsonb_build_array(v_expected);
    elsif v_actual is not null and jsonb_typeof(v_actual)='string' and jsonb_typeof(v_expected)='string' then v_matched:=position(v_expected#>>'{}' in v_actual#>>'{}')>0; end if;
   when 'gt','greater_than','gte','greater_than_or_equal','lt','less_than','lte','less_than_or_equal' then
    begin
     if v_actual is not null and v_expected is not null then
      v_actual_num:=(v_actual#>>'{}')::numeric; v_expected_num:=(v_expected#>>'{}')::numeric;
      if lower(v_rule.operator) in ('gt','greater_than') then v_matched:=v_actual_num>v_expected_num;
      elsif lower(v_rule.operator) in ('gte','greater_than_or_equal') then v_matched:=v_actual_num>=v_expected_num;
      elsif lower(v_rule.operator) in ('lt','less_than') then v_matched:=v_actual_num<v_expected_num;
      else v_matched:=v_actual_num<=v_expected_num; end if;
     end if;
    exception when others then v_matched:=false; end;
   when 'between' then
    begin
     if v_actual is not null and jsonb_typeof(v_expected)='array' and jsonb_array_length(v_expected)=2 then
      v_actual_num:=(v_actual#>>'{}')::numeric; v_matched:=v_actual_num between (v_expected->>0)::numeric and (v_expected->>1)::numeric;
     end if;
    exception when others then v_matched:=false; end;
   else raise exception 'Unsupported eligibility operator: %',v_rule.operator;
  end case;
  v_item:=jsonb_build_object('rule_id',v_rule.id,'rule_code',v_rule.rule_code,'rule_name',v_rule.rule_name,'category',v_rule.rule_category,'field_key',v_rule.field_key,'operator',v_rule.operator,'expected',v_expected,'actual',v_actual,'mandatory',v_rule.is_mandatory,'matched',v_matched);
  v_snapshot:=v_snapshot||jsonb_build_array(v_item);
  if v_matched then v_matched_rules:=v_matched_rules||jsonb_build_array(v_item);
  else v_failed_rules:=v_failed_rules||jsonb_build_array(v_item); v_any_failed:=true; if v_rule.is_mandatory then v_mandatory_failed:=true; end if; end if;
 end loop;
 if not v_has_rules or (v_any_failed and not v_mandatory_failed) then v_status:='review_required';
 elsif v_mandatory_failed then v_status:='not_eligible'; else v_status:='eligible'; end if;
 insert into public.loan_eligibility_assessments(customer_id,service_id,lender_product_id,loan_submission_id,applicant_data,rules_snapshot,assessment_status,matched_rules,failed_rules,assessment_notes,assessed_by,assessed_at)
 values(v_customer,v_service,v_product,p_submission_id,v_applicant,v_snapshot,v_status,v_matched_rules,v_failed_rules,
  concat_ws(E'\n',nullif(p_notes,''),case when not v_has_rules then 'No active lender eligibility rules configured; manual review required.' else null end),auth.uid(),now())
 returning id into v_assessment_id;
 return v_assessment_id;
end; $$;
revoke all on function public.evaluate_lender_eligibility(uuid,text) from public,anon;
grant execute on function public.evaluate_lender_eligibility(uuid,text) to authenticated;
commit;