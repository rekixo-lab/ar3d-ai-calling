import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,lead,at,now,client,admin} from './helpers/calling-fixture.mjs';
import {handleCrmRequest} from '../src/crm-routes.mjs';

const otherTenant='77777777-7777-4777-8777-777777777777';
const agentId='44444444-4444-4444-8444-444444444444';
const jobId='55555555-5555-4555-8555-555555555555';
const sessionId='66666666-6666-4666-8666-666666666666';

function request(leadId=lead,tenantId=tid){
 return new Request('https://app.example.invalid/v1/human/leads/'+leadId+'/ai-results?tenantId='+tenantId);
}
function seedSettledBehaviorJob(f){
 const config={name:'Vehicle Assistant',category:'Automobile',questions:[
  {field:'vehicle_type',text:'Which vehicle are you interested in?'},
  {field:'budget',text:'What is your approximate budget?'}
 ]};
 f.c.db.prepare(`INSERT INTO ai_behavior_versions(tenant_id,agent_id,revision,config_json,config_sha256,created_by,created_at)
  VALUES(?,?,1,?,?,?,?)`).run(tid,agentId,JSON.stringify(config),'a'.repeat(64),'client',at);
 f.r.db.prepare(`INSERT INTO ai_behavior_call_jobs(
  tenant_id,id,lead_id,agent_id,revision,config_sha256,manifest_sha256,purpose_code,max_seconds,language,
  destination,lead_updated_at,review_sha256,consent_ref,dnd_ref,provider_ref,provider_account_id,caller,
  reviewed_by,reviewed_at,review_expires_at,state,updated_at
 ) VALUES(?,?,?,?,1,?,?,?,180,'en',?,?,?,?,?,?,?,?,?,?,?,'reviewed',?)`).run(
  tid,jobId,lead,agentId,'a'.repeat(64),'b'.repeat(64),'vehicle_enquiry',
  '+919000000001',at,'c'.repeat(64),'consent-ref','dnd-ref','provider-approval-ref',
  'SYNTHETIC123','+918000000000','admin',now,now+3600000,now
 );
 const update=(sql,...args)=>f.r.db.prepare(sql).run(...args);
 update("UPDATE ai_behavior_call_jobs SET state='authorized',actor_id='client',authorized_at=?,release_expires_at=?,updated_at=? WHERE tenant_id=? AND id=?",
  now+1,now+300000,now+1,tid,jobId);
 update("UPDATE ai_behavior_call_jobs SET state='claiming',claimed_at=?,updated_at=? WHERE tenant_id=? AND id=?",
  now+2,now+2,tid,jobId);
 update("UPDATE ai_behavior_call_jobs SET state='funded',updated_at=? WHERE tenant_id=? AND id=?",now+3,tid,jobId);
 update("UPDATE ai_behavior_call_jobs SET state='claimed',session_id=?,updated_at=? WHERE tenant_id=? AND id=?",
  sessionId,now+4,tid,jobId);
 update("UPDATE ai_behavior_call_jobs SET state='posting',updated_at=? WHERE tenant_id=? AND id=?",now+5,tid,jobId);
 update("UPDATE ai_behavior_call_jobs SET state='submitted',updated_at=? WHERE tenant_id=? AND id=?",now+6,tid,jobId);
 const details={status:'completed',fields:{vehicle_type:'SUV',budget:'1500000',mobile_number:'9000000001'},
  skipped:[],effects:[],transcript:['private transcript must never be returned']};
 update(`UPDATE ai_behavior_call_jobs SET state='receipt',request_id='synthetic-request-123',
  call_uuid='synthetic-call-uuid',hangup_at=?,billed_seconds=30,connected_seconds=25,
  reported_amount='0.01',result='completed',result_json=?,verified_at=?,updated_at=?
  WHERE tenant_id=? AND id=?`,now+7,JSON.stringify(details),now+7,now+7,tid,jobId);
 update("UPDATE ai_behavior_call_jobs SET state='settled',updated_at=? WHERE tenant_id=? AND id=?",now+8,tid,jobId);
}

test('CRM lead detail exposes verified category-specific structured AI answers without transcripts',async()=>{
 const f=fixture();
 try{
  seedSettledBehaviorJob(f);
  const response=await handleCrmRequest(request(),f.env,client);
  assert.equal(response.status,200,await response.clone().text());
  const body=await response.json();
  assert.equal(body.results.length,1);
  const result=body.results[0];
  assert.equal(result.category,'Automobile');
  assert.equal(result.agentName,'Vehicle Assistant');
  assert.equal(result.purposeCode,'vehicle_enquiry');
  assert.deepEqual(result.answers,[
   {field:'vehicle_type',question:'Which vehicle are you interested in?',answer:'SUV'},
   {field:'budget',question:'What is your approximate budget?',answer:'1500000'}
  ]);
  assert.equal(JSON.stringify(body).includes('private transcript'),false);
  assert.equal(JSON.stringify(body).includes('9000000001'),false);
  assert.equal(result.connectedSeconds,25);
  assert.equal(result.chargedSeconds,30);
 }finally{f.close()}
});

test('CRM AI answer history remains tenant-scoped and does not expose another company',async()=>{
 const f=fixture();
 try{
  seedSettledBehaviorJob(f);
  const denied=await handleCrmRequest(request(lead,otherTenant),f.env,client);
  assert.equal(denied.status,403);
  const missing=await handleCrmRequest(request('88888888-8888-4888-8888-888888888888'),f.env,client);
  assert.equal(missing.status,404);
 }finally{f.close()}
});

test('CRM AI answer history only returns settled jobs and remains readable to tenant viewers',async()=>{
 const f=fixture();
 try{
  seedSettledBehaviorJob(f);
  const viewer={id:'viewer',globalRole:'user'};
  const response=await handleCrmRequest(request(),f.env,viewer);
  assert.equal(response.status,200);
  assert.equal((await response.json()).results.length,1);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM ai_behavior_call_jobs WHERE tenant_id=? AND state='settled'").get(tid).n,1);
 }finally{f.close()}
});
