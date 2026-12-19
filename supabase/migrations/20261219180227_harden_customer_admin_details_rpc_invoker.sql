-- Remove unnecessary SECURITY DEFINER elevation from customer details RPC.
begin;
create or replace function public.get_customer_admin_details(p_customer_id uuid)
returns table(
  id uuid,customer_code text,customer_type text,full_name text,mobile_number text,
  alternate_mobile text,email text,date_of_birth date,gender text,address_line text,
  city text,district text,state text,pincode text,preferred_language text,notes text,
  created_by uuid,is_active boolean,created_at timestamptz,updated_at timestamptz
)
language plpgsql
security invoker
set search_path=''
as $function$
begin
  if (select auth.uid()) is null
     or not (private.has_role('super_admin') or private.has_role('business_owner'))
     or not private.has_permission('customers.view_all') then
    raise exception 'Access denied';
  end if;
  return query
    select c.id,c.customer_code,c.customer_type,c.full_name,c.mobile_number,
      c.alternate_mobile,c.email,c.date_of_birth,c.gender,c.address_line,c.city,
      c.district,c.state,c.pincode,c.preferred_language,c.notes,c.created_by,
      c.is_active,c.created_at,c.updated_at
    from public.customers c where c.id=p_customer_id;
end;
$function$;
revoke all on function public.get_customer_admin_details(uuid) from public,anon;
grant execute on function public.get_customer_admin_details(uuid) to authenticated;
commit;