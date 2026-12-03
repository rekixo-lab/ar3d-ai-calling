import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.mjs';
import {fixture,tid,at} from './helpers/calling-fixture.mjs';
import {newSession,COOKIE} from '../src/human-auth.mjs';
import {runExternalCrmSync} from '../src/external-crm-connectors.mjs';

const base='https://app.example.invalid';
const endpoint='/v1/human/crm-connectors';
const send=(f,token,method,data)=>worker.fetch(new Request(base+endpoint+(method==='GET'?'?tenantId='+tid:''),{
 method,headers:{cookie:COOKIE+'='+token,...(method==='POST'?{origin:base,'content-type':'application/json'}:{})},
 ...(method==='POST'?{body:JSON.stringify({...data,tenantId:tid})}:{})
}),f.env);
const hubspotProperties=['ar3d_lead_id','ar3d_erased','firstname','lastname','ar3d_interest_status','ar3d_consent_status','ar3d_dnd_status']
 .map(name=>({name,hasUniqueValue:name==='ar3d_lead_id',archived:false}));
const config={action:'configure',provider:'hubspot',accessToken:'synthetic-hubspot-private-app-token-123456',fields:['name','interestStatus','consentStatus','dndStatus'],instanceUrl:'',confirmDataTransfer:true};
async function json(response,status){assert.equal(response.status,status,await response.clone().text());return response.json()}

test('HubSpot connector encrypts credentials, requires schema test and explicit enable, and syncs only selected fields',async()=>{
 const f=fixture();
 const originalFetch=globalThis.fetch;
 try{
  f.env.MFA_ENCRYPTION_KEY='synthetic-mfa-encryption-key-with-sufficient-length';
  const client=await newSession(f.env.CONTROL_DB,'client');
  const viewer=await newSession(f.env.CONTROL_DB,'viewer');
  assert.equal((await send(f,viewer,'POST',{...config})).status,403);
  const configured=await json(await send(f,client,'POST',config),201);
  assert.equal(configured.connector.state,'configured');
  const changedFields=await send(f,client,'POST',{...config,fields:['name','mobile']});
  assert.equal(changedFields.status,409);
  assert.deepEqual(JSON.parse(f.c.db.prepare('SELECT settings_json FROM external_crm_connectors WHERE tenant_id=?').get(tid).settings_json).fields,
   ['name','interestStatus','consentStatus','dndStatus']);
  const stored=f.c.db.prepare('SELECT credential_ciphertext,state,test_state,settings_json FROM external_crm_connectors WHERE tenant_id=?').get(tid);
  assert.equal(stored.state,'configured');assert.equal(stored.test_state,'pending');
  assert.equal(stored.credential_ciphertext.includes(config.accessToken),false);
  assert.equal((await send(f,client,'POST',{action:'enable',confirmDataTransfer:true})).status,409);
  assert.equal(f.r.db.prepare('SELECT enabled FROM external_crm_sync_settings WHERE tenant_id=?').get(tid).enabled,0);

  globalThis.fetch=async(url,init)=>{
   assert.equal(new URL(url).hostname,'api.hubapi.com');
   assert.equal(init.redirect,'manual');
   assert.match(init.headers.Authorization,/^Bearer synthetic-hubspot/);
   return Response.json({results:hubspotProperties});
  };
  const tested=await json(await send(f,client,'POST',{action:'test'}),200);
  assert.equal(tested.verified,true);
  globalThis.fetch=originalFetch;
  const enabled=await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  assert.equal(enabled.connector.state,'enabled');
  assert.equal(f.r.db.prepare('SELECT enabled FROM external_crm_sync_settings WHERE tenant_id=?').get(tid).enabled,1);

  const queued=await json(await send(f,client,'POST',{action:'backfill',confirmDataTransfer:true,limit:50}),200);
  assert.equal(queued.queued,1);
  // A historical lead created before sync was enabled can sort after the
  // already queued first batch. Repeated backfill must advance past that row.
  f.r.db.prepare('UPDATE external_crm_sync_settings SET enabled=0 WHERE tenant_id=?').run(tid);
  f.r.db.prepare("INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,created_at,updated_at) VALUES(?,?,'Later buyer','+919000000099','excel',?,?)").run(tid,'ffffffff-ffff-4fff-8fff-ffffffffffff',at,new Date(Date.parse(at)+1000).toISOString());
  f.r.db.prepare('UPDATE external_crm_sync_settings SET enabled=1 WHERE tenant_id=?').run(tid);
  const nextBatch=await json(await send(f,client,'POST',{action:'backfill',confirmDataTransfer:true,limit:1}),200);
  assert.equal(nextBatch.queued,1);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM external_crm_outbox WHERE lead_id='ffffffff-ffff-4fff-8fff-ffffffffffff'").get().n,1);
  f.r.db.prepare("DELETE FROM external_crm_outbox WHERE lead_id='ffffffff-ffff-4fff-8fff-ffffffffffff'").run();
  const event=f.r.db.prepare("SELECT * FROM external_crm_outbox WHERE tenant_id=? AND event_type='lead.upsert'").get(tid);
  assert.ok(event);
  let outbound;
  const sent=await runExternalCrmSync(f.env,{now:Date.now()+1000,fetcher:async(url,init)=>{
   outbound={url,init,body:JSON.parse(init.body)};
   return Response.json({results:[{id:'90001'}]});
  }});
  assert.equal(sent.delivered,1);
  assert.equal(outbound.url,'https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert');
  const props=outbound.body.inputs[0].properties;
  assert.equal(props.ar3d_lead_id,tid===event.tenant_id?f.r.db.prepare('SELECT id FROM leads WHERE tenant_id=?').get(tid).id:'');
  assert.equal(props.firstname,'Fictional');assert.equal(props.lastname,'buyer');
  assert.equal(props.ar3d_consent_status,'unknown');assert.equal(props.ar3d_dnd_status,'unknown');
  assert.equal(Object.hasOwn(props,'phone'),false);
  assert.equal(JSON.stringify(outbound.body).includes('+919000000001'),false);
  assert.equal(f.r.db.prepare('SELECT state FROM external_crm_outbox WHERE tenant_id=? AND id=?').get(tid,event.id).state,'delivered');

  f.r.db.prepare("UPDATE leads SET interest_status='interested',updated_at=? WHERE tenant_id=? AND id=?")
   .run(new Date(Date.parse(at)+2000).toISOString(),tid,f.r.db.prepare('SELECT id FROM leads WHERE tenant_id=?').get(tid).id);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM external_crm_outbox WHERE tenant_id=? AND state='pending'").get(tid).n,1);
  await json(await send(f,client,'POST',{action:'disable'}),200);
  assert.equal(f.r.db.prepare('SELECT enabled FROM external_crm_sync_settings WHERE tenant_id=?').get(tid).enabled,0);
 }finally{globalThis.fetch=originalFetch;f.close()}
});

