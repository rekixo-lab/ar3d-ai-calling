import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/index.mjs';
import {newSession,COOKIE} from '../src/human-auth.mjs';
import {fixture,at,tid,lead,cid} from './helpers/calling-fixture.mjs';

const url='https://example.test/v1/human/leads/'+lead+'/erase-profile?tenantId='+tid;
const data={caseRef:crypto.randomUUID(),expectedUpdatedAt:at,identityVerified:true,retentionReleased:true,confirm:'ERASE_THIS_CRM_PROFILE'};
const request=(token,body=data,origin='https://example.test')=>new Request(url,{method:'POST',headers:{origin,'content-type':'application/json',cookie:COOKIE+'='+token},body:JSON.stringify(body)});
test('erasure is scoped, MFA-only, retryable, and prevents resurrection of the erased contact',async()=>{
 const f=fixture();try{
  const admin=await newSession(f.env.CONTROL_DB,'admin'),client=await newSession(f.env.CONTROL_DB,'client');
  assert.equal((await worker.fetch(request(client),f.env)).status,403);
  assert.equal((await worker.fetch(request(admin,data,'https://other.invalid'),f.env)).status,403);
  assert.equal((await worker.fetch(request(admin,{...data,retentionReleased:false}),f.env)).status,400);
  assert.equal((await worker.fetch(request(admin,{...data,expectedUpdatedAt:'old'}),f.env)).status,409);
  const r=f.r.db,other=crypto.randomUUID(),phone='+919000000001';
  const insert=r.prepare("INSERT INTO leads(tenant_id,id,mobile_e164,source_type,created_at,updated_at) VALUES(?,?,?,'excel',?,?)");
  insert.run(other,lead,phone,at,at);
  r.prepare("INSERT INTO lead_notes VALUES(?,?,?,'Private note','client',?)").run(tid,crypto.randomUUID(),lead,at);
  r.prepare("INSERT INTO lead_opt_out_events VALUES(?,?,?,'customer_request','Private reason','client',?)").run(tid,crypto.randomUUID(),lead,at);
  const status=r.prepare("INSERT INTO whatsapp_event_receipts(tenant_id,event_key,received_at,payload_json) VALUES(?,?,?,?)");
  status.run(tid,'status:before',at,JSON.stringify({recipient:phone.slice(1)}));
  const retries=await Promise.all([worker.fetch(request(admin),f.env),worker.fetch(request(admin),f.env)]);
  for(const res of retries){assert.equal(res.status,200,await res.clone().text());assert.ok((await res.json()).crmProfileDeleted)}
  for(const name of ['leads','lead_notes','call_campaign_candidates','lead_opt_out_events'])assert.equal(r.prepare('SELECT COUNT(*) n FROM '+name+' WHERE tenant_id=?').get(tid).n,0);
  assert.equal(r.prepare('SELECT COUNT(*) n FROM leads WHERE tenant_id=?').get(other).n,1);
  assert.throws(()=>insert.run(tid,crypto.randomUUID(),phone,at,at),/suppressed/);
  status.run(tid,'status:after',at,JSON.stringify({recipient:phone}));
  assert.equal(r.prepare("SELECT COUNT(*) n FROM whatsapp_event_receipts WHERE tenant_id=? AND payload_json='{}' AND processed_at IS NOT NULL").get(tid).n,2);
  const lookup=await worker.fetch(new Request(url,{headers:{cookie:COOKIE+'='+admin}}),f.env);
  assert.equal(lookup.status,200);
  assert.equal((await lookup.json()).caseRef,data.caseRef);
  assert.ok(f.c.db.prepare('SELECT completed_at FROM customer_erasure_cases').get().completed_at);
 }finally{f.close()}
});
test('retained jobs and ambiguous sends are never removed by profile erasure',async()=>{
 const f=fixture();try{
  const r=f.r.db,run=crypto.randomUUID(),token=await newSession(f.env.CONTROL_DB,'admin');
  r.prepare("INSERT INTO calling_runs VALUES(?,?,?,'running','client',?,?)").run(tid,run,cid,at,at);
  r.prepare("INSERT INTO calling_jobs(tenant_id,id,run_id,lead_id,state,created_at,updated_at) VALUES(?,?,?,?,'unknown',?,?)").run(tid,crypto.randomUUID(),run,lead,at,at);
  assert.equal((await worker.fetch(request(token),f.env)).status,409);
  assert.equal(r.prepare('SELECT COUNT(*) n FROM leads').get().n,1);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) n FROM customer_erasure_cases').get().n,0);
 }finally{f.close()}
});
