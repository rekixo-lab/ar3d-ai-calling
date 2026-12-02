// CRM Step 3: real Worker routes backed by migrated, isolated SQLite D1 fixtures.
// No live CRM, telecom provider, keys, numbers or external calls are touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.mjs';
import {parseLeadCsv} from '../src/csv-import.mjs';
import {fixture,tid,at} from './helpers/calling-fixture.mjs';
import {newSession,COOKIE} from '../src/human-auth.mjs';

const base='https://calling.example.test';
const other='77777777-7777-4777-8777-777777777777';
const csv='Name,Mobile,Preferred Location,Requirements,Lead Source,Consent Declared\nExisting CSV name,9000000001,New unwanted location,please overwrite,Website,Unknown\nNew customer,9000000008,Raipur,1500 sqft plot,Referral,Unknown';
const validBody=tenantId=>({tenantId,format:'csv',csv});
async function send(f,token,route,body){
 return worker.fetch(new Request(base+'/v1/human/import/'+route,{
  method:'POST',headers:{cookie:COOKIE+'='+token,origin:base,'content-type':'application/json'},
  body:JSON.stringify(body)
 }),f.env);
}
function secondTenant(f){
 f.c.db.prepare(`INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at)
   VALUES(?,'second-crm-builder','Second CRM Builder','starter','shared','active',?,?)`)
  .run(other,at,at);
 f.c.db.prepare(`INSERT INTO tenant_memberships(tenant_id,user_id,role,created_at) VALUES(?,'viewer','client_admin',?)`)
  .run(other,at);
}

test('CSV and XLSX-common parser requires a printable customer name and exact Name header',()=>{
 for(const input of [
  'Mobile,Preferred Location\n9000000008,Raipur',
  'Name,Mobile\n,9000000008',
  'Name,Mobile\n   ,9000000008',
  'Name,Mobile\nInvalid\\u0000Name,9000000008'.replace('\\u0000','\u0000'),
  'Name,Mobile,Preferred Location\nTest,9000000008,Bad\\u0001place'.replace('\\u0001','\u0001'),
  'Name,Mobile\nNew,9000000008\n,9000000009'
 ])assert.throws(()=>parseLeadCsv(input),/Name|name|location/);
 assert.equal(parseLeadCsv('Customer Name,Mobile\nपंकज कुमार,9000000008')[0].name,'पंकज कुमार');
});

test('CSV preview and commit remain tenant-scoped; existing customers are never overwritten',async()=>{
 const f=fixture();
 try{
  secondTenant(f);
  const own=await newSession(f.env.CONTROL_DB,'client');
  const adminOther=await newSession(f.env.CONTROL_DB,'viewer');
  const previewA=await send(f,own,'preview',validBody(tid));
  assert.equal(previewA.status,200,await previewA.clone().text());
  const a=await previewA.json();
  assert.equal(a.rows,2);assert.equal(a.existingCount,1);assert.equal(a.wouldInsert,1);
  assert.equal(a.preview[0].alreadyInCrm,true);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n,1);

  const before=f.r.db.prepare("SELECT name,preferred_location,consent_status,dnd_status FROM leads WHERE tenant_id=? AND mobile_e164='+919000000001'")
   .get(tid);
  const importedA=await send(f,own,'commit',validBody(tid));
  assert.equal(importedA.status,201,await importedA.clone().text());
  assert.deepEqual(((await importedA.json())),{
   processed:2,inserted:1,skipped:1,claimsAdded:0,optOutsRecorded:0,
   consentDeclaredYes:0,consentDeclaredNo:0,consentUnknown:2,doNotCall:0,
   notice:'Consent declarations are pending evidence review. Do Not Call entries were suppressed. No calls were placed.'
  });
  const after=f.r.db.prepare("SELECT name,preferred_location,consent_status,dnd_status FROM leads WHERE tenant_id=? AND mobile_e164='+919000000001'")
   .get(tid);
  assert.deepEqual(after,before);
  const newLead=f.r.db.prepare("SELECT name,preferred_location,requirements_json,consent_status,dnd_status FROM leads WHERE tenant_id=? AND mobile_e164='+919000000008'")
   .get(tid);
  assert.equal(newLead.name,'New customer');
  assert.equal(newLead.preferred_location,'Raipur');
  assert.deepEqual(JSON.parse(newLead.requirements_json),{raw:'1500 sqft plot'});
  assert.equal(newLead.consent_status,'unknown');
  assert.equal(newLead.dnd_status,'unknown');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM crm_audit_events WHERE tenant_id=? AND action=?')
   .get(tid,'leads.csv_import').n,1);

  const replay=await send(f,own,'commit',validBody(tid));
  assert.equal(replay.status,201);
  const retry=await replay.json();
  assert.equal(retry.inserted,0);assert.equal(retry.skipped,2);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads WHERE tenant_id=?').get(tid).n,2);

  const previewB=await send(f,adminOther,'preview',validBody(other));
  assert.equal(previewB.status,200);
  assert.equal((await previewB.json()).existingCount,0);
  const importedB=await send(f,adminOther,'commit',validBody(other));
  assert.equal(importedB.status,201,await importedB.clone().text());
  assert.equal((await importedB.json()).inserted,2);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads WHERE tenant_id=?').get(other).n,2);
  assert.equal(f.r.db.prepare("SELECT name FROM leads WHERE tenant_id=? AND mobile_e164='+919000000001'").get(other).name,'Existing CSV name');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM crm_audit_events WHERE tenant_id=? AND action=?').get(other,'leads.csv_import').n,1);
 }finally{f.close()}
});

