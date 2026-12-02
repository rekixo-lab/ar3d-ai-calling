import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.mjs';
import {buildPlivoReadinessSnapshot,productionSetupActions} from '../src/launch-readiness-routes.mjs';
import {inspectScriptedPromptPack,inspectInternalPilotLead} from '../src/scripted-phone-pilot.mjs';
import {fixture} from './helpers/calling-fixture.mjs';
import {newSession,COOKIE} from '../src/human-auth.mjs';

const origin='https://calling.example.test';
function request(token,{method='GET',query=''}={}){
 return new Request(origin+'/v1/human/launch-readiness'+query,{
  method,headers:{...(token?{cookie:COOKIE+'='+token}:{}),
   ...(method!=='GET'?{origin}:{} )}
 });
}
test('Plivo go-live readiness is unavailable without login, Super Admin and current MFA',async()=>{
 const f=fixture();
 try{
  // Non-admin callers must not probe private R2 audio metadata at all.
  f.env.RECORDINGS={head:()=>assert.fail('Unauthorized private R2 HEAD'),
   get:()=>assert.fail('Unauthorized R2 audio read')};
  assert.equal((await worker.fetch(request(null),f.env)).status,401);
  const client=await newSession(f.env.CONTROL_DB,'client'),
    viewer=await newSession(f.env.CONTROL_DB,'viewer');
  assert.equal((await worker.fetch(request(client),f.env)).status,403);
  assert.equal((await worker.fetch(request(viewer),f.env)).status,403);
  const admin=await newSession(f.env.CONTROL_DB,'admin');
  f.c.db.prepare("UPDATE human_mfa_settings SET enabled_at=NULL WHERE user_id='admin'").run();
  assert.equal((await worker.fetch(request(admin),f.env)).status,403);
 }finally{f.close()}
});

