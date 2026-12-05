// Signed Plivo callbacks for funded, reviewed public/static behavior calls.
// No dialer here. Only short-lived HMAC media links can play the exact approved MP3.
import {sha256hex} from './core.mjs';
import {behaviorJob,parseBehaviorSession,exactBehaviorSession,currentBehaviorJob,behaviorDeadline,isBehaviorCallSession,requestId,digest,uuid} from './ai-behavior-jobs-common.mjs';
import {inspectBehaviorCall,advanceBehaviorCall} from './ai-behavior-call-runtime.mjs';
import {readBehaviorPackPrompt} from './ai-behavior-voice-routes.mjs';
import {behaviorConsentText} from './ai-behavior-voice-plan.mjs';
import {telephonyAudioPreview} from './ai-behavior-telephony-audio.mjs';
import {realtimeBehaviorPack} from './ai-behavior-jobs-common.mjs';
import {behaviorStreamOffer} from './ai-behavior-stream-host.mjs';
import {liveHandoffConfigured,handoffRedirect,offerLiveHandoff} from './ai-handoff-live.mjs';
import {ANSWER_MAX_BYTES,answerContentType,readBoundedBytes,supportsAnswerAudio,speechFailureCode,transcribeSarvamRecordedAnswer} from './scripted-speech.mjs';
import {recordProviderFault,providerFaultBlocked} from './provider-safety.mjs';
import {signalProviderThrottle} from './capacity-signals.mjs';
const HOOK='/v1/provider/plivo/scripted-pilot',enc=new TextEncoder();
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const xml=s=>new Response('<Response>'+s+'</Response>',{headers:{...headers,'Content-Type':'application/xml;charset=utf-8'}});
const end=()=>xml('<Hangup/>'),err=(error,status)=>Response.json({error},{status,headers});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const href=(config,row,step)=>config.origin+HOOK+'/'+row.id+'/'+step;
const states=new Set(['posting','submitted','unknown']);
const phone=s=>String(s||'').replace(/^\+/,'');
const target=(row,p)=>p.get('Direction')==='outbound'&&phone(p.get('To'))===phone(row.destination)&&phone(p.get('From'))===phone(row.caller);
const freshRow=(db,id)=>db.prepare('SELECT * FROM scripted_phone_pilots WHERE id=?').bind(id).first();
const clockFrom=now=>{const start=Date.now();return ()=>now+Math.max(0,Date.now()-start)};
function activeRow(a,b){return !!b&&b.hangup_at===null&&b.phase===a.phase&&b.turn===a.turn&&b.survey_json===a.survey_json&&b.provider_call_id===a.provider_call_id&&b.provider_request_id===a.provider_request_id}
function deadline(j,row){return Math.min(row.expires_at,Date.parse(row.created_at)+behaviorDeadline(j),j.review_expires_at,j.release_expires_at)}
async function current(env,row,now,{pack=true,submittedJob=null}={}){
 const j=submittedJob??await behaviorJob(env.CRM_DB,row.tenant_id,row.job_id);
 if(!j||!states.has(j.state)||!exactBehaviorSession(j,row)||row.hangup_at!==null||now>=deadline(j,row)||now<Date.parse(row.created_at))throw Error('behavior_call_unavailable');
 const live=await currentBehaviorJob(env,j,now,{hold:true,pack});
 if(!live)throw Error('behavior_call_scope_changed');
 const doc=parseBehaviorSession(j,row),view=pack?await inspectBehaviorCall(live.pack,doc.behavior.progress):null;
 return {j,doc,view,pack:live.pack,company:live.company,deadline:deadline(j,row)};
}
async function disclosure(config,row,c,now){
 let prompt;
 if(c.pack.config.voice.consentCompany!==undefined){
  // This clip belongs only to the consent phase, not to a conversation turn.
  prompt='<Play>'+esc(await mediaURL(config,row,c,'system_consent',now))+'</Play>';
 }else{
  // Preserve the exact existing consent behavior for older frozen packages.
  prompt='<Speak voice="Polly.Aditi" language="'+(row.language==='en'?'en-IN':'hi-IN')+'">'+esc(behaviorConsentText(c.company,row.language))+'</Speak>';
 }
 return xml('<GetDigits action="'+esc(href(config,row,'behavior-consent'))+'" method="GET" numDigits="1" validDigits="12" playBeep="false" retries="1" timeout="8">'+prompt+'</GetDigits><Hangup/>');
}
const mediaKey=(config,uses)=>crypto.subtle.importKey('raw',enc.encode(config.token),{name:'HMAC',hash:'SHA-256'},false,uses);
const mediaPayload=(row,pin,id,expires)=>'ar3d:behavior-media:v1:'+JSON.stringify([row.id,row.provider_call_id,row.turn,pin.manifestDigest,id,expires]);
async function mediaURL(config,row,c,id,now){
 const expires=Math.min(now+60000,c.deadline);
 if(!uuid(row.provider_call_id)||expires<=now)throw Error('behavior_media_expired');
 const sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',await mediaKey(config,['sign']),enc.encode(mediaPayload(row,c.doc.behavior.progress.pin,id,expires)))),b=>b.toString(16).padStart(2,'0')).join('');
 return href(config,row,'behavior-audio/'+id+(realtimeBehaviorPack(c.pack)?'.wav':'.mp3'))+'?'+new URLSearchParams({expires:String(expires),sig});
}
async function speech(config,row,c,now,env){
 if(row.hangup_at!==null||now>=c.deadline||!c.view||!['question','completed','declined','needs_review'].includes(row.phase))return end();
 const waiting=c.view.status==='awaiting_reply';
 if(waiting!==(row.phase==='question')||!c.view.play.length)return end();
 let out='';
 for(const id of c.view.play)out+='<Play>'+esc(await mediaURL(config,row,c,id,now))+'</Play>';
 if(waiting)out+='<Record action="'+esc(href(config,row,'behavior-turn/'+row.turn))+'" method="GET" fileFormat="mp3" maxLength="12" timeout="3" finishOnKey="#" playBeep="false"/>';
 return xml(out+(c.view.status==='transfer_requested'&&liveHandoffConfigured(env)?handoffRedirect(config,row):'<Hangup/>'));
}
export async function serveBehaviorVoiceAudio(req,env,config,row,arg,now){
 const clock=clockFrom(now);
 try{
  const q=new URL(req.url).searchParams,match=/^([a-z][a-z0-9_]{0,39})\.(mp3|wav)$/.exec(arg||''),prompt=match?.[1],raw=q.get('expires'),sig=q.get('sig'),expires=Number(raw);
  if(!prompt||[...q].length!==2||q.getAll('expires').length!==1||q.getAll('sig').length!==1||!/^\d{13}$/.test(raw||'')||
   !Number.isSafeInteger(expires)||expires<=now||expires>now+60000||!digest(sig))return err('behavior_audio_unavailable',404);
  if(!row||!isBehaviorCallSession(row)||row.provider_account_id!==config.authId||row.caller!==config.caller||
   !uuid(row.provider_call_id)||!['consent','question','completed','declined','needs_review'].includes(row.phase)||row.hangup_at!==null)return err('behavior_audio_unavailable',404);
  const pin=JSON.parse(row.survey_json).behavior?.progress?.pin;
  const valid=await crypto.subtle.verify('HMAC',await mediaKey(config,['verify']),Uint8Array.from(sig.match(/../g),v=>parseInt(v,16)),enc.encode(mediaPayload(row,pin,prompt,expires)));
  if(!valid)return err('behavior_audio_unavailable',404);
  const c=await current(env,row,now);
  if(match[2]!== (realtimeBehaviorPack(c.pack)?'wav':'mp3'))return err('behavior_audio_unavailable',404);
  const allowed=row.phase==='consent'?row.turn===0&&prompt==='system_consent'&&c.pack.config.voice.consentCompany===c.company:
   prompt!=='system_consent'&&c.view.play.includes(prompt)&&(row.phase==='question')===(c.view.status==='awaiting_reply');
  if(expires>c.deadline||!allowed)return err('behavior_audio_unavailable',404);
  const bytes=await readBehaviorPackPrompt(env,c.pack,prompt);
  const fresh=await freshRow(env.CONTROL_DB,row.id),at=clock();
  if(!activeRow(row,fresh)||expires<=at)return err('behavior_audio_unavailable',404);
  const final=await current(env,fresh,at,{pack:false});
  if(final.company!==c.company)return err('behavior_audio_unavailable',404);
  const playable=realtimeBehaviorPack(c.pack)?telephonyAudioPreview(bytes):bytes;
  return new Response(playable,{headers:{...headers,'Content-Type':realtimeBehaviorPack(c.pack)?'audio/wav':'audio/mpeg','Content-Length':String(playable.length)}});
 }catch{return err('behavior_audio_unavailable',404)}
}
async function providerFault(env,provider,status,row,now){
 if([401,402,403].includes(status))await recordProviderFault(env.CONTROL_DB,provider,status,'behavior:'+row.id+':'+row.turn,now);
 if(status===429&&provider==='sarvam')await signalProviderThrottle(env,'sarvam',now);
}
async function recognize(env,config,row,record,fetcher,ensure,now,language=row.language){
 const meta=await fetcher('https://api.plivo.com/v1/Account/'+config.authId+'/Recording/'+record+'/',{method:'GET',headers:{Authorization:config.authorization},redirect:'manual',signal:AbortSignal.timeout(5000)});
 if(!meta.ok){await providerFault(env,'plivo',meta.status,row,now);throw Error('behavior_recording_metadata_failed')}
 const m=JSON.parse(new TextDecoder().decode(await readBoundedBytes(meta,65536))),duration=Number(m.recording_duration_ms);
 if(m.recording_id!==record||m.call_uuid!==row.provider_call_id||!['mp3','wav'].includes(m.recording_format)||!Number.isFinite(duration)||duration<=0||duration>12500||typeof m.recording_url!=='string'||m.recording_url.length>4096)throw Error('behavior_recording_mismatch');
 const url=new URL(m.recording_url),path='/v1/Account/'+config.authId+'/Recording/'+record+'.'+m.recording_format;
 if(!['https://media.plivo.com','https://aps1.media.plivo.com'].includes(url.origin)||url.pathname!==path||url.username||url.password||url.search||url.hash)throw Error('behavior_recording_url_invalid');
 await ensure();
 const media=await fetcher(url.href,{method:'GET',headers:{Authorization:config.authorization},redirect:'manual',signal:AbortSignal.timeout(5000)});
 if(!media.ok){await providerFault(env,'plivo',media.status,row,now);throw Error('behavior_recording_media_failed')}
 const type=answerContentType(media.headers);if(!supportsAnswerAudio(type))throw Error('behavior_recording_type_invalid');
 const bytes=await readBoundedBytes(media,ANSWER_MAX_BYTES);
 await ensure();
 try{
  const answer=await transcribeSarvamRecordedAnswer(env.SARVAM_API_KEY,bytes,language,type,fetcher);
  return {text:answer.text,durationMs:Math.ceil(duration)};
 }catch(e){
  const code=speechFailureCode(e);if(/^sarvam_http_\d{3}$/.test(code))await providerFault(env,'sarvam',Number(code.slice(-3)),row,now);
  throw e;
 }
}
const phaseFor=s=>s==='awaiting_reply'?'question':s==='opted_out'?'suppressing':s==='declined'?'declined':s==='needs_review'?'needs_review':'completed';
async function change(db,row,phase,doc,turn=row.turn){
 const raw=JSON.stringify(doc),r=await db.prepare("UPDATE scripted_phone_pilots SET phase=?,survey_json=?,turn=? WHERE id=? AND phase=? AND turn=? AND survey_json=? AND provider_call_id=? AND hangup_at IS NULL").bind(phase,raw,turn,row.id,row.phase,row.turn,row.survey_json,row.provider_call_id).run();
 return r.meta.changes===1?{...row,phase,survey_json:raw,turn}:null;
}
export async function handleBehaviorVoiceCallback(env,config,original,step,arg,p,{now,fetcher,finishOptOut}){
 if(step==='behavior-handoff'&&!arg)return offerLiveHandoff(env,config,original,p,{now});
 const db=env.CONTROL_DB,clock=clockFrom(now),call=p.get('CallUUID'),request=p.get('ALegRequestUUID')||p.get('RequestUUID');
 if(!uuid(call)||!original.job_id||!['answer','hangup','behavior-consent','behavior-turn'].includes(step)||step!=='behavior-turn'&&arg)return end();
 try{
  let row=original,j=await behaviorJob(env.CRM_DB,row.tenant_id,row.job_id);
  if(!j||!states.has(j.state)||!exactBehaviorSession(j,row))return end();
  if(!row.provider_request_id&&['answer','hangup'].includes(step)&&requestId(request)&&target(row,p)){
   await db.prepare("UPDATE scripted_phone_pilots SET provider_request_id=? WHERE id=? AND provider_request_id IS NULL AND provider_call_id IS NULL AND phase IN('requested','unknown') AND hangup_at IS NULL AND survey_json=?").bind(request,row.id,row.survey_json).run();
   row=await freshRow(db,row.id);
  }
  if(!exactBehaviorSession(j,row)||!row.provider_request_id||request&&request!==row.provider_request_id)return end();
  if(step==='hangup'){
   if(row.provider_call_id?row.provider_call_id!==call:!target(row,p)||request!==row.provider_request_id)return end();
   const raw=p.get('Duration'),duration=/^\d{1,3}$/.test(raw||'')?Number(raw):null;
   await db.prepare("UPDATE scripted_phone_pilots SET hangup_at=COALESCE(hangup_at,?),duration_seconds=COALESCE(duration_seconds,?),provider_call_id=COALESCE(provider_call_id,?),phase=CASE WHEN phase='transcribing' THEN 'needs_review' WHEN phase IN('requested','unknown','consent','question','finishing') THEN 'ended' ELSE phase END WHERE id=? AND provider_request_id=? AND (provider_call_id IS NULL OR provider_call_id=?)").bind(now,duration,call,row.id,row.provider_request_id,call).run();
   if(row.phase==='suppressing')await finishOptOut(env,row,now);
   return new Response(null,{status:204,headers});
  }
  if(row.provider_call_id===call&&row.phase==='suppressing')return finishOptOut(env,row,now);
  // STOP takes precedence over revocation, provider faults and late hangup.
  if(step==='behavior-consent'&&p.get('Digits')==='2'&&row.provider_call_id===call&&row.turn===0&&['consent','question','completed','ended','needs_review'].includes(row.phase)){
   const d=parseBehaviorSession(j,row);d.phoneMeta.keypadOptOut=true;
   const raw=JSON.stringify(d),saved=await db.prepare("UPDATE scripted_phone_pilots SET phase='suppressing',survey_json=? WHERE id=? AND provider_call_id=? AND turn=0 AND phase=? AND survey_json=?").bind(raw,row.id,call,row.phase,row.survey_json).run();
   return saved.meta.changes===1?finishOptOut(env,{...row,phase:'suppressing',survey_json:raw},now):end();
  }
  if(row.hangup_at!==null||row.expires_at<=now)return end();
  if(step==='answer'){
   if(!target(row,p)||request!==row.provider_request_id)return end();
   // currentBehaviorJob still checks the live state and updated_at. During
   // submission the job can move from posting to submitted, so reload it.
   const c=await current(env,row,clock(),{submittedJob:j.state==='submitted'?j:null});
   if(row.provider_call_id)return row.provider_call_id===call&&row.phase==='consent'&&row.turn===0?await disclosure(config,row,c,clock()):end();
   const saved=await db.prepare("UPDATE scripted_phone_pilots SET provider_call_id=?,phase='consent' WHERE id=? AND phase IN('requested','unknown') AND provider_call_id IS NULL AND provider_request_id=? AND hangup_at IS NULL AND survey_json=?").bind(call,row.id,row.provider_request_id,row.survey_json).run();
   return saved.meta.changes===1?await disclosure(config,{...row,provider_call_id:call,phase:'consent'},c,clock()):end();
  }
  if(row.provider_call_id!==call)return end();
  if(step==='behavior-consent'){
   if(row.phase!=='consent'||row.turn!==0)return end();
   const digit=p.get('Digits');
   if(digit!=='1'){await change(db,row,'declined',parseBehaviorSession(j,row));return end()}
   const c=await current(env,row,clock());
   if(realtimeBehaviorPack(c.pack)){
    const offer=await behaviorStreamOffer(config,row,c,clock(),env);
    const next=await change(db,row,'question',offer.doc);
    return next?xml('<Stream bidirectional="true" audioTrack="inbound" keepCallAlive="true" streamTimeout="'+offer.seconds+'" contentType="audio/x-mulaw;rate=8000">'+esc(offer.url)+'</Stream>'+(liveHandoffConfigured(env)?handoffRedirect(config,row):'<Hangup/>')):end();
   }
   const phase=phaseFor(c.view.status),next=await change(db,row,phase,c.doc);
   return next?speech(config,next,c,clock(),env):end();
  }
  if(step!=='behavior-turn'||!/^\d{1,2}$/.test(arg||'')||Number(arg)!==row.turn)return end();
  if(row.phase==='transcribing')return err('behavior_answer_processing',503);
  if(row.phase!=='question')return end();
  const c=await current(env,row,clock());
  if(realtimeBehaviorPack(c.pack)||c.doc.phoneMeta.streamState||c.view.status!=='awaiting_reply'||c.doc.behavior.claimedRecording!==null)return end();
  const record=p.get('RecordingID'),hasRecord=requestId(record);
  const hash=await sha256hex(hasRecord?'ar3d:behavior-recording:v1:'+record:'ar3d:behavior-empty:v1:'+row.id+':'+row.turn);
  if(c.doc.behavior.progress.events.some(e=>e.recordingSha256===hash))return end();
  const pending={...c.doc,behavior:{...c.doc.behavior,claimedRecording:hash},phoneMeta:{...c.doc.phoneMeta,sttFailedRequests:c.doc.phoneMeta.sttFailedRequests+(hasRecord?1:0)}};
  const claim=await change(db,row,'transcribing',pending);
  if(!claim)return err('behavior_answer_processing',503);
  const ensure=async()=>{
   const fresh=await freshRow(db,row.id);if(!activeRow(claim,fresh))throw Error('behavior_call_changed');
   await current(env,fresh,clock(),{pack:false});
   if(await providerFaultBlocked(db))throw Error('behavior_provider_blocked');
  };
  let answer=null;
  if(hasRecord)try{await ensure();answer=await recognize(env,config,claim,record,fetcher,ensure,clock(),c.pack.config.language)}catch{}
  const metered={...pending.phoneMeta};
  if(answer){metered.sttFailedRequests--;metered.sttRoundedSeconds+=Math.ceil(answer.durationMs/1000);metered.sttAudioMs+=answer.durationMs}
  let active=true;try{await ensure()}catch{active=false}
  let next=await advanceBehaviorCall(c.pack,c.doc.behavior.progress,{expectedTurn:row.turn,recordingSha256:hash,transcript:answer?.text??null,technicalFailure:hasRecord&&!answer});
  if(!active&&next.status!=='opted_out')next=await advanceBehaviorCall(c.pack,c.doc.behavior.progress,{expectedTurn:row.turn,recordingSha256:hash,transcript:null,technicalFailure:true});
  const phase=phaseFor(next.status),doc={...pending,behavior:{...pending.behavior,progress:next.state,claimedRecording:null},phoneMeta:metered},raw=JSON.stringify(doc);
  const saved=await db.prepare("UPDATE scripted_phone_pilots SET phase=?,survey_json=?,turn=? WHERE id=? AND provider_call_id=? AND turn=? AND survey_json=? AND ((phase='transcribing' AND hangup_at IS NULL) OR (phase='needs_review' AND hangup_at IS NOT NULL AND ? IN('suppressing','needs_review')))").bind(phase,raw,next.turn,row.id,call,row.turn,claim.survey_json,phase).run();
  if(saved.meta.changes!==1)return end();
  const after={...claim,phase,survey_json:raw,turn:next.turn};
  if(phase==='suppressing')return finishOptOut(env,after,now);
  if(!active)return end();
  const latest=await freshRow(db,row.id);
  if(!activeRow(after,latest))return end();
  return speech(config,latest,{...c,doc,view:next},clock(),env);
 }catch{return end()}
}
