import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {fixture,tid,lead,admin,client,now,at,configureScriptedCampaign} from './helpers/calling-fixture.mjs';
import {compileDraftToFlow} from '../src/call-flow-dsl.mjs';
import {defaultIndustryAgentDraft} from '../src/industry-template-catalog.mjs';
import {sha256hex} from '../src/core.mjs';
import {handleIndustryLaunchRequests} from '../src/industry-launch-requests.mjs';
import {handleIndustryCampaigns,readIndustryRecipientScope} from '../src/industry-campaigns.mjs';
import {audioSha,schoolVoicePlan,buildSchoolAudioPack,validateSchoolAudioPack,readSchoolAudioAsset,beginSchoolVoiceSession,advanceSchoolVoice,schoolVoiceNodes} from '../src/industry-school-voice-plan.mjs';
import {handleScriptedPhoneCallback} from '../src/scripted-phone-pilot.mjs';
import {handleSchoolAudioPreparation,readApprovedSchoolAudioPack} from '../src/industry-school-audio-preparation.mjs';
import {handleIndustryCallQueue,readPreparedIndustryJob} from '../src/industry-call-queue.mjs';
import {handleIndustryAdmission,claimFundedIndustryAdmission} from '../src/industry-funded-admission.mjs';
import {commercialCapacityRows} from '../src/commercial-capacity.mjs';
import {settleIndustryCallCdr,closeSettledIndustryCapacity} from '../src/industry-cdr-settlement.mjs';
import {handleIndustryDispatchRelease,dispatchFundedIndustryJob,reconcileIndustryDispatch,runIndustrySchoolTick} from '../src/industry-school-dispatch.mjs';
import {handleIndustryResult} from '../src/industry-result-routes.mjs';
import {industryDispatchEnabled,inspectSchoolDispatchReadiness,approvedSchoolCampaignPhone} from '../src/industry-dispatch-policy.mjs';
import {runScriptedCampaignCron} from '../src/scripted-campaign-dispatch.mjs';
import {setup as setupProperty,route as callingRoute} from './helpers/calling-fixture.mjs';
test('school admission enquiry follow-ups use the shared 080 service caller without a 140 promotional number',async()=>{
 const f=fixture();try{
  configureScriptedCampaign(f);
  delete f.env.AR3D_PLIVO_PROMOTIONAL_CALLER_NUMBER;
  delete f.env.AR3D_PLIVO_PROMOTIONAL_CALLER_APPROVAL_REFERENCE;
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_NUMBER;
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_SERIES;
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_APPROVAL_REFERENCE;
  const config=await approvedSchoolCampaignPhone(f.env);
  assert.equal(config.caller,f.env.AR3D_PLIVO_CALLER_NUMBER);
  assert.equal(config.serviceCallerSeries,'080');
  assert.equal(config.communicationType,'service');
 }finally{f.close()}
});

