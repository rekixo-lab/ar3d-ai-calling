// Consent-bound one-use WebSocket gateway. No public dialer or reconnect.
// The existing durable job/hold owns the call, and unknown speech billing is
// retained at the full reservation. Only already reviewed static audio plays.
import {behaviorJob,parseBehaviorSession,exactBehaviorSession,currentBehaviorJob,behaviorEligibility,behaviorCallsEnabled,realtimeBehaviorPack,behaviorRealtimePolicy,realtimeDurationAllowed,REALTIME_CALL_SECONDS,uuid,digest,recordBehaviorStreamMetrics} from './ai-behavior-jobs-common.mjs';
import {verifiedPlivoGet} from './plivo-signature.mjs';
import {readBehaviorPackPrompt} from './ai-behavior-voice-routes.mjs';
import {createBehaviorRealtimeBridge,behaviorRealtimeRecognitionURL} from './ai-behavior-realtime-bridge.mjs';
import {industryActorPredicate} from './industry-dispatch-authority.mjs';
import {dispatchPausePredicate} from './calling-dispatch-pause.mjs';
import {recordProviderFault,recordSarvamSocketFault} from './provider-safety.mjs';
import {semanticFundingConfig,selectSemanticQuestion,claimSemanticRequest} from './ai-behavior-semantic.mjs';
import {selectGroundedReply} from './ai-behavior-grounded-reply.mjs';
import {behaviorVoiceSettings,sarvamSpeechRequest,speechEstimateMicros} from './ai-behavior-voice-plan.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {validTelephonyAudio,TELEPHONY_MAX_BYTES} from './ai-behavior-telephony-audio.mjs';
import {propertyKnowledgeSourceGuard} from './ai-behavior-property-knowledge.mjs';
import {signalProviderThrottle} from './capacity-signals.mjs';
import {liveHandoffConfigured} from './ai-handoff-live.mjs';
const ROOT='/v1/provider/plivo/scripted-pilot/',enc=new TextEncoder();
const deny=(status=403)=>new Response('Streaming session unavailable',{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const phases=new Set(['posting','submitted','unknown']);
const rawRow=(db,id)=>db.prepare('SELECT * FROM scripted_phone_pilots WHERE id=?').bind(id).first();
const key=(config,ops)=>crypto.subtle.importKey('raw',enc.encode(config.token),{name:'HMAC',hash:'SHA-256'},false,ops);
const payload=(row,doc,expires)=>'ar3d:behavior-stream:v1:'+JSON.stringify([row.id,row.tenant_id,row.job_id,row.provider_account_id,row.provider_call_id,row.provider_request_id,doc.behavior.progress.pin.manifestDigest,expires]);
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
export async function behaviorStreamOffer(config,row,c,now,env={}){
 if(!realtimeBehaviorPack(c.pack)||!realtimeDurationAllowed(env,c.j.max_seconds)||row.phase!=='consent'||row.turn!==0||c.doc.phoneMeta.streamState!=='ready'||!uuid(row.provider_call_id))throw Error('behavior_stream_offer_invalid');
 const expires=Math.min(now+30000,c.deadline),seconds=Math.min(c.j.max_seconds,Math.floor((c.deadline-now)/1000));
 if(seconds<10||expires<=now)throw Error('behavior_stream_offer_expired');
 const doc={...c.doc,phoneMeta:{...c.doc.phoneMeta,streamState:'offered',streamOfferExpiresAt:expires}};
 const token=hex(await crypto.subtle.sign('HMAC',await key(config,['sign']),enc.encode(payload(row,doc,expires))));
 return {doc,seconds,url:config.origin.replace(/^https:/,'wss:')+ROOT+row.id+'/behavior-stream?'+new URLSearchParams({expires:String(expires),token})};
}
async function signed(req,config,url){
 if(await verifiedPlivoGet(req,config,url))return true;
 // Plivo signs the complete upgrade URI; Workers may expose HTTPS for WSS.
 const alternate=new URL(url.href.replace(/^https:/,'wss:').replace(/^http:/,'ws:'));
 return alternate.href!==url.href&&await verifiedPlivoGet(req,config,alternate);
}
function close(socket){try{socket?.close(1000,'Session ended')}catch{}}
export async function handleBehaviorStreamUpgrade(req,env,config,id,{
 now=Date.now(),fetcher=fetch,finishOptOut,makePair=()=>Object.values(new WebSocketPair()),
 upgrade=client=>new Response(null,{status:101,webSocket:client}),clock=null,
 // Injectable clock and scheduler are only for synthetic transport tests.
 schedule=(f)=>setInterval(f,500),unschedule=t=>clearInterval(t)
}={}){
 const startedTime=Date.now(),db=env.CONTROL_DB;
 clock=clock??(()=>now+Math.max(0,Date.now()-startedTime));
 let row,j,doc,pack;
 try{
  const url=new URL(req.url),q=url.searchParams,expires=Number(q.get('expires')),token=q.get('token');
  if(req.method!=='GET'||req.headers.get('Upgrade')?.toLowerCase()!=='websocket'||url.origin.replace(/^wss:/,'https:')!==config.origin||
   url.pathname!==ROOT+id+'/behavior-stream'||!uuid(id)||[...q].length!==2||q.getAll('expires').length!==1||q.getAll('token').length!==1||
   !/^\d{13}$/.test(q.get('expires')||'')||!Number.isSafeInteger(expires)||expires<=now||expires>now+30000||!digest(token)||
   !behaviorCallsEnabled(env)||typeof finishOptOut!=='function'||!await signed(req,config,url))return deny();
  row=await rawRow(db,id);
  if(!row||row.phase!=='question'||row.turn!==0||row.hangup_at!==null||row.expires_at<=now||row.provider_account_id!==config.authId||row.caller!==config.caller||!uuid(row.provider_call_id))return deny();
  j=await behaviorJob(env.CRM_DB,row.tenant_id,row.job_id);
  if(!j||!phases.has(j.state)||!realtimeDurationAllowed(env,j.max_seconds)||!exactBehaviorSession(j,row))return deny();
  doc=parseBehaviorSession(j,row);
  if(doc.phoneMeta.streamState!=='offered'||doc.phoneMeta.streamOfferExpiresAt!==expires||doc.behavior.claimedRecording!==null||
   !await crypto.subtle.verify('HMAC',await key(config,['verify']),Uint8Array.from(token.match(/../g),s=>parseInt(s,16)),enc.encode(payload(row,doc,expires))))return deny();
  const c=await currentBehaviorJob(env,j,clock(),{hold:true,pack:true});
  if(!c||!realtimeBehaviorPack(c.pack)||c.pack.config.voice.consentCompany!==c.company)return deny();
  pack=c.pack;
  const at=clock();
  if(at>=expires||at>=row.expires_at||at>=j.release_expires_at)return deny();
  // The CAS is the only entrance. Mark unknown BEFORE any provider connection,
  // so eviction, timeout or ambiguous billing can never look like free usage.
  doc={...doc,phoneMeta:{...doc.phoneMeta,streamState:'claimed',sttDurationUnknown:1}};
  const next=JSON.stringify(doc);
  const claim=await db.prepare("UPDATE scripted_phone_pilots SET survey_json=? WHERE id=? AND phase='question' AND turn=0 AND provider_call_id=? AND survey_json=? AND hangup_at IS NULL AND expires_at>?").bind(next,row.id,row.provider_call_id,row.survey_json,at).run();
  if(claim.meta.changes!==1)return deny(409);
  row={...row,survey_json:next};
 }catch{return deny()}
 const deadline=Math.min(row.expires_at,j.review_expires_at,j.release_expires_at,clock()+j.max_seconds*1000);
 let local,sarvam,bridge,timer=null,ticking=false,connecting=false,closed=false,lastCheck=-Infinity,queries=0;
 // Preserve the existing free-session query ceiling. Only an explicitly
 // reviewed extended call can use the larger bounded active query allowance.
 const activeLimit=j.max_seconds>REALTIME_CALL_SECONDS?behaviorRealtimePolicy(env).activeQueries:28;
 const take=()=>{if(++queries>activeLimit)throw Error('behavior_stream_query_budget')};
 const currentDoc=()=>parseBehaviorSession(j,row);
 const propertyGuard=propertyKnowledgeSourceGuard(pack.config);
 const crmCheck=async()=>{
  take();const at=clock();
  return !!await env.CRM_DB.prepare("SELECT 1 AS ok FROM ai_behavior_call_jobs WHERE tenant_id=? AND id=? AND session_id=? AND actor_id=? AND review_sha256=? AND state IN('posting','submitted','unknown') AND revoked_at IS NULL AND review_expires_at>? AND release_expires_at>? AND "+behaviorEligibility+propertyGuard.sql).bind(j.tenant_id,j.id,row.id,j.actor_id,j.review_sha256,at,at,...(propertyGuard.sql?[...propertyGuard.args,j.tenant_id]:[])).first();
 };
 // Reuse one complete Control DB guard for periodic authorization and the
 // turn CAS. A successful turn refreshes both checks without two redundant
 // queries on the next timer tick. The periodic 8s ceiling stays unchanged.
 const scopeSql="SELECT 1 FROM scripted_phone_pilots s JOIN tenants t ON t.id=s.tenant_id JOIN human_users u ON u.id=s.actor_id JOIN human_users r ON r.id=? JOIN tenant_minute_holds h ON h.tenant_id=s.tenant_id AND h.job_id=s.job_id JOIN provider_cost_reservations p ON p.tenant_id=h.tenant_id AND p.job_id=h.job_id WHERE s.id=? AND s.tenant_id=? AND s.job_id=? AND s.lead_id=? AND s.lead_updated_at=? AND s.actor_id=? AND s.language=? AND s.destination=? AND s.caller=? AND s.provider_account_id=? AND s.provider_request_id=? AND s.rate_slot IS NULL AND s.turn=? AND s.created_at=? AND s.expires_at=? AND s.phase='question' AND s.hangup_at IS NULL AND s.expires_at>? AND s.provider_call_id=? AND s.survey_json=? AND t.status='active' AND t.storage_mode='shared' AND t.display_name=? AND "+industryActorPredicate+" AND r.status='active' AND r.global_role='super_admin' AND EXISTS(SELECT 1 FROM human_mfa_settings m WHERE m.user_id=r.id AND m.enabled_at IS NOT NULL) AND h.state='held' AND h.reserved_seconds=? AND p.reserved_seconds=h.reserved_seconds AND p.sarvam_currency='INR' AND p.sarvam_micros>=? AND "+dispatchPausePredicate+" AND NOT EXISTS(SELECT 1 FROM provider_safety_events e WHERE e.kind='blocked' AND e.sequence=(SELECT MAX(sequence) FROM provider_safety_events WHERE provider=e.provider))";
 const scopeArgs=at=>[j.reviewed_by,row.id,j.tenant_id,j.id,j.lead_id,j.lead_updated_at,j.actor_id,j.language,j.destination,j.caller,j.provider_account_id,row.provider_request_id,row.turn,row.created_at,row.expires_at,at,row.provider_call_id,row.survey_json,pack.config.voice.consentCompany,j.max_seconds,j.max_seconds/30*(pack.config.voice.groundedRepliesVersion===1?3100000:289100)];
 const authorize=async(force=false)=>{
  const at=clock();if(closed||at>=deadline||!behaviorCallsEnabled(env)||!realtimeDurationAllowed(env,j.max_seconds))return false;
  if(!force&&at-lastCheck<8000)return true;
  if(!await crmCheck())return false;
  take();const checkedAt=clock();
  if(closed||checkedAt>=deadline||!behaviorCallsEnabled(env))return false;
  const s=await db.prepare(scopeSql).bind(...scopeArgs(checkedAt)).first();
  if(!s||closed||clock()>=deadline||!behaviorCallsEnabled(env)||!realtimeDurationAllowed(env,j.max_seconds))return false;
  lastCheck=at;return true;
 };
 const commitTurn=async(prev,next,isCurrent)=>{
  const started=clock();
  if(!isCurrent()||closed||started>=deadline||!behaviorCallsEnabled(env)||!realtimeDurationAllowed(env,j.max_seconds)||!await crmCheck()||!isCurrent())return false;
  const d=currentDoc();
  if(d.phoneMeta.streamState!=='claimed'||JSON.stringify(d.behavior.progress)!==JSON.stringify(prev)||next.events.length!==row.turn+1)return false;
  d.behavior.progress=next;const raw=JSON.stringify(d),at=clock();
  if(!isCurrent()||closed||at>=deadline||!behaviorCallsEnabled(env)||!realtimeDurationAllowed(env,j.max_seconds))return false;
  take();
  // Atomically reject paused, revoked, expired, unfunded or mismatched
  // control sessions even during the cached authorization interval.
  const saved=await db.prepare("UPDATE scripted_phone_pilots SET survey_json=?,turn=? WHERE id=? AND EXISTS("+scopeSql+")")
   .bind(raw,next.events.length,row.id,...scopeArgs(at)).run();
  if(saved.meta.changes!==1)return false;
  row={...row,survey_json:raw,turn:next.events.length};lastCheck=started;return true;
 };
 const recordOptOut=async()=>{
  // Signed session STOP remains effective even if consent was revoked or the
  // carrier hung up just before the final recognition event.
  const s=await rawRow(db,row.id);
  if(!s||!exactBehaviorSession(j,s)||s.provider_call_id!==row.provider_call_id)throw Error('behavior_stream_optout_scope');
  const d=parseBehaviorSession(j,s);
  if(d.phoneMeta.streamState!=='claimed')throw Error('behavior_stream_optout_scope');
  d.phoneMeta.keypadOptOut=true;const raw=JSON.stringify(d);
  const stopped=await db.prepare("UPDATE scripted_phone_pilots SET phase='suppressing',survey_json=? WHERE id=? AND provider_call_id=? AND phase IN('question','completed','ended','needs_review','suppressing') AND survey_json=?")
   .bind(raw,s.id,s.provider_call_id,s.survey_json).run();
  if(stopped.meta.changes!==1)throw Error('behavior_stream_optout_conflict');
  row={...s,phase:'suppressing',survey_json:raw};await finishOptOut(env,row,clock());
 };
 const onFinish=async(outcome)=>{
  if(closed)return;closed=true;
  if(timer!==null)unschedule(timer);
  // Close first to stop audio and end the Plivo stream even if D1 is unavailable.
  const deferClose=outcome.reason==='transfer_requested'&&liveHandoffConfigured(env);
  close(sarvam);if(!deferClose)close(local);
  try{
   let s=await rawRow(db,row.id);
   if(!s||!exactBehaviorSession(j,s)||s.provider_call_id!==row.provider_call_id)return;
   const d=parseBehaviorSession(j,s);
   if(d.phoneMeta.streamState!=='claimed')return;
   const verified=outcome.providerBillingVerified&&Number.isFinite(outcome.billedAudioSeconds)&&outcome.billedAudioSeconds>=0&&outcome.billedAudioSeconds<=j.max_seconds;
   d.phoneMeta.streamState='finished';
   d.phoneMeta.sttDurationUnknown=verified?0:1;
   d.phoneMeta.sttRoundedSeconds=verified?Math.ceil(outcome.billedAudioSeconds):0;
   d.phoneMeta.sttAudioMs=verified?Math.ceil(outcome.billedAudioSeconds*1000):0;
   d.phoneMeta.streamInterruptions=outcome.interruptions||0;
   recordBehaviorStreamMetrics(d,outcome.metrics);
   if(outcome.metrics)d.phoneMeta.streamMetrics=outcome.metrics;
   d.phoneMeta.streamResult=String(outcome.reason||'needs_review').slice(0,80);
   const phase=s.phase==='suppressing'||s.phase==='declined'?s.phase:outcome.reason==='ended'?'ended':
    ['completed','callback_requested','transfer_requested'].includes(outcome.reason)?'completed':outcome.reason==='declined'?'declined':'needs_review';
   const raw=JSON.stringify(d);
   const changed=await db.prepare("UPDATE scripted_phone_pilots SET phase=?,survey_json=? WHERE id=? AND provider_call_id=? AND survey_json=?")
    .bind(phase,raw,s.id,s.provider_call_id,s.survey_json).run();
   if(changed.meta.changes===1&&phase==='suppressing')await finishOptOut(env,{...s,phase,survey_json:raw},clock());
  }catch{/* Unknown reservation was durable before opening the socket. */}
  finally{if(deferClose)close(local)}
 };
 // Each session writes at most one signal of each kind. Never retain the
 // provider's error message, close reason or customer speech.
 const providerSignals=new Set();
 const onProviderSignal=async signal=>{
  if(!['throttle','blocked'].includes(signal.kind)||providerSignals.has(signal.kind))return;
  providerSignals.add(signal.kind);
  try{
   if(signal.kind==='throttle')await signalProviderThrottle(env,'sarvam',clock());
   else await recordSarvamSocketFault(db,signal.status,'behavior-stream-ws:'+row.id,clock());
  }catch{/* Preserve conservative reservation and close even if signaling fails. */}
 };
 const fail=async()=>{try{if(bridge)await bridge.abort();else await onFinish({reason:'needs_review'})}catch{close(sarvam);close(local)}};
 async function connect(){
  if(closed||connecting)return;connecting=true;
  try{
   if(!await authorize(true))throw Error('scope');
   const res=await fetcher(behaviorRealtimeRecognitionURL(pack.config.language,pack.config.voice.recognitionKeyterms),{headers:{Upgrade:'websocket','api-subscription-key':env.SARVAM_API_KEY},redirect:'manual',signal:AbortSignal.timeout(5000)});
   if(!res.webSocket||res.status!==101){
    if([401,402,403].includes(res.status))await recordProviderFault(db,'sarvam',res.status,'behavior-stream:'+row.id,clock());
    if(res.status===429||res.status===503)await onProviderSignal({kind:'throttle'});
    throw Error('provider_upgrade');
   }
   if(closed){close(res.webSocket);return}
   sarvam=res.webSocket;
   sarvam.addEventListener('message',e=>{void bridge.onSarvam(e.data).catch(fail)});
   sarvam.addEventListener('error',()=>{void fail()});sarvam.addEventListener('close',e=>{if(!closed)void (async()=>{if(e.code===1003)await onProviderSignal({kind:'throttle'});await fail()})()});
   sarvam.accept();
  }catch{await fail()}
 }
 try{
  const [client,server]=makePair();local=server;
  bridge=await createBehaviorRealtimeBridge({pack,callId:row.provider_call_id,accountId:config.authId,maxSeconds:j.max_seconds,deadlineAt:deadline,now:clock,
   authorize,selectSemanticFaq:async({turn,transcript,isCurrent})=>{
    if(!isCurrent()||!semanticFundingConfig(env)||queries+5>activeLimit||clock()+4000>=deadline)return null;
    return selectSemanticQuestion({env,config:pack.config,transcript,scope:{tenantId:j.tenant_id,sessionId:row.id,turn},authorize:async()=>isCurrent()&&await authorize(true)&&isCurrent(),now:clock(),fetcher,claim:async(...args)=>{if(!isCurrent())return false;take();return claimSemanticRequest(...args)}});
   },generateGroundedReply:async({turn,transcript,isCurrent})=>{
    if(!isCurrent()||pack.config.voice.groundedRepliesVersion!==1||!semanticFundingConfig(env)||typeof env.SARVAM_API_KEY!=='string'||
     env.AR3D_CAMPAIGN_SARVAM_DISCLOSURE!=='approved'||queries+5>activeLimit||clock()+6000>=deadline)return null;
    const scope={tenantId:j.tenant_id,sessionId:row.id,turn};
    const result=await selectGroundedReply({env,config:pack.config,transcript,scope,authorize:async()=>isCurrent()&&await authorize(true)&&isCurrent(),now:clock(),fetcher,
     timeoutMs:Math.min(1200,Math.max(250,deadline-clock()-4500)),
     claim:async(...args)=>{if(!isCurrent())return false;take();return claimSemanticRequest(...args)}});
    if(!result||result.kind!=='answer'||typeof result.answer!=='string')return result;
    const voice=behaviorVoiceSettings(pack.config);
    if(!['bulbul:v3','bulbul:v4-flash'].includes(voice.model))return {...result,kind:'faq'};
    const characters=Array.from(result.answer).length;
    let request;
    try{request=sarvamSpeechRequest({text:result.answer,estimatedMicros:speechEstimateMicros(result.answer,voice.model)},voice)}
    catch{return {...result,kind:'faq'}}
    // Optional TTS requires two more queries. Keep the incurred model usage
    // if a STOP, close, scope failure, deadline or budget prevents speech.
    try{if(!isCurrent()||queries+2>activeLimit||clock()+5000>=deadline||!await authorize(true)||!isCurrent()||clock()+5000>=deadline)return {...result,kind:'faq'}}
    catch{return {...result,kind:'faq'}}
    const ttsMeta={ttsRequestCount:1,ttsCharacters:characters,ttsModel:voice.model,ttsUsageUnknown:0};
    let response;
    try{
     response=await fetcher('https://api.sarvam.ai/text-to-speech/stream',{method:'POST',redirect:'manual',
      headers:{'api-subscription-key':env.SARVAM_API_KEY,'Content-Type':'application/json','Accept':'audio/mulaw'},
      body:JSON.stringify(request),signal:AbortSignal.timeout(5000)});
    }catch{return {...result,kind:'faq',...ttsMeta,ttsUsageUnknown:1}}
    const type=response.headers.get('content-type')?.split(';')[0].trim();
    if(!response.ok||response.redirected||type!=='audio/mulaw'){
     try{await response.body?.cancel()}catch{}
     if([401,402,403].includes(response.status))await recordProviderFault(db,'sarvam',response.status,'behavior-grounded-tts:'+row.id,clock());
     if(response.status===429||response.status===503)await signalProviderThrottle(env,'sarvam',clock());
     return {...result,kind:'faq',...ttsMeta,ttsUsageUnknown:1};
    }
    let audioBytes;
    try{audioBytes=await readBoundedBytes(response,TELEPHONY_MAX_BYTES)}
    catch{return {...result,kind:'faq',...ttsMeta}}
    if(!isCurrent()||!validTelephonyAudio(audioBytes)||audioBytes.length>80000)return {...result,kind:'faq',...ttsMeta};
    return {...result,audioBytes,...ttsMeta};
   },readClip:p=>readBehaviorPackPrompt(env,pack,p),commitTurn,recordOptOut,sendPlivo:x=>local.send(x),sendSarvam:x=>{if(!sarvam)throw Error('provider_not_connected');sarvam.send(x)},onFinish,onProviderSignal});
  local.addEventListener('message',e=>{void bridge.onPlivo(e.data).then(s=>{if(s.carrierStarted&&!connecting&&!closed)void connect()}).catch(fail)});
  local.addEventListener('error',()=>{void fail()});
  local.addEventListener('close',()=>{if(!closed)void bridge.stop().catch(fail)});
  local.accept();
  timer=schedule(()=>{if(closed||ticking)return;ticking=true;void bridge.tick().catch(fail).finally(()=>{ticking=false})});
  return upgrade(client);
 }catch{await fail();return deny(503)}
}
