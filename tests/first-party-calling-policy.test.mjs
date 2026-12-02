import test from 'node:test';
import assert from 'node:assert/strict';
import {firstPartyConsentExpiry,firstPartyDndExpiry,firstPartyNumberSuppressionExpiry,firstPartyCallingPermission} from '../src/first-party-calling-policy.mjs';

const tenantId='22222222-2222-4222-8222-222222222222';
const leadId='33333333-3333-4333-8333-333333333333';
const destination='+919876543210';
const scope={tenantId,leadId,destination,purpose:'property_information',consentReference:'consent-ref-001'};
const now=Date.parse('2026-12-01T10:00:00.000Z');
const claim=(overrides={})=>({capturedAt:new Date(now-60000).toISOString(),enquiryAt:new Date(now-60000).toISOString(),expiresAt:null,consentType:'explicit',purpose:scope.purpose,
 reviewStatus:'approved',declaredStatus:'yes',destination,mobile:destination,
 consentStatus:'unknown',dndStatus:'unknown',optedOut:0,erased:0,...overrides});
function crm({consent=claim(),local={mobile:destination,consentStatus:'unknown',dndStatus:'unknown',optedOut:0,erased:0}}={}){
 return {prepare(sql){return {bind(...args){return {first:async()=>{
  if(sql.includes('FROM lead_consent_claims')){
   if(args[0]!==tenantId||args[1]!==leadId||args[2]!==destination||args[3]!==destination||
      args[4]!==scope.purpose||args[5]!==scope.consentReference||
      consent.purpose!==args[4]||consent.superseded)return null;
   if(consent?.newerNo)return null;
   return consent;
  }
  if(sql.includes('FROM leads l'))return local;
  return null;
 }}}}}};
}
function control(global=null){
 return {prepare(sql){return {bind(){return {first:async()=>sql.includes('global_call_suppressions')?global:null}}}}};
}

test('first-party Consent API allows only reviewed, purpose-bound, current-number evidence',async()=>{
 const db=crm();
 assert.equal(await firstPartyConsentExpiry(db,scope,{now}),now+60000);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({reviewStatus:'pending'})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({declaredStatus:'no'})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({destination:'+919876543211'})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({mobile:'+919876543211'})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({purpose:'other'})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({expiresAt:new Date(now-1).toISOString()})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({capturedAt:new Date(now+1).toISOString()})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({optedOut:1})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({erased:1})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({consentStatus:'denied'})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({newerNo:true})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({enquiryAt:new Date(now-8*86400000).toISOString()})}),scope,{now}),null,
  'a written/digital enquiry older than seven days cannot authorize a follow-up');
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({enquiryAt:null})}),scope,{now}),null,
  'missing enquiry date cannot authorize an enquiry follow-up');
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({capturedAt:new Date(now-8*86400000).toISOString()})}),scope,{now}),null,
  'explicit consent for an ongoing purchase expires after seven days');
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({consentType:'service'})}),scope,{now}),null,
  'purchase-enquiry follow-up requires explicit consent');
});

test('first-party DND API checks tenant opt-out, erasure and platform-wide suppression',async()=>{
 assert.equal(await firstPartyDndExpiry(control(),crm(),scope,{now}),now+60000);
 assert.equal(await firstPartyDndExpiry(control({blocked:1}),crm(),scope,{now}),null);
 assert.equal(await firstPartyDndExpiry(control(),crm({local:{mobile:destination,consentStatus:'denied',dndStatus:'blocked',optedOut:0,erased:0}}),scope,{now}),null);
 assert.equal(await firstPartyDndExpiry(control(),crm({local:{mobile:destination,consentStatus:'unknown',dndStatus:'unknown',optedOut:1,erased:0}}),scope,{now}),null);
 assert.equal(await firstPartyDndExpiry(control(),crm({local:{mobile:destination,consentStatus:'unknown',dndStatus:'unknown',optedOut:0,erased:1}}),scope,{now}),null);
});

test('staff handoff destination uses first-party global and tenant-local suppression without a consent API',async()=>{
 const staffNumber='+919876543211';
 assert.equal(await firstPartyNumberSuppressionExpiry(control(),crm({local:{
  mobile:staffNumber,consentStatus:'unknown',dndStatus:'unknown',optedOut:0,erased:0
 }}),tenantId,staffNumber,{now}),now+60000);
 assert.equal(await firstPartyNumberSuppressionExpiry(control({blocked:1}),crm(),tenantId,staffNumber,{now}),null);
 assert.equal(await firstPartyNumberSuppressionExpiry(control(),crm({local:{
  mobile:staffNumber,consentStatus:'unknown',dndStatus:'blocked',optedOut:0,erased:0
 }}),tenantId,staffNumber,{now}),null);
 assert.equal(await firstPartyNumberSuppressionExpiry(control(),crm({local:{
  mobile:staffNumber,consentStatus:'unknown',dndStatus:'unknown',optedOut:1,erased:0
 }}),tenantId,staffNumber,{now}),null);
 assert.equal(await firstPartyNumberSuppressionExpiry(control(),crm({local:{
  mobile:staffNumber,consentStatus:'unknown',dndStatus:'unknown',optedOut:0,erased:1
 }}),tenantId,staffNumber,{now}),null);
 assert.equal(await firstPartyNumberSuppressionExpiry(control(),crm(),tenantId,'+915000000001',{now}),null);
});