test('CSV rejects unknown/invalid names before any tenant CRM changes, even with valid rows in the file',async()=>{
 const f=fixture();
 try{
  const token=await newSession(f.env.CONTROL_DB,'client');
  const start=f.r.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n;
  const badCsv='Name,Mobile,Lead Source,Consent Declared\nValid test,9000000008,Website,Unknown\n,9000000009,Website,Unknown';
  for(const route of ['preview','commit']){
   const r=await send(f,token,route,{tenantId:tid,csv:badCsv});
   assert.equal(r.status,400,await r.clone().text());
   const body=await r.json();
   assert.match(body.error,/name/);
  }
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n,start);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM crm_audit_events WHERE action='leads.csv_import'").get().n,0);
 }finally{f.close()}
});

test('A viewer cannot import into a company where they have read-only access',async()=>{
 const f=fixture();
 try{
  const token=await newSession(f.env.CONTROL_DB,'viewer');
  assert.equal((await send(f,token,'preview',validBody(tid))).status,403);
  assert.equal((await send(f,token,'commit',validBody(tid))).status,403);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n,1);
 }finally{f.close()}
});


test('CSV stores source and pending consent claims; Do Not Call imports create permanent client suppression',async()=>{
 const f=fixture();
 try{
  const token=await newSession(f.env.CONTROL_DB,'client');
  const csv=[
   'Name,Mobile,Lead Source,Source Reference,Enquiry Date,Consent Declared,Consent Type,Consent Purpose,Consent Channel,Consent Evidence Reference,Consent Captured At,Consent Expires At,Do Not Call',
   'Consent Lead,9000000008,Website,web-lead-001,2026-11-30,Yes,Explicit,property_information,Website Form,web-consent-001,2026-11-30T10:00:00Z,,No',
   'Opt Out Lead,9000000009,Referral,ref-002,2026-11-29,No,,,,,,,Yes'
  ].join('\n');
  const result=await send(f,token,'commit',{tenantId:tid,csv,format:'csv'});
  assert.equal(result.status,201,await result.clone().text());
  const body=await result.json();
  assert.equal(body.inserted,2);assert.equal(body.claimsAdded,2);assert.equal(body.optOutsRecorded,1);
  assert.equal(body.consentDeclaredYes,1);assert.equal(body.consentDeclaredNo,1);
  const claim=f.r.db.prepare("SELECT destination,declared_status,consent_type,purpose_code,channel,evidence_reference,review_status FROM lead_consent_claims WHERE tenant_id=? AND evidence_reference='web-consent-001'").get(tid);
  assert.deepEqual({...claim},{destination:'+919000000008',declared_status:'yes',consent_type:'explicit',purpose_code:'property_information',channel:'website_form',evidence_reference:'web-consent-001',review_status:'pending'});
  const source=f.r.db.prepare("SELECT lead_source_detail,lead_source_reference,enquiry_at,consent_status,dnd_status FROM leads WHERE tenant_id=? AND mobile_e164='+919000000008'").get(tid);
  assert.equal(source.lead_source_detail,'Website');assert.equal(source.lead_source_reference,'web-lead-001');
  assert.equal(source.enquiry_at,'2026-11-30');assert.equal(source.consent_status,'unknown');assert.equal(source.dnd_status,'unknown');
  const opted=f.r.db.prepare("SELECT consent_status,dnd_status FROM leads WHERE tenant_id=? AND mobile_e164='+919000000009'").get(tid);
  assert.deepEqual({...opted},{consent_status:'denied',dnd_status:'blocked'});
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM lead_opt_out_events WHERE tenant_id=? AND source='customer_request'").get(tid).n,1);
 }finally{f.close()}
});

test('mixed CSV skips erased customers and imports eligible rows',async()=>{
 const f=fixture();
 try{
  f.r.db.prepare("INSERT INTO customer_erasure_receipts SELECT tenant_id,id,mobile_e164,'case','admin',updated_at FROM leads WHERE tenant_id=?").run(tid);
  const token=await newSession(f.env.CONTROL_DB,'client');
  const preview=await (await send(f,token,'preview',validBody(tid))).json();
  assert.equal(preview.suppressedCount,1);assert.equal(preview.wouldInsert,1);
  const result=await send(f,token,'commit',validBody(tid));
  assert.equal(result.status,201,await result.clone().text());
  assert.equal((await result.json()).inserted,1);
  assert.deepEqual(f.r.db.prepare('SELECT mobile_e164 FROM leads WHERE tenant_id=?').all(tid).map(row=>row.mobile_e164),['+919000000008']);
 }finally{f.close()}
});
