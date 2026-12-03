// One tenant-scoped, read-only view over every supported calling engine.
// Exports are Excel-compatible CSV, not a second copy of CRM or call transcripts.
import {checkedProductionSchoolSnapshot} from './industry-launch-requests.mjs';
import {schoolVoicePlan,validateSchoolVoiceProgress,SCHOOL_VOICE_MODE} from './industry-school-voice-plan.mjs';

const MAX_ENGINE_ROWS=5001,MAX_EXPORT_ROWS=5000;
const CATEGORY_KEYS=new Set(['all','real_estate','school','appointment','finance','banking','insurance','custom']);
const customCategoryKey=value=>{const slug=String(value||'business').normalize('NFKD').toLocaleLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,48);return 'custom:'+(slug||'business')};
const OUTCOME_KEYS=new Set(['all','completed','declined','needs_review','ended','opted_out','callback_requested','transfer_requested','announcement_issued','failed','blocked','unknown','submitted','queued','reserved','reviewed','authorized','claiming','funded','revoked','no_post','not_submitted']);
const TEMPLATE_CATEGORY=Object.freeze({
 appointment_reminder_v1:['appointment','Appointment','Appointment Reminder AI'],
 finance_due_notice_v1:['finance','Finance','Finance Notice AI'],
 banking_service_v1:['banking','Banking','Banking Service AI'],
 insurance_renewal_v1:['insurance','Insurance','Insurance Renewal AI']
});
const PRIVATE_FIELD=/(?:^|_)(?:otp|password|passcode|pin|cvv|aadhaar|aadhar|ssn|account_number|card_number|phone_number|mobile|email|diagnosis)(?:_|$)/i;
const PRIVATE_VALUE=/(?:[\d०-९][\s-]?){8}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:otp|password|cvv|aadhaar|aadhar|pin number|account number)\b|ओटीपी|पासवर्ड|आधार/iu;
const SAFE_FIELD=/^[a-z][a-z0-9_]{0,39}$/;
const PROPERTY_LABELS=Object.freeze({
 propertyType:'Property type',location:'Location',area:'Area',size:'Size',
 budgetMinInr:'Minimum budget (INR)',budgetInr:'Budget (INR)',interest:'Interest',
 visitDate:'Preferred visit date',visitAt:'Preferred visit time'
});
const EFFECT_LABELS=Object.freeze({
 request_callback:'Callback requested',request_human_transfer:'Staff assistance requested',
 mark_not_interested:'Not interested',request_human_review:'Staff review required',
 record_opt_out:'Customer opted out'
});
const iso=value=>{
 if(typeof value==='number'&&Number.isSafeInteger(value)&&value>=0)return new Date(value).toISOString();
 if(typeof value==='string'&&value.length<=64&&Number.isFinite(Date.parse(value)))return new Date(value).toISOString();
 return null;
};
const safeText=(value,max=160)=>{
 if(!(typeof value==='string'||typeof value==='number')||(typeof value==='number'&&!Number.isFinite(value)))return null;
 const text=String(value).normalize('NFC').trim();
 return !text||text.length>max||/[\u0000-\u001f\u007f-\u009f]/u.test(text)||PRIVATE_VALUE.test(text)?null:text;
};
const outcomeLabel=value=>({
 completed:'Completed',declined:'Declined',needs_review:'Needs review',ended:'Ended',
 opted_out:'Opted out',callback_requested:'Callback requested',transfer_requested:'Staff assistance requested',
 announcement_issued:'Announcement delivered',failed:'Failed',blocked:'Blocked',unknown:'Unknown',
 submitted:'Submitted to provider',queued:'Queued',reserved:'Preparing call',reviewed:'Awaiting review',
 authorized:'Authorized',claiming:'Preparing funded call',funded:'Funded',revoked:'Revoked',
 no_post:'Not sent',not_submitted:'Not submitted'
}[value]||String(value||'—').replaceAll('_',' '));
const indiaDate=value=>value?new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}):'';
function dateBounds(url){
 const from=url.searchParams.get('from')||'',to=url.searchParams.get('to')||'';
 if(from&&!/^\d{4}-\d{2}-\d{2}$/.test(from)||to&&!/^\d{4}-\d{2}-\d{2}$/.test(to))throw Error('invalid date filter');
 const fromMs=from?Date.parse(from+'T00:00:00+05:30'):-Infinity;
 const toMs=to?Date.parse(to+'T23:59:59.999+05:30'):Infinity;
 if(from&&(!Number.isFinite(fromMs)||new Date(fromMs+330*60000).toISOString().slice(0,10)!==from)||
    to&&(!Number.isFinite(toMs)||new Date(toMs+330*60000).toISOString().slice(0,10)!==to)||fromMs>toMs)throw Error('invalid date filter');
 return {fromMs,toMs,from,to};
}
function propertyAnswers(raw){
 let data={};try{data=JSON.parse(raw||'{}')}catch{}
 if(!data||typeof data!=='object'||Array.isArray(data))return [];
 const partial=data.__partial===true;delete data.__partial;
 return Object.entries(PROPERTY_LABELS).flatMap(([key,question])=>{
  const value=safeText(data[key],120);
  return value===null?[]:[{field:key,question,answer:value}];
 });
}
const RESULT_BATCH=500;
function resultWindow(column,filters,cursor,numeric,outcomeColumn){
 const conditions=[],args=[];
 for(const [operator,ms] of [['>=',filters.fromMs],['<=',filters.toMs]]){
  if(Number.isFinite(ms)){
   conditions.push(numeric?column+' '+operator+' ?':'julianday('+column+') '+operator+' julianday(?)');
   args.push(numeric?ms:new Date(ms).toISOString());
  }
 }
 if(filters.outcome!=='all'&&outcomeColumn){
  conditions.push(outcomeColumn+'=?');args.push(filters.outcome);
 }
 if(filters.q){
  // SQLite lower() folds ASCII. Preserve non-ASCII candidates for JS case folding.
  const name="COALESCE(NULLIF(l.name,''),'CRM customer')";
  conditions.push('(instr(lower('+name+'),?)>0 OR length(CAST('+name+' AS BLOB))<>length('+name+'))');
  args.push(filters.q);
 }
 if(cursor){
  conditions.push('('+column+',j.id) < (?,?)');
  args.push(cursor.time,cursor.id);
 }
 return {sql:conditions.map(c=>' AND '+c).join(''),args};
}
function nextCursor(rows,field){
 const last=rows.at(-1);
 return rows.length===RESULT_BATCH?{time:last[field],id:last.id}:null;
}
async function matchingResults(read,filters,...args){
 let cursor=null;
 const rows=[];
 do{
  const page=await read(...args,filters,cursor);
  rows.push(...filterRows(page.rows,filters));
  if(rows.length>=MAX_ENGINE_ROWS)return {rows:rows.slice(0,MAX_ENGINE_ROWS),truncated:true};
  cursor=page.next;
 }while(cursor);
 return {rows,truncated:false};
}
async function readLegacy(db,tid,filters,cursor){
 const window=resultWindow('j.created_at',filters,cursor,false,'j.state');
 const rows=await db.prepare(`SELECT j.id,j.lead_id AS leadId,l.name,c.name AS campaign,c.purpose,
  j.state,j.provider_status AS outcome,j.duration_seconds AS connectedSeconds,j.error_code AS errorCode,
  j.updated_at AS updatedAt,j.created_at AS createdAt,j.reserved_at AS reservedAt,
  CASE WHEN j.destination IS NOT NULL THEN substr(j.destination,-4)
   WHEN j.state='queued' THEN substr(l.mobile_e164,-4) ELSE NULL END AS destinationLast4,
  v.billed_seconds AS chargedSeconds,v.verified_at AS cdrVerifiedAt,
  a.answers_json AS answersJson,a.saved_to_lead AS savedToLead,a.captured_at AS capturedAt,
  EXISTS(SELECT 1 FROM crm_audit_events e WHERE e.tenant_id=j.tenant_id AND e.action='calling.partial_reviewed' AND e.target_id=j.id) AS partialReviewed
  FROM calling_jobs j JOIN calling_runs r ON r.tenant_id=j.tenant_id AND r.id=j.run_id
  JOIN call_campaign_drafts c ON c.tenant_id=r.tenant_id AND c.id=r.campaign_id
  JOIN leads l ON l.tenant_id=j.tenant_id AND l.id=j.lead_id
  LEFT JOIN scripted_call_results a ON a.tenant_id=j.tenant_id AND a.job_id=j.id
  LEFT JOIN verified_provider_call_costs v ON v.tenant_id=j.tenant_id AND v.job_id=j.id
  WHERE j.tenant_id=? ${window.sql} ORDER BY j.created_at DESC,j.id DESC LIMIT ?`).bind(tid,...window.args,RESULT_BATCH).all();
 const out=[];
 for(const row of rows.results){
  let parsed={};try{parsed=JSON.parse(row.answersJson||'{}')}catch{}
  const partial=parsed?.__partial===true;
  const answers=propertyAnswers(row.answersJson);
  out.push({id:row.id,leadId:row.leadId,name:row.name||'CRM customer',destinationLast4:row.destinationLast4||null,
   category:'Real Estate',categoryKey:'real_estate',agentName:'Real Estate AI',purpose:row.purpose||'property_information',
   state:row.state,outcome:row.outcome||row.state,outcomeKey:row.state,connectedSeconds:row.connectedSeconds,
   chargedSeconds:row.chargedSeconds,createdAt:iso(row.createdAt),capturedAt:iso(row.capturedAt||row.updatedAt),
   answers,partial,partialReviewed:row.partialReviewed===1,savedToLead:row.savedToLead===1&&!partial,
   effects:[],errorCode:row.errorCode||null,campaign:row.campaign||null,engine:'property'});
 }
 return {rows:out,next:nextCursor(rows.results,'createdAt')};
}
async function readCustom(db,control,tid,filters,cursor){
 const window=resultWindow('j.verified_at',filters,cursor,true,'j.result');
 const rows=await db.prepare(`SELECT j.id,j.lead_id AS leadId,l.name,substr(j.destination,-4) AS destinationLast4,
  j.agent_id AS agentId,j.revision,j.purpose_code AS purpose,j.language,j.result,j.connected_seconds AS connectedSeconds,
  j.billed_seconds AS chargedSeconds,j.verified_at AS verifiedAt
  FROM ai_behavior_call_jobs j JOIN leads l ON l.tenant_id=j.tenant_id AND l.id=j.lead_id
  WHERE j.tenant_id=? AND j.state='settled' AND j.revoked_at IS NULL AND j.result_json IS NOT NULL
   AND json_extract(j.result_json,'$.status')=j.result
  ${window.sql} ORDER BY j.verified_at DESC,j.id DESC LIMIT ?`).bind(tid,...window.args,RESULT_BATCH).all();
 if(!rows.results.length)return {rows:[],truncated:false};
 const pairs=[...new Map(rows.results.map(j=>[j.agentId+':'+j.revision,{agentId:j.agentId,revision:j.revision}])).values()];
 const versions=await control.prepare(`SELECT agent_id AS agentId,revision,config_json AS configJson FROM ai_behavior_versions
  WHERE tenant_id=? AND EXISTS(SELECT 1 FROM json_each(?) p
   WHERE json_extract(p.value,'$.agentId')=ai_behavior_versions.agent_id
   AND json_extract(p.value,'$.revision')=ai_behavior_versions.revision)`).bind(tid,JSON.stringify(pairs)).all();
 const configMap=new Map();
 for(const v of versions.results){
  try{
   const config=JSON.parse(v.configJson),questions=new Map((Array.isArray(config.questions)?config.questions:[])
    .filter(q=>q&&typeof q.field==='string'&&typeof q.text==='string').map(q=>[q.field,q.text]));
   configMap.set(v.agentId+':'+v.revision,{category:safeText(config.category,100)||'Business',
    name:safeText(config.name,120)||'Custom AI',questions});
  }catch{}
 }
 const ids=JSON.stringify(rows.results.map(j=>j.id));
 const details=await db.prepare('SELECT id,result_json AS resultJson FROM ai_behavior_call_jobs WHERE tenant_id=? AND id IN(SELECT value FROM json_each(?)) AND state=\'settled\'')
  .bind(tid,ids).all();
 const detailMap=new Map(details.results.map(x=>[x.id,x.resultJson]));
 const out=rows.results.map(j=>{
  const config=configMap.get(j.agentId+':'+j.revision),detail=(()=>{try{return JSON.parse(detailMap.get(j.id)||'{}')}catch{return {}}})();
  const answers=[];
  if(detail.fields&&typeof detail.fields==='object'&&!Array.isArray(detail.fields)){
   for(const [field,value] of Object.entries(detail.fields).slice(0,20)){
    if(!SAFE_FIELD.test(field)||PRIVATE_FIELD.test(field))continue;
    const answer=safeText(value);if(answer===null)continue;
    const question=config?.questions.get(field);
    answers.push({field,question:safeText(question,250)||field,answer});
   }
  }
  const allowed=new Set(Object.keys(EFFECT_LABELS));
  const effects=Array.isArray(detail.effects)?detail.effects.filter(x=>allowed.has(x)).slice(0,8).map(x=>EFFECT_LABELS[x]):[];
  return {id:j.id,leadId:j.leadId,name:j.name||'CRM customer',destinationLast4:j.destinationLast4,
   category:config?.category||'Business',categoryKey:customCategoryKey(config?.category),agentName:config?.name||'Custom AI',
   purpose:j.purpose,state:'settled',outcome:j.result,outcomeKey:j.result,
   connectedSeconds:j.connectedSeconds,chargedSeconds:j.chargedSeconds,createdAt:iso(j.verifiedAt),
   capturedAt:iso(j.verifiedAt),answers,partial:false,partialReviewed:false,savedToLead:false,effects,errorCode:null,campaign:null,engine:'custom'};
 });
 return {rows:out,next:nextCursor(rows.results,'verifiedAt')};
}
async function readNotices(db,tid,filters,cursor){
 const window=resultWindow('j.verified_at',filters,cursor,true,'j.result');
 const rows=await db.prepare(`SELECT j.id,j.lead_id AS leadId,l.name,substr(j.destination,-4) AS destinationLast4,
  j.template_id AS templateId,j.language,j.result,j.connected_seconds AS connectedSeconds,
  j.billed_seconds AS chargedSeconds,j.verified_at AS verifiedAt
  FROM industry_notice_jobs j JOIN leads l ON l.tenant_id=j.tenant_id AND l.id=j.lead_id
  WHERE j.tenant_id=? AND j.state='settled' AND j.revoked_at IS NULL AND j.result IS NOT NULL
  ${window.sql} ORDER BY j.verified_at DESC,j.id DESC LIMIT ?`).bind(tid,...window.args,RESULT_BATCH).all();
 const out=rows.results.flatMap(j=>{
  const spec=TEMPLATE_CATEGORY[j.templateId];if(!spec)return [];
  const [categoryKey,category,agentName]=spec;
  return [{id:j.id,leadId:j.leadId,name:j.name||'CRM customer',destinationLast4:j.destinationLast4,
   category,categoryKey,agentName,purpose:j.templateId,state:'settled',outcome:j.result,outcomeKey:j.result,
   connectedSeconds:j.connectedSeconds,chargedSeconds:j.chargedSeconds,createdAt:iso(j.verifiedAt),
   capturedAt:iso(j.verifiedAt),answers:[],partial:false,partialReviewed:false,savedToLead:false,effects:[],
   errorCode:null,campaign:null,engine:'notice'}];
 });
 return {rows:out,next:nextCursor(rows.results,'verifiedAt')};
}
async function readSchool(db,control,tid,filters,cursor){
 const window=resultWindow('z.closed_at',filters,cursor,false);
 const rows=await db.prepare(`SELECT j.id,j.lead_id AS leadId,l.name,j.snapshot_id AS snapshotId,
  j.graph_sha256 AS graphSha256,j.manifest_sha256 AS manifestSha256,j.review_revision AS reviewRevision,
  z.session_id AS sessionId,z.provider_call_uuid AS providerCallUuid,z.hangup_at AS hangupAt,
  z.billed_seconds AS chargedSeconds,z.closed_at AS closedAt,c.call_seconds AS connectedSeconds
  FROM industry_call_jobs j JOIN industry_terminal_closures z ON z.tenant_id=j.tenant_id AND z.job_id=j.id
  JOIN verified_industry_call_costs c ON c.tenant_id=j.tenant_id AND c.job_id=j.id
  JOIN leads l ON l.tenant_id=j.tenant_id AND l.id=j.lead_id
  WHERE j.tenant_id=? AND j.purpose='school_admission'
  ${window.sql} ORDER BY z.closed_at DESC,j.id DESC LIMIT ?`).bind(tid,...window.args,RESULT_BATCH).all();
 if(!rows.results.length)return {rows:[],truncated:false};
 const ids=JSON.stringify(rows.results.map(j=>j.sessionId));
 const sessions=await control.prepare(`SELECT id,lead_id AS leadId,destination,phase,survey_json AS surveyJson,turn,
  provider_call_id AS providerCallId,hangup_at AS hangupAt FROM scripted_phone_pilots
  WHERE tenant_id=? AND id IN(SELECT value FROM json_each(?))`).bind(tid,ids).all();
 const sessionMap=new Map(sessions.results.map(s=>[s.id,s]));
 const snapshots=new Map(),out=[];
 for(const j of rows.results){
  const s=sessionMap.get(j.sessionId);if(!s||s.leadId!==j.leadId||s.providerCallId!==j.providerCallUuid||
   s.hangupAt!==j.hangupAt||!['completed','declined','ended','needs_review'].includes(s.phase))continue;
  try{
   const doc=JSON.parse(s.surveyJson),v=doc.industryVoice;
   if(doc.phoneMeta?.mode!==SCHOOL_VOICE_MODE||v.snapshotId!==j.snapshotId||v.graphSha256!==j.graphSha256||
    v.manifestSha256!==j.manifestSha256||v.reviewRevision!==j.reviewRevision||v.turn!==s.turn)continue;
   let frozen=snapshots.get(j.snapshotId);
   if(!frozen){frozen=await checkedProductionSchoolSnapshot(control,tid,j.snapshotId);snapshots.set(j.snapshotId,frozen)}
   const plan=await schoolVoicePlan(frozen.graph,j.graphSha256);
   validateSchoolVoiceProgress(v,plan);
   const status=v.status==='opted_out'?'opted_out':s.phase==='completed'&&v.status==='completed'?'completed':s.phase==='declined'?'declined':'needs_review';
   const answers=status==='opted_out'?[]:v.answers.map((a,i)=>({field:a.field,question:plan.questions[i].text,answer:a.value}));
   out.push({id:j.id,leadId:j.leadId,name:j.name||'CRM customer',destinationLast4:String(s.destination||'').slice(-4)||null,
    category:'School',categoryKey:'school',agentName:'School Admission AI',purpose:'school_admission',
    state:s.phase,outcome:status,outcomeKey:status,connectedSeconds:j.connectedSeconds,chargedSeconds:j.chargedSeconds,
    createdAt:iso(j.closedAt),capturedAt:iso(j.closedAt),answers,partial:false,partialReviewed:false,savedToLead:false,
    effects:status==='opted_out'?['Customer opted out']:[],errorCode:null,campaign:null,engine:'school'});
  }catch{/* A mismatched or unverified historical record is intentionally omitted. */}
 }
 return {rows:out,next:nextCursor(rows.results,'closedAt')};
}
function filterRows(rows,{category,outcome,fromMs,toMs,q}){
 return rows.filter(row=>{
  if(category==='custom'&&row.engine!=='custom')return false;
  if(category!=='all'&&category!=='custom'&&row.categoryKey!==category)return false;
  if(outcome!=='all'&&row.outcomeKey!==outcome&&row.state!==outcome)return false;
  const time=Date.parse(row.createdAt||'');
  if(!Number.isFinite(time)||time<fromMs||time>toMs)return false;
  if(q&&!String(row.name||'').toLocaleLowerCase().includes(q))return false;
  return true;
 }).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||String(b.id).localeCompare(String(a.id)));
}
function csvCell(value){
 let text=String(value??'');
 if(/^[\s\u0000-\u001f]*[=+@-]/u.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
}
function csvDocument(rows){
 const headers=['Customer','Mobile last 4','Category','AI agent','Purpose','Outcome','Call state',
  'Connected seconds','Billed seconds','Call date (IST)','Customer answers','Follow-up / effects'];
 const data=rows.map(r=>[
  r.name,r.destinationLast4,r.category,r.agentName,r.purpose,outcomeLabel(r.outcome),outcomeLabel(r.state),
  r.connectedSeconds,r.chargedSeconds,indiaDate(r.createdAt),
  (r.answers||[]).map(a=>a.question+': '+a.answer).join(' | '),(r.effects||[]).join(' | ')
 ]);
 return '\ufeff'+[headers,...data].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
export async function handleUnifiedCallingResults(req,{env,user,member,db,tenantId}){
 const url=new URL(req.url);
 if(url.pathname!=='/v1/human/calling/all-results')return null;
 if(req.method!=='GET')return Response.json({error:'method_not_allowed'},{status:405});
 const allowed=new Set(['tenantId','category','outcome','from','to','q','offset','limit','format']);
 if([...url.searchParams].some(([key])=>!allowed.has(key))||
  [...allowed].some(key=>url.searchParams.getAll(key).length>1))return Response.json({error:'invalid_results_filter'},{status:400});
 const category=url.searchParams.get('category')||'all',outcome=url.searchParams.get('outcome')||'all',
  q=(url.searchParams.get('q')||'').trim().toLocaleLowerCase(),format=url.searchParams.get('format')||'json';
 const offsetRaw=url.searchParams.get('offset')||'0',limitRaw=url.searchParams.get('limit')||'50';
 if(format==='csv'&&user?.globalRole!=='super_admin'&&member.role!=='client_admin')return Response.json({error:'client_admin_export_required'},{status:403});
 if(!(CATEGORY_KEYS.has(category)||/^custom:[a-z0-9_]{1,48}$/.test(category))||!OUTCOME_KEYS.has(outcome)||q.length>80||/[\u0000-\u001f\u007f]/u.test(q)||
  !/^\d{1,6}$/.test(offsetRaw)||!/^\d{1,3}$/.test(limitRaw)||Number(offsetRaw)>100000||
  Number(limitRaw)<1||Number(limitRaw)>100||!['json','csv'].includes(format))return Response.json({error:'invalid_results_filter'},{status:400});
 let dates;try{dates=dateBounds(url)}catch{return Response.json({error:'invalid_results_filter'},{status:400})}
 try{
  const filters={category,outcome,...dates,q};
  const legacy=category==='all'||category==='real_estate'?await matchingResults(readLegacy,filters,db,tenantId):{rows:[],truncated:false};
  const shared=member.storage_mode==='shared'&&env.CONTROL_DB?.prepare;
  const [custom,notices,school]=shared?await Promise.all([
   category==='all'||category==='custom'||category.startsWith('custom:')?matchingResults(readCustom,filters,db,env.CONTROL_DB,tenantId):{rows:[],truncated:false},
   ['all','appointment','finance','banking','insurance'].includes(category)?matchingResults(readNotices,filters,db,tenantId):{rows:[],truncated:false},
   category==='all'||category==='school'?matchingResults(readSchool,filters,db,env.CONTROL_DB,tenantId):{rows:[],truncated:false}
  ]):[{rows:[],truncated:false},{rows:[],truncated:false},{rows:[],truncated:false}];
  const truncated=legacy.truncated||custom.truncated||notices.truncated||school.truncated;
  const allRows=[...legacy.rows,...custom.rows,...notices.rows,...school.rows];
  const categories=[...new Map(allRows.filter(row=>row.engine==='custom').map(row=>[row.categoryKey,{key:row.categoryKey,label:'Custom AI · '+row.category}])).values()];
  const rows=filterRows(allRows,{category,outcome,...dates,q});
  if(format==='csv'){
   const exported=rows.slice(0,MAX_EXPORT_ROWS),body=csvDocument(exported);
   const headers={'Cache-Control':'no-store','Content-Type':'text/csv; charset=utf-8',
    'Content-Disposition':'attachment; filename="ar3d-all-category-call-results.csv"',
    'X-AR3D-Export-Count':String(exported.length),
    'X-AR3D-Export-Truncated':String(truncated||rows.length>MAX_EXPORT_ROWS)};
   return new Response(body,{status:200,headers});
  }
  const offset=Number(offsetRaw),limit=Number(limitRaw),page=rows.slice(offset,offset+limit);
  return Response.json({results:page,total:rows.length,offset,limit,hasMore:offset+page.length<rows.length,
   categories,capped:truncated,exportLimit:MAX_EXPORT_ROWS,
   notice:truncated?'Showing the most recent matching results. Narrow the date range for older calls.':'Verified calling results only. Raw recordings, transcripts and full mobile numbers are not included.'},
   {headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 }catch(e){
  console.error('Unified calling results unavailable',e);
  return Response.json({error:'calling_results_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
 }
}
