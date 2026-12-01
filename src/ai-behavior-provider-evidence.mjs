// Read-only projection of existing accounting evidence. A matched CDR is a
// duration and amount observation, not a verified currency or invoice line.
// Provider socket usage, client minutes and actual money stay separate.
import {uuid,behaviorVoiceEvidence,parseBehaviorSession} from './ai-behavior-jobs-common.mjs';
const micros=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000000;
const currency=v=>['INR','USD'].includes(v);
const money=v=>typeof v==='string'&&/^(?:0|[1-9]\d{0,8})(?:\.\d{1,8})?$/.test(v);
const seconds=v=>Number.isSafeInteger(v)&&v>=0&&v<=600;
export async function readBehaviorAccountingRows(db,tid,ids){
 if(!uuid(tid)||!Array.isArray(ids)||ids.length>50||!ids.every(uuid))throw Error('invalid_behavior_accounting_scope');
 if(!ids.length)return [];
 const {results}=await db.prepare(
  "SELECT r.job_id,h.state AS hold_state,h.reserved_seconds,h.charged_seconds,h.evidence_ref AS hold_evidence,r.plivo_currency,r.plivo_micros,r.sarvam_currency,r.sarvam_micros,p.currency AS plivo_actual_currency,p.actual_micros AS plivo_actual,s.currency AS sarvam_actual_currency,s.actual_micros AS sarvam_actual FROM provider_cost_reservations r JOIN tenant_minute_holds h ON h.tenant_id=r.tenant_id AND h.job_id=r.job_id LEFT JOIN provider_cost_reconciliations p ON p.tenant_id=r.tenant_id AND p.job_id=r.job_id AND p.provider='plivo' LEFT JOIN provider_cost_reconciliations s ON s.tenant_id=r.tenant_id AND s.job_id=r.job_id AND s.provider='sarvam' WHERE r.tenant_id=? AND r.job_id IN(SELECT value FROM json_each(?))"
 ).bind(tid,JSON.stringify(ids)).all();
 return results;
}
export function behaviorProviderEvidence(j,row,accounting){
 let sessionMatched=false;
 try{parseBehaviorSession(j,row);sessionMatched=true}catch{}
 const receipt=['receipt','settled'].includes(j.state)&&sessionMatched&&uuid(j.call_uuid)&&row.provider_call_id===j.call_uuid&&row.provider_request_id===j.request_id&&Number.isSafeInteger(j.hangup_at)&&j.hangup_at===row.hangup_at&&
  ['completed','declined','ended','needs_review'].includes(row.phase)&&seconds(j.billed_seconds)&&j.billed_seconds%30===0&&seconds(j.connected_seconds)&&j.connected_seconds<=j.billed_seconds&&j.billed_seconds<=j.max_seconds&&money(j.reported_amount)&&Number.isSafeInteger(j.verified_at)&&j.verified_at>=j.hangup_at;
 const a=accounting?.job_id===j.id&&accounting.reserved_seconds===j.max_seconds&&['held','settled','released'].includes(accounting.hold_state)?accounting:null;
 const settled=!!(receipt&&j.state==='settled'&&a?.hold_state==='settled'&&a.charged_seconds===j.billed_seconds&&a.hold_evidence==='plivo-cdr:'+j.call_uuid);
 const provider=key=>{
  if(!a||!currency(a[key+'_currency'])||!micros(a[key+'_micros'])||a[key+'_micros']===0)return null;
  const actual=settled&&currency(a[key+'_actual_currency'])&&a[key+'_actual_currency']===a[key+'_currency']&&micros(a[key+'_actual'])?a[key+'_actual']:null;
  return {currency:a[key+'_currency'],reservedMicros:a[key+'_micros'],actualMicros:actual,state:actual===null?'unreconciled':'operator_reconciled'};
 };
 const voice=sessionMatched?behaviorVoiceEvidence(j,row):null;
 return {cdrVerified:!!receipt,cdrReportedAmount:receipt?j.reported_amount:null,cdrCurrencyVerified:false,
  clientSettlementVerified:settled,clientChargedSeconds:settled?a.charged_seconds:null,holdState:a?.hold_state||null,
  speechUsageVerified:voice?.providerBillingVerified===true&&voice.recognizedAudioMs!==null,
  plivo:provider('plivo'),sarvam:provider('sarvam')};
}

export function staffProviderEvidence(j,row,accounting){
 if(!uuid(j?.handoff_id))return null;
 let sessionMatched=false;
 try{parseBehaviorSession(j,row);sessionMatched=row.provider_call_id===j.handoff_primary_uuid&&row.id===j.session_id}catch{}
 const receipt=!!(sessionMatched&&['receipt','settled'].includes(j.handoff_state)&&uuid(j.handoff_staff_uuid)&&j.handoff_staff_uuid!==j.handoff_primary_uuid&&
  seconds(j.handoff_billed_seconds)&&j.handoff_billed_seconds<=60&&j.handoff_billed_seconds%30===0&&seconds(j.handoff_connected_seconds)&&j.handoff_connected_seconds<=j.handoff_billed_seconds&&
  money(j.handoff_reported_amount)&&Number.isSafeInteger(j.handoff_verified_at)&&Number.isSafeInteger(row.hangup_at)&&j.handoff_verified_at>=row.hangup_at);
 const a=accounting?.job_id===j.handoff_id&&accounting.reserved_seconds===60&&['held','settled','released'].includes(accounting.hold_state)?accounting:null;
 const settled=!!(receipt&&j.handoff_state==='settled'&&a?.hold_state==='settled'&&a.charged_seconds===j.handoff_billed_seconds&&a.hold_evidence==='plivo-cdr:'+j.handoff_staff_uuid);
 const released=!!(j.handoff_state==='released'&&a?.hold_state==='released'&&a.charged_seconds===0&&a.hold_evidence==='handoff-no-submission:'+j.handoff_id);
 const provider=key=>{
  if(!a||!currency(a[key+'_currency'])||!micros(a[key+'_micros'])||!a[key+'_micros'])return null;
  const actual=settled&&a[key+'_actual_currency']===a[key+'_currency']&&micros(a[key+'_actual'])?a[key+'_actual']:null;
  return {currency:a[key+'_currency'],reservedMicros:a[key+'_micros'],actualMicros:actual,state:actual===null?'unreconciled':'operator_reconciled'};
 };
 return {reservationId:j.handoff_id,cdrVerified:receipt,cdrReportedAmount:receipt?j.handoff_reported_amount:null,cdrCurrencyVerified:false,
  clientSettlementVerified:settled,clientChargedSeconds:settled?a.charged_seconds:null,unusedHoldReleased:released,holdState:a?.hold_state||null,
  plivo:provider('plivo'),sarvam:provider('sarvam'),speechGeneratedOnStaffLeg:false};
}
