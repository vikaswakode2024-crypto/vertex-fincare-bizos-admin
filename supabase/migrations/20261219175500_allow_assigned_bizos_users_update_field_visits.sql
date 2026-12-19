-- A field visit assignee may update their assigned visit even when the lead is owned by another user.
begin;
drop policy if exists loan_field_visits_update_scope on public.loan_field_visits;
create policy loan_field_visits_update_scope on public.loan_field_visits
for update to authenticated
using (
  private.has_role('super_admin') or private.has_role('business_owner')
  or (
    (private.has_role('partner') or private.has_role('staff'))
    and assigned_to=(select auth.uid())
  )
)
with check (
  private.has_role('super_admin') or private.has_role('business_owner')
  or (
    (private.has_role('partner') or private.has_role('staff'))
    and assigned_to=(select auth.uid())
  )
);
commit;