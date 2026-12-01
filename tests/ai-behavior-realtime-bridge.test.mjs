import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256hex} from '../src/core.mjs';
import {behaviorVoicePlan} from '../src/ai-behavior-voice-plan.mjs';
import {validateBehaviorConfig} from '../src/ai-behavior-core.mjs';
import {createBehaviorRealtimeBridge,behaviorRealtimeRecognitionURL} from '../src/ai-behavior-realtime-bridge.mjs';
import {realtimeBudgetOkay} from '../src/ai-behavior-jobs-common.mjs';
const tenantId='11111111-1111-4111-8111-111111111111',agentId='22222222-2222-4222-8222-222222222222';
const callId='33333333-3333-4333-8333-333333333333',streamId='44444444-4444-4444-8444-444444444444',accountId='synthetic-account';
const raw=Uint8Array.from({length:800},(_,i)=>i%2?206:78);
const q={field:'interest',text:'Interested?',type:'yes_no',choices:[],when:null,rules:[],retries:1,optional:false};
async function makePack(bargeIn=true,conversational=false,semantic=false,grounded=false){
 const config=validateBehaviorConfig({schemaVersion:1,category:'Automobile',purpose:'Enquiry',name:'AI',mode:conversational?'conversational':'interactive',language:'hi-en',greeting:'Hello.',information:'',questions:[q],faq:conversational?[{question:semantic?'Where is the showroom located?':'What are your hours?',answer:semantic?'The showroom is at 10 Market Road.':'Ten to six.',...(semantic?{retrievalVersion:3}:{})}]:[],closing:'Thank you.',
 voice:{delivery:'live',speaker:'default',style:'friendly',pace:.95,pauseMs:450,bargeIn,streamAudio:'mulaw8k',...(semantic?{streamConsentVersion:1,semanticVersion:1,consentCompany:'Synthetic Company',...(grounded?{groundedRepliesVersion:1}:{})}:{})}});
 const plan=await behaviorVoicePlan(config),configDigest=await sha256hex('ar3d:behavior:v1:'+JSON.stringify([tenantId,agentId,1,JSON.stringify(config)]));
 const audioSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 const manifest={schemaVersion:1,tenantId,agentId,revision:1,configDigest,entries:plan.prompts.map(p=>({promptId:p.id,speechSha256:p.speechSha256,audioSha256,bytes:raw.length}))};
 return {config,manifest,manifestSha256:await sha256hex('ar3d:behavior-pack:v1:'+JSON.stringify(manifest))};
}
async function fixture({bargeIn=true,allow=true,corrupt=false,conversational=false,semantic=false,grounded=false,selectSemanticFaq=async()=>null,generateGroundedReply=async()=>null}={}){
 let t=1000,sequenceNumber=0,permission=allow,stops=0;const p=[],s=[],commits=[],finished=[],clips=[];
 const bridge=await createBehaviorRealtimeBridge({pack:await makePack(bargeIn,conversational,semantic,grounded),callId,accountId,maxSeconds:90,now:()=>t,selectSemanticFaq,generateGroundedReply,
  authorize:async()=>permission,readClip:async id=>{clips.push(id);return corrupt?new Uint8Array(800).fill(255):raw},
  commitTurn:async(prev,next)=>{commits.push({prev,next});return true},
  recordOptOut:async()=>{stops++},sendPlivo:x=>p.push(JSON.parse(x)),sendSarvam:x=>s.push(JSON.parse(x)),onFinish:async x=>finished.push(x)});
 const plivo=(event,extra={})=>bridge.onPlivo(JSON.stringify({event,sequenceNumber:++sequenceNumber,streamId,...extra}));
 const sarvam=(event,extra={})=>bridge.onSarvam(JSON.stringify({event,...extra}));
 const start=()=>plivo('start',{start:{callId,streamId,accountId,tracks:['inbound'],mediaFormat:{encoding:'audio/x-mulaw',sampleRate:8000}}});
 const begin=()=>sarvam('session.begin',{request_id:'synthetic-stt'});
 const played=()=>plivo('playedStream',{name:p.filter(x=>x.event==='checkpoint').at(-1)?.name});
 const final=(i,text)=>sarvam('transcript.final',{utterance_idx:i,text});
 return {bridge,p,s,commits,finished,clips,plivo,sarvam,start,begin,played,final,stops:()=>stops,permission:v=>permission=v,advance:ms=>{t+=ms}};
}
test('realtime provider options are explicit and mixed language uses auto, not the batch language selector',()=>{
 const u=new URL(behaviorRealtimeRecognitionURL('hi-en'));
 assert.equal(u.origin,'https://api.sarvam.ai');assert.equal(u.pathname,'/speech-to-text-realtime/ws');
 assert.equal(u.searchParams.get('model'),'saaras:v4');assert.equal(u.searchParams.get('language_code'),'auto');
 assert.equal(u.searchParams.get('mode'),'codemix');assert.equal(u.searchParams.get('encoding'),'mulaw');assert.equal(u.searchParams.get('endpointing'),'vad');
});
test('signed-host bridge plays exact cached audio, forwards raw inbound frames, clears on speech and advances once on final',async()=>{
 const f=await fixture();await f.start();await f.begin();assert.deepEqual(f.clips,['greeting']);
 await f.played();assert.deepEqual(f.clips,['greeting','question_1']);
 const checkpoint=f.p.filter(m=>m.event==='checkpoint').at(-1).name;
 await f.plivo('media',{media:{track:'inbound',chunk:1,payload:btoa(String.fromCharCode(...raw))}});
 assert.equal(f.s.at(-1).event,'audio_input');assert.equal(f.bridge.snapshot().inputAudioMs,100);
 await f.sarvam('vad.speech_start');assert.equal(f.p.at(-1).event,'clearAudio');
 await f.sarvam('transcript.partial',{text:'हाँ'});assert.equal(f.commits.length,0);
 await f.final(0,'हाँ जी।');assert.equal(f.commits.length,1);assert.equal(f.commits[0].next.events[0].value,'yes');
 assert.deepEqual(f.clips,['greeting','question_1']);
 await f.plivo('playedStream',{name:checkpoint}); // stale acknowledgement cannot play closing
 await f.plivo('clearedAudio');assert.deepEqual(f.clips,['greeting','question_1','closing']);
 await f.final(0,'हाँ');assert.equal(f.commits.length,1);
 await f.played();assert.equal(f.s.at(-1).event,'end');
 await f.sarvam('session.end',{request_id:'synthetic-stt',audio_duration_s:0.1});
 assert.equal(f.finished.length,1);assert.equal(f.finished[0].billedAudioSeconds,0.1);assert.equal(f.finished[0].providerBillingVerified,true);
 assert.equal(f.finished[0].status,'completed');assert.equal(f.finished[0].interruptions,1);
});
test('interruption before a question does not become an answer for that unheard field',async()=>{
 const f=await fixture();await f.start();await f.begin();
 await f.sarvam('vad.speech_start');await f.final(0,'हाँ');
 assert.equal(f.commits.length,0);
 await f.plivo('clearedAudio');assert.equal(f.clips.at(-1),'question_1');
 await f.played();await f.sarvam('vad.speech_start');await f.final(1,'हाँ');
 assert.equal(f.commits.length,1);assert.equal(f.clips.at(-1),'closing');
});
test('STOP takes precedence even with barge-in off, no raw transcript or private audio retained in progress',async()=>{
 const f=await fixture({bargeIn:false});await f.start();await f.begin();await f.sarvam('vad.speech_start');
 await f.final(0,'Please do not call me again.');
 assert.equal(f.stops(),1);assert.equal(f.commits.length,0);assert.equal(f.s.at(-1).event,'end');
 await f.sarvam('session.end',{request_id:'wrong',audio_duration_s:0});
 assert.equal(f.finished[0].providerBillingVerified,false);assert.equal(f.finished[0].billedAudioSeconds,null);
});
test('wrong carrier account, corrupt cached bytes and revoked permission cannot start or advance paid work',async()=>{
 const a=await fixture();
 await a.plivo('start',{start:{callId,streamId,accountId:'wrong',tracks:['inbound'],mediaFormat:{encoding:'audio/x-mulaw',sampleRate:8000}}});
 assert.equal(a.finished.length,1);assert.equal(a.p.length,0);assert.equal(a.s.length,0);
 const b=await fixture({corrupt:true});await b.start();await b.begin();
 assert.equal(b.p.some(m=>m.event==='playAudio'),false);assert.equal(b.s.at(-1).event,'end');assert.equal(b.commits.length,0);
 const c=await fixture();await c.start();await c.begin();c.permission(false);await c.bridge.tick();
 assert.equal(c.s.at(-1).event,'end');c.advance(5000);await c.bridge.tick();assert.equal(c.finished[0].billedAudioSeconds,null);
});