test('MFA Super Admin sees nonsecret configuration checks and honest launch blockers without DB writes',async()=>{
 const f=fixture();
 try{
  const admin=await newSession(f.env.CONTROL_DB,'admin');
  const beforeControl=f.c.db.prepare('SELECT total_changes() AS n').get().n,
    beforeCrm=f.r.db.prepare('SELECT total_changes() AS n').get().n;
  const audioHeads=[];
  const env={...f.env,
   PLIVO_AUTH_ID:'TESTAUTH12345',PLIVO_AUTH_TOKEN:'syntheticPlivoToken123456789ABC',
   AR3D_PLIVO_CALLER_NUMBER:'+919000000008',AR3D_PLIVO_RECORDING_AUTH:'confirmed',
   AR3D_SCRIPTED_PILOT_ORIGIN:origin,AR3D_SCRIPTED_PILOT_ENABLED:'enabled',
   AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER:'+919000000009',
   AR3D_SCRIPTED_PILOT_TENANT_ID:'11111111-1111-4111-8111-111111111111',
   AR3D_SCRIPTED_PILOT_LEAD_ID:'33333333-3333-4333-8333-333333333333',
   AR3D_SCRIPTED_CAMPAIGNS_ENABLED:'enabled',
   SARVAM_API_KEY:'synthetic-sarvam-credential-123',
   AR3D_FUNDED_CAMPAIGN_DISPATCH:'approved',AR3D_FUNDED_CUMULATIVE_SECONDS:'123456789',AR3D_PLIVO_FUNDED_CUMULATIVE_SECONDS:'123456789',AR3D_SARVAM_FUNDED_CUMULATIVE_SECONDS:'123456789',AR3D_PLIVO_BUDGET_CURRENCY:'USD',AR3D_PLIVO_BUDGET_CEILING_MICROS:'600000000',AR3D_PLIVO_BUDGET_PULSE_MICROS:'10000',AR3D_SARVAM_BUDGET_CURRENCY:'INR',AR3D_SARVAM_BUDGET_CEILING_MICROS:'6000000000',AR3D_SARVAM_BUDGET_PULSE_MICROS:'100000',
   RECORDINGS:{get:async()=>assert.fail('Never read audio bytes'),head:async key=>{
    assert.match(key,/^scripted-phone-pilot\/(?:hi|en)\/[A-Za-z-]+\.mp3$/);
    audioHeads.push(key);
    return {size:4};
   }}
  };
  const response=await worker.fetch(request(admin),env);
  assert.equal(response.status,200,await response.clone().text());
  assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();
  assert.equal(data.provider,'Plivo');
  assert.equal(data.mode,'prelaunch_read_only');
  assert.equal(data.canClaimProductionReady,false);
  assert.equal(data.credentialsValidatedWithProvider,false);
  assert.equal(data.kycStatusVerified,false);
  assert.equal(data.customerCallsAuthorizedByThisReport,false);
  assert.equal(data.liveCallAttempted,false);
  assert.equal(data.realTimeConversationImplemented,false,'unrestricted world-knowledge LLM remains intentionally unsupported');
  assert.equal(data.groundedRealTimeConversationImplemented,true);
  assert.equal(data.scriptedCallingImplemented,true);
  assert.deepEqual(data.internalLead,{state:'lead_unavailable',ready:false});
  assert.equal(data.setupActions.find(x=>x.id==='recipient_match').ready,false);
  assert.equal(data.environment.length,13);
  assert.ok(data.environment.every(x=>x.configured));
  assert.equal(audioHeads.length,24,'11 essential clips plus optional retry per language');
  assert.deepEqual(data.audioPacks.map(pack=>[pack.language,pack.requiredTotal,pack.requiredReady,
    pack.optionalRepeat,pack.ready]),[['hi',11,11,'present',true],['en',11,11,'present',true]]);
  assert.ok(data.audioPacks.every(pack=>pack.scope==='internal_pilot'));
  assert.ok(audioHeads.every(key=>key.startsWith('scripted-phone-pilot/')));
  assert.ok(data.engineering.some(x=>x.id==='grounded_voice_replies'&&x.ready===true));
  assert.ok(data.engineering.some(x=>x.id==='open_conversation'&&x.ready===false));
  assert.equal(data.commercialControls.groundedVoiceRepliesImplemented,true);
  assert.equal(data.commercialControls.groundedVoiceRepliesReady,false,'separate conversation key and written funding approval are absent');
  assert.equal(data.setupActions.find(x=>x.id==='semantic_faq').ready,false);
  for(const id of ['first_party_consent_suppression','industry_notice_issuers','semantic_faq','razorpay_live','gst_irp_live',
    'backup_restore','custom_ai_acceptance','live_staff_transfer','independent_security_review'])
   assert.ok(data.setupActions.some(x=>x.id===id),id+' readiness action missing');
  assert.equal(data.setupActions.find(x=>x.id==='first_party_consent_suppression').ready,true,'first-party CRM and suppression D1 bindings are present');
  assert.equal(data.setupActions.find(x=>x.id==='razorpay_live').ready,false);
  assert.equal(data.setupActions.find(x=>x.id==='gst_irp_live').ready,false);
  assert.equal(data.setupActions.find(x=>x.id==='backup_restore').ready,false);
  assert.equal(data.setupActions.find(x=>x.id==='custom_ai_acceptance').ready,false);
  assert.equal(data.commercialControls.firstPartyConsentConfigured,true);
  assert.equal(data.commercialControls.firstPartySuppressionConfigured,true);
  assert.equal(data.commercialControls.privateIssuerKeyRegistryPresent,false);
  assert.ok(data.external.some(x=>x.id==='india_kyc'&&x.verified===false));
  const text=JSON.stringify(data);
  for(const secret of [env.SARVAM_API_KEY,env.AR3D_FUNDED_CUMULATIVE_SECONDS,env.PLIVO_AUTH_ID,env.PLIVO_AUTH_TOKEN,env.AR3D_PLIVO_CALLER_NUMBER,
    env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER,env.AR3D_SCRIPTED_PILOT_TENANT_ID])
    assert.ok(!text.includes(secret),'private configuration leaked');
  assert.equal(f.c.db.prepare('SELECT total_changes() AS n').get().n,beforeControl);
  assert.equal(f.r.db.prepare('SELECT total_changes() AS n').get().n,beforeCrm);
  for(const table of ['calls','calling_jobs','scripted_phone_pilots'])
   assert.equal((table==='scripted_phone_pilots'?f.c.db:f.r.db).prepare('SELECT COUNT(*) AS n FROM '+table).get().n,0);
 }finally{f.close()}
});

