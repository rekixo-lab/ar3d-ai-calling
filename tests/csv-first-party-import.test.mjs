import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,client} from './helpers/calling-fixture.mjs';
import {handleCrmRequest} from '../src/crm-routes.mjs';
import {firstPartyConsentExpiry} from '../src/first-party-calling-policy.mjs';

function request(csv){
 return new Request('https://app.example.invalid/v1/human/import/commit',{
  method:'POST',
  headers:{Origin:'https://app.example.invalid','Content-Type':'application/json'},
  body:JSON.stringify({tenantId:tid,format:'csv',csv})
 });
}

test('CSV commit stores consent as pending evidence and makes Do Not Call a one-way tenant suppression',async()=>{
 const f=fixture();
 try{
  const csv=[
   'Name,Mobile,Lead Source,Source Reference,Consent Declared,Consent Type,Consent Purpose,Consent Channel,Consent Evidence Reference,Consent Captured At,Consent Expires At,Do Not Call',
   'Synthetic opted-in lead,9876543210,Website,web-001,Yes,Explicit,property_information,Website Form,consent-001,2026-11-30T10:00:00Z,,No',
   'Synthetic opted-out lead,9876543211,Referral,ref-002,Unknown,,,,,,,,Yes'
  ].join('\\n');
  const response=await handleCrmRequest(request(csv),f.env,client);
  assert.equal(response.status,201,await response.clone().text());
  const result=await response.json();
  assert.equal(result.processed,2);
  assert.equal(result.inserted,2);
  assert.equal(result.claimsAdded,1);
  assert.equal(result.optOutsRecorded,1);
  assert.equal(result.consentDeclaredYes,1);
  assert.equal(result.consentUnknown,1);
  assert.equal(result.doNotCall,1);

  const optedIn=f.r.db.prepare('SELECT id,consent_status,dnd_status,lead_source_detail,lead_source_reference FROM leads WHERE tenant_id=? AND mobile_e164=?')
   .get(tid,'+919876543210');
  assert.ok(optedIn);
  assert.equal(optedIn.consent_status,'unknown');
  assert.equal(optedIn.dnd_status,'unknown');
  assert.equal(optedIn.lead_source_detail,'Website');
  assert.equal(optedIn.lead_source_reference,'web-001');
  const claim=f.r.db.prepare('SELECT declared_status,review_status,purpose_code,evidence_reference,source_name,source_reference FROM lead_consent_claims WHERE tenant_id=? AND lead_id=?')
   .get(tid,optedIn.id);
  assert.deepEqual({...claim},{declared_status:'yes',review_status:'pending',purpose_code:'property_information',
   evidence_reference:'consent-001',source_name:'Website',source_reference:'web-001'});
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,{
   tenantId:tid,leadId:optedIn.id,destination:'+919876543210',purpose:'property_information',consentReference:'consent-001'
  }),null,'a CSV declaration must not authorize calling before Super Admin review');

  const optedOut=f.r.db.prepare('SELECT id,consent_status,dnd_status FROM leads WHERE tenant_id=? AND mobile_e164=?')
   .get(tid,'+919876543211');
  assert.ok(optedOut);
  assert.equal(optedOut.consent_status,'denied');
  assert.equal(optedOut.dnd_status,'blocked');
  const optOut=f.r.db.prepare('SELECT source,reason FROM lead_opt_out_events WHERE tenant_id=? AND lead_id=?')
   .get(tid,optedOut.id);
  assert.equal(optOut.source,'customer_request');
  assert.match(optOut.reason,/Do Not Call/);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_clearances WHERE tenant_id=?').get(tid).n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs WHERE tenant_id=?').get(tid).n,0);
 }finally{f.close()}
});