test('late finalized STOP and DTMF opt-out override graceful close even when billing is unknown',async()=>{
 const f=await fixture();await f.start();await f.begin();await f.played();
 await f.final(0,'yes');await f.plivo('clearedAudio');await f.played();
 assert.equal(f.s.at(-1).event,'end');
 await f.final(1,'Please do not call me again');
 await f.plivo('dtmf',{dtmf:{track:'inbound',digit:'2'}});
 assert.equal(f.stops(),1);assert.equal(f.commits.length,1);
 await f.sarvam('session.end',{request_id:'wrong',audio_duration_s:0});
 assert.equal(f.finished[0].status,'opted_out');assert.equal(f.finished[0].providerBillingVerified,false);
});
test('all legacy recorded opt-out phrases are also enforced by the live bridge',async()=>{
 const f=await fixture();await f.start();await f.begin();await f.played();
 await f.final(0,'कॉल मत');
 assert.equal(f.stops(),1);assert.equal(f.commits.length,0);
 await f.sarvam('session.end',{request_id:'synthetic-stt',audio_duration_s:0});
 assert.equal(f.finished[0].status,'opted_out');
});

test('server-side voice evidence distinguishes queued audio, acknowledged playback, recognition and interruption latency',async()=>{
 const f=await fixture();
 await f.start();f.advance(120);await f.begin();f.advance(200);await f.played();
 await f.sarvam('vad.speech_start');f.advance(40);await f.final(0,'yes');f.advance(35);
 await f.plivo('clearedAudio');f.advance(100);await f.played();
 await f.sarvam('session.end',{request_id:'synthetic-stt',audio_duration_s:0});
 const m=f.finished[0].metrics;
 assert.equal(m.version,1);assert.equal(m.recognitionReadyMs,120);assert.equal(m.firstAudioMs,120);
 assert.equal(m.playbackAcks,2);assert.equal(m.responseCount,1);assert.equal(m.responseTotalMs,35);assert.equal(m.responseMaxMs,35);
 assert.equal(m.clearAckCount,1);assert.equal(m.clearAckTotalMs,75);assert.equal(m.clearAckMaxMs,75);
 assert.equal(JSON.stringify(m).includes('yes'),false);
});