test('central calling permission requires both first-party consent and local DND to pass',async()=>{
 const result=await firstPartyCallingPermission(control(),crm(),scope,{now});
 assert.equal(result.allowed,true);assert.equal(result.expiresAt,now+60000);
 const denied=await firstPartyCallingPermission(control(),crm({consent:claim({reviewStatus:'pending'})}),scope,{now});
 assert.deepEqual(denied,{allowed:false,reason:'first_party_consent_not_verified'});
 const blocked=await firstPartyCallingPermission(control({blocked:1}),crm(),scope,{now});
 assert.deepEqual(blocked,{allowed:false,reason:'first_party_suppression_blocked'});
});

import {randomUUID} from 'node:crypto';
import {fixture,tid,lead,admin,at,until} from './helpers/calling-fixture.mjs';
const fixtureDestination='+919000000001';

function seedClaim(f,{id=randomUUID(),declared='yes',purposeCode='property_information',
 reference='signed-consent-reference',submitted=at,review='approved',consentType='explicit',expires=null}={}){
 const captured=new Date(now-3600000).toISOString();
 f.r.db.prepare('UPDATE leads SET enquiry_at=? WHERE tenant_id=? AND id=?').run(captured,tid,lead);
 f.r.db.prepare(`INSERT INTO lead_consent_claims
  (tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,evidence_reference,captured_at,
   expires_at,source_name,source_reference,submitted_by,submitted_at,review_status,reviewed_by,reviewed_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  .run(tid,id,lead,fixtureDestination,declared,declared==='yes'?consentType:null,
   declared==='yes'?purposeCode:null,declared==='yes'?'signed_form':null,
   declared==='yes'?reference:null,declared==='yes'?captured:null,expires,
   declared==='yes'?'Signed enquiry form':null,declared==='yes'?'source-form-001':null,
   'client',submitted,review,review==='pending'?null:admin.id,review==='pending'?null:at);
}

test('SQLite policy rejects a later pending claim and a later explicit No declaration',async()=>{
 const f=fixture();try{
  seedClaim(f);
  assert.equal(await firstPartyConsentExpiry(f.env.CRM_DB,{tenantId:tid,leadId:lead,destination:fixtureDestination,purpose:'property_information',consentReference:'signed-consent-reference'},{now}),now+60000);
  seedClaim(f,{reference:'new-pending-consent',submitted:new Date(now+1000).toISOString(),review:'pending'});
  assert.equal(await firstPartyConsentExpiry(f.env.CRM_DB,{tenantId:tid,leadId:lead,destination:fixtureDestination,purpose:'property_information',consentReference:'signed-consent-reference'},{now}),null);
 }finally{f.close()}
 const g=fixture();try{
  seedClaim(g);
  seedClaim(g,{declared:'no',purposeCode:null,reference:null,submitted:new Date(now+1000).toISOString(),review:'pending'});
  assert.equal(await firstPartyConsentExpiry(g.env.CRM_DB,{tenantId:tid,leadId:lead,destination:fixtureDestination,purpose:'property_information',consentReference:'signed-consent-reference'},{now}),null);
 }finally{g.close()}
});

test('SQLite consent schema requires expiry for inferred/service approvals',()=>{
 const f=fixture();try{
  assert.throws(()=>seedClaim(f,{consentType:'inferred'}),/CHECK constraint failed/);
  assert.throws(()=>seedClaim(f,{consentType:'service'}),/CHECK constraint failed/);
  seedClaim(f,{consentType:'inferred',expires:new Date(now+86400000).toISOString()});
 }finally{f.close()}
});

test('global DND is append-only and customer erasure can remove consent evidence',async()=>{
 const f=fixture();try{
  seedClaim(f);
  f.c.db.prepare(`INSERT INTO global_call_suppressions(mobile_e164,source,reason,actor,created_at)
   VALUES(?,'customer_request','Customer requested no further AR3D calls','test',?)`).run(fixtureDestination,at);
  const exactScope={tenantId:tid,leadId:lead,destination:fixtureDestination,purpose:'property_information',consentReference:'signed-consent-reference'};
  assert.equal(await firstPartyDndExpiry(f.env.CONTROL_DB,f.env.CRM_DB,exactScope,{now}),null);
  assert.throws(()=>f.c.db.prepare('UPDATE global_call_suppressions SET reason=? WHERE mobile_e164=?').run('changed',fixtureDestination),/append-only/);
  assert.throws(()=>f.c.db.prepare('DELETE FROM global_call_suppressions WHERE mobile_e164=?').run(fixtureDestination),/permanent/);
  assert.throws(()=>f.r.db.prepare('DELETE FROM lead_consent_claims WHERE tenant_id=? AND lead_id=?').run(tid,lead),/immutable/);
  f.r.db.prepare(`INSERT INTO customer_erasure_receipts(tenant_id,lead_id,mobile_e164,case_ref,actor,erased_at)
   VALUES(?,?,?,?,?,?)`).run(tid,lead,fixtureDestination,'ERASURE-CASE-001','super-admin',at);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads WHERE tenant_id=? AND id=?').get(tid,lead).n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM lead_consent_claims WHERE tenant_id=? AND lead_id=?').get(tid,lead).n,0);
 }finally{f.close()}
});