test('Salesforce instance URL is allowlisted and unique External ID schema is required',async()=>{
 const f=fixture();const originalFetch=globalThis.fetch;
 try{
  f.env.MFA_ENCRYPTION_KEY='synthetic-mfa-encryption-key-with-sufficient-length';
  const client=await newSession(f.env.CONTROL_DB,'client');
  const bad=await send(f,client,'POST',{action:'configure',provider:'salesforce',accessToken:'synthetic-salesforce-access-token-123456',
   fields:['name'],instanceUrl:'https://127.0.0.1',confirmDataTransfer:true});
  assert.equal(bad.status,400);
  const configured=await json(await send(f,client,'POST',{action:'configure',provider:'salesforce',accessToken:'synthetic-salesforce-access-token-123456',
   fields:['name','mobile'],instanceUrl:'https://example.my.salesforce.com',confirmDataTransfer:true}),201);
  assert.equal(configured.connector.provider,'salesforce');
  globalThis.fetch=async(url,init)=>{
   assert.equal(url,'https://example.my.salesforce.com/services/data/v60.0/sobjects/Contact/describe');
   return Response.json({fields:[
    {name:'AR3D_Lead_Id__c',externalId:true,unique:true,createable:true,updateable:true},
    {name:'AR3D_Erased__c',createable:true,updateable:true},
    {name:'FirstName',createable:true,updateable:true,nillable:true},{name:'LastName',createable:true,updateable:true,nillable:false},{name:'MobilePhone',createable:true,updateable:true,nillable:true}
   ]});
  };
  const tested=await json(await send(f,client,'POST',{action:'test'}),200);
  assert.equal(tested.verified,true);
  await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  const lead=f.r.db.prepare('SELECT id,mobile_e164 FROM leads WHERE tenant_id=?').get(tid);
  f.r.db.prepare("DELETE FROM call_campaign_candidates WHERE tenant_id=? AND lead_id=?").run(tid,lead.id);
  f.r.db.prepare("INSERT INTO customer_erasure_receipts(tenant_id,lead_id,mobile_e164,case_ref,actor,erased_at) VALUES(?,?,?,'case-salesforce-erase','admin',?)")
   .run(tid,lead.id,lead.mobile_e164,new Date().toISOString());
  let sent;
  const result=await runExternalCrmSync(f.env,{now:Date.now()+2000,fetcher:async(url,init)=>{
   sent={url,body:JSON.parse(init.body)};return new Response(null,{status:204});
  }});
  assert.equal(result.erased,1);
  assert.equal(sent.url,'https://example.my.salesforce.com/services/data/v60.0/sobjects/Contact/AR3D_Lead_Id__c/'+lead.id);
  assert.deepEqual(sent.body,{AR3D_Lead_Id__c:lead.id,AR3D_Erased__c:true,FirstName:null,LastName:'Erased contact',MobilePhone:null});
  assert.equal((await send(f,client,'POST',{action:'configure',provider:'salesforce',accessToken:'synthetic-salesforce-access-token-rotated',fields:['name','mobile'],instanceUrl:'https://other.my.salesforce.com',confirmDataTransfer:true})).status,409);
 }finally{globalThis.fetch=originalFetch;f.close()}
});

