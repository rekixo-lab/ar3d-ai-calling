import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,at,now,admin,client,lead,configureScriptedCampaign} from './helpers/calling-fixture.mjs';
import {createHmac,randomUUID} from 'node:crypto';
import {handleBehaviorCallJobs} from '../src/ai-behavior-jobs-routes.mjs';
import {handleFirstPartyConsentAdmin} from '../src/first-party-consent-admin.mjs';
import {behaviorDispatchConfig,behaviorDispatchReadiness,fundBehaviorJob,dispatchBehaviorJob,recoverBehaviorJob,runBehaviorCallTick} from '../src/ai-behavior-dispatch.mjs';
import {enqueueBehaviorTick,handleBehaviorQueue,BEHAVIOR_TICK_QUEUE,prioritizeBehaviorRecovery} from '../src/ai-behavior-queue.mjs';
import {handleScriptedPhoneCallback,finishCampaignOptOut} from '../src/scripted-phone-pilot.mjs';
import {handleBehaviorStreamUpgrade} from '../src/ai-behavior-stream-host.mjs';
import {behaviorRealtimePolicy,realtimeDurationAllowed,realtimeConcurrencyLimit,behaviorCommunicationType,currentBehaviorPack,behaviorReviewDigest} from '../src/ai-behavior-jobs-common.mjs';
import {currentIndustryDispatchAuthorizer} from '../src/industry-dispatch-authority.mjs';
import {approvedCampaignPhone} from '../src/scripted-phone-pilot.mjs';
import {handleAiBehaviorRequest} from '../src/ai-behavior-routes.mjs';
import {handleAiBehaviorVoiceRequest,readApprovedBehaviorPack,readPinnedBehaviorPrompt} from '../src/ai-behavior-voice-routes.mjs';
import {behaviorVoicePlan,sarvamSpeechRequest,speechEstimateMicros} from '../src/ai-behavior-voice-plan.mjs';
import {telephonyAudioPreview,telephonyAudioFromWav} from '../src/ai-behavior-telephony-audio.mjs';
import {syncManualBalance,readManualBalances} from '../src/manual-provider-balances.mjs';
import {resolveFundingEnv,resolvedFunding} from '../src/provider-funding.mjs';
import {providerBudgetPosition,reserveBudgetedMinutes} from '../src/provider-cost-reservations.mjs';
import {reconcileProviderCost} from '../src/provider-cost-reconciliation.mjs';
import {inspectCustomEvidence} from '../scripts/inspect-custom-evidence.mjs';
const origin='https://app.example.invalid',other='77777777-7777-4777-8777-777777777777';
const reviewer={id:'reviewer',globalRole:'super_admin',token_hash:'b'.repeat(64)};
const bytes=new Uint8Array([0xff,0xfb,0x90,0x64,0,1,2,3,4,5,6,7]);
const config={schemaVersion:1,category:'Automobile',purpose:'Service reminder',name:'Fictional AI',mode:'announcement',language:'en',
 greeting:'Hello, I am the AI assistant.',information:'Our service center opens on Monday.',questions:[],faq:[],closing:'Thank you.',
 voice:{delivery:'hybrid',speaker:'default',style:'friendly',pace:0.95,pauseMs:450,bargeIn:true}};
function setup(f){
 f.c.db.prepare("INSERT INTO human_users(id,email,password_salt,password_hash,password_iterations,global_role,created_at,updated_at) VALUES(?,?,'salt','hash',200000,'super_admin',?,?)").run(reviewer.id,'reviewer@example.invalid',at,at);
 f.c.db.prepare('INSERT INTO human_mfa_settings(user_id,secret_ciphertext,secret_iv,enabled_at,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(reviewer.id,'c'.repeat(72),'i'.repeat(24),at,at,at);
 f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(reviewer.token_hash,reviewer.id,at,now+86400000);
 const objects=new Map();
 f.env.RECORDINGS={
  async put(key,data,opts){if(!objects.has(key))objects.set(key,{bytes:new Uint8Array(data),httpMetadata:opts.httpMetadata})},
  async get(key){const a=objects.get(key);return a?{body:new Response(a.bytes).body,size:a.bytes.length,httpMetadata:a.httpMetadata}:null},
  async head(key){const a=objects.get(key);return a?{size:a.bytes.length,httpMetadata:a.httpMetadata}:null}
 };
 return objects;
}
function req(path,method='GET',data,headers={}){
 return new Request(origin+path,{method,headers:{origin,'content-type':data instanceof Uint8Array?'audio/mpeg':'application/json',...headers},
 ...(method==='GET'?{}:{body:data instanceof Uint8Array?data:JSON.stringify(data)})});
}
async function expect(r,status){assert.equal(r.status,status,await r.clone().text());return r.json()}
async function create(f,c=config){
 return (await expect(await handleAiBehaviorRequest(req('/v1/human/ai-behaviors','POST',{tenantId:tid,config:c}),f.env,admin,{now}),201)).version;
}
function call(f,v,op='',method='GET',payload,user=admin,options={}){
 const t=options.tenantId||tid;
 return handleAiBehaviorVoiceRequest(req('/v1/human/ai-behavior-voice/'+v.id+'/'+v.revision+op+'?tenantId='+t+(options.ownerTest?'&ownerTest=1':''),method,payload,options.headers),f.env,user,
  {now:options.now??now,fetcher:options.fetcher??(async()=>assert.fail('unexpected provider request'))});
}
const reviewed=v=>({digest:v.digest,decision:'approved',reason:'Reviewed the complete static script.',acknowledge:true});
const listened=a=>({audioSha256:a.sha256,decision:'approved',reason:'Listened to exact fictional prompt.',acknowledgeListened:true});
async function sync(f,provider,balanceMicros,time=now){
 const before=await readManualBalances(f.c.wrap);
 assert.equal((await syncManualBalance(f.c.wrap,{provider,balanceMicros,expectedRevision:before[provider]?.sequence??0,id:crypto.randomUUID()},'admin',time)).ok,true);
}
async function balance(f){
 const env=await resolveFundingEnv(f.env),fund=resolvedFunding(env);
 return {config:fund.config,budget:await providerBudgetPosition(f.c.wrap,fund.config),globalCap:fund.globalCap};
}
const sarvam=s=>s.budget.accounts.find(a=>a.provider==='sarvam');
function quote(v,p){return {digest:v.digest,speechSha256:p.speechSha256,expectedMicros:p.estimatedMicros,confirm:'GENERATE_REVIEWED_STATIC_PROMPT_NO_CALLS'}}
test('AI behavior readiness uses first-party databases and does not require external consent or DND services',async()=>{
 const f=fixture();try{
  delete f.env.CALLING_CONSENT_SERVICE;delete f.env.CALLING_DND_SERVICE;
  const withoutExternal=await behaviorDispatchReadiness(f.env,{now});
  assert.equal(withoutExternal.ready,null);
  assert.notEqual(withoutExternal.reason,'consent_authority_service_required');
  assert.notEqual(withoutExternal.reason,'suppression_service_required');
  const control=f.env.CONTROL_DB;delete f.env.CONTROL_DB;
  const withoutSuppressionDb=await behaviorDispatchReadiness(f.env,{now});
  assert.equal(withoutSuppressionDb.ready,null);
  assert.equal(withoutSuppressionDb.reason,'first_party_calling_database_required');
  f.env.CONTROL_DB=control;
 }finally{f.close()}
});


test('AI Behavior uses 080 for service follow-ups, 1600 for BFSI notices and 140 for promotions',async()=>{
 const f=fixture();try{
  configureScriptedCampaign(f);
  delete f.env.AR3D_AI_BEHAVIOR_COMMUNICATION_TYPE;
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_NUMBER;
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_SERIES;
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_APPROVAL_REFERENCE;
  const serviceType=behaviorCommunicationType(f.env,'appointment_reminder');
  assert.equal(serviceType,'service');
  const service=await approvedCampaignPhone(f.env,{communicationType:serviceType});
  assert.equal(service.caller,f.env.AR3D_PLIVO_CALLER_NUMBER);
  assert.equal(service.serviceCallerSeries,'080');
  assert.equal(behaviorCommunicationType(f.env,'school_admission'),'service');
  assert.equal(behaviorCommunicationType(f.env,'property_information'),'service');
  assert.equal(behaviorCommunicationType(f.env,'internal_ai_test'),'service');
  assert.equal(behaviorCommunicationType(f.env,'banking_service_notice'),'bfsi_service');
  const bfsi=await approvedCampaignPhone(f.env,{communicationType:behaviorCommunicationType(f.env,'banking_service_notice')});
  assert.equal(bfsi.caller,'+911600123456');
  assert.equal(behaviorCommunicationType(f.env,'automobile_enquiry'),'promotional');
  const promo=await approvedCampaignPhone(f.env,{communicationType:behaviorCommunicationType(f.env,'automobile_enquiry')});
  assert.equal(promo.caller,'+911401234567');
 }finally{f.close()}
});

test('speech plan pins the same voice, typed replies, FAQs and system prompts; no customer data synthesis',async()=>{
 const q={field:'interest',text:'Interested?',type:'yes_no',choices:[],when:null,rules:[{equals:'no',reply:'Thank you for your time.',action:'end'}],retries:1,optional:false};
 const c={...config,mode:'conversational',language:'hi-en',questions:[q],faq:[{question:'Hours?',answer:'Ten to six.'}],voice:{...config.voice,prosodyVersion:1}};
 const p=await behaviorVoicePlan(c);
 assert.equal(p.voice.model,'bulbul:v4-flash');assert.equal(p.voice.speaker,'simran_enhi_customer');
 assert.equal(p.prompts[0].estimatedMicros,p.prompts[0].text.length*2360);
 assert.deepEqual(p.prompts.map(x=>x.id),['greeting','information','question_1','question_1_reply_1','faq_1','closing','system_optout','system_retry','system_unknown','system_more']);
 for(const prompt of p.prompts){const r=sarvamSpeechRequest(prompt,p.voice);assert.equal(r.speaker,p.voice.speaker);assert.equal(r.pace,0.95);assert.equal(r.temperature,0.72);assert.equal(r.output_audio_codec,'mp3');assert.equal(r.text,prompt.text)}
 const professional=await behaviorVoicePlan({...c,voice:{...c.voice,style:'professional'}});
 assert.equal(professional.voice.temperature,0.48);assert.notEqual(professional.prompts[0].speechSha256,p.prompts[0].speechSha256);
 const calm=await behaviorVoicePlan({...c,voice:{...c.voice,style:'calm'}});
 assert.equal(calm.voice.temperature,0.36);
 const legacy=await behaviorVoicePlan({...c,voice:{...config.voice}});
 assert.equal(legacy.voice.temperature,undefined);assert.equal(Object.hasOwn(sarvamSpeechRequest(legacy.prompts[0],legacy.voice),'temperature'),false);
 assert.notEqual(legacy.prompts[0].speechSha256,p.prompts[0].speechSha256);
 const old=await behaviorVoicePlan({...config,voice:{...config.voice,speaker:'shubh'}});
 assert.equal(old.voice.model,'bulbul:v3');assert.equal(old.prompts[0].estimatedMicros,config.greeting.length*3540);
 assert.notEqual(old.prompts[0].speechSha256,p.prompts[0].speechSha256);
 const blocked=await behaviorVoicePlan({...config,information:'Your account is {{account_number}}.'});
 assert.equal(blocked.prompts.find(x=>x.id==='information').estimatedMicros,null);
 assert.throws(()=>sarvamSpeechRequest(blocked.prompts.find(x=>x.id==='information'),blocked.voice),/invalid_behavior_tts_prompt/);
});
test('independent review gates private upload and exact playback, immutable assets and scope isolation',async()=>{
 const f=fixture();try{
  const objects=setup(f),v=await create(f);
  const status=await expect(await call(f,v),200);
  assert.equal(status.canReview,false);assert.equal(status.canPrepare,false);assert.equal(status.callable,false);
  assert.equal((await call(f,v,'','GET',undefined,client)).status,403);
  f.c.db.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?, 'other','Other client','starter','shared','active',?,?)").run(other,at,at);
  assert.equal((await call(f,v,'','GET',undefined,admin,{tenantId:other})).status,404);
  const upload='/prompts/greeting/upload',h={headers:{'x-behavior-digest':v.digest}};
  assert.equal((await call(f,v,upload,'POST',bytes,admin,h)).status,409);
  assert.equal((await call(f,v,'/review','POST',reviewed(v))).status,403);
  assert.equal((await expect(await call(f,v,'/review','POST',reviewed(v),reviewer),201)).canPrepare,true);
  assert.equal((await call(f,v,upload,'POST',new Uint8Array([1,2,3,4]),admin,h)).status,400);
  assert.equal((await call(f,v,upload,'POST',bytes)).status,400);
  const prepared=await expect(await call(f,v,upload,'POST',bytes,admin,h),201);
  const a=prepared.prompts[0].asset;
  assert.equal(a.state,'ready');assert.equal(a.source,'uploaded');assert.equal(a.estimatedMicros,0);
  assert.equal(objects.size,1);assert.equal((await call(f,v,upload,'POST',bytes,admin,h)).status,409);
  const audio=await call(f,v,'/prompts/greeting/audio');
  assert.equal(audio.status,200);assert.equal(audio.headers.get('content-type'),'audio/mpeg');
  assert.deepEqual(new Uint8Array(await audio.arrayBuffer()),bytes);
  assert.equal((await call(f,v,'/prompts/greeting/audio','GET',undefined,admin,{tenantId:other})).status,404);
  assert.equal((await call(f,v,'/prompts/greeting/review','POST',listened(a))).status,403);
  const approved=await expect(await call(f,v,'/prompts/greeting/review','POST',listened(a),reviewer),200);
  assert.equal(approved.approvedPrompts,1);assert.equal(approved.allAudioReviewed,false);
  assert.throws(()=>f.c.db.prepare("UPDATE ai_behavior_audio_assets SET reserved_micros=1").run(),/immutable/);
  assert.throws(()=>f.c.db.prepare("DELETE FROM ai_behavior_reviews").run(),/immutable/);
  const stored=objects.values().next().value;stored.bytes[6]^=255;
  assert.equal((await call(f,v,'/prompts/greeting/audio')).status,503);
  const rev2=(await expect(await handleAiBehaviorRequest(req('/v1/human/ai-behaviors/'+v.id,'PATCH',{tenantId:tid,baseRevision:1,config}),f.env,admin,{now}),200)).version;
  assert.equal((await expect(await call(f,rev2),200)).review,null);
  assert.equal((await expect(await call(f,v),200)).isLatest,false);
  assert.equal((await call(f,v,'/prompts/information/upload','POST',bytes,admin,h)).status,409);
 }finally{f.close()}
});
test('one reviewed TTS request reserves the shared Sarvam wallet and prevents stale concurrent call reservation',async()=>{
 const f=fixture();try{
  setup(f);Object.assign(f.env,{SARVAM_API_KEY:'synthetic-key',AR3D_CAMPAIGN_SARVAM_DISCLOSURE:'approved'});
  const v=await create(f);
  const reviewedStatus=await expect(await call(f,v,'/review','POST',reviewed(v),reviewer),201);
  const p=reviewedStatus.prompts[0],cost=p.estimatedMicros;
  assert.equal((await call(f,v,'/prompts/greeting/generate','POST',quote(v,p))).status,409);
  await sync(f,'plivo',224200);await sync(f,'sarvam',306800+cost-1);
  f.c.db.prepare("INSERT INTO tenant_minute_ledger(id,tenant_id,kind,delta_seconds,previous_seconds,balance_seconds,actor,reason,created_at) VALUES('voice-test-credit',?,'allocation',6000,0,6000,'admin','Synthetic credit',?)").run(tid,at);
  const before=await balance(f);assert.equal(before.budget.remainingSeconds,30);
  let count=0;
  const fetcher=async(url,opts)=>{
   count++;assert.equal(url,'https://api.sarvam.ai/text-to-speech/stream');
   const body=JSON.parse(opts.body);assert.equal(body.model,'bulbul:v4-flash');assert.equal(body.speaker,'simran_en_customer');assert.equal(body.text,p.text);assert.equal(body.pace,.95);
   const current=await balance(f);assert.equal(sarvam(current).heldMicros,cost);
   assert.equal((await reserveBudgetedMinutes(f.c.wrap,{tenantId:tid,job:crypto.randomUUID(),maxSeconds:30,now,globalCap:before.globalCap,config:before.config})).ok,false);
   return new Response(bytes,{headers:{'content-type':'audio/mpeg'}});
  };
  const generated=await expect(await call(f,v,'/prompts/greeting/generate','POST',quote(v,p),admin,{fetcher}),201);
  assert.equal(count,1);assert.equal(generated.prompts[0].asset.source,'generated');assert.equal(generated.prompts[0].asset.state,'ready');
  assert.equal((await call(f,v,'/prompts/greeting/generate','POST',quote(v,p),admin,{fetcher})).status,409);assert.equal(count,1);
  const after=await balance(f);assert.equal(sarvam(after).usedMicros,cost);assert.equal(sarvam(after).heldMicros,0);assert.equal(after.budget.remainingSeconds,0);
  // A newer balance after successful posting replaces, rather than adds, the old liability.
  await sync(f,'sarvam',306800,now+120000);
  const synced=await balance(f);assert.equal(sarvam(synced).committedMicros,0);assert.equal(synced.budget.remainingSeconds,30);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,0);
 }finally{f.close()}
});
test('insufficient balance and stale quotes make no paid request; uncertain TTS remains reserved after balance sync',async()=>{
 const f=fixture();try{
  setup(f);Object.assign(f.env,{SARVAM_API_KEY:'synthetic-key',AR3D_CAMPAIGN_SARVAM_DISCLOSURE:'approved'});
  const v=await create(f),st=await expect(await call(f,v,'/review','POST',reviewed(v),reviewer),201),p=st.prompts[0],cost=p.estimatedMicros;
  await sync(f,'plivo',224200);await sync(f,'sarvam',cost-1);
  const op='/prompts/greeting/generate';
  assert.equal((await call(f,v,op,'POST',quote(v,p))).status,409);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_audio_assets').get().n,0);
  await sync(f,'sarvam',1000000,now+1000);
  assert.equal((await call(f,v,op,'POST',{...quote(v,p),expectedMicros:cost+1})).status,400);
  let requests=0;
  const failed=await call(f,v,op,'POST',quote(v,p),admin,{now:now+2000,fetcher:async()=>{requests++;return new Response('payment required',{status:402})}});
  assert.equal(failed.status,503);assert.equal(requests,1);
  assert.equal(f.c.db.prepare("SELECT state FROM ai_behavior_audio_assets").get().state,'failed');
  assert.equal(sarvam(await balance(f)).heldMicros,cost);
  await sync(f,'sarvam',1000000,now+120000);
  assert.equal(sarvam(await balance(f)).heldMicros,cost);
  assert.equal((await call(f,v,op,'POST',quote(v,p))).status,409);
 }finally{f.close()}
});