test('live FAQ follow-up cue permits consecutive unknown utterances to be committed and bounded',async()=>{
 const f=await fixture({conversational:true});await f.start();await f.begin();await f.played();await f.played();
 await f.final(0,'yes');assert.equal(f.clips.at(-1),'system_more');await f.played();
 await f.final(1,'What are your hours?');assert.equal(f.clips.at(-1),'faq_1');await f.played();
 assert.equal(f.clips.at(-1),'system_more');await f.played();
 await f.final(2,'Unknown detail');assert.equal(f.clips.at(-1),'system_unknown');await f.played();
 assert.equal(f.clips.at(-1),'system_more');await f.played();
 await f.final(3,'Another unknown detail');assert.equal(f.clips.at(-1),'system_unknown');await f.played();
 assert.equal(f.clips.at(-1),'closing');await f.played();
 await f.sarvam('session.end',{request_id:'synthetic-stt',audio_duration_s:0});
 assert.equal(f.commits.length,4);assert.equal(f.finished[0].status,'needs_review');assert.equal(f.stops(),0);
});

test('Saaras recognition hints use the documented JSON array query parameter, never mutate legacy defaults',()=>{
 const old=new URL(behaviorRealtimeRecognitionURL('hi-en'));assert.equal(old.searchParams.has('keyterms'),false);
 const terms=['Metro City','भिलाई','Model A-2'];
 const next=new URL(behaviorRealtimeRecognitionURL('hi-en',terms));
 assert.deepEqual(JSON.parse(next.searchParams.get('keyterms')),terms);
 next.searchParams.delete('keyterms');assert.equal(next.href,old.href);
 assert.throws(()=>behaviorRealtimeRecognitionURL('hi-en',['secret password']),/invalid_behavior_recognition_keyterm/);
});

