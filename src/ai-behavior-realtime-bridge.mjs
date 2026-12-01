// Transport-only bridge for authenticated, consented, version-pinned calls.
// Host must supply authenticated sockets, durable CAS progress, permission
// checks, a maximum funded duration and a terminal accounting callback.
// This module does not dial or open a provider connection itself.
import {beginBehaviorCall,advanceBehaviorCall,behaviorCallStopRequested} from './ai-behavior-call-runtime.mjs';
import {sha256hex} from './core.mjs';
import {validateBehaviorRecognitionKeyterms} from './ai-behavior-core.mjs';
import {validTelephonyAudio,telephonyFrameBase64,telephonySilence} from './ai-behavior-telephony-audio.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,160}$/.test(x);
const invalid=()=>{throw Error('behavior_stream_protocol_invalid')};
const bad=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
function message(raw){
 if(typeof raw!=='string'||raw.length>16384)invalid();
 const x=JSON.parse(raw);
 if(!x||typeof x!=='object'||Array.isArray(x)||typeof x.event!=='string')invalid();
 return x;
}
function mediaBytes(s){
 if(typeof s!=='string'||s.length>2136||!s.length||s.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))invalid();
 const decoded=atob(s);
 if(decoded.length<1||decoded.length>1600||btoa(decoded)!==s)invalid();
 return decoded.length;
}
function int(v){return Number.isSafeInteger(v)&&v>=0}
const clipHash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
export function behaviorRealtimeRecognitionURL(language,recognitionKeyterms=undefined){
 if(!['hi','en','hi-en'].includes(language))invalid();
 const url=new URL('https://api.sarvam.ai/speech-to-text-realtime/ws');
 for(const [k,v] of Object.entries({model:'saaras:v4',language_code:language==='hi-en'?'auto':language==='hi'?'hi-IN':'en-IN',
  mode:language==='hi-en'?'codemix':'transcribe',encoding:'mulaw',sample_rate:'8000',endpointing:'vad',stream_type:'fast',threshold:'0.3',silence_duration_ms:'700',prefix_padding_ms:'300',min_speech_duration_ms:'250'}))
  url.searchParams.set(k,v);
 if(recognitionKeyterms!==undefined)url.searchParams.set('keyterms',JSON.stringify(validateBehaviorRecognitionKeyterms(recognitionKeyterms)));
 return url.toString();
}
export async function createBehaviorRealtimeBridge({pack,callId,accountId,maxSeconds,authorize,readClip,commitTurn,recordOptOut,sendPlivo,sendSarvam,onFinish,onProviderSignal=async()=>{},selectSemanticFaq=async()=>null,generateGroundedReply=async()=>null,now=Date.now,deadlineAt=null}){
 if(pack?.config?.voice?.delivery!=='live'||pack.config.voice.streamAudio!=='mulaw8k'||!uuid(callId)||!id(accountId)||
  !Number.isInteger(maxSeconds)||maxSeconds<90||maxSeconds>600||![authorize,readClip,commitTurn,recordOptOut,sendPlivo,sendSarvam,onFinish,onProviderSignal,now].every(f=>typeof f==='function'))invalid();
 let view=await beginBehaviorCall(pack);
 const started=now(),deadline=Math.min(started+maxSeconds*1000,deadlineAt??Infinity);
 if(!int(started)||deadlineAt!==null&&(!int(deadlineAt)||deadlineAt<=started))invalid();
 let stream=null,ingressStream=null,ingressRejected=false,stopPending=false,carrierEnded=null,request=null,seq=0,lastChunk=-1,lastFinal=-1,activeCheckpoint=null,playQueue=[],generation=0,
  clearing=false,clearAt=0,pendingPlay=null,pendingAudio=null,playing=false,questionStarted=false,blockedSpeech=false,spoken=false,speechAt=0,
  ending=false,endAt=0,finished=false,finishReason=null,inputBytes=0,interruptions=0,billed=null,queueDepth=0,
  lastActivity=started,checkpointDeadline=0,waitingSince=0,optedOut=false;
 let carrierAt=null,recognitionReadyMs=null,firstAudioMs=null,playbackAcks=0,responseAt=null,responseCount=0,responseTotalMs=0,responseMaxMs=0,clearAckCount=0,clearAckTotalMs=0,clearAckMaxMs=0,
  llmRequests=0,llmInputTokens=0,llmOutputTokens=0,llmUsageUnknown=0,
  ttsRequests=0,ttsV4FlashCharacters=0,ttsV3Characters=0,ttsUsageUnknown=0;
 const elapsed=t=>Math.min(600000,Math.max(0,Math.round(now()-t)));
 let chain=Promise.resolve();
 const plivo=x=>sendPlivo(JSON.stringify(x)),sarvam=x=>sendSarvam(JSON.stringify(x));
 // A queued STOP or carrier close must forbid new paid work immediately,
 // including work waiting for an external model or database response.
 const isCurrent=()=>!finished&&!ending&&!stopPending&&!ingressRejected&&!carrierEnded&&now()<deadline;
 const authorized=async()=>{if(!isCurrent()||!await authorize()||!isCurrent())throw Error('behavior_stream_scope_changed')};
 const costMeterVersion=pack.config.voice.groundedRepliesVersion===1?2:1;
 const snapshot=()=>({status:optedOut?'opted_out':view.status,turn:view.turn,carrierStarted:!!stream,connected:!!stream&&!!request,playing,interruptions,inputAudioMs:inputBytes/8,
  providerBillingVerified:billed!==null,billedAudioSeconds:billed,finished,reason:finishReason,
  metrics:{version:costMeterVersion,recognitionReadyMs,firstAudioMs,playbackAcks,responseCount,responseTotalMs,responseMaxMs,clearAckCount,clearAckTotalMs,clearAckMaxMs,llmRequests,llmInputTokens,llmOutputTokens,llmUsageUnknown,
   ...(costMeterVersion===2?{ttsRequests,ttsV4FlashCharacters,ttsV3Characters,ttsUsageUnknown}:{})}});
 async function finish(reason){
  if(finished)return;
  finished=true;finishReason=reason;playQueue=[];pendingAudio=null;pendingPlay=null;activeCheckpoint=null;playing=false;
  // Unknown duration is intentionally null. The host retains the full
  // reservation unless authoritative billing and call evidence agree.
  await onFinish(snapshot());
 }
 async function optOut(){
  if(optedOut)return;
  await recordOptOut();
  optedOut=true;
  if(ending){finishReason='opted_out';return}
  await endingRequest('opted_out');
 }
 async function endingRequest(reason){
  if(finished||ending)return;
  ending=true;finishReason=reason;endAt=now();
  playQueue=[];pendingAudio=null;pendingPlay=null;activeCheckpoint=null;playing=false;
  if(stream)try{plivo({event:'clearAudio',streamId:stream})}catch{}
  if(request){try{sarvam({event:'end'})}catch{await finish(reason)}}else await finish(reason);
 }
 function emitRaw(b){
  for(let i=0;i<b.length;i+=1600)plivo({event:'playAudio',media:{contentType:'audio/x-mulaw',sampleRate:8000,payload:telephonyFrameBase64(b.subarray(i,i+1600))}});
 }
 async function playNext(){
  if(finished||ending||clearing||spoken)return;
  if(!playQueue.length){
   playing=false;activeCheckpoint=null;
   if(view.status!=='awaiting_reply')return endingRequest(view.status);
   waitingSince=now();return;
  }
  await authorized();
  const prompt=playQueue.shift(),entry=pack.manifest.entries.find(x=>x.promptId===prompt);
  if(!entry||prompt==='system_consent')invalid();
  const bytes=await readClip(prompt);
  if(!validTelephonyAudio(bytes)||bytes.length!==entry.bytes||await clipHash(bytes)!==entry.audioSha256)throw Error('behavior_stream_audio_integrity');
  await authorized();
  const pause=playQueue.length?pack.config.voice.pauseMs:0;
  if(now()+Math.ceil(bytes.length/8)+pause+1000>=deadline)throw Error('behavior_stream_deadline');
  const question=view.expectedField==='faq'?'system_more':'question_'+(view.index+1);
  if(view.status==='awaiting_reply'&&prompt===question)questionStarted=true;
  playing=true;waitingSince=0;activeCheckpoint='ar3d-'+view.turn+'-'+(++generation);
  checkpointDeadline=now()+Math.ceil(bytes.length/8)+pause+5000;
  if(carrierAt!==null&&firstAudioMs===null)firstAudioMs=elapsed(carrierAt);
  if(responseAt!==null){const ms=elapsed(responseAt);responseCount++;responseTotalMs+=ms;responseMaxMs=Math.max(responseMaxMs,ms);responseAt=null}
  emitRaw(bytes);if(pause)emitRaw(telephonySilence(pause));
  plivo({event:'checkpoint',streamId:stream,name:activeCheckpoint});
 }
 async function playDynamic(bytes){
  if(finished||ending||clearing||spoken)return;
  await authorized();
  if(!(bytes instanceof Uint8Array)||bytes.length>80000||!validTelephonyAudio(bytes))throw Error('behavior_stream_generated_audio_invalid');
  const duration=Math.ceil(bytes.length/8);
  if(now()+duration+1000>=deadline)throw Error('behavior_stream_deadline');
  // Dynamic FAQ playback replaces only the FAQ clip, not the next approved cue.
  // If a questionnaire field is pending, resume that exact question.
  playQueue=[view.expectedField==='faq'?'system_more':'question_'+(view.index+1)];questionStarted=false;pendingPlay=null;pendingAudio=null;
  playing=true;waitingSince=0;activeCheckpoint='ar3d-'+view.turn+'-'+(++generation);
  checkpointDeadline=now()+duration+5000;
  if(carrierAt!==null&&firstAudioMs===null)firstAudioMs=elapsed(carrierAt);
  if(responseAt!==null){const ms=elapsed(responseAt);responseCount++;responseTotalMs+=ms;responseMaxMs=Math.max(responseMaxMs,ms);responseAt=null}
  emitRaw(bytes);plivo({event:'checkpoint',streamId:stream,name:activeCheckpoint});
 }
 async function playView({questionOnly=false}={}){
  const question=view.expectedField==='faq'?'system_more':'question_'+(view.index+1);
  playQueue=questionOnly&&view.status==='awaiting_reply'?[question]:[...view.play];
  questionStarted=false;pendingPlay=null;pendingAudio=null;
  await playNext();
 }
 function interrupt(){
  if(!playing||clearing)return;
  clearing=true;clearAt=now();interruptions++;playing=false;activeCheckpoint=null;playQueue=[];
  plivo({event:'clearAudio',streamId:stream});
 }
 // Carrier ingress ordering is synchronous. Raw media never joins the
 // business-turn promise chain: a model/TTS request can span hundreds of
 // ordinary 20 ms carrier frames. Validate identity, sequence and byte caps
 // before forwarding, and never buffer or upload pre-handshake speech.
 function receivePlivo(raw){
  if(finished)return Promise.resolve(snapshot());
  try{
   const m=message(raw);
   if(!Number.isSafeInteger(m.sequenceNumber)||m.sequenceNumber<=seq)invalid();
   seq=m.sequenceNumber;
   if(m.event==='start'){
    if(ingressStream||ending||m.start?.callId!==callId||m.start?.accountId!==accountId||!uuid(m.start?.streamId)||
     !Array.isArray(m.start?.tracks)||m.start.tracks.length!==1||m.start.tracks[0]!=='inbound'||
     m.start?.mediaFormat?.encoding!=='audio/x-mulaw'||Number(m.start?.mediaFormat?.sampleRate)!==8000)invalid();
    ingressStream=m.start.streamId;
    return enqueue(()=>plivoEvent(m));
   }
   if(!ingressStream||m.streamId!==ingressStream)invalid();
   if(m.event==='media'){
    if(!ending&&!stopPending&&!ingressRejected&&!carrierEnded){
     if(m.media?.track!=='inbound'||!int(m.media.chunk)||m.media.chunk<=lastChunk)invalid();
     lastChunk=m.media.chunk;const n=mediaBytes(m.media.payload);
     if(stream&&request){
      if(now()>=deadline||inputBytes+n>maxSeconds*8000)throw Error('behavior_stream_audio_limit');
      inputBytes+=n;lastActivity=now();sarvam({event:'audio_input',audio:m.media.payload});
     }
    }
    return Promise.resolve(snapshot());
   }
   const urgent=m.event==='dtmf'&&stream===ingressStream&&m.dtmf?.track==='inbound'&&m.dtmf.digit==='2'&&!stopPending;
   if(urgent)stopPending=true;
   return enqueue(()=>plivoEvent(m),urgent);
  }catch{
   ingressRejected=true;
   return enqueue(()=>endingRequest('needs_review'),true);
  }
 }
 function receiveSarvam(raw){
  let urgent=false;
  if(!finished&&request&&!stopPending)try{
   const m=message(raw);
   urgent=m.event==='transcript.final'&&int(m.utterance_idx)&&m.utterance_idx<=1000&&m.utterance_idx>lastFinal&&
    typeof m.text==='string'&&m.text.length<=2000&&!bad.test(m.text)&&behaviorCallStopRequested(m.text);
   if(urgent)stopPending=true;
  }catch{}
  return enqueue(()=>sarvamEvent(raw),urgent);
 }
 async function plivoEvent(m){
  if(finished)return;
  if(m.event==='start'){
   if(stream||ending||m.start.streamId!==ingressStream)invalid();
   await authorized();stream=m.start.streamId;lastActivity=now();carrierAt=lastActivity;return;
  }
  if(!stream||m.streamId!==stream)invalid();
  // DTMF opt-out still applies while a graceful STT close is pending.
  if(ending&&m.event!=='dtmf')return;
  if(m.event==='playedStream'){
   if(m.name!==activeCheckpoint)return; // old checkpoint after clear
   activeCheckpoint=null;playing=false;checkpointDeadline=0;playbackAcks++;
   if(!spoken)await playNext();return;
  }
  if(m.event==='clearedAudio'){
   if(!clearing)return;
   clearing=false;const ms=elapsed(clearAt);clearAckCount++;clearAckTotalMs+=ms;clearAckMaxMs=Math.max(clearAckMaxMs,ms);
   if(pendingPlay==='grounded'&&pendingAudio&&!spoken){const bytes=pendingAudio;pendingAudio=null;pendingPlay=null;await playDynamic(bytes);return}
   if(pendingPlay&&!spoken)await playView({questionOnly:pendingPlay==='question'});return;
  }
  if(m.event==='dtmf'){
   if(m.dtmf?.track!=='inbound'||typeof m.dtmf.digit!=='string'||!/^[0-9*#A-D]$/.test(m.dtmf.digit))invalid();
   if(m.dtmf.digit==='2')return optOut();
   return;
  }
  // The host handles actual carrier disconnect/close and invokes stop().
  invalid();
 }
 async function sarvamEvent(raw){
  if(finished)return;
  const m=message(raw);
  if(m.event==='session.end'){
   const duration=m.audio_duration_s;
   const n=typeof duration==='number'?duration:typeof duration==='string'&&/^\d+(?:\.\d+)?$/.test(duration)?Number(duration):NaN;
   if(!ending||m.request_id!==request||!request||!Number.isFinite(n)||n<0||n>maxSeconds+1||Math.abs(n-inputBytes/8000)>2){
    return finish('behavior_stream_billing_unverified');
   }
   billed=n;return finish(finishReason||'ended');
  }
  // Explicit provider capacity/authentication signals are accepted only from
  // the authenticated STT socket, never from transcripts or carrier events.
  if(m.event==='error'){
   const status=m.status_code;
   if(status===429||status===503)await onProviderSignal({kind:'throttle'});
   else if(m.is_fatal===true&&((status===401||status===403)&&['invalid_subscription_key','invalid_api_key_error'].includes(m.code)||status===402&&['insufficient_quota','insufficient_quota_error'].includes(m.code)))await onProviderSignal({kind:'blocked',status});
   if(!ending)await endingRequest('needs_review');
   return;
  }
  // During graceful end, Sarvam may deliver the last finalized utterance.
  // Honor STOP, but never advance business fields or enqueue new speech.
  if(ending&&m.event!=='transcript.final')return;
  if(m.event==='session.begin'){
   if(!stream||request||!id(m.request_id))invalid();
   if(m.config&&(m.config.encoding!=='mulaw'||Number(m.config.sample_rate)!==8000||m.config.turn_detection!=='vad'||m.config.model!=='saaras:v4'))invalid();
   await authorized();request=m.request_id;lastActivity=now();recognitionReadyMs=elapsed(carrierAt);await playView();return;
  }
  if(!request)invalid();
  if(m.event==='pong')return;
  if(m.event==='vad.speech_start'){
   if(!spoken)speechAt=now();
   spoken=true;blockedSpeech=playing&&!pack.config.voice.bargeIn;waitingSince=0;
   if(playing&&pack.config.voice.bargeIn)interrupt();return;
  }
  if(m.event==='vad.speech_end'||m.event==='transcript.partial')return;
  if(m.event!=='transcript.final'||!int(m.utterance_idx)||m.utterance_idx>1000||typeof m.text!=='string'||m.text.length>2000||bad.test(m.text))invalid();
  if(m.utterance_idx<=lastFinal)return; // no duplicate business answer
  lastFinal=m.utterance_idx;spoken=false;speechAt=0;
  if(behaviorCallStopRequested(m.text))return optOut();
  if(ending)return;
  await authorized();
  if(view.status!=='awaiting_reply'){if(!playing&&!clearing)await playNext();return}
  if(blockedSpeech||playing&&!pack.config.voice.bargeIn){
   blockedSpeech=false;if(!playing&&!clearing)await playNext();return;
  }
  blockedSpeech=false;
  if(responseAt===null)responseAt=now();
  if(playing)interrupt();
  const recordingSha256=await sha256hex('ar3d:behavior-stream-turn:v1:'+JSON.stringify([callId,stream,request,m.utterance_idx]));
  const input={expectedTurn:view.turn,recordingSha256,transcript:m.text,technicalFailure:false};
  let next=await advanceBehaviorCall(pack,view.state,input);
  let groundedAudio=null;
  if(pack.config.voice.semanticVersion===1&&next.state.events.at(-1)?.kind==='retry'&&now()+4000<deadline){
   let selection=null;
   try{
    selection=pack.config.voice.groundedRepliesVersion===1?
     await generateGroundedReply({turn:view.turn,transcript:m.text,isCurrent}):
     await selectSemanticFaq({turn:view.turn,transcript:m.text,isCurrent});
   }catch{}
   // Persist provider usage before any post-request authorization check.
   if(selection&&typeof selection==='object'&&!Array.isArray(selection)&&selection.requestCount===1){
    llmRequests++;
    if(selection.usageUnknown===1)llmUsageUnknown++;
    else if(Number.isSafeInteger(selection.inputTokens)&&selection.inputTokens>=1&&selection.inputTokens<=100000&&
     Number.isSafeInteger(selection.outputTokens)&&selection.outputTokens>=1&&selection.outputTokens<=100000){
     llmInputTokens+=selection.inputTokens;llmOutputTokens+=selection.outputTokens;
    }else llmUsageUnknown++;
    if(costMeterVersion===2&&selection.ttsRequestCount===1){
     ttsRequests++;
     const chars=Number.isSafeInteger(selection.ttsCharacters)&&selection.ttsCharacters>0&&selection.ttsCharacters<=260?selection.ttsCharacters:0;
     if(selection.ttsModel==='bulbul:v4-flash')ttsV4FlashCharacters+=chars;
     else if(selection.ttsModel==='bulbul:v3')ttsV3Characters+=chars;
     if(!['bulbul:v4-flash','bulbul:v3'].includes(selection.ttsModel)||selection.ttsUsageUnknown===1||!chars)ttsUsageUnknown++;
    }
   }
   await authorized();
   const index=Number.isInteger(selection)?selection:selection?.index;
   if(Number.isInteger(index))next=await advanceBehaviorCall(pack,view.state,input,{semanticIndex:index});
   if(selection?.kind==='answer'&&Number.isInteger(index)&&next.state.events.at(-1)?.kind==='faq'&&next.state.events.at(-1).value===index&&selection.audioBytes instanceof Uint8Array)groundedAudio=selection.audioBytes;
  }
  // If the caller interrupted the greeting or a prior answer before the
  // current question even started, never store their generic reply in a
  // field they haven't heard. Approved FAQ/decline control remains useful.
  const kind=next.state.events.at(-1)?.kind;
  if(!questionStarted&&!['faq','faq_multi','faq_continue','end','optout','human_transfer','callback'].includes(kind)){
   const question=view.expectedField==='faq'?'system_more':'question_'+(view.index+1);
   playQueue=[question];pendingPlay=null;
   if(clearing){pendingPlay='question';return}
   await playNext();return;
  }
  if(stopPending)return optOut();
  if(!isCurrent())throw Error('behavior_stream_scope_changed');
  if(!await commitTurn(view.state,next.state,isCurrent))throw Error('behavior_stream_progress_conflict');
  view=next;questionStarted=false;
  if(!isCurrent())throw Error('behavior_stream_scope_changed');
  if(groundedAudio){
   if(clearing){pendingPlay='grounded';pendingAudio=groundedAudio;return}
   await playDynamic(groundedAudio);return;
  }
  if(clearing){pendingPlay='full';return}
  await playView();
 }
 async function tickEvent(){
  if(finished)return;
  const t=now();
  if(ending){if(t-endAt>=5000||t>=deadline+5000)await finish(finishReason||'ended');return}
  if(t>=deadline||!stream&&t-started>5000||stream&&!request&&t-started>10000||
   clearing&&t-clearAt>3000||playing&&t>=checkpointDeadline||t-lastActivity>15000||
   spoken&&t-speechAt>15000||waitingSince&&t-waitingSince>15000){await endingRequest('needs_review');return}
  await authorized();
 }
 let overflow=null;
 function enqueue(work,priority=false){
  if(finished)return Promise.resolve(snapshot());
  if(queueDepth>=100&&!priority){
   // Bounded control work. A validated STOP is the one urgent exception.
   if(!overflow){
    ending=true;finishReason='behavior_stream_backpressure';endAt=now();
    overflow=chain.then(async()=>{
     if(stopPending&&!optedOut)try{await optOut()}catch{}
     await finish(finishReason);
     return snapshot();
    });
   }
   return overflow;
  }
  queueDepth++;
  const result=chain.then(async()=>{
   try{
    if(stopPending&&!optedOut)await optOut();
    if(!finished)await work();
   }catch{
    if(stopPending&&!optedOut)try{await optOut()}catch{}
    await endingRequest(carrierEnded||'needs_review');
   }
   return snapshot();
  }).finally(()=>queueDepth--);
  chain=result.catch(()=>{});
  return result;
 }
 return Object.freeze({
  onPlivo:receivePlivo,onSarvam:receiveSarvam,
  tick:()=>enqueue(tickEvent),stop:()=>{carrierEnded='ended';return enqueue(()=>endingRequest('ended'))},abort:()=>{carrierEnded='needs_review';return enqueue(()=>finish('needs_review'))},snapshot
 });
}