test('approved behavior package is complete, tenant scoped, digest pinned and playable across later draft edits',async()=>{
 const f=fixture();try{
  const objects=setup(f),v=await create(f);
  const st=await expect(await call(f,v,'/review','POST',reviewed(v),reviewer),201);
  const scope={tenantId:tid,agentId:v.id,revision:v.revision};
  await assert.rejects(readApprovedBehaviorPack(f.env,scope),/behavior_pack_audio_incomplete/);
  for(const p of st.prompts){
   const a=await expect(await call(f,v,'/prompts/'+p.id+'/upload','POST',bytes,admin,{headers:{'x-behavior-digest':v.digest}}),201);
   const asset=a.prompts.find(x=>x.id===p.id).asset;
   await expect(await call(f,v,'/prompts/'+p.id+'/review','POST',listened(asset),reviewer),200);
  }
  const pack=await readApprovedBehaviorPack(f.env,scope);
  assert.equal(pack.callable,false);assert.equal(pack.manifest.entries.length,st.prompts.length);
  const pin={...scope,configDigest:v.digest,manifestDigest:pack.manifestSha256};
  assert.deepEqual(await readPinnedBehaviorPrompt(f.env,pin,'greeting'),bytes);
  await assert.rejects(readPinnedBehaviorPrompt(f.env,{...pin,manifestDigest:'0'.repeat(64)},'greeting'),/behavior_pack_digest_changed/);
  await assert.rejects(readApprovedBehaviorPack(f.env,{...scope,tenantId:other}),/behavior_pack_tenant_unavailable/);
  await expect(await handleAiBehaviorRequest(req('/v1/human/ai-behaviors/'+v.id,'PATCH',{tenantId:tid,baseRevision:1,config}),f.env,admin,{now}),200);
  await assert.rejects(readApprovedBehaviorPack(f.env,scope),/behavior_pack_version_changed/);
  assert.deepEqual(await readPinnedBehaviorPrompt(f.env,pin,'greeting'),bytes);
  const obj=[...objects.entries()].find(([key])=>key.includes('/greeting/'))[1];
  obj.bytes[6]^=255;
  await assert.rejects(readPinnedBehaviorPrompt(f.env,pin,'greeting'),/behavior_audio_integrity/);
 }finally{f.close()}
});

