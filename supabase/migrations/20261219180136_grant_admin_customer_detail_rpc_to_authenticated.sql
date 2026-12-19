-- Expose the admin-only customer details RPC to authenticated sessions; its function body enforces admin permissions.
begin;
revoke all on function public.get_customer_admin_details(uuid) from public,anon;
grant execute on function public.get_customer_admin_details(uuid) to authenticated;
commit;