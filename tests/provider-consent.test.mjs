import test from 'node:test';
import assert from 'node:assert/strict';
import {providerAllowsConsent,providerConsentExpiry} from '../src/provider-consent.mjs';
const scope={tenantId:'11111111-1111-4111-8111-111111111111',leadId:'33333333-3333-4333-8333-333333333333',destination:'+919000000001',purpose:'property_information',consentReference:'signed-consent-record-123'};
const service=change=>({async fetch(req){
 const body=await req.json();
 assert.deepEqual(Object.keys(body).sort(),['consentReference','destination','leadId','nonce','purpose','tenantId','version']);
 return Response.json({version:1,audience:'ar3d_calling_consent',...body,decision:'allowed',evidenceSha256:'a'.repeat(64),consentRecordedAt:Date.now()-1000,expiresAt:Date.now()+30000,...change});
}});
test('consent proof must be fresh, nonce-bound and exact to tenant, lead, destination, purpose and reference',async()=>{
 assert.equal(await providerAllowsConsent(service({}),scope),true);
 for(const change of [{decision:'denied'},{audience:'other'},{purpose:'insurance_renewal'},{leadId:'44444444-4444-4444-8444-444444444444'},{destination:'+919000000002'},{consentReference:'other'},{nonce:'replayed'},{evidenceSha256:'invalid'},{consentRecordedAt:Date.now()+30000},{expiresAt:Date.now()+120000},{extra:'unexpected'}])
  assert.equal(await providerAllowsConsent(service(change),scope),false,JSON.stringify(change));
});
test('missing, unavailable, malformed, redirected or oversized consent service fails closed',async()=>{
 assert.equal(await providerAllowsConsent(null,scope),false);
 assert.equal(await providerAllowsConsent({fetch:async()=>{throw Error('offline')}},scope),false);
 for(const response of [new Response(null,{status:302}),new Response('bad',{status:200,headers:{'Content-Type':'text/plain'}}),new Response('{bad',{status:200,headers:{'Content-Type':'application/json'}}),new Response('x'.repeat(5000),{status:200,headers:{'Content-Type':'application/json'}})])
  assert.equal(await providerAllowsConsent({fetch:async()=>response},scope),false);
});
test('invalid or expanded scope never contacts consent issuer',async()=>{
 let calls=0;const binding={fetch:async()=>{calls++;return Response.json({})}};
 for(const invalid of [null,{}, {...scope,leadId:'bad'}, {...scope,destination:'+915000000001'}, {...scope,purpose:'Property_Information'}, {...scope,consentReference:' '},{...scope,consentReference:'client-declared:website_enquiry:fake'},{...scope,unexpected:true}])
  assert.equal(await providerAllowsConsent(binding,invalid),false);
 assert.equal(calls,0);
});

test('consent proof expiring while the service response is in flight is rejected',async()=>{
 const now=Date.now();
 const binding={async fetch(req){
  const body=await req.json();
  await new Promise(resolve=>setTimeout(resolve,25));
  return Response.json({version:1,audience:'ar3d_calling_consent',...body,decision:'allowed',evidenceSha256:'a'.repeat(64),consentRecordedAt:now-1000,expiresAt:now+1});
 }};
 assert.equal(await providerAllowsConsent(binding,scope,{now}),false);
});
test('redirected successful response is not independent consent evidence',async()=>{
 const binding={async fetch(req){
  const response=await service({}).fetch(req);
  Object.defineProperty(response,'redirected',{value:true});
  return response;
 }};
 assert.equal(await providerAllowsConsent(binding,scope),false);
});

test('verified consent exposes only its bounded expiry for the final dial check',async()=>{
 const expiry=Date.now()+30000;
 assert.equal(await providerConsentExpiry(service({expiresAt:expiry}),scope),expiry);
 assert.equal(await providerConsentExpiry(service({decision:'denied'}),scope),null);
});