test('erasure outbox retains only a tombstone event and never re-exports erased customer data',async()=>{
 const f=fixture();const originalFetch=globalThis.fetch;
 try{
  f.env.MFA_ENCRYPTION_KEY='synthetic-mfa-encryption-key-with-sufficient-length';
  const client=await newSession(f.env.CONTROL_DB,'client');
  await json(await send(f,client,'POST',config),201);
  globalThis.fetch=async()=>Response.json({results:hubspotProperties});
  await json(await send(f,client,'POST',{action:'test'}),200);
  globalThis.fetch=originalFetch;
  await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  const lead=f.r.db.prepare('SELECT id,mobile_e164 FROM leads WHERE tenant_id=?').get(tid);
  f.r.db.prepare("DELETE FROM call_campaign_candidates WHERE tenant_id=? AND lead_id=?").run(tid,lead.id);
  f.r.db.prepare("INSERT INTO customer_erasure_receipts(tenant_id,lead_id,mobile_e164,case_ref,actor,erased_at) VALUES(?,?,?,'case-erase-test','admin',?)")
   .run(tid,lead.id,lead.mobile_e164,new Date(Date.parse(at)+1000).toISOString());
  const event=f.r.db.prepare("SELECT * FROM external_crm_outbox WHERE tenant_id=? AND event_type='lead.erased'").get(tid);
  assert.ok(event);assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads WHERE tenant_id=? AND id=?').get(tid,lead.id).n,0);
  let sentBody;
  const result=await runExternalCrmSync(f.env,{now:Date.now()+2000,fetcher:async(url,init)=>{
   sentBody=JSON.parse(init.body);return Response.json({results:[{id:'90002'}]});
  }});
  assert.equal(result.erased,1);
  const props=sentBody.inputs[0].properties;
  assert.equal(props.ar3d_lead_id,lead.id);assert.equal(props.ar3d_erased,'true');
  assert.equal(props.firstname,'');assert.equal(props.lastname,'');
  assert.equal(props.ar3d_interest_status,'');assert.equal(props.ar3d_consent_status,'');assert.equal(props.ar3d_dnd_status,'');
  assert.equal(JSON.stringify(props).includes(lead.mobile_e164),false);
  assert.equal(JSON.stringify(props).includes('Fictional buyer'),false);
 }finally{globalThis.fetch=originalFetch;f.close()}
});

