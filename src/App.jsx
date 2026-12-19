import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import LoanManagement from './LoanManagement.jsx';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const THEME_PRESETS = [
  { id: 'navy-orange', name: 'Classic Navy & Orange', primary: '#102747', accent: '#f28c28', background: '#f4f6fa', surface: '#ffffff', text: '#172235' },
  { id: 'royal-gold', name: 'Royal Blue & Gold', primary: '#172554', accent: '#d4a72c', background: '#f5f6fb', surface: '#ffffff', text: '#172235' },
  { id: 'emerald', name: 'Emerald & Mint', primary: '#064e3b', accent: '#10b981', background: '#f1f7f4', surface: '#ffffff', text: '#15352b' },
  { id: 'burgundy', name: 'Burgundy & Rose', primary: '#641b35', accent: '#d9778b', background: '#fbf4f6', surface: '#ffffff', text: '#321c25' },
  { id: 'charcoal', name: 'Charcoal & Cyan', primary: '#202b36', accent: '#06b6d4', background: '#f2f5f7', surface: '#ffffff', text: '#1c2730' },
  { id: 'purple', name: 'Purple & Lavender', primary: '#4c1d95', accent: '#a78bfa', background: '#f6f3fb', surface: '#ffffff', text: '#25183d' },
];
const DEFAULT_THEME = THEME_PRESETS[0];

const ROLE_LABELS = { super_admin: 'Super Admin', business_owner: 'Business Owner', partner: 'Business Partner', staff: 'Staff' };
const STATUSES = ['new', 'contacted', 'interested', 'not_interested', 'documents_pending', 'qualified', 'submitted', 'on_hold', 'converted', 'rejected', 'lost'];

