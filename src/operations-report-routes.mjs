// Read-only, aggregate per-company operations report.
// No customer PII, transcripts, phone numbers, provider tokens or billing claims.
// This route never schedules, starts, resumes or retries a call.
import {requireMembership} from './human-auth.mjs';
import {resolveCrmDb} from './core.mjs';

const PATH='/v1/human/operations/report';
const HEADERS={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(body,status=200)=>Response.json(body,{status,headers:HEADERS});
const fail=(error,status=400)=>json({error},status);
const WEEK_MS=7*86400000;
const id=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function totals(rows,allowed){
 if(!Array.isArray(rows)||rows.some(row=>!row||
    typeof row.state!=='string'||!allowed.includes(row.state)||
    !Number.isSafeInteger(Number(row.n))||Number(row.n)<0))
  throw Error('invalid operations summary');
 const result=Object.fromEntries(allowed.map(name=>[name,0]));
 for(const row of rows)result[row.state]+=Number(row.n);
 return result;
}
const JOB_STATES=['queued','reserved','submitted','completed','failed','blocked','unknown'];
const RUN_STATES=['running','paused','completed'];
const VISIT_STATES=['requested','confirmed','completed','cancelled'];
const INTEREST_STATES=['new','contacted','interested','followup','not_interested','converted'];

export async function handleOperationsReportRequest(req,env,user){
 const url=new URL(req.url);
 if(url.pathname!==PATH)return null;
 if(req.method!=='GET')return fail('method not allowed',405);
 const ids=url.searchParams.getAll('tenantId');
 if(ids.length!==1||!id.test(ids[0])||
    [...url.searchParams.keys()].some(k=>k!=='tenantId'))
  return fail('invalid report query');
 try{
  const member=await requireMembership(env.CONTROL_DB,user,ids[0],false);
  if(!member)return fail('forbidden',403);
  const db=resolveCrmDb(env,member),tid=member.tenant_id;
  const now=Date.now(),asOf=new Date(now).toISOString(),
    since=new Date(now-WEEK_MS).toISOString();
  const [customers,campaigns,visits,jobs,audit,interests,dueFollowups,whatsApp,holds]=await Promise.all([
   db.prepare(`SELECT COUNT(*) AS total,
    COALESCE(SUM(CASE WHEN consent_status='denied' OR dnd_status='blocked' THEN 1 ELSE 0 END),0) AS blocked
    FROM leads WHERE tenant_id=?`).bind(tid).first(),
   db.prepare(`SELECT state,COUNT(*) AS n FROM calling_runs
    WHERE tenant_id=? GROUP BY state`).bind(tid).all(),
   db.prepare(`SELECT status AS state,COUNT(*) AS n FROM site_visits
    WHERE tenant_id=? GROUP BY status`).bind(tid).all(),
   db.prepare(`SELECT state,COUNT(*) AS n FROM calling_jobs
    WHERE tenant_id=? GROUP BY state`).bind(tid).all(),
   db.prepare(`SELECT COUNT(*) AS total,
    COALESCE(SUM(CASE WHEN action='lead.ai_test_auto_saved' THEN 1 ELSE 0 END),0) AS simulatedSaved,
    COALESCE(SUM(CASE WHEN action='lead.opted_out' THEN 1 ELSE 0 END),0) AS optOuts
    FROM crm_audit_events WHERE tenant_id=? AND created_at>=?`).bind(tid,since).first(),
   db.prepare('SELECT interest_status AS state,COUNT(*) AS n FROM leads WHERE tenant_id=? GROUP BY interest_status').bind(tid).all(),
   db.prepare('SELECT COUNT(*) AS total FROM leads WHERE tenant_id=? AND followup_at IS NOT NULL AND followup_at<=?').bind(tid,asOf).first(),
   db.prepare(`SELECT COUNT(*) AS overdue,MIN(due_at) AS oldestDueAt
    FROM whatsapp_messages WHERE tenant_id=? AND status IN ('scheduled','pending_setup') AND due_at<=?`).bind(tid,asOf).first(),
   env.CONTROL_DB.prepare(`SELECT COUNT(*) AS held,MIN(created_at) AS oldestHeldAt
    FROM tenant_minute_holds WHERE tenant_id=? AND state='held'`).bind(tid).first()
  ]);
  const number=value=>{
   const n=Number(value);
   if(!Number.isSafeInteger(n)||n<0)throw Error('invalid operations counter');
   return n;
  };
  const allCalling=await readAllCallingReport(db,tid,totals(jobs.results,JOB_STATES),member.storage_mode,now);
  const runs=totals(campaigns.results,RUN_STATES),
    v=totals(visits.results,VISIT_STATES),
    j=totals(jobs.results,JOB_STATES);
  // "unknown" and unfinished provider work always require human
  // reconciliation. Reporting NEVER changes the queue.
  return json({
   tenantId:tid,asOf,period:{from:since,to:asOf,days:7},
   customers:{total:number(customers?.total),blockedOrDenied:number(customers?.blocked)},
   leadPipeline:{...totals(interests.results,INTEREST_STATES),dueFollowups:number(dueFollowups?.total)},
   campaigns:{...runs},
   visits:{...v},
   jobs:{...j},allCalling,
   deliveryHealth:{overdueWhatsApp:number(whatsApp.overdue),oldestDueAt:whatsApp.oldestDueAt,
    openMinuteHolds:number(holds.held),oldestHeldAt:holds.oldestHeldAt},
   recentActivity:{auditEvents:number(audit?.total),
    simulatedCrmAutoSaves:number(audit?.simulatedSaved),optOutEvents:number(audit?.optOuts)},
   providerReview:{needsManualReconciliation:allCalling.totals.unknown>0||(allCalling.staffHandoffs?.reviewDue??0)>0,unknownJobs:allCalling.totals.unknown,staffLegsReviewDue:allCalling.staffHandoffs?.reviewDue??null,
    inFlightJobs:allCalling.totals.inFlight,receiptPending:allCalling.totals.receiptPending,releasePending:allCalling.totals.releasePending,
    notice:allCalling.totals.unknown>0?
     'Unknown provider outcome: operator must reconcile before any new call. No automatic retry.':
     (allCalling.staffHandoffs?.reviewDue??0)>0?'Staff leg evidence or opt-out recovery requires review. Do not retry a staff Dial or release an unverified hold.':'No unknown outcomes recorded in the covered engines. In-flight attempts and pending receipts still require verified completion.'},
   paidUsageVerified:false,customerCallsStartedByReport:0,crmWritesByReport:0,
   notice:'Read-only per-company CRM counts, not proof of delivered calls, provider minutes or charges.'
  });
 }catch(e){
  if(/not provisioned|not configured/i.test(String(e?.message||'')))
   return fail('CRM not provisioned',503);
  // Do not log customer data, SQL values, tokens, or full provider errors.
  console.error('AR3D operations report unavailable');
  return fail('operations report temporarily unavailable',503);
 }
}

const engines=['property','school','custom','appointment','finance','banking','insurance'];
const buckets=['awaitingApproval','queued','inFlight','unknown','receiptPending','releasePending','settled','legacyCompleted','blocked','failed','closedWithoutCall'];
const blank=()=>Object.fromEntries(buckets.map(k=>[k,0]));
const add=(record,k,n)=>{
 if(!buckets.includes(k)||!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(record[k]+n))throw Error('invalid calling engine count');
 record[k]+=n;
};
const finish=v=>{
 const total=Object.values(v).reduce((s,n)=>s+n,0),closedRecords=v.settled+v.legacyCompleted;
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(closedRecords))throw Error('invalid calling engine total');
 return {...v,total,closedRecords};
};
const legacyMap={queued:'queued',reserved:'inFlight',submitted:'inFlight',completed:'legacyCompleted',failed:'failed',blocked:'blocked',unknown:'unknown'};
const modernMap={reviewed:'awaitingApproval',authorized:'queued',claiming:'inFlight',funded:'inFlight',claimed:'inFlight',posting:'inFlight',submitted:'inFlight',unknown:'unknown',no_post:'releasePending',not_submitted:'closedWithoutCall',blocked:'blocked',revoked:'closedWithoutCall',receipt:'receiptPending',settled:'settled'};
export async function readAllCallingReport(db,tid,legacy,storageMode='shared',now=Date.now()){
 if(!id.test(tid)||!['shared','dedicated'].includes(storageMode)||!Number.isSafeInteger(now)||now<0)throw Error('invalid report scope');
 const shared=storageMode==='shared',raw=Object.fromEntries((shared?engines:['property']).map(k=>[k,blank()]));
 for(const [state,bucket] of Object.entries(legacyMap))add(raw.property,bucket,legacy[state]);
 let openCustomFollowups=null,staffHandoffs=null;
 if(shared){
  const {results}=await db.prepare(
   "SELECT 'custom' AS engine,state,COUNT(*) AS n FROM ai_behavior_call_jobs WHERE tenant_id=? GROUP BY state"+
   " UNION ALL SELECT CASE template_id WHEN 'appointment_reminder_v1' THEN 'appointment' WHEN 'finance_due_notice_v1' THEN 'finance' WHEN 'banking_service_v1' THEN 'banking' WHEN 'insurance_renewal_v1' THEN 'insurance' ELSE 'invalid' END AS engine,state,COUNT(*) AS n FROM industry_notice_jobs WHERE tenant_id=? GROUP BY engine,state"+
   " UNION ALL SELECT 'school' AS engine,CASE WHEN z.job_id IS NOT NULL THEN 'settled' WHEN c.job_id IS NOT NULL THEN 'receipt' WHEN d.state='unknown' OR a.state='unknown' THEN 'unknown' WHEN d.state='no_post' THEN 'no_post' WHEN d.state='not_submitted' THEN 'not_submitted' WHEN d.state IN('claimed','posting','submitted') OR a.state IN('claiming','funded') THEN 'funded' WHEN a.state='blocked' THEN 'blocked' WHEN j.state='cancelled' THEN 'revoked' WHEN d.state='authorized' OR a.state='released' THEN 'authorized' WHEN j.state='prepared' THEN 'reviewed' ELSE 'invalid' END AS state,COUNT(*) AS n FROM industry_call_jobs j LEFT JOIN industry_funded_admissions a ON a.tenant_id=j.tenant_id AND a.job_id=j.id LEFT JOIN industry_dispatch_releases d ON d.tenant_id=j.tenant_id AND d.job_id=j.id LEFT JOIN verified_industry_call_costs c ON c.tenant_id=j.tenant_id AND c.job_id=j.id LEFT JOIN industry_terminal_closures z ON z.tenant_id=j.tenant_id AND z.job_id=j.id WHERE j.tenant_id=? GROUP BY 2"+
   " UNION ALL SELECT 'custom_followups' AS engine,'open' AS state,COUNT(*) AS n FROM ai_behavior_followups WHERE tenant_id=? AND state='open'"
  ).bind(tid,tid,tid,tid).all();
  openCustomFollowups=0;
  staffHandoffs=await readStaffHandoffReport(db,tid,now);
  for(const row of results){
   const n=Number(row.n);
   if(row.engine==='custom_followups'&&row.state==='open'){
    if(!Number.isSafeInteger(n)||n<0)throw Error('invalid followup count');
    openCustomFollowups=n;continue;
   }
   if(!Object.hasOwn(raw,row.engine)||row.engine==='property'||!Object.hasOwn(modernMap,row.state))throw Error('invalid calling engine state');
   add(raw[row.engine],modernMap[row.state],n);
  }
 }
 const sum=blank();for(const record of Object.values(raw))for(const k of buckets)add(sum,k,record[k]);
 return {coverage:shared?'shared_all_engines':'dedicated_legacy_only',byEngine:Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,finish(v)])),totals:finish(sum),openCustomFollowups,staffHandoffs};
}

