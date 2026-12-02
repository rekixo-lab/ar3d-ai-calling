import test from 'node:test';
import assert from 'node:assert/strict';
import {providerAllowsCall,providerDndExpiry} from '../src/provider-dnd.mjs';
const scope={tenantId:'11111111-1111-4111-8111-111111111111',destination:'+919000000000',purpose:'property_information'};
const service=change=>({async fetch(req){
 const input=await req.json();
 assert.deepEqual(Object.keys(input).sort(),['destination','nonce','purpose','tenantId']);
 return Response.json({...input,decision:'allowed',expiresAt:Date.now()+30000,...change});
}});
test('fresh carrier clearance is bound to an exact tenant, recipient, purpose and one-use nonce',async()=>{
 assert.equal(await providerAllowsCall(service({}),scope),true);
 for(const change of [
  {decision:'blocked'},{purpose:'other'},{tenantId:'22222222-2222-4222-8222-222222222222'},
  {destination:'+919000000001'},{nonce:'replayed'},{expiresAt:0},
  {expiresAt:Date.now()+120000},{extra:'unexpected'},{destination:undefined}
 ])assert.equal(await providerAllowsCall(service(change),scope),false,JSON.stringify(change));
 assert.equal(await providerAllowsCall(null,scope),false);
 assert.equal(await providerAllowsCall({fetch:async()=>{throw Error()}},scope),false);
});
test('invalid or expanded DND scopes fail closed without contacting the private service',async()=>{
 let calls=0;const binding={fetch:async()=>{calls++;return Response.json({})}};
 for(const invalid of [
  null,{}, {...scope,tenantId:'synthetic'}, {...scope,destination:'+915000000001'},
  {...scope,purpose:'Property_Information'}, {...scope,extra:'not allowed'}
 ])assert.equal(await providerAllowsCall(binding,invalid),false);
 assert.equal(calls,0);
});
test('redirects, non-JSON, malformed and oversized DND responses fail closed',async()=>{
 const responses=[
  new Response(null,{status:302,headers:{Location:'https://untrusted.invalid'}}),
  new Response('blocked',{status:200,headers:{'Content-Type':'text/plain'}}),
  new Response('{bad json',{status:200,headers:{'Content-Type':'application/json'}}),
  new Response('x'.repeat(4096),{status:200,headers:{'Content-Type':'application/json'}})
 ];
 for(const response of responses)
  assert.equal(await providerAllowsCall({fetch:async()=>response},scope),false);
});

test('redirected successful response is not carrier clearance',async()=>{
 const binding={async fetch(req){
  const response=await service({}).fetch(req);
  Object.defineProperty(response,'redirected',{value:true});
  return response;
 }};
 assert.equal(await providerAllowsCall(binding,scope),false);
});

test('verified DND exposes only its bounded expiry for the final dial check',async()=>{
 const expiry=Date.now()+30000;
 assert.equal(await providerDndExpiry(service({expiresAt:expiry}),scope),expiry);
 assert.equal(await providerDndExpiry(service({decision:'blocked'}),scope),null);
});