test('Missing credentials cannot be confused with provider approval; GET is strictly read-only',async()=>{
 const f=fixture();
 try{
  const admin=await newSession(f.env.CONTROL_DB,'admin');
  const res=await worker.fetch(request(admin),f.env);
  assert.equal(res.status,200);
  const data=await res.json();
  assert.equal(data.environment.filter(x=>x.configured).length,0);
  assert.equal(data.canClaimProductionReady,false);
  assert.equal(data.audioPacks.length,2);
  assert.ok(data.audioPacks.every(x=>x.ready===false&&x.requiredReady===0&&
   x.unavailable.length===11&&x.optionalRepeat==='unavailable'));
  assert.equal((await worker.fetch(request(admin,{method:'POST'}),f.env)).status,405);
  for(const query of ['?enableCalling=true','?tenantId=11111111-1111-4111-8111-111111111111'])
   assert.equal((await worker.fetch(request(admin,{query}),f.env)).status,400);
 }finally{f.close()}
});
test('Readiness pure function cannot be coerced into a live or KYC-approved status',()=>{
 const evil={PLIVO_AUTH_ID:'VALIDAUTHID',PLIVO_AUTH_TOKEN:'X'.repeat(40),
  AR3D_PLIVO_CALLER_NUMBER:'+919999999999',
  AR3D_PLIVO_RECORDING_AUTH:'confirmed',AR3D_SCRIPTED_PILOT_ENABLED:'enabled',
  AR3D_SCRIPTED_CAMPAIGNS_ENABLED:'enabled',SARVAM_API_KEY:'synthetic-key',
  RECORDINGS:{get(){},head(){}}};
 const report=buildPlivoReadinessSnapshot(evil);
 assert.equal(report.canClaimProductionReady,false);
 assert.equal(report.credentialsValidatedWithProvider,false);
 assert.equal(report.kycStatusVerified,false);
 assert.equal(report.engineering.filter(x=>!x.ready).length,4);
});

test('grounded natural voice readiness requires a distinct model key, reviewed speech, funding and bounded limits',()=>{
 const now=Date.now();
 const env={
  SARVAM_API_KEY:'synthetic-speech-key-distinct',
  SARVAM_CONVERSATION_API_KEY:'synthetic-conversation-key-distinct',
  AR3D_SEMANTIC_CONVERSATION_ENABLED:'approved',
  AR3D_SEMANTIC_FUNDING_APPROVAL_REFERENCE:'synthetic-written-funding-approval',
  AR3D_SEMANTIC_DAILY_MAX:'10',
  AR3D_SEMANTIC_FUNDING_APPROVAL_UNTIL:new Date(now+3600000).toISOString(),
  AR3D_CAMPAIGN_SARVAM_DISCLOSURE:'approved',
  AR3D_FUNDED_CAMPAIGN_DISPATCH:'approved',
  AR3D_FUNDED_CUMULATIVE_SECONDS:'900',AR3D_PLIVO_FUNDED_CUMULATIVE_SECONDS:'900',AR3D_SARVAM_FUNDED_CUMULATIVE_SECONDS:'900',
  AR3D_PLIVO_BUDGET_CURRENCY:'INR',AR3D_PLIVO_BUDGET_CEILING_MICROS:'100000000',AR3D_PLIVO_BUDGET_PULSE_MICROS:'224200',
  AR3D_SARVAM_BUDGET_CURRENCY:'INR',AR3D_SARVAM_BUDGET_CEILING_MICROS:'100000000',AR3D_SARVAM_BUDGET_PULSE_MICROS:'3100000'
 };
 const report=buildPlivoReadinessSnapshot(env);
 assert.equal(report.commercialControls.groundedVoiceRepliesImplemented,true);
 assert.equal(report.commercialControls.groundedVoiceRepliesReady,true);
 assert.equal(productionSetupActions(report).find(x=>x.id==='semantic_faq').ready,true);
 assert.equal(buildPlivoReadinessSnapshot({...env,SARVAM_CONVERSATION_API_KEY:env.SARVAM_API_KEY}).commercialControls.groundedVoiceRepliesReady,false);
 assert.equal(buildPlivoReadinessSnapshot({...env,AR3D_SEMANTIC_CONVERSATION_ENABLED:'disabled'}).commercialControls.groundedVoiceRepliesReady,false);
 const expired=buildPlivoReadinessSnapshot({...env,AR3D_SEMANTIC_FUNDING_APPROVAL_UNTIL:new Date(now-1000).toISOString()});
 assert.equal(expired.commercialControls.groundedVoiceRepliesReady,false);
 assert.equal(expired.commercialControls.semanticFundingConfigured,false);
 assert.equal(productionSetupActions(expired).find(x=>x.id==='semantic_faq').ready,false);
 assert.equal(report.canClaimProductionReady,false,'grounded replies never imply telecom, KYC or live acceptance');
});

