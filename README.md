# Vertex FinCare BizOS – React Admin

Responsive React + Vite admin portal using Supabase Auth and PostgreSQL.

## Local setup
1. Install Node.js 20.19+ or 22.12+.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set the Supabase URL and publishable key.
4. Run `npm run dev`.

## Supabase requirements
- RPC `crm_user_has_role(check_role text)` returning boolean for the signed-in user.
- Tables `crm_leads`, `service_categories`, `service_subcategories` with fields used by the app.
- RLS policies enforcing access to leads and financial data for all roles.
- Role keys: `super_admin`, `business_owner`, `partner`, `staff`.

Frontend role checks are presentation only. Supabase RLS must enforce all authorization. Never expose a service-role key in the browser. A publishable/anon key is suitable only with correct RLS.

## GitHub Pages
Add repository Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; set Pages source to GitHub Actions.

## Scope
Authentication, password reset email, role detection, responsive dashboard, CRM lead creation/list/search/status update, exact 10-digit mobile validation, uppercase customer names and lowercase email normalization. Other modules are planned and not yet operational.


Feature branch: `bizos-react-admin`. This branch runs build validation only; production Pages deployment remains restricted to `main`.
