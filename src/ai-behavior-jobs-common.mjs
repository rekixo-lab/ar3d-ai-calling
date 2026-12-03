import {positivePropertyFollowup} from './ai-behavior-property-followup.mjs';
// Custom public/static behavior calling contract. Private account/health data
// remains in the verified notice path; a provider/DND purpose is never inferred.
import {uuid,digest,requestId,reference,exact,iso} from './industry-notice-common.mjs';
import {sha256hex} from './core.mjs';
import {readApprovedBehaviorPack} from './ai-behavior-voice-routes.mjs';
import {beginBehaviorCall,inspectBehaviorCall} from './ai-behavior-call-runtime.mjs';
import {industryActorPredicate} from './industry-dispatch-authority.mjs';
import {campaignDispatchInterlock} from './calling-dispatch-pause.mjs';
import {assertCurrentPropertyKnowledge} from './ai-behavior-property-knowledge.mjs';
export {uuid,digest,requestId,reference,exact,iso};
export const BEHAVIOR_CALL_MODE='ai_behavior_call_v1';
export const purposeCode=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{2,63}$/.test(x);
export const callSeconds=x=>Number.isSafeInteger(x)&&x>=90&&x<=600&&x%30===0;
export const behaviorCallsEnabled=env=>env.AR3D_SCRIPTED_CAMPAIGNS_ENABLED==='enabled'&&env.AR3D_CAMPAIGN_SARVAM_DISCLOSURE==='approved'&&
 typeof env.SARVAM_API_KEY==='string'&&!!env.SARVAM_API_KEY.trim()&&env.SARVAM_API_KEY.length<=512;
