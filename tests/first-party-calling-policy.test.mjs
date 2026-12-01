import test from 'node:test';
import assert from 'node:assert/strict';
import {firstPartyConsentExpiry,firstPartyDndExpiry,firstPartyCallingPermission} from '../src/first-party-calling-policy.mjs';

const tenantId='22222222-2222-4222-8222-222222222222';
const leadId='33333333-3333-4333-8333-333333333333';
const destination='+919876543210';
const scope={tenantId,leadId,destination,purpose:'property_information',consentReference:'consent-ref-001'};
const now=Date.parse('2026-12-01T10:00:00.000Z');
const claim=(overrides={})=>({capturedAt:new Date(now-60000).toISOString(),expiresAt:null,
 reviewStatus:'approved',declaredStatus:'yes',destination,mobile:destination,
 consentStatus:'unknown',dndStatus:'unknown',optedOut:0,erased:0,...overrides});
function crm({consent=claim(),local={mobile:destination,consentStatus:'unknown',dndStatus:'unknown',optedOut:0,erased:0}}={}){
 return {prepare(sql){return {bind(...args){return {first:async()=>{
  if(sql.includes('FROM lead_consent_claims')){
   if(args[0]!==tenantId||args[1]!==leadId||args[2]!==destination||args[3]!==destination||
      args[4]!==scope.purpose||args[5]!==scope.consentReference)return null;
   return consent;
  }
  if(sql.includes('FROM leads l'))return local;
  return null;
 }}}}};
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
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({purpose:'other'})}),scope,{now}),now+60000);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({expiresAt:new Date(now-1).toISOString()})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({capturedAt:new Date(now+1).toISOString()})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({optedOut:1})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({erased:1})}),scope,{now}),null);
 assert.equal(await firstPartyConsentExpiry(crm({consent:claim({consentStatus:'denied'})}),scope,{now}),null);
});

test('first-party DND API checks tenant opt-out, erasure and platform-wide suppression',async()=>{
 assert.equal(await firstPartyDndExpiry(control(),crm(),scope,{now}),now+60000);
 assert.equal(await firstPartyDndExpiry(control({blocked:1}),crm(),scope,{now}),null);
 assert.equal(await firstPartyDndExpiry(control(),crm({local:{mobile:destination,consentStatus:'denied',dndStatus:'blocked',optedOut:0,erased:0}}),scope,{now}),null);
 assert.equal(await firstPartyDndExpiry(control(),crm({local:{mobile:destination,consentStatus:'unknown',dndStatus:'unknown',optedOut:1,erased:0}}),scope,{now}),null);
 assert.equal(await firstPartyDndExpiry(control(),crm({local:{mobile:destination,consentStatus:'unknown',dndStatus:'unknown',optedOut:0,erased:1}}),scope,{now}),null);
});

test('central calling permission requires both first-party consent and local DND to pass',async()=>{
 const result=await firstPartyCallingPermission(control(),crm(),scope,{now});
 assert.equal(result.allowed,true);assert.equal(result.expiresAt,now+60000);
 const denied=await firstPartyCallingPermission(control(),crm({consent:claim({reviewStatus:'pending'})}),scope,{now});
 assert.deepEqual(denied,{allowed:false,reason:'first_party_consent_not_verified'});
 const blocked=await firstPartyCallingPermission(control({blocked:1}),crm(),scope,{now});
 assert.deepEqual(blocked,{allowed:false,reason:'first_party_suppression_blocked'});
});
