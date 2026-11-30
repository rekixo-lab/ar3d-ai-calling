import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,at,now,admin,client} from './helpers/calling-fixture.mjs';
import {handleAiBehaviorRequest} from '../src/ai-behavior-routes.mjs';
import {handleAiBehaviorVoiceRequest,readApprovedBehaviorPack,readPinnedBehaviorPrompt} from '../src/ai-behavior-voice-routes.mjs';
import {behaviorVoicePlan,sarvamSpeechRequest} from '../src/ai-behavior-voice-plan.mjs';
import {syncManualBalance,readManualBalances} from '../src/manual-provider-balances.mjs';
import {resolveFundingEnv,resolvedFunding} from '../src/provider-funding.mjs';
import {providerBudgetPosition,reserveBudgetedMinutes} from '../src/provider-cost-reservations.mjs';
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
  async get(key){const a=objects.get(key);return a?{body:new Response(a.bytes).body,size:a.bytes.length,httpMetadata:a.httpMetadata}:null}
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
 return handleAiBehaviorVoiceRequest(req('/v1/human/ai-behavior-voice/'+v.id+'/'+v.revision+op+'?tenantId='+t,method,payload,options.headers),f.env,user,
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
test('speech plan pins the same voice, typed replies, FAQs and system prompts; no customer data synthesis',async()=>{
 const q={field:'interest',text:'Interested?',type:'yes_no',choices:[],when:null,rules:[{equals:'no',reply:'Thank you for your time.',action:'end'}],retries:1,optional:false};
 const c={...config,mode:'conversational',language:'hi-en',questions:[q],faq:[{question:'Hours?',answer:'Ten to six.'}]};
 const p=await behaviorVoicePlan(c);
 assert.equal(p.voice.model,'bulbul:v4-flash');assert.equal(p.voice.speaker,'simran_enhi_customer');
 assert.deepEqual(p.prompts.map(x=>x.id),['greeting','information','question_1','question_1_reply_1','faq_1','closing','system_optout','system_retry','system_unknown','system_more']);
 for(const prompt of p.prompts){const r=sarvamSpeechRequest(prompt,p.voice);assert.equal(r.speaker,p.voice.speaker);assert.equal(r.pace,0.95);assert.equal(r.output_audio_codec,'mp3');assert.equal(r.text,prompt.text)}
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
