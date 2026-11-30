import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from '../src/index.mjs';
import {fixture,tid,at} from './helpers/calling-fixture.mjs';
import {newSession,COOKIE} from '../src/human-auth.mjs';
import {defaultIndustryAgentDraft} from '../src/industry-template-catalog.mjs';
import {js} from '../src/app-assets.mjs';
const base='/v1/human/',origin='https://app.example.invalid';
const other='77777777-7777-4777-8777-777777777777';
const call=(f,token,path,method='GET',data,validOrigin=true)=>worker.fetch(new Request(origin+base+path,{
 method,headers:{cookie:COOKIE+'='+token,...(validOrigin?{origin}:{}),...(data?{'content-type':'application/json'}:{})},
 ...(data?{body:JSON.stringify(data)}:{})
}),f.env);
async function ok(r,status){assert.equal(r.status,status,await r.clone().text());return r.json()}
test('Super Admin can configure any active client, freeze and rehearse the exact draft, without a membership or side effects',async()=>{
 const f=fixture();
 try{
  const token=await newSession(f.env.CONTROL_DB,'admin'),client=await newSession(f.env.CONTROL_DB,'client'),viewer=await newSession(f.env.CONTROL_DB,'viewer');
  f.c.db.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?, 'foreign','Foreign client','starter','shared','active',?,?)").run(other,at,at);
  assert.equal(f.c.db.prepare("SELECT COUNT(*) AS n FROM tenant_memberships WHERE user_id='admin'").get().n,0);
  const config=defaultIndustryAgentDraft('school_admission_v1','Synthetic client');
  const endpoint='ai-flows';
  const created=await ok(await call(f,token,endpoint,'POST',{tenantId:other,config}),201);
  const id=created.draft.id;
  assert.equal(created.draft.callable,false);
  assert.equal((await call(f,client,endpoint+'/'+id+'?tenantId='+other)).status,403);
  assert.equal((await call(f,viewer,endpoint,'POST',{tenantId:tid,config})).status,403);
  assert.equal((await call(f,token,endpoint,'POST',{tenantId:other,config},false)).status,403);
  const changed={...config,questions:['Which class?','Would you like a callback?']};
  assert.equal((await ok(await call(f,token,endpoint+'/'+id,'PATCH',{tenantId:other,baseRevision:1,config:changed}),200)).revision,2);
  assert.equal((await call(f,token,endpoint+'/'+id,'PATCH',{tenantId:other,baseRevision:1,config})).status,409);
  const list=await ok(await call(f,token,endpoint+'?tenantId='+other),200);
  assert.equal(list.drafts.length,1);
  assert.equal((await ok(await call(f,token,endpoint+'?tenantId='+tid),200)).drafts.length,0);
  const simulation=await ok(await call(f,token,endpoint+'/'+id+'/simulate','POST',{tenantId:other,answers:['Class 5','Yes']}),200);
  assert.equal(simulation.status,'simulated_complete');
  const frozen=await ok(await call(f,token,'ai-flow-snapshots','POST',{tenantId:other,flowId:id,baseRevision:2}),201);
  const version=frozen.snapshot.id;
  assert.equal(frozen.snapshot.liveApproved,false);
  const rehearsal=await ok(await call(f,token,'ai-flow-snapshots/'+version+'/voice-turn-preview','POST',{tenantId:other,answers:['Class 5','Yes']}),200);
  assert.equal(rehearsal.providerRequests,0);
  assert.ok(rehearsal.transcript.some(t=>t.text==='Which class?'));
  assert.equal((await call(f,token,'ai-flow-snapshots/'+version+'/review','POST',{tenantId:other,decision:'simulation_reviewed',reason:'Self review',acknowledgeSimulationOnly:true})).status,409);
  const launch=await ok(await call(f,token,'industry-launch-requests','POST',{tenantId:other,snapshotId:version,acknowledgeProductionReview:true}),201);
  assert.equal(launch.callable,false);
  assert.equal((await call(f,token,'industry-launch-requests/'+launch.requestId+'/review','POST',{tenantId:other,decision:'configuration_reviewed',reference:'Self review',acknowledgeNoCalling:true})).status,403);
  for(const table of ['scripted_phone_pilots','calling_agent_publications','voice_call_routes','tenant_minute_holds','provider_cost_reservations']){
   assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n,0,table);
  }
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,0);
  const profile=await ok(await call(f,token,'industry-profiles','PATCH',{tenantId:other,industryCode:'school',baseRevision:0}),200);
  assert.equal(profile.revision,1);
  f.c.db.prepare("UPDATE human_mfa_settings SET enabled_at=? WHERE user_id='admin'").run(new Date(Date.now()+10000).toISOString());
  assert.equal((await call(f,token,endpoint+'?tenantId='+other)).status,403);
  assert.equal((await call(f,token,endpoint+'/'+id+'/simulate','POST',{tenantId:other,answers:[]})).status,403);
 }finally{f.close()}
});
test('AI Behavior navigation is available in Super Admin and retains client editor route',()=>{
 assert.doesNotThrow(()=>new vm.Script(js));
 assert.match(js,/\['behavior','AI Behavior','spark'/);
 assert.match(js,/behavior:\(\)=>adminBehaviorPanel\(area,client\)/);
 assert.match(js,/industryAgentPanel\(t.id,drafts,'super_admin'\)/);
 assert.match(js,/Search clients for AI Behavior/);
 assert.match(js,/Independent frozen-version review/);
 assert.match(js,/industryAgentPanel\(id,section,d.role\)/);
});