test('explicit human handoff during greeting is committed without answering an unheard field',async()=>{
 const f=await fixture();await f.start();await f.begin();
 await f.sarvam('vad.speech_start');await f.final(0,'मुझे किसी इंसान से बात करनी है');
 assert.equal(f.commits.length,1);
 assert.equal(f.commits[0].next.events[0].kind,'human_transfer');
 assert.equal(f.commits[0].next.events[0].value,null);
 await f.plivo('clearedAudio');assert.deepEqual(f.clips,['greeting','closing']);
 await f.played();assert.equal(f.s.at(-1).event,'end');
 await f.sarvam('session.end',{request_id:'synthetic-stt',audio_duration_s:0});
 assert.equal(f.finished[0].status,'transfer_requested');assert.equal(f.stops(),0);
});


test('semantic FAQ request and token usage are retained in live stream cost metrics',async()=>{
 const f=await fixture({conversational:true,semantic:true,selectSemanticFaq:async()=>({
  index:0,requestCount:1,inputTokens:12,outputTokens:4,usageUnknown:0
 })});
 await f.start();await f.begin();await f.played();await f.played();
 await f.final(0,'Where can you find the showroom?');
 assert.equal(f.commits.length,1);
 assert.equal(f.commits[0].next.events.at(-1).kind,'faq');
 assert.equal(f.bridge.snapshot().metrics.llmRequests,1);
 assert.equal(f.bridge.snapshot().metrics.llmInputTokens,12);
 assert.equal(f.bridge.snapshot().metrics.llmOutputTokens,4);
 assert.equal(f.bridge.snapshot().metrics.llmUsageUnknown,0);
});
test('semantic model usage uncertainty is metered conservatively for reserved provider cost',async()=>{
 const f=await fixture({conversational:true,semantic:true,selectSemanticFaq:async()=>({
  index:null,requestCount:1,inputTokens:0,outputTokens:0,usageUnknown:1
 })});
 await f.start();await f.begin();await f.played();await f.played();
 await f.final(0,'When is the Metro City showroom open?');
 assert.equal(f.bridge.snapshot().metrics.llmRequests,1);
 assert.equal(f.bridge.snapshot().metrics.llmInputTokens,0);
 assert.equal(f.bridge.snapshot().metrics.llmOutputTokens,0);
 assert.equal(f.bridge.snapshot().metrics.llmUsageUnknown,1);
});

