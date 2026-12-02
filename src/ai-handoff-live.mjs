// Actual Plivo Dial XML is offered once only, after reviewed staff routing,
// first-party customer consent and suppression checks, and a separately funded child-leg claim.
import {behaviorJob,currentBehaviorJob,exactBehaviorSession,parseBehaviorSession,behaviorEligibility,uuid} from './ai-behavior-jobs-common.mjs';
import {inspectBehaviorCall} from './ai-behavior-call-runtime.mjs';
import {currentApprovedHandoffRoute} from './ai-handoff-route.mjs';
import {firstPartyConsentExpiry,firstPartyDndExpiry,firstPartyNumberSuppressionExpiry} from './first-party-calling-policy.mjs';
import {resolveFundingEnv} from './provider-funding.mjs';
import {fundedDispatchApproved,dispatchSettings,inCallingWindow,providerThrottledUntil} from './scripted-campaign-dispatch.mjs';
import {automaticMinuteSettlementApproved} from './plivo-cost-reconcile-routes.mjs';
import {fundingCap,closeMinuteHold} from './minute-holds.mjs';
import {moneyBudgetConfig,reserveBudgetedMinutes} from './provider-cost-reservations.mjs';
import {sharedCapacityCount,sharedTenantCapacityCount,sharedTenantUnknown} from './commercial-capacity.mjs';
import {readVerifiedPlivoTransferCdr} from './plivo-verified-cdr.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {finishCampaignOptOut} from './scripted-phone-pilot.mjs';
const root='/v1/provider/plivo/scripted-pilot/';
const headers={'Content-Type':'application/xml;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const xml=s=>new Response('<Response>'+s+'</Response>',{headers});
const end=()=>xml('<Hangup/>');
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const phone=s=>typeof s==='string'&&/^\+?[1-9]\d{6,14}$/.test(s)?s.replace(/^\+/,''):null;
const approvedRef=x=>typeof x==='string'&&x.trim()===x&&x.length>=10&&x.length<=160&&!/^client-declared:/i.test(x);
export const liveHandoffConfigured=env=>env?.AR3D_LIVE_HANDOFF_ENABLED==='approved'&&approvedRef(env.AR3D_LIVE_HANDOFF_CARRIER_APPROVAL_REF);
export const handoffRedirect=(config,row)=>'<Redirect method="GET">'+esc(config.origin+root+row.id+'/behavior-handoff')+'</Redirect>';
const attempt=(db,tid,id)=>db.prepare('SELECT * FROM ai_handoff_attempts WHERE tenant_id=? AND job_id=?').bind(tid,id).first();
const session=(db,id)=>db.prepare('SELECT * FROM scripted_phone_pilots WHERE id=?').bind(id).first();
const pinnedRoute=(db,a)=>db.prepare("SELECT * FROM ai_handoff_routes WHERE tenant_id=? AND revision=? AND state='approved'").bind(a.tenant_id,a.route_revision).first();
const hold=(db,a)=>db.prepare('SELECT h.state,h.reserved_seconds,h.charged_seconds,h.evidence_ref FROM tenant_minute_holds h JOIN provider_cost_reservations r ON r.tenant_id=h.tenant_id AND r.job_id=h.job_id AND r.reserved_seconds=h.reserved_seconds WHERE h.tenant_id=? AND h.job_id=?').bind(a.tenant_id,a.id).first();
const validScope=(j,s,a)=>!!j&&!!s&&exactBehaviorSession(j,s)&&j.session_id===a.session_id&&s.provider_call_id===a.primary_uuid&&j.id===a.job_id&&j.tenant_id===a.tenant_id;
const deadline=(j,s,r)=>Math.min(s.expires_at,Date.parse(s.created_at)+j.max_seconds*1000,j.review_expires_at,j.release_expires_at,r.expires_at);
async function releaseUnused(env,a,now,{noHold=false}={}){
 const db=env.CRM_DB,c=env.CONTROL_DB;
 if(a.state==='claiming'){
  const u=await db.prepare("UPDATE ai_handoff_attempts SET state='unused',updated_at=MAX(updated_at,?) WHERE tenant_id=? AND job_id=? AND state='claiming' RETURNING id").bind(now,a.tenant_id,a.job_id).first();
  if(u?.id!==a.id)return false;
  a=await attempt(db,a.tenant_id,a.job_id);
 }
 if(a.state!=='unused')return false;
 const h=await hold(c,a);
 // Only a definitive reservation failure establishes that no hold was made.
 // Recovery after an interrupted write does not manufacture zero cost.
 if(!h&&!noHold)return false;
 if(h&&(h.reserved_seconds!==60||!['held','released'].includes(h.state)||!(await closeMinuteHold(c,{tenantId:a.tenant_id,job:a.id,billedSeconds:0,kind:'verified_no_submission',evidenceRef:'handoff-no-submission:'+a.id,now})).ok))return false;
 const r=await db.prepare("UPDATE ai_handoff_attempts SET state='released',updated_at=MAX(updated_at,?) WHERE tenant_id=? AND job_id=? AND state='unused' RETURNING id").bind(now,a.tenant_id,a.job_id).first();
 return r?.id===a.id;
}
async function eligible(env,j,s,r,now){
 if(!liveHandoffConfigured(env)||!j||!s||!r||!['posting','submitted'].includes(j.state)||!exactBehaviorSession(j,s)||s.phase!=='completed'||s.hangup_at!==null||!uuid(s.provider_call_id)||!inCallingWindow(now)||r.provider_ref!==env.AR3D_LIVE_HANDOFF_CARRIER_APPROVAL_REF||r.staff_number===j.destination||r.staff_number===j.caller||deadline(j,s,r)-now<25000)return false;
 const current=await currentBehaviorJob(env,j,now,{hold:true,pack:true});
 if(!current)return false;
 const d=parseBehaviorSession(j,s);
 if(d.phoneMeta.keypadOptOut===true||d.phoneMeta.streamState&&!(d.phoneMeta.streamState==='finished'&&d.phoneMeta.streamResult==='transfer_requested'))return false;
 const result=await inspectBehaviorCall(current.pack,d.behavior.progress);
 return result.status==='transfer_requested'&&result.effects.includes('request_human_transfer');
}
// The caller has verified the carrier V3 signature on the exact URL.
export async function offerLiveHandoff(env,config,row,p,{now=Date.now()}={}){
 let a=null;const db=env.CRM_DB,started=Date.now(),clock=()=>now+Math.max(0,Date.now()-started);
 try{
  if(!liveHandoffConfigured(env)||p.get('CallUUID')!==row.provider_call_id||(p.get('ALegRequestUUID')||p.get('RequestUUID'))!==row.provider_request_id||p.get('Direction')!=='outbound'||phone(p.get('From'))!==phone(row.caller)||phone(p.get('To'))!==phone(row.destination))return end();
  const c=env.CONTROL_DB,j=await behaviorJob(db,row.tenant_id,row.job_id),r=await currentApprovedHandoffRoute(c,row.tenant_id,clock());
  if(!await eligible(env,j,row,r,clock()))return end();
  const funded=await resolveFundingEnv(env);
  if(!fundedDispatchApproved(funded)||!automaticMinuteSettlementApproved(funded)||await providerThrottledUntil(env)>clock())return end();
  const money=moneyBudgetConfig(funded),cap=fundingCap(funded),settings=await dispatchSettings(env);
  if(!money||cap===null)return end();
  const callingScope={tenantId:j.tenant_id,leadId:j.lead_id,destination:j.destination,
   purpose:j.purpose_code,consentReference:j.consent_ref};
  const clearanceCurrent=async()=>{
   const checkedAt=clock(),consentUntil=await firstPartyConsentExpiry(db,callingScope,{now:checkedAt});
   if(!Number.isSafeInteger(consentUntil)||consentUntil<=checkedAt)return false;
   const recipientUntil=await firstPartyDndExpiry(c,db,callingScope,{now:clock(),localVerified:true});
   if(!Number.isSafeInteger(recipientUntil)||recipientUntil<=clock())return false;
   const staffUntil=await firstPartyNumberSuppressionExpiry(c,db,j.tenant_id,r.staff_number,{now:clock()});
   return Number.isSafeInteger(staffUntil)&&Math.min(consentUntil,recipientUntil,staffUntil)>clock();
  };
  if(!await clearanceCurrent())return end();
  const stamp=clock(),limit=deadline(j,row,r),id=crypto.randomUUID();
  if(limit-stamp<25000)return end();
  const claimed=await db.prepare("INSERT INTO ai_handoff_attempts(tenant_id,job_id,id,session_id,route_revision,primary_uuid,state,created_at,deadline,updated_at) SELECT tenant_id,id,?,?,?,?,'claiming',?,?,? FROM ai_behavior_call_jobs WHERE tenant_id=? AND id=? AND state IN('posting','submitted') AND updated_at=? AND revoked_at IS NULL AND "+behaviorEligibility+" AND "+sharedTenantUnknown+" AND "+sharedTenantCapacityCount+"<? AND "+sharedCapacityCount+"<? ON CONFLICT(tenant_id,job_id) DO NOTHING RETURNING id").bind(id,row.id,r.revision,row.provider_call_id,stamp,limit,stamp,j.tenant_id,j.id,j.updated_at,j.tenant_id,j.tenant_id,settings.maxPerCompany,settings.maxConcurrent).first();
  if(claimed?.id!==id)return end();
  a=await attempt(db,j.tenant_id,j.id);
  // No Sarvam request is made on a staff leg. The existing reservation
  // schema requires a positive envelope: use its minimum sentinel, not
  // a purported actual provider charge.
  const staffMoney={...money,sarvam:{...money.sarvam,pulseMicros:1}};
  const reserved=await reserveBudgetedMinutes(c,{tenantId:j.tenant_id,job:id,maxSeconds:60,now:stamp,globalCap:cap,config:staffMoney});
  if(!reserved.ok){await releaseUnused(env,a,clock(),{noHold:true});return end()}
  const fresh=await session(c,row.id),current=await behaviorJob(db,j.tenant_id,j.id),route=await currentApprovedHandoffRoute(c,j.tenant_id,clock());
  if(route?.revision!==r.revision||!await eligible(env,current,fresh,route,clock())||!await clearanceCurrent()){await releaseUnused(env,a,clock());return end()}
  const at=clock(),seconds=Math.min(60,Math.floor((limit-at)/1000)-12);
  if(seconds<10){await releaseUnused(env,a,at);return end()}
  const offer=await db.prepare("UPDATE ai_handoff_attempts SET state='offered',offered_at=?,updated_at=MAX(updated_at,?) WHERE tenant_id=? AND job_id=? AND id=? AND state='claiming' AND deadline>? AND EXISTS(SELECT 1 FROM ai_behavior_call_jobs WHERE tenant_id=? AND id=? AND state IN('posting','submitted') AND revoked_at IS NULL AND updated_at=? AND "+behaviorEligibility+") RETURNING id").bind(at,at,j.tenant_id,j.id,id,at,j.tenant_id,j.id,current.updated_at).first();
  if(offer?.id!==id){await releaseUnused(env,a,clock());return end()}
  // The one-use offer is now durable. If evidence expired during the
  // final D1 write, never emit Dial. Keep the hold for conservative recovery;
  // do not infer zero charges from an offered attempt.
  if(!await clearanceCurrent())return end();
  const action=config.origin+root+row.id+'/behavior-handoff-done',event=config.origin+root+row.id+'/behavior-handoff-event';
  return xml('<Dial callerId="'+esc(j.caller)+'" timeout="10" timeLimit="'+seconds+'" action="'+esc(action)+'" method="GET" callbackUrl="'+esc(event)+'" callbackMethod="GET" digitsMatch="2" hangupOnStar="true"><Number>'+esc(r.staff_number)+'</Number></Dial><Hangup/>');
 }catch{
  if(a)try{await releaseUnused(env,a,clock())}catch{}
  return end();
 }
}
async function saveOptOut(env,j,a,now){
 const row=await session(env.CONTROL_DB,a.session_id);
 if(!validScope(j,row,a))return false;
 const d=parseBehaviorSession(j,row);
 if(d.phoneMeta.keypadOptOut!==true||row.phase!=='declined'){
  d.phoneMeta.keypadOptOut=true;
  const raw=JSON.stringify(d),r=await env.CONTROL_DB.prepare("UPDATE scripted_phone_pilots SET phase='suppressing',survey_json=? WHERE id=? AND provider_call_id=? AND survey_json=? AND phase IN('completed','ended','declined','needs_review','suppressing')").bind(raw,row.id,a.primary_uuid,row.survey_json).run();
  if(r.meta.changes!==1)return false;
  await finishCampaignOptOut(env,{...row,phase:'suppressing',survey_json:raw},now);
 }
 await env.CRM_DB.prepare("UPDATE ai_handoff_attempts SET optout_saved_at=COALESCE(optout_saved_at,?),updated_at=MAX(updated_at,?) WHERE tenant_id=? AND job_id=? AND optout_at IS NOT NULL AND state IN('offered','receipt','settled')").bind(Math.max(now,a.optout_at),now,a.tenant_id,a.job_id).run();
 return true;
}
// Signed Dial action and callback URLs use DialALegUUID, not CallUUID.
export async function observeLiveHandoff(env,config,row,step,p,{now=Date.now(),fetcher=fetch}={}){
 const done=step==='behavior-handoff-done',reply=()=>done?end():new Response(null,{status:204,headers:{'Cache-Control':'no-store'}});
 try{
  const db=env.CRM_DB,j=await behaviorJob(db,row.tenant_id,row.job_id),a=await attempt(db,row.tenant_id,row.job_id);
  if(!a||!['offered','receipt','settled'].includes(a.state)||!validScope(j,row,a)||p.get('DialALegUUID')!==a.primary_uuid)return reply();
  const r=await pinnedRoute(env.CONTROL_DB,a);if(!r)return reply();
  const b=p.get('DialBLegUUID'),status=p.get('DialStatus'),action=p.get('DialAction');
  if(b&&(!uuid(b)||b===a.primary_uuid||a.staff_uuid&&a.staff_uuid!==b))return reply();
  if(p.has('DialBLegFrom')&&phone(p.get('DialBLegFrom'))!==phone(j.caller)||p.has('DialBLegTo')&&phone(p.get('DialBLegTo'))!==phone(r.staff_number))return reply();
  if(done&&!['completed','busy','failed','cancel','timeout','no-answer'].includes(status)||!done&&!['answer','connected','hangup','digits'].includes(action))return reply();
  if(a.state==='offered')await db.prepare("UPDATE ai_handoff_attempts SET staff_uuid=COALESCE(staff_uuid,?),dial_status=COALESCE(dial_status,?),updated_at=MAX(updated_at,?) WHERE tenant_id=? AND job_id=? AND state='offered' AND (staff_uuid IS NULL OR ? IS NULL OR staff_uuid=?)").bind(b||null,done?status:null,now,a.tenant_id,a.job_id,b||null,b||null).run();
  if(!done&&action==='digits'&&p.get('DialDigitsPressedBy')==='ALeg'&&p.get('DialDigitsMatch')==='2'){
   await db.prepare("UPDATE ai_handoff_attempts SET optout_at=COALESCE(optout_at,?),updated_at=MAX(updated_at,?) WHERE tenant_id=? AND job_id=? AND state IN('offered','receipt','settled')").bind(now,now,a.tenant_id,a.job_id).run();
   const stopped=await attempt(db,a.tenant_id,a.job_id);
   try{await saveOptOut(env,j,stopped,now)}finally{
    if(row.hangup_at===null)try{await fetcher('https://api.plivo.com/v1/Account/'+encodeURIComponent(config.authId)+'/Call/'+a.primary_uuid+'/',{method:'DELETE',redirect:'manual',headers:{Authorization:config.authorization},signal:AbortSignal.timeout(5000)})}catch{}
   }
  }
  return reply();
 }catch{return reply()}
}
async function discoverStaffUuid(env,j,a,r,fetcher){
 // Complete, bounded pages may recover a missing callback's child UUID.
 // An empty or ambiguous result is never evidence of zero charges.
 const url=new URL('https://api.plivo.com/v1/Account/'+encodeURIComponent(j.provider_account_id)+'/Call/');
 url.search=new URLSearchParams({from_number:phone(j.caller),to_number:phone(r.staff_number),call_direction:'outbound',limit:'20'});
 const matches=new Set();let total=null;
 for(let offset=0;offset<60;offset+=20){
  url.searchParams.set('offset',String(offset));
  const resp=await fetcher(url.href,{method:'GET',redirect:'manual',headers:{Authorization:'Basic '+btoa(env.PLIVO_AUTH_ID+':'+env.PLIVO_AUTH_TOKEN),Accept:'application/json'},signal:AbortSignal.timeout(5000)});
  if(!resp.ok||resp.redirected||!resp.headers.get('content-type')?.startsWith('application/json'))return null;
  const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(resp,65536)));
  if(!Array.isArray(body.objects)||!Number.isSafeInteger(body.meta?.total_count)||body.meta.total_count>60||body.meta.offset!==offset||body.meta.limit!==20||body.objects.length>20||total!==null&&total!==body.meta.total_count)return null;
  total=body.meta.total_count;
  for(const x of body.objects)if(x?.parent_call_uuid===a.primary_uuid&&x.call_direction==='outbound'&&phone(x.from_number)===phone(j.caller)&&phone(x.to_number)===phone(r.staff_number)&&uuid(x.call_uuid)&&x.call_uuid!==a.primary_uuid)matches.add(x.call_uuid);
  if(offset+body.objects.length>=total)return matches.size===1?[...matches][0]:null;
  if(body.objects.length!==20)return null;
 }
 return null;
}
export const handoffRecoveryDue="(optout_at IS NOT NULL AND optout_saved_at IS NULL) OR state IN('unused','receipt') OR (state IN('claiming','offered') AND deadline<=?-60000)";
export async function recoverHandoffAttempt(env,a,{now=Date.now(),fetcher=fetch}={}){
 const db=env.CRM_DB,c=env.CONTROL_DB;
 try{
  const j=await behaviorJob(db,a.tenant_id,a.job_id),s=await session(c,a.session_id);
  if(!validScope(j,s,a))return 'locked';
  if(a.optout_at!==null&&a.optout_saved_at===null&&!await saveOptOut(env,j,a,now))return 'locked';
  if(a.state==='settled'||a.state==='released')return a.state;
  if(a.state==='unused'||a.state==='claiming'&&a.deadline<=now-60000)return await releaseUnused(env,a,now)?'released':'locked';
  if(!['offered','receipt'].includes(a.state)||!Number.isSafeInteger(s.hangup_at)||s.hangup_at>now-60000)return 'pending';
  const h=await hold(c,a),r=await pinnedRoute(c,a);
  if(!h||h.reserved_seconds!==60||!['held','settled'].includes(h.state)||!r||j.provider_account_id!==env.PLIVO_AUTH_ID||!env.PLIVO_AUTH_TOKEN)return 'locked';
  if(a.state==='offered'){
   if(h.state!=='held')return 'locked';
   const child=a.staff_uuid||await discoverStaffUuid(env,j,a,r,fetcher);
   if(!uuid(child)||child===a.primary_uuid)return 'cdr_review_required';
   if(await db.prepare("SELECT 1 AS found FROM ai_behavior_call_jobs WHERE call_uuid=? UNION ALL SELECT 1 FROM calling_jobs WHERE provider_call_sid=? UNION ALL SELECT 1 FROM verified_provider_call_costs WHERE provider_call_uuid=? UNION ALL SELECT 1 FROM verified_industry_call_costs WHERE provider_call_uuid=? UNION ALL SELECT 1 FROM industry_notice_jobs WHERE call_uuid=? LIMIT 1").bind(child,child,child,child,child).first())return 'locked';
   const evidence=await readVerifiedPlivoTransferCdr(env,{accountSid:j.provider_account_id,callUuid:a.primary_uuid,caller:j.caller,destination:j.destination,staffCallUuid:child,staffDestination:r.staff_number},{fetcher});
   if(!evidence.ok||evidence.staff.billed_duration>60||evidence.staff.billed_duration%30!==0)return 'cdr_review_required';
   const b=evidence.staff,saved=await db.prepare("UPDATE ai_handoff_attempts SET state='receipt',staff_uuid=?,billed_seconds=?,connected_seconds=?,reported_amount=?,verified_at=?,updated_at=MAX(updated_at,?) WHERE tenant_id=? AND job_id=? AND state='offered' AND (staff_uuid IS NULL OR staff_uuid=?) RETURNING id").bind(child,b.billed_duration,b.call_duration,b.total_amount,now,now,a.tenant_id,a.job_id,child).first();
   if(saved?.id!==a.id)return 'locked';
   a=await attempt(db,a.tenant_id,a.job_id);
  }
  const closed=await closeMinuteHold(c,{tenantId:a.tenant_id,job:a.id,billedSeconds:a.billed_seconds,kind:'verified_cdr',evidenceRef:'plivo-cdr:'+a.staff_uuid,now});
  if(!closed.ok)return 'locked';
  const saved=await db.prepare("UPDATE ai_handoff_attempts SET state='settled',updated_at=MAX(updated_at,?) WHERE tenant_id=? AND job_id=? AND state='receipt' RETURNING id").bind(now,a.tenant_id,a.job_id).first();
  return saved?.id===a.id?'settled':'locked';
 }catch{return 'locked'}
}
export async function runHandoffRecoveryTick(env,{now=Date.now(),fetcher=fetch}={}){
 try{
  const db=env.CRM_DB,n=(await db.prepare('SELECT COUNT(*) AS n FROM ai_handoff_attempts WHERE '+handoffRecoveryDue).bind(now).first())?.n;
  if(!Number.isSafeInteger(n)||n<1)return 'empty';
  const row=await db.prepare('SELECT * FROM ai_handoff_attempts WHERE '+handoffRecoveryDue+' ORDER BY tenant_id,job_id LIMIT 1 OFFSET ?').bind(now,Math.floor(now/60000)%n).first();
  return row?recoverHandoffAttempt(env,row,{now,fetcher}):'empty';
 }catch{return 'locked'}
}
