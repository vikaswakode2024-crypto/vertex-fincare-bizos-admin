import { useEffect, useMemo, useState } from 'react';
import './LoanManagement.css';

const STAGES = [
  'draft','documents_pending','ready_for_submission','submitted_to_lender',
  'lender_verification','field_verification','credit_assessment','approved',
  'sanctioned','disbursed','rejected','on_hold','withdrawn'
];
const VERIFICATION_TYPES = [
  ['identity_kyc','Identity / KYC'],['address','Address'],['income','Income'],
  ['employment','Employment'],['bank_statement','Bank statement'],
  ['credit_bureau','Credit bureau'],['property','Property'],
  ['vehicle','Vehicle'],['field_visit','Field visit'],['other','Other']
];
const money = value => '₹' + Number(value || 0).toLocaleString('en-IN',{maximumFractionDigits:2});
const pretty = value => String(value || '').replaceAll('_',' ');

export default function LoanManagement({ supabase, user, role, leads = [], onNotice }) {
  const isAdmin = role === 'super_admin' || role === 'business_owner';
  const [tab,setTab] = useState('pipeline');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [lenders,setLenders] = useState([]);
  const [products,setProducts] = useState([]);
  const [services,setServices] = useState([]);
  const [applications,setApplications] = useState([]);
  const [submissions,setSubmissions] = useState([]);
  const [checks,setChecks] = useState([]);
  const [visits,setVisits] = useState([]);
  const [profiles,setProfiles] = useState([]);
  const [receipts,setReceipts] = useState([]);
  const [eligibilityRules,setEligibilityRules] = useState([]);
  const [assessments,setAssessments] = useState([]);
  const [reconciliations,setReconciliations] = useState({});
  const [ruleValueType,setRuleValueType] = useState('number');
  const [ruleForm,setRuleForm] = useState({lender_product_id:'',rule_code:'',rule_name:'',rule_category:'income',field_key:'',operator:'gte',rule_value:'',is_mandatory:true});
  const [history,setHistory] = useState([]);
  const [termEdits,setTermEdits] = useState({});
  const [visitOutcomeEdits,setVisitOutcomeEdits] = useState({});
  const [selectedSubmission,setSelectedSubmission] = useState('');
  const [lenderForm,setLenderForm] = useState({lender_code:'',lender_name:'',lender_type:'bank',website:''});
  const [productForm,setProductForm] = useState({lender_id:'',service_id:'',product_code:'',product_name:'',interest_rate_min:'',interest_rate_max:'',min_loan_amount:'',max_loan_amount:'',tenure_min_months:'',tenure_max_months:''});
  const [submissionForm,setSubmissionForm] = useState({service_application_id:'',lender_id:'',lender_product_id:'',requested_amount:'',status_note:''});
  const [visitForm,setVisitForm] = useState({lead_id:'',submission_id:'',assigned_to:'',scheduled_at:'',visit_type:'customer_visit',visit_address:'',visit_notes:''});
  const [verificationForm,setVerificationForm] = useState({submission_id:'',verification_type:'identity_kyc',review_notes:''});
  const [receiptLink,setReceiptLink] = useState({receipt_id:'',submission_id:''});

  const leadMap = useMemo(()=>new Map(leads.map(x=>[x.id,x])),[leads]);
  const lenderMap = useMemo(()=>new Map(lenders.map(x=>[x.id,x])),[lenders]);
  const productMap = useMemo(()=>new Map(products.map(x=>[x.id,x])),[products]);
  const applicationMap = useMemo(()=>new Map(applications.map(x=>[x.id,x])),[applications]);

  function notify(type,text){ onNotice?.({type,text}); }

  async function refresh(){
    setLoading(true); setError('');
    try {
      const [lr,pr,sr,ar,subr,cr,vr,rr,profileResult,er,asr] = await Promise.all([
        supabase.from('lenders').select('id,lender_code,lender_name,lender_type,website,is_active').order('lender_name'),
        supabase.from('lender_loan_products').select('id,lender_id,service_id,product_code,product_name,interest_rate_min,interest_rate_max,min_loan_amount,max_loan_amount,tenure_min_months,tenure_max_months,is_active').order('product_name'),
        supabase.from('service_catalog').select('id,service_name').eq('is_active',true).order('service_name'),
        supabase.from('service_applications').select('id,application_code,lead_id,customer_id,service_id,application_status,created_at').order('created_at',{ascending:false}).limit(300),
        supabase.from('loan_lender_submissions').select('id,service_application_id,lender_id,lender_product_id,lender_application_reference,requested_amount,approved_amount,interest_rate,tenure_months,pipeline_stage,status_note,expected_commission_amount,submitted_at,decision_at,disbursed_at,created_at').order('created_at',{ascending:false}).limit(300),
        supabase.from('loan_verification_checks').select('id,submission_id,verification_type,verification_status,is_mandatory,review_notes,checked_by,checked_at,created_at').order('created_at',{ascending:false}).limit(500),
        supabase.from('loan_field_visits').select('id,lead_id,submission_id,assigned_to,scheduled_at,visit_type,visit_status,visit_address,visit_outcome,visit_notes,completed_at').order('scheduled_at',{ascending:false}).limit(300),
        isAdmin ? supabase.from('business_commission_receipts').select('id,lead_id,loan_submission_id,gross_amount,received_at,receipt_reference').order('received_at',{ascending:false}).limit(300) : Promise.resolve({data:[],error:null}),
        isAdmin ? supabase.from('profiles').select('id,full_name').order('full_name') : Promise.resolve({data:[],error:null}),
        supabase.from('lender_eligibility_rules').select('id,lender_product_id,rule_code,rule_name,rule_category,field_key,operator,rule_value,is_mandatory,is_active,effective_from,effective_to').order('rule_name'),
        supabase.from('loan_eligibility_assessments').select('id,loan_submission_id,lender_product_id,assessment_status,matched_rules,failed_rules,assessment_notes,assessed_at,assessed_by').order('assessed_at',{ascending:false}).limit(200)
      ]);
      const firstError=[lr,pr,sr,ar,subr,cr,vr,rr,profileResult,er,asr].find(x=>x.error)?.error;
      if(firstError) throw firstError;
      const serviceMap=new Map((sr.data||[]).map(x=>[x.id,x]));
      let authorizedProfiles=profileResult.data||[];
      if(isAdmin){
        const roleResult=await supabase.from('user_roles').select('user_id,roles(role_key)');
        if(roleResult.error) throw roleResult.error;
        const allowedUsers=new Set((roleResult.data||[]).filter(x=>['super_admin','business_owner','partner','staff'].includes(x.roles?.role_key)).map(x=>x.user_id));
        authorizedProfiles=authorizedProfiles.filter(x=>allowedUsers.has(x.id));
      }
      const customerIds=[...new Set((ar.data||[]).map(x=>x.customer_id).filter(Boolean))];
      const customerResult=customerIds.length ? await supabase.from('customers').select('id,full_name,mobile_number').in('id',customerIds) : {data:[],error:null};
      if(customerResult.error) throw customerResult.error;
      const customerMap=new Map((customerResult.data||[]).map(x=>[x.id,x]));
      const visibleApps=(ar.data||[]).filter(x=>/loan|credit|mortgage|vehicle finance|school finance|doctor loan/i.test(serviceMap.get(x.service_id)?.service_name||''));
      const visibleLeads=visibleApps.map(x=>leadMap.get(x.lead_id)).filter(Boolean);
      setLenders(lr.data||[]); setProducts(pr.data||[]); setServices(sr.data||[]);
      setApplications(visibleApps.map(x=>({...x,service:serviceMap.get(x.service_id),customer:customerMap.get(x.customer_id),lead:leadMap.get(x.lead_id)||null})));
      setSubmissions(subr.data||[]); setChecks(cr.data||[]); setVisits(vr.data||[]);
      setReceipts(rr.data||[]); setProfiles(authorizedProfiles);
      setEligibilityRules(er.data||[]); setAssessments(asr.data||[]);
      if(!submissionForm.service_application_id && visibleApps[0]) setSubmissionForm(v=>({...v,service_application_id:visibleApps[0].id}));
      if(!visitForm.lead_id && visibleLeads[0]) setVisitForm(v=>({...v,lead_id:visibleLeads[0].id,assigned_to:user.id}));
    } catch(e) { setError(e.message||'Loan data could not load.'); }
    finally { setLoading(false); }
  }

  useEffect(()=>{refresh();},[user?.id,role]);

  async function loadHistory(submissionId){
    setSelectedSubmission(submissionId);
    const {data,error}=await supabase.from('loan_lender_stage_history').select('id,previous_stage,new_stage,changed_by,change_reason,changed_at').eq('submission_id',submissionId).order('changed_at',{ascending:false});
    if(error) notify('error','Stage history could not load: '+error.message);
    else setHistory(data||[]);
  }

  async function saveEligibilityRule(e){
    e.preventDefault(); if(!isAdmin)return;
    let value={};
    try{
      if(!['exists','not_exists'].includes(ruleForm.operator)){
        if(ruleForm.rule_value.trim()==='') throw new Error('Enter a rule value.');
        value=ruleValueType==='number'?Number(ruleForm.rule_value):ruleValueType==='json'?JSON.parse(ruleForm.rule_value):ruleForm.rule_value;
        if(ruleValueType==='number'&&!Number.isFinite(value)) throw new Error('Enter a valid numeric rule value.');
      }
    }catch(err){notify('error','Rule value is invalid: '+err.message);return;}
    setBusy(true);
    const {error}=await supabase.from('lender_eligibility_rules').insert({
      lender_product_id:ruleForm.lender_product_id,rule_code:ruleForm.rule_code.trim().toUpperCase(),
      rule_name:ruleForm.rule_name.trim(),rule_category:ruleForm.rule_category.trim().toLowerCase(),
      field_key:ruleForm.field_key.trim(),operator:ruleForm.operator,rule_value:value,
      is_mandatory:ruleForm.is_mandatory,is_active:true
    });
    if(error)notify('error','Eligibility rule not saved: '+error.message);
    else {setRuleForm({lender_product_id:'',rule_code:'',rule_name:'',rule_category:'income',field_key:'',operator:'gte',rule_value:'',is_mandatory:true});notify('success','Eligibility rule saved.');await refresh();}
    setBusy(false);
  }

  async function runEligibility(row){
    setBusy(true);
    const {error}=await supabase.rpc('evaluate_lender_eligibility',{p_submission_id:row.id,p_notes:null});
    if(error)notify('error','Eligibility assessment failed: '+error.message);
    else {notify('success','Eligibility assessment completed.');await refresh();}
    setBusy(false);
  }

  async function saveLender(e){
    e.preventDefault(); if(!isAdmin)return;
    setBusy(true);
    const {error}=await supabase.from('lenders').insert({...lenderForm,lender_code:lenderForm.lender_code.trim().toUpperCase(),lender_name:lenderForm.lender_name.trim(),website:lenderForm.website.trim()||null,is_active:true});
    if(error)notify('error','Lender not saved: '+error.message);
    else {setLenderForm({lender_code:'',lender_name:'',lender_type:'bank',website:''});notify('success','Lender saved.');await refresh();}
    setBusy(false);
  }

  async function saveProduct(e){
    e.preventDefault(); if(!isAdmin)return;
    setBusy(true);
    const payload={...productForm,product_code:productForm.product_code.trim().toUpperCase(),product_name:productForm.product_name.trim(),
      interest_rate_min:productForm.interest_rate_min===''?null:Number(productForm.interest_rate_min),
      interest_rate_max:productForm.interest_rate_max===''?null:Number(productForm.interest_rate_max),
      min_loan_amount:productForm.min_loan_amount===''?null:Number(productForm.min_loan_amount),
      max_loan_amount:productForm.max_loan_amount===''?null:Number(productForm.max_loan_amount),
      tenure_min_months:productForm.tenure_min_months===''?null:Number(productForm.tenure_min_months),
      tenure_max_months:productForm.tenure_max_months===''?null:Number(productForm.tenure_max_months),is_active:true};
    const {error}=await supabase.from('lender_loan_products').insert(payload);
    if(error)notify('error','Loan product not saved: '+error.message);
    else {setProductForm({lender_id:'',service_id:'',product_code:'',product_name:'',interest_rate_min:'',interest_rate_max:'',min_loan_amount:'',max_loan_amount:'',tenure_min_months:'',tenure_max_months:''});notify('success','Lender loan product saved.');await refresh();}
    setBusy(false);
  }

  async function createSubmission(e){
    e.preventDefault();
    if(!submissionForm.service_application_id||!submissionForm.lender_id||Number(submissionForm.requested_amount)<=0)return;
    setBusy(true);
    const {error}=await supabase.from('loan_lender_submissions').insert({
      ...submissionForm,lender_product_id:submissionForm.lender_product_id||null,
      requested_amount:Number(submissionForm.requested_amount),created_by:user.id,updated_by:user.id
    });
    if(error)notify('error','Lender submission could not be created: '+error.message);
    else {setSubmissionForm(v=>({...v,requested_amount:'',status_note:''}));notify('success','Lender submission created.');await refresh();}
    setBusy(false);
  }

  async function saveLoanTerms(row){
    const edit=termEdits[row.id]||{};
    const {error}=await supabase.from('loan_lender_submissions').update({
      approved_amount:edit.approved_amount===''?null:(edit.approved_amount==null?row.approved_amount:Number(edit.approved_amount)),
      interest_rate:edit.interest_rate===''?null:(edit.interest_rate==null?row.interest_rate:Number(edit.interest_rate)),
      tenure_months:edit.tenure_months===''?null:(edit.tenure_months==null?row.tenure_months:Number(edit.tenure_months)),
      expected_commission_amount:edit.expected_commission_amount===''?null:(edit.expected_commission_amount==null?row.expected_commission_amount:Number(edit.expected_commission_amount)),
      lender_application_reference:edit.lender_application_reference==null?row.lender_application_reference:edit.lender_application_reference,
      updated_by:user.id
    }).eq('id',row.id);
    if(error)notify('error','Loan terms not saved: '+error.message);
    else {notify('success','Lender terms saved.');setTermEdits(v=>({...v,[row.id]:{}}));await refresh();}
  }

  async function saveVisitOutcome(row){
    const {error}=await supabase.from('loan_field_visits').update({visit_outcome:visitOutcomeEdits[row.id]??row.visit_outcome??''}).eq('id',row.id);
    if(error)notify('error','Visit outcome not saved: '+error.message);
    else {notify('success','Field visit outcome saved.');await refresh();}
  }

  async function updateStage(row,next){
    if(!window.confirm('Change lender pipeline stage to '+pretty(next)+'?'))return;
    setBusy(true);
    const {error}=await supabase.from('loan_lender_submissions').update({pipeline_stage:next,status_note:row.status_note||null,updated_by:user.id}).eq('id',row.id);
    if(error)notify('error','Stage update failed: '+error.message);
    else {notify('success','Lender pipeline stage updated and history logged.');await refresh();await loadHistory(row.id);}
    setBusy(false);
  }

  async function addVerification(e){
    e.preventDefault(); if(!verificationForm.submission_id)return;
    setBusy(true);
    const {error}=await supabase.from('loan_verification_checks').insert({...verificationForm,created_by:user.id,updated_by:user.id});
    if(error)notify('error','Verification check not saved: '+error.message);
    else {setVerificationForm(v=>({...v,review_notes:''}));notify('success','Verification check added.');await refresh();}
    setBusy(false);
  }

  async function updateVerification(row,next){
    setBusy(true);
    const {error}=await supabase.from('loan_verification_checks').update({verification_status:next,review_notes:row.review_notes||null,updated_by:user.id}).eq('id',row.id);
    if(error)notify('error','Verification update failed: '+error.message);
    else {notify('success','Verification status updated and audited.');await refresh();}
    setBusy(false);
  }

  async function createVisit(e){
    e.preventDefault();
    if(!visitForm.lead_id||!visitForm.scheduled_at)return;
    setBusy(true);
    const {error}=await supabase.from('loan_field_visits').insert({
      ...visitForm,submission_id:visitForm.submission_id||null,
      assigned_to:isAdmin?(visitForm.assigned_to||user.id):user.id,
      scheduled_at:new Date(visitForm.scheduled_at).toISOString(),created_by:user.id
    });
    if(error)notify('error','Field visit not saved: '+error.message);
    else {setVisitForm(v=>({...v,submission_id:'',scheduled_at:'',visit_address:'',visit_notes:''}));notify('success','Field visit scheduled.');await refresh();}
    setBusy(false);
  }

  async function updateVisit(row,next){
    setBusy(true);
    const {error}=await supabase.from('loan_field_visits').update({visit_status:next,updated_at:new Date().toISOString()}).eq('id',row.id);
    if(error)notify('error','Field visit update failed: '+error.message);
    else {notify('success','Field visit updated.');await refresh();}
    setBusy(false);
  }

  async function loadCommissionReconciliation(row){
    const {data,error}=await supabase.rpc('get_loan_commission_reconciliation',{p_submission_id:row.id});
    if(error)notify('error','Commission reconciliation failed: '+error.message);
    else setReconciliations(v=>({...v,[row.id]:data?.[0]||null}));
  }

  async function linkReceipt(e){
    e.preventDefault(); if(!isAdmin||!receiptLink.receipt_id||!receiptLink.submission_id)return;
    setBusy(true);
    const {error}=await supabase.from('business_commission_receipts').update({loan_submission_id:receiptLink.submission_id}).eq('id',receiptLink.receipt_id);
    if(error)notify('error','Receipt could not be linked: '+error.message);
    else {notify('success','Commission receipt linked to lender submission. Existing revenue distribution remains unchanged.');setReceiptLink({receipt_id:'',submission_id:''});await refresh();}
    setBusy(false);
  }

  const currentProducts=products.filter(p=>p.lender_id===submissionForm.lender_id && (!submissionForm.service_application_id || p.service_id===applicationMap.get(submissionForm.service_application_id)?.service_id));
  const activeApplications=applications.filter(a=>a.application_status!=='closed'&&a.application_status!=='rejected');
  const visitLeadOptions=leads.filter(l=>l.lead_status!=='lost');
  const selectedRow=submissions.find(x=>x.id===selectedSubmission);

  if(loading)return <section className="lm-shell"><p>Loading DSA + Loan Management Engine…</p></section>;

  return <section className="lm-shell">
    <div className="lm-heading"><div><span className="lm-eyebrow">DSA OPERATIONS ENGINE</span><h1>Loan Management</h1><p>Lender pipeline · verification · field visits · commission linkage</p></div><button type="button" className="secondary" onClick={refresh} disabled={busy}>Refresh</button></div>
    {error&&<div className="lm-error">{error}</div>}
    <div className="lm-tabs">
      <button className={tab==='pipeline'?'active':''} onClick={()=>setTab('pipeline')}>Loan Pipeline</button>
      <button className={tab==='verification'?'active':''} onClick={()=>setTab('verification')}>Verification</button>
      <button className={tab==='eligibility'?'active':''} onClick={()=>setTab('eligibility')}>Eligibility</button>
      <button className={tab==='visits'?'active':''} onClick={()=>setTab('visits')}>Field Visits</button>
      <button className={tab==='lenders'?'active':''} onClick={()=>setTab('lenders')}>Lender Master</button>
    </div>

    {tab==='pipeline'&&<>
      <div className="lm-metrics"><article><small>Visible loan applications</small><b>{applications.length}</b></article><article><small>Lender submissions</small><b>{submissions.length}</b></article><article><small>In review</small><b>{submissions.filter(x=>['lender_verification','field_verification','credit_assessment'].includes(x.pipeline_stage)).length}</b></article><article><small>Disbursed</small><b>{submissions.filter(x=>x.pipeline_stage==='disbursed').length}</b></article></div>
      <section className="lm-card"><h2>Create lender submission</h2>
        {!activeApplications.length?<p className="lm-muted">No visible active loan applications. Convert an eligible loan lead first.</p>:<form className="lm-form" onSubmit={createSubmission}>
          <label>Loan application<select required value={submissionForm.service_application_id} onChange={e=>setSubmissionForm(v=>({...v,service_application_id:e.target.value,lender_product_id:''}))}><option value="">Select application</option>{activeApplications.map(a=><option key={a.id} value={a.id}>{a.application_code||a.id.slice(0,8)} · {a.customer?.full_name||'Customer'} · {a.service?.service_name||'Loan service'}</option>)}</select></label>
          <label>Lender<select required value={submissionForm.lender_id} onChange={e=>setSubmissionForm(v=>({...v,lender_id:e.target.value,lender_product_id:''}))}><option value="">Select lender</option>{lenders.filter(x=>x.is_active).map(x=><option key={x.id} value={x.id}>{x.lender_name}</option>)}</select></label>
          <label>Lender product<select value={submissionForm.lender_product_id} onChange={e=>setSubmissionForm(v=>({...v,lender_product_id:e.target.value}))}><option value="">Select product (optional)</option>{currentProducts.map(x=><option key={x.id} value={x.id}>{x.product_name}</option>)}</select></label>
          <label>Requested loan amount (₹)<input required type="number" min="1" step="0.01" value={submissionForm.requested_amount} onChange={e=>setSubmissionForm(v=>({...v,requested_amount:e.target.value}))}/></label>
          <label>Notes<textarea rows="2" value={submissionForm.status_note} onChange={e=>setSubmissionForm(v=>({...v,status_note:e.target.value}))}/></label>
          <button disabled={busy||!lenders.length}>Create lender submission</button>
        </form>}
      </section>
      <section className="lm-card"><h2>Lender-wise pipeline</h2>
        {!submissions.length?<p className="lm-muted">No lender submissions yet.</p>:submissions.map(row=>{const app=applicationMap.get(row.service_application_id);return <article className="lm-submission" key={row.id}>
          <div className="lm-row"><div><b>{app?.customer?.full_name||'Customer'}</b><small>{app?.application_code||row.service_application_id.slice(0,8)} · {app?.service?.service_name||'Loan application'}</small></div><span className="lm-stage">{pretty(row.pipeline_stage)}</span></div>
          <p><b>{lenderMap.get(row.lender_id)?.lender_name||'Lender'}</b>{row.lender_product_id?' · '+(productMap.get(row.lender_product_id)?.product_name||'Product'):''}</p>
          <div className="lm-facts"><span>Requested <b>{money(row.requested_amount)}</b></span><span>Approved <b>{row.approved_amount==null?'—':money(row.approved_amount)}</b></span><span>Tenure <b>{row.tenure_months?row.tenure_months+' months':'—'}</b></span></div>
          <div className="lm-form">
            <label>Approved amount (₹)<input type="number" min="0" step="0.01" value={termEdits[row.id]?.approved_amount??row.approved_amount??''} onChange={e=>setTermEdits(v=>({...v,[row.id]:{...v[row.id],approved_amount:e.target.value}}))}/></label>
            <label>Interest rate (%)<input type="number" min="0" max="100" step="0.01" value={termEdits[row.id]?.interest_rate??row.interest_rate??''} onChange={e=>setTermEdits(v=>({...v,[row.id]:{...v[row.id],interest_rate:e.target.value}}))}/></label>
            <label>Tenure (months)<input type="number" min="1" step="1" value={termEdits[row.id]?.tenure_months??row.tenure_months??''} onChange={e=>setTermEdits(v=>({...v,[row.id]:{...v[row.id],tenure_months:e.target.value}}))}/></label>
            {isAdmin&&<label>Expected lender commission (₹)<input type="number" min="0" step="0.01" value={termEdits[row.id]?.expected_commission_amount??row.expected_commission_amount??''} onChange={e=>setTermEdits(v=>({...v,[row.id]:{...v[row.id],expected_commission_amount:e.target.value}}))}/></label>}
            <label>Lender application reference<input value={termEdits[row.id]?.lender_application_reference??row.lender_application_reference??''} onChange={e=>setTermEdits(v=>({...v,[row.id]:{...v[row.id],lender_application_reference:e.target.value}}))}/></label>
          </div>
          <button type="button" className="secondary" disabled={busy} onClick={()=>saveLoanTerms(row)}>Save lender terms</button>
          <label>Pipeline stage<select value={row.pipeline_stage} disabled={busy} onChange={e=>updateStage(row,e.target.value)}>{STAGES.map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label>
          <button type="button" className="secondary" disabled={busy||!row.lender_product_id} onClick={()=>runEligibility(row)}>Run lender eligibility check</button>
          {isAdmin&&<button type="button" className="secondary" disabled={busy} onClick={()=>loadCommissionReconciliation(row)}>Reconcile commission</button>}
          {isAdmin&&reconciliations[row.id]&&<div className="lm-facts"><span>Expected <b>{reconciliations[row.id].expected_commission_amount==null?'—':money(reconciliations[row.id].expected_commission_amount)}</b></span><span>Received <b>{money(reconciliations[row.id].actual_received_amount)}</b></span><span>Variance <b>{reconciliations[row.id].variance_amount==null?'—':money(reconciliations[row.id].variance_amount)}</b></span><span>Status <b>{pretty(reconciliations[row.id].reconciliation_status)}</b></span></div>}
          <button type="button" className="secondary" onClick={()=>loadHistory(row.id)}>View stage history</button>
          <div className="lm-checks">{checks.filter(c=>c.submission_id===row.id).map(c=><span key={c.id}>{pretty(c.verification_type)}: {pretty(c.verification_status)}</span>)}</div>
        </article>})}
      </section>
      {selectedRow&&<section className="lm-card"><div className="lm-row"><h2>Stage history</h2><button className="secondary" onClick={()=>setSelectedSubmission('')}>Close</button></div>{history.map(x=><article className="lm-history" key={x.id}><b>{pretty(x.previous_stage||'created')} → {pretty(x.new_stage)}</b><small>{new Date(x.changed_at).toLocaleString()} · {x.change_reason||'No note'}</small></article>)}{!history.length&&<p className="lm-muted">No stage changes recorded.</p>}</section>}
    </>}

    {tab==='verification'&&<>
      <section className="lm-card"><h2>Add verification requirement</h2>
        <form className="lm-form" onSubmit={addVerification}>
          <label>Lender submission<select required value={verificationForm.submission_id} onChange={e=>setVerificationForm(v=>({...v,submission_id:e.target.value}))}><option value="">Select submission</option>{submissions.map(x=><option key={x.id} value={x.id}>{lenderMap.get(x.lender_id)?.lender_name||'Lender'} · {applicationMap.get(x.service_application_id)?.application_code||x.id.slice(0,8)}</option>)}</select></label>
          <label>Verification type<select value={verificationForm.verification_type} onChange={e=>setVerificationForm(v=>({...v,verification_type:e.target.value}))}>{VERIFICATION_TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
          <label>Review notes<textarea rows="2" value={verificationForm.review_notes} onChange={e=>setVerificationForm(v=>({...v,review_notes:e.target.value}))}/></label>
          <button disabled={busy||!submissions.length}>Add verification</button>
        </form>
      </section>
      <section className="lm-card"><h2>Verification checklist</h2>{checks.length?checks.map(c=><article className="lm-submission" key={c.id}><div className="lm-row"><b>{pretty(c.verification_type)}</b><span className="lm-stage">{pretty(c.verification_status)}</span></div><small>{lenderMap.get(submissions.find(s=>s.id===c.submission_id)?.lender_id)?.lender_name||'Lender'} · {c.is_mandatory?'Mandatory':'Optional'}</small><label>Status<select value={c.verification_status} disabled={busy} onChange={e=>updateVerification(c,e.target.value)}>{['pending','in_progress','verified','rejected','waived'].map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label>{c.review_notes&&<p>{c.review_notes}</p>}{c.checked_at&&<small>Checked: {new Date(c.checked_at).toLocaleString()}</small>}</article>):<p className="lm-muted">No verification checks recorded yet.</p>}</section>
    </>}

    {tab==='eligibility'&&<>
      {isAdmin&&<section className="lm-card"><h2>Configure lender eligibility rule</h2><p className="lm-muted">Field key must exactly match a key in the service application's saved form data. Use JSON value type for arrays such as [18,60].</p>
        <form className="lm-form" onSubmit={saveEligibilityRule}>
          <label>Lender product<select required value={ruleForm.lender_product_id} onChange={e=>setRuleForm(v=>({...v,lender_product_id:e.target.value}))}><option value="">Select product</option>{products.map(p=><option key={p.id} value={p.id}>{lenderMap.get(p.lender_id)?.lender_name||'Lender'} · {p.product_name}</option>)}</select></label>
          <label>Rule code<input required value={ruleForm.rule_code} onChange={e=>setRuleForm(v=>({...v,rule_code:e.target.value}))}/></label>
          <label>Rule name<input required value={ruleForm.rule_name} onChange={e=>setRuleForm(v=>({...v,rule_name:e.target.value}))}/></label>
          <label>Category<input required value={ruleForm.rule_category} onChange={e=>setRuleForm(v=>({...v,rule_category:e.target.value}))}/></label>
          <label>Application field key<input required placeholder="e.g. monthly_income" value={ruleForm.field_key} onChange={e=>setRuleForm(v=>({...v,field_key:e.target.value}))}/></label>
          <label>Operator<select value={ruleForm.operator} onChange={e=>setRuleForm(v=>({...v,operator:e.target.value}))}>{['eq','neq','gt','gte','lt','lte','in','not_in','contains','exists','not_exists','between'].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
          <label>Rule value type<select value={ruleValueType} onChange={e=>setRuleValueType(e.target.value)}><option value="number">Number</option><option value="text">Text</option><option value="json">JSON array / value</option></select></label>
          <label>Rule value<input value={ruleForm.rule_value} disabled={['exists','not_exists'].includes(ruleForm.operator)} placeholder={ruleValueType==='json'?'[18,60]':ruleValueType==='number'?'30000':'salaried'} onChange={e=>setRuleForm(v=>({...v,rule_value:e.target.value}))}/></label>
          <label className="lm-check-label"><input type="checkbox" checked={ruleForm.is_mandatory} onChange={e=>setRuleForm(v=>({...v,is_mandatory:e.target.checked}))}/> Mandatory rule</label>
          <button disabled={busy||!products.length}>Save eligibility rule</button>
        </form>
      </section>}
      <section className="lm-card"><h2>Configured lender rules ({eligibilityRules.length})</h2>{eligibilityRules.length?eligibilityRules.map(r=><article className="lm-submission" key={r.id}><b>{r.rule_name}</b><small>{productMap.get(r.lender_product_id)?.product_name||'Lender product'} · {r.rule_category} · {r.field_key}</small><p>{r.operator} {JSON.stringify(r.rule_value)} · {r.is_mandatory?'Mandatory':'Optional'} · {r.is_active?'Active':'Inactive'}</p></article>):<p className="lm-muted">No lender eligibility rules configured. Assessments will be marked review required until rules are added.</p>}</section>
      <section className="lm-card"><h2>Eligibility assessment history</h2>{assessments.length?assessments.map(a=><article className="lm-submission" key={a.id}><div className="lm-row"><b>{lenderMap.get(submissions.find(s=>s.id===a.loan_submission_id)?.lender_id)?.lender_name||productMap.get(a.lender_product_id)?.product_name||'Lender'}</b><span className="lm-stage">{pretty(a.assessment_status)}</span></div><small>{new Date(a.assessed_at).toLocaleString()} · Matched {a.matched_rules?.length||0} · Failed {a.failed_rules?.length||0}</small>{a.failed_rules?.length>0&&<ul>{a.failed_rules.map((r,i)=><li key={r.rule_id||i}>{r.rule_name}: actual {JSON.stringify(r.actual)}; expected {JSON.stringify(r.expected)}{r.mandatory?' · Mandatory':''}</li>)}</ul>}{a.assessment_notes&&<p>{a.assessment_notes}</p>}</article>):<p className="lm-muted">No eligibility assessments recorded.</p>}</section>
    </>}

    {tab==='visits'&&<>
      <section className="lm-card"><h2>Schedule field visit</h2>
        <form className="lm-form" onSubmit={createVisit}>
          <label>Customer lead<select required value={visitForm.lead_id} onChange={e=>setVisitForm(v=>({...v,lead_id:e.target.value,submission_id:''}))}><option value="">Select lead</option>{visitLeadOptions.map(l=><option key={l.id} value={l.id}>{l.lead_code||l.id.slice(0,8)} · {l.customer?.full_name||'Customer'}</option>)}</select></label>
          <label>Related lender submission<select value={visitForm.submission_id} onChange={e=>setVisitForm(v=>({...v,submission_id:e.target.value}))}><option value="">No specific submission</option>{submissions.filter(s=>applicationMap.get(s.service_application_id)?.lead_id===visitForm.lead_id).map(s=><option key={s.id} value={s.id}>{lenderMap.get(s.lender_id)?.lender_name||'Lender'} · {pretty(s.pipeline_stage)}</option>)}</select></label>
          {isAdmin&&<label>Assign field visit to<select value={visitForm.assigned_to||user.id} onChange={e=>setVisitForm(v=>({...v,assigned_to:e.target.value}))}>{profiles.map(p=><option key={p.id} value={p.id}>{p.full_name||p.id.slice(0,8)}</option>)}</select></label>}
          <label>Visit type<select value={visitForm.visit_type} onChange={e=>setVisitForm(v=>({...v,visit_type:e.target.value}))}>{['customer_visit','property_verification','office_visit','document_collection','other'].map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label>
          <label>Scheduled date & time<input required type="datetime-local" value={visitForm.scheduled_at} onChange={e=>setVisitForm(v=>({...v,scheduled_at:e.target.value}))}/></label>
          <label>Visit address<input value={visitForm.visit_address} onChange={e=>setVisitForm(v=>({...v,visit_address:e.target.value}))}/></label>
          <label>Visit notes<textarea rows="2" value={visitForm.visit_notes} onChange={e=>setVisitForm(v=>({...v,visit_notes:e.target.value}))}/></label>
          <button disabled={busy}>Schedule visit</button>
        </form>
      </section>
      <section className="lm-card"><h2>Field visit register</h2>{visits.length?visits.map(v=><article className="lm-submission" key={v.id}><div className="lm-row"><b>{leadMap.get(v.lead_id)?.customer?.full_name||'Customer visit'}</b><span className="lm-stage">{pretty(v.visit_status)}</span></div><p>{pretty(v.visit_type)} · {new Date(v.scheduled_at).toLocaleString()}</p><small>{v.visit_address||'Address not recorded'} · Assigned to {profiles.find(p=>p.id===v.assigned_to)?.full_name||(v.assigned_to===user.id?'You':'Team member')}</small><label>Visit status<select value={v.visit_status} disabled={busy} onChange={e=>updateVisit(v,e.target.value)}>{['scheduled','in_progress','completed','cancelled','missed'].map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label>{v.visit_notes&&<p>{v.visit_notes}</p>}<label>Visit outcome<input value={visitOutcomeEdits[v.id]??v.visit_outcome??''} onChange={e=>setVisitOutcomeEdits(s=>({...s,[v.id]:e.target.value}))}/></label><button type="button" className="secondary" disabled={busy} onClick={()=>saveVisitOutcome(v)}>Save visit outcome</button></article>):<p className="lm-muted">No field visits recorded.</p>}</section>
    </>}

    {tab==='lenders'&&<>
      {isAdmin&&<section className="lm-card"><h2>Add lender / NBFC</h2><form className="lm-form" onSubmit={saveLender}>
        <label>Lender code<input required value={lenderForm.lender_code} onChange={e=>setLenderForm(v=>({...v,lender_code:e.target.value}))}/></label>
        <label>Lender name<input required value={lenderForm.lender_name} onChange={e=>setLenderForm(v=>({...v,lender_name:e.target.value}))}/></label>
        <label>Lender type<select value={lenderForm.lender_type} onChange={e=>setLenderForm(v=>({...v,lender_type:e.target.value}))}>{['bank','nbfc','cooperative_bank','fintech','other'].map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label>
        <label>Website<input type="url" value={lenderForm.website} onChange={e=>setLenderForm(v=>({...v,website:e.target.value}))}/></label>
        <button disabled={busy}>Save lender</button>
      </form></section>}
      {isAdmin&&<section className="lm-card"><h2>Add lender loan product</h2><form className="lm-form" onSubmit={saveProduct}>
        <label>Lender<select required value={productForm.lender_id} onChange={e=>setProductForm(v=>({...v,lender_id:e.target.value}))}><option value="">Select lender</option>{lenders.map(x=><option key={x.id} value={x.id}>{x.lender_name}</option>)}</select></label>
        <label>BizOS service<select required value={productForm.service_id} onChange={e=>setProductForm(v=>({...v,service_id:e.target.value}))}><option value="">Select service</option>{services.filter(s=>/loan|credit|mortgage|vehicle finance|doctor loan|school finance/i.test(s.service_name)).map(s=><option key={s.id} value={s.id}>{s.service_name}</option>)}</select></label>
        <label>Product code<input required value={productForm.product_code} onChange={e=>setProductForm(v=>({...v,product_code:e.target.value}))}/></label>
        <label>Product name<input required value={productForm.product_name} onChange={e=>setProductForm(v=>({...v,product_name:e.target.value}))}/></label>
        <label>Interest rate min (%)<input type="number" min="0" max="100" step="0.01" value={productForm.interest_rate_min} onChange={e=>setProductForm(v=>({...v,interest_rate_min:e.target.value}))}/></label>
        <label>Interest rate max (%)<input type="number" min="0" max="100" step="0.01" value={productForm.interest_rate_max} onChange={e=>setProductForm(v=>({...v,interest_rate_max:e.target.value}))}/></label>
        <label>Minimum loan amount (₹)<input type="number" min="0" step="1" value={productForm.min_loan_amount} onChange={e=>setProductForm(v=>({...v,min_loan_amount:e.target.value}))}/></label>
        <label>Maximum loan amount (₹)<input type="number" min="0" step="1" value={productForm.max_loan_amount} onChange={e=>setProductForm(v=>({...v,max_loan_amount:e.target.value}))}/></label>
        <label>Minimum tenure (months)<input type="number" min="1" step="1" value={productForm.tenure_min_months} onChange={e=>setProductForm(v=>({...v,tenure_min_months:e.target.value}))}/></label>
        <label>Maximum tenure (months)<input type="number" min="1" step="1" value={productForm.tenure_max_months} onChange={e=>setProductForm(v=>({...v,tenure_max_months:e.target.value}))}/></label>
        <button disabled={busy}>Save product</button>
      </form></section>}
      <section className="lm-card"><h2>Lender directory ({lenders.length})</h2>{lenders.length?lenders.map(l=><article className="lm-submission" key={l.id}><b>{l.lender_name}</b><small>{l.lender_code} · {pretty(l.lender_type)} · {l.is_active?'Active':'Inactive'}</small><div className="lm-checks">{products.filter(p=>p.lender_id===l.id).map(p=><span key={p.id}>{p.product_name} · {p.interest_rate_min??'—'}–{p.interest_rate_max??'—'}%</span>)}</div></article>):<p className="lm-muted">No lenders configured yet. Admin can add bank and NBFC master records.</p>}</section>
      {isAdmin&&<section className="lm-card"><h2>Link received commission to lender submission</h2><p className="lm-muted">This links an existing actual receipt to the loan file. It does not create or recalculate revenue distributions.</p><form className="lm-form" onSubmit={linkReceipt}>
        <label>Commission receipt<select required value={receiptLink.receipt_id} onChange={e=>setReceiptLink(v=>({...v,receipt_id:e.target.value}))}><option value="">Select receipt</option>{receipts.filter(r=>!r.loan_submission_id).map(r=><option key={r.id} value={r.id}>{money(r.gross_amount)} · {new Date(r.received_at).toLocaleDateString()} · {r.receipt_reference||r.lead_id.slice(0,8)}</option>)}</select></label>
        <label>Matching lender submission<select required value={receiptLink.submission_id} onChange={e=>setReceiptLink(v=>({...v,submission_id:e.target.value}))}><option value="">Select submission</option>{submissions.filter(s=>!receiptLink.receipt_id||applicationMap.get(s.service_application_id)?.lead_id===receipts.find(r=>r.id===receiptLink.receipt_id)?.lead_id).map(s=><option key={s.id} value={s.id}>{lenderMap.get(s.lender_id)?.lender_name||'Lender'} · {applicationMap.get(s.service_application_id)?.application_code||s.id.slice(0,8)}</option>)}</select></label>
        <button disabled={busy}>Link receipt</button>
      </form></section>}
    </>}
    <p className="lm-footnote">All records are filtered by Supabase Row Level Security. A visible UI control does not override database permissions.</p>
  </section>;
}