test('erasure during a paused connector is recovered when verified synchronization resumes',async()=>{
 const f=fixture(),originalFetch=globalThis.fetch;
 try{
  f.env.MFA_ENCRYPTION_KEY='synthetic-mfa-encryption-key-with-sufficient-length';
  const client=await newSession(f.env.CONTROL_DB,'client');
  await json(await send(f,client,'POST',config),201);
  globalThis.fetch=async()=>Response.json({results:hubspotProperties});
  await json(await send(f,client,'POST',{action:'test'}),200);
  globalThis.fetch=originalFetch;
  await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  await json(await send(f,client,'POST',{action:'backfill',confirmDataTransfer:true,limit:50}),200);
  assert.equal((await runExternalCrmSync(f.env,{now:Date.now()+2000,fetcher:async()=>Response.json({results:[{id:'synthetic-contact'}]})})).delivered,1);
  await json(await send(f,client,'POST',{action:'disable'}),200);
  const lead=f.r.db.prepare('SELECT id,mobile_e164 FROM leads WHERE tenant_id=?').get(tid);
  f.r.db.prepare("DELETE FROM call_campaign_candidates WHERE tenant_id=? AND lead_id=?").run(tid,lead.id);
  f.r.db.prepare("INSERT INTO customer_erasure_receipts(tenant_id,lead_id,mobile_e164,case_ref,actor,erased_at) VALUES(?,?,?,'case-paused-erasure','admin',?)")
   .run(tid,lead.id,lead.mobile_e164,new Date().toISOString());
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM external_crm_outbox WHERE tenant_id=? AND event_type='lead.erased'").get(tid).n,0);
  const resumed=await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  assert.equal(resumed.erasureRecoveryQueued,1);
  let props;
  const synced=await runExternalCrmSync(f.env,{now:Date.now()+2000,fetcher:async(url,init)=>{props=JSON.parse(init.body).inputs[0].properties;return Response.json({results:[{id:'synthetic-contact'}]})}});
  assert.equal(synced.erased,1);assert.equal(props.ar3d_erased,'true');assert.equal(props.firstname,'');assert.equal(props.lastname,'');
  assert.equal((await json(await send(f,client,'POST',{action:'recover-erasure',confirmCleanup:true}),200)).queued,0);
 }finally{globalThis.fetch=originalFetch;f.close()}
});

test('concurrent CRM consumers serialize a lead erasure after its in-flight upsert',async()=>{
 const f=fixture(),originalFetch=globalThis.fetch;
 let finish;
 try{
  f.env.MFA_ENCRYPTION_KEY='synthetic-mfa-encryption-key-with-sufficient-length';
  const client=await newSession(f.env.CONTROL_DB,'client');
  await json(await send(f,client,'POST',config),201);
  globalThis.fetch=async()=>Response.json({results:hubspotProperties});
  await json(await send(f,client,'POST',{action:'test'}),200);
  globalThis.fetch=originalFetch;
  await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  await json(await send(f,client,'POST',{action:'backfill',confirmDataTransfer:true,limit:50}),200);
  const time=Date.now()+2000;
  let began;const started=new Promise(resolve=>{began=resolve});
  const completion=new Promise(resolve=>{finish=resolve});
  const first=runExternalCrmSync(f.env,{now:time,fetcher:async(url,init)=>{
   began();await completion;
   assert.equal(JSON.parse(init.body).inputs[0].properties.ar3d_erased,'false');
   return Response.json({results:[{id:'synthetic-contact'}]});
  }});
  await started;
  try{
   const lead=f.r.db.prepare('SELECT id,mobile_e164 FROM leads WHERE tenant_id=?').get(tid);
   f.r.db.prepare("DELETE FROM call_campaign_candidates WHERE tenant_id=? AND lead_id=?").run(tid,lead.id);
   f.r.db.prepare("INSERT INTO customer_erasure_receipts(tenant_id,lead_id,mobile_e164,case_ref,actor,erased_at) VALUES(?,?,?,'case-inflight-erasure','admin',?)")
    .run(tid,lead.id,lead.mobile_e164,new Date().toISOString());
   let calls=0;
   const concurrent=await runExternalCrmSync(f.env,{now:time+1,fetcher:async()=>{calls++;throw Error('erasure must wait')}});
   assert.equal(concurrent.processed,0);assert.equal(calls,0);
  }finally{finish();await first}
  let props;
  const result=await runExternalCrmSync(f.env,{now:time+2,fetcher:async(url,init)=>{props=JSON.parse(init.body).inputs[0].properties;return Response.json({results:[{id:'synthetic-contact'}]})}});
  assert.equal(result.erased,1);assert.equal(props.ar3d_erased,'true');assert.equal(props.firstname,'');assert.equal(props.lastname,'');
 }finally{if(finish)finish();globalThis.fetch=originalFetch;f.close()}
});