const clientActor={...client,token_hash:'d'.repeat(64)};
function setupCallFixture(f){
 configureScriptedCampaign(f);const objects=setup(f);
 f.r.db.prepare(`INSERT INTO lead_consent_claims
  (tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,evidence_reference,captured_at,
   expires_at,source_name,source_reference,submitted_by,submitted_at,review_status,reviewed_by,reviewed_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  .run(tid,randomUUID(),lead,'+919000000001','yes','explicit','automobile_enquiry','signed_form',
   'fictional-consent-ref',new Date(now-3600000).toISOString(),new Date(now+86400000).toISOString(),
   'Synthetic signed form','behavior-form-001','client',at,'approved','admin',at);
 f.env.AR3D_AUTO_CDR_SETTLEMENT='approved';
 f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(clientActor.token_hash,clientActor.id,at,now+86400000);
 return objects;
}
const question=(field,text,type='text',extra={})=>({field,text,type,choices:[],when:null,rules:[],retries:1,optional:false,...extra});
const interactiveConfig={...config,mode:'conditional',language:'hi-en',information:'',voice:{...config.voice,consentCompany:'Demo'},questions:[
 question('interest','Interested in a test drive?','yes_no',{rules:[{equals:'no',reply:'Understood.',action:'not_interested'}]}),
 question('model','Which model is convenient?','text',{when:{field:'interest',equals:'yes'},rules:[{equals:'Model A',reply:'Thank you for your interest.',action:'callback'}]})
]};
async function approvePack(f,c=interactiveConfig){
 const v=await create(f,c),s=await expect(await call(f,v,'/review','POST',reviewed(v),reviewer),201);
 for(const p of s.prompts){
  const prepared=await expect(await call(f,v,'/prompts/'+p.id+'/upload','POST',bytes,admin,{headers:{'x-behavior-digest':v.digest}}),201);
  await expect(await call(f,v,'/prompts/'+p.id+'/review','POST',listened(prepared.prompts.find(x=>x.id===p.id).asset),reviewer),200);
 }
 const pack=await readApprovedBehaviorPack(f.env,{tenantId:tid,agentId:v.id,revision:v.revision});
 return {v,pack};
}
const jobReq=(f,data,user=admin,time=now)=>handleBehaviorCallJobs(req('/v1/human/ai-behavior-jobs','POST',{tenantId:tid,...data}),f.env,user,{now:time});
const reviewData=(v,pack,extra={})=>({action:'review',agentId:v.id,revision:v.revision,configDigest:v.digest,manifestDigest:pack.manifestSha256,purposeCode:'automobile_enquiry',
 maxSeconds:180,leadIds:[lead],dndReference:'fictional-dnd-ref',providerReference:'fictional-carrier-approval',reviewExpiresAt:now+3600000,confirmReviewedPublicPurpose:true,...extra});
async function reviewJob(f,v,pack){
 const d=await expect(await jobReq(f,reviewData(v,pack)),201);
 assert.equal(d.callsStarted,0);assert.equal(d.reviewed,1);return d.jobIds[0];
}
function jobRow(f,id){return f.r.db.prepare('SELECT * FROM ai_behavior_call_jobs WHERE id=?').get(id)}
const callUuid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',requestUuid='synthetic-behavior-request';
function signed(f,j,step,extra={}){
 const u=new URL(origin+'/v1/provider/plivo/scripted-pilot/'+j.session_id+'/'+step);
 const caller=f.c.db.prepare('SELECT caller FROM scripted_phone_pilots WHERE id=?').get(j.session_id)?.caller||'+918000000000';
 for(const [k,v] of Object.entries({CallUUID:callUuid,RequestUUID:requestUuid,Direction:'outbound',From:(caller.startsWith('+')?caller.slice(1):caller),To:'919000000001',...extra}))u.searchParams.set(k,v);
 const nonce='synthetic-behavior-nonce',pairs=[...u.searchParams].sort(([a],[b])=>a<b?-1:a>b?1:0);
 const sig=createHmac('sha256',f.env.PLIVO_AUTH_TOKEN).update(u.origin+u.pathname+'?'+pairs.map(([k,v])=>k+'='+v).join('&')+'.'+nonce).digest('base64');
 return new Request(u,{headers:{'X-Plivo-Signature-V3':sig,'X-Plivo-Signature-V3-Nonce':nonce}});
}
const clipURLs=xml=>[...xml.matchAll(/<Play>([^<]+)<\/Play>/g)].map(m=>m[1].replaceAll('&amp;','&'));
async function releaseJob(f,id,time=now+1000){
 const r=await expect(await jobReq(f,{action:'start',jobIds:[id],confirmDialing:true},clientActor,time),202);
 assert.equal(r.authorized,1);assert.equal(r.callsStarted,0);
}
const syntheticCdr=async()=>Response.json({call_uuid:callUuid,call_direction:'outbound',from_number:'911401234567',to_number:'919000000001',billed_duration:60,call_duration:35,total_amount:'0.02'});
test('approved custom client campaign funds, submits one Plivo call, plays exact audio, advances signed Sarvam turns and settles verified CRM outcome',async()=>{
 const f=fixture();try{
  setupCallFixture(f);const {v,pack}=await approvePack(f);
  const p=await expect(await jobReq(f,{action:'pack',agentId:v.id,revision:v.revision}),200);
  assert.equal(p.manifestDigest,pack.manifestSha256);
  assert.equal((await jobReq(f,reviewData(v,pack,{manifestDigest:'0'.repeat(64)}))).status,409);
  assert.equal((await jobReq(f,reviewData(v,pack),clientActor)).status,403);
  const id=await reviewJob(f,v,pack);
  assert.equal((await jobReq(f,{action:'start',jobIds:[id],confirmDialing:false},clientActor)).status,400);
  assert.throws(()=>f.r.db.prepare("UPDATE ai_behavior_call_jobs SET state='funded' WHERE id=?").run(id),/immutable/);
  assert.throws(()=>f.r.db.prepare("UPDATE ai_behavior_call_jobs SET purpose_code='other' WHERE id=?").run(id),/immutable/);
  assert.throws(()=>f.r.db.prepare("INSERT INTO customer_erasure_receipts(tenant_id,lead_id,mobile_e164,case_ref,actor,erased_at) VALUES(?,?,?,?,?,?)").run(tid,lead,'+919000000001','synthetic-case','admin',at),/retained or unresolved delivery history/);
  await releaseJob(f,id);
  const env=await resolveFundingEnv(f.env);
  let funded=await runBehaviorCallTick(env,{now:now+2000,lane:'fund',maxQueries:40,apiFetch:async()=>assert.fail('fund must not dial')});
  assert.equal(funded?.state,'funded',JSON.stringify(funded));assert.ok(funded.queriesUsed<=40);
  const h=f.c.db.prepare('SELECT state,reserved_seconds FROM tenant_minute_holds WHERE job_id=?').get(id);assert.equal(h.state,'held');assert.equal(h.reserved_seconds,180);
  let posts=0,dndChecks=0;
   const control=f.env.CONTROL_DB;f.env.CONTROL_DB={prepare(sql){if(sql.includes('global_call_suppressions'))dndChecks++;return control.prepare(sql);}};
  const dialEnv=await resolveFundingEnv(f.env);
  const dial=await runBehaviorCallTick(dialEnv,{now:now+3000,lane:'dial',maxQueries:40,apiFetch:async(url,opts)=>{
   posts++;assert.match(url,/\/Call\/$/);const body=JSON.parse(opts.body);assert.equal(body.to,'+919000000001');assert.equal(body.time_limit,180);
   return Response.json({request_uuid:requestUuid},{status:202});
  }});
  assert.equal(posts,1);assert.equal(dndChecks,2,'first-party platform suppression is checked before and immediately before the Plivo POST');f.env.CONTROL_DB=control;
  const j=jobRow(f,id);
  assert.equal((await dispatchBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+4000,fetcher:async()=>assert.fail('duplicate POST')})).state,'release_unavailable');
  const noSig=await handleScriptedPhoneCallback(new Request(signed(f,j,'answer').url),f.env,{now:now+4000});assert.equal(noSig.status,403);
  const answer=await handleScriptedPhoneCallback(signed(f,j,'answer'),f.env,{now:now+4000});
  const opening=await answer.text();assert.match(opening,/GetDigits.*behavior-consent/);assert.match(opening,/validDigits="12"/);assert.doesNotMatch(opening,/<Speak/);
  const consentClip=clipURLs(opening)[0];assert.match(consentClip,/system_consent\.mp3/);assert.equal(clipURLs(opening).length,1);
  const intro=await handleScriptedPhoneCallback(new Request(consentClip),f.env,{now:now+4500});
  assert.equal(intro.status,200);assert.deepEqual(new Uint8Array(await intro.arrayBuffer()),bytes);
  const premature=new URL(consentClip);premature.pathname=premature.pathname.replace('system_consent.mp3','greeting.mp3');
  assert.equal((await handleScriptedPhoneCallback(new Request(premature),f.env,{now:now+4500})).status,404);
  const consent=await handleScriptedPhoneCallback(signed(f,j,'behavior-consent',{Digits:'1'}),f.env,{now:now+5000}),xml=await consent.text();
  assert.match(xml,/playBeep="false"/);assert.match(xml,/behavior-turn\/0/);assert.equal(clipURLs(xml).length,2);
  assert.equal((await handleScriptedPhoneCallback(new Request(consentClip),f.env,{now:now+5500})).status,404);
  assert.match(clipURLs(xml)[0],/greeting\.mp3/);assert.match(clipURLs(xml)[1],/question_1\.mp3/);
  const audio=await handleScriptedPhoneCallback(new Request(clipURLs(xml)[1]),f.env,{now:now+6000});
  assert.equal(audio.status,200);assert.deepEqual(new Uint8Array(await audio.arrayBuffer()),bytes);
  const wrong=new URL(clipURLs(xml)[1]);wrong.pathname=wrong.pathname.replace('question_1.mp3','question_2.mp3');
  assert.equal((await handleScriptedPhoneCallback(new Request(wrong),f.env,{now:now+6000})).status,404);
  // A new saved draft cannot change this already placed call's pinned package.
  await expect(await handleAiBehaviorRequest(req('/v1/human/ai-behaviors/'+v.id,'PATCH',{tenantId:tid,baseRevision:1,config:{...interactiveConfig,greeting:'New version greeting.'}}),f.env,admin,{now:now+6500}),200);
  let stt=0;
  const speechFetch=(record,text)=>async(url,opts)=>{
   if(url==='https://api.sarvam.ai/speech-to-text'){stt++;assert.equal(opts.body.get('model'),'saaras:v4');assert.equal(opts.body.get('language_code'),'unknown');assert.equal(opts.body.get('mode'),'codemix');return Response.json({transcript:text})}
   if(url.includes('api.plivo.com')&&url.endsWith('/Recording/'+record+'/'))return Response.json({recording_id:record,call_uuid:callUuid,recording_format:'mp3',recording_duration_ms:1400,recording_url:'https://media.plivo.com/v1/Account/'+f.env.PLIVO_AUTH_ID+'/Recording/'+record+'.mp3'});
   if(url.includes('media.plivo.com')&&url.endsWith(record+'.mp3'))return new Response(bytes,{headers:{'content-type':'audio/mpeg'}});
   assert.fail('unexpected request '+url);
  };
  const turn1=await handleScriptedPhoneCallback(signed(f,j,'behavior-turn/0',{RecordingID:'synthetic-record-one'}),f.env,{now:now+10000,fetcher:speechFetch('synthetic-record-one','हाँ जी।')});
  const x1=await turn1.text();assert.match(x1,/question_2\.mp3/);assert.match(x1,/behavior-turn\/1/);assert.equal(stt,1);
  const oldMedia=await handleScriptedPhoneCallback(new Request(clipURLs(xml)[1]),f.env,{now:now+11000});assert.equal(oldMedia.status,404);
  const replay=await handleScriptedPhoneCallback(signed(f,j,'behavior-turn/0',{RecordingID:'synthetic-record-one'}),f.env,{now:now+11000,fetcher:async()=>assert.fail('replayed STT')});
  assert.doesNotMatch(await replay.text(),/<Record/);
  const turn2=await handleScriptedPhoneCallback(signed(f,j,'behavior-turn/1',{RecordingID:'synthetic-record-two'}),f.env,{now:now+20000,fetcher:speechFetch('synthetic-record-two','Model A')});
  const x2=await turn2.text();assert.match(x2,/question_2_reply_1\.mp3/);assert.match(x2,/closing\.mp3/);assert.doesNotMatch(x2,/<Record/);assert.equal(stt,2);
  const ended=await handleScriptedPhoneCallback(signed(f,j,'hangup',{Duration:'35'}),f.env,{now:now+40000});assert.equal(ended.status,204);
  const settled=await runBehaviorCallTick(await resolveFundingEnv(f.env),{now:now+110000,lane:'recover',maxQueries:40,cdrFetch:syntheticCdr});
  assert.equal(settled?.state,'settled',JSON.stringify(settled));
  const done=jobRow(f,id);assert.equal(done.result,'callback_requested');assert.deepEqual(JSON.parse(done.result_json).fields,{interest:'yes',model:'Model A'});
  assert.deepEqual(JSON.parse(done.result_json).effects,['request_callback']);
  assert.equal(done.billed_seconds,60);
  assert.equal(f.c.db.prepare('SELECT charged_seconds FROM tenant_minute_holds WHERE job_id=?').get(id).charged_seconds,60);
  const result=await expect(await handleBehaviorCallJobs(req('/v1/human/ai-behavior-jobs?tenantId='+tid),f.env,clientActor,{now:now+111000}),200);
  assert.equal(result.jobs[0].resultDetails.status,'callback_requested');
  assert.equal(result.jobs[0].followup.kind,'callback');assert.equal(result.jobs[0].followup.state,'open');assert.equal(result.jobs[0].followup.contactBlocked,false);
  const task=f.r.db.prepare('SELECT kind,state FROM ai_behavior_followups WHERE tenant_id=? AND job_id=?').get(tid,id);
  assert.deepEqual({...task},{kind:'callback',state:'open'});
  const note=f.r.db.prepare("SELECT text,actor FROM lead_notes WHERE tenant_id=? AND id=?").get(tid,'ai-behavior-followup:'+id);
  assert.match(note.text,/customer callback requested/);assert.equal(note.actor,'system:ai-behavior');
  await recoverBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+112000,fetcher:async()=>assert.fail('settled job should not fetch CDR again')});
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_followups WHERE job_id=?').get(id).n,1);
  assert.equal((await jobReq(f,{tenantId:other,action:'resolve_followup',jobId:id,resolution:'handled'},clientActor,now+113000)).status,403);
  const closed=await expect(await jobReq(f,{action:'resolve_followup',jobId:id,resolution:'handled'},clientActor,now+113000),200);
  assert.equal(closed.closed,true);assert.equal(closed.replayed,false);
  const again=await expect(await jobReq(f,{action:'resolve_followup',jobId:id,resolution:'handled'},clientActor,now+114000),200);
  assert.equal(again.replayed,true);
  assert.throws(()=>f.r.db.prepare("UPDATE ai_behavior_followups SET state='open',closed_at=NULL,closed_by=NULL,resolution=NULL WHERE job_id=?").run(id),/immutable/);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM crm_audit_events WHERE target_id=? AND action='calling.custom_followup_handled'").get(id).n,1);

  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_notice_jobs').get().n,0);
 }finally{f.close()}
});
test('custom job respects live provider DND, no duplicate hold/POST and releases a proven no-submission',async()=>{
 const f=fixture();try{
  setupCallFixture(f);const {v,pack}=await approvePack(f,config),id=await reviewJob(f,v,pack);
  await releaseJob(f,id);
  assert.equal((await fundBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+2000})).state,'funded');
  f.c.db.prepare(`INSERT INTO global_call_suppressions(mobile_e164,source,reason,actor,created_at) VALUES(?,'customer_request','Customer requested no further AR3D calls','test',?)`).run('+919000000001',at);
  const r=await dispatchBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+3000,fetcher:async()=>assert.fail('local suppression denied but provider dial attempted')});
  assert.equal(r.state,'not_submitted',JSON.stringify(r));
  assert.equal(f.c.db.prepare('SELECT state FROM tenant_minute_holds WHERE job_id=?').get(id).state,'released');
  assert.equal(jobRow(f,id).state,'not_submitted');
 }finally{f.close()}
});
test('custom reviewed calls share capacity, opt-out persists even after revocation, no private script or stale pack can start',async()=>{
 const f=fixture();try{
  setupCallFixture(f);const {v,pack}=await approvePack(f,config),id=await reviewJob(f,v,pack);
  await releaseJob(f,id);
  assert.equal((await fundBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+2000})).state,'funded');
  assert.equal((await dispatchBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+3000,fetcher:async()=>Response.json({request_uuid:requestUuid},{status:202})})).state,'submitted');
  const j=jobRow(f,id);
  const legacyOpening=await handleScriptedPhoneCallback(signed(f,j,'answer'),f.env,{now:now+4000});assert.match(await legacyOpening.text(),/<Speak/);
  await expect(await jobReq(f,{action:'revoke',jobId:id},clientActor,now+4500),200);
  const stop=await handleScriptedPhoneCallback(signed(f,j,'behavior-consent',{Digits:'2'}),f.env,{now:now+5000});
  assert.match(await stop.text(),/<Hangup/);
  const l=f.r.db.prepare('SELECT consent_status,dnd_status FROM leads WHERE id=?').get(lead);
  assert.equal(l.consent_status,'denied');assert.equal(l.dnd_status,'blocked');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM lead_opt_out_events WHERE lead_id=?').get(lead).n,1);
  await handleScriptedPhoneCallback(signed(f,j,'hangup',{Duration:'10'}),f.env,{now:now+15000});
  const r=await recoverBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+90000,fetcher:syntheticCdr});
  assert.equal(r.state,'settled');assert.equal(jobRow(f,id).result,'opted_out');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_followups WHERE job_id=?').get(id).n,0);
  assert.equal((await jobReq(f,reviewData(v,pack))).status,409);
  const privateAgent=await approvePack(f,{...config,information:'Your account is {{account_number}}.'});
  assert.equal((await jobReq(f,{action:'pack',agentId:privateAgent.v.id,revision:1})).status,409);
  await expect(await handleAiBehaviorRequest(req('/v1/human/ai-behaviors/'+v.id,'PATCH',{tenantId:tid,baseRevision:1,config}),f.env,admin,{now}),200);
  assert.equal((await jobReq(f,{action:'pack',agentId:v.id,revision:1})).status,409);
 }finally{f.close()}
});

test('followup trigger rejects fabricated tasks and blocks contact after a later opt-out without deleting the audit trail',async()=>{
 const f=fixture();try{
  setupCallFixture(f);const {v,pack}=await approvePack(f,interactiveConfig),id=await reviewJob(f,v,pack);
  const db=f.r.db;
  assert.throws(()=>db.prepare("INSERT INTO ai_behavior_followups(tenant_id,job_id,lead_id,kind,created_at) VALUES(?,?,?,'callback',?)").run(tid,id,lead,now),/invalid behavior followup/);
  await releaseJob(f,id);
  // Synthetic state transitions test the CRM trigger only; no provider call or hold.
  db.prepare("UPDATE ai_behavior_call_jobs SET state='claiming',claimed_at=?,updated_at=? WHERE id=?").run(now+2000,now+2000,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='funded',updated_at=? WHERE id=?").run(now+3000,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='claimed',session_id=?,updated_at=? WHERE id=?").run('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',now+4000,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='posting',updated_at=? WHERE id=?").run(now+5000,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='receipt',request_id=?,call_uuid=?,hangup_at=?,billed_seconds=60,connected_seconds=35,reported_amount='0.02',result='callback_requested',result_json=?,verified_at=?,updated_at=? WHERE id=?").run(requestUuid,callUuid,now+40000,JSON.stringify({status:'callback_requested',fields:{},skipped:[],effects:['request_callback']}),now+110000,now+110000,id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_followups').get().n,0);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='settled',updated_at=? WHERE id=?").run(now+111000,id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_followups WHERE job_id=?').get(id).n,1);
  db.prepare("UPDATE leads SET consent_status='denied',dnd_status='blocked',updated_at=? WHERE tenant_id=? AND id=?").run(new Date(now+112000).toISOString(),tid,lead);
  const list=await expect(await handleBehaviorCallJobs(req('/v1/human/ai-behavior-jobs?tenantId='+tid),f.env,clientActor,{now:now+113000}),200);
  assert.equal(list.jobs[0].followup.contactBlocked,true);
  assert.equal((await jobReq(f,{action:'resolve_followup',jobId:id,resolution:'handled'},clientActor,now+114000)).status,409);
  const dismiss=await expect(await jobReq(f,{action:'resolve_followup',jobId:id,resolution:'dismissed'},clientActor,now+115000),200);
  assert.equal(dismiss.closed,true);
  assert.throws(()=>db.prepare('DELETE FROM ai_behavior_followups WHERE job_id=?').run(id),/immutable/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM crm_audit_events WHERE target_id=? AND action='calling.custom_followup_dismissed'").get(id).n,1);
 }finally{f.close()}
});

test('company-specific approved consent audio is system-owned, versioned, and rejects renamed or spoofed tenant identity',async()=>{
 const f=fixture();try{
  setupCallFixture(f);
  const bad={...interactiveConfig,voice:{...interactiveConfig.voice,consentCompany:'Another company'}};
  assert.equal((await handleAiBehaviorRequest(req('/v1/human/ai-behaviors','POST',{tenantId:tid,config:bad}),f.env,admin,{now})).status,409);
  const {v,pack}=await approvePack(f);
  const plan=await behaviorVoicePlan(v.config),intro=plan.prompts.find(p=>p.id==='system_consent');
  assert.ok(intro);assert.match(intro.text,/Demo/);assert.match(intro.text,/स्वचालित कॉल/);assert.match(intro.text,/सर्वम/);assert.match(intro.text,/1 दबाएँ/);assert.match(intro.text,/2 दबाएँ/);
  assert.equal(pack.manifest.entries[0].promptId,'system_consent');
  f.c.db.prepare("UPDATE tenants SET display_name='Renamed Demo' WHERE id=?").run(tid);
  await assert.rejects(readApprovedBehaviorPack(f.env,{tenantId:tid,agentId:v.id,revision:v.revision}),/behavior_pack_consent_company_changed/);
  assert.equal((await jobReq(f,{action:'pack',agentId:v.id,revision:v.revision})).status,409);
  // Historical package integrity is unchanged; a new job cannot select it.
  const archived=await readApprovedBehaviorPack(f.env,{tenantId:tid,agentId:v.id,revision:v.revision,configDigest:v.digest,manifestDigest:pack.manifestSha256,requireLatest:false});
  assert.equal(archived.manifestSha256,pack.manifestSha256);
 }finally{f.close()}
});

const realtimeConfig={...config,voice:{...config.voice,delivery:'live',streamAudio:'mulaw8k',consentCompany:'Demo'}};
const syntheticMulaw=Uint8Array.from({length:800},(_,i)=>i%2?206:78);
test('new streaming voice preparation pins G.711 format and independent listening, while historical MP3 packages remain intact',async()=>{
 const f=fixture();try{
  const objects=setup(f),v=await create(f,realtimeConfig);
  const st=await expect(await call(f,v,'/review','POST',reviewed(v),reviewer),201);
  assert.equal(st.voice.streamAudio,'mulaw8k');
  const h={headers:{'x-behavior-digest':v.digest,'content-type':'audio/wav'}};
  const wav=telephonyAudioPreview(syntheticMulaw);
  assert.deepEqual(telephonyAudioFromWav(wav),syntheticMulaw);
  const wrong=wav.slice();new DataView(wrong.buffer).setUint32(24,16000,true);
  const op='/prompts/greeting/upload';
  assert.equal((await call(f,v,op,'POST',wrong,admin,h)).status,400);
  assert.equal((await call(f,v,op,'POST',bytes,admin,{headers:{'x-behavior-digest':v.digest}})).status,400);
  for(const prompt of st.prompts){
   const uploaded=await expect(await call(f,v,'/prompts/'+prompt.id+'/upload','POST',wav,admin,h),201);
   const a=uploaded.prompts.find(p=>p.id===prompt.id).asset;
   assert.equal(a.bytes,syntheticMulaw.length);
   assert.equal(a.estimatedMicros,0);
   const preview=await call(f,v,'/prompts/'+prompt.id+'/audio');
   assert.equal(preview.headers.get('content-type'),'audio/wav');
   assert.deepEqual(new Uint8Array(await preview.arrayBuffer()),wav);
   assert.equal((await call(f,v,'/prompts/'+prompt.id+'/review','POST',listened(a))).status,403);
   await expect(await call(f,v,'/prompts/'+prompt.id+'/review','POST',listened(a),reviewer),200);
  }
  const scope={tenantId:tid,agentId:v.id,revision:v.revision},pack=await readApprovedBehaviorPack(f.env,scope);
  const pin={...scope,configDigest:v.digest,manifestDigest:pack.manifestSha256};
  assert.equal(pack.voice.streamAudio,'mulaw8k');
  assert.deepEqual(await readPinnedBehaviorPrompt(f.env,pin,'greeting'),syntheticMulaw);
  assert.ok([...objects.keys()].every(k=>k.endsWith('.ulaw')));
  // Prepared packages cannot be accidentally selected by the old MP3 dialer.
  assert.equal((await jobReq(f,{action:'pack',agentId:v.id,revision:v.revision})).status,409);
  const object=[...objects.entries()].find(([k])=>k.includes('/greeting/'))[1];
  object.bytes[100]^=1;
  await assert.rejects(readPinnedBehaviorPrompt(f.env,pin,'greeting'),/behavior_audio_integrity/);
  const old=await behaviorVoicePlan({...config,voice:{...config.voice,delivery:'live'}});
  assert.equal(sarvamSpeechRequest(old.prompts[0],old.voice).output_audio_codec,'mp3');
  assert.notEqual(old.prompts[0].speechSha256,st.prompts.find(p=>p.id==='greeting').speechSha256);
 }finally{f.close()}
});
test('telephony audio generation uses raw mu-law and the same funded one-request claim',async()=>{
 const f=fixture();try{
  setup(f);Object.assign(f.env,{SARVAM_API_KEY:'synthetic-key',AR3D_CAMPAIGN_SARVAM_DISCLOSURE:'approved'});
  const v=await create(f,realtimeConfig),st=await expect(await call(f,v,'/review','POST',reviewed(v),reviewer),201);
  const p=st.prompts.find(x=>x.id==='greeting'),cost=p.estimatedMicros;
  await sync(f,'plivo',224200);await sync(f,'sarvam',cost+306800);
  let requests=0;
  const fetcher=async(url,opts)=>{
   requests++;assert.equal(url,'https://api.sarvam.ai/text-to-speech/stream');
   const body=JSON.parse(opts.body);
   assert.equal(body.output_audio_codec,'mulaw');assert.equal(body.speech_sample_rate,8000);
   assert.equal(Object.hasOwn(body,'output_audio_bitrate'),false);
   assert.equal(opts.headers.Accept,'audio/mulaw');assert.equal(sarvam(await balance(f)).heldMicros,cost);
   return new Response(syntheticMulaw,{headers:{'content-type':'audio/mulaw'}});
  };
  const op='/prompts/greeting/generate';
  const st2=await expect(await call(f,v,op,'POST',quote(v,p),admin,{fetcher}),201);
  assert.equal(st2.prompts.find(x=>x.id==='greeting').asset.state,'ready');
  assert.equal((await call(f,v,op,'POST',quote(v,p),admin,{fetcher})).status,409);
  assert.equal(requests,1);assert.equal(sarvam(await balance(f)).usedMicros,cost);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
 }finally{f.close()}
});

const liveConfig={...interactiveConfig,voice:{...interactiveConfig.voice,delivery:'live',streamAudio:'mulaw8k',streamConsentVersion:1}};
class SocketFixture{
 constructor(){this.sent=[];this.listeners=new Map();this.closed=false;this.accepted=false}
 addEventListener(event,fn){const f=this.listeners.get(event)||[];f.push(fn);this.listeners.set(event,f)}
 accept(){this.accepted=true}
 send(raw){assert.equal(this.closed,false);this.sent.push(JSON.parse(raw))}
 emit(event,data){for(const f of this.listeners.get(event)||[])f(event==='message'?{data:JSON.stringify(data)}:data??{code:1000})}
 close(){if(!this.closed){this.closed=true;this.emit('close')}}
}
async function until(predicate,label){
 for(let i=0;i<300;i++){if(predicate())return;await new Promise(r=>setTimeout(r,2))}
 assert.fail('Timed out: '+label)
}
function streamRequest(f,url,{valid=true,signWss=false}={}){
 const u=new URL(url.replace(/^wss:/,'https:')),pairs=[...u.searchParams].sort(([a],[b])=>a<b?-1:a>b?1:0);
 const nonce='synthetic-stream-upgrade-nonce',origin=signWss?u.origin.replace('https:','wss:'):u.origin;
 const sig=createHmac('sha256',f.env.PLIVO_AUTH_TOKEN).update(origin+u.pathname+'?'+pairs.map(([k,v])=>k+'='+v).join('&')+'.'+nonce).digest('base64');
 return new Request(u,{headers:{Upgrade:'websocket',...(valid?{'X-Plivo-Signature-V3':sig,'X-Plivo-Signature-V3-Nonce':nonce}:{})}});
}
async function approvedLivePack(f,recognitionKeyterms=undefined,customConfig=liveConfig){
 const v=await create(f,recognitionKeyterms===undefined?customConfig:{...customConfig,voice:{...customConfig.voice,recognitionKeyterms}}),status=await expect(await call(f,v,'/review','POST',reviewed(v),reviewer),201);
 const intro=status.prompts.find(p=>p.id==='system_consent');
 assert.match(intro.text,/सर्वम ए आई/);assert.match(intro.text,/आवाज़/);
 const wav=telephonyAudioPreview(syntheticMulaw),headers={headers:{'x-behavior-digest':v.digest,'content-type':'audio/wav'}};
 for(const p of status.prompts){
  const st=await expect(await call(f,v,'/prompts/'+p.id+'/upload','POST',wav,admin,headers),201);
  await expect(await call(f,v,'/prompts/'+p.id+'/review','POST',listened(st.prompts.find(x=>x.id===p.id).asset),reviewer),200);
 }
 return {v,pack:await readApprovedBehaviorPack(f.env,{tenantId:tid,agentId:v.id,revision:v.revision})};
}

test('Super Admin internal Custom AI test requires one-time owner consent and a reviewed real-time grounded pack before one funded release',async()=>{
 const f=fixture();
 try{
  setupCallFixture(f);
  f.c.db.prepare("UPDATE tenants SET display_name='AR3D Internal' WHERE id=?").run(tid);
  Object.assign(f.env,{
   AR3D_SCRIPTED_PILOT_TENANT_ID:tid,AR3D_SCRIPTED_PILOT_LEAD_ID:lead,
   AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER:'+919000000001',
   SARVAM_CONVERSATION_API_KEY:'synthetic-dedicated-conversation-key',
   AR3D_SEMANTIC_FUNDING_APPROVAL_REFERENCE:'Synthetic approval for one internal AI test',
   AR3D_SEMANTIC_DAILY_MAX:'10',
   AR3D_SEMANTIC_FUNDING_APPROVAL_UNTIL:new Date(now+86400000).toISOString(),
   AR3D_SARVAM_BUDGET_PULSE_MICROS:'3100000'
  });
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_NUMBER;
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_SERIES;
  delete f.env.AR3D_PLIVO_SERVICE_CALLER_APPROVAL_REFERENCE;
  const leadRow=f.r.db.prepare('SELECT updated_at FROM leads WHERE tenant_id=? AND id=?').get(tid,lead);
  f.c.db.prepare("UPDATE scripted_phone_pilots SET lead_id=?,lead_updated_at=?,destination=?,caller=?,provider_account_id=? WHERE id='synthetic-completed-pilot'")
   .run(lead,leadRow.updated_at,'+919000000001',f.env.AR3D_PLIVO_CALLER_NUMBER,f.env.PLIVO_AUTH_ID);
  const naturalConfig={...liveConfig,mode:'conversational',language:'hi',questions:[],
   greeting:'नमस्ते, मैं AR3D की AI सहायक हूँ।',information:'मैं आपके सवालों का जवाब दूँगी।',
   faq:[{question:'शोरूम कहाँ है?',answer:'शोरूम 10 मार्केट रोड पर है।',retrievalVersion:3}],
   closing:'धन्यवाद।',
   voice:{...liveConfig.voice,consentCompany:'AR3D Internal',semanticVersion:1,groundedRepliesVersion:1}};
  const {v,pack}=await approvedLivePack(f,undefined,naturalConfig);
  const path='/v1/human/ai-behavior-jobs/internal-test';
  const internal=(method='GET',payload,time=now)=>handleBehaviorCallJobs(req(path,method,payload),f.env,admin,{now:time});
  const denied=await handleBehaviorCallJobs(req(path),f.env,client,{now});
  assert.equal(denied.status,403);
  const initial=await expect(await internal(),200);
  assert.equal(initial.state,'ready');
  assert.equal(initial.numberLast4,'0001');
  assert.equal(initial.readiness.carrierReady,true,JSON.stringify(initial.readiness));
  assert.equal(initial.readiness.semanticFundingConfigured,true);
  assert.equal(initial.versions.length,1);
  assert.equal(initial.versions[0].id,v.id);
  assert.equal(initial.versions[0].naturalReady,true);
  assert.equal(initial.versions[0].fundingReady,true);
  assert.equal(initial.consent.status,'missing');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_call_jobs').get().n,0);
  f.c.db.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?, 'other','Other client','starter','shared','active',?,?)").run(other,at,at);
  const foreignConsent=await internal('POST',{tenantId:other,action:'consent',
   confirm:'I_OWN_THIS_INTERNAL_TEST_NUMBER_AND_CONSENT_TO_LIVE_AI_SPEECH_PROCESSING_AND_TRANSCRIPT_RETENTION'});
  assert.equal(foreignConsent.status,409);
  assert.equal((await foreignConsent.json()).error,'internal_test_tenant_mismatch');

  const consent=await expect(await internal('POST',{tenantId:tid,action:'consent',
   confirm:'I_OWN_THIS_INTERNAL_TEST_NUMBER_AND_CONSENT_TO_LIVE_AI_SPEECH_PROCESSING_AND_TRANSCRIPT_RETENTION'}),201);
  assert.equal(consent.consent.status,'pending');
  assert.equal(consent.callsStarted,0);
  const submittedClaim=f.r.db.prepare(`SELECT c.*,l.mobile_e164 AS currentMobile,l.consent_status AS consentStatus,l.dnd_status AS dndStatus,l.enquiry_at AS enquiryAt,
   EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=c.tenant_id AND o.lead_id=c.lead_id) AS optedOut,
   EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=c.tenant_id AND (e.lead_id=c.lead_id OR e.mobile_e164=c.destination)) AS erased,
   EXISTS(SELECT 1 FROM lead_consent_claims n WHERE n.tenant_id=c.tenant_id AND n.lead_id=c.lead_id AND n.id<>c.id
    AND ((n.purpose_code=c.purpose_code AND n.submitted_at>=c.submitted_at) OR (n.declared_status='no' AND n.submitted_at>=c.submitted_at))) AS superseded
   FROM lead_consent_claims c JOIN leads l ON l.tenant_id=c.tenant_id AND l.id=c.lead_id WHERE c.tenant_id=? AND c.id=?`).get(tid,consent.consent.claimId);
  assert.equal(submittedClaim.declared_status,'yes');
  assert.equal(submittedClaim.consent_type,'explicit');
  assert.equal(submittedClaim.purpose_code,'internal_ai_test');
  assert.equal(submittedClaim.channel,'other');
  assert.equal(submittedClaim.destination,submittedClaim.currentMobile);
  assert.notEqual(submittedClaim.consentStatus,'denied');
  assert.notEqual(submittedClaim.dndStatus,'blocked');
  assert.equal(submittedClaim.optedOut,0);
  assert.equal(submittedClaim.erased,0);
  assert.equal(submittedClaim.superseded,0);
  const reviewNow=Math.max(now,Date.parse(submittedClaim.captured_at)+1000);
  assert.ok(Date.parse(submittedClaim.captured_at)>0&&Date.parse(submittedClaim.captured_at)<=reviewNow);
  assert.ok(Date.parse(submittedClaim.expires_at)>reviewNow);
  assert.equal(f.r.db.prepare('SELECT review_status FROM lead_consent_claims WHERE id=?').get(consent.consent.claimId).review_status,'pending');
  const approval=await handleFirstPartyConsentAdmin(req('/v1/human/consent-claims/'+consent.consent.claimId+'/review','POST',
   {tenantId:tid,decision:'approve',reason:''}),f.env,admin,{now:reviewNow});
  assert.equal(approval.status,200,await approval.clone().text());
  const approved=await expect(await internal('GET',undefined,reviewNow),200);
  assert.equal(approved.consent.status,'approved');

  await sync(f,'plivo',20000000);await sync(f,'sarvam',20000000);
  f.env.AR3D_INTERNAL_TEST_FUNDED_CLAIM_ID=crypto.randomUUID();
  const unmatched=await expect(await internal('GET',undefined,reviewNow),200);
  assert.equal(unmatched.versions[0].fundingReady,false);
  f.env.AR3D_INTERNAL_TEST_FUNDED_CLAIM_ID=consent.consent.claimId;
  const scoped=await expect(await internal('GET',undefined,reviewNow),200);
  assert.deepEqual(scoped.readiness.testReserveMicros,{plivo:672600,sarvam:9300000});
  assert.equal(scoped.versions[0].fundingReady,true);
  const draft=await create(f,{...naturalConfig,name:'Internal owner voice test',information:'',
   questions:[{field:'audio_clear',text:'क्या आवाज़ साफ़ है?',type:'yes_no',choices:[],when:null,rules:[],retries:1,optional:false}],
   voice:{...naturalConfig.voice,controlReplyVersion:1}});
  const ownerCall=(op='',method='GET',data,user=admin,extra={})=>call(f,draft,op,method,data,user,{now:reviewNow,ownerTest:true,...extra});
  assert.equal((await ownerCall('', 'GET',undefined,reviewer)).status,403);
  assert.equal((await ownerCall('/review','POST',reviewed(draft))).status,201);
  const script=await expect(await ownerCall(),200);
  assert.equal(script.prompts.length,11);
  assert.equal(script.numberLast4,'0001');
  for(const p of script.prompts){
   const response=await ownerCall('/prompts/'+p.id+'/generate','POST',quote(draft,p),admin,{
    fetcher:async()=>new Response(syntheticMulaw,{headers:{'content-type':'audio/mulaw'}})});
   const ready=await expect(response,201),asset=ready.prompts.find(item=>item.id===p.id).asset;
   const audio=await ownerCall('/prompts/'+p.id+'/audio');
   assert.equal(audio.headers.get('content-type'),'audio/wav');
   assert.deepEqual(new Uint8Array(await audio.arrayBuffer()),telephonyAudioPreview(syntheticMulaw));
   await expect(await ownerCall('/prompts/'+p.id+'/review','POST',listened(asset)),200);
  }
  assert.equal((await expect(await ownerCall(),200)).approvedPrompts,11);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_call_jobs').get().n,0);
  await assert.rejects(readApprovedBehaviorPack(f.env,{tenantId:tid,agentId:draft.id,revision:draft.revision}),/review_required/);
  const ownerSnapshot=await expect(await internal('GET',undefined,reviewNow),200);
  const selected=ownerSnapshot.versions.find(item=>item.id===draft.id);
  assert.ok(selected);
  const prepared=await expect(await internal('POST',{tenantId:tid,action:'prepare',agentId:draft.id,revision:draft.revision,
   configDigest:draft.digest,manifestDigest:selected.manifestDigest,confirm:'PREPARE_ONE_INTERNAL_CUSTOM_AI_TEST'},reviewNow),201);
  assert.equal(prepared.state,'reviewed');
  assert.equal(prepared.callsStarted,0);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM scripted_phone_pilots WHERE job_id IS NOT NULL').get().n,0);
  const job=f.r.db.prepare('SELECT * FROM ai_behavior_call_jobs WHERE tenant_id=? AND id=?').get(tid,prepared.jobId);
  assert.equal(job.purpose_code,'internal_ai_test');
  assert.equal(job.caller,'+918000000000');
  for(const changed of [{destination:'+919000000002'},{purpose_code:'sales'},{max_seconds:120},{reviewed_by:reviewer.id},{consent_ref:'another-consent'}]){
   await assert.rejects(currentBehaviorPack(f.env,{...job,...changed}),/review_required/);
  }
  assert.equal(job.max_seconds,90);
  assert.equal(job.state,'reviewed');
  assert.equal(await behaviorReviewDigest(job),job.review_sha256,'prepared review digest must remain stable');
  assert.equal(await currentIndustryDispatchAuthorizer(f.c.wrap,admin,tid,reviewNow),true,'Super Admin MFA must authorize the one-job release');
  assert.ok(await behaviorDispatchConfig(f.env,{now:reviewNow,purposeCode:'internal_ai_test'}),'service caller and funded dispatch readiness');
  await currentBehaviorPack(f.env,job,{latest:true});

  const startNow=reviewNow+60000;
  const started=await expect(await internal('POST',{tenantId:tid,action:'start',jobIds:[prepared.jobId],confirmDialing:true},startNow),202);
  assert.equal(started.authorized,1);
  assert.equal(started.callsStarted,0);
  assert.equal(f.r.db.prepare('SELECT state FROM ai_behavior_call_jobs WHERE tenant_id=? AND id=?').get(tid,prepared.jobId).state,'authorized');
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM scripted_phone_pilots WHERE job_id IS NOT NULL').get().n,0);

  const funded=await fundBehaviorJob(f.env,{tenantId:tid,jobId:prepared.jobId,now:startNow+2000});
  assert.equal(funded.state,'funded');
  const reserved=f.c.db.prepare('SELECT plivo_micros,sarvam_micros FROM provider_cost_reservations WHERE job_id=?').get(prepared.jobId);
  assert.equal(reserved.plivo_micros,672600);
  assert.equal(reserved.sarvam_micros,9300000);
  const dispatched=await runBehaviorCallTick(f.env,{jobScope:{tenantId:tid,jobId:prepared.jobId},lane:'dial',maxQueries:40,now:startNow+3000,
   apiFetch:async()=>Response.json({request_uuid:requestUuid},{status:202})});
  assert.equal(dispatched.state,'submitted',JSON.stringify(dispatched));
  const submitted=jobRow(f,prepared.jobId);
  const session=f.c.db.prepare('SELECT * FROM scripted_phone_pilots WHERE job_id=?').get(prepared.jobId);
  assert.equal(session.phase,'requested');
  assert.equal(JSON.parse(session.survey_json).phoneMeta.streamState,'ready');
  const answer=await handleScriptedPhoneCallback(signed(f,submitted,'answer'),f.env,{now:startNow+4000});
  const answerXml=await answer.text();
  assert.ok(answerXml.includes('behavior-audio/system_consent.wav'));
  assert.equal(answerXml.includes('opening.mp3'),false);
  const [consentUrl]=clipURLs(answerXml);
  const played=await handleScriptedPhoneCallback(new Request(consentUrl),f.env,{now:startNow+4500});
  assert.equal(played.status,200);
  assert.equal(played.headers.get('content-type'),'audio/wav');
  assert.deepEqual(new Uint8Array(await played.arrayBuffer()),telephonyAudioPreview(syntheticMulaw));
  const consentCall=await handleScriptedPhoneCallback(signed(f,submitted,'behavior-consent',{Digits:'1'}),f.env,{now:startNow+5000});
  const consentXml=await consentCall.text();
  assert.match(consentXml,/<Stream bidirectional="true"/);
  assert.doesNotMatch(consentXml,/<Record/);

  const normalRelease=await handleBehaviorCallJobs(req('/v1/human/ai-behavior-jobs','POST',{
   tenantId:tid,action:'start',jobIds:[prepared.jobId],confirmDialing:true
  }),f.env,admin,{now:startNow+1000});
  assert.equal(normalRelease.status,403);
 }finally{f.close()}
});

async function liveFixture(f,recognitionKeyterms=undefined,{maxSeconds=90,customConfig=liveConfig,fetcherOverride=null}={}){
 setupCallFixture(f);const {v,pack}=await approvedLivePack(f,recognitionKeyterms,customConfig);
 const selected=await expect(await jobReq(f,{action:'pack',agentId:v.id,revision:v.revision}),200);
 assert.equal(selected.deliveryMode,'realtime');assert.equal(selected.maxSeconds,behaviorRealtimePolicy(f.env).maxSeconds);assert.equal(selected.realtimeSharedSlots,realtimeConcurrencyLimit(f.env));
 if(selected.maxSeconds===90)assert.equal((await jobReq(f,reviewData(v,pack))).status,409);
 const r=await expect(await jobReq(f,reviewData(v,pack,{maxSeconds})),201),id=r.jobIds[0];
 assert.equal((await jobReq(f,{action:'start',jobIds:[id],confirmDialing:true},clientActor,now+1000)).status,409);
 f.env.AR3D_SARVAM_BUDGET_PULSE_MICROS=customConfig.voice.groundedRepliesVersion===1?'3100000':'306800';
 await releaseJob(f,id);
 assert.equal((await fundBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+2000})).state,'funded');
 assert.equal((await dispatchBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+3000,fetcher:async(url,o)=>{
  assert.equal(JSON.parse(o.body).time_limit,maxSeconds);return Response.json({request_uuid:requestUuid},{status:202})
 }})).state,'submitted');
 const j=jobRow(f,id),row=()=>f.c.db.prepare('SELECT * FROM scripted_phone_pilots WHERE id=?').get(j.session_id),doc=()=>JSON.parse(row().survey_json);
 const answer=await handleScriptedPhoneCallback(signed(f,j,'answer'),f.env,{now:now+4000});
 const intro=clipURLs(await answer.text())[0];assert.match(intro,/system_consent\.wav/);
 const played=await handleScriptedPhoneCallback(new Request(intro),f.env,{now:now+4500});assert.equal(played.headers.get('content-type'),'audio/wav');
 assert.deepEqual(new Uint8Array(await played.arrayBuffer()),telephonyAudioPreview(syntheticMulaw));
 assert.equal(doc().phoneMeta.streamState,'ready');
 const consent=await handleScriptedPhoneCallback(signed(f,j,'behavior-consent',{Digits:'1'}),f.env,{now:now+5000}),xml=await consent.text();
 assert.match(xml,/<Stream bidirectional="true" audioTrack="inbound"/);assert.doesNotMatch(xml,/<Record/);assert.ok(xml.includes('streamTimeout="'+maxSeconds+'"'));
 const url=xml.match(/<Stream[^>]*>([^<]+)<\/Stream>/)[1].replaceAll('&amp;','&');
 assert.equal(doc().phoneMeta.streamState,'offered');
 assert.equal((await handleScriptedPhoneCallback(streamRequest(f,url,{valid:false}),f.env,{now:now+5500})).status,403);
 const invalid=new URL(url);invalid.searchParams.set('token','0'.repeat(64));
 assert.equal((await handleScriptedPhoneCallback(streamRequest(f,invalid.href),f.env,{now:now+5500})).status,403);
 assert.equal(doc().phoneMeta.streamState,'offered');
 assert.doesNotMatch(await (await handleScriptedPhoneCallback(signed(f,j,'behavior-turn/0',{RecordingID:'not-a-stream'}),f.env,{now:now+5600,fetcher:async()=>assert.fail('live session cannot use recorded STT')})).text(),/<Record/);
 let clock=now+6000,requests=0,tick=null;const plivo=new SocketFixture(),sarvam=new SocketFixture();
 const phone={authId:f.env.PLIVO_AUTH_ID,token:f.env.PLIVO_AUTH_TOKEN,caller:row().caller,origin};
 const opts={now:clock,clock:()=>clock,finishOptOut:finishCampaignOptOut,makePair:()=>[{},plivo],upgrade:()=>({status:101}),
  schedule:fn=>{tick=fn;return 1},unschedule:()=>{tick=null},fetcher:async(u,o)=>{
   requests++;
   if(fetcherOverride)return fetcherOverride(u,o,{sarvam,plivo});
   assert.match(u,/^https:\/\/api\.sarvam\.ai\/speech-to-text-realtime\/ws\?/);
   assert.equal(o.headers.Upgrade,'websocket');assert.equal(o.headers['api-subscription-key'],f.env.SARVAM_API_KEY);
   const hints=new URL(u).searchParams.get('keyterms');assert.deepEqual(hints===null?undefined:JSON.parse(hints),recognitionKeyterms);
   return {status:101,webSocket:sarvam}
  }};
 const upgraded=await handleBehaviorStreamUpgrade(streamRequest(f,url,{signWss:true}),f.env,phone,j.session_id,opts);
 assert.equal(upgraded.status,101);assert.equal(requests,0);
 assert.equal(doc().phoneMeta.streamState,'claimed');assert.equal(doc().phoneMeta.sttDurationUnknown,1);
 assert.equal((await handleBehaviorStreamUpgrade(streamRequest(f,url),f.env,phone,j.session_id,opts)).status,403);
 const streamId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 let seq=0;
 const sendPlivo=(event,extra={})=>plivo.emit('message',{event,streamId,sequenceNumber:++seq,...extra});
 const sendSarvam=(event,extra={})=>sarvam.emit('message',{event,...extra});
 sendPlivo('start',{start:{callId:callUuid,accountId:f.env.PLIVO_AUTH_ID,streamId,tracks:['inbound'],mediaFormat:{encoding:'audio/x-mulaw',sampleRate:8000}}});
 await until(()=>sarvam.accepted,'one Sarvam connection');assert.equal(requests,1);
 const checkpoint=()=>plivo.sent.filter(x=>x.event==='checkpoint').at(-1)?.name;
 sendSarvam('session.begin',{request_id:'synthetic-realtime-stt'});
 await until(()=>!!checkpoint(),'greeting');
 const next=async()=>{const before=checkpoint();sendPlivo('playedStream',{name:before});await until(()=>checkpoint()!==before,'next reviewed audio checkpoint')};
 await next();
 return {id,j,row,doc,plivo,sarvam,sendPlivo,sendSarvam,checkpoint,next,requests:()=>requests,tick:ms=>{clock+=ms;tick?.()},setClock:v=>{clock=v}};
}
test('actual funded realtime job consent upgrade connects one provider, interrupts, commits and settles verified outcome',async()=>{
 const f=fixture();try{
  const s=await liveFixture(f);
  s.sendPlivo('media',{media:{track:'inbound',chunk:1,payload:btoa(String.fromCharCode(...syntheticMulaw))}});
  await until(()=>s.sarvam.sent.some(x=>x.event==='audio_input'),'inbound audio forwarded');
  const q1=s.checkpoint();
  s.sendSarvam('vad.speech_start');
  await until(()=>s.plivo.sent.at(-1)?.event==='clearAudio','interruption');
  s.sendSarvam('transcript.partial',{text:'हाँ'});
  s.sendSarvam('transcript.final',{utterance_idx:0,text:'हाँ जी।'});
  await until(()=>s.row().turn===1,'durable first reply');
  s.sendPlivo('playedStream',{name:q1});s.sendPlivo('clearedAudio');
  await until(()=>s.checkpoint()!==q1,'next question after cleared audio');
  const q2=s.checkpoint();
  s.sendSarvam('vad.speech_start');
  await until(()=>s.plivo.sent.at(-1)?.event==='clearAudio','second interruption');
  s.sendSarvam('transcript.final',{utterance_idx:1,text:'Model A'});
  await until(()=>s.row().turn===2,'durable second reply');
  s.sendPlivo('clearedAudio');
  await until(()=>s.checkpoint()!==q2,'approved rule reply');
  await s.next();
  s.sendPlivo('playedStream',{name:s.checkpoint()});
  await until(()=>s.sarvam.sent.some(x=>x.event==='end'),'provider graceful end');
  s.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:0.1});
  await until(()=>s.doc().phoneMeta.streamState==='finished','durable billing evidence');
  assert.equal(s.row().phase,'completed');assert.equal(s.doc().phoneMeta.sttDurationUnknown,0);
  assert.equal(s.doc().phoneMeta.sttRoundedSeconds,1);assert.equal(s.doc().phoneMeta.streamInterruptions,2);
  assert.equal(s.doc().phoneMeta.streamMetrics.version,1);assert.equal(s.doc().phoneMeta.streamMetrics.responseCount,2);assert.equal(s.requests(),1);
  assert.equal(s.plivo.closed,true);assert.equal(s.sarvam.closed,true);
  const ended=await handleScriptedPhoneCallback(signed(f,s.j,'hangup',{Duration:'35'}),f.env,{now:now+40000});assert.equal(ended.status,204);
  const settled=await recoverBehaviorJob(f.env,{tenantId:tid,jobId:s.id,now:now+110000,fetcher:syntheticCdr});
  assert.equal(settled.state,'settled');const job=jobRow(f,s.id);
  assert.equal(job.result,'callback_requested');assert.equal(JSON.parse(job.result_json).fields.model,'Model A');
  assert.equal(f.r.db.prepare('SELECT kind FROM ai_behavior_followups WHERE job_id=?').get(s.id).kind,'callback');
  const list=await expect(await handleBehaviorCallJobs(req('/v1/human/ai-behavior-jobs?tenantId='+tid),f.env,clientActor,{now:now+111000}),200);
  const evidence=list.jobs.find(j=>j.id===s.id).voiceEvidence;
  assert.equal(evidence.state,'finished');assert.equal(evidence.providerBillingVerified,true);assert.equal(evidence.recognizedAudioMs,100);assert.equal(evidence.interruptions,2);assert.equal(evidence.timing.responseCount,2);
  assert.equal(JSON.stringify(evidence).includes('Model A'),false);assert.equal(JSON.stringify(evidence).includes(callUuid),false);
  assert.equal(Object.hasOwn(list.jobs.find(j=>j.id===s.id),'providerEvidence'),false);
  const adminGet=async()=>expect(await handleBehaviorCallJobs(req('/v1/human/ai-behavior-jobs?tenantId='+tid),f.env,admin,{now:now+111000}),200);
  const before=(await adminGet()).jobs.find(j=>j.id===s.id).providerEvidence;
  assert.equal(before.cdrVerified,true);assert.equal(before.cdrReportedAmount,'0.02');assert.equal(before.cdrCurrencyVerified,false);
  assert.equal(before.clientSettlementVerified,true);assert.equal(before.clientChargedSeconds,60);assert.equal(before.speechUsageVerified,true);
  assert.equal(before.plivo.actualMicros,null);assert.equal(before.sarvam.actualMicros,null);
  // Existing exact per-call expense path; the new view never creates a charge.
  f.c.db.prepare("INSERT INTO provider_financial_journal(id,provider,currency,kind,amount_micros,evidence_ref,reason,actor,created_at) VALUES('synthetic-real-cdr','plivo','USD','expense',10000,'synthetic-cdr-line','Synthetic fixture only','admin',?)").run(at);
  assert.equal((await reconcileProviderCost(f.env.CONTROL_DB,{tenantId:tid,jobId:s.id,provider:'plivo',evidenceRef:'synthetic-cdr-line',zeroCost:false},admin.id,now+111000)).ok,true);
  const after=(await adminGet()).jobs.find(j=>j.id===s.id).providerEvidence;
  assert.equal(after.plivo.actualMicros,10000);assert.equal(after.plivo.state,'operator_reconciled');assert.equal(after.sarvam.actualMicros,null);
  assert.equal(JSON.stringify(after).includes('synthetic-cdr-line'),false);assert.equal(JSON.stringify(after).includes(callUuid),false);
  const diag=await inspectCustomEvidence(async(db,sql,params)=>(db==='crm'?f.r.db:f.c.db).prepare(sql).all(...params));
  assert.equal(diag.totalReviewedJobs,1);assert.equal(diag.settledCdrJobs,1);assert.equal(diag.signedSessionMatched,1);assert.equal(diag.streamFinished,1);
  assert.equal(diag.streamWithPlaybackAck,1);assert.equal(diag.streamWithMeasuredReply,1);assert.equal(diag.streamUsageVerified,1);assert.equal(diag.clientWalletMatched,1);
  const {readAllCallingReport}=await import('../src/operations-report-routes.mjs');
  const report=await readAllCallingReport(f.env.CRM_DB,tid,{queued:0,reserved:0,submitted:0,completed:0,failed:0,blocked:0,unknown:0});
  assert.equal(report.byEngine.custom.settled,1);assert.equal(report.totals.closedRecords,1);assert.equal(report.openCustomFollowups,1);
  assert.equal(JSON.stringify(report).includes('Model A'),false);
  assert.equal(diag.plivoExpenseReconciled,1);assert.equal(diag.sarvamExpenseReconciled,0);assert.equal(diag.bothExpensesReconciled,0);assert.equal(diag.handsetQualityVerified,false);
  assert.equal(JSON.stringify(diag).includes(callUuid),false);
 }finally{f.close()}
});
test('realtime STOP persists after revocation; missing matching provider duration retains the full cost reserve',async()=>{
 const f=fixture();try{
  const s=await liveFixture(f);
  await expect(await jobReq(f,{action:'revoke',jobId:s.id},clientActor,now+7000),200);
  s.sendSarvam('transcript.final',{utterance_idx:0,text:'Please do not call me again.'});
  await until(()=>s.row().phase==='declined','durable opt-out');
  assert.equal(f.r.db.prepare('SELECT consent_status FROM leads WHERE id=?').get(lead).consent_status,'denied');
  await until(()=>s.sarvam.sent.some(x=>x.event==='end'),'stop provider');
  s.sendSarvam('session.end',{request_id:'wrong-session',audio_duration_s:0});
  await until(()=>s.doc().phoneMeta.streamState==='finished','unknown billing retained');
  assert.equal(s.doc().phoneMeta.sttDurationUnknown,1);
  const ended=await handleScriptedPhoneCallback(signed(f,s.j,'hangup',{Duration:'35'}),f.env,{now:now+40000});assert.equal(ended.status,204);
  assert.equal((await recoverBehaviorJob(f.env,{tenantId:tid,jobId:s.id,now:now+110000,fetcher:syntheticCdr})).state,'settled');
  assert.equal(jobRow(f,s.id).result,'opted_out');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_followups WHERE job_id=?').get(s.id).n,0);
 }finally{f.close()}
});

test('dedicated behavior queue funds, dials and recovers one exact reviewed job with replay-safe holds',async()=>{
 const f=fixture();try{
  setupCallFixture(f);const {v,pack}=await approvePack(f),id=await reviewJob(f,v,pack);
  const sent=[],consume=async(body,time,opts={})=>{
   let ack=0,retry=0;
   const out=await handleBehaviorQueue({queue:BEHAVIOR_TICK_QUEUE,messages:[{body,ack(){ack++},retry(){retry++}}]},f.env,{now:time,...opts});
   assert.equal(ack,1);assert.equal(retry,0);assert.equal(out.behaviorQueue.failed,0);return out.behaviorQueue;
  };
  const controller=time=>({cron:'* * * * *',scheduledTime:time});
  const network=async()=>assert.fail('unexpected provider request');
  assert.equal((await enqueueBehaviorTick(controller(now),f.env)).queriesUsed,0);
  f.env.BEHAVIOR_TICKS={async send(body){sent.push(body)},async sendBatch(messages){sent.push(...messages.map(m=>m.body))}};
  assert.equal((await enqueueBehaviorTick(controller(now),f.env)).reason,'empty');
  assert.equal(sent.length,0);
  await releaseJob(f,id);
  const t=now+60000;
  assert.deepEqual(await enqueueBehaviorTick(controller(t),f.env),{queued:true,queriesUsed:1});
  const tick=sent.shift();
  assert.equal((await consume(tick,t,{apiFetch:network,cdrFetch:network})).planned,1);
  const fund=sent.shift();
  assert.deepEqual(fund,{version:1,type:'ar3d.behavior.job',slotStartMs:t,lane:'fund',tenantId:tid,jobId:id});
  await consume(fund,t+1000,{apiFetch:network,cdrFetch:network});
  assert.equal(jobRow(f,id).state,'funded');
  const dial=sent.shift();assert.equal(dial.lane,'dial');assert.equal(dial.jobId,id);
  await consume(fund,t+1500,{apiFetch:network,cdrFetch:network});
  assert.equal(sent.length,0);assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds WHERE job_id=?').get(id).n,1);
  let posts=0;
  const apiFetch=async(url,opts)=>{posts++;assert.match(url,/\/Call\/$/);assert.equal(JSON.parse(opts.body).time_limit,180);return Response.json({request_uuid:requestUuid},{status:202})};
  await consume(dial,t+2000,{apiFetch,cdrFetch:network});
  assert.equal(jobRow(f,id).state,'submitted');
  await consume(dial,t+2500,{apiFetch,cdrFetch:network});assert.equal(posts,1);
  const j=jobRow(f,id);
  assert.equal((await handleScriptedPhoneCallback(signed(f,j,'answer'),f.env,{now:t+3000})).status,200);
  assert.equal((await handleScriptedPhoneCallback(signed(f,j,'hangup',{Duration:'35'}),f.env,{now:t+4000})).status,204);
  const end=t+120000;
  assert.equal((await enqueueBehaviorTick(controller(end),f.env)).queued,true);
  assert.equal((await consume(sent.shift(),end,{apiFetch:network,cdrFetch:network})).planned,1);
  const recovery=sent.shift();assert.equal(recovery.lane,'recover');assert.equal(recovery.jobId,id);
  await consume(recovery,end+1000,{apiFetch:network,cdrFetch:syntheticCdr});
  assert.equal(jobRow(f,id).state,'settled');
  await consume(recovery,end+2000,{apiFetch:network,cdrFetch:network});
  assert.equal((await consume(dial,t+180000,{apiFetch:network,cdrFetch:network})).discarded,1);
  assert.equal((await consume({...dial,extra:'not allowed'},t+3000,{apiFetch:network,cdrFetch:network})).discarded,1);
  assert.equal((await enqueueBehaviorTick(controller(end+60000),f.env)).reason,'empty');
  assert.equal(sent.length,0);assert.equal(posts,1);
 }finally{f.close()}
});
test('behavior queue rejects foreign queues and bounds consumption of valid batched messages',async()=>{
 const f=fixture();try{
  setupCallFixture(f);
  await assert.rejects(handleBehaviorQueue({queue:'ar3d-calling-whatsapp',messages:[]},f.env,{now}),/unexpected behavior queue/);
  const body={version:1,type:'ar3d.behavior.job',slotStartMs:now,lane:'recover',tenantId:tid,jobId:crypto.randomUUID()};
  let acks=0,retries=0,called=0;
  const messages=Array.from({length:3},()=>({body,ack(){acks++},retry(options){assert.equal(options.delaySeconds,5);retries++}}));
  const result=await handleBehaviorQueue({queue:BEHAVIOR_TICK_QUEUE,messages},f.env,{now,run:async(env,opts)=>{called++;assert.deepEqual(opts.jobScope,{tenantId:tid,jobId:body.jobId});assert.ok(opts.maxQueries<=40);return {state:'pending'}}});
  assert.equal(called,1);assert.equal(acks,1);assert.equal(retries,2);assert.equal(result.behaviorQueue.retried,2);
 }finally{f.close()}
});

test('recovery honors an interrupted durable STOP even without a new callback and never redials',async()=>{
 const f=fixture();try{
  setupCallFixture(f);const {v,pack}=await approvePack(f),id=await reviewJob(f,v,pack);
  await releaseJob(f,id);assert.equal((await fundBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+2000})).state,'funded');
  assert.equal((await dispatchBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+3000,fetcher:async()=>Response.json({request_uuid:requestUuid},{status:202})})).state,'submitted');
  const j=jobRow(f,id),row=()=>f.c.db.prepare('SELECT * FROM scripted_phone_pilots WHERE id=?').get(j.session_id);
  await handleScriptedPhoneCallback(signed(f,j,'answer'),f.env,{now:now+4000});
  // Simulate termination after a durable suppression transition, before
  // saving the opt-out in CRM. A missing STOP marker is not sufficient.
  const original=row(),doc=JSON.parse(original.survey_json);
  f.c.db.prepare("UPDATE scripted_phone_pilots SET phase='suppressing' WHERE id=?").run(j.session_id);
  const noProvider=async()=>assert.fail('no provider call before hangup');
  const recover=()=>recoverBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+6000,fetcher:noProvider});
  assert.equal((await recover()).state,'locked');
  assert.notEqual(f.r.db.prepare('SELECT consent_status FROM leads WHERE id=?').get(lead).consent_status,'denied');
  doc.phoneMeta.keypadOptOut=true;
  f.c.db.prepare('UPDATE scripted_phone_pilots SET survey_json=? WHERE id=?').run(JSON.stringify(doc),j.session_id);
  assert.equal((await recover()).state,'pending');assert.equal(row().phase,'declined');
  assert.equal(f.r.db.prepare('SELECT consent_status FROM leads WHERE id=?').get(lead).consent_status,'denied');
  assert.equal((await recover()).state,'pending');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM lead_opt_out_events WHERE tenant_id=? AND id=?').get(tid,j.session_id).n,1);
  await handleScriptedPhoneCallback(signed(f,j,'hangup',{Duration:'35'}),f.env,{now:now+40000});
  assert.equal((await recoverBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+110000,fetcher:syntheticCdr})).state,'settled');
  assert.equal(jobRow(f,id).result,'opted_out');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_followups WHERE job_id=?').get(id).n,0);
 }finally{f.close()}
});
test('queue recovery gives priority to ready closures while reserving bounded capacity for all other recovery',()=>{
 const close=Array.from({length:12},(_,i)=>'close'+i),other=Array.from({length:12},(_,i)=>'other'+i);
 assert.deepEqual(prioritizeBehaviorRecovery(close,other),[...close.slice(0,4),...other.slice(0,4)]);
 assert.deepEqual(prioritizeBehaviorRecovery(close,other.slice(0,1)),[...close.slice(0,7),other[0]]);
 assert.deepEqual(prioritizeBehaviorRecovery(close.slice(0,1),other),[close[0],...other.slice(0,7)]);
 assert.deepEqual(prioritizeBehaviorRecovery([],other),other.slice(0,8));
 assert.deepEqual(prioritizeBehaviorRecovery(close,[]),close.slice(0,8));
 assert.deepEqual(prioritizeBehaviorRecovery([],[]),[]);
});

test('realtime turn CAS honors an emergency pause inside the cached authorization interval',async()=>{
 const f=fixture();try{
  const s=await liveFixture(f);
  f.c.db.prepare("INSERT INTO calling_dispatch_pause_events(revision,paused,reason,actor,created_at) VALUES(1,1,'Synthetic emergency pause',?,?)").run(s.j.reviewed_by,new Date(now+6000).toISOString());
  s.sendSarvam('transcript.final',{utterance_idx:0,text:'yes'});
  await until(()=>s.sarvam.sent.some(x=>x.event==='end'),'paused stream stops before accepting answer');
  assert.equal(s.row().turn,0);
  s.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:0});
  await until(()=>s.doc().phoneMeta.streamState==='finished','paused stream finalizes');
  assert.equal(s.row().phase,'needs_review');assert.equal(s.requests(),1);
 }finally{f.close()}
});
test('realtime turn CAS checks the exact active tenant scope even while authorization is cached',async()=>{
 const f=fixture();try{
  const s=await liveFixture(f);
  f.c.db.prepare("UPDATE tenants SET status='suspended',suspended_from_status='active' WHERE id=?").run(tid);
  s.sendSarvam('transcript.final',{utterance_idx:0,text:'yes'});
  await until(()=>s.sarvam.sent.some(x=>x.event==='end'),'suspended tenant stream stops');
  assert.equal(s.row().turn,0);
  s.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:0});
  await until(()=>s.doc().phoneMeta.streamState==='finished','suspended stream finalizes');
  assert.equal(s.row().phase,'needs_review');assert.equal(s.requests(),1);
 }finally{f.close()}
});

test('only the pinned independently approved public recognition terms reach the consented provider connection',async()=>{
 const f=fixture();try{
  const s=await liveFixture(f,['Metro City','भिलाई','Model A-2']);
  assert.equal(s.requests(),1);
  s.sendSarvam('transcript.final',{utterance_idx:0,text:'कॉल मत करना'});
  await until(()=>s.sarvam.sent.some(x=>x.event==='end'),'opt-out ends provider');
  s.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:0});
  await until(()=>s.doc().phoneMeta.streamState==='finished','finish pinned vocabulary call');
  assert.equal(s.row().phase,'declined');
 }finally{f.close()}
});

test('extended duration is fail-closed unless operator approval and bounded Worker query capacity are both configured',()=>{
 assert.deepEqual(behaviorRealtimePolicy({}),{maxSeconds:90,activeQueries:28,extended:false});
 for(const env of [{AR3D_DISPATCH_QUERY_BUDGET:'950'},{AR3D_REALTIME_EXTENDED_APPROVED:'approved'},{AR3D_REALTIME_EXTENDED_APPROVED:'approved',AR3D_DISPATCH_QUERY_BUDGET:'399'},{AR3D_REALTIME_EXTENDED_APPROVED:'approved',AR3D_DISPATCH_QUERY_BUDGET:'1000'},{AR3D_REALTIME_EXTENDED_APPROVED:'approved',AR3D_DISPATCH_QUERY_BUDGET:'400junk'}]){
  assert.equal(realtimeDurationAllowed(env,90),true);assert.equal(realtimeDurationAllowed(env,120),false);
 }
 const env={AR3D_REALTIME_EXTENDED_APPROVED:'approved',AR3D_DISPATCH_QUERY_BUDGET:'400'};
 assert.deepEqual(behaviorRealtimePolicy(env),{maxSeconds:600,activeQueries:320,extended:true});
 assert.equal(realtimeDurationAllowed(env,600),true);assert.equal(realtimeDurationAllowed(env,630),false);assert.equal(realtimeDurationAllowed(env,91),false);
});
test('extended reviewed duration cannot be released after configured capacity is withdrawn',async()=>{
 const f=fixture();try{
  setupCallFixture(f);const {v,pack}=await approvedLivePack(f);
  f.env.AR3D_REALTIME_EXTENDED_APPROVED='approved';f.env.AR3D_DISPATCH_QUERY_BUDGET='400';f.env.AR3D_SARVAM_BUDGET_PULSE_MICROS='306800';
  const r=await expect(await jobReq(f,reviewData(v,pack,{maxSeconds:600})),201),id=r.jobIds[0];
  delete f.env.AR3D_REALTIME_EXTENDED_APPROVED;
  assert.equal((await jobReq(f,{action:'start',jobIds:[id],confirmDialing:true},clientActor,now+1000)).status,409);
  assert.equal(jobRow(f,id).state,'reviewed');
 }finally{f.close()}
});
test('funded extended realtime session survives the former 90s ceiling, commits each answer and settles after policy withdrawal',async()=>{
 const f=fixture();try{
  f.env.AR3D_REALTIME_EXTENDED_APPROVED='approved';f.env.AR3D_DISPATCH_QUERY_BUDGET='400';
  const customConfig={...liveConfig,mode:'interactive',questions:Array.from({length:12},(_,i)=>question('answer_'+(i+1),'Question '+(i+1)+'?', 'yes_no'))};
  const s=await liveFixture(f,undefined,{maxSeconds:180,customConfig});
  for(let i=0;i<12;i++){
   const checkpoint=s.checkpoint();
   s.sendPlivo('playedStream',{name:checkpoint});
   s.setClock(now+6000+(i+1)*8500);
   s.sendPlivo('media',{media:{track:'inbound',chunk:i+1,payload:btoa(String.fromCharCode(...syntheticMulaw))}});
   s.sendSarvam('transcript.final',{utterance_idx:i,text:'yes'});
   await until(()=>s.row().turn===i+1&&s.checkpoint()!==checkpoint,'extended turn '+(i+1));
  }
  assert.equal(s.row().turn,12);assert.equal(s.requests(),1);
  s.sendPlivo('playedStream',{name:s.checkpoint()});
  await until(()=>s.sarvam.sent.some(x=>x.event==='end'),'extended graceful end');
  s.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:12*syntheticMulaw.length/8000});
  await until(()=>s.doc().phoneMeta.streamState==='finished','extended verified billing');
  assert.equal(s.row().phase,'completed');assert.equal(s.doc().phoneMeta.sttDurationUnknown,0);
  delete f.env.AR3D_REALTIME_EXTENDED_APPROVED;
  const ended=await handleScriptedPhoneCallback(signed(f,s.j,'hangup',{Duration:'110'}),f.env,{now:now+114000});assert.equal(ended.status,204);
  const cdr=async()=>Response.json({call_uuid:callUuid,call_direction:'outbound',from_number:'911401234567',to_number:'919000000001',billed_duration:120,call_duration:110,total_amount:'0.04'});
  assert.equal((await recoverBehaviorJob(f.env,{tenantId:tid,jobId:s.id,now:now+180000,fetcher:cdr})).state,'settled');
  const job=jobRow(f,s.id);assert.equal(job.result,'completed');assert.equal(Object.keys(JSON.parse(job.result_json).fields).length,12);
 }finally{f.close()}
});

test('reviewed realtime capacity stays conservative by default and is bounded',()=>{
 assert.equal(realtimeConcurrencyLimit({}),20);
 for(const raw of ['', '0','101','1000','1e2','020','20junk',100])assert.equal(realtimeConcurrencyLimit({AR3D_REALTIME_REVIEWED_STREAM_SLOTS:raw}),20);
 for(const raw of ['1','10','100'])assert.equal(realtimeConcurrencyLimit({AR3D_REALTIME_REVIEWED_STREAM_SLOTS:raw}),Number(raw));
});
test('authenticated realtime rate rejection records shared backoff without redial',async()=>{
 const f=fixture();try{
  f.env.AR3D_REALTIME_REVIEWED_STREAM_SLOTS='10';
  const s=await liveFixture(f);
  s.sendSarvam('error',{code:'rate_limit_exceeded_error',status_code:429,is_fatal:true,message:'private provider detail'});
  await until(()=>f.c.db.prepare("SELECT throttled_until FROM calling_capacity_signals WHERE provider='sarvam'").get()?.throttled_until>now,'shared backoff');
  await until(()=>s.sarvam.sent.some(x=>x.event==='end'),'provider ends');
  s.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:0});
  await until(()=>s.doc().phoneMeta.streamState==='finished','terminal accounting');
  assert.equal(s.row().phase,'needs_review');assert.equal(s.requests(),1);
  assert.equal(JSON.stringify(s.doc()).includes('private provider detail'),false);
 }finally{f.close()}
});
test('explicit fatal realtime authentication error records a durable operator-review block',async()=>{
 const f=fixture();try{
  const s=await liveFixture(f);
  s.sendSarvam('error',{code:'invalid_api_key_error',status_code:401,is_fatal:true,message:'private provider detail'});
  await until(()=>f.c.db.prepare("SELECT code FROM provider_safety_events WHERE provider='sarvam' AND kind='blocked'").get()?.code==='ws_401','durable auth fault');
  await until(()=>s.sarvam.sent.some(x=>x.event==='end'),'provider ends');
  s.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:0});
  await until(()=>s.doc().phoneMeta.streamState==='finished','terminal accounting');
  assert.equal(s.row().phase,'needs_review');assert.equal(s.requests(),1);
  assert.equal(JSON.stringify(s.doc()).includes('private provider detail'),false);
 }finally{f.close()}
});
test('provider close 1003 conservatively backs off and preserves unknown cost evidence',async()=>{
 const f=fixture();try{
  const s=await liveFixture(f);
  s.sarvam.emit('close',{code:1003,reason:'provider refusal'});
  await until(()=>s.doc().phoneMeta.streamState==='finished','terminal accounting after provider close');
  assert.ok(f.c.db.prepare("SELECT throttled_until FROM calling_capacity_signals WHERE provider='sarvam'").get()?.throttled_until>now);
  assert.equal(s.row().phase,'needs_review');assert.equal(s.doc().phoneMeta.sttDurationUnknown,1);assert.equal(s.requests(),1);
 }finally{f.close()}
});

test('Super Admin sees configuration readiness reasons without exposing credentials or claiming actual provider verification',async()=>{
 const f=fixture();try{
  setupCallFixture(f);
  const get=async(user=admin)=>expect(await handleBehaviorCallJobs(req('/v1/human/ai-behavior-jobs?tenantId='+tid),f.env,user,{now}),200);
  const before=await get();
  assert.equal(before.carrierReady,true);assert.equal(before.readiness.realtimeMaxSeconds,90);assert.equal(before.readiness.configuredSharedSlots,20);
  assert.equal(before.readiness.providerAccountLiveVerified,false);
  const client=await get(clientActor);assert.equal(Object.hasOwn(client,'readiness'),false);
  const key=f.env.SARVAM_API_KEY;delete f.env.SARVAM_API_KEY;
  const noKey=await get();assert.equal(noKey.carrierReady,false);assert.equal(noKey.readiness.reason,'custom_call_configuration_required');
  f.env.SARVAM_API_KEY=key;
   delete f.env.CALLING_CONSENT_SERVICE;delete f.env.CALLING_DND_SERVICE;
   const noExternal=await get();assert.equal(noExternal.carrierReady,true);assert.notEqual(noExternal.readiness.reason,'suppression_service_required');
  f.env.AR3D_REALTIME_REVIEWED_STREAM_SLOTS='10';f.env.AR3D_REALTIME_EXTENDED_APPROVED='approved';f.env.AR3D_DISPATCH_QUERY_BUDGET='400';
  const configured=await get();assert.equal(configured.readiness.realtimeMaxSeconds,600);assert.equal(configured.readiness.configuredSharedSlots,10);assert.equal(configured.readiness.providerAccountLiveVerified,false);
  assert.equal(JSON.stringify(configured.readiness).includes(key),false);
 }finally{f.close()}
});

test('grounded live reply consent is explicit and dynamic speech uses the same reviewed voice and 8 kHz telephony codec',async()=>{
 const c={...config,mode:'conversational',questions:[],faq:[{question:'Where is the showroom located?',answer:'The showroom is located at 10 Market Road.',retrievalVersion:3}],
  voice:{delivery:'live',speaker:'default',style:'friendly',pace:.95,pauseMs:450,bargeIn:true,streamAudio:'mulaw8k',
   consentCompany:'Demo Company',streamConsentVersion:1,semanticVersion:1,groundedRepliesVersion:1}};
 const p=await behaviorVoicePlan(c);
 assert.equal(p.prompts[0].id,'system_consent');
 assert.match(p.prompts[0].text,/approved public information/);
 assert.match(p.prompts[0].text,/Press 1 to consent, or press 2 to stop all future AR3D calls to this number on behalf of any company/);
 const voice=p.voice,text='The showroom is at 10 Market Road.';
 const request=sarvamSpeechRequest({text,estimatedMicros:speechEstimateMicros(text,voice.model)},voice);
 assert.equal(request.model,'bulbul:v4-flash');
 assert.equal(request.speaker,voice.speaker);
 assert.equal(request.output_audio_codec,'mulaw');
 assert.equal(request.speech_sample_rate,8000);
 assert.equal(request.text,text);
 const {groundedRepliesVersion,...legacyVoice}=c.voice;
 const oldSemantic=await behaviorVoicePlan({...c,voice:legacyVoice});
 assert.match(oldSemantic.prompts[0].text,/selected public questions to find reviewed answers/);
});

test('funded grounded conversation generates one approved-FAQ paraphrase, synthesizes the selected voice and meters live TTS',async()=>{
 const f=fixture();try{
  f.env.SARVAM_CONVERSATION_API_KEY='synthetic-dedicated-model-key';
  f.env.AR3D_SEMANTIC_CONVERSATION_ENABLED='approved';
  f.env.AR3D_SEMANTIC_DAILY_MAX='10';
  f.env.AR3D_SEMANTIC_FUNDING_APPROVAL_REFERENCE='Synthetic grounded reply funding approval';
  f.env.AR3D_SEMANTIC_FUNDING_APPROVAL_UNTIL=new Date(now+60000).toISOString();
  const answer='The showroom is at 10 Market Road.';
  const customConfig={...liveConfig,mode:'conversational',questions:[],
   faq:[{question:'Where is the showroom located?',answer:'The showroom is at 10 Market Road.',retrievalVersion:3}],
   voice:{...liveConfig.voice,semanticVersion:1,groundedRepliesVersion:1}};
  const plan=await behaviorVoicePlan(customConfig);
  const disclosure=plan.prompts.find(x=>x.id==='system_consent')?.text||'';
  assert.match(disclosure,/स्वीकृत सार्वजनिक जानकारी/);
  assert.match(disclosure,/इसी आवाज़ में सुनाएगा/);
  assert.match(disclosure,/ए आई के बोलते समय भी/);
  let modelRequests=0,ttsRequests=0;
  const fetcherOverride=async(url,options,{sarvam})=>{
   if(url.includes('/speech-to-text-realtime/ws?'))return {status:101,webSocket:sarvam};
   if(url==='https://api.sarvam.ai/v1/chat/completions'){
    modelRequests++;assert.equal(options.headers['api-subscription-key'],f.env.SARVAM_CONVERSATION_API_KEY);
    const body=JSON.parse(options.body);
    assert.ok(body.messages[1].content.includes('showroom'));
    assert.ok(body.messages[1].content.includes('The showroom is at 10 Market Road.'));
    assert.ok(!options.body.includes(tid));
    return Response.json({model:'sarvam-105b-conversations',usage:{prompt_tokens:44,completion_tokens:13,total_tokens:57},
     choices:[{finish_reason:'stop',message:{content:JSON.stringify({kind:'answer',index:0,answer})}}]});
   }
   if(url==='https://api.sarvam.ai/text-to-speech/stream'){
    ttsRequests++;assert.equal(options.headers['api-subscription-key'],f.env.SARVAM_API_KEY);
    const body=JSON.parse(options.body);assert.equal(body.model,'bulbul:v4-flash');
    assert.equal(body.output_audio_codec,'mulaw');assert.equal(body.speech_sample_rate,8000);assert.equal(body.text,answer);
    return new Response(syntheticMulaw,{headers:{'content-type':'audio/mulaw'}});
   }
   assert.fail('unexpected grounded voice provider request '+url);
  };
  const stream=await liveFixture(f,undefined,{maxSeconds:90,customConfig,fetcherOverride});
  stream.sendSarvam('vad.speech_start');
  await until(()=>stream.plivo.sent.at(-1)?.event==='clearAudio','customer interrupts the reviewed FAQ prompt');
  stream.sendPlivo('clearedAudio');
  const before=stream.checkpoint();
  stream.sendSarvam('transcript.final',{utterance_idx:0,text:'What can you tell about the showroom?'});
  await until(()=>stream.checkpoint()!==before,'grounded generated voice checkpoint');
  assert.equal(modelRequests,1);assert.equal(ttsRequests,1);
  const generated=stream.plivo.sent.filter(x=>x.event==='playAudio');
  assert.ok(generated.length>0);
  assert.equal(generated.at(-1).media.contentType,'audio/x-mulaw');
  assert.equal(generated.at(-1).media.sampleRate,8000);
  assert.equal(stream.doc().phoneMeta.costMeterVersion,2);
  stream.plivo.close();
  await until(()=>stream.sarvam.sent.some(x=>x.event==='end'),'graceful Sarvam end request');
  stream.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:0});
  await until(()=>stream.doc().phoneMeta.streamState==='finished','grounded voice usage persisted');
  const meter=stream.doc().phoneMeta;
  assert.equal(meter.llmRequests,1);assert.equal(meter.llmInputTokens,44);assert.equal(meter.llmOutputTokens,13);
  assert.equal(meter.llmUsageUnknown,0);assert.equal(meter.ttsRequests,1);
  assert.equal(meter.ttsV4FlashCharacters,Array.from(answer).length);
  assert.equal(meter.ttsV3Characters,0);assert.equal(meter.ttsUsageUnknown,0);
 }finally{f.close()}
});

test('signed customer transfer uses one funded reviewed staff leg and independently settles both CDRs',async()=>{
 const f=fixture();try{
  setupCallFixture(f);
  f.env.AR3D_LIVE_HANDOFF_ENABLED='approved';f.env.AR3D_LIVE_HANDOFF_CARRIER_APPROVAL_REF='fictional-staff-carrier-approval';
  f.c.db.prepare("INSERT INTO ai_handoff_routes(tenant_id,revision,state,staff_user_id,staff_number,consent_ref,actor_id,created_at) VALUES(?,1,'proposed','client','+919000000002','fictional-staff-permission','client',?)").run(tid,now);
  f.c.db.prepare("INSERT INTO ai_handoff_routes(tenant_id,revision,state,staff_user_id,staff_number,consent_ref,provider_ref,expires_at,actor_id,created_at) VALUES(?,2,'approved','client','+919000000002','fictional-staff-permission',?,?,'admin',?)").run(tid,f.env.AR3D_LIVE_HANDOFF_CARRIER_APPROVAL_REF,now+86400000,now+1);
  const {v,pack}=await approvePack(f),id=await reviewJob(f,v,pack);await releaseJob(f,id);
  assert.equal((await fundBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+2000})).state,'funded');
  assert.equal((await dispatchBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+3000,fetcher:async()=>Response.json({request_uuid:requestUuid},{status:202})})).state,'submitted');
  const j=jobRow(f,id);
  await handleScriptedPhoneCallback(signed(f,j,'answer'),f.env,{now:now+4000});
  await handleScriptedPhoneCallback(signed(f,j,'behavior-consent',{Digits:'1'}),f.env,{now:now+5000});
  const record='synthetic-staff-request';
  const turn=await handleScriptedPhoneCallback(signed(f,j,'behavior-turn/0',{RecordingID:record}),f.env,{now:now+10000,fetcher:async(url)=>{
   if(url==='https://api.sarvam.ai/speech-to-text')return Response.json({transcript:'I want to speak to a human agent'});
   if(url.includes('api.plivo.com')&&url.endsWith('/Recording/'+record+'/'))return Response.json({recording_id:record,call_uuid:callUuid,recording_format:'mp3',recording_duration_ms:1400,recording_url:'https://media.plivo.com/v1/Account/'+f.env.PLIVO_AUTH_ID+'/Recording/'+record+'.mp3'});
   if(url.includes('media.plivo.com'))return new Response(bytes,{headers:{'content-type':'audio/mpeg'}});
   assert.fail('unexpected request '+url);
  }});
  assert.match(await turn.text(),/behavior-handoff/);
  const denied=await handleScriptedPhoneCallback(signed(f,j,'behavior-handoff',{To:'919000000099'}),f.env,{now:now+14000});
  assert.doesNotMatch(await denied.text(),/<Dial /);
  // A current local STOP/denial must block the handoff even when the
  // customer had earlier given reviewed consent and no external DND service exists.
  delete f.env.CALLING_CONSENT_SERVICE;delete f.env.CALLING_DND_SERVICE;
  f.r.db.prepare("UPDATE leads SET consent_status='denied' WHERE tenant_id=? AND id=?").run(tid,lead);
  const stale=await handleScriptedPhoneCallback(signed(f,j,'behavior-handoff'),f.env,{now:now+14500});
  assert.doesNotMatch(await stale.text(),/<Dial /);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_handoff_attempts WHERE job_id=?').get(id).n,0);
  f.r.db.prepare("UPDATE leads SET consent_status='unknown' WHERE tenant_id=? AND id=?").run(tid,lead);
  const offer=await handleScriptedPhoneCallback(signed(f,j,'behavior-handoff'),f.env,{now:now+15000});const xml=await offer.text();
  assert.match(xml,/<Dial /);assert.match(xml,/<Number>\+919000000002<\/Number>/);
  assert.doesNotMatch(await (await handleScriptedPhoneCallback(signed(f,j,'behavior-handoff'),f.env,{now:now+16000})).text(),/<Dial /);
  const a=f.r.db.prepare('SELECT * FROM ai_handoff_attempts WHERE job_id=?').get(id);assert.equal(a.state,'offered');
  assert.equal(f.c.db.prepare('SELECT reserved_seconds FROM tenant_minute_holds WHERE job_id=?').get(a.id).reserved_seconds,60);
  const staff='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await handleScriptedPhoneCallback(signed(f,j,'behavior-handoff-done',{DialALegUUID:callUuid,DialBLegUUID:staff,DialStatus:'completed'}),f.env,{now:now+40000});
  await handleScriptedPhoneCallback(signed(f,j,'hangup',{Duration:'35'}),f.env,{now:now+41000});
  const {recoverHandoffAttempt}=await import('../src/ai-handoff-live.mjs');
  const latest=f.r.db.prepare('SELECT * FROM ai_handoff_attempts WHERE job_id=?').get(id);
  assert.equal(latest.staff_uuid,staff);
  const {readAllCallingReport}=await import('../src/operations-report-routes.mjs');
  const blank={queued:0,reserved:0,submitted:0,completed:0,failed:0,blocked:0,unknown:0};
  const pending=await readAllCallingReport(f.env.CRM_DB,tid,blank,'shared',latest.deadline+61000);
  assert.equal(pending.staffHandoffs.total,1);assert.equal(pending.staffHandoffs.reviewDue,1);
  assert.equal(pending.totals.total,1,'staff legs must not double-count customer jobs');
  const handoffCaller=j.caller.startsWith('+')?j.caller.slice(1):j.caller;
  const handoffPrimaryCdr=()=>Response.json({call_uuid:callUuid,call_direction:'outbound',from_number:handoffCaller,
   to_number:'919000000001',billed_duration:60,call_duration:35,total_amount:'0.02'});
  assert.equal(await recoverHandoffAttempt(f.env,latest,{now:now+110000,fetcher:async url=>url.endsWith('/'+staff+'/')
   ?Response.json({call_uuid:staff,parent_call_uuid:callUuid,call_direction:'outbound',from_number:handoffCaller,
     to_number:'919000000002',billed_duration:30,call_duration:10,total_amount:'0.01'})
   :handoffPrimaryCdr()}),'settled');
  assert.equal(f.c.db.prepare('SELECT charged_seconds FROM tenant_minute_holds WHERE job_id=?').get(a.id).charged_seconds,30);
  assert.equal((await recoverBehaviorJob(f.env,{tenantId:tid,jobId:id,now:now+111000,fetcher:syntheticCdr})).state,'settled');
  assert.equal(f.c.db.prepare('SELECT charged_seconds FROM tenant_minute_holds WHERE job_id=?').get(id).charged_seconds,60);
  const report=await readAllCallingReport(f.env.CRM_DB,tid,blank,'shared',latest.deadline+61000);
  assert.equal(report.staffHandoffs.settled,1);assert.equal(report.staffHandoffs.reviewDue,0);assert.equal(report.totals.total,1);
  const adminGet=async(user=admin)=>expect(await handleBehaviorCallJobs(req('/v1/human/ai-behavior-jobs?tenantId='+tid),f.env,user,{now:now+112000}),200);
  const before=(await adminGet()).jobs.find(j=>j.id===id);
  const e=before.staffProviderEvidence;
  assert.equal(e.reservationId,a.id);assert.equal(e.cdrVerified,true);assert.equal(e.cdrReportedAmount,'0.01');assert.equal(e.clientSettlementVerified,true);assert.equal(e.clientChargedSeconds,30);
  assert.equal(e.cdrCurrencyVerified,false);assert.equal(e.plivo.actualMicros,null);assert.equal(e.speechGeneratedOnStaffLeg,false);
  assert.equal(before.providerEvidence.clientChargedSeconds,60);
  assert.equal(Object.hasOwn((await adminGet(clientActor)).jobs.find(j=>j.id===id),'staffProviderEvidence'),false);
  f.c.db.prepare("INSERT INTO provider_financial_journal(id,provider,currency,kind,amount_micros,evidence_ref,reason,actor,created_at) VALUES('synthetic-staff-cost','plivo','USD','expense',5000,'synthetic-staff-cdr-line','Synthetic fixture only','admin',?)").run(at);
  assert.equal((await reconcileProviderCost(f.env.CONTROL_DB,{tenantId:tid,jobId:a.id,provider:'plivo',evidenceRef:'synthetic-staff-cdr-line',zeroCost:false},admin.id,now+112000)).ok,true);
  const after=(await adminGet()).jobs.find(j=>j.id===id);
  assert.equal(after.staffProviderEvidence.plivo.actualMicros,5000);assert.equal(after.providerEvidence.plivo.actualMicros,null);
  for(const hidden of [staff,callUuid,'synthetic-staff-cdr-line','+919000000002'])assert.ok(!JSON.stringify(after.staffProviderEvidence).includes(hidden));
 }finally{f.close()}
});

test('signed live STOP while a paid FAQ model response is pending prevents a second paid TTS request and retains usage evidence',async()=>{
 const f=fixture();try{
  f.env.SARVAM_CONVERSATION_API_KEY='synthetic-dedicated-model-key';
  f.env.AR3D_SEMANTIC_CONVERSATION_ENABLED='approved';
  f.env.AR3D_SEMANTIC_DAILY_MAX='10';
  f.env.AR3D_SEMANTIC_FUNDING_APPROVAL_REFERENCE='Synthetic grounded reply funding approval';
  f.env.AR3D_SEMANTIC_FUNDING_APPROVAL_UNTIL=new Date(now+60000).toISOString();
  const answer='The showroom is at 10 Market Road.';
  const customConfig={...liveConfig,mode:'conversational',questions:[],
   faq:[{question:'Where is the showroom located?',answer,retrievalVersion:3}],
   voice:{...liveConfig.voice,semanticVersion:1,groundedRepliesVersion:1}};
  let modelRequests=0,ttsRequests=0,release;
  const pending=new Promise(resolve=>{release=resolve});
  const fetcherOverride=async(url,options,{sarvam})=>{
   if(url.includes('/speech-to-text-realtime/ws?'))return {status:101,webSocket:sarvam};
   if(url==='https://api.sarvam.ai/v1/chat/completions'){
    modelRequests++;await pending;
    return Response.json({model:'sarvam-105b-conversations',usage:{prompt_tokens:44,completion_tokens:13,total_tokens:57},
     choices:[{finish_reason:'stop',message:{content:JSON.stringify({kind:'answer',index:0,answer})}}]});
   }
   if(url==='https://api.sarvam.ai/text-to-speech/stream'){ttsRequests++;return new Response(syntheticMulaw,{headers:{'content-type':'audio/mulaw'}})}
   assert.fail('unexpected provider request');
  };
  const stream=await liveFixture(f,undefined,{maxSeconds:90,customConfig,fetcherOverride});
  stream.sendSarvam('vad.speech_start');
  await until(()=>stream.plivo.sent.at(-1)?.event==='clearAudio','customer interrupts the reviewed FAQ prompt');
  stream.sendPlivo('clearedAudio');
  stream.sendSarvam('transcript.final',{utterance_idx:0,text:'What can you tell about the showroom?'});
  try{
   await until(()=>modelRequests===1,'paid model request pending');
   stream.sendSarvam('transcript.final',{utterance_idx:1,text:'Please do not call me again.'});
  }finally{release()}
  await until(()=>stream.row().phase==='declined','durable opt-out');
  await until(()=>stream.sarvam.sent.some(x=>x.event==='end'),'stop provider');
  stream.sendSarvam('session.end',{request_id:'synthetic-realtime-stt',audio_duration_s:0});
  await until(()=>stream.doc().phoneMeta.streamState==='finished','usage persisted');
  assert.equal(ttsRequests,0);assert.equal(stream.doc().phoneMeta.llmRequests,1);
  assert.equal(stream.doc().phoneMeta.llmInputTokens,44);assert.equal(stream.doc().phoneMeta.llmOutputTokens,13);
  assert.equal(stream.doc().phoneMeta.ttsRequests,0);assert.equal(stream.row().turn,0);
  assert.equal(f.r.db.prepare('SELECT consent_status FROM leads WHERE id=?').get(lead).consent_status,'denied');
 }finally{f.close()}
});
