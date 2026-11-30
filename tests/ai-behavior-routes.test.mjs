import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.mjs';
import {fixture,tid,at} from './helpers/calling-fixture.mjs';
import {newSession,COOKIE} from '../src/human-auth.mjs';
const endpoint='/v1/human/ai-behaviors',origin='https://app.example.invalid';
const other='77777777-7777-4777-8777-777777777777';
const call=(f,token,path=endpoint,method='GET',payload,validOrigin=true)=>worker.fetch(new Request(origin+path,{
 method,headers:{cookie:COOKIE+'='+token,...(validOrigin?{origin}:{}),...(payload?{'content-type':'application/json'}:{})},
 ...(payload?{body:JSON.stringify(payload)}:{})
}),f.env);
const config={schemaVersion:1,category:'Automobile service',purpose:'Service reminder',name:'Fictional AI',mode:'announcement',language:'en',greeting:'Hello, I am the AI assistant.',information:'Our service center is open on Monday.',questions:[],faq:[],closing:'Thank you.',voice:{delivery:'hybrid',speaker:'default',style:'friendly',pace:0.95,pauseMs:450,bargeIn:true}};
async function ok(response,status){assert.equal(response.status,status,await response.clone().text());return response.json()}
test('Super Admin custom behavior drafts are tenant scoped, immutable, versioned and rehearsable',async()=>{
 const f=fixture();
 try{
  const admin=await newSession(f.env.CONTROL_DB,'admin'),client=await newSession(f.env.CONTROL_DB,'client'),viewer=await newSession(f.env.CONTROL_DB,'viewer');
  f.c.db.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?, 'other','Other client','starter','shared','active',?,?)").run(other,at,at);
  const q='?tenantId='+tid;
  assert.equal((await call(f,client,endpoint+q)).status,403);
  assert.equal((await call(f,viewer,endpoint,'POST',{tenantId:tid,config})).status,403);
  assert.equal((await call(f,admin,endpoint,'POST',{tenantId:tid,config},false)).status,403);
  assert.equal((await call(f,admin,endpoint,'POST',{tenantId:tid,config:{...config,callable:true}})).status,400);
  const v1=(await ok(await call(f,admin,endpoint,'POST',{tenantId:tid,config}),201)).version;
  assert.equal(v1.revision,1);assert.equal(v1.callable,false);
  const detail=endpoint+'/'+v1.id;
  assert.equal((await call(f,admin,detail+'?tenantId='+other)).status,404);
  assert.equal((await ok(await call(f,admin,endpoint+'?tenantId='+other),200)).agents.length,0);
  const config2={...config,information:'Our service center is open on Tuesday.'};
  const v2=(await ok(await call(f,admin,detail,'PATCH',{tenantId:tid,baseRevision:1,config:config2}),200)).version;
  assert.equal(v2.revision,2);assert.notEqual(v2.digest,v1.digest);
  assert.equal((await call(f,admin,detail,'PATCH',{tenantId:tid,baseRevision:1,config})).status,409);
  const history=await ok(await call(f,admin,detail+q+'&revision=1'),200);
  assert.equal(history.version.config.information,config.information);
  assert.equal(history.latestRevision,2);assert.deepEqual(history.history.map(v=>v.revision),[2,1]);
  const list=await ok(await call(f,admin,endpoint+q),200);
  assert.equal(list.agents.length,1);assert.equal(list.agents[0].revision,2);
  const p=await ok(await call(f,admin,detail+'/rehearse','POST',{tenantId:tid,revision:1,answers:[]}),200);
  assert.equal(p.status,'completed');assert.equal(p.version.revision,1);assert.ok(p.transcript.some(t=>t.text===config.information));
  assert.equal(p.providerRequests,0);assert.equal(p.crmMutations,0);assert.equal(p.walletCharges,0);
  assert.throws(()=>f.c.db.prepare("UPDATE ai_behavior_versions SET config_json='{}' WHERE tenant_id=?").run(tid),/immutable/);
  assert.throws(()=>f.c.db.prepare('DELETE FROM ai_behavior_versions WHERE tenant_id=?').run(tid),/immutable/);
  assert.throws(()=>f.c.db.prepare('INSERT INTO ai_behavior_versions SELECT tenant_id,agent_id,4,config_json,config_sha256,created_by,created_at FROM ai_behavior_versions WHERE tenant_id=? AND revision=2').run(tid),/advance once/);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_versions').get().n,2);
  for(const name of ['scripted_phone_pilots','calling_agent_publications','voice_call_routes','tenant_minute_holds','provider_cost_reservations'])assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM '+name).get().n,0,name);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,0);
  f.c.db.prepare("UPDATE human_mfa_settings SET enabled_at=? WHERE user_id='admin'").run(new Date(Date.now()+10000).toISOString());
  assert.equal((await call(f,admin,endpoint+q)).status,403);
 }finally{f.close()}
});