// Staff legs are independently funded attempts, not additional customer
// contacts or completed customer conversations. Count them separately.
export async function readStaffHandoffReport(db,tid,now=Date.now()){
 if(!id.test(tid)||!Number.isSafeInteger(now)||now<0)throw Error('invalid staff report scope');
 const row=await db.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(state='claiming'),0) AS claiming,COALESCE(SUM(state='offered'),0) AS offered,COALESCE(SUM(state='unused'),0) AS unused,COALESCE(SUM(state='receipt'),0) AS receipt,COALESCE(SUM(state='settled'),0) AS settled,COALESCE(SUM(state='released'),0) AS released,COALESCE(SUM(optout_at IS NOT NULL AND optout_saved_at IS NULL),0) AS optOutPending,COALESCE(SUM((state IN('claiming','offered') AND deadline<=?-60000) OR state IN('unused','receipt') OR (optout_at IS NOT NULL AND optout_saved_at IS NULL)),0) AS reviewDue FROM ai_handoff_attempts WHERE tenant_id=?").bind(now,tid).first();
 const states=['claiming','offered','unused','receipt','settled','released'],keys=['total',...states,'optOutPending','reviewDue'];
 if(!row||keys.some(k=>!Number.isSafeInteger(row[k])||row[k]<0||row[k]>row.total)||states.reduce((n,k)=>n+row[k],0)!==row.total)throw Error('invalid staff report count');
 return Object.fromEntries(keys.map(k=>[k,row[k]]));
}