export default function App() {
  const [session, setSession] = useState(null);
  const [role, setRole] = useState(null);
  const [page, setPage] = useState('Dashboard');
  const [theme, setTheme] = useState(() => { try { return { ...DEFAULT_THEME, ...JSON.parse(localStorage.getItem('vertex-bizos-theme') || '{}') }; } catch { return DEFAULT_THEME; } });
  const [showThemeSettings, setShowThemeSettings] = useState(false);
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
  const [subcategoryServices, setSubcategoryServices] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(false);
  const [serviceFields, setServiceFields] = useState([]);
  const [serviceDocuments, setServiceDocuments] = useState([]);
  const [serviceAnswers, setServiceAnswers] = useState({});
  const [checkedDocuments, setCheckedDocuments] = useState({});
  const [leads, setLeads] = useState([]);
  const [applications, setApplications] = useState([]);
  const [applicationLoading, setApplicationLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [statusFilterOpen, setStatusFilterOpen] = useState(false);
  const [statusEdits, setStatusEdits] = useState({});
  const [updatingLeadId, setUpdatingLeadId] = useState(null);
  const [historyLead, setHistoryLead] = useState(null);
  const [leadHistory, setLeadHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [customerProfile, setCustomerProfile] = useState(null);
  const [customerProfileVehicles, setCustomerProfileVehicles] = useState([]);
  const [customerProfileLoading, setCustomerProfileLoading] = useState(false);
  const [revealedCustomerPan, setRevealedCustomerPan] = useState('');
  const [panRevealBusy, setPanRevealBusy] = useState(false);
  const [customerMatches, setCustomerMatches] = useState([]);
  const [selectedExistingCustomerId, setSelectedExistingCustomerId] = useState('');
  const [assignmentOptions, setAssignmentOptions] = useState([]);
  const [assignmentTarget, setAssignmentTarget] = useState({});
  const [assignmentReason, setAssignmentReason] = useState({});
  const [assigningLeadId, setAssigningLeadId] = useState(null);
  const [teams, setTeams] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamDirectory, setTeamDirectory] = useState([]);
  const [teamName, setTeamName] = useState('Vertex FinCare');
  const [teamDescription, setTeamDescription] = useState('Core business team');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [selectedTeamUserId, setSelectedTeamUserId] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskForm, setTaskForm] = useState({title:'',description:'',lead_id:'',assigned_to:'',priority:'normal',due_date:''});
  const [financeData, setFinanceData] = useState({ transactions: [], expenses: [], commissions: [], incentives: [], salaries: [] });
  const [financeLoading, setFinanceLoading] = useState(false);
  const [expenseBusy, setExpenseBusy] = useState(false);
  const [expenseEntry, setExpenseEntry] = useState({expense_category:'Office',description:'',amount:'',expense_date:new Date().toISOString().slice(0,10),payment_status:'pending'});
  const [revenueUsers, setRevenueUsers] = useState([]);
  const [staffTargets, setStaffTargets] = useState([]);
  const [commissionReceipts, setCommissionReceipts] = useState([]);
  const [businessExpenses, setBusinessExpenses] = useState([]);
  const [expenseLinks, setExpenseLinks] = useState([]);
  const [expenseForm, setExpenseForm] = useState({ receipt_id: '', business_expense_id: '', allocated_amount: '' });
  const [targetForm, setTargetForm] = useState({ staff_user_id: '', target_received_commission: '', period_start: new Date().toISOString().slice(0, 7) + '-01', period_end: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10) });
  const [receiptForm, setReceiptForm] = useState({ lead_id: '', gross_amount: '', received_at: new Date().toISOString().slice(0, 10), generator_user_id: '', converter_user_id: '', receipt_reference: '', notes: '' });
  const [revenueBusy, setRevenueBusy] = useState(false);
  const [form, setForm] = useState({ first_name: '', middle_name: '', last_name: '', customer_name: '', mobile_number: '', mother_name: '', pan_number: '', email: '', state_code: '', state_name: '', district_code: '', district_name: '', taluka_code: '', taluka_name: '', pincode: '', post_office: '', category_id: '', subcategory_id: '', service_id: '', lead_status: 'new', next_followup_at: '', lead_description: '' });
  const [indiaStates, setIndiaStates] = useState([]);
  const [indiaDistricts, setIndiaDistricts] = useState([]);
  const [indiaTalukas, setIndiaTalukas] = useState([]);
  const [postOffices, setPostOffices] = useState([]);
  const [locationLoading, setLocationLoading] = useState(false);
  const [savedLeadSummary, setSavedLeadSummary] = useState(null);

  useEffect(() => { localStorage.setItem('vertex-bizos-theme', JSON.stringify(theme)); }, [theme]);
  useEffect(() => { fetch('https://india-lgd-index-api.vercel.app/v1/states').then(r => { if(!r.ok) throw new Error('States unavailable'); return r.json(); }).then(j => setIndiaStates(j.data || [])).catch(() => setNotice({type:'error',text:'India location list could not load. Please refresh and retry.'})); }, []);
  useEffect(() => { if(!form.state_code){setIndiaDistricts([]);setIndiaTalukas([]);return;} fetch('https://india-lgd-index-api.vercel.app/v1/districts?state='+encodeURIComponent(form.state_code)).then(r=>r.json()).then(j=>setIndiaDistricts(j.data||[])).catch(()=>setNotice({type:'error',text:'District list could not load.'})); }, [form.state_code]);
  useEffect(() => { if(!form.district_code){setIndiaTalukas([]);return;} fetch('https://india-lgd-index-api.vercel.app/v1/subdistricts?district='+encodeURIComponent(form.district_code)).then(r=>r.json()).then(j=>setIndiaTalukas(j.data||[])).catch(()=>setNotice({type:'error',text:'Taluka list could not load.'})); }, [form.district_code]);
  useEffect(() => { if(!/^\d{6}$/.test(form.pincode)){setPostOffices([]);return;} let active=true; setLocationLoading(true); fetch('https://api.postalpincode.in/pincode/'+form.pincode).then(r=>r.json()).then(j=>{if(!active)return;const offices=j?.[0]?.Status==='Success'?(j[0].PostOffice||[]):[];setPostOffices(offices);if(!offices.length)setNotice({type:'error',text:'No post office found for this PIN code.'});}).catch(()=>{if(active)setNotice({type:'error',text:'PIN code lookup failed. Check internet and retry.'});}).finally(()=>{if(active)setLocationLoading(false);}); return()=>{active=false;}; }, [form.pincode]);

  function selectTheme(preset) { setTheme({ ...preset }); }
  function updateThemeColor(key, value) { setTheme(current => ({ ...current, [key]: value, id: 'custom', name: 'My Custom Theme' })); }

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

  useEffect(() => { if (user && role) { loadLeads(); loadServiceMaster(); if (isAdmin) loadAssignmentOptions(); } }, [user?.id, role]);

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
    setSavedLeadSummary(null);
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
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: 'https://vertex-fincare-bizos-preview-git-bi-249386-vikaswakode2024-1877.vercel.app/' });
      if (error) throw error;
      setResetEmailSent(true);
      setNotice({ type: 'success', text: 'If the account exists, a password reset link has been sent.' });
    } catch (error) { setNotice({ type: 'error', text: error.message }); }
    finally { setBusy(false); }
  }

  async function updateRecoveredPassword(event) {
    event.preventDefault();
    if (newPassword.length < 6) { setNotice({ type: 'error', text: 'Use at least 6 characters for the new password.' }); return; }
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
      supabase.from('service_catalog').select('id,subcategory_id,service_name,service_code,service_charge,workflow_type,is_active').eq('is_active', true).order('service_name')
    ]);
    const error = cats.error || subs.error || svcs.error;
    if (error) { setNotice({ type: 'error', text: 'Service master could not load: ' + error.message }); return; }
    setCategories(cats.data || []); setSubcategories(subs.data || []); setServices(svcs.data || []);
  }

  async function loadSelectedServiceDetails(serviceId) {
    setServiceFields([]); setServiceDocuments([]); setServiceAnswers({}); setCheckedDocuments({}); setCustomerMatches([]); setSelectedExistingCustomerId('');
    if (!serviceId) return;
    const [fields, docs] = await Promise.all([
      supabase.from('service_fields').select('id,field_key,field_label,field_type,options,is_required,display_order').eq('service_id', serviceId).eq('is_active', true).order('display_order'),
      supabase.from('service_document_rules').select('id,document_name,description,is_mandatory,display_order').eq('service_id', serviceId).order('display_order')
    ]);
    if (fields.error || docs.error) { setNotice({ type: 'error', text: 'Service form could not load: ' + (fields.error || docs.error).message }); return; }
    setServiceFields(fields.data || []); setServiceDocuments(docs.data || []);
  }

  async function startService(service) {
    const subcategory = subcategories.find(x => x.id === service.subcategory_id);
    if (!subcategory) { setNotice({type:'error',text:'This service is not linked to an active subcategory.'}); return; }
    setForm(current => ({...current,category_id:subcategory.category_id,subcategory_id:subcategory.id,service_id:service.id}));
    setSubcategoryServices(services.filter(x => x.subcategory_id === subcategory.id));
    setPage('CRM & Leads');
    await loadSelectedServiceDetails(service.id);
    window.scrollTo({top:0,behavior:'smooth'});
  }

  async function loadApplications() {
    setApplicationLoading(true);
    const { data, error } = await supabase.from('service_applications').select('id,application_code,lead_id,customer_id,service_id,application_status,created_at,notes').order('created_at',{ascending:false}).limit(200);
    if (error) setNotice({type:'error',text:'Applications could not load: '+error.message});
    else {
      const rows = data || [];
      const ids = rows.map(x=>x.id);
      const customerIds = [...new Set(rows.map(x=>x.customer_id).filter(Boolean))];
      const serviceIds = [...new Set(rows.map(x=>x.service_id).filter(Boolean))];
      const [docs, customersResult, servicesResult] = await Promise.all([
        ids.length ? supabase.from('application_documents').select('id,application_id,document_name,is_mandatory,document_status').in('application_id',ids) : Promise.resolve({data:[],error:null}),
        customerIds.length ? supabase.from('customers').select('id,customer_code,full_name,mobile_number').in('id',customerIds) : Promise.resolve({data:[],error:null}),
        serviceIds.length ? supabase.from('service_catalog').select('id,service_name').in('id',serviceIds) : Promise.resolve({data:[],error:null})
      ]);
      const detailError = docs.error || customersResult.error || servicesResult.error;
      if(detailError) setNotice({type:'error',text:'Application details could not load: '+detailError.message});
      const grouped=new Map(); (docs.data||[]).forEach(d=>{const a=grouped.get(d.application_id)||[];a.push(d);grouped.set(d.application_id,a);});
      const customerMap = new Map((customersResult.data||[]).map(x=>[x.id,x]));
      const serviceMap = new Map((servicesResult.data||[]).map(x=>[x.id,x]));
      setApplications(rows.map(a=>({...a,customer:customerMap.get(a.customer_id)||null,service:serviceMap.get(a.service_id)||null,documents:grouped.get(a.id)||[]})));
    }
    setApplicationLoading(false);
  }

  async function updateApplicationStatus(app,next) {
    const changes={application_status:next,updated_at:new Date().toISOString()};
    if(next==='submitted' && !app.submitted_at) changes.submitted_at=new Date().toISOString();
    const {error}=await supabase.from('service_applications').update(changes).eq('id',app.id);
    if(error) setNotice({type:'error',text:'Application update failed: '+error.message});
    else {setNotice({type:'success',text:'Application status updated.'}); await loadApplications();}
  }

  async function updateApplicationDocument(doc,next) {
    const {error}=await supabase.from('application_documents').update({document_status:next,checked_by:user.id,checked_at:new Date().toISOString()}).eq('id',doc.id);
    if(error) setNotice({type:'error',text:'Document update failed: '+error.message});
    else await loadApplications();
  }

  async function loadAssignmentOptions() {
    const { data, error } = await supabase.from('profiles').select('id,full_name,phone').order('full_name');
    if (error) { setNotice({type:'error',text:'Team directory could not load: '+error.message}); return; }
    const ids=(data||[]).map(x=>x.id);
    const {data: rolesData,error:rolesError}=ids.length ? await supabase.from('user_roles').select('user_id,roles(role_key,role_name)').in('user_id',ids) : {data:[],error:null};
    if(rolesError){setNotice({type:'error',text:'Team roles could not load: '+rolesError.message});return;}
    const allowed=new Set(['super_admin','business_owner','partner','staff']);
    const roleMap=new Map();
    (rolesData||[]).forEach(x=>{const r=x.roles?.role_key;if(allowed.has(r)){const a=roleMap.get(x.user_id)||[];a.push(r);roleMap.set(x.user_id,a);}});
    setAssignmentOptions((data||[]).filter(x=>roleMap.has(x.id)).map(x=>({...x,roles:roleMap.get(x.id)})));
  }

  async function assignLead(lead) {
    const target=assignmentTarget[lead.id] || lead.assigned_to || '';
    if(!target){setNotice({type:'error',text:'Select a team member first.'});return;}
    setAssigningLeadId(lead.id);
    const {error}=await supabase.from('leads').update({assigned_to:target,assignment_reason:assignmentReason[lead.id]?.trim() || null}).eq('id',lead.id);
    if(error)setNotice({type:'error',text:'Lead assignment failed: '+error.message});
    else {setNotice({type:'success',text:'Lead assignment updated.'});await loadLeads();}
    setAssigningLeadId(null);
  }

  async function loadTeamManagement(preferredTeamId = '') {
    if (!isAdmin) return;
    const [tr, pr, rr] = await Promise.all([
      supabase.from('teams').select('id,team_name,description,is_active,created_at').order('team_name'),
      supabase.from('profiles').select('id,full_name,phone').order('full_name'),
      supabase.from('user_roles').select('user_id,roles(role_key,role_name)')
    ]);
    const error=tr.error||pr.error||rr.error;
    if(error){setNotice({type:'error',text:'Team directory could not load: '+error.message});return;}
    const allowed=new Set(['super_admin','business_owner','partner','staff']);
    const roleMap=new Map();
    (rr.data||[]).forEach(row=>{const key=row.roles?.role_key;if(allowed.has(key)){const a=roleMap.get(row.user_id)||[];a.push({key,name:row.roles?.role_name||ROLE_LABELS[key]||key});roleMap.set(row.user_id,a);}});
    const directory=(pr.data||[]).filter(p=>roleMap.has(p.id)).map(p=>({...p,roles:roleMap.get(p.id)}));
    setTeams(tr.data||[]);setTeamDirectory(directory);
    const wantedTeamId=preferredTeamId||selectedTeamId;
    const id=wantedTeamId&&(tr.data||[]).some(t=>t.id===wantedTeamId)?wantedTeamId:(tr.data||[])[0]?.id||'';
    setSelectedTeamId(id);
    if(id){const {data,error}=await supabase.from('team_members').select('id,team_id,user_id,added_by,joined_at').eq('team_id',id);if(error){setNotice({type:'error',text:'Team members could not load: '+error.message});return;}setTeamMembers(data||[]);}else setTeamMembers([]);
  }
  async function createTeam(event){event.preventDefault();if(!teamName.trim())return;setTeamBusy(true);const {data,error}=await supabase.from('teams').insert({team_name:teamName.trim(),description:teamDescription.trim()||null,created_by:user.id}).select('id').single();if(error)setNotice({type:'error',text:'Team creation failed: '+error.message});else{setNotice({type:'success',text:'Team created. Add existing authorized users.'});setSelectedTeamId(data.id);await loadTeamManagement(data.id);}setTeamBusy(false);}
  async function addTeamMember(){if(!selectedTeamId||!selectedTeamUserId)return;setTeamBusy(true);const {error}=await supabase.from('team_members').insert({team_id:selectedTeamId,user_id:selectedTeamUserId,added_by:user.id});if(error)setNotice({type:'error',text:'Could not add team member: '+error.message});else{setNotice({type:'success',text:'Team membership added.'});setSelectedTeamUserId('');await loadTeamManagement();}setTeamBusy(false);}
  async function removeTeamMember(member){if(!window.confirm('Remove this user from the selected team? Their BizOS role and lead records will not change.'))return;setTeamBusy(true);const {error}=await supabase.from('team_members').delete().eq('id',member.id);if(error)setNotice({type:'error',text:'Could not remove team member: '+error.message});else{setNotice({type:'success',text:'Team membership removed; BizOS role unchanged.'});await loadTeamManagement();}setTeamBusy(false);}

  async function loadLeads() {
    const { data, error } = await supabase.from('leads')
      .select('id,lead_code,customer_id,service_id,lead_title,lead_status,priority,created_by,assigned_to,next_followup_at,created_at')
      .order('created_at', { ascending: false });
    if (error) { setNotice({ type: 'error', text: 'Lead loading failed: ' + error.message }); return; }
    const customerIds = [...new Set((data || []).map(x => x.customer_id).filter(Boolean))];
    const serviceIds = [...new Set((data || []).map(x => x.service_id).filter(Boolean))];
    const [customersResult, servicesResult] = await Promise.all([
      customerIds.length ? supabase.from('customers').select('id,customer_code,first_name,middle_name,last_name,full_name,mobile_number,alternate_mobile,email,date_of_birth,gender,address_line,city,district,state,taluka,pincode,preferred_language,notes,created_at').in('id', customerIds) : Promise.resolve({ data: [], error: null }),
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


  async function openCustomerProfile(customer) {
    if (!customer?.id) return;
    setRevealedCustomerPan('');
    setCustomerProfile({ ...customer, mother_name: null });
    setCustomerProfileVehicles([]);
    setCustomerProfileLoading(true);
    const [customerResult, vehiclesResult] = await Promise.all([
      supabase.from('customers').select(isAdmin ? 'id,mother_name,pan_number' : 'id,mother_name').eq('id', customer.id).maybeSingle(),
      supabase.from('customer_vehicles').select('id,registration_number,vehicle_type,make,model,registration_date,chassis_number,engine_number,notes').eq('customer_id', customer.id).order('created_at', { ascending: false })
    ]);
    if (customerResult.error) setNotice({ type: 'error', text: 'Customer details could not load: ' + customerResult.error.message });
    else setCustomerProfile(current => current?.id === customer.id ? { ...current, mother_name: customerResult.data?.mother_name || null, ...(isAdmin ? {pan_number:customerResult.data?.pan_number || null} : {}) } : current);
    if (vehiclesResult.error) setNotice({ type: 'error', text: 'Vehicle records could not load: ' + vehiclesResult.error.message });
    else setCustomerProfileVehicles(vehiclesResult.data || []);
    setCustomerProfileLoading(false);
  }

  async function revealCustomerPan() {
    if (!customerProfile?.id || panRevealBusy) return;
    setPanRevealBusy(true);
    setRevealedCustomerPan('');
    const { data, error } = await supabase.rpc('reveal_customer_pan', { p_customer_id: customerProfile.id });
    setPanRevealBusy(false);
    if (error) {
      setNotice({ type: 'error', text: 'PAN reveal denied: ' + error.message });
      return;
    }
    setRevealedCustomerPan(data || 'PAN not recorded');
    window.setTimeout(() => setRevealedCustomerPan(''), 5000);
  }

  async function saveBusinessExpense(event) {
    event.preventDefault();
    if(!isAdmin || Number(expenseEntry.amount)<=0 || !expenseEntry.description.trim()){setNotice({type:'error',text:'Enter a description and a valid amount.'});return;}
    setExpenseBusy(true);
    const payload={expense_category:expenseEntry.expense_category,description:expenseEntry.description.trim(),amount:Number(expenseEntry.amount),expense_date:expenseEntry.expense_date,payment_status:expenseEntry.payment_status,paid_at:expenseEntry.payment_status==='paid'?new Date().toISOString():null,recorded_by:user.id};
    const {error}=await supabase.from('business_expenses').insert(payload);
    if(error)setNotice({type:'error',text:'Expense could not be saved: '+error.message});
    else {setNotice({type:'success',text:'Business expense saved.'});setExpenseEntry({expense_category:'Office',description:'',amount:'',expense_date:new Date().toISOString().slice(0,10),payment_status:'pending'});await loadFinance();}
    setExpenseBusy(false);
  }
  async function updateExpenseStatus(expense,next) {
    const {error}=await supabase.from('business_expenses').update({payment_status:next,paid_at:next==='paid'?(expense.paid_at||new Date().toISOString()):null}).eq('id',expense.id);
    if(error)setNotice({type:'error',text:'Expense status update failed: '+error.message});
    else await loadFinance();
  }

  async function loadTasks() {
    setTasksLoading(true);
    const {data,error}=await supabase.from('bizos_tasks').select('id,title,description,lead_id,assigned_to,created_by,priority,task_status,due_date,completed_at,created_at,updated_at').order('due_date',{ascending:true,nullsFirst:false}).limit(300);
    if(error)setNotice({type:'error',text:'Tasks could not load: '+error.message});
    else setTasks(data||[]);
    setTasksLoading(false);
  }
  async function saveTask(event) {
    event.preventDefault();
    if(!taskForm.title.trim()){setNotice({type:'error',text:'Task title is required.'});return;}
    setTaskBusy(true);
    const payload={title:taskForm.title.trim(),description:taskForm.description.trim()||null,lead_id:taskForm.lead_id||null,assigned_to:isAdmin?(taskForm.assigned_to||null):user.id,created_by:user.id,priority:taskForm.priority,due_date:taskForm.due_date||null};
    const {error}=await supabase.from('bizos_tasks').insert(payload);
    if(error)setNotice({type:'error',text:'Task could not be saved: '+error.message});
    else {setNotice({type:'success',text:'Task created.'});setTaskForm({title:'',description:'',lead_id:'',assigned_to:'',priority:'normal',due_date:''});await loadTasks();}
    setTaskBusy(false);
  }
  async function updateTaskStatus(task,next) {
    const {error}=await supabase.from('bizos_tasks').update({task_status:next}).eq('id',task.id);
    if(error)setNotice({type:'error',text:'Task update failed: '+error.message});
    else await loadTasks();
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
          Promise.resolve({ data: [], error: null }),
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
    if (isAdmin) await loadRevenueAdmin();
  }

  async function loadRevenueAdmin() {
    const [members, profiles, targets, receipts, runs, expenses, links] = await Promise.all([
      supabase.from('user_roles').select('user_id,roles(role_key)').order('assigned_at', { ascending: true }),
      supabase.from('profiles').select('id,full_name'),
      supabase.from('staff_monthly_targets').select('id,staff_user_id,period_start,period_end,target_received_commission,is_locked').order('period_start', { ascending: false }).limit(100),
      supabase.from('business_commission_receipts').select('id,lead_id,gross_amount,received_at,generator_user_id,converter_user_id,receipt_reference,notes').order('received_at', { ascending: false }).limit(100),
      supabase.from('revenue_distribution_runs').select('id,receipt_id,net_commission,business_owner_share,team_pool,retained_team_share'),
      supabase.from('business_expenses').select('id,expense_category,description,amount,expense_date,payment_status').eq('payment_status','paid').order('expense_date', { ascending: false }),
      supabase.from('commission_direct_expense_links').select('id,receipt_id,business_expense_id,allocated_amount')
    ]);
    const err = [members, profiles, targets, receipts, runs, expenses, links].find(x => x.error)?.error;
    if (err) { setNotice({ type: 'error', text: 'Revenue setup could not load: ' + err.message }); return; }
    const profileMap = new Map((profiles.data || []).map(x => [x.id, x]));
    const users = (members.data || []).filter(x => ['partner', 'staff'].includes(x.roles?.role_key)).map(x => ({
      user_id: x.user_id, role: x.roles.role_key, full_name: profileMap.get(x.user_id)?.full_name || x.user_id
    }));
    const runMap = new Map((runs.data || []).map(x => [x.receipt_id, x]));
    setRevenueUsers(users);
    setStaffTargets((targets.data || []).map(x => ({ ...x, staff_name: profileMap.get(x.staff_user_id)?.full_name || x.staff_user_id })));
    setCommissionReceipts((receipts.data || []).map(x => ({
      ...x, generator_name: profileMap.get(x.generator_user_id)?.full_name || '—',
      converter_name: profileMap.get(x.converter_user_id)?.full_name || '—',
      distribution: runMap.get(x.id) || null
    })));
    setBusinessExpenses(expenses.data || []);
    setExpenseLinks(links.data || []);
  }

  async function saveStaffTarget(event) {
    event.preventDefault();
    if (!targetForm.staff_user_id || Number(targetForm.target_received_commission) <= 0) {
      setNotice({ type: 'error', text: 'Select Staff and enter a target greater than zero.' }); return;
    }
    setRevenueBusy(true);
    const monthStart = targetForm.period_start.slice(0, 7) + '-01';
    const [year, month] = monthStart.split('-').map(Number);
    const monthEnd = new Date(year, month, 0).toISOString().slice(0, 10);
    const { error } = await supabase.from('staff_monthly_targets').upsert({
      staff_user_id: targetForm.staff_user_id,
      period_start: monthStart,
      period_end: monthEnd,
      target_received_commission: Number(targetForm.target_received_commission),
      is_locked: true,
      set_by: user.id
    }, { onConflict: 'staff_user_id,period_start,period_end' });
    if (error) setNotice({ type: 'error', text: 'Target not saved: ' + error.message });
    else { setNotice({ type: 'success', text: 'Staff monthly target saved and locked.' }); await loadRevenueAdmin(); }
    setRevenueBusy(false);
  }

  async function saveCommissionReceipt(event) {
    event.preventDefault();
    if (!receiptForm.lead_id || !receiptForm.generator_user_id || !receiptForm.converter_user_id || Number(receiptForm.gross_amount) <= 0) {
      setNotice({ type: 'error', text: 'Complete Lead, amount, Generator and Converter.' }); return;
    }
    setRevenueBusy(true);
    const { error } = await supabase.from('business_commission_receipts').insert({
      lead_id: receiptForm.lead_id,
      gross_amount: Number(receiptForm.gross_amount),
      received_at: new Date(receiptForm.received_at + 'T12:00:00').toISOString(),
      generator_user_id: receiptForm.generator_user_id,
      converter_user_id: receiptForm.converter_user_id,
      receipt_reference: receiptForm.receipt_reference.trim() || null,
      notes: receiptForm.notes.trim() || null,
      recorded_by: user.id
    });
    if (error) setNotice({ type: 'error', text: 'Commission receipt not saved: ' + error.message });
    else {
      setNotice({ type: 'success', text: 'Received commission recorded. Direct expenses can be linked before distribution.' });
      setReceiptForm({ lead_id: '', gross_amount: '', received_at: new Date().toISOString().slice(0, 10), generator_user_id: '', converter_user_id: '', receipt_reference: '', notes: '' });
      await loadRevenueAdmin();
    }
    setRevenueBusy(false);
  }

  async function saveDirectExpenseLink(event) {
    event.preventDefault();
    if (!expenseForm.receipt_id || !expenseForm.business_expense_id || Number(expenseForm.allocated_amount) <= 0) {
      setNotice({ type: 'error', text: 'Select a receipt and paid business expense, then enter the allocated amount.' }); return;
    }
    setRevenueBusy(true);
    const { error } = await supabase.from('commission_direct_expense_links').insert({
      receipt_id: expenseForm.receipt_id,
      business_expense_id: expenseForm.business_expense_id,
      allocated_amount: Number(expenseForm.allocated_amount),
      recorded_by: user.id
    });
    if (error) setNotice({ type: 'error', text: 'Direct expense not linked: ' + error.message });
    else {
      setNotice({ type: 'success', text: 'Direct expense linked once to the commission receipt.' });
      setExpenseForm({ receipt_id: '', business_expense_id: '', allocated_amount: '' });
      await loadRevenueAdmin();
    }
    setRevenueBusy(false);
  }

  async function createDistribution(receiptId) {
    setRevenueBusy(true);
    const { data, error } = await supabase.rpc('create_revenue_distribution', { p_receipt_id: receiptId });
    if (error) setNotice({ type: 'error', text: 'Distribution failed: ' + error.message });
    else { setNotice({ type: 'success', text: 'Revenue distribution calculated and payout records created.' }); await loadRevenueAdmin(); await loadFinance(); }
    setRevenueBusy(false);
  }

  async function saveLead(event) {
    event.preventDefault();
    if (!form.first_name.trim() || !form.last_name.trim()) { setNotice({ type: 'error', text: 'First name and last name are required.' }); return; }
    const validPersonName = value => /^[\p{L}\p{M}]+$/u.test(value.trim());
    if (![form.first_name, form.middle_name, form.last_name].every(value => !value.trim() || validPersonName(value))) {
      setNotice({ type: 'error', text: 'Name fields can contain letters only (spaces, hyphen, apostrophe and initials are allowed). Numbers and symbols are not allowed.' }); return;
    }
    if (!/^\d{10}$/.test(form.mobile_number)) {
      setNotice({ type: 'error', text: 'Mobile number must contain exactly 10 digits.' }); return;
    }
    if (form.email.trim() && !/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(form.email.trim())) { setNotice({ type: 'error', text: 'Enter a valid email address.' }); return; }
    if (!/^\d{6}$/.test(form.pincode) || !form.state_name || !form.district_name || !form.taluka_name || !form.post_office) { setNotice({type:'error',text:'Select State, District, Taluka, PIN Code and Town/Village.'}); return; }
    if (!form.service_id) { setNotice({ type: 'error', text: 'Select a service.' }); return; }
    const applicantType = serviceAnswers.applicant_type || '';
    const serviceName = services.find(x => x.id === form.service_id)?.service_name || '';
    const personalCategory = serviceAnswers.employment_type || '';
    const personalFields = {
      'Salaried': ['organization_type','organization_name','designation','work_experience','monthly_income'],
      'Self-Employed Professional': ['professional_type','practice_experience','annual_income'],
      'Business Owner': ['business_constitution','business_name','business_vintage','annual_turnover'],
      'Pensioner': ['pension_type','pension_bank','monthly_pension']
    };
    const homeFields = {
      'Salaried': ['organization_type','organization_name','designation','work_experience','monthly_income'],
      'Self-Employed Professional': ['professional_type','practice_experience','annual_income'],
      'Self-Employed Business Owner': ['business_constitution','business_name','business_vintage','annual_turnover'],
      'NRI / PIO / OCI': ['residency_status','country_of_residence','overseas_employment_type','overseas_employer_business','overseas_work_experience','foreign_monthly_income','income_currency','indian_bank_account_type'],
      'Pensioner': ['pension_type','pension_bank','monthly_pension']
    };
    const homeKeys = Object.values(homeFields).flat();
    const personalKeys = Object.values(personalFields).flat();
    const applicableServiceFields = serviceFields.filter(x => {
      if (serviceName === 'Personal Loan Application Assistance') {
        if (personalKeys.includes(x.field_key)) return (personalFields[personalCategory] || []).includes(x.field_key);
        return true;
      }
      if (serviceName === 'Home Loan Application Assistance' && homeKeys.includes(x.field_key)) return (homeFields[personalCategory] || []).includes(x.field_key);
      if (serviceName === 'Home Loan Application Assistance' && x.field_key === 'monthly_income') return personalCategory === 'Salaried';
      if (x.field_key === 'date_of_birth') return applicantType !== 'Business';
      if (['firm_name','business_constitution','business_registration_number','business_pan','gstin','business_address','business_start_date'].includes(x.field_key)) return applicantType === 'Business';
      return true;
    });
    const isPersonalJoint = services.find(x => x.id === form.service_id)?.service_name === 'Personal Loan Application Assistance' && serviceAnswers.applicant_type === 'Joint Applicant';
    if (isPersonalJoint && (!String(serviceAnswers.joint_applicant_name || '').trim() || !String(serviceAnswers.joint_employment_type || '').trim() || !String(serviceAnswers.joint_monthly_income || '').trim())) {
      setNotice({ type: 'error', text: 'Complete Joint Applicant Name, Employment Type and Monthly Income.' }); return;
    }
    const missing = applicableServiceFields.filter(x => x.is_required && (x.field_type === 'checkbox' ? serviceAnswers[x.field_key] !== 'true' : !String(serviceAnswers[x.field_key] ?? '').trim()));
    const invalidServicePhones = applicableServiceFields.filter(x => x.field_type === 'phone' && String(serviceAnswers[x.field_key] ?? '').trim() && !/^\d{10}$/.test(String(serviceAnswers[x.field_key]).trim()));
    if (invalidServicePhones.length) { setNotice({type:'error',text:'Enter exactly 10 digits for: '+invalidServicePhones.map(x=>x.field_label).join(', ')}); return; }
    const invalidServiceEmails = applicableServiceFields.filter(x => x.field_type === 'email' && String(serviceAnswers[x.field_key] ?? '').trim() && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(String(serviceAnswers[x.field_key]).trim()));
    if (invalidServiceEmails.length) { setNotice({type:'error',text:'Enter valid email addresses for: '+invalidServiceEmails.map(x=>x.field_label).join(', ')}); return; }
    const invalidServiceNumbers = applicableServiceFields.filter(x => x.field_type === 'number' && String(serviceAnswers[x.field_key] ?? '').trim() && !Number.isFinite(Number(serviceAnswers[x.field_key])));
    if (invalidServiceNumbers.length) { setNotice({type:'error',text:'Enter valid numbers for: '+invalidServiceNumbers.map(x=>x.field_label).join(', ')}); return; }
    if (missing.length) { setNotice({ type: 'error', text: 'Complete required service fields: ' + missing.map(x => x.field_label).join(', ') }); return; }
    const serviceDetails = (applicableServiceFields.length ? '\nSERVICE DETAILS\n' + applicableServiceFields.map(x => x.field_label + ': ' + (serviceAnswers[x.field_key] ?? '')).join('\n') : '') + (isPersonalJoint ? '\nJOINT APPLICANT DETAILS\n' + ['joint_applicant_name','joint_date_of_birth','joint_employment_type','joint_monthly_income','joint_existing_emi','joint_cibil_score'].map(k => ({joint_applicant_name:'Joint Applicant Name',joint_date_of_birth:'Joint Applicant Date of Birth',joint_employment_type:'Joint Applicant Employment Type',joint_monthly_income:'Joint Applicant Monthly Income',joint_existing_emi:'Joint Applicant Existing Monthly EMI',joint_cibil_score:'Joint Applicant CIBIL Score'}[k] + ': ' + (serviceAnswers[k] || ''))).join('\n') : '');
    setBusy(true); setNotice({ type: '', text: '' });
    const { data: leadId, error } = await supabase.rpc('create_crm_lead_v3', {
      p_customer_name: [form.first_name, form.middle_name, form.last_name].filter(x => x.trim()).join(' ').toUpperCase(),
      p_first_name: form.first_name.trim().toUpperCase(),
      p_middle_name: form.middle_name.trim().toUpperCase() || null,
      p_last_name: form.last_name.trim().toUpperCase(),
      p_mobile_number: form.mobile_number,
      p_email: form.email.trim().toLowerCase() || null,
      p_state: form.state_name,
      p_district: form.district_name,
      p_taluka: form.taluka_name,
      p_city: form.post_office,
      p_pincode: form.pincode,
      p_mother_name: form.mother_name.trim().toUpperCase() || null,
      p_pan_number: form.pan_number.trim().toUpperCase() || null,
      p_existing_customer_id: selectedExistingCustomerId || null,
      p_service_id: form.service_id,
      p_lead_status: form.lead_status,
      p_next_followup_at: form.next_followup_at ? new Date(form.next_followup_at + 'T12:00:00').toISOString() : null,
      p_lead_description: (form.lead_description.trim() + serviceDetails).trim() || null,
      p_service_form_data: serviceAnswers
    });
    if (error) setNotice({ type: 'error', text: 'Lead not saved: ' + error.message });
    else {
      const { data: createdLead, error: createdLeadError } = await supabase.from('leads').select('customer_id').eq('id', leadId).single();
      let customerCode = '';
      if (!createdLeadError && createdLead?.customer_id) {
        const { data: createdCustomer, error: createdCustomerError } = await supabase.from('customers').select('customer_code').eq('id', createdLead.customer_id).single();
        if (!createdCustomerError) customerCode = createdCustomer?.customer_code || '';
      }
      setSavedLeadSummary({ id: leadId, customerCode, name: [form.first_name, form.middle_name, form.last_name].filter(x => x.trim()).join(' ').toUpperCase(), mobile: form.mobile_number, status: form.lead_status });
      if (serviceDocuments.length) {
        const checklistRows = serviceDocuments.map(doc => ({
          lead_id: leadId,
          document_rule_id: doc.id,
          document_name: doc.document_name,
          is_mandatory: !!doc.is_mandatory,
          is_collected: !!checkedDocuments[doc.id],
          created_by: user.id,
          collected_at: checkedDocuments[doc.id] ? new Date().toISOString() : null
        }));
        const { error: checklistError } = await supabase.from('lead_document_checklist').insert(checklistRows);
        if (checklistError) {
          setNotice({ type: 'error', text: 'Lead saved, but document checklist could not be saved: ' + checklistError.message });
        } else {
          setNotice({ type: 'success', text: 'Customer, lead and document checklist saved successfully.' });
        }
      } else {
        setNotice({ type: 'success', text: 'Customer and lead saved successfully.' });
      }
      setForm({ first_name: '', middle_name: '', last_name: '', customer_name: '', mobile_number: '', email: '', state_code: '', state_name: '', district_code: '', district_name: '', taluka_code: '', taluka_name: '', pincode: '', post_office: '', category_id: '', subcategory_id: '', service_id: '', lead_status: 'new', next_followup_at: '', lead_description: '' });
      setServiceAnswers({}); setCheckedDocuments({});
      await loadLeads();
    }
    setBusy(false);
  }

  async function openLeadHistory(lead) {
    setHistoryLead(lead);
    setLeadHistory([]);
    setHistoryLoading(true);
    const [statusResult, assignmentResult] = await Promise.all([
      supabase.from('lead_status_history').select('id,previous_status,new_status,change_reason,changed_at').eq('lead_id',lead.id).order('changed_at',{ascending:false}),
      supabase.from('lead_assignment_history').select('id,previous_assignee,new_assignee,assignment_reason,assigned_at').eq('lead_id',lead.id).order('assigned_at',{ascending:false})
    ]);
    if (statusResult.error || assignmentResult.error) {
      setNotice({type:'error',text:'Lead history could not load: '+(statusResult.error || assignmentResult.error).message});
    } else {
      const entries=[
        ...(statusResult.data||[]).map(x=>({...x,kind:'status',at:x.changed_at})),
        ...(assignmentResult.data||[]).map(x=>({...x,kind:'assignment',at:x.assigned_at}))
      ].sort((a,b)=>new Date(b.at)-new Date(a.at));
      setLeadHistory(entries);
    }
    setHistoryLoading(false);
  }

  async function updateStatus(lead) {
    const next = statusEdits[lead.id] || lead.lead_status;
    if (!STATUSES.includes(next)) { setNotice({ type: 'error', text: 'Invalid status.' }); return; }
    setUpdatingLeadId(lead.id);
    const { error } = await supabase.from('leads').update({ lead_status: next, updated_at: new Date().toISOString() }).eq('id', lead.id);
    if (error) setNotice({ type: 'error', text: 'Status update blocked: ' + error.message });
    else {
      setNotice({ type: 'success', text: 'Lead status updated.' });
      setSavedLeadSummary(current => current?.id === lead.id ? { ...current, status: next } : current);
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
      <label>New password<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={6} autoComplete="new-password" required /></label>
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
  return <div className="shell" style={{ "--navy": theme.primary, "--orange": theme.accent, "--page-bg": theme.background, "--surface": theme.surface, "--text": theme.text }}>
    <aside><Brand /><small className="side-label">WORKSPACE</small>
      <button className={page === 'Dashboard' ? 'active' : ''} onClick={() => setPage('Dashboard')}>▦　Dashboard</button>
      <button className={page === 'CRM & Leads' ? 'active' : ''} onClick={() => setPage('CRM & Leads')}>♙　CRM & Leads</button>
      <button className={page === 'Finance' ? 'active' : ''} onClick={() => { setPage('Finance'); loadFinance(); }}>₹　Finance</button>
      <button className={page === 'Applications' ? 'active' : ''} onClick={() => { setPage('Applications'); loadApplications(); }}>▤　Applications</button>
      <button className={page === 'Services' ? 'active' : ''} onClick={() => setPage('Services')}>▣　All Services</button>
      <button className={page === 'Tasks & Follow-ups' ? 'active' : ''} onClick={() => {setPage('Tasks & Follow-ups');loadTasks();}}>✓　Tasks & Follow-ups</button>
      <small className="side-label">OPERATIONS</small>
      {['Loan Management', 'Insurance', 'Banking BC', 'Government Schemes', 'Documents', ...adminModules].map(x => x === 'Team & Access' ? <button key={x} className={page === x ? 'active' : ''} onClick={() => {setPage(x);loadTeamManagement();}}>♧　{x}</button> : x === 'Business Reports' || x === 'My Reports' || x === 'My Earnings' ? <button key={x} className={page === x ? 'active' : ''} onClick={() => {setPage('Finance');loadFinance();}}>{x}</button> : <button key={x} className={page === x ? 'active' : ''} onClick={() => { if (x === 'Documents') { setPage('Applications'); loadApplications(); } else setPage(x); }}>{x}</button>)}
      <footer><b>{ROLE_LABELS[role]}</b><small>{user.email}</small><button className="signout" onClick={logout}>Sign out</button></footer>
    </aside>
    <main><header><span>VERTEX FINCARE / {page}</span><span className="header-actions"><button className="theme-toggle" onClick={() => setShowThemeSettings(v => !v)}>◐ Theme</button><span className="secure">● Secure session</span></span></header>
      <section className="content"><Notice notice={notice} />
        {showThemeSettings && <section className="theme-panel"><div className="heading"><div><span className="eyebrow">PERSONALIZE WORKSPACE</span><h2>Dashboard theme</h2></div><button className="secondary small" onClick={() => setShowThemeSettings(false)}>Close</button></div><p>Choose a preset or create your own colour combination. Your choice is saved automatically on this device.</p><div className="theme-presets">{THEME_PRESETS.map(p => <button type="button" key={p.id} className={"theme-preset " + (theme.id === p.id ? "selected" : "")} onClick={() => selectTheme(p)}><span className="swatches"><i style={{background:p.primary}}/><i style={{background:p.accent}}/><i style={{background:p.background}}/></span><b>{p.name}</b>{theme.id === p.id && <small>Selected</small>}</button>)}</div><div className="custom-colors"><label>Primary colour<input type="color" value={theme.primary} onChange={e=>updateThemeColor("primary",e.target.value)}/></label><label>Accent colour<input type="color" value={theme.accent} onChange={e=>updateThemeColor("accent",e.target.value)}/></label><label>Page background<input type="color" value={theme.background} onChange={e=>updateThemeColor("background",e.target.value)}/></label><label>Card colour<input type="color" value={theme.surface} onChange={e=>updateThemeColor("surface",e.target.value)}/></label><label>Text colour<input type="color" value={theme.text} onChange={e=>updateThemeColor("text",e.target.value)}/></label></div><button type="button" className="secondary" onClick={()=>selectTheme(DEFAULT_THEME)}>Reset default theme</button></section>}
                {customerProfile && <div className="history-backdrop" onClick={() => {setCustomerProfile(null);setRevealedCustomerPan('');}}><section className="history-dialog" onClick={e => e.stopPropagation()}><div className="heading"><div><span className="eyebrow">CUSTOMER MASTER</span><h2>{customerProfile.full_name}</h2></div><button className="secondary small" onClick={() => setCustomerProfile(null)}>Close</button></div><div className="profile-grid"><div><small>Customer ID</small><b>{customerProfile.customer_code || '—'}</b></div><div><small>Mobile</small><b>{customerProfile.mobile_number || '—'}</b></div><div><small>Alternate Mobile</small><b>{customerProfile.alternate_mobile || '—'}</b></div><div><small>Email</small><b>{customerProfile.email || '—'}</b></div><div><small>Mother Name</small><b>{customerProfileLoading ? 'Loading…' : customerProfile.mother_name || '—'}</b></div><div><small>PAN</small><b>{isAdmin ? (customerProfile.pan_number || 'Not recorded') : (revealedCustomerPan || "••••••••••")}</b>{!isAdmin && <button type="button" className="secondary small" disabled={panRevealBusy || customerProfileLoading} onClick={revealCustomerPan}>{panRevealBusy ? "Checking…" : "Reveal PAN (5 sec)"}</button>}</div><div><small>Date of Birth</small><b>{customerProfile.date_of_birth || '—'}</b></div><div><small>Gender</small><b>{customerProfile.gender || '—'}</b></div><div><small>Address</small><b>{[customerProfile.address_line,customerProfile.city,customerProfile.district,customerProfile.state,customerProfile.pincode].filter(Boolean).join(', ') || '—'}</b></div><div><small>Preferred Language</small><b>{customerProfile.preferred_language || '—'}</b></div><div className="profile-wide"><small>Notes</small><b>{customerProfile.notes || '—'}</b></div></div><section className="service-form"><h3>Registered Vehicles ({customerProfileVehicles.length})</h3>{customerProfileLoading ? <p>Loading vehicles…</p> : customerProfileVehicles.length ? customerProfileVehicles.map(vehicle => <article className="lead" key={vehicle.id}><b>{vehicle.registration_number} · {vehicle.vehicle_type}</b><p>{[vehicle.make,vehicle.model].filter(Boolean).join(' ') || 'Make / Model not recorded'}</p><small>Registration: {vehicle.registration_date || '—'}{vehicle.chassis_number ? ' · Chassis: '+vehicle.chassis_number : ''}{vehicle.engine_number ? ' · Engine: '+vehicle.engine_number : ''}</small></article>) : <p className="empty">No vehicle records linked to this customer.</p>}</section><section className="service-form"><h3>Related Leads & Services</h3>{leads.filter(item => item.customer_id === customerProfile.id).length ? leads.filter(item => item.customer_id === customerProfile.id).map(item => <article className="lead" key={item.id}><b>{item.service?.service_name || item.lead_title || 'Service'}</b><p>{item.lead_code} · {item.lead_status.replaceAll('_',' ')}</p><small>Created: {item.created_at ? new Date(item.created_at).toLocaleDateString() : '—'}</small></article>) : <p className="empty">No other visible leads or services linked to this customer.</p>}</section></section></div>}
                {historyLead && <div className="history-backdrop" onClick={() => setHistoryLead(null)}><section className="history-dialog" onClick={e => e.stopPropagation()}><div className="heading"><div><span className="eyebrow">LEAD ACTIVITY</span><h2>{historyLead.customer?.full_name || 'Lead history'}</h2></div><button className="secondary small" onClick={() => setHistoryLead(null)}>Close</button></div><p className="muted">{historyLead.lead_code || historyLead.id.slice(0,8)} · {historyLead.customer?.mobile_number || ''}</p>{historyLoading ? <p>Loading history…</p> : leadHistory.length ? <div className="history-list">{leadHistory.map(item => <article className="history-item" key={item.kind+item.id}><b>{item.kind === 'status' ? 'Status changed' : 'Assignment changed'}</b><small>{new Date(item.at).toLocaleString()}</small><p>{item.kind === 'status' ? (item.previous_status || 'Created')+' → '+item.new_status : (item.previous_assignee || 'Unassigned')+' → '+(item.new_assignee || 'Unassigned')}</p>{(item.change_reason || item.assignment_reason) && <small>Reason: {item.change_reason || item.assignment_reason}</small>}</article>)}</div> : <p className="empty">No history records available for this lead yet.</p>}</section></div>}
{page === 'Loan Management' ? <LoanManagement supabase={supabase} user={user} role={role} leads={leads} onNotice={setNotice} /> : page === 'Services' || ['Insurance','Banking BC','Government Schemes'].includes(page) ? <>
          <div className="heading"><div><span className="eyebrow">SERVICE CATALOGUE</span><h1>{page === 'Services' ? 'All Services' : page}</h1></div><span className="role">{services.length} active services</span></div>
          <p className="muted">Choose a service to open its configured customer fields and document checklist in CRM. Service availability is driven by the live Supabase catalogue.</p>
          {categories.map(category => {
            const categorySubs=subcategories.filter(sub=>sub.category_id===category.id);
            const categoryServices=services.filter(service=>categorySubs.some(sub=>sub.id===service.subcategory_id));
            if(!categoryServices.length)return null;
            if(page==='Insurance' && !/insurance/i.test(category.category_name))return null;
            if(page==='Banking BC' && !/banking|bc services/i.test(category.category_name))return null;
            if(page==='Government Schemes' && !/government|scheme|subsidy/i.test(category.category_name))return null;
            if(page==='Documents')return null;
            return <section className="card" key={category.id}><div className="heading"><h2>{category.category_name}</h2><span className="role">{categoryServices.length} services</span></div>
              {categorySubs.map(sub=>{const rows=services.filter(service=>service.subcategory_id===sub.id);return rows.length?<section className="service-form" key={sub.id}><h3>{sub.subcategory_name}</h3><div className="modules">{rows.map(service=><article key={service.id}><b>{service.service_name}</b><small>{service.service_code} · {service.service_charge>0?'Service fee ₹'+Number(service.service_charge).toLocaleString('en-IN'):'Service fee not configured'}</small><em>{service.workflow_type || 'standard'} workflow</em><button type="button" className="small" onClick={()=>startService(service)}>Start customer lead →</button></article>)}</div></section>:null;})}
            </section>;
          })}
          {(!services.length || page==='Documents') && <section className="card"><h2>Document workspace</h2><p className="muted">Document requirements and verification are available inside each service application checklist. Secure central file upload and storage is not yet implemented.</p><button onClick={()=>setPage('Applications')}>Open Applications</button></section>}
        </> : page === 'Tasks & Follow-ups' ? <>
          <div className="heading"><div><span className="eyebrow">OPERATIONS</span><h1>Tasks & Follow-ups</h1></div><button className="secondary" onClick={loadTasks}>Refresh</button></div>
          <section className="card"><h2>Create task</h2><form className="target-form" onSubmit={saveTask}>
            <label>Task title *<input value={taskForm.title} maxLength="160" onChange={e=>setTaskForm(v=>({...v,title:e.target.value}))} required /></label>
            <label>Description<textarea rows="2" value={taskForm.description} onChange={e=>setTaskForm(v=>({...v,description:e.target.value}))}/></label>
            <label>Related lead<select value={taskForm.lead_id} onChange={e=>setTaskForm(v=>({...v,lead_id:e.target.value}))}><option value="">No linked lead</option>{leads.map(x=><option key={x.id} value={x.id}>{x.lead_code||x.id.slice(0,8)} · {x.customer?.full_name||'Customer'}</option>)}</select></label>
            {isAdmin && <label>Assign to<select value={taskForm.assigned_to} onChange={e=>setTaskForm(v=>({...v,assigned_to:e.target.value}))}><option value="">Unassigned</option>{assignmentOptions.map(x=><option key={x.id} value={x.id}>{x.full_name||x.phone||x.id.slice(0,8)} ({x.roles.join(', ')})</option>)}</select></label>}
            <label>Priority<select value={taskForm.priority} onChange={e=>setTaskForm(v=>({...v,priority:e.target.value}))}>{['low','normal','high','urgent'].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
            <label>Due date<input type="date" value={taskForm.due_date} onChange={e=>setTaskForm(v=>({...v,due_date:e.target.value}))}/></label>
            <button disabled={taskBusy}>{taskBusy?'Saving…':'Create task'}</button>
          </form></section>
          <section className="card"><h2>Task register</h2>{tasksLoading?<p>Loading tasks…</p>:tasks.length?tasks.map(task=><article className="lead" key={task.id}><div className="heading"><b>{task.title}</b><span className="role">{task.priority}</span></div><p>{task.description||'No description'}{task.due_date?' · Due '+task.due_date:''}</p><small>{task.lead_id?'Linked lead '+task.lead_id.slice(0,8)+' · ':''}{task.assigned_to===user.id?'Assigned to me':task.assigned_to?'Assigned to another user':'Unassigned'} · Created {new Date(task.created_at).toLocaleDateString()}</small><label>Task status<select value={task.task_status} onChange={e=>updateTaskStatus(task,e.target.value)}>{['open','in_progress','completed','cancelled'].map(x=><option key={x} value={x}>{x.replaceAll('_',' ')}</option>)}</select></label></article>):<p className="empty">No tasks yet. Create a task to start tracking follow-ups.</p>}</section>
        </> : page === 'Team & Access' && isAdmin ? <>
          <div className="heading"><div><span className="eyebrow">ADMINISTRATION</span><h1>Team & Access</h1></div><button className="secondary" onClick={loadTeamManagement}>Refresh</button></div>
          <p className="muted">Manage team grouping for existing authorized BizOS accounts. This does not create login accounts or change system roles.</p>
          <section className="card"><h2>Create a team</h2><form className="target-form" onSubmit={createTeam}>
            <label>Team name<input value={teamName} onChange={e=>setTeamName(e.target.value)} maxLength="100" required /></label>
            <label>Description<input value={teamDescription} onChange={e=>setTeamDescription(e.target.value)} maxLength="250" /></label>
            <button disabled={teamBusy}>Create team</button>
          </form></section>
          <section className="card"><h2>Team members</h2>
            {!teams.length ? <p className="empty">No teams exist yet. Create a team above before adding members.</p> : <>
              <label>Select team<select value={selectedTeamId} onChange={async e=>{const id=e.target.value;setSelectedTeamId(id);if(!id){setTeamMembers([]);return;}const {data,error}=await supabase.from('team_members').select('id,team_id,user_id,added_by,joined_at').eq('team_id',id);if(error)setNotice({type:'error',text:'Team members could not load: '+error.message});else setTeamMembers(data||[]);}}>{teams.map(t=><option key={t.id} value={t.id}>{t.team_name}{!t.is_active?' (Inactive)':''}</option>)}</select></label>
              <label>Add existing authorized user<select value={selectedTeamUserId} onChange={e=>setSelectedTeamUserId(e.target.value)}><option value="">Select user</option>{teamDirectory.filter(p=>!teamMembers.some(m=>m.user_id===p.id)).map(p=><option key={p.id} value={p.id}>{p.full_name||p.phone||p.id.slice(0,8)} — {p.roles.map(r=>r.name).join(', ')}</option>)}</select></label>
              <button disabled={teamBusy||!selectedTeamUserId} onClick={addTeamMember}>Add to team</button>
              {teamMembers.map(member=>{const person=teamDirectory.find(p=>p.id===member.user_id);return <article className="lead" key={member.id}><div className="heading"><b>{person?.full_name||person?.phone||'Profile unavailable'}</b><button className="secondary small" disabled={teamBusy} onClick={()=>removeTeamMember(member)}>Remove</button></div><p>{person?.roles.map(r=>r.name).join(', ')||'Role not visible'} · {person?.phone||'No phone listed'}</p><small>Joined: {new Date(member.joined_at).toLocaleDateString()}</small></article>;})}
              {!teamMembers.length&&<p className="empty">No members added to this team yet.</p>}
            </>}
          </section>
          <section className="card"><h2>Authorized BizOS directory</h2>{teamDirectory.map(person=><article className="lead" key={person.id}><b>{person.full_name||'Name not set'}</b><p>{person.roles.map(r=>r.name).join(', ')}</p><small>{person.phone||'No phone listed'} · {teamMembers.some(m=>m.user_id===person.id&&m.team_id===selectedTeamId)?'Member of selected team':'Not in selected team'}</small></article>)}{!teamDirectory.length&&<p className="empty">No authorized profiles are visible to this admin account.</p>}</section>
        </> : page === 'Applications' ? <><div className="heading"><div><span className="eyebrow">SERVICE WORKFLOW</span><h1>Applications</h1></div><button className="secondary" onClick={loadApplications}>Refresh</button></div>{applicationLoading ? <p>Loading applications…</p> : applications.length ? applications.map(app=><article className="lead" key={app.id}><div className="heading"><b>{app.application_code || app.id.slice(0,8)}</b><span className="role">{app.application_status.replaceAll('_',' ')}</span></div><p>{app.customer?.full_name || 'Customer details restricted'} · {app.customer?.mobile_number || '—'}</p><small>{app.service?.service_name || 'Service'} · Created: {new Date(app.created_at).toLocaleDateString()} · Lead: {app.lead_id.slice(0,8)}</small><label>Application status<select value={app.application_status} onChange={e=>updateApplicationStatus(app,e.target.value)}>{['draft','documents_pending','ready_for_submission','submitted','under_review','approved','rejected','on_hold','closed'].map(s=><option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</select></label><h3>Document checklist</h3>{app.documents.map(doc=><label className="document-check" key={doc.id}><span>{doc.document_name}{doc.is_mandatory?' *':' (Optional)'}</span><select value={doc.document_status} onChange={e=>updateApplicationDocument(doc,e.target.value)}>{['pending','received','verified','rejected','not_applicable'].map(s=><option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</select></label>)}{!app.documents.length&&<p className="muted">No document rules configured for this service.</p>}</article>) : <p className="empty">No applications yet. Converting a lead automatically creates its service application.</p>}</> : page === 'Dashboard' ? <>{savedLeadSummary && <section className="saved-lead-banner dashboard-saved-lead"><div><span className="eyebrow">LATEST CUSTOMER CREATED</span><b>{savedLeadSummary.name}</b><small>Customer ID: <strong>{savedLeadSummary.customerCode || 'Not available'}</strong> · Mobile: {savedLeadSummary.mobile} · Lead ID: {savedLeadSummary.id.slice(0,8).toUpperCase()}</small></div><div className="saved-status"><small>Current lead status</small><strong>{savedLeadSummary.status.replaceAll('_',' ')}</strong></div></section>}<div className="hero"><span className="eyebrow">CONTROL CENTER</span><h1>Business at a glance.</h1><p>Welcome to your Vertex FinCare workspace.</p><b className="role">{ROLE_LABELS[role]}</b></div>
          <div className="metrics"><Metric title="Visible CRM leads" value={leads.length} /><Metric title="New leads" value={leads.filter(x => x.lead_status === 'new').length} /><Metric title="Follow-ups" value={leads.filter(x => x.next_followup_at && new Date(x.next_followup_at) >= new Date()).length} /><Metric title="Converted" value={leads.filter(x => x.lead_status === 'converted').length} /></div>
          <h2>Business modules</h2><div className="modules">
            <button onClick={() => setPage('CRM & Leads')}><b>♙　CRM & Leads</b><small>Customer records, leads and follow-ups</small><em>Open module →</em></button>
            <button onClick={() => setPage('Services')}><b>▣　All Services</b><small>Browse every active service and start an application</small><em>Open catalogue →</em></button>
            {['Loan Management', 'Insurance', 'Banking BC', 'Government Schemes', 'Tasks & Follow-ups', 'Documents', ...adminModules].map(x => <button key={x} onClick={() => {
              if (x === 'Tasks & Follow-ups') { setPage(x); loadTasks(); }
              else if (x === 'Documents') { setPage('Applications'); loadApplications(); }
              else if (x === 'Company Finance' || x === 'Business Reports' || x === 'My Reports' || x === 'My Earnings') { setPage('Finance'); loadFinance(); }
              else if (x === 'Team & Access') { setPage(x); loadTeamManagement(); }
              else setPage(x);
            }}><b>{x}</b><small>Open {x} workspace</small><em>Open module →</em></button>)}
          </div>
        </> : page === 'Finance' ? <>
          <div className="heading"><div><span className="eyebrow">FINANCIAL VISIBILITY</span><h1>{isAdmin ? 'Company Finance' : 'My Earnings'}</h1></div><button className="secondary" onClick={loadFinance}>Refresh</button></div>
          <p className="muted">{isAdmin ? 'Business-wide financial records. Access is still enforced by database Row Level Security.' : 'Only financial records permitted for your own account are displayed.'}</p>
          {financeLoading ? <p className="empty">Loading financial records…</p> : <>
            <div className="metrics"><Metric title="Transactions" value={financeData.transactions.length} /><Metric title={isAdmin ? 'Business expenses' : role === 'partner' ? 'My commissions' : 'My incentives'} value={isAdmin ? financeData.expenses.length : role === 'partner' ? financeData.commissions.length : financeData.incentives.length} />{role !== 'partner' && <Metric title="Incentive records" value={financeData.incentives.length} />}<Metric title={isAdmin ? 'Salary records' : 'My salary records'} value={financeData.salaries.length} /></div>
            {isAdmin && <section className="card"><h2>Revenue distribution setup</h2>
              <p className="muted">Business Owner: 50%. Team Pool: 50%. Partner receives Commission; Staff receives Incentive only after meeting the locked monthly received-commission target.</p>
              <form className="target-form" onSubmit={saveStaffTarget}>
                <h3>Set Staff monthly target</h3>
                <label>Staff<select value={targetForm.staff_user_id} onChange={e => setTargetForm({ ...targetForm, staff_user_id: e.target.value })} required><option value="">Select Staff</option>{revenueUsers.filter(x => x.role === 'staff').map(x => <option key={x.user_id} value={x.user_id}>{x.full_name}</option>)}</select></label>
                <label>Target period start<input type="date" value={targetForm.period_start} onChange={e => setTargetForm({ ...targetForm, period_start: e.target.value })} required /></label>
                <label>Target period end<input type="date" value={targetForm.period_end} onChange={e => setTargetForm({ ...targetForm, period_end: e.target.value })} required /></label>
                <label>Received Commission Target (₹)<input type="number" min="1" step="0.01" value={targetForm.target_received_commission} onChange={e => setTargetForm({ ...targetForm, target_received_commission: e.target.value })} required /></label>
                <button disabled={revenueBusy}>Save & lock target</button>
              </form>
              <div className="target-list">{staffTargets.map(x => <article className="lead" key={x.id}><b>{x.staff_name} · ₹{Number(x.target_received_commission).toLocaleString('en-IN')}</b><small>{x.period_start} to {x.period_end} · {x.is_locked ? 'Locked' : 'Open'}</small></article>)}</div>
              <hr />
              <form className="target-form" onSubmit={saveCommissionReceipt}>
                <h3>Record received business commission</h3>
                <label>Converted Lead<select value={receiptForm.lead_id} onChange={e => setReceiptForm({ ...receiptForm, lead_id: e.target.value })} required><option value="">Select Lead</option>{leads.filter(x => x.lead_status === 'converted').map(x => <option key={x.id} value={x.id}>{x.lead_code || x.id.slice(0, 8)} · {x.customer?.full_name || 'Customer'}</option>)}</select></label>
                <label>Gross Commission Received (₹)<input type="number" min="0.01" step="0.01" value={receiptForm.gross_amount} onChange={e => setReceiptForm({ ...receiptForm, gross_amount: e.target.value })} required /></label>
                <label>Received date<input type="date" value={receiptForm.received_at} onChange={e => setReceiptForm({ ...receiptForm, received_at: e.target.value })} required /></label>
                <label>Lead Generator<select value={receiptForm.generator_user_id} onChange={e => setReceiptForm({ ...receiptForm, generator_user_id: e.target.value })} required><option value="">Select Generator</option>{revenueUsers.map(x => <option key={x.user_id} value={x.user_id}>{x.full_name} ({x.role})</option>)}</select></label>
                <label>Lead Converter<select value={receiptForm.converter_user_id} onChange={e => setReceiptForm({ ...receiptForm, converter_user_id: e.target.value })} required><option value="">Select Converter</option>{revenueUsers.map(x => <option key={x.user_id} value={x.user_id}>{x.full_name} ({x.role})</option>)}</select></label>
                <label>Receipt reference<input value={receiptForm.receipt_reference} onChange={e => setReceiptForm({ ...receiptForm, receipt_reference: e.target.value })} /></label>
                <label>Notes<textarea rows="2" value={receiptForm.notes} onChange={e => setReceiptForm({ ...receiptForm, notes: e.target.value })} /></label>
                <button disabled={revenueBusy}>Save received commission</button>
              </form>
              <form className="target-form" onSubmit={saveDirectExpenseLink}>
                <h3>Allocate a paid direct expense</h3>
                <label>Commission receipt<select value={expenseForm.receipt_id} onChange={e => setExpenseForm({ ...expenseForm, receipt_id: e.target.value })} required><option value="">Select receipt</option>{commissionReceipts.filter(x => !x.distribution).map(x => <option key={x.id} value={x.id}>₹{Number(x.gross_amount).toLocaleString('en-IN')} · {new Date(x.received_at).toLocaleDateString()}</option>)}</select></label>
                <label>Paid business expense<select value={expenseForm.business_expense_id} onChange={e => setExpenseForm({ ...expenseForm, business_expense_id: e.target.value })} required><option value="">Select expense</option>{businessExpenses.filter(x => !expenseLinks.some(link => link.business_expense_id === x.id)).map(x => <option key={x.id} value={x.id}>{x.expense_category} · ₹{Number(x.amount).toLocaleString('en-IN')} · {x.expense_date}</option>)}</select></label>
                <label>Allocated amount (₹)<input type="number" min="0.01" step="0.01" value={expenseForm.allocated_amount} onChange={e => setExpenseForm({ ...expenseForm, allocated_amount: e.target.value })} required /></label>
                <button disabled={revenueBusy}>Link direct expense</button>
              </form>
              <h3>Received commissions & distributions</h3>
              {commissionReceipts.map(x => <article className="lead" key={x.id}>
                <b>₹{Number(x.gross_amount).toLocaleString('en-IN')} · {new Date(x.received_at).toLocaleDateString()}</b>
                <p>Generator: {x.generator_name} · Converter: {x.converter_name}</p>
                <small>Lead: {x.lead_id.slice(0, 8)} · Ref: {x.receipt_reference || '—'}</small>
                {x.distribution ? <p>Net ₹{Number(x.distribution.net_commission).toLocaleString('en-IN')} · Owner ₹{Number(x.distribution.business_owner_share).toLocaleString('en-IN')} · Team Pool ₹{Number(x.distribution.team_pool).toLocaleString('en-IN')} · Retained ₹{Number(x.distribution.retained_team_share).toLocaleString('en-IN')}</p> : <button className="small" disabled={revenueBusy} onClick={() => createDistribution(x.id)}>Calculate & create payout records</button>}
              </article>)}
              {!commissionReceipts.length && <p className="empty">No business commission receipts recorded yet.</p>}
            </section>}
            {isAdmin && <section className="card"><h2>Business expenses</h2>
              <form className="target-form" onSubmit={saveBusinessExpense}>
                <label>Expense category<select value={expenseEntry.expense_category} onChange={e=>setExpenseEntry(v=>({...v,expense_category:e.target.value}))}>{['Office','Rent','Electricity','Internet','Marketing','Travel','Staff','Software','Bank Charges','Other'].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
                <label>Description *<input value={expenseEntry.description} onChange={e=>setExpenseEntry(v=>({...v,description:e.target.value}))} required /></label>
                <label>Amount (₹) *<input type="number" min="0.01" step="0.01" value={expenseEntry.amount} onChange={e=>setExpenseEntry(v=>({...v,amount:e.target.value}))} required /></label>
                <label>Expense date<input type="date" value={expenseEntry.expense_date} onChange={e=>setExpenseEntry(v=>({...v,expense_date:e.target.value}))} required /></label>
                <label>Payment status<select value={expenseEntry.payment_status} onChange={e=>setExpenseEntry(v=>({...v,payment_status:e.target.value}))}><option value="pending">Pending</option><option value="paid">Paid</option></select></label>
                <button disabled={expenseBusy}>{expenseBusy?'Saving…':'Add business expense'}</button>
              </form>
              {financeData.expenses.map(x => <article className="lead" key={x.id}><b>{x.expense_category} · ₹{Number(x.amount).toLocaleString('en-IN')}</b><p>{x.description}</p><small>{x.expense_date} · {x.payment_status}</small><label>Payment status<select value={x.payment_status} onChange={e=>updateExpenseStatus(x,e.target.value)}><option value="pending">Pending</option><option value="paid">Paid</option><option value="cancelled">Cancelled</option></select></label></article>)}{!financeData.expenses.length && <p className="empty">No expense records available.</p>}</section>}
            {financeData.transactions.length > 0 && <section className="card"><h2>{isAdmin ? 'Business transactions' : 'My transactions'}</h2>{financeData.transactions.map(x => <article className="lead" key={x.id}><b>{x.category} · ₹{Number(x.amount).toLocaleString('en-IN')}</b><p>{x.description || x.transaction_type}</p><small>{x.transaction_date} · {x.payment_status}</small></article>)}</section>}
            {financeData.commissions.length > 0 && <section className="card"><h2>{isAdmin ? 'Commission register' : 'My commissions'}</h2>{financeData.commissions.map(x => <article className="lead" key={x.id}><b>₹{Number(x.commission_amount).toLocaleString('en-IN')} · {x.commission_status}</b><p>{x.notes || 'Commission record'}</p><small>Earned: {x.earned_at ? new Date(x.earned_at).toLocaleDateString() : '—'} · Received: {x.received_at ? new Date(x.received_at).toLocaleDateString() : 'Pending'}</small></article>)}</section>}
            {financeData.incentives.length > 0 && <section className="card"><h2>Incentives</h2>{financeData.incentives.map(x => <article className="lead" key={x.id}><b>₹{Number(x.incentive_amount).toLocaleString('en-IN')} · {x.incentive_status}</b><p>{x.target_description || 'Incentive'}</p><small>{x.period_start} to {x.period_end} · Paid: {x.paid_at ? new Date(x.paid_at).toLocaleDateString() : 'Pending'}</small></article>)}</section>}
            {financeData.salaries.length > 0 && <section className="card"><h2>{isAdmin ? 'Salary register' : 'My salary records'}</h2>{financeData.salaries.map(x => <article className="lead" key={x.id}><b>₹{Number(x.salary_amount).toLocaleString('en-IN')} · {x.salary_status}</b><p>{x.notes || 'Salary record'}</p><small>{x.period_start} to {x.period_end} · Paid: {x.paid_at ? new Date(x.paid_at).toLocaleDateString() : 'Pending'}</small></article>)}</section>}
            {!financeData.transactions.length && !financeData.expenses.length && !financeData.commissions.length && !financeData.incentives.length && !financeData.salaries.length && <p className="empty">No financial records are visible for this account yet.</p>}
          </>}
        </> : <><div className="heading"><div><span className="eyebrow">CUSTOMER MANAGEMENT</span><h1>CRM & Leads</h1></div><button className="secondary" onClick={() => setPage('Dashboard')}>← Dashboard</button></div>
          <div className="crm">{savedLeadSummary && <section className="saved-lead-banner"><div><span className="eyebrow">LEAD SAVED SUCCESSFULLY</span><b>{savedLeadSummary.name}</b><small>Customer ID: <b>{savedLeadSummary.customerCode || "Loading…"}</b> · {savedLeadSummary.mobile} · Lead ID: {savedLeadSummary.id.slice(0,8).toUpperCase()}</small></div><div className="saved-status"><small>Current lead status</small><strong>{savedLeadSummary.status.replaceAll('_',' ')}</strong></div></section>}<form className="card" onSubmit={saveLead}><h2>Add a lead</h2><div className="customer-name-row">
            <label>First name *<input value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value.replace(/[^\p{L}\p{M}]/gu, '') })} maxLength="60" autoComplete="given-name" required /></label>
            <label>Middle name<input value={form.middle_name} onChange={e => setForm({ ...form, middle_name: e.target.value.replace(/[^\p{L}\p{M}]/gu, '') })} maxLength="60" /></label>
            <label>Last name *<input value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value.replace(/[^\p{L}\p{M}]/gu, '') })} maxLength="60" autoComplete="family-name" required /></label></div>
            <label>Full name (Automatically generated)<input value={[form.first_name, form.middle_name, form.last_name].filter(Boolean).join(' ').toUpperCase()} readOnly placeholder="Full name will appear here" /></label>
            <label>Mobile number *<input value={form.mobile_number} onChange={e => setForm({ ...form, mobile_number: e.target.value.replace(/\D/g, '').slice(0, 10) })} inputMode="numeric" maxLength="10" placeholder="10-digit mobile" required /></label>
            <label>Mother Name<input value={form.mother_name} onChange={e=>{setForm(v=>({...v,mother_name:e.target.value.toUpperCase()}));setSelectedExistingCustomerId("");}} placeholder="Mother full name" /></label>
            <label>PAN Number<input value={form.pan_number} onChange={e=>{setForm(v=>({...v,pan_number:e.target.value.toUpperCase().replace(/\s/g,"").slice(0,10)}));setSelectedExistingCustomerId("");}} maxLength="10" placeholder="ABCDE1234F" /></label>
            <button type="button" className="secondary small" disabled={!/^\d{10}$/.test(form.mobile_number)} onClick={async()=>{const {data,error}=await supabase.from("customers").select("id,customer_code,full_name,mobile_number,mother_name").eq("mobile_number",form.mobile_number).limit(10);if(error){setNotice({type:"error",text:"Customer lookup failed: "+error.message});return;}setCustomerMatches(data||[]);setSelectedExistingCustomerId("");if(!(data||[]).length)setNotice({type:"success",text:"No existing customer found. A new Customer ID will be created."});}}>Check existing customer</button>
            {customerMatches.length>0 && <section className="service-form"><h3>Existing customer match — confirm carefully</h3><p className="muted">Select only when Mobile, Mother Name and PAN all match. Otherwise leave unselected to create a separate Customer ID.</p>{customerMatches.map(c=><label key={c.id} className="document-check"><input type="radio" name="existingCustomer" checked={selectedExistingCustomerId===c.id} onChange={()=>setSelectedExistingCustomerId(c.id)} /><span>{c.customer_code} · {c.full_name} · Mother: {c.mother_name||"—"}</span></label>)}</section>}
            <label>Email ID<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value.trimStart() })} maxLength="254" autoComplete="email" pattern="^[^\s@]+@[^\s@]+\.[^\s@]+$" placeholder="name@example.com" /></label>
            <section className="service-form"><h3>Customer Location (All India)</h3>
              <label>State / Union Territory *<select required value={form.state_code} onChange={e=>{const x=indiaStates.find(v=>String(v.code)===e.target.value);setForm(v=>({...v,state_code:e.target.value,state_name:x?.name||'',district_code:'',district_name:'',taluka_code:'',taluka_name:'',post_office:''}));setPostOffices([]);}}><option value="">Select State</option>{indiaStates.map(x=><option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
              <label>District *<select required disabled={!form.state_code} value={form.district_code} onChange={e=>{const x=indiaDistricts.find(v=>String(v.code)===e.target.value);setForm(v=>({...v,district_code:e.target.value,district_name:x?.name||'',taluka_code:'',taluka_name:'',post_office:''}));setPostOffices([]);}}><option value="">Select District</option>{indiaDistricts.map(x=><option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
              <label>Taluka / Tehsil / Sub-district *<select required disabled={!form.district_code} value={form.taluka_code} onChange={e=>{const x=indiaTalukas.find(v=>String(v.code)===e.target.value);setForm(v=>({...v,taluka_code:e.target.value,taluka_name:x?.name||''}));}}><option value="">Select Taluka</option>{indiaTalukas.map(x=><option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
              <label>PIN Code *<input required inputMode="numeric" maxLength="6" value={form.pincode} onChange={e=>setForm(v=>({...v,pincode:e.target.value.replace(/\D/g,'').slice(0,6),post_office:''}))} placeholder="6-digit PIN code" /></label>
              <label>Town / Village / Post Office *<select required disabled={postOffices.length===0} value={form.post_office} onChange={e=>setForm(v=>({...v,post_office:e.target.value}))}><option value="">{locationLoading?'Looking up PIN…':'Select Town / Village'}</option>{postOffices.filter(x=>(!form.state_name||x.State?.toLowerCase()===form.state_name.toLowerCase())&&(!form.district_name||x.District?.toLowerCase()===form.district_name.toLowerCase())).map((x,i)=><option key={x.Name+'-'+i} value={x.Name}>{x.Name} ({x.BranchType})</option>)}</select></label>
              <small className="muted">Town/Village options are loaded from India Post using the entered PIN code.</small>
            </section>
            <label>Service category *<select value={form.category_id} onChange={e => { setForm(v => ({ ...v, category_id: e.target.value, subcategory_id: '', service_id: '' })); setSubcategoryServices([]); setServiceFields([]); setServiceDocuments([]); setServiceAnswers({}); }} required><option value="">Select category</option>{categories.map(x => <option key={x.id} value={x.id}>{x.category_name}</option>)}</select></label>
            <label>Service subcategory *<select value={form.subcategory_id} onChange={async e => { const subcategoryId=e.target.value; setForm(v => ({ ...v, subcategory_id: subcategoryId, service_id: '' })); setSubcategoryServices([]); setServiceFields([]); setServiceDocuments([]); setServiceAnswers({}); if(!subcategoryId)return; setServicesLoading(true); const {data,error}=await supabase.from('service_catalog').select('id,subcategory_id,service_name,service_code,service_charge,is_active').eq('subcategory_id',subcategoryId).eq('is_active',true).order('service_name'); setServicesLoading(false); if(error){setNotice({type:'error',text:'Services could not load: '+error.message});return;} const rows=data||[]; setSubcategoryServices(rows); if(rows.length===1){const id=rows[0].id;setForm(v=>({...v,service_id:id}));await loadSelectedServiceDetails(id);} }} required disabled={!form.category_id}><option value="">Select subcategory</option>{subcategories.filter(x => x.category_id === form.category_id).map(x => <option key={x.id} value={x.id}>{x.subcategory_name}</option>)}</select></label>
            {!!form.subcategory_id && <label>Service *{servicesLoading ? <span className="muted"> Loading services…</span> : subcategoryServices.length===1 ? <span className="muted"> Automatically selected</span> : null}<select value={form.service_id} onChange={e => { const id = e.target.value; setForm(v => ({ ...v, service_id: id })); loadSelectedServiceDetails(id); }} required disabled={servicesLoading || !form.subcategory_id || subcategoryServices.length===1}><option value="">{servicesLoading?'Loading…':subcategoryServices.length?'Select service':'No active services found'}</option>{subcategoryServices.map(x => <option key={x.id} value={x.id}>{x.service_name}</option>)}</select></label>}
            {!!serviceFields.filter(field => { if (field.field_key === 'preferred_lender') return false;
              const selectedService = services.find(x => x.id === form.service_id)?.service_name || '';
              const isBusinessLoan = ['Business Loan Application Assistance', 'Startup Business Loan Assistance'].includes(selectedService);
              if (isBusinessLoan && ['applicant_type', 'date_of_birth', 'monthly_income'].includes(field.field_key)) return false;
              const category = serviceAnswers.employment_type || '';
              const personalFields = {
                'Salaried': ['organization_type','organization_name','designation','work_experience','monthly_income'],
                'Self-Employed Professional': ['professional_type','practice_experience','annual_income'],
                'Business Owner': ['business_constitution','business_name','business_vintage','annual_turnover'],
                'Pensioner': ['pension_type','pension_bank','monthly_pension']
              };
              const homeFields = {
                'Salaried': ['organization_type','organization_name','designation','work_experience','monthly_income'],
                'Self-Employed Professional': ['professional_type','practice_experience','annual_income'],
                'Self-Employed Business Owner': ['business_constitution','business_name','business_vintage','annual_turnover'],
                'NRI / PIO / OCI': ['residency_status','country_of_residence','overseas_employment_type','overseas_employer_business','overseas_work_experience','foreign_monthly_income','income_currency','indian_bank_account_type'],
                'Pensioner': ['pension_type','pension_bank','monthly_pension']
              };
              const isPersonalLoan = selectedService === 'Personal Loan Application Assistance';
              const isHomeLoan = selectedService === 'Home Loan Application Assistance';
              const categoryMap = isHomeLoan ? homeFields : personalFields;
              const categoryKeys = Object.values(categoryMap).flat();
              if ((isPersonalLoan || isHomeLoan) && categoryKeys.includes(field.field_key)) {
                return (categoryMap[category] || []).includes(field.field_key);
              }
              if (isHomeLoan && field.field_key === 'monthly_income') return category === 'Salaried';
              if (field.field_key === 'date_of_birth') return (serviceAnswers.applicant_type || '') !== 'Business';
              if (['firm_name','business_constitution','business_registration_number','business_pan','gstin','business_address','business_start_date'].includes(field.field_key)) return serviceAnswers.applicant_type === 'Business';
              return true;
            }).length && <section className="service-form"><h3>{serviceAnswers.applicant_type === 'Business' ? 'Business / Firm Details' : 'Service-specific details'}</h3>{serviceFields.filter(field => { if (field.field_key === 'preferred_lender') return false;
              const selectedService = services.find(x => x.id === form.service_id)?.service_name || '';
              const isBusinessLoan = ['Business Loan Application Assistance', 'Startup Business Loan Assistance'].includes(selectedService);
              if (isBusinessLoan && ['applicant_type', 'date_of_birth', 'monthly_income'].includes(field.field_key)) return false;
              const category = serviceAnswers.employment_type || '';
              const personalFields = {
                'Salaried': ['organization_type','organization_name','designation','work_experience','monthly_income'],
                'Self-Employed Professional': ['professional_type','practice_experience','annual_income'],
                'Business Owner': ['business_constitution','business_name','business_vintage','annual_turnover'],
                'Pensioner': ['pension_type','pension_bank','monthly_pension']
              };
              const homeFields = {
                'Salaried': ['organization_type','organization_name','designation','work_experience','monthly_income'],
                'Self-Employed Professional': ['professional_type','practice_experience','annual_income'],
                'Self-Employed Business Owner': ['business_constitution','business_name','business_vintage','annual_turnover'],
                'NRI / PIO / OCI': ['residency_status','country_of_residence','overseas_employment_type','overseas_employer_business','overseas_work_experience','foreign_monthly_income','income_currency','indian_bank_account_type'],
                'Pensioner': ['pension_type','pension_bank','monthly_pension']
              };
              const isPersonalLoan = selectedService === 'Personal Loan Application Assistance';
              const isHomeLoan = selectedService === 'Home Loan Application Assistance';
              const categoryMap = isHomeLoan ? homeFields : personalFields;
              const categoryKeys = Object.values(categoryMap).flat();
              if ((isPersonalLoan || isHomeLoan) && categoryKeys.includes(field.field_key)) {
                return (categoryMap[category] || []).includes(field.field_key);
              }
              if (isHomeLoan && field.field_key === 'monthly_income') return category === 'Salaried';
              if (field.field_key === 'date_of_birth') return (serviceAnswers.applicant_type || '') !== 'Business';
              if (['firm_name','business_constitution','business_registration_number','business_pan','gstin','business_address','business_start_date'].includes(field.field_key)) return serviceAnswers.applicant_type === 'Business';
              return true;
            }).map(field => <label key={field.id}>{field.field_label}{field.is_required ? ' *' : ''}{['select','radio'].includes(field.field_type) ? <select required={field.is_required} value={serviceAnswers[field.field_key] || ''} onChange={e => setServiceAnswers(v => ({ ...v, [field.field_key]: e.target.value }))}><option value="">Select</option>{(Array.isArray(field.options) ? field.options : []).map((o,i) => <option key={i} value={typeof o === 'string' ? o : o.value ?? o.label}>{typeof o === 'string' ? o : o.label ?? o.value}</option>)}</select> : field.field_type === 'textarea' ? <textarea required={field.is_required} value={serviceAnswers[field.field_key] || ''} onChange={e => setServiceAnswers(v => ({ ...v, [field.field_key]: e.target.value }))} /> : field.field_type === 'checkbox' ? <input type="checkbox" required={field.is_required} checked={serviceAnswers[field.field_key] === 'true'} onChange={e => setServiceAnswers(v => ({ ...v, [field.field_key]: String(e.target.checked) }))} /> : <input type={field.field_type === 'phone' ? 'tel' : ['number','email','date','tel','url'].includes(field.field_type) ? field.field_type : 'text'} inputMode={field.field_type === 'phone' ? 'numeric' : undefined} maxLength={field.field_type === 'phone' ? 10 : undefined} required={field.is_required} value={serviceAnswers[field.field_key] || ''} onChange={e => setServiceAnswers(v => ({ ...v, [field.field_key]: field.field_type === 'phone' ? e.target.value.replace(/\D/g, '').slice(0,10) : e.target.value }))} />}</label>)}</section>}
            {services.find(x => x.id === form.service_id)?.service_name === 'Personal Loan Application Assistance' && serviceAnswers.applicant_type === 'Joint Applicant' && <section className="service-form"><h3>Second Applicant / Joint Applicant Details</h3>
              <label>Joint Applicant Full Name *<input value={serviceAnswers.joint_applicant_name || ''} onChange={e => setServiceAnswers(v => ({ ...v, joint_applicant_name: e.target.value.replace(/[^\\p{L}\\p{M} ]/gu, '').toUpperCase() }))} required /></label>
              <label>Joint Applicant Date of Birth<input type="date" value={serviceAnswers.joint_date_of_birth || ''} onChange={e => setServiceAnswers(v => ({ ...v, joint_date_of_birth: e.target.value }))} /></label>
              <label>Joint Applicant Employment Type *<select required value={serviceAnswers.joint_employment_type || ''} onChange={e => setServiceAnswers(v => ({ ...v, joint_employment_type: e.target.value }))}><option value="">Select</option>{(serviceFields.find(x => x.field_key === 'employment_type')?.options || []).map((o,i) => <option key={i} value={typeof o === 'string' ? o : o.value ?? o.label}>{typeof o === 'string' ? o : o.label ?? o.value}</option>)}</select></label>
              <label>Joint Applicant Monthly Income *<input type="number" min="0" value={serviceAnswers.joint_monthly_income || ''} onChange={e => setServiceAnswers(v => ({ ...v, joint_monthly_income: e.target.value }))} required /></label>
              <label>Joint Applicant Existing Monthly EMI<input type="number" min="0" value={serviceAnswers.joint_existing_emi || ''} onChange={e => setServiceAnswers(v => ({ ...v, joint_existing_emi: e.target.value }))} /></label>
              <label>Joint Applicant CIBIL Score<input type="number" min="300" max="900" value={serviceAnswers.joint_cibil_score || ''} onChange={e => setServiceAnswers(v => ({ ...v, joint_cibil_score: e.target.value }))} /></label>
            </section>}
            {!!serviceDocuments.length && <section className="service-form"><h3>Document checklist</h3>{serviceDocuments.map(doc => <label className="document-check" key={doc.id}><input type="checkbox" checked={!!checkedDocuments[doc.id]} onChange={e => setCheckedDocuments(v => ({ ...v, [doc.id]: e.target.checked }))} /><span>{doc.document_name}{doc.is_mandatory ? ' *' : ' (Optional)'}</span></label>)}</section>}
            <label>Lead status *<select required value={form.lead_status} onChange={e => setForm({ ...form, lead_status: e.target.value })}>{STATUSES.map(x => <option key={x} value={x}>{x.replaceAll('_', ' ')}</option>)}</select></label>
            <label>Next follow-up<input type="date" value={form.next_followup_at} onChange={e => setForm({ ...form, next_followup_at: e.target.value })} /></label>
            {serviceFields.find(field => field.field_key === 'preferred_lender') && <label>Preferred Bank / NBFC<input type="text" value={serviceAnswers.preferred_lender || ''} onChange={e => setServiceAnswers(v => ({ ...v, preferred_lender: e.target.value }))} /></label>}
            <label>Notes<textarea rows="3" value={form.lead_description} onChange={e => setForm({ ...form, lead_description: e.target.value })} /></label>
            <button disabled={busy}>{busy ? 'Saving…' : 'Save customer lead'}</button>
          </form>
          <section className="card"><div className="heading"><h2>Lead register</h2><button className="secondary" onClick={loadLeads}>Refresh</button></div>
            <div className="filters"><input placeholder="Search name, mobile or lead code" value={search} onChange={e => setSearch(e.target.value)} /><div className="status-filter-wrap"><button type="button" className="status-filter-trigger" aria-expanded={statusFilterOpen} onClick={() => setStatusFilterOpen(v => !v)}>{statusFilter === 'all' ? 'All Status' : statusFilter.replaceAll('_',' ')} <span>▾</span></button>{statusFilterOpen && <div className="status-filter-menu"><button type="button" className={statusFilter === 'all' ? 'selected' : ''} onClick={() => {setStatusFilter('all');setStatusFilterOpen(false);}}>All Status</button>{STATUSES.map(x => <button type="button" key={x} className={statusFilter === x ? 'selected' : ''} onClick={() => {setStatusFilter(x);setStatusFilterOpen(false);}}>{x.replaceAll('_',' ')}</button>)}</div>}</div></div>
            {visibleLeads.map(lead => <article className="lead" key={lead.id}><div className="heading"><b>{lead.customer?.full_name || 'Customer details restricted'}</b><span className="role">{lead.lead_status}</span></div><p>{lead.customer?.mobile_number || '—'} · {lead.service?.service_name || lead.lead_title || 'Service not set'}</p><small>Follow-up: {lead.next_followup_at ? new Date(lead.next_followup_at).toLocaleDateString() : 'Not scheduled'}</small><button type="button" className="secondary small" onClick={() => openCustomerProfile(lead.customer)}>Customer Profile</button>{isAdmin && <div className="lead-assignment"><select aria-label="Assign lead to team member" value={assignmentTarget[lead.id] ?? lead.assigned_to ?? ''} onChange={e=>setAssignmentTarget(v=>({...v,[lead.id]:e.target.value}))}><option value="">Select assignee</option>{assignmentOptions.map(member=><option key={member.id} value={member.id}>{member.full_name || member.phone || 'Team member'} — {member.roles.join(', ')}</option>)}</select><input placeholder="Assignment reason (optional)" value={assignmentReason[lead.id] || ''} onChange={e=>setAssignmentReason(v=>({...v,[lead.id]:e.target.value}))}/><button className="secondary small" disabled={assigningLeadId===lead.id || !assignmentOptions.length} onClick={()=>assignLead(lead)}>{assigningLeadId===lead.id?'Saving…':'Assign / Reassign'}</button></div>}<button type="button" className="secondary small" onClick={() => openLeadHistory(lead)}>View history</button><div className="status-actions"><select aria-label="Change lead status" value={statusEdits[lead.id] || lead.lead_status} onChange={e => setStatusEdits(current => ({ ...current, [lead.id]: e.target.value }))}>{STATUSES.map(x => <option key={x} value={x}>{x.replaceAll('_', ' ')}</option>)}</select><button className="small" disabled={updatingLeadId === lead.id || (statusEdits[lead.id] || lead.lead_status) === lead.lead_status} onClick={() => updateStatus(lead)}>{updatingLeadId === lead.id ? 'Saving…' : 'Save status'}</button></div></article>)}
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