test('a delayed verification cannot verify rotated credentials or allow an untested connector to enable',async()=>{
 const f=fixture(),originalFetch=globalThis.fetch;
 let release;
 try{
  f.env.MFA_ENCRYPTION_KEY='synthetic-mfa-encryption-key-with-sufficient-length';
  const client=await newSession(f.env.CONTROL_DB,'client');
  await json(await send(f,client,'POST',config),201);
  let started;const began=new Promise(resolve=>{started=resolve}),pending=new Promise(resolve=>{release=resolve});
  globalThis.fetch=async()=>{started();await pending;return Response.json({results:hubspotProperties})};
  const testing=send(f,client,'POST',{action:'test'});
  await began;
  try{
   const rotated=await json(await send(f,client,'POST',{...config,accessToken:'synthetic-rotated-hubspot-token-987654'}),201);
   assert.equal(rotated.connector.testState,'pending');
  }finally{release()}
  assert.equal((await testing).status,409);
  assert.equal(f.c.db.prepare('SELECT test_state FROM external_crm_connectors WHERE tenant_id=?').get(tid).test_state,'pending');
  assert.equal((await send(f,client,'POST',{action:'enable',confirmDataTransfer:true})).status,409);
  assert.equal(f.r.db.prepare('SELECT enabled FROM external_crm_sync_settings WHERE tenant_id=?').get(tid).enabled,0);
 }finally{if(release)release();globalThis.fetch=originalFetch;f.close()}
});
test('suspended tenant cannot export lead data even when a verified connector was previously enabled',async()=>{
 const f=fixture(),originalFetch=globalThis.fetch;
 try{
  f.env.MFA_ENCRYPTION_KEY='synthetic-mfa-encryption-key-with-sufficient-length';
  const client=await newSession(f.env.CONTROL_DB,'client');
  await json(await send(f,client,'POST',config),201);
  globalThis.fetch=async()=>Response.json({results:hubspotProperties});
  await json(await send(f,client,'POST',{action:'test'}),200);
  await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  await json(await send(f,client,'POST',{action:'backfill',confirmDataTransfer:true,limit:50}),200);
  f.c.db.prepare("UPDATE tenants SET suspended_from_status=status,status='suspended' WHERE id=?").run(tid);
  let calls=0;
  const result=await runExternalCrmSync(f.env,{now:Date.now()+2000,fetcher:async()=>{calls++;throw Error('must not send')}});
  assert.equal(calls,0);assert.equal(result.suppressed,1);
 }finally{globalThis.fetch=originalFetch;f.close()}
});
test('an old provider authentication failure does not pause a newly rotated and verified connector',async()=>{
 const f=fixture(),originalFetch=globalThis.fetch;
 let release;
 try{
  f.env.MFA_ENCRYPTION_KEY='synthetic-mfa-encryption-key-with-sufficient-length';
  const client=await newSession(f.env.CONTROL_DB,'client');
  await json(await send(f,client,'POST',config),201);
  globalThis.fetch=async()=>Response.json({results:hubspotProperties});
  await json(await send(f,client,'POST',{action:'test'}),200);
  await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  await json(await send(f,client,'POST',{action:'backfill',confirmDataTransfer:true,limit:50}),200);
  let started;const began=new Promise(resolve=>{started=resolve}),pending=new Promise(resolve=>{release=resolve});
  const time=Date.now()+2000;
  const inflight=runExternalCrmSync(f.env,{now:time,fetcher:async()=>{started();await pending;return new Response(null,{status:401})}});
  await began;
  const newToken='synthetic-rotated-hubspot-token-987654';
  try{
   await json(await send(f,client,'POST',{...config,accessToken:newToken}),201);
   await json(await send(f,client,'POST',{action:'test'}),200);
   await json(await send(f,client,'POST',{action:'enable',confirmDataTransfer:true}),200);
  }finally{release()}
  assert.equal((await inflight).retried,1);
  assert.equal(f.c.db.prepare('SELECT state FROM external_crm_connectors WHERE tenant_id=?').get(tid).state,'enabled');
  assert.equal(f.r.db.prepare('SELECT enabled FROM external_crm_sync_settings WHERE tenant_id=?').get(tid).enabled,1);
  const retried=await runExternalCrmSync(f.env,{now:time+600000,fetcher:async(url,init)=>{
   assert.equal(init.headers.Authorization,'Bearer '+newToken);
   return Response.json({results:[{id:'synthetic-contact'}]});
  }});
  assert.equal(retried.delivered,1);
 }finally{if(release)release();globalThis.fetch=originalFetch;f.close()}
});