export const behaviorJob=(db,tid,id)=>db.prepare('SELECT * FROM ai_behavior_call_jobs WHERE tenant_id=? AND id=?').bind(tid,id).first();
export const behaviorEligibility="EXISTS(SELECT 1 FROM leads l WHERE l.tenant_id=ai_behavior_call_jobs.tenant_id AND l.id=ai_behavior_call_jobs.lead_id AND l.mobile_e164=ai_behavior_call_jobs.destination AND l.updated_at=ai_behavior_call_jobs.lead_updated_at AND l.consent_status<>'denied' AND l.dnd_status<>'blocked' AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)))";
export const behaviorReviewDigest=j=>sha256hex('ar3d:behavior-call-review:v1:'+JSON.stringify([
 j.tenant_id,j.id,j.lead_id,j.agent_id,j.revision,j.config_sha256,j.manifest_sha256,j.purpose_code,j.max_seconds,j.language,
 j.destination,j.lead_updated_at,j.consent_ref,j.dnd_ref,j.provider_ref,j.provider_account_id,j.caller,j.reviewed_by,j.reviewed_at,j.review_expires_at
]));
export const behaviorPin=j=>({tenantId:j.tenant_id,agentId:j.agent_id,revision:j.revision,configDigest:j.config_sha256,manifestDigest:j.manifest_sha256});
const staticUnsafe=/(?:[\d०-९][\s-]?){8}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\{\{|\$\{|\b(?:otp|password|cvv|aadhaar|aadhar|pin number|account number|card number|diagnosis|patient record)\b|ओटीपी|पासवर्ड|आधार/iu;
// Initial production streaming lane deliberately fits the 50-query D1 ceiling.
export const REALTIME_CALL_SECONDS=90;
// Extended streaming requires an explicit operator review of actual Workers
// plan capacity and a sufficient configured query ceiling. Never infer plan
// access from provider credits, nor enable or purchase a plan here.
// 600s: <=150 periodic reads, <=120 turn reads/writes, plus handshake
// and safety headroom. Keep the existing free session's 28 active queries.
export function behaviorRealtimePolicy(env={}){
 const raw=env.AR3D_DISPATCH_QUERY_BUDGET;
 const extended=env.AR3D_REALTIME_EXTENDED_APPROVED==='approved'&&typeof raw==='string'&&/^\d{3}$/.test(raw)&&Number(raw)>=400&&Number(raw)<=950;
 return {maxSeconds:extended?600:REALTIME_CALL_SECONDS,activeQueries:extended?320:28,extended};
}
export const realtimeDurationAllowed=(env,seconds)=>callSeconds(seconds)&&seconds<=behaviorRealtimePolicy(env).maxSeconds;
// Default preserves the initial shared ceiling; change only to an operator-reviewed
// actual provider account limit. No automatic plan activation or capacity claim.
export function realtimeConcurrencyLimit(env={}){
 const raw=env.AR3D_REALTIME_REVIEWED_STREAM_SLOTS;
 return typeof raw==='string'&&/^[1-9]\d{0,2}$/.test(raw)&&Number(raw)<=100?Number(raw):20;
}
export const realtimeBehaviorPack=p=>p?.config?.voice?.delivery==='live'&&p.config.voice.streamAudio==='mulaw8k';
export const realtimeBudgetOkay=(c,pack=null)=>c?.sarvam?.currency==='INR'&&c.sarvam.pulseMicros>=(pack?.config?.voice?.groundedRepliesVersion===1?3100000:289100);
export async function validatePublicCallPack(pack){
 const c=pack.config;
 const texts=[c.greeting,c.information,c.closing,...(c.voice.consentCompany?[c.voice.consentCompany]:[]),...c.questions.flatMap(q=>[q.text,...q.choices,...(q.answerAliases||[]).map(a=>a.phrase),...q.rules.flatMap(r=>[r.equals,r.reply])]),...c.faq.flatMap(f=>[f.question,f.answer,...(f.aliases||[]),...(f.context?.followUps||[])])];
 if(texts.some(s=>staticUnsafe.test(s)))throw Error('behavior_public_static_script_required');
 if(c.voice.delivery==='live'&&(!realtimeBehaviorPack(pack)||!c.voice.consentCompany||c.voice.streamConsentVersion!==1||c.mode==='announcement'))throw Error('behavior_realtime_requires_reviewed_consent_and_questions');
 await beginBehaviorCall(pack);
 return pack;
}
export async function currentBehaviorPack(env,j,{latest=false}={}){
 const pin=behaviorPin(j);
 const pack=await readApprovedBehaviorPack(env,{tenantId:pin.tenantId,agentId:pin.agentId,revision:pin.revision,configDigest:pin.configDigest,manifestDigest:pin.manifestDigest,requireLatest:latest});
 if((pack.config.language==='en'?'en':'hi')!==j.language)throw Error('behavior_job_language_changed');
 if(realtimeBehaviorPack(pack)&&!callSeconds(j.max_seconds))throw Error('behavior_realtime_duration_invalid');
 return validatePublicCallPack(pack);
}
export function isBehaviorCallSession(row){
 try{return JSON.parse(row.survey_json).phoneMeta?.mode===BEHAVIOR_CALL_MODE}catch{return false}
}
const metersV1=['sttRoundedSeconds','sttFailedRequests','sttAudioMs','sttDurationUnknown','llmRequests','llmInputTokens','llmOutputTokens','llmUsageUnknown'];
const metersV2=[...metersV1,'ttsRequests','ttsV4FlashCharacters','ttsV3Characters','ttsUsageUnknown'];
const boundedMeter=k=>Number.isSafeInteger(k)&&k>=0&&k<=1000000000;
export function recordBehaviorStreamMetrics(doc,metrics){
 const m=doc?.phoneMeta,version=m?.costMeterVersion,keys=version===2?metersV2.slice(4):metersV1.slice(4);
 if(!m||![1,2].includes(version)||!keys.every(k=>boundedMeter(m[k])))throw Error('behavior_stream_meter_scope_invalid');
 const expected=version===2?2:1;
 if(metrics?.version!==expected||!keys.every(k=>boundedMeter(metrics[k]))){
  if(metrics||m.llmRequests>0)m.llmUsageUnknown=1;
  if(version===2&&(metrics||m.ttsRequests>0)){m.ttsRequests=Math.max(1,m.ttsRequests);m.ttsUsageUnknown=Math.max(1,m.ttsUsageUnknown||0);}
  return false;
 }
 if(metrics.llmRequests===0&&(metrics.llmInputTokens>0||metrics.llmOutputTokens>0||metrics.llmUsageUnknown>0)){
  m.llmRequests=0;m.llmInputTokens=metrics.llmInputTokens;m.llmOutputTokens=metrics.llmOutputTokens;m.llmUsageUnknown=1;
  if(version===2){m.ttsRequests=Math.max(metrics.ttsRequests,metrics.ttsUsageUnknown?1:0);m.ttsV4FlashCharacters=metrics.ttsV4FlashCharacters;m.ttsV3Characters=metrics.ttsV3Characters;m.ttsUsageUnknown=metrics.ttsUsageUnknown||0}
  return false;
 }
 if(metrics.llmRequests>0&&(metrics.llmInputTokens<1||metrics.llmOutputTokens<1)&&metrics.llmUsageUnknown===0){
  m.llmRequests=metrics.llmRequests;m.llmInputTokens=metrics.llmInputTokens;m.llmOutputTokens=metrics.llmOutputTokens;m.llmUsageUnknown=1;
  if(version===2){m.ttsRequests=metrics.ttsRequests;m.ttsV4FlashCharacters=metrics.ttsV4FlashCharacters;m.ttsV3Characters=metrics.ttsV3Characters;m.ttsUsageUnknown=metrics.ttsUsageUnknown||0}
  return false;
 }
 if(version===2){
  const chars=metrics.ttsV4FlashCharacters+metrics.ttsV3Characters;
  if(metrics.ttsRequests>20||metrics.ttsUsageUnknown>metrics.ttsRequests||
   metrics.ttsRequests===0&&(chars!==0||metrics.ttsUsageUnknown!==0)||
   metrics.ttsRequests>0&&(chars===0||chars>metrics.ttsRequests*260)){
   m.ttsRequests=Math.max(1,metrics.ttsRequests);m.ttsV4FlashCharacters=metrics.ttsV4FlashCharacters;m.ttsV3Characters=metrics.ttsV3Characters;m.ttsUsageUnknown=Math.max(1,metrics.ttsUsageUnknown);
   m.llmRequests=metrics.llmRequests;m.llmInputTokens=metrics.llmInputTokens;m.llmOutputTokens=metrics.llmOutputTokens;m.llmUsageUnknown=metrics.llmUsageUnknown;
   return false;
  }
  m.ttsRequests=metrics.ttsRequests;m.ttsV4FlashCharacters=metrics.ttsV4FlashCharacters;m.ttsV3Characters=metrics.ttsV3Characters;m.ttsUsageUnknown=metrics.ttsUsageUnknown;
 }
 m.llmRequests=metrics.llmRequests;m.llmInputTokens=metrics.llmInputTokens;m.llmOutputTokens=metrics.llmOutputTokens;m.llmUsageUnknown=metrics.llmUsageUnknown;
 return true;
}
export function parseBehaviorSession(j,row){
 if(!j||!row||row.id!==j.session_id||row.job_id!==j.id||row.tenant_id!==j.tenant_id||row.lead_id!==j.lead_id||
  row.destination!==j.destination||row.lead_updated_at!==j.lead_updated_at||row.actor_id!==j.actor_id||row.language!==j.language||
  row.provider_account_id!==j.provider_account_id||row.caller!==j.caller||row.rate_slot!==null||!Number.isInteger(row.turn)||row.turn<0||row.turn>60)throw Error('behavior_call_session_mismatch');
 const d=JSON.parse(row.survey_json),b=d.behavior,m=d.phoneMeta,meters=m?.costMeterVersion===2?metersV2:metersV1;
 if(!exact(d,['behavior','phoneMeta'])||!exact(b,['reviewSha256','progress','claimedRecording'])||b.reviewSha256!==j.review_sha256||
  JSON.stringify(b.progress?.pin)!==JSON.stringify(behaviorPin(j))||b.progress?.events?.length!==row.turn||
  !(b.claimedRecording===null||digest(b.claimedRecording))||
  m?.mode!==BEHAVIOR_CALL_MODE||m.engine!=='sarvam'||m.dispatchVersion!==1||![1,2].includes(m.costMeterVersion)||
  !meters.every(k=>boundedMeter(m[k]))||
  m.costMeterVersion===2&&(m.ttsRequests>20||m.ttsUsageUnknown>m.ttsRequests||
   m.ttsRequests===0&&(m.ttsV4FlashCharacters+m.ttsV3Characters!==0||m.ttsUsageUnknown!==0)||
   m.ttsRequests>0&&(m.ttsV4FlashCharacters+m.ttsV3Characters>m.ttsRequests*260||m.ttsV4FlashCharacters+m.ttsV3Characters===0&&m.ttsUsageUnknown===0)))
  throw Error('behavior_call_session_mismatch');
 return d;
}
export function exactBehaviorSession(j,row){try{parseBehaviorSession(j,row);return true}catch{return false}}
export async function behaviorSessionDoc(j,pack){
 const start=await beginBehaviorCall(pack),costMeterVersion=pack.config.voice.groundedRepliesVersion===1?2:1;
 const meters=costMeterVersion===2?metersV2:metersV1;
 return {behavior:{reviewSha256:j.review_sha256,progress:start.state,claimedRecording:null},phoneMeta:{mode:BEHAVIOR_CALL_MODE,dispatchVersion:1,engine:'sarvam',costMeterVersion,...Object.fromEntries(meters.map(k=>[k,0])),...(realtimeBehaviorPack(pack)?{streamState:'ready'}:{})}};
}
export const behaviorDeadline=j=>j.max_seconds*1000+25000;
const behaviorServicePurposes=new Set([
 'property_information','site_visit','school_admission','appointment_reminder',
 'service_reminder','service_update','customer_support_followup',
 'finance_emi_notice','emi_due_notice','loan_due_notice','payment_due_notice','internal_ai_test'
]);
const behaviorBfsiPurposes=new Set([
 'banking_service_notice','insurance_renewal_notice','policy_renewal_notice'
]);
export function behaviorCommunicationType(env={},purposeCode=null){
 if(behaviorBfsiPurposes.has(purposeCode))return 'bfsi_service';
 if(behaviorServicePurposes.has(purposeCode))return 'service';
 const configured=env.AR3D_AI_BEHAVIOR_COMMUNICATION_TYPE;
 if(['service','promotional','bfsi_service'].includes(configured))return configured;
 return purposeCode===null?'service':'promotional';
}
export function behaviorCommercialCaller(env,purposeCode=null){
 const type=behaviorCommunicationType(env,purposeCode);
 if(type==='promotional')return env.AR3D_PLIVO_PROMOTIONAL_CALLER_NUMBER;
 if(type==='service')return env.AR3D_PLIVO_SERVICE_CALLER_NUMBER||
  (/^\+9180\d{8}$/.test(env.AR3D_PLIVO_CALLER_NUMBER||'')?env.AR3D_PLIVO_CALLER_NUMBER:null);
 if(type==='bfsi_service')return env.AR3D_PLIVO_BFSI_CALLER_NUMBER;
 return null;
}
export async function currentBehaviorJob(env,j,now,{hold=false,session=false,latest=false,pack=false}={}){
 if(!j||!behaviorCallsEnabled(env)||j.revoked_at!==null||!j.actor_id||!Number.isSafeInteger(now)||j.review_expires_at<=now||j.release_expires_at<=now||
  !purposeCode(j.purpose_code)||!callSeconds(j.max_seconds)||j.provider_account_id!==env.PLIVO_AUTH_ID||j.caller!==behaviorCommercialCaller(env,j.purpose_code)||
  await behaviorReviewDigest(j)!==j.review_sha256)return null;
 const live=await env.CRM_DB.prepare("SELECT 1 AS ok FROM ai_behavior_call_jobs WHERE tenant_id=? AND id=? AND state=? AND updated_at=? AND revoked_at IS NULL AND "+behaviorEligibility).bind(j.tenant_id,j.id,j.state,j.updated_at).first();
 if(!live)return null;
 const control=env.CONTROL_DB;
 const t=await control.prepare("SELECT t.display_name FROM tenants t JOIN human_users u ON u.id=? JOIN human_users r ON r.id=? WHERE t.id=? AND t.status='active' AND t.storage_mode='shared' AND "+industryActorPredicate+" AND r.status='active' AND r.global_role='super_admin' AND EXISTS(SELECT 1 FROM human_mfa_settings m WHERE m.user_id=r.id AND m.enabled_at IS NOT NULL)").bind(j.actor_id,j.reviewed_by,j.tenant_id).first();
 if(!t||typeof t.display_name!=='string'||!t.display_name.trim()||t.display_name.length>160||/[\u0000-\u001f\u007f]/u.test(t.display_name))return null;
 const gate=await campaignDispatchInterlock(control);if(gate.paused||gate.providerBlocked)return null;
 let h=null;
 if(hold){
  h=await control.prepare("SELECT h.reserved_seconds,p.sarvam_currency,p.sarvam_micros FROM tenant_minute_holds h JOIN provider_cost_reservations p ON p.tenant_id=h.tenant_id AND p.job_id=h.job_id WHERE h.tenant_id=? AND h.job_id=? AND h.state='held' AND h.reserved_seconds=p.reserved_seconds").bind(j.tenant_id,j.id).first();
  if(h?.reserved_seconds!==j.max_seconds)return null;
 }
 let sessionCostVersion=null;
 if(session){
  const s=await control.prepare('SELECT * FROM scripted_phone_pilots WHERE id=? AND tenant_id=? AND job_id=?').bind(j.session_id,j.tenant_id,j.id).first();
  if(!exactBehaviorSession(j,s)||s.hangup_at!==null||s.expires_at<=now||now>=Date.parse(s.created_at)+behaviorDeadline(j))return null;
  sessionCostVersion=parseBehaviorSession(j,s).phoneMeta.costMeterVersion;
 }
 const approved=pack||latest?await currentBehaviorPack(env,j,{latest}):null;
 if(approved&&sessionCostVersion!==null&&sessionCostVersion!==(approved.config.voice.groundedRepliesVersion===1?2:1))return null;
 if(approved){try{await assertCurrentPropertyKnowledge(env.CRM_DB,j.tenant_id,approved.config)}catch{return null}}
 // Only current active work is subject to the current duration policy.
 // Terminal settlement must still read the historical pinned package.
 if(realtimeBehaviorPack(approved)&&!realtimeDurationAllowed(env,j.max_seconds))return null;
 const company=t.display_name.normalize('NFC').trim();
 if(approved?.config.voice.consentCompany!==undefined&&approved.config.voice.consentCompany!==company)return null;
 if(hold&&realtimeBehaviorPack(approved)&&(h.sarvam_currency!=='INR'||h.sarvam_micros<j.max_seconds/30*(approved.config.voice.groundedRepliesVersion===1?3100000:289100)))return null;
 return {company,pack:approved};
}
export async function behaviorTerminalOutcome(env,j,row){
 // Billing never depends on current permission, active tenant or audio availability.
 // Missing/changed evidence makes the result review-only, but never drops a hold.
 const d=parseBehaviorSession(j,row);
 if(row.phase==='declined'&&(d.phoneMeta.keypadOptOut===true||d.behavior.progress.events.at(-1)?.kind==='optout'))return {status:'opted_out',fields:{},skipped:[],effects:['record_opt_out']};
 if(row.phase==='declined'&&row.turn===0)return {status:'declined',fields:{},skipped:[],effects:[]};
 try{
  const p=await currentBehaviorPack(env,j);
  if(d.phoneMeta.costMeterVersion!==(p.config.voice.groundedRepliesVersion===1?2:1))throw Error('behavior_cost_meter_version_mismatch');
  const r=await inspectBehaviorCall(p,d.behavior.progress);
  const status=row.phase==='ended'?'ended':row.phase==='needs_review'?'needs_review':r.status==='awaiting_reply'?'needs_review':r.status;
  // If STOP changed the lead, do not retain earlier captured answers in CRM.
  const propertyFollowup=row.phase==='completed'?positivePropertyFollowup(p.config,j,status,r.fields):null;
  return {status,fields:status==='opted_out'?{}:r.fields,skipped:r.skipped,effects:r.effects,...(propertyFollowup?{propertyFollowup}:{})};
 }catch{return {status:'needs_review',fields:{},skipped:[],effects:['request_human_review']}}
}

// Read-only server timing evidence. Never expose raw audio, transcript, provider
// credentials, call IDs or arbitrary strings from survey_json to the dashboard.
const metricMs=v=>Number.isSafeInteger(v)&&v>=0&&v<=600000;
const metricCount=v=>Number.isSafeInteger(v)&&v>=0&&v<=10000;
const metricTotal=v=>Number.isSafeInteger(v)&&v>=0&&v<=6000000;
const streamReasons=new Set(['completed','callback_requested','transfer_requested','declined','opted_out','ended','needs_review','behavior_stream_backpressure','behavior_stream_billing_unverified']);
export function behaviorVoiceEvidence(j,row){
 try{
  const m=parseBehaviorSession(j,row).phoneMeta;
  if(!['ready','offered','claimed','finished'].includes(m.streamState))return null;
  const d=m.streamMetrics;
  let timing=null;
  const version=d?.version;
  const groundedMetrics=version===2&&[d.ttsRequests,d.ttsV4FlashCharacters,d.ttsV3Characters,d.ttsUsageUnknown].every(metricCount)&&d.ttsRequests<=20&&d.ttsUsageUnknown<=d.ttsRequests&&(d.ttsRequests===0?d.ttsV4FlashCharacters+d.ttsV3Characters===0:d.ttsV4FlashCharacters+d.ttsV3Characters<=d.ttsRequests*260&&(d.ttsV4FlashCharacters+d.ttsV3Characters>0||d.ttsUsageUnknown>0));
  if(m.streamState==='finished'&&version===m.costMeterVersion&&(version===1||groundedMetrics)&&
   [d.recognitionReadyMs,d.firstAudioMs].every(v=>v===null||metricMs(v))&&
   [d.playbackAcks,d.responseCount,d.clearAckCount].every(metricCount)&&
   [d.responseTotalMs,d.clearAckTotalMs].every(metricTotal)&&[d.responseMaxMs,d.clearAckMaxMs].every(metricMs)&&
   d.responseTotalMs<=d.responseCount*600000&&d.clearAckTotalMs<=d.clearAckCount*600000&&
   d.responseMaxMs<=d.responseTotalMs&&d.clearAckMaxMs<=d.clearAckTotalMs){
   timing={recognitionReadyMs:d.recognitionReadyMs,firstAudioMs:d.firstAudioMs,playbackAcks:d.playbackAcks,
    responseCount:d.responseCount,meanResponseQueueMs:d.responseCount?Math.round(d.responseTotalMs/d.responseCount):null,maxResponseQueueMs:d.responseCount?d.responseMaxMs:null,
    clearAckCount:d.clearAckCount,meanClearAckMs:d.clearAckCount?Math.round(d.clearAckTotalMs/d.clearAckCount):null,
    ...(version===2?{groundedReplyRequests:d.ttsRequests,spokenAnswerCharacters:d.ttsV4FlashCharacters+d.ttsV3Characters,ttsUsageVerified:d.ttsUsageUnknown===0}: {})};
  }
  return {mode:'realtime',state:m.streamState,reason:streamReasons.has(m.streamResult)?m.streamResult:null,
   interruptions:metricCount(m.streamInterruptions)?m.streamInterruptions:null,
   providerBillingVerified:m.streamState==='finished'&&m.sttDurationUnknown===0&&m.llmUsageUnknown===0&&(m.costMeterVersion!==2||m.ttsUsageUnknown===0),
   recognizedAudioMs:m.streamState==='finished'&&m.sttDurationUnknown===0&&metricMs(m.sttAudioMs)?m.sttAudioMs:null,timing};
 }catch{return null}
}
