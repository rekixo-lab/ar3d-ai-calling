import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,lead,now,at} from './helpers/calling-fixture.mjs';
import {firstPartyConsentExpiry,firstPartyEnquiryReference,firstPartyEnquiryReferences} from '../src/first-party-calling-policy.mjs';

const destination='+919000000001';
const scope=(communicationType='promotional',reference='enquiry:web-form-1234')=>({
 tenantId:tid,leadId:lead,destination,purpose:'property_information',
 consentReference:reference,communicationType
});
function seedEnquiry(f,{source='Website Form',sourceReference='web-form-1234',capturedAt=new Date(now-3600000).toISOString()}={}){
 f.r.db.prepare('UPDATE leads SET lead_source_detail=?,lead_source_reference=?,enquiry_at=? WHERE tenant_id=? AND id=?')
  .run(source,sourceReference,capturedAt,tid,lead);
}
test('recent verifiable digital enquiry is a purpose-bound 7-day promotional relationship basis',async()=>{
 const f=fixture();try{
  seedEnquiry(f);
  const result=await firstPartyEnquiryReference(f.r.wrap,{tenantId:tid,leadId:lead,destination,purpose:'property_information'},{now});
  assert.equal(result.reference,'enquiry:web-form-1234');
  assert.equal(result.basis,'digital_enquiry');
  assert.equal(result.expiresAt,now-3600000+7*86400000);
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope(),{now}),now+60000);
  const batch=await firstPartyEnquiryReferences(f.r.wrap,{tenantId:tid,leadIds:[lead],purpose:'property_information'},{now});
  assert.equal(batch.get(lead).reference,'enquiry:web-form-1234');
 }finally{f.close()}
});
test('a digital enquiry cannot authorize service calls or calls after seven days',async()=>{
 const f=fixture();try{
  seedEnquiry(f);
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope('service'),{now}),null);
  seedEnquiry(f,{capturedAt:new Date(now-8*86400000).toISOString()});
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope(),{now}),null);
 }finally{f.close()}
});
test('phone-only, missing-reference, future and unsupported sources do not create enquiry eligibility',async()=>{
 const f=fixture();try{
  seedEnquiry(f,{source:'Phone'});
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope(),{now}),null);
  seedEnquiry(f,{source:'Website Form',sourceReference:'x'});
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope(),{now}),null);
  seedEnquiry(f,{source:'Website Form',capturedAt:new Date(now+3600000).toISOString()});
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope(),{now}),null);
 }finally{f.close()}
});
test('local STOP, denied DND, erasure and a later No declaration always override enquiry eligibility',async()=>{
 const f=fixture();try{
  seedEnquiry(f);
  f.r.db.prepare("INSERT INTO lead_opt_out_events(tenant_id,id,lead_id,source,actor,created_at) VALUES(?,? ,?,'customer_request','client',?)")
   .run(tid,crypto.randomUUID(),lead,at);
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope(),{now}),null);
  f.r.db.prepare("DELETE FROM lead_opt_out_events WHERE tenant_id=? AND lead_id=?").run(tid,lead);
  f.r.db.prepare("UPDATE leads SET dnd_status='blocked' WHERE tenant_id=? AND id=?").run(tid,lead);
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope(),{now}),null);
  f.r.db.prepare("UPDATE leads SET dnd_status='unknown' WHERE tenant_id=? AND id=?").run(tid,lead);
  f.r.db.prepare("INSERT INTO lead_consent_claims(tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,evidence_reference,captured_at,source_name,source_reference,submitted_by,submitted_at) VALUES(?,?,?,?, 'no','explicit','property_information','signed_form','declined-123',?,'Signed form','form-1234','client',?)")
   .run(tid,crypto.randomUUID(),lead,destination,at,new Date(now+1000).toISOString());
  assert.equal(await firstPartyConsentExpiry(f.r.wrap,scope(),{now}),null);
 }finally{f.close()}
});