const version='abababab-abab-4bab-8bab-abababababab',flow='cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd';
const session='56565656-5656-4565-8565-565656565656',job='78787878-7878-4787-8787-787878787878';
const call='12121212-1212-4212-8212-121212121212',request='34343434-3434-4343-8343-343434343434';
const origin='https://app.example.invalid',hook='/v1/provider/plivo/scripted-pilot';
const mp3=new Uint8Array([255,251,144,100,1,2,3,4,5]);
const iso=n=>new Date(n).toISOString();
function req(path,data,method='POST'){
 return new Request(origin+path+(method==='GET'?'?'+new URLSearchParams(data):''),{method,
  headers:{Origin:origin,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(data)}:{})});
}
async function launch(f){
 const c=defaultIndustryAgentDraft('school_admission_v1'),g=compileDraftToFlow(c),config=JSON.stringify(c),graph=JSON.stringify(g);
 f.c.db.prepare("INSERT INTO ai_flow_definitions(tenant_id,id,template_id,industry_code,name,config_json,created_by,created_at,updated_by,updated_at) VALUES(?,?,?,?,?,?,'client',?,'client',?)").run(tid,flow,c.templateId,g.industry,c.name,config,at,at);
 f.c.db.prepare("INSERT INTO ai_flow_snapshots(tenant_id,id,flow_id,source_revision,template_id,config_json,graph_json,graph_sha256,compiler_version,status,created_by,created_at) VALUES(?,?,?,1,?,?,?,?,1,'simulation_only','client',?)").run(tid,version,flow,c.templateId,config,graph,await sha256hex('ar3d:offline-flow:v1:'+graph),at);
 const base='/v1/human/industry-launch-requests';
 let res=await handleIndustryLaunchRequests(req(base,{tenantId:tid,snapshotId:version,acknowledgeProductionReview:true}),f.env,client,{now});
 assert.equal(res.status,201);const {requestId}=await res.json();
 res=await handleIndustryLaunchRequests(req(base+'/'+requestId+'/review',{tenantId:tid,decision:'configuration_reviewed',reference:'Reviewed fictional School script',acknowledgeNoCalling:true}),f.env,admin,{now});
 assert.equal(res.status,200);
 const api=(path,data,user=client,method='POST')=>handleIndustryCampaigns(req('/v1/human/industry-campaigns'+path,data,method),f.env,user,{now});
 res=await api('',{tenantId:tid,launchRequestId:requestId,name:'School enquiries'});
 assert.equal(res.status,201);const {id}=await res.json();
 res=await api('/'+id+'/recipients',{tenantId:tid,leadIds:[lead]});assert.equal(res.status,201);
 res=await api('/'+id+'/recipients',{tenantId:tid},admin,'GET');assert.equal(res.status,200);
 const x=(await res.json()).recipients[0];
 f.r.db.prepare(`INSERT INTO lead_consent_claims
  (tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,evidence_reference,captured_at,
   expires_at,source_name,source_reference,submitted_by,submitted_at,review_status,reviewed_by,reviewed_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  .run(tid,randomUUID(),lead,'+919000000001','yes','explicit','school_admission','signed_form',
   'fictional-guardian-evidence',new Date(now-3600000).toISOString(),iso(now+86400000),
   'Guardian admission form','guardian-form-001','client',at,'approved',admin.id,at);
 res=await api('/'+id+'/review',{tenantId:tid,leadId:lead,baseRevision:0,decision:'cleared',
  dndReference:'fictional-dnd-evidence',expiresAt:iso(now+3600000),reviewTarget:x.reviewTarget,
  acknowledgeGuardianAndPurpose:true},admin);assert.equal(res.status,200);
 return readIndustryRecipientScope(f.env,{tenantId:tid,campaignId:id,leadId:lead,now});
}
async function setup({held=true,enabled=true}={}){
 const f=fixture();
 try{
  configureScriptedCampaign(f);
  const scope=await launch(f),plan=await schoolVoicePlan(scope.graph,scope.digest);
  const hash=await audioSha(mp3),pack=await buildSchoolAudioPack(scope,plan.spoken.map(n=>({nodeId:n.id,sha256:hash,bytes:mp3.length})));
  const doc=await beginSchoolVoiceSession(scope,pack),objects=new Map(pack.manifest.entries.map(e=>[e.key,mp3]));
  Object.assign(f.env,{AR3D_INDUSTRY_SCHOOL_VOICE_ENABLED:enabled?'enabled':'disabled',RECORDINGS:{
   async get(key){const bytes=objects.get(key);return bytes?{size:bytes.length,httpMetadata:{contentType:'audio/mpeg'},body:new Blob([bytes]).stream()}:null},
   async head(){return null}
  }});
  if(held)f.c.db.prepare("INSERT INTO provider_cost_reservations(tenant_id,job_id,reserved_seconds,plivo_currency,plivo_micros,sarvam_currency,sarvam_micros,created_at) VALUES(?,?,180,'USD',10000,'INR',100000,?)").run(tid,job,at);
  // In-memory server-owned session fixture only. No dispatcher or provider POST.
  f.c.db.prepare("INSERT INTO scripted_phone_pilots(id,tenant_id,lead_id,lead_updated_at,actor_id,language,destination,caller,expires_at,phase,provider_request_id,survey_json,created_at,provider_account_id,job_id) VALUES(?,?,?,?,'client',?,?,?,?,'requested',?,?,?,?,?)")
   .run(session,tid,lead,scope.leadUpdatedAt,plan.language,scope.destination,f.env.AR3D_PLIVO_CALLER_NUMBER,now+600000,request,JSON.stringify(doc),at,f.env.PLIVO_AUTH_ID,job);
  return {...f,scope,plan,pack,doc,objects};
 }catch(e){f.close();throw e}
}
function signed(f,step,changes={},sessionId=session){
 const url=new URL(origin+hook+'/'+sessionId+'/'+step);
 const caller=f.c.db.prepare('SELECT caller FROM scripted_phone_pilots WHERE id=?').get(sessionId)?.caller||'+918000000000';
 const values={CallUUID:call,RequestUUID:request,Direction:'outbound',From:(caller.startsWith('+')?caller.slice(1):caller),To:'919000000001',...changes};
 for(const [k,v] of Object.entries(values))url.searchParams.set(k,String(v));
 const nonce='school-fictional-nonce',pairs=[...url.searchParams].sort(([a],[b])=>a<b?-1:a>b?1:0);
 const canonical=url.origin+url.pathname+'?'+pairs.map(([k,v])=>k+'='+v).join('&')+'.'+nonce;
 const sig=createHmac('sha256',f.env.PLIVO_AUTH_TOKEN).update(canonical).digest('base64');
 return new Request(url,{headers:{'X-Plivo-Signature-V3':sig,'X-Plivo-Signature-V3-Nonce':nonce}});
}
const none=async()=>{throw Error('unexpected external request')};
const route=(f,r,fetcher=none,time=now)=>handleScriptedPhoneCallback(r,f.env,{now:time,fetcher});
const row=f=>f.c.db.prepare('SELECT * FROM scripted_phone_pilots WHERE id=?').get(session);
const state=f=>JSON.parse(row(f).survey_json);
const mediaTime=url=>Math.max(now,Number(new URL(url).searchParams.get('expires'))-59000);
const urls=body=>[...body.matchAll(/<Play>([^<]+)<\/Play>/g)].map(x=>x[1].replaceAll('&amp;','&'));
async function consent(f){
 let r=await route(f,signed(f,'answer'));assert.match(await r.text(),/GetDigits/);
 r=await route(f,signed(f,'consent',{Digits:'1'}));const body=await r.text();
 assert.match(body,/<Record /);return urls(body);
}
function speechProvider(f,counters,{answer='जी हाँ',wrongCall=false,status=200,beforeStt=null}={}){
 return async(url,opts)=>{
  const u=new URL(url);assert.equal(opts.redirect,'manual');
  if(u.hostname==='api.plivo.com'){
   counters.metadata++;assert.equal(opts.method,'GET');
   const id=u.pathname.split('/').filter(Boolean).at(-1);
   assert.equal(opts.headers.Authorization,'Basic '+btoa(f.env.PLIVO_AUTH_ID+':'+f.env.PLIVO_AUTH_TOKEN));
   return Response.json({recording_id:id,call_uuid:wrongCall?'different-call':call,recording_format:'mp3',recording_duration_ms:'2000.000',
    recording_url:'https://media.plivo.com/v1/Account/'+f.env.PLIVO_AUTH_ID+'/Recording/'+id+'.mp3'});
  }
  if(u.hostname==='media.plivo.com'){
   counters.media++;assert.equal(opts.method,'GET');return new Response(mp3,{headers:{'content-type':'audio/mpeg'}});
  }
  assert.equal(u.href,'https://api.sarvam.ai/speech-to-text');assert.equal(opts.method,'POST');counters.stt++;
  assert.equal(opts.headers['api-subscription-key'],f.env.SARVAM_API_KEY);
  if(beforeStt)await beforeStt();
  return Response.json({transcript:answer},{status});
 };
}
const counts=()=>({metadata:0,media:0,stt:0});
const answerReq=(f,i,record='fictional-recording-'+i)=>signed(f,'turn/'+i,{RecordingID:record,RecordUrl:'https://untrusted.example.invalid/do-not-fetch'});
test('frozen School voice plan requires exact graph and tenant-bound manifest; rejects altered MP3 bytes',async()=>{
 const f=await setup();
 try{
  await assert.rejects(schoolVoicePlan(f.scope.graph,'0'.repeat(64)),/graph_invalid/);
  await assert.rejects(buildSchoolAudioPack(f.scope,[]),/pack_incomplete/);
  const bad=structuredClone(f.pack);bad.manifest.entries[0].key='scripted-phone-pilot/hi/opening.mp3';
  await assert.rejects(validateSchoolAudioPack(f.scope,bad.manifest,bad.manifestSha256),/pack_integrity/);
  await assert.rejects(validateSchoolAudioPack({...f.scope,tenantId:'99999999-9999-4999-8999-999999999999'},f.pack.manifest,f.pack.manifestSha256),/pack_invalid/);
  const entry=f.pack.manifest.entries[0];
  assert.deepEqual(await readSchoolAudioAsset(f.env.RECORDINGS,f.scope,f.pack,entry.nodeId),mp3);
  const altered=mp3.slice();altered[8]=6;f.objects.set(entry.key,altered);
  await assert.rejects(readSchoolAudioAsset(f.env.RECORDINGS,f.scope,f.pack,entry.nodeId),/asset_integrity/);
  const state=f.doc.industryVoice,hash='a'.repeat(64);
  const next=advanceSchoolVoice(f.plan,state,{recordingSha256:hash,text:'123४५६'});
  assert.equal(next.attempt,1);assert.equal(next.answers.length,0);
  assert.throws(()=>advanceSchoolVoice(f.plan,next,{recordingSha256:hash,text:'yes'}),/turn_invalid/);
  const ended=advanceSchoolVoice(f.plan,next,{recordingSha256:'b'.repeat(64),text:'repeat'});
  assert.equal(ended.status,'needs_review');
  const opted=advanceSchoolVoice(f.plan,state,{recordingSha256:hash,text:'please stop calling me'});
  assert.equal(opted.status,'opted_out');assert.equal(opted.answers.length,0);
 }finally{f.close()}
});
test('School callback remains closed without separate enablement or shared funded hold',async()=>{
 for(const options of [{held:false},{enabled:false}]){
  const f=await setup(options);
  try{const r=await route(f,signed(f,'answer'));assert.match(await r.text(),/<Hangup\/>/);assert.equal(row(f).phase,'requested')}
  finally{f.close()}
 }
});
test('existing signed callback handles consent, scoped MP3 and three one-shot answers without property changes',async()=>{
 const f=await setup();
 try{
  const unsigned=await route(f,new Request(signed(f,'answer').url));assert.equal(unsigned.status,403);
  const wrong=await route(f,signed(f,'answer',{RequestUUID:'different-request'}));assert.equal(wrong.status,403);
  const before=await route(f,answerReq(f,0));assert.match(await before.text(),/<Hangup\/>/);
  const opening=await consent(f);assert.equal(opening.length,2);
  assert.equal((await route(f,new Request(opening[0]),none,mediaTime(opening[0]))).status,200);
  assert.equal((await route(f,new Request(opening[0].replace('start.mp3','closing.mp3')),none,mediaTime(opening[0]))).status,404);
  assert.equal((await route(f,new Request(origin+hook+'/'+session+'/audio/opening.mp3'))).status,404);
  const c=counts();
  for(let i=0;i<3;i++){
   const r=await route(f,answerReq(f,i),speechProvider(f,c,{answer:['हाँ','कक्षा पाँच','जी हाँ'][i]}));
   const body=await r.text(),next=urls(body);
   assert.equal(next.length,1,body);assert.equal((await route(f,new Request(next[0]),none,mediaTime(next[0]))).status,200);
   if(i===0)assert.equal((await route(f,new Request(opening[0]),none,mediaTime(opening[0]))).status,404);
   await route(f,answerReq(f,i),speechProvider(f,c));assert.equal(c.stt,i+1);
  }
  assert.equal(row(f).phase,'completed');assert.equal(row(f).turn,3);
  assert.deepEqual(state(f).industryVoice.answers.map(a=>a.value),['हाँ','कक्षा पाँच','जी हाँ']);
  assert.equal(state(f).phoneMeta.sttRoundedSeconds,6);assert.equal(state(f).phoneMeta.sttFailedRequests,0);
  assert.equal(c.metadata,3);assert.equal(c.media,3);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM scripted_call_results').get().n,0);
  const l=f.r.db.prepare('SELECT preferred_location,budget_max_inr FROM leads WHERE tenant_id=? AND id=?').get(tid,lead);
  assert.equal(l.preferred_location,null);assert.equal(l.budget_max_inr,null);
  const hang=await route(f,signed(f,'hangup',{Duration:'45'}));assert.equal(hang.status,204);assert.ok(row(f).hangup_at);
 }finally{f.close()}
});
test('concurrent recording callback only claims one STT; unknown provider cost remains conservative',async()=>{
 const f=await setup();
 try{
  await consent(f);
  const c=counts(),fetcher=speechProvider(f,c,{status:429});
  await Promise.all([route(f,answerReq(f,0),fetcher),route(f,answerReq(f,0),fetcher)]);
  assert.equal(c.stt,1);assert.equal(row(f).phase,'needs_review');
  assert.equal(state(f).phoneMeta.sttFailedRequests,1);assert.equal(state(f).industryVoice.answers.length,0);
  assert.equal((await route(f,signed(f,'hangup',{Duration:'10'}))).status,204);
  assert.ok(f.c.db.prepare("SELECT * FROM calling_capacity_signals WHERE provider='sarvam'").get());
 }finally{f.close()}
});
test('wrong-call recording metadata never reaches Sarvam; consent withdrawal invalidates further playback',async()=>{
 const f=await setup();
 try{
  await consent(f);const c=counts();
  await route(f,answerReq(f,0),speechProvider(f,c,{wrongCall:true}));
  assert.deepEqual(c,{metadata:1,media:0,stt:0});assert.equal(row(f).phase,'needs_review');
 }finally{f.close()}
 const g=await setup();
 try{
  const opening=await consent(g),c=counts();
  g.r.db.prepare('UPDATE industry_campaigns SET archived_at=?,archived_by=? WHERE tenant_id=? AND id=?').run(at,'client',tid,g.scope.campaignId);
  assert.equal((await route(g,new Request(opening[0]),none,mediaTime(opening[0]))).status,404);
  assert.match(await (await route(g,answerReq(g,0),speechProvider(g,c))).text(),/<Hangup\/>/);
  assert.equal(c.stt,0);
  assert.equal((await route(g,signed(g,'hangup',{Duration:'10'}),none,now+700000)).status,204);
 }finally{g.close()}
});
test('keypad or speech opt-out uses global suppression, no transcript or property answer saved',async()=>{
 for(const spoken of [false,true]){
  const f=await setup();
  try{
   if(spoken){await consent(f);await route(f,answerReq(f,0),speechProvider(f,counts(),{answer:'do not call me again'}))}
   else{await route(f,signed(f,'answer'));await route(f,signed(f,'consent',{Digits:'2'}))}
   assert.equal(row(f).phase,'declined');
   const l=f.r.db.prepare('SELECT consent_status,dnd_status FROM leads WHERE tenant_id=? AND id=?').get(tid,lead);
   assert.equal(l.consent_status,'denied');assert.equal(l.dnd_status,'blocked');
   assert.equal(state(f).industryVoice.answers.length,0);
   assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM lead_opt_out_events').get().n,1);
   assert.equal((await route(f,signed(f,'hangup',{Duration:'10'}))).status,204);
  }finally{f.close()}
 }
});

test('spoken STOP persists after a concurrent signed hangup during the claimed STT',async()=>{
 const f=await setup();try{
  await consent(f);const c=counts();
  const fetcher=speechProvider(f,c,{answer:'do not call me again',beforeStt:async()=>{
   const hang=await route(f,signed(f,'hangup',{Duration:'15'}));assert.equal(hang.status,204);
   assert.equal(row(f).phase,'needs_review');
  }});
  const r=await route(f,answerReq(f,0),fetcher);
  assert.match(await r.text(),/<Hangup\/>/);
  assert.equal(row(f).phase,'declined');assert.ok(row(f).hangup_at);
  assert.equal(state(f).industryVoice.status,'opted_out');assert.equal(state(f).industryVoice.answers.length,0);
  assert.equal(state(f).phoneMeta.sttRoundedSeconds,2);assert.equal(state(f).phoneMeta.sttFailedRequests,0);
  const l=f.r.db.prepare('SELECT consent_status,dnd_status FROM leads WHERE tenant_id=? AND id=?').get(tid,lead);
  assert.deepEqual([l.consent_status,l.dnd_status],['denied','blocked']);
  await route(f,answerReq(f,0),fetcher);
  assert.equal(c.stt,1);assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM lead_opt_out_events').get().n,1);
 }finally{f.close()}
});
test('signed keypad STOP remains valid after consent-stage hangup and campaign archive',async()=>{
 const f=await setup();try{
  await route(f,signed(f,'answer'));
  assert.equal((await route(f,signed(f,'hangup',{Duration:'9'}))).status,204);
  assert.equal(row(f).phase,'ended');
  f.r.db.prepare('UPDATE industry_campaigns SET archived_at=?,archived_by=? WHERE tenant_id=? AND id=?').run(at,'client',tid,f.scope.campaignId);
  await route(f,signed(f,'consent',{Digits:'2'}));await route(f,signed(f,'consent',{Digits:'2'}));
  assert.equal(row(f).phase,'declined');assert.equal(state(f).industryVoice.status,'opted_out');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM lead_opt_out_events').get().n,1);
 }finally{f.close()}
});
test('admission refusal closes politely; bare no for other questions is not reinterpreted',async()=>{
 const f=await setup();try{
  const c=counts();await consent(f);
  const response=await route(f,answerReq(f,0),speechProvider(f,c,{answer:'जी नहीं'}));
  const body=await response.text();assert.match(body,/<Hangup\/>/);assert.doesNotMatch(body,/<Record |<Play>/);
  assert.equal(row(f).phase,'declined');assert.equal(state(f).industryVoice.status,'declined');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM lead_opt_out_events').get().n,0);
  const other={...f.plan,questions:f.plan.questions.map((q,i)=>i===0?{...q,text:'Have you visited the campus before?'}:q)};
  const next=advanceSchoolVoice(other,f.doc.industryVoice,{recordingSha256:'a'.repeat(64),text:'no'});
  assert.equal(next.index,1);assert.equal(next.status,'active');
 }finally{f.close()}
});
test('ordinary speech received after hangup stores metering but no answer or further prompt',async()=>{
 const f=await setup();try{
  await consent(f);const c=counts();
  const r=await route(f,answerReq(f,0),speechProvider(f,c,{answer:'yes',beforeStt:()=>route(f,signed(f,'hangup',{Duration:'15'}))}));
  assert.doesNotMatch(await r.text(),/<Record |<Play>/);
  assert.equal(row(f).phase,'needs_review');assert.equal(row(f).turn,1);
  assert.equal(state(f).industryVoice.answers.length,0);
  assert.equal(state(f).phoneMeta.sttRoundedSeconds,2);
 }finally{f.close()}
});

test('already claimed STOP survives tenant suspension and hangup without granting ordinary access',async()=>{
 const f=await setup();try{
  await consent(f);const c=counts();
  const fetcher=speechProvider(f,c,{answer:'do not call me again',beforeStt:async()=>{
   f.c.db.prepare("UPDATE tenants SET status='suspended',suspended_from_status='active' WHERE id=?").run(tid);
   const h=await route(f,signed(f,'hangup',{Duration:'12'}));assert.equal(h.status,204);
  }});
  await route(f,answerReq(f,0),fetcher);
  assert.equal(row(f).phase,'declined');assert.equal(state(f).industryVoice.status,'opted_out');
  const l=f.r.db.prepare('SELECT consent_status,dnd_status FROM leads WHERE tenant_id=? AND id=?').get(tid,lead);
  assert.deepEqual([l.consent_status,l.dnd_status],['denied','blocked']);
  assert.equal(f.c.db.prepare('SELECT status FROM tenants WHERE id=?').get(tid).status,'suspended');
  assert.equal(c.stt,1);assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM lead_opt_out_events').get().n,1);
 }finally{f.close()}
});

function audioEnv(f){
 const objects=new Map();
 Object.assign(f.env,{AR3D_SCHOOL_TTS_ENABLED:'approved',AR3D_SCHOOL_TTS_API_KEY:'fictional-separately-funded-key',AR3D_SCHOOL_TTS_BUDGET_MICROS:'10000000',AR3D_SCHOOL_TTS_RATE_MICROS_PER_CHAR:'3000',AR3D_SCHOOL_TTS_FUNDING_REFERENCE:'Synthetic separate budget',RECORDINGS:{
  async put(key,bytes,opts){assert.equal(opts.onlyIf.get('If-None-Match'),'*');assert.equal(await audioSha(bytes),opts.sha256);if(objects.has(key))return null;objects.set(key,bytes.slice());return {key}},
  async get(key){const bytes=objects.get(key);return bytes?{size:bytes.length,httpMetadata:{contentType:'audio/mpeg'},body:new Blob([bytes]).stream()}:null}
 }});
 return objects;
}
async function prepFixture(){
 const f=fixture();try{
  const scope=await launch(f),id=f.c.db.prepare('SELECT id FROM industry_launch_requests WHERE tenant_id=?').get(tid).id,objects=audioEnv(f);
  let calls=0;
  const fetcher=async(url,o)=>{
   calls++;assert.equal(url,'https://api.sarvam.ai/text-to-speech/stream');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
   assert.equal(o.headers['api-subscription-key'],'fictional-separately-funded-key');
   const d=JSON.parse(o.body);assert.equal(d.model,'bulbul:v3');assert.equal(d.speaker,'shubh');assert.equal(d.language_code,'hi-IN');assert.equal(d.output_audio_codec,'mp3');
   assert.ok(scope.graph.nodes.some(n=>n.text===d.text));return new Response(mp3,{headers:{'Content-Type':'audio/mpeg'}});
  };
  const api=(op='',data={tenantId:tid},user=admin,method='GET',mock=fetcher)=>handleSchoolAudioPreparation(req('/v1/human/school-audio/'+id+op,data,method),f.env,user,{now,fetcher:mock});
  const get=async()=>await (await api()).json(),d=await get();
  const input={tenantId:tid,expectedGraphSha256:scope.digest,expectedCostMicros:d.quoteMicros,confirm:'SEPARATELY_FUNDED_STATIC_SCRIPT_ONLY_NO_CALLS'};
  const reviewer={id:'reviewer',globalRole:'super_admin',token_hash:'b'.repeat(64)};
  f.c.db.prepare("INSERT INTO human_users(id,email,password_salt,password_hash,password_iterations,global_role,created_at,updated_at) VALUES('reviewer','reviewer@example.invalid','salt','hash',200000,'super_admin',?,?)").run(at,at);
  f.c.db.prepare("INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,'reviewer',?,?)").run(reviewer.token_hash,at,now+3600000);
  f.c.db.prepare("INSERT INTO human_mfa_settings(user_id,secret_ciphertext,secret_iv,enabled_at,created_at,updated_at) VALUES('reviewer',?,?,?,?,?)").run('c'.repeat(72),'i'.repeat(24),at,at,at);
  return {...f,scope,id,api,get,input,reviewer,objects,calls:()=>calls};
 }catch(e){f.close();throw e}
}
test('School audio is default disabled, tenant scoped and current-MFA only; shared credential is refused',async()=>{
 const f=await prepFixture();try{
  const {api,input}=f;
  assert.equal((await api('',{tenantId:tid},client)).status,403);
  f.env.AR3D_SCHOOL_TTS_ENABLED=undefined;
  assert.equal((await api('/prepare',input,admin,'POST')).status,409);
  f.env.AR3D_SCHOOL_TTS_ENABLED='approved';f.env.SARVAM_API_KEY=f.env.AR3D_SCHOOL_TTS_API_KEY;
  assert.equal((await api('/prepare',input,admin,'POST')).status,409);
  assert.equal(f.calls(),0);assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM school_audio_preparations').get().n,0);
  assert.equal((await api('',{tenantId:'22222222-2222-4222-8222-222222222222'})).status,409);
 }finally{f.close()}
});
test('one atomic School TTS claim reserves cost, stores exact MP3s, and independent review is required',async()=>{
 const f=await prepFixture();try{
  const outcomes=await Promise.all([f.api('/prepare',f.input,admin,'POST'),f.api('/prepare',f.input,admin,'POST')]);
  assert.deepEqual(outcomes.map(x=>x.status).sort(),[201,409]);
  const d=await f.get();assert.equal(d.state,'ready');assert.equal(f.calls(),5);assert.equal(d.attemptedNodes,5);
  assert.equal(d.reservedMicros,f.input.expectedCostMicros);assert.equal(f.objects.size,5);assert.equal(d.callable,false);
  const r=await f.api('/audio/'+d.nodes[0].id);assert.equal(r.status,200);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),mp3);
  const review={tenantId:tid,manifestSha256:d.manifestSha256,decision:'approved',reference:'Synthetic independent review',acknowledgeListened:true};
  assert.equal((await f.api('/review',review,admin,'POST')).status,403);
  await assert.rejects(readApprovedSchoolAudioPack(f.env,{tenantId:tid,launchId:f.id}),/not_approved/);
  assert.equal((await f.api('/review',review,f.reviewer,'POST')).status,200);
  const pack=await readApprovedSchoolAudioPack(f.env,{tenantId:tid,launchId:f.id});assert.equal(pack.manifestSha256,d.manifestSha256);
  assert.equal((await f.api('/review',review,f.reviewer,'POST')).status,409);
  assert.throws(()=>f.c.db.prepare("UPDATE school_audio_preparations SET reserved_micros=1").run(),/immutable|CHECK/);
  assert.throws(()=>f.c.db.prepare("DELETE FROM school_audio_preparations").run(),/immutable/);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM scripted_phone_pilots').get().n,0);
  f.objects.set(pack.manifest.entries[0].key,new Uint8Array([255,251,144,100,7,7,7,7,7]));
  await assert.rejects(readApprovedSchoolAudioPack(f.env,{tenantId:tid,launchId:f.id}),/integrity/);
 }finally{f.close()}
});
test('School TTS insufficient budget and uncertain paid failure never retry or refund',async()=>{
 const f=await prepFixture();try{
  f.env.AR3D_SCHOOL_TTS_BUDGET_MICROS='1';
  assert.equal((await f.api('/prepare',f.input,admin,'POST')).status,409);
  assert.equal(f.calls(),0);
  f.env.AR3D_SCHOOL_TTS_BUDGET_MICROS='10000000';
  let attempts=0;const broken=async()=>{attempts++;throw Error('synthetic network ambiguity')};
  assert.equal((await f.api('/prepare',f.input,admin,'POST',broken)).status,503);
  const d=await f.get();assert.equal(d.state,'failed');assert.equal(d.attemptedNodes,1);assert.equal(d.reservedMicros,f.input.expectedCostMicros);
  assert.equal((await f.api('/prepare',f.input,admin,'POST',broken)).status,409);assert.equal(attempts,1);
  assert.equal(f.objects.size,0);
 }finally{f.close()}
});

test('School TTS never follows a redirect or persists invalid audio; a revoked generator cannot send the next prompt',async()=>{
 for(const mode of ['redirect','invalid-mp3','revoked']){
  const f=await prepFixture();try{
   let count=0;
   const fetcher=async(url,o)=>{
    count++;assert.equal(o.redirect,'manual');assert.equal(url,'https://api.sarvam.ai/text-to-speech/stream');
    if(mode==='redirect')return new Response(null,{status:302,headers:{Location:'https://foreign.invalid/'}});
    if(mode==='invalid-mp3')return new Response(new Uint8Array([0,1,2,3]),{headers:{'Content-Type':'audio/mpeg'}});
    f.c.db.prepare("UPDATE human_sessions SET revoked_at=? WHERE user_id='admin'").run(at);
    return new Response(mp3,{headers:{'Content-Type':'audio/mpeg'}});
   };
   assert.equal((await f.api('/prepare',f.input,admin,'POST',fetcher)).status,503);
   assert.equal(count,1);assert.equal(f.objects.size,0);
   const row=f.c.db.prepare('SELECT * FROM school_audio_preparations').get();
   assert.equal(row.state,'failed');assert.equal(row.attempted_nodes,1);assert.equal(row.reserved_micros,f.input.expectedCostMicros);
  }finally{f.close()}
 }
});

async function approvedQueueFixture(){
 const f=await prepFixture();try{
  assert.equal((await f.api('/prepare',f.input,admin,'POST')).status,201);
  const d=await f.get(),review={tenantId:tid,manifestSha256:d.manifestSha256,decision:'approved',reference:'Synthetic independent review',acknowledgeListened:true};
  assert.equal((await f.api('/review',review,f.reviewer,'POST')).status,200);
  const base='/v1/human/industry-queue/'+f.scope.campaignId;
  const queue=(op='',data={tenantId:tid},user=client,method='GET',time=now)=>handleIndustryCallQueue(req(base+op,data,method),f.env,user,{now:time});
  const data={tenantId:tid,manifestSha256:d.manifestSha256,recipients:[{leadId:lead,reviewRevision:f.scope.reviewRevision}],acknowledgePreparationOnly:true};
  return {...f,queue,data};
 }catch(e){f.close();throw e}
}
test('purpose-aware queue pins exact audio and review, blocks duplicate/cross-tenant selection and never creates a call or hold',async()=>{
 const f=await approvedQueueFixture();try{
  assert.equal((await f.queue('/prepare',f.data,admin,'POST')).status,403);
  assert.equal((await f.queue('/prepare',f.data,{id:'viewer',globalRole:'user'},'POST')).status,403);
  assert.equal((await f.queue('',{tenantId:'22222222-2222-4222-8222-222222222222'})).status,403);
  assert.equal((await f.queue('/prepare',{...f.data,manifestSha256:'f'.repeat(64)},client,'POST')).status,409);
  assert.equal((await f.queue('/prepare',{...f.data,recipients:[...f.data.recipients,{leadId:'44444444-4444-4444-8444-444444444444',reviewRevision:1}]},client,'POST')).status,409);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_call_jobs').get().n,0);
  const r=await Promise.all([f.queue('/prepare',f.data,client,'POST'),f.queue('/prepare',f.data,client,'POST')]);
  assert.deepEqual(r.map(x=>x.status).sort(),[201,409]);
  const out=await (await f.queue()).json();assert.equal(out.jobs.length,1);assert.equal(out.jobs[0].current,true);assert.equal(out.dispatchReady,false);
  assert.ok(!JSON.stringify(out).includes(f.scope.destination));
  const recipientList=async()=>await (await handleIndustryCampaigns(req('/v1/human/industry-campaigns/'+f.scope.campaignId+'/recipients',{tenantId:tid},'GET'),f.env,client,{now})).json();
  assert.equal((await recipientList()).recipients[0].preparationBlocked,true);
  const job=await readPreparedIndustryJob(f.env,{tenantId:tid,jobId:out.jobs[0].id,now});
  assert.equal(job.scope.reviewRevision,f.scope.reviewRevision);assert.equal(job.pack.manifestSha256,f.data.manifestSha256);assert.equal(job.dispatchReady,false);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM provider_cost_reservations').get().n,0);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM scripted_phone_pilots').get().n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,0);
  assert.throws(()=>f.r.db.prepare("UPDATE industry_call_jobs SET manifest_sha256=?").run('a'.repeat(64)),/immutable/);
  assert.throws(()=>f.r.db.prepare("DELETE FROM industry_call_jobs").run(),/immutable/);
  assert.equal((await f.queue('/cancel',{tenantId:tid,jobId:job.jobId,reason:'Fictional cancelled preparation'},client,'POST')).status,200);
  await assert.rejects(readPreparedIndustryJob(f.env,{tenantId:tid,jobId:job.jobId,now}),/not_prepared/);
  assert.equal((await recipientList()).recipients[0].preparationBlocked,true,'same immutable review revision cannot be prepared again');
  assert.equal((await f.queue('/prepare',f.data,client,'POST')).status,409);
 }finally{f.close()}
});
test('prepared industry job loses freshness on review revocation, opt-out, changed lead or missing audio',async()=>{
 for(const change of ['revoke','optout','changed','audio','archive','expired']){
  const f=await approvedQueueFixture();try{
   assert.equal((await f.queue('/prepare',f.data,client,'POST')).status,201);
   const job=(await (await f.queue()).json()).jobs[0],id=f.scope.campaignId;
   if(change==='revoke'){
    const r=await handleIndustryCampaigns(req('/v1/human/industry-campaigns/'+id+'/review',{tenantId:tid,leadId:lead,baseRevision:f.scope.reviewRevision,decision:'revoked',reason:'Synthetic revocation'}),f.env,client,{now});
    assert.equal(r.status,200);
   }else if(change==='optout')f.r.db.prepare("UPDATE leads SET consent_status='denied',dnd_status='blocked' WHERE tenant_id=? AND id=?").run(tid,lead);
   else if(change==='changed')f.r.db.prepare("UPDATE leads SET updated_at=? WHERE tenant_id=? AND id=?").run(iso(now+1),tid,lead);
   else if(change==='audio')f.objects.clear();
   else if(change==='archive')f.r.db.prepare("UPDATE industry_campaigns SET archived_at=?,archived_by='client' WHERE tenant_id=? AND id=?").run(at,tid,id);
   const time=change==='expired'?Date.parse(f.scope.expiresAt)+1:now;
   await assert.rejects(readPreparedIndustryJob(f.env,{tenantId:tid,jobId:job.id,now:time}));
   const out=await (await f.queue('',{tenantId:tid},client,'GET',time)).json();
   // GET reports recorded manifest approval, not actual R2 integrity. The
   // server-only reader always checks the bytes before returning a pack.
   if(change!=='audio')assert.equal(out.jobs[0].current,false,change);
  }finally{f.close()}
 }
});

async function admissionFixture(){
 const f=await approvedQueueFixture();try{
  assert.equal((await f.queue('/prepare',f.data,client,'POST')).status,201);
  const prepared=(await (await f.queue()).json()).jobs[0],id=prepared.id;
  const savedBucket=f.env.RECORDINGS;await setupProperty(f);f.env.RECORDINGS={...savedBucket,async head(){return {size:42}}};
  Object.assign(f.env,{AR3D_INDUSTRY_SCHOOL_FUNDED_ADMISSION:'approved',AR3D_INDUSTRY_SCHOOL_VOICE_ENABLED:'enabled',AR3D_MAX_CONCURRENT_CALLS:'1'});
  const input={tenantId:tid,jobId:id,manifestSha256:f.data.manifestSha256,maxSeconds:180,expiresAt:iso(now+1800000),approvalReference:'Fictional reviewed funding admission',acknowledgeFundingOnly:true};
  const authorize=(d=input,user=admin)=>handleIndustryAdmission(req('/v1/human/industry-admission/'+id,d),f.env,user,{now});
  const claim=()=>claimFundedIndustryAdmission(f.env,{tenantId:tid,jobId:id,now:now+1000});
  return {...f,prepared,input,authorize,claim};
 }catch(e){f.close();throw e}
}
test('explicit current-MFA admission is immutable and no scheduler automatically consumes it',async()=>{
 const f=await admissionFixture();try{
  assert.equal((await f.authorize(f.input,client)).status,403);
  assert.equal((await f.authorize({...f.input,manifestSha256:'a'.repeat(64)})).status,409);
  assert.equal((await f.authorize({...f.input,expiresAt:iso(now+60000)})).status,400);
  assert.equal((await f.authorize()).status,201);
  assert.equal((await f.authorize()).status,409);
  const row=f.r.db.prepare('SELECT * FROM industry_funded_admissions').get();assert.equal(row.state,'released');
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
  assert.throws(()=>f.r.db.prepare("UPDATE industry_funded_admissions SET max_seconds=90").run(),/immutable/);
  assert.throws(()=>f.r.db.prepare("DELETE FROM industry_funded_admissions").run(),/immutable/);
  await callingRoute(f,'runs',{tenantId:tid,campaignId:'22222222-2222-4222-8222-222222222222',action:'pause'});
  const r=await runScriptedCampaignCron(f.env,{now,apiFetch:()=>assert.fail('no provider request for released School job'),settings:{maxConcurrent:1,maxPerCompany:1,queryBudget:950}});
  assert.equal(r.dialed,0);assert.equal(f.r.db.prepare('SELECT state FROM industry_funded_admissions').get().state,'released');
 }finally{f.close()}
});
test('funded industry admission shares wallet and carrier capacity with property jobs; one claim only',async()=>{
 const f=await admissionFixture();try{
  assert.equal((await f.authorize()).status,201);
  const results=await Promise.all([f.claim(),f.claim()]);
  assert.equal(results.filter(x=>x.state==='funded').length,1,JSON.stringify(results));
  const r=f.r.db.prepare('SELECT * FROM industry_funded_admissions').get();assert.equal(r.state,'funded');
  const held=f.c.db.prepare('SELECT * FROM tenant_minute_holds WHERE job_id=?').get(f.prepared.id);assert.equal(held.reserved_seconds,180);assert.equal(held.state,'held');
  const cost=f.c.db.prepare('SELECT * FROM provider_cost_reservations WHERE job_id=?').get(f.prepared.id);assert.equal(cost.reserved_seconds,180);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM scripted_phone_pilots WHERE job_id IS NOT NULL').get().n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ('+commercialCapacityRows+')').get().n,1);
  const result=await runScriptedCampaignCron(f.env,{now,apiFetch:()=>assert.fail('shared capacity exhausted'),settings:{maxConcurrent:1,maxPerCompany:1,queryBudget:950}});
  assert.equal(result.dialed,0);assert.equal(result.occupiedSlots,1);
  assert.equal((await f.queue('/cancel',{tenantId:tid,jobId:f.prepared.id,reason:'Synthetic late cancellation'},client,'POST')).status,409);
  assert.throws(()=>f.r.db.prepare("UPDATE industry_call_jobs SET state='cancelled',cancelled_by='client',cancelled_at=?,cancel_reason='late cancellation'").run(at),/already claimed/);
 }finally{f.close()}
});
test('property in-flight and uncertain calls block School admission, and pause blocks shared reservations',async()=>{
 for(const state of ['reserved','unknown','paused','disabled']){
  const f=await admissionFixture();try{
   assert.equal((await f.authorize()).status,201);
   if(state==='paused')f.c.db.prepare("INSERT INTO calling_dispatch_pause_events(revision,paused,reason,actor,created_at) VALUES(1,1,'Synthetic operator pause','admin',?)").run(at);
   else if(state==='disabled')f.env.AR3D_INDUSTRY_SCHOOL_FUNDED_ADMISSION='disabled';
   else f.r.db.prepare("UPDATE calling_jobs SET state=?,reserved_at=?").run(state,at);
   const r=await f.claim();assert.notEqual(r.state,'funded',state);
   assert.equal(f.r.db.prepare('SELECT state FROM industry_funded_admissions').get().state,'released');
   assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
  }finally{f.close()}
 }
});

test('revocation immediately after the exact funded reservation releases unused minutes only once',async()=>{
 const f=await admissionFixture();try{
  assert.equal((await f.authorize()).status,201);
  const db=f.c.wrap;
  f.env.CONTROL_DB={...db,prepare(sql){
   const st=db.prepare(sql);
   if(!sql.includes('INSERT INTO provider_cost_reservations'))return st;
   return {...st,bind(...args){const q=st.bind(...args);return {...q,async first(){
    const row=await q.first();
    if(row)f.r.db.prepare("UPDATE leads SET consent_status='denied',dnd_status='blocked' WHERE tenant_id=? AND id=?").run(tid,lead);
    return row;
   }}}};
  }};
  const r=await f.claim();assert.equal(r.state,'blocked');
  const h=f.c.db.prepare('SELECT state,charged_seconds,evidence_ref FROM tenant_minute_holds WHERE job_id=?').get(f.prepared.id);
  assert.equal(h.state,'released');assert.equal(h.charged_seconds,0);assert.equal(h.evidence_ref,'industry-admission-not-submitted:'+f.prepared.id);
  assert.equal(f.r.db.prepare('SELECT state FROM industry_funded_admissions').get().state,'blocked');
  assert.equal((await f.claim()).state,'release_unavailable');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ('+commercialCapacityRows+')').get().n,0);
 }finally{f.close()}
});

async function industryCdrFixture(){
 const f=await admissionFixture();try{
  assert.equal((await f.authorize()).status,201);
  assert.equal((await f.claim()).state,'funded');
  const id=f.prepared.id;
  const a=f.r.db.prepare("SELECT * FROM industry_funded_admissions WHERE job_id=?").get(id);
  const created=Date.parse(a.finished_at)+1000;
  const {scope,pack}=await readPreparedIndustryJob(f.env,{tenantId:tid,jobId:id,now:created});
  const doc=await beginSchoolVoiceSession(scope,pack);
  const hangup=created+40000;
  f.c.db.prepare("INSERT INTO scripted_phone_pilots(id,tenant_id,lead_id,lead_updated_at,actor_id,language,destination,caller,expires_at,phase,provider_request_id,provider_call_id,survey_json,created_at,provider_account_id,job_id,hangup_at,duration_seconds) VALUES(?,?,?,?,'admin',?,?,?,?,'ended',?,?,?,?,?,?,?,?)")
   .run(session,tid,lead,scope.leadUpdatedAt,doc.industryVoice.language,scope.destination,f.env.AR3D_PLIVO_CALLER_NUMBER,created+600000,request,call,JSON.stringify(doc),iso(created),f.env.PLIVO_AUTH_ID,id,hangup,40);
  const good={call_uuid:call,call_direction:'outbound',from_number:'918000000000',to_number:'919000000001',billed_duration:60,call_duration:40,total_amount:'0.01234'};
  let reads=0;
  const settle=(data=good,overrides={})=>settleIndustryCallCdr(f.env,{tenantId:tid,jobId:id,now:hangup+120000,fetcher:async(url,opts)=>{
   reads++;assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
   assert.equal(url,'https://api.plivo.com/v1/Account/'+f.env.PLIVO_AUTH_ID+'/Call/'+call+'/');
   return Response.json(data);
  },...overrides});
  const hold=()=>f.c.db.prepare('SELECT * FROM tenant_minute_holds WHERE tenant_id=? AND job_id=?').get(tid,id);
  return {...f,id,settle,hold,good,reads:()=>reads,hangup};
 }catch(e){f.close();throw e}
}
test('School CDR settles shared hold once after signed terminal evidence despite revocation or suspension',async()=>{
 const f=await industryCdrFixture();try{
  f.r.db.prepare("UPDATE leads SET consent_status='denied',dnd_status='blocked' WHERE tenant_id=? AND id=?").run(tid,lead);
  f.r.db.prepare("UPDATE industry_campaigns SET archived_at=?,archived_by='client' WHERE tenant_id=? AND id=?").run(at,tid,f.scope.campaignId);
  f.env.AR3D_INDUSTRY_SCHOOL_VOICE_ENABLED='disabled';
  f.env.RECORDINGS=null;
  // Settlement relies on immutable historical identity, not continued access.
  const first=await f.settle();assert.equal(first.state,'settled',JSON.stringify(first));
  assert.equal(first.clientCreditsDebited,true);assert.equal(first.chargedSeconds,60);
  const next=await f.settle();assert.equal(next.state,'settled');assert.equal(next.replayed,true);assert.equal(next.clientCreditsDebited,false);
  assert.equal(f.hold().charged_seconds,60);
  assert.equal(f.hold().evidence_ref,'plivo-cdr:'+call);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM verified_industry_call_costs').get().n,1);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM crm_audit_events WHERE action='industry.cdr_observed'").get().n,1);
  assert.throws(()=>f.r.db.prepare('UPDATE verified_industry_call_costs SET billed_seconds=90').run(),/immutable/);
  assert.throws(()=>f.r.db.prepare('DELETE FROM verified_industry_call_costs').run(),/immutable/);
  assert.equal(first.capacityReleased,false);assert.equal(next.capacityReleased,false);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ('+commercialCapacityRows+')').get().n,1);
  const conflict=await f.settle({...f.good,total_amount:'0.05'});assert.equal(conflict.state,'conflicting_cdr_review');
  assert.equal(f.hold().charged_seconds,60);
 }finally{f.close()}
});
test('School CDR fails closed on missing terminal evidence, wrong historical identity or foreign tenant',async()=>{
 for(const mode of ['unsigned','missing-request','destination','manifest','foreign','too-early','unknown']){
  const f=await industryCdrFixture();try{
   let overrides={};
   if(mode==='unsigned')f.c.db.prepare('UPDATE scripted_phone_pilots SET hangup_at=NULL WHERE id=?').run(session);
   else if(mode==='missing-request')f.c.db.prepare('UPDATE scripted_phone_pilots SET provider_request_id=NULL WHERE id=?').run(session);
   else if(mode==='destination')f.c.db.prepare("UPDATE scripted_phone_pilots SET destination='+919000000099' WHERE id=?").run(session);
   else if(mode==='manifest')f.c.db.prepare("UPDATE scripted_phone_pilots SET survey_json=json_set(survey_json,'$.industryVoice.manifestSha256',?) WHERE id=?").run('0'.repeat(64),session);
   else if(mode==='foreign')overrides={tenantId:'99999999-9999-4999-8999-999999999999'};
   else if(mode==='too-early')overrides={now:f.hangup+1000};
   else if(mode==='unknown')f.c.db.prepare("UPDATE scripted_phone_pilots SET phase='unknown' WHERE id=?").run(session);
   const r=await f.settle(f.good,overrides);
   assert.equal(r.state,'terminal_evidence_unavailable',mode+': '+JSON.stringify(r));assert.equal(f.reads(),0);
   assert.equal(f.hold().state,'held');assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM verified_industry_call_costs').get().n,0);
  }finally{f.close()}
 }
});
test('School CDR rejects provider identity mismatch and preserves holds for unsupported pulses and over-reserve evidence',async()=>{
 for(const mode of ['mismatch','pulse','overreserve']){
  const f=await industryCdrFixture();try{
   const cdr=mode==='mismatch'?{...f.good,to_number:'919000000099'}:mode==='pulse'?{...f.good,billed_duration:61}:{...f.good,billed_duration:210};
   const r=await f.settle(cdr);
   assert.equal(r.state,mode==='mismatch'?'provider_cdr_unverified':mode==='pulse'?'billing_pulse_review':'over_reserve_review',JSON.stringify(r));
   assert.equal(f.hold().state,'held');
   assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM verified_industry_call_costs').get().n,mode==='mismatch'?0:1);
  }finally{f.close()}
 }
});

test('settled industry closure is atomic and replay-safe; only the exact closed slot disappears',async()=>{
 const f=await industryCdrFixture();try{
  const close=(overrides={})=>closeSettledIndustryCapacity(f.env,{tenantId:tid,jobId:f.id,now:f.hangup+180000,...overrides});
  assert.equal((await close()).state,'terminal_receipt_unavailable');
  assert.equal(f.reads(),0);
  const occupied=()=>f.r.db.prepare('SELECT COUNT(*) AS n FROM ('+commercialCapacityRows+')').get().n;
  assert.equal(occupied(),1);
  assert.equal((await f.settle()).state,'settled');
  assert.equal(occupied(),1,'settlement alone must not drop a slot');
  const {readAllCallingReport}=await import('../src/operations-report-routes.mjs');
  const report=()=>readAllCallingReport(f.env.CRM_DB,tid,{queued:0,reserved:0,submitted:0,completed:0,failed:0,blocked:0,unknown:0});
  assert.equal((await report()).byEngine.school.receiptPending,1);
  const closed=await Promise.all([close(),close()]);
  assert.ok(closed.every(x=>x.state==='closed'&&x.capacityReleased&&!x.clientCreditsDebited),JSON.stringify(closed));
  assert.equal(closed.filter(x=>!x.replayed).length,1);
  assert.equal((await report()).byEngine.school.settled,1);assert.equal((await report()).byEngine.school.receiptPending,0);
  assert.equal(f.reads(),1,'closure makes no provider GET');
  assert.equal(occupied(),0);
  assert.equal(f.hold().charged_seconds,60);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_terminal_closures').get().n,1);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM crm_audit_events WHERE action='industry.capacity_closed'").get().n,1);
  assert.throws(()=>f.r.db.prepare('UPDATE industry_terminal_closures SET billed_seconds=90').run(),/immutable/);
  assert.throws(()=>f.r.db.prepare('DELETE FROM industry_terminal_closures').run(),/immutable/);
  assert.equal((await f.claim()).state,'release_unavailable');
  assert.equal((await f.queue('/cancel',{tenantId:tid,jobId:f.id,reason:'Synthetic terminal cancellation'},client,'POST')).status,409);
  const out=await (await f.queue('',{tenantId:tid},client,'GET',f.hangup+180000)).json();
  assert.equal(out.jobs[0].terminalState,'settled');assert.equal(out.jobs[0].capacityReleased,true);
  assert.equal(out.jobs[0].current,false);assert.equal(out.dispatchReady,false);
  // The real property scheduler uses the same occupancy and overlap SQL.
  // This is a mocked, fictional carrier POST, not a live call.
  let posts=0;
  const r=await runScriptedCampaignCron(f.env,{now:f.hangup+180000,apiFetch:async(url,opts)=>{
   assert.equal(opts.method,'POST');assert.equal(opts.redirect,'manual');posts++;
   return Response.json({request_uuid:'synthetic-property-after-industry-closure'},{status:202});
  },settings:{maxConcurrent:1,maxPerCompany:1,queryBudget:950}});
  assert.equal(r.dialed,1,JSON.stringify(r));assert.equal(posts,1);
  assert.equal(occupied(),1,'the new property call now owns the shared slot');
 }finally{f.close()}
});
test('unsettled, conflicting or unsigned industry evidence never releases capacity',async()=>{
 for(const mode of ['overreserve','pulse','foreign','unsigned','wrong-hold','not-settled']){
  const f=await industryCdrFixture();try{
   const close=(overrides={})=>closeSettledIndustryCapacity(f.env,{tenantId:tid,jobId:f.id,now:f.hangup+180000,...overrides});
   if(mode==='overreserve')assert.equal((await f.settle({...f.good,billed_duration:210})).state,'over_reserve_review');
   else if(mode==='pulse')assert.equal((await f.settle({...f.good,billed_duration:61})).state,'billing_pulse_review');
   else if(mode==='not-settled'){
    // A valid immutable observation is not proof the Control hold closed.
    f.r.db.prepare('INSERT INTO verified_industry_call_costs(tenant_id,job_id,session_id,provider_request_id,provider_call_uuid,reported_amount,billed_seconds,call_seconds,hangup_at,verified_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
     .run(tid,f.id,session,request,call,f.good.total_amount,60,40,f.hangup,iso(f.hangup+120000));
   }else if(mode==='wrong-hold'){
    f.r.db.prepare('INSERT INTO verified_industry_call_costs(tenant_id,job_id,session_id,provider_request_id,provider_call_uuid,reported_amount,billed_seconds,call_seconds,hangup_at,verified_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
     .run(tid,f.id,session,request,call,f.good.total_amount,60,40,f.hangup,iso(f.hangup+120000));
    f.c.db.prepare("UPDATE tenant_minute_holds SET state='settled',charged_seconds=60,evidence_ref='wrong-evidence',closed_at=? WHERE tenant_id=? AND job_id=?").run(iso(f.hangup+120000),tid,f.id);
   }else{
    assert.equal((await f.settle()).state,'settled');
    if(mode==='unsigned')f.c.db.prepare('UPDATE scripted_phone_pilots SET hangup_at=NULL WHERE id=?').run(session);
   }
   const r=await close(mode==='foreign'?{tenantId:'99999999-9999-4999-8999-999999999999'}:{});
   assert.equal(r.capacityReleased,false,mode+': '+JSON.stringify(r));
   assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_terminal_closures').get().n,0);
   assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ('+commercialCapacityRows+')').get().n,1);
  }finally{f.close()}
 }
});
test('terminal closure SQL independently rejects missing or mismatched immutable CDR receipt',async()=>{
 const f=await industryCdrFixture();try{
  const insert=(seconds=60)=>f.r.db.prepare('INSERT INTO industry_terminal_closures(tenant_id,job_id,session_id,provider_call_uuid,hangup_at,billed_seconds,settled_at,closed_at) VALUES(?,?,?,?,?,?,?,?)')
   .run(tid,f.id,session,call,f.hangup,seconds,iso(f.hangup+120000),iso(f.hangup+180000));
  assert.throws(()=>insert(),/invalid industry terminal evidence|FOREIGN KEY/);
  assert.equal((await f.settle()).state,'settled');
  assert.throws(()=>insert(90),/invalid industry terminal evidence/);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_terminal_closures').get().n,0);
 }finally{f.close()}
});

async function releasedDispatchFixture(){
 const f=await admissionFixture();try{
  Object.assign(f.env,{AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED:'enabled',AR3D_AUTO_CDR_SETTLEMENT:'approved'});
  const id=f.prepared.id,body={tenantId:tid,campaignId:f.scope.campaignId,jobIds:[id],manifestSha256:f.data.manifestSha256,maxSeconds:180,expiresAt:iso(now+1800000),approvalReference:'Fictional explicit School carrier approval',acknowledgeDialing:true};
  const release=(d=body,user=admin)=>handleIndustryDispatchRelease(req('/v1/human/industry-dispatch-release',d),f.env,user,{now});
  const read=()=>f.r.db.prepare('SELECT * FROM industry_dispatch_releases WHERE tenant_id=? AND job_id=?').get(tid,id);
  const hold=()=>f.c.db.prepare('SELECT * FROM tenant_minute_holds WHERE tenant_id=? AND job_id=?').get(tid,id);
  const dispatch=(fetcher=none,ts=now+10000)=>dispatchFundedIndustryJob(f.env,{tenantId:tid,jobId:id,now:ts,fetcher});
  const recover=(ts=now+400000,fetcher=none)=>reconcileIndustryDispatch(f.env,{tenantId:tid,jobId:id,now:ts,fetcher});
  return {...f,id,body,release,read,hold,dispatch,recover};
 }catch(e){f.close();throw e}
}
const schoolCdr=(f,sessionId)=>async(url,opts)=>{
 assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
 const caller=f.c.db.prepare('SELECT caller FROM scripted_phone_pilots WHERE id=?').get(sessionId)?.caller;
 assert.ok(caller,'School session caller must be present for CDR verification');
 return Response.json({call_uuid:call,call_direction:'outbound',
  from_number:caller.startsWith('+')?caller.slice(1):caller,to_number:'919000000001',
  billed_duration:60,call_duration:40,total_amount:'0.01234'});
};
test('explicit batch release creates funding and one-use dialing permission atomically; request itself never calls',async()=>{
 const f=await releasedDispatchFixture();try{
  assert.equal((await f.release(f.body,client)).status,403);
  assert.equal((await f.release({...f.body,acknowledgeDialing:false})).status,400);
  assert.equal((await f.release({...f.body,jobIds:[f.id,'99999999-9999-4999-8999-999999999999']})).status,409);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_funded_admissions').get().n,0);
  const r=await f.release();assert.equal(r.status,201,await r.clone().text());
  assert.equal(f.read().state,'authorized');assert.equal(f.hold(),undefined);
  assert.equal((await f.release()).status,409);
  assert.throws(()=>f.r.db.prepare("UPDATE industry_dispatch_releases SET state='posting'").run(),/immutable/);
  assert.throws(()=>f.r.db.prepare('DELETE FROM industry_dispatch_releases').run(),/immutable/);
  assert.equal((await f.dispatch()).state,'release_unavailable');
  f.env.AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED='disabled';
  assert.equal((await f.dispatch()).state,'dispatch_disabled_or_outside_hours');
 }finally{f.close()}
});
test('integrated School workflow claims funds, submits once, accepts signed hangup, settles and exposes tenant result',async()=>{
 const f=await releasedDispatchFixture();try{
  assert.equal((await f.release()).status,201);
  const fund=await runIndustrySchoolTick(f.env,{now:now+1000,lane:'fund',apiFetch:none,maxQueries:40});
  assert.equal(fund?.state,'funded',JSON.stringify(fund));assert.ok(fund.queriesUsed<=40);
  assert.equal(f.hold().state,'held');
  let posts=0;
  const provider=async(url,opts)=>{
   posts++;assert.equal(opts.method,'POST');assert.equal(opts.redirect,'manual');
   const body=JSON.parse(opts.body);assert.equal(body.to,f.scope.destination);assert.equal(body.time_limit,180);
   assert.equal(f.read().state,'posting');assert.ok(body.answer_url.includes(f.read().session_id));
   return Response.json({request_uuid:request},{status:202});
  };
  const outcomes=await Promise.all([f.dispatch(provider),f.dispatch(provider)]);
  assert.equal(outcomes.filter(x=>x.state==='submitted').length,1,JSON.stringify(outcomes));assert.equal(posts,1);
  const id=f.read().session_id,created=Date.parse(f.c.db.prepare('SELECT created_at FROM scripted_phone_pilots WHERE id=?').get(id).created_at);
  const answer=await route(f,signed(f,'answer',{},id),none,created+1000);assert.match(await answer.text(),/GetDigits/);
  const ended=await route(f,signed(f,'hangup',{Duration:'40'},id),none,created+40000);assert.equal(ended.status,204);
  const closed=await f.recover(created+120000,schoolCdr(f,id));assert.equal(closed.state,'closed',JSON.stringify(closed));
  assert.equal(f.hold().charged_seconds,60);assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ('+commercialCapacityRows+')').get().n,0);
  const path='/v1/human/industry-results/'+f.id;
  const response=await handleIndustryResult(req(path,{tenantId:tid},'GET'),f.env,client,{now:created+120000});
  assert.equal(response.status,200,await response.clone().text());const result=await response.json();assert.equal(result.chargedSeconds,60);
  assert.equal(result.crmMutated,false);assert.ok(!JSON.stringify(result).includes(f.scope.destination));
  const foreign=await handleIndustryResult(req(path,{tenantId:'99999999-9999-4999-8999-999999999999'},'GET'),f.env,client,{now:created+120000});
  assert.equal(foreign.status,403);
  assert.equal((await f.dispatch(provider)).state,'release_unavailable');assert.equal(posts,1);
 }finally{f.close()}
});
test('funding-only permission remains non-dialable; lost carrier response never retries; signed callback recovers the request',async()=>{
 const f=await releasedDispatchFixture();try{
  assert.equal((await f.authorize()).status,201);assert.equal((await f.claim()).state,'funded');
  assert.equal((await f.dispatch()).state,'release_unavailable');
  const release=await f.release();assert.equal(release.status,201,await release.clone().text());
  let posts=0;
  const outcome=await f.dispatch(async()=>{posts++;throw Error('fictional lost carrier response')});
  assert.equal(outcome.state,'locked');assert.equal(posts,1);assert.equal(f.read().state,'unknown');assert.equal(f.hold().state,'held');
  assert.equal((await f.dispatch(async()=>{posts++;throw Error()})).state,'release_unavailable');assert.equal(posts,1);
  const id=f.read().session_id,created=Date.parse(f.c.db.prepare('SELECT created_at FROM scripted_phone_pilots WHERE id=?').get(id).created_at);
  await route(f,signed(f,'hangup',{To:'919000000099'},id),none,created+40000);
  assert.equal(f.c.db.prepare('SELECT provider_request_id FROM scripted_phone_pilots WHERE id=?').get(id).provider_request_id,null);
  const hang=await route(f,signed(f,'hangup',{Duration:'40'},id),none,created+40000);assert.equal(hang.status,204);
  assert.equal(f.c.db.prepare('SELECT provider_request_id FROM scripted_phone_pilots WHERE id=?').get(id).provider_request_id,request);
  assert.equal((await f.recover(created+120000,schoolCdr(f,id))).state,'closed');
 }finally{f.close()}
});
test('expired or rejected authorization releases only proven unused reserve; consent and emergency pause prevent POST',async()=>{
 for(const mode of ['expired','rejected','optout','pause']){
  const f=await releasedDispatchFixture();try{
   assert.equal((await f.release()).status,201);assert.equal((await f.claim()).state,'funded');
   let posts=0;
   if(mode==='expired'){
    assert.equal((await f.recover(now+1800001)).state,'not_submitted');
   }else{
    if(mode==='optout')f.r.db.prepare("UPDATE leads SET consent_status='denied',dnd_status='blocked' WHERE tenant_id=? AND id=?").run(tid,lead);
    if(mode==='pause')f.c.db.prepare("INSERT INTO calling_dispatch_pause_events(revision,paused,reason,actor,created_at) VALUES(1,1,'Synthetic pause','admin',?)").run(at);
    const r=await f.dispatch(async()=>{posts++;return Response.json({error:'synthetic rejection'},{status:400})});
    if(mode==='rejected')assert.equal(r.state,'not_submitted',JSON.stringify(r));
    else{assert.equal(posts,0);assert.equal(f.hold().state,'held');assert.equal((await f.recover(now+1800001)).state,'not_submitted')}
   }
   assert.equal(f.hold().state,'released');assert.equal(f.hold().charged_seconds,0);
   assert.equal(f.read().state,'not_submitted');assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ('+commercialCapacityRows+')').get().n,0);
   assert.equal(posts,mode==='rejected'?1:0);
  }finally{f.close()}
 }
});
test('a signed early answer before the carrier HTTP response binds only the exact managed posting session',async()=>{
 const f=await releasedDispatchFixture();try{
  assert.equal((await f.release()).status,201);assert.equal((await f.claim()).state,'funded');
  let n=0;
  const outcome=await f.dispatch(async()=>{
   n++;const d=f.read();assert.equal(d.state,'posting');
   const ts=Date.parse(f.c.db.prepare('SELECT created_at FROM scripted_phone_pilots WHERE id=?').get(d.session_id).created_at)+1000;
   const r=await route(f,signed(f,'answer',{},d.session_id),none,ts);
   assert.match(await r.text(),/GetDigits/);
   return Response.json({request_uuid:request},{status:202});
  });
  assert.equal(outcome.state,'submitted',JSON.stringify(outcome));assert.equal(n,1);
  const s=f.c.db.prepare('SELECT * FROM scripted_phone_pilots WHERE id=?').get(f.read().session_id);
  assert.equal(s.provider_request_id,request);assert.equal(s.provider_call_id,call);assert.equal(s.phase,'consent');
 }finally{f.close()}
});

test('School feature defaults available without bypassing independent approvals, readiness or per-job authorization',async()=>{
 const f=await releasedDispatchFixture();try{
  delete f.env.AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED;
  assert.equal(industryDispatchEnabled(f.env),true);
  const status=await inspectSchoolDispatchReadiness(f.env,{now});assert.equal(status.ready,true,JSON.stringify(status));
  delete f.env.CALLING_CONSENT_SERVICE;delete f.env.CALLING_DND_SERVICE;
  const crm=f.env.CRM_DB;delete f.env.CRM_DB;
  const noCrm=await inspectSchoolDispatchReadiness(f.env,{now});
  assert.equal(noCrm.ready,false);assert.ok(noCrm.blockers.includes('first_party_calling_database_required'));
  f.env.CRM_DB=crm;
  const control=f.env.CONTROL_DB;delete f.env.CONTROL_DB;
  const noSuppression=await inspectSchoolDispatchReadiness(f.env,{now});
  assert.equal(noSuppression.ready,false);assert.ok(noSuppression.blockers.includes('first_party_calling_database_required'));
  f.env.CONTROL_DB=control;
  const queue=await (await f.queue()).json();assert.equal(queue.dispatchEnabled,true);assert.equal(queue.dispatchReadiness.ready,true);
  assert.equal((await f.dispatch()).state,'release_unavailable');
  assert.equal((await f.authorize()).status,201);
  assert.equal((await f.dispatch()).state,'release_unavailable');assert.equal(f.hold(),undefined);
  const key='AR3D_CAMPAIGN_SARVAM_DISCLOSURE',old=f.env[key];delete f.env[key];
  assert.equal(industryDispatchEnabled(f.env),false);assert.equal((await f.release()).status,409);
  assert.ok((await inspectSchoolDispatchReadiness(f.env,{now})).blockers.includes('sarvam_disclosure_approval_required'));
  f.env[key]=old;f.env.AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED='disabled';
  assert.equal(industryDispatchEnabled(f.env),false);assert.equal((await f.release()).status,409);
  f.env.AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED='enabled';
  f.c.db.prepare("INSERT INTO calling_dispatch_pause_events(revision,paused,reason,actor,created_at) VALUES(1,1,'Synthetic pause','admin',?)").run(at);
  const blocked=await inspectSchoolDispatchReadiness(f.env,{now});
  assert.equal(blocked.available,true);assert.equal(blocked.ready,false);assert.ok(blocked.blockers.includes('emergency_pause_active'));
  const denied=await f.release();assert.equal(denied.status,409);assert.ok((await denied.json()).blockers.includes('emergency_pause_active'));
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_dispatch_releases').get().n,0);
  assert.equal(f.hold(),undefined);
 }finally{f.close()}
});

function clientSession(f,id='client',hash=null,createdAt=at,expires=now+86400000){
 // Each synthetic login has an independent token; never reuse the seeded reviewer token.
 hash=hash??(crypto.randomUUID()+crypto.randomUUID()).replaceAll('-','');
 f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(hash,id,createdAt,expires);
 return {id,globalRole:'user',token_hash:hash};
}
test('active client admin can queue exact reviewed School jobs and complete funded dispatch without a second admin release',async()=>{
 const f=await releasedDispatchFixture();try{
  const actor=clientSession(f),viewer=clientSession(f,'viewer');
  assert.equal((await f.release(f.body,viewer)).status,403);
  assert.equal((await f.release({...f.body,tenantId:'99999999-9999-4999-8999-999999999999'},actor)).status,403);
  assert.equal((await f.release({...f.body,jobIds:[f.id,'99999999-9999-4999-8999-999999999999']},actor)).status,409);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_funded_admissions').get().n,0);
  const response=await f.release(f.body,actor);assert.equal(response.status,201,await response.clone().text());
  assert.equal(f.read().approved_by,'client');assert.equal(f.hold(),undefined);
  assert.equal(f.r.db.prepare('SELECT approved_by FROM industry_funded_admissions').get().approved_by,'client');
  assert.equal((await f.release(f.body,actor)).status,409);
  const fund=await runIndustrySchoolTick(f.env,{now:now+1000,lane:'fund',apiFetch:none,maxQueries:40});
  assert.equal(fund?.state,'funded',JSON.stringify(fund));assert.equal(f.hold().state,'held');
  let posts=0;
  const dial=await f.dispatch(async(url,opts)=>{posts++;assert.equal(opts.method,'POST');assert.equal(f.read().state,'posting');return Response.json({request_uuid:request},{status:202})});
  assert.equal(dial.state,'submitted',JSON.stringify(dial));assert.equal(posts,1);
  const id=f.read().session_id,sessionRow=f.c.db.prepare('SELECT * FROM scripted_phone_pilots WHERE id=?').get(id),created=Date.parse(sessionRow.created_at);
  assert.equal(sessionRow.actor_id,'client');
  const answer=await route(f,signed(f,'answer',{},id),none,created+1000);assert.match(await answer.text(),/GetDigits/);
  const consent=await route(f,signed(f,'consent',{Digits:'1'},id),none,created+2000);
  const xml=await consent.text();assert.match(xml,/playBeep="false"/);assert.doesNotMatch(xml,/playBeep="true"/);
  // Removal of an actor must not prevent settlement of an already placed call.
  f.c.db.prepare("UPDATE tenant_memberships SET status='disabled' WHERE tenant_id=? AND user_id='client'").run(tid);
  const ended=await route(f,signed(f,'hangup',{Duration:'40'},id),none,created+40000);assert.equal(ended.status,204);
  const closed=await f.recover(created+120000,schoolCdr(f,id));assert.equal(closed.state,'closed',JSON.stringify(closed));
  assert.equal(f.hold().charged_seconds,60);assert.equal(posts,1);
 }finally{f.close()}
});
test('client session expiry, revocation, disabled membership, viewer or newly enrolled MFA deny batch authorization',async()=>{
 for(const mode of ['expired','revoked','disabled','viewer','account_disabled','mfa','trial']){
  const f=await releasedDispatchFixture();try{
   const actor=clientSession(f,'client',null,at,mode==='expired'?now-1:now+86400000);
   if(mode==='revoked')f.c.db.prepare('UPDATE human_sessions SET revoked_at=? WHERE token_hash=?').run(at,actor.token_hash);
   if(mode==='disabled')f.c.db.prepare("UPDATE tenant_memberships SET status='disabled' WHERE tenant_id=? AND user_id='client'").run(tid);
   if(mode==='viewer')f.c.db.prepare("UPDATE tenant_memberships SET role='viewer' WHERE tenant_id=? AND user_id='client'").run(tid);
   if(mode==='account_disabled')f.c.db.prepare("UPDATE human_users SET status='disabled' WHERE id='client'").run();
   if(mode==='mfa')f.c.db.prepare('INSERT INTO human_mfa_settings(user_id,secret_ciphertext,secret_iv,enabled_at,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('client','c'.repeat(72),'i'.repeat(24),iso(now+1),at,at);
   if(mode==='trial')f.c.db.prepare("UPDATE tenants SET status='trial' WHERE id=?").run(tid);
   const response=await f.release(f.body,actor);assert.equal(response.status,403,mode+': '+await response.clone().text());
   assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_dispatch_releases').get().n,0);
   assert.equal(f.hold(),undefined);
  }finally{f.close()}
 }
});
test('loss of client calling authority before funding prevents reservation; after funding closes only a proven unused hold',async()=>{
 for(const stage of ['before_fund','after_fund']){
  const f=await releasedDispatchFixture();try{
   const actor=clientSession(f);assert.equal((await f.release(f.body,actor)).status,201);
   if(stage==='after_fund')assert.equal((await f.claim()).state,'funded');
   f.c.db.prepare("UPDATE tenant_memberships SET status='disabled' WHERE tenant_id=? AND user_id='client'").run(tid);
   let posts=0;const carrier=async()=>{posts++;throw Error('must not submit')};
   if(stage==='before_fund'){
    const result=await runIndustrySchoolTick(f.env,{now:now+1000,lane:'fund',apiFetch:carrier,maxQueries:40});
    assert.equal(result?.state,'authorization_unavailable',JSON.stringify(result));
    assert.equal(f.hold(),undefined);
   }else{
    const result=await f.dispatch(carrier);
    assert.equal(result.state,'not_submitted',JSON.stringify(result));
    assert.equal(f.read().state,'not_submitted');assert.equal(f.hold().state,'released');
    assert.equal(f.hold().charged_seconds,0);
    assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ('+commercialCapacityRows+')').get().n,0);
   }
   assert.equal(posts,0);
  }finally{f.close()}
 }
});
