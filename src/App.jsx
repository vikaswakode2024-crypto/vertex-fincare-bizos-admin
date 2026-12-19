import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const ROLE_LABELS = { super_admin: 'Super Admin', business_owner: 'Business Owner', partner: 'Business Partner', staff: 'Staff' };
const STATUSES = ['new', 'contacted', 'interested', 'not_interested', 'documents_pending', 'qualified', 'submitted', 'on_hold', 'converted', 'rejected', 'lost'];

export default function App() {
  const [session, setSession] = useState(null);
  const [role, setRole] = useState(null);
  const [page, setPage] = useState('Dashboard');
  const [busy, setBusy] = useState(false);
  const [booting, setBooting] = useState(true);
  const [notice, setNotice] = useState({ type: '', text: '' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [services, setServices] = useState([]);
  const [leads, setLeads] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [statusEdits, setStatusEdits] = useState({});
  const [updatingLeadId, setUpdatingLeadId] = useState(null);
  const [financeData, setFinanceData] = useState({ transactions: [], expenses: [], commissions: [], incentives: [], salaries: [] });
  const [financeLoading, setFinanceLoading] = useState(false);
  const [form, setForm] = useState({ customer_name: '', mobile_number: '', email: '', category_id: '', subcategory_id: '', service_id: '', lead_status: 'new', next_followup_at: '', lead_description: '' });

  const user = session?.user;
  const isAdmin = role === 'super_admin' || role === 'business_owner';

  useEffect(() => {
    if (!supabase) { setBooting(false); return; }
    let active = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!active) return;
      if (error) setNotice({ type: 'error', text: error.message });
      try { if (data.session) await authorize(data.session); }
      catch (e) { setNotice({ type: 'error', text: e.message }); }
      finally { if (active) setBooting(false); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      if (!active) return;
      if (!nextSession) { setSession(null); setRole(null); setLeads([]); setPage('Dashboard'); }
      else setSession(nextSession);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => { if (user && role) { loadLeads(); loadServiceMaster(); } }, [user?.id, role]);

  async function authorize(nextSession) {
    const checks = ['super_admin', 'business_owner', 'partner', 'staff'];
    let found = null;
    for (const candidate of checks) {
      const { data, error } = await supabase.rpc('crm_user_has_role', { check_role: candidate });
      if (error) throw new Error('Role verification failed: ' + error.message);
      if (data === true) { found = candidate; break; }
    }
    if (!found) {
      await supabase.auth.signOut();
      throw new Error('Access denied: no authorized BizOS role is assigned.');
    }
    setSession(nextSession);
    setRole(found);
    setPage('Dashboard');
  }

  async function login(event) {
    event.preventDefault();
    setBusy(true); setNotice({ type: '', text: '' });
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) throw error;
      await authorize(data.session);
    } catch (error) { setNotice({ type: 'error', text: error.message }); }
    finally { setBusy(false); }
  }

  async function sendPasswordReset() {
    if (!email.trim()) { setNotice({ type: 'error', text: 'Enter your registered email first.' }); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: window.location.origin + window.location.pathname });
      if (error) throw error;
      setResetEmailSent(true);
      setNotice({ type: 'success', text: 'If the account exists, a password reset link has been sent.' });
    } catch (error) { setNotice({ type: 'error', text: error.message }); }
    finally { setBusy(false); }
  }

  async function updateRecoveredPassword(event) {
    event.preventDefault();
    if (newPassword.length < 8) { setNotice({ type: 'error', text: 'Use at least 8 characters for the new password.' }); return; }
    if (newPassword !== confirmPassword) { setNotice({ type: 'error', text: 'Passwords do not match.' }); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setRecoveryMode(false); setNewPassword(''); setConfirmPassword(''); setPassword('');
      setNotice({ type: 'success', text: 'Password updated. You can now continue to your workspace.' });
      const { data } = await supabase.auth.getSession();
      if (data.session) await authorize(data.session);
    } catch (error) { setNotice({ type: 'error', text: error.message }); }
    finally { setBusy(false); }
  }

  async function loadServiceMaster() {
    const [cats, subs, svcs] = await Promise.all([
      supabase.from('service_categories').select('id,category_name,display_order,is_active').eq('is_active', true).order('display_order'),
      supabase.from('service_subcategories').select('id,category_id,subcategory_name,display_order,is_active').eq('is_active', true).order('display_order'),
      supabase.from('service_catalog').select('id,subcategory_id,service_name,service_code,service_charge,is_active').eq('is_active', true).order('service_name')
    ]);
    const error = cats.error || subs.error || svcs.error;
    if (error) { setNotice({ type: 'error', text: 'Service master could not load: ' + error.message }); return; }
    setCategories(cats.data || []); setSubcategories(subs.data || []); setServices(svcs.data || []);
  }

  async function loadLeads() {
    const { data, error } = await supabase.from('leads')
      .select('id,lead_code,customer_id,service_id,lead_title,lead_status,priority,created_by,assigned_to,next_followup_at,created_at')
      .order('created_at', { ascending: false });
    if (error) { setNotice({ type: 'error', text: 'Lead loading failed: ' + error.message }); return; }
    const customerIds = [...new Set((data || []).map(x => x.customer_id).filter(Boolean))];
    const serviceIds = [...new Set((data || []).map(x => x.service_id).filter(Boolean))];
    const [customersResult, servicesResult] = await Promise.all([
      customerIds.length ? supabase.from('customers').select('id,full_name,mobile_number,email').in('id', customerIds) : Promise.resolve({ data: [], error: null }),
      serviceIds.length ? supabase.from('service_catalog').select('id,service_name').in('id', serviceIds) : Promise.resolve({ data: [], error: null })
    ]);
    if (customersResult.error || servicesResult.error) {
      setNotice({ type: 'error', text: 'Lead details could not load: ' + (customersResult.error || servicesResult.error).message });
      return;
    }
    const customerMap = new Map((customersResult.data || []).map(x => [x.id, x]));
    const serviceMap = new Map((servicesResult.data || []).map(x => [x.id, x]));
    setLeads((data || []).map(x => ({ ...x, customer: customerMap.get(x.customer_id), service: serviceMap.get(x.service_id) })));
  }


  async function loadFinance() {
    setFinanceLoading(true);
    const requests = isAdmin
      ? [
          supabase.from('financial_transactions').select('id,transaction_type,category,amount,transaction_date,payment_status,description').order('transaction_date', { ascending: false }).limit(100),
          supabase.from('business_expenses').select('id,expense_category,description,amount,expense_date,payment_status').order('expense_date', { ascending: false }).limit(100),
          supabase.from('commission_records').select('id,user_id,lead_id,commission_amount,commission_status,earned_at,received_at,notes').order('created_at', { ascending: false }).limit(100),
          supabase.from('incentive_records').select('id,user_id,period_start,period_end,target_description,target_value,achieved_value,incentive_amount,incentive_status,earned_at,paid_at,notes').order('created_at', { ascending: false }).limit(100),
          supabase.from('salary_records').select('id,user_id,period_start,period_end,salary_amount,salary_status,paid_at,notes').order('created_at', { ascending: false }).limit(100)
        ]
      : role === 'partner'
      ? [
          supabase.from('financial_transactions').select('id,transaction_type,category,amount,transaction_date,payment_status,description').order('transaction_date', { ascending: false }).limit(100),
          Promise.resolve({ data: [], error: null }),
          supabase.from('commission_records').select('id,user_id,lead_id,commission_amount,commission_status,earned_at,received_at,notes').order('created_at', { ascending: false }).limit(100),
          supabase.from('incentive_records').select('id,user_id,period_start,period_end,target_description,target_value,achieved_value,incentive_amount,incentive_status,earned_at,paid_at,notes').order('created_at', { ascending: false }).limit(100),
          Promise.resolve({ data: [], error: null })
        ]
      : [
          supabase.from('financial_transactions').select('id,transaction_type,category,amount,transaction_date,payment_status,description').order('transaction_date', { ascending: false }).limit(100),
          Promise.resolve({ data: [], error: null }),
          Promise.resolve({ data: [], error: null }),
          supabase.from('incentive_records').select('id,user_id,period_start,period_end,target_description,target_value,achieved_value,incentive_amount,incentive_status,earned_at,paid_at,notes').order('created_at', { ascending: false }).limit(100),
          supabase.from('salary_records').select('id,user_id,period_start,period_end,salary_amount,salary_status,paid_at,notes').order('created_at', { ascending: false }).limit(100)
        ];
    const results = await Promise.all(requests);
    const firstError = results.find(x => x.error)?.error;
    if (firstError) setNotice({ type: 'error', text: 'Finance records could not load: ' + firstError.message });
    setFinanceData({ transactions: results[0].data || [], expenses: results[1].data || [], commissions: results[2].data || [], incentives: results[3].data || [], salaries: results[4].data || [] });
    setFinanceLoading(false);
  }

  async function saveLead(event) {
    event.preventDefault();
    if (!/^\d{10}$/.test(form.mobile_number)) {
      setNotice({ type: 'error', text: 'Mobile number must contain exactly 10 digits.' }); return;
    }
    if (!form.service_id) { setNotice({ type: 'error', text: 'Select a service.' }); return; }
    setBusy(true); setNotice({ type: '', text: '' });
    const { error } = await supabase.rpc('create_crm_lead', {
      p_customer_name: form.customer_name.trim().toUpperCase(),
      p_mobile_number: form.mobile_number,
      p_email: form.email.trim().toLowerCase() || null,
      p_service_id: form.service_id,
      p_lead_status: form.lead_status,
      p_next_followup_at: form.next_followup_at ? new Date(form.next_followup_at + 'T12:00:00').toISOString() : null,
      p_lead_description: form.lead_description.trim() || null
    });
    if (error) setNotice({ type: 'error', text: 'Lead not saved: ' + error.message });
    else {
      setNotice({ type: 'success', text: 'Customer and lead saved successfully.' });
      setForm({ customer_name: '', mobile_number: '', email: '', category_id: '', subcategory_id: '', service_id: '', lead_status: 'new', next_followup_at: '', lead_description: '' });
      await loadLeads();
    }
    setBusy(false);
  }

  async function updateStatus(lead) {
    const next = statusEdits[lead.id] || lead.lead_status;
    if (!STATUSES.includes(next)) { setNotice({ type: 'error', text: 'Invalid status.' }); return; }
    setUpdatingLeadId(lead.id);
    const { error } = await supabase.from('leads').update({ lead_status: next, updated_at: new Date().toISOString() }).eq('id', lead.id);
    if (error) setNotice({ type: 'error', text: 'Status update blocked: ' + error.message });
    else {
      setNotice({ type: 'success', text: 'Lead status updated.' });
      setStatusEdits(current => { const copy = { ...current }; delete copy[lead.id]; return copy; });
      await loadLeads();
    }
    setUpdatingLeadId(null);
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();
    if (error) setNotice({ type: 'error', text: error.message });
    setSession(null); setRole(null); setPassword('');
  }

  const visibleLeads = useMemo(() => leads.filter(lead => {
    const term = search.toLowerCase();
    const matches = (lead.customer?.full_name || '').toLowerCase().includes(term) || (lead.customer?.mobile_number || '').includes(term) || (lead.lead_code || '').toLowerCase().includes(term);
    return matches && (statusFilter === 'all' || lead.lead_status === statusFilter);
  }), [leads, search, statusFilter]);

  if (!supabase) return <main className="login-wrap"><section className="login"><Brand /><h1>Configuration required</h1><p>Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in GitHub Actions repository variables.</p></section></main>;
  if (booting) return <main className="login-wrap"><div className="loading">Loading secure workspace…</div></main>;

  if (recoveryMode && user) return (
    <main className="login-wrap"><form className="login" onSubmit={updateRecoveredPassword}>
      <Brand /><span className="eyebrow">ACCOUNT RECOVERY</span><h1>Set a new password.</h1>
      <p>Choose a new password for your Vertex FinCare account.</p>
      <label>New password<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={8} autoComplete="new-password" required /></label>
      <label>Confirm new password<input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} minLength={8} autoComplete="new-password" required /></label>
      <button disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button><Notice notice={notice} />
    </form></main>
  );

  if (!user) return (
    <main className="login-wrap"><form className="login" onSubmit={login}>
      <Brand /><span className="eyebrow">SECURE ADMIN PORTAL</span><h1>Welcome back.</h1>
      <p>Sign in to your Vertex FinCare workspace.</p>
      <label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required /></label>
      <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /></label>
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'}</button>
      <button type="button" className="link" disabled={busy} onClick={sendPasswordReset}>Forgot password?</button>
      {resetEmailSent && <small className="hint">Check your registered email for the reset link.</small>}
      <Notice notice={notice} />
      <p className="fineprint">Database Row Level Security is the final authority for data access.</p>
    </form></main>
  );

  const adminModules = isAdmin ? ['Company Finance', 'Business Reports', 'Team & Access'] : ['My Earnings', 'My Reports'];
  return <div className="shell">
    <aside><Brand /><small className="side-label">WORKSPACE</small>
      <button className={page === 'Dashboard' ? 'active' : ''} onClick={() => setPage('Dashboard')}>▦　Dashboard</button>
      <button className={page === 'CRM & Leads' ? 'active' : ''} onClick={() => setPage('CRM & Leads')}>♙　CRM & Leads</button>
      <button className={page === 'Finance' ? 'active' : ''} onClick={() => { setPage('Finance'); loadFinance(); }}>₹　Finance</button>
      <small className="side-label">OPERATIONS</small>
      {['Loan Management', 'Insurance', 'Banking BC', 'Government Schemes', 'Tasks & Follow-ups', 'Documents', ...adminModules].map(x => <div className="disabled" key={x}>{x}<em>Planned</em></div>)}
      <footer><b>{ROLE_LABELS[role]}</b><small>{user.email}</small><button className="signout" onClick={logout}>Sign out</button></footer>
    </aside>
    <main><header><span>VERTEX FINCARE / {page}</span><span className="secure">● Secure session</span></header>
      <section className="content"><Notice notice={notice} />
        {page === 'Dashboard' ? <><div className="hero"><span className="eyebrow">CONTROL CENTER</span><h1>Business at a glance.</h1><p>Welcome to your Vertex FinCare workspace.</p><b className="role">{ROLE_LABELS[role]}</b></div>
          <div className="metrics"><Metric title="Visible CRM leads" value={leads.length} /><Metric title="New leads" value={leads.filter(x => x.lead_status === 'new').length} /><Metric title="Follow-ups" value={leads.filter(x => x.next_followup_at && new Date(x.next_followup_at) >= new Date()).length} /><Metric title="Converted" value={leads.filter(x => x.lead_status === 'converted').length} /></div>
          <h2>Business modules</h2><div className="modules"><button onClick={() => setPage('CRM & Leads')}><b>♙　CRM & Leads</b><small>Customer records and follow-ups</small><em>Open module →</em></button>{['Loan Management', 'Insurance', 'Banking BC', 'Government Schemes', 'Tasks & Follow-ups', 'Documents', ...adminModules].map(x => <div key={x}><b>{x}</b><small>Workflow setup pending</small><em>Coming next</em></div>)}</div>
        </> : page === 'Finance' ? <>
          <div className="heading"><div><span className="eyebrow">FINANCIAL VISIBILITY</span><h1>{isAdmin ? 'Company Finance' : 'My Earnings'}</h1></div><button className="secondary" onClick={loadFinance}>Refresh</button></div>
          <p className="muted">{isAdmin ? 'Business-wide financial records. Access is still enforced by database Row Level Security.' : 'Only financial records permitted for your own account are displayed.'}</p>
          {financeLoading ? <p className="empty">Loading financial records…</p> : <>
            <div className="metrics"><Metric title="Transactions" value={financeData.transactions.length} /><Metric title={isAdmin ? 'Business expenses' : 'My commissions'} value={isAdmin ? financeData.expenses.length : financeData.commissions.length} /><Metric title="Incentive records" value={financeData.incentives.length} /><Metric title={isAdmin ? 'Salary records' : 'My salary records'} value={financeData.salaries.length} /></div>
            {isAdmin && <section className="card"><h2>Business expenses</h2>{financeData.expenses.map(x => <article className="lead" key={x.id}><b>{x.expense_category} · ₹{Number(x.amount).toLocaleString('en-IN')}</b><p>{x.description}</p><small>{x.expense_date} · {x.payment_status}</small></article>)}{!financeData.expenses.length && <p className="empty">No expense records available.</p>}</section>}
            {financeData.transactions.length > 0 && <section className="card"><h2>{isAdmin ? 'Business transactions' : 'My transactions'}</h2>{financeData.transactions.map(x => <article className="lead" key={x.id}><b>{x.category} · ₹{Number(x.amount).toLocaleString('en-IN')}</b><p>{x.description || x.transaction_type}</p><small>{x.transaction_date} · {x.payment_status}</small></article>)}</section>}
            {financeData.commissions.length > 0 && <section className="card"><h2>{isAdmin ? 'Commission register' : 'My commissions'}</h2>{financeData.commissions.map(x => <article className="lead" key={x.id}><b>₹{Number(x.commission_amount).toLocaleString('en-IN')} · {x.commission_status}</b><p>{x.notes || 'Commission record'}</p><small>Earned: {x.earned_at ? new Date(x.earned_at).toLocaleDateString() : '—'} · Received: {x.received_at ? new Date(x.received_at).toLocaleDateString() : 'Pending'}</small></article>)}</section>}
            {financeData.incentives.length > 0 && <section className="card"><h2>Incentives</h2>{financeData.incentives.map(x => <article className="lead" key={x.id}><b>₹{Number(x.incentive_amount).toLocaleString('en-IN')} · {x.incentive_status}</b><p>{x.target_description || 'Incentive'}</p><small>{x.period_start} to {x.period_end} · Paid: {x.paid_at ? new Date(x.paid_at).toLocaleDateString() : 'Pending'}</small></article>)}</section>}
            {financeData.salaries.length > 0 && <section className="card"><h2>{isAdmin ? 'Salary register' : 'My salary records'}</h2>{financeData.salaries.map(x => <article className="lead" key={x.id}><b>₹{Number(x.salary_amount).toLocaleString('en-IN')} · {x.salary_status}</b><p>{x.notes || 'Salary record'}</p><small>{x.period_start} to {x.period_end} · Paid: {x.paid_at ? new Date(x.paid_at).toLocaleDateString() : 'Pending'}</small></article>)}</section>}
            {!financeData.transactions.length && !financeData.expenses.length && !financeData.commissions.length && !financeData.incentives.length && !financeData.salaries.length && <p className="empty">No financial records are visible for this account yet.</p>}
          </>}
        </> : <><div className="heading"><div><span className="eyebrow">CUSTOMER MANAGEMENT</span><h1>CRM & Leads</h1></div><button className="secondary" onClick={() => setPage('Dashboard')}>← Dashboard</button></div>
          <div className="crm"><form className="card" onSubmit={saveLead}><h2>Add a lead</h2>
            <label>Customer name *<input value={form.customer_name} onChange={e => setForm({ ...form, customer_name: e.target.value })} maxLength="120" required /></label>
            <label>Mobile number *<input value={form.mobile_number} onChange={e => setForm({ ...form, mobile_number: e.target.value.replace(/\D/g, '').slice(0, 10) })} inputMode="numeric" maxLength="10" placeholder="10-digit mobile" required /></label>
            <label>Email<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
            <label>Service category *<select value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value, subcategory_id: '', service_id: '' })} required><option value="">Select category</option>{categories.map(x => <option key={x.id} value={x.id}>{x.category_name}</option>)}</select></label>
            <label>Service subcategory *<select value={form.subcategory_id} onChange={e => setForm({ ...form, subcategory_id: e.target.value, service_id: '' })} required disabled={!form.category_id}><option value="">Select subcategory</option>{subcategories.filter(x => x.category_id === form.category_id).map(x => <option key={x.id} value={x.id}>{x.subcategory_name}</option>)}</select></label>
            <label>Service *<select value={form.service_id} onChange={e => setForm({ ...form, service_id: e.target.value })} required disabled={!form.subcategory_id}><option value="">Select service</option>{services.filter(x => x.subcategory_id === form.subcategory_id).map(x => <option key={x.id} value={x.id}>{x.service_name}</option>)}</select></label>
            <label>Lead status<select value={form.lead_status} onChange={e => setForm({ ...form, lead_status: e.target.value })}>{STATUSES.map(x => <option key={x} value={x}>{x.replaceAll('_', ' ')}</option>)}</select></label>
            <label>Next follow-up<input type="date" value={form.next_followup_at} onChange={e => setForm({ ...form, next_followup_at: e.target.value })} /></label>
            <label>Notes<textarea rows="3" value={form.lead_description} onChange={e => setForm({ ...form, lead_description: e.target.value })} /></label>
            <button disabled={busy}>{busy ? 'Saving…' : 'Save customer lead'}</button>
          </form>
          <section className="card"><div className="heading"><h2>Lead register</h2><button className="secondary" onClick={loadLeads}>Refresh</button></div>
            <div className="filters"><input placeholder="Search name, mobile or lead code" value={search} onChange={e => setSearch(e.target.value)} /><select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="all">All statuses</option>{STATUSES.map(x => <option key={x} value={x}>{x.replace('_', ' ')}</option>)}</select></div>
            {visibleLeads.map(lead => <article className="lead" key={lead.id}><div className="heading"><b>{lead.customer?.full_name || 'Customer details restricted'}</b><span className="role">{lead.lead_status}</span></div><p>{lead.customer?.mobile_number || '—'} · {lead.service?.service_name || lead.lead_title || 'Service not set'}</p><small>Follow-up: {lead.next_followup_at ? new Date(lead.next_followup_at).toLocaleDateString() : 'Not scheduled'}</small><div className="status-actions"><select aria-label="Change lead status" value={statusEdits[lead.id] || lead.lead_status} onChange={e => setStatusEdits(current => ({ ...current, [lead.id]: e.target.value }))}>{STATUSES.map(x => <option key={x} value={x}>{x.replaceAll('_', ' ')}</option>)}</select><button className="small" disabled={updatingLeadId === lead.id || (statusEdits[lead.id] || lead.lead_status) === lead.lead_status} onClick={() => updateStatus(lead)}>{updatingLeadId === lead.id ? 'Saving…' : 'Save status'}</button></div></article>)}
            {!visibleLeads.length && <p className="empty">No leads found for this view.</p>}
          </section></div>
        </>}
      </section>
    </main>
  </div>;
}

function Brand() { return <div className="brand"><img src="/vertex-fincare-logo.svg" alt="Vertex FinCare" /><span className="brand-caption">Business Operating System</span></div>; }
function Notice({ notice }) { return notice.text ? <div className={'notice ' + notice.type}>{notice.text}</div> : null; }
function Metric({ title, value }) { return <div className="metric"><small>{title}</small><b>{value}</b></div>; }