test('Read-only pack check distinguishes complete, missing, invalid and R2-outage recordings',async()=>{
 const seen=[];
 const env={RECORDINGS:{head:async key=>{
  seen.push(key);
  if(key==='scripted-phone-pilot/hi/repeat.mp3')return null;
  if(key==='scripted-phone-pilot/hi/location.mp3')return {size:524289};
  if(key==='scripted-phone-pilot/hi/budgetInr.mp3')throw Error('private infrastructure details');
  return {size:4000};
 }}};
 const hi=await inspectScriptedPromptPack(env,'hi');
 assert.equal(hi.requiredTotal,11);
 assert.equal(hi.requiredReady,9);
 assert.equal(hi.ready,false);
 assert.deepEqual(hi.missing,[]);
 assert.deepEqual(hi.invalid,['location.mp3']);
 assert.deepEqual(hi.unavailable,['budgetInr.mp3']);
 assert.equal(hi.optionalRepeat,'missing');
 assert.equal(seen.length,12);
 assert.ok(seen.every(key=>key.startsWith('scripted-phone-pilot/hi/')));
 assert.ok(!JSON.stringify(hi).includes('private infrastructure details'));
 await assert.rejects(inspectScriptedPromptPack(env,'fr'),/invalid audio pack language/);
 const en=await inspectScriptedPromptPack(env,'en');
 assert.equal(en.requiredReady,11);
 assert.equal(en.optionalRepeat,'present');
 assert.equal(en.ready,true);
 const unavailable=await inspectScriptedPromptPack({RECORDINGS:{
  head:async()=>{throw Error('R2 outage with sensitive error')}
 }},'hi');
 assert.equal(unavailable.ready,false);
 assert.equal(unavailable.unavailable.length,11);
 assert.equal(unavailable.optionalRepeat,'unavailable');
 assert.ok(!JSON.stringify(unavailable).includes('sensitive error'));
});

test('internal target preflight is read-only, safe with pilot disabled, and rejects wrong or blocked targets',async()=>{
 const f=fixture();
 try{
  const tenant=f.c.db.prepare('SELECT id FROM tenants LIMIT 1').get().id;
  const lead=f.r.db.prepare('SELECT id,mobile_e164 FROM leads WHERE tenant_id=?').get(tenant);
  const env={...f.env,AR3D_SCRIPTED_PILOT_TENANT_ID:tenant,
   AR3D_SCRIPTED_PILOT_LEAD_ID:lead.id,AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER:lead.mobile_e164};
  const before=f.r.db.prepare('SELECT total_changes() AS n').get().n;
  assert.deepEqual(await inspectInternalPilotLead(env),{state:'matched',ready:true});
  assert.deepEqual(await inspectInternalPilotLead({...env,AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER:'+915000000001'}),{state:'configuration_missing',ready:false});
  assert.deepEqual(await inspectInternalPilotLead({...env,AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER:'+919000000009'}),{state:'lead_unavailable',ready:false});
  assert.deepEqual(await inspectInternalPilotLead({...env,AR3D_SCRIPTED_PILOT_TENANT_ID:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}),{state:'tenant_unavailable',ready:false});
  assert.equal(f.r.db.prepare('SELECT total_changes() AS n').get().n,before);
  f.r.db.prepare("UPDATE leads SET consent_status='denied' WHERE tenant_id=? AND id=?").run(tenant,lead.id);
  assert.deepEqual(await inspectInternalPilotLead(env),{state:'lead_unavailable',ready:false});
 }finally{f.close()}
});