test('grounded answer streams a one-use generated 8 kHz voice clip and records token plus TTS character usage',async()=>{
 const answer='The showroom is at 10 Market Road.';
 const f=await fixture({conversational:true,semantic:true,grounded:true,generateGroundedReply:async()=>({
  kind:'answer',index:0,answer,audioBytes:raw,requestCount:1,inputTokens:44,outputTokens:13,usageUnknown:0,
  ttsRequestCount:1,ttsCharacters:Array.from(answer).length,ttsModel:'bulbul:v4-flash',ttsUsageUnknown:0
 })});
 await f.start();await f.begin();await f.played();await f.played();
 await f.final(0,'What can you tell about the showroom?');
 assert.equal(f.commits.length,1);assert.equal(f.commits[0].next.events.at(-1).kind,'faq');
 assert.deepEqual(f.clips,['greeting','question_1']);
 assert.ok(f.p.some(x=>x.event==='playAudio'));
 assert.equal(f.bridge.snapshot().metrics.version,2);
 assert.equal(f.bridge.snapshot().metrics.llmRequests,1);
 assert.equal(f.bridge.snapshot().metrics.llmInputTokens,44);
 assert.equal(f.bridge.snapshot().metrics.llmOutputTokens,13);
 assert.equal(f.bridge.snapshot().metrics.ttsRequests,1);
 assert.equal(f.bridge.snapshot().metrics.ttsV4FlashCharacters,Array.from(answer).length);
 assert.equal(f.bridge.snapshot().metrics.ttsV3Characters,0);
 assert.equal(f.bridge.snapshot().metrics.ttsUsageUnknown,0);
 await f.played();assert.equal(f.clips.at(-1),'question_1');
 await f.played();await f.final(1,'yes');
 assert.equal(f.commits.at(-1).next.events.at(-1).value,'yes');assert.equal(f.clips.at(-1),'system_more');
});
test('grounded answer falls back to the exact approved FAQ audio when dynamic TTS is unavailable',async()=>{
 const f=await fixture({conversational:true,semantic:true,grounded:true,generateGroundedReply:async()=>({
  kind:'faq',index:0,answer:null,requestCount:1,inputTokens:30,outputTokens:4,usageUnknown:0,
  ttsRequestCount:1,ttsCharacters:32,ttsModel:'bulbul:v4-flash',ttsUsageUnknown:1
 })});
 await f.start();await f.begin();await f.played();await f.played();
 await f.final(0,'What can you tell about the showroom?');
 assert.equal(f.commits.length,1);assert.equal(f.clips.at(-1),'faq_1');
 assert.equal(f.bridge.snapshot().metrics.ttsRequests,1);
 assert.equal(f.bridge.snapshot().metrics.ttsUsageUnknown,1);
 assert.equal(f.bridge.snapshot().metrics.version,2);
});

test('grounded live voice requires the TTS-safe Sarvam reserve without changing the legacy static-stream minimum',()=>{
 const funding=pulseMicros=>({sarvam:{currency:'INR',pulseMicros}});
 const grounded={config:{voice:{groundedRepliesVersion:1}}};
 assert.equal(realtimeBudgetOkay(funding(289100)),true);
 assert.equal(realtimeBudgetOkay(funding(289100),grounded),false);
 assert.equal(realtimeBudgetOkay(funding(3099999),grounded),false);
 assert.equal(realtimeBudgetOkay(funding(3100000),grounded),true);
});

