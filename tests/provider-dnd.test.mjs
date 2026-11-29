import test from 'node:test';
import assert from 'node:assert/strict';
import {providerAllowsCall} from '../src/provider-dnd.mjs';
const scope={tenantId:'synthetic',destination:'+919000000000',purpose:'property_information'};
const service=change=>({async fetch(req){
 const proof={...await req.json(),decision:'allowed',expiresAt:Date.now()+30000};
 return Response.json({...proof,...change});
}});
test('fresh carrier clearance is bound to this request, purpose and recipient',async()=>{
 assert.equal(await providerAllowsCall(service({}),scope),true);
 for(const change of [{decision:'blocked'},{purpose:'other'},{tenantId:'other'},{destination:'other'},{nonce:'replayed'},{expiresAt:0},{expiresAt:Date.now()+120000}]){
  assert.equal(await providerAllowsCall(service(change),scope),false);
 }
 assert.equal(await providerAllowsCall(null,scope),false);
 assert.equal(await providerAllowsCall({fetch:async()=>{throw Error()}},scope),false);
});