test('continuous authenticated carrier media does not fill the control queue during a slow FAQ/TTS turn',async()=>{
 let started,release;
 const began=new Promise(resolve=>{started=resolve}),pending=new Promise(resolve=>{release=resolve});
 const f=await fixture({conversational:true,semantic:true,grounded:true,generateGroundedReply:async()=>{
  started();await pending;
  return {kind:'answer',index:0,audioBytes:raw,requestCount:1,inputTokens:12,outputTokens:5,usageUnknown:0};
 }});
 await f.start();await f.begin();await f.played();await f.played();
 const result=f.final(0,'What can you tell about the showroom?');await began;
 try{
  const payload=btoa(String.fromCharCode(...raw.subarray(0,160)));
  await Promise.all(Array.from({length:250},(_,i)=>f.plivo('media',{media:{track:'inbound',chunk:i+1,payload}})));
  assert.equal(f.s.filter(x=>x.event==='audio_input').length,250);
  assert.equal(f.bridge.snapshot().inputAudioMs,5000);
  assert.equal(f.bridge.snapshot().finished,false);
 }finally{release();await result}
 assert.equal(f.commits.length,1);assert.equal(f.commits[0].next.events[0].kind,'faq');
 await f.played();assert.equal(f.clips.at(-1),'question_1');
});
test('STOP is latched while an asynchronous model request is pending; no later reply is committed or played',async()=>{
 for(const useKeypad of [true,false]){
  let started,release;
  const began=new Promise(resolve=>{started=resolve}),pending=new Promise(resolve=>{release=resolve});
  const f=await fixture({conversational:true,semantic:true,grounded:true,generateGroundedReply:async()=>{
   started();await pending;
   return {kind:'answer',index:0,audioBytes:raw,requestCount:1,inputTokens:12,outputTokens:5,usageUnknown:0};
  }});
  await f.start();await f.begin();await f.played();await f.played();
  const running=f.final(0,'What can you tell about the showroom?');await began;
  const audioCount=f.p.filter(x=>x.event==='playAudio').length;
  const stop=useKeypad?f.plivo('dtmf',{dtmf:{track:'inbound',digit:'2'}}):f.final(1,'Please do not call me again');
  try{
   const payload=btoa(String.fromCharCode(...raw.subarray(0,160)));
   await f.plivo('media',{media:{track:'inbound',chunk:1,payload}});
   assert.equal(f.s.filter(x=>x.event==='audio_input').length,0);
  }finally{release();await running;await stop}
  assert.equal(f.stops(),1);assert.equal(f.commits.length,0);
  assert.equal(f.p.filter(x=>x.event==='playAudio').length,audioCount);
  assert.equal(f.bridge.snapshot().status,'opted_out');
  await f.sarvam('session.end',{request_id:'synthetic-stt',audio_duration_s:0});
  assert.equal(f.finished[0].status,'opted_out');
 }
});
test('carrier ingress preserves stream identity and monotonically increasing media chunks',async()=>{
 const f=await fixture();await f.start();
 const payload=btoa(String.fromCharCode(...raw));
 await f.plivo('media',{media:{track:'inbound',chunk:1,payload}});
 assert.equal(f.s.filter(x=>x.event==='audio_input').length,0);
 await f.begin();
 await f.plivo('media',{media:{track:'inbound',chunk:2,payload}});
 assert.equal(f.s.filter(x=>x.event==='audio_input').length,1);
 await f.plivo('media',{media:{track:'inbound',chunk:2,payload}});
 assert.equal(f.s.at(-1).event,'end');
 assert.equal(f.s.filter(x=>x.event==='audio_input').length,1);
});

test('an invalid model selection cannot play generated audio or override the approved FAQ state',async()=>{
 const f=await fixture({conversational:true,semantic:true,grounded:true,generateGroundedReply:async()=>({kind:'answer',index:999,audioBytes:raw,requestCount:1,inputTokens:10,outputTokens:2,usageUnknown:0})});
 await f.start();await f.begin();await f.played();await f.played();
 const count=f.p.filter(x=>x.event==='playAudio').length;
 await f.final(0,'What can you tell about the showroom?');
 assert.equal(f.commits[0].next.events[0].kind,'retry');
 assert.equal(f.clips.at(-1),'system_retry');
 assert.ok(f.p.filter(x=>x.event==='playAudio').length>=count);
 await f.played();assert.equal(f.clips.at(-1),'question_1');
});

test('paid work sees the immediate STOP or carrier-close latch before queued events run',async()=>{
 for(const action of ['stop','close','abort','deadline']){
  let entered,release,current;
  const began=new Promise(resolve=>{entered=resolve}),pending=new Promise(resolve=>{release=resolve});
  const f=await fixture({conversational:true,semantic:true,grounded:true,generateGroundedReply:async({isCurrent})=>{
   current=isCurrent;entered();await pending;
   return {kind:'faq',index:0,requestCount:1,inputTokens:12,outputTokens:5,usageUnknown:0};
  }});
  await f.start();await f.begin();await f.played();await f.played();
  const running=f.final(0,'What can you tell about the showroom?');await began;
  assert.equal(current(),true);
  const ending=action==='stop'?f.final(1,'Please do not call me again'):action==='close'?f.bridge.stop():action==='abort'?f.bridge.abort():(f.advance(90000),Promise.resolve());
  assert.equal(current(),false,action);
  release();await running;await ending;
  assert.equal(f.commits.length,0,action);
  assert.equal(f.bridge.snapshot().metrics.llmRequests,1,action);
  if(action==='stop')assert.equal(f.stops(),1);
 }
});
