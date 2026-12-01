import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {privateAuthorityWorker,authorityConfig} from '../src/private-authority-relay.mjs';
import {providerAllowsConsent} from '../src/provider-consent.mjs';
import {providerAllowsCall} from '../src/provider-dnd.mjs';

const scope={tenantId:'11111111-1111-4111-8111-111111111111',destination:'+919000000001',purpose:'property_information'};
const consent={...scope,leadId:'33333333-3333-4333-8333-333333333333',consentReference:'synthetic-registrar-reference'};
const env={AUTHORITY_URL:'https://authority.example.com/v1/check',AUTHORITY_TOKEN:'synthetic-authority-token-12345',AUTHORITY_APPROVAL_REF:'synthetic-provider-contract'};
const proof=(kind,q,change={})=>({...q,decision:'allowed',expiresAt:Date.now()+20000,
 ...(kind==='consent'?{audience:'ar3d_calling_consent',evidenceSha256:'a'.repeat(64),consentRecordedAt:Date.now()-2000}:{}),...change});
function binding(kind,change={},customEnv=env){
 const relay=privateAuthorityWorker(kind,{fetcher:async(url,init)=>{
  assert.equal(url,env.AUTHORITY_URL);assert.equal(init.redirect,'manual');assert.equal(init.method,'POST');
  assert.equal(init.headers.Authorization,'Bearer '+env.AUTHORITY_TOKEN);
  return Response.json(proof(kind,JSON.parse(init.body),change));
 }});
 return {fetch:req=>relay.fetch(req,customEnv)};
}
test('private relays satisfy existing main-worker contracts using independently returned proof',async()=>{
 assert.equal(await providerAllowsConsent(binding('consent'),consent),true);
 assert.equal(await providerAllowsCall(binding('dnd'),scope),true);
});
test('relay denies unavailable, forged, stale, unrelated and incomplete authority proof',async()=>{
 for(const kind of ['consent','dnd']){
  const call=b=>kind==='consent'?providerAllowsConsent(b,consent):providerAllowsCall(b,scope);
  for(const change of [{decision:'denied'},{tenantId:'other'},{nonce:'replayed'},{expiresAt:0},{expiresAt:Date.now()+120000},{extra:'unexpected'}])
   assert.equal(await call(binding(kind,change)),false);
  assert.equal(await call(binding(kind,{},{})),false);
  assert.equal(await call(binding(kind,{}, {...env,AUTHORITY_URL:'http://authority.example.com/v1/check'})),false);
 }
 assert.equal(await providerAllowsConsent(binding('consent',{evidenceSha256:'invalid'}),consent),false);
 assert.equal(await providerAllowsConsent(binding('consent',{consentRecordedAt:Date.now()+5000}),consent),false);
});
test('invalid scope and public ingress never contact an upstream authority',async()=>{
 let calls=0;
 const relay=privateAuthorityWorker('consent',{fetcher:async()=>{calls++;throw Error('unexpected')}});
 for(const [url,body] of [
  ['https://public.example.com/v1/check',{}],
  ['https://calling-consent.internal/v1/check?extra=true',{}],
  ['https://calling-consent.internal/v1/check',{version:1,...consent,nonce:crypto.randomUUID(),consentReference:'client-declared:fake'}],
  ['https://calling-consent.internal/v1/check',{version:1,...consent,nonce:crypto.randomUUID(),decision:'allowed'}]
 ])assert.notEqual((await relay.fetch(new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),env)).status,200);
 assert.equal(calls,0);
 for(const AUTHORITY_URL of ['http://authority.example.com/v1/check','https://127.0.0.1/v1/check','https://a.internal/v1/check','https://user:pass@authority.example.com/v1/check','https://authority.example.com/v1/check?token=x'])
  assert.equal(authorityConfig({...env,AUTHORITY_URL}),null);
});
test('redirects, oversized responses and provider failures never authorize calls',async()=>{
 for(const makeResponse of [()=>new Response(null,{status:302,headers:{Location:'https://elsewhere.example.com'}}),()=>new Response('x'.repeat(5000),{headers:{'Content-Type':'application/json'}}),()=>{throw Error('offline')} ]){
  const relay=privateAuthorityWorker('dnd',{fetcher:async()=>makeResponse()});
  assert.equal(await providerAllowsCall({fetch:r=>relay.fetch(r,env)},scope),false);
 }
});
test('dedicated worker configs expose neither public nor version URLs',()=>{
 for(const kind of ['consent','dnd']){
  const config=JSON.parse(readFileSync('deploy/private-'+kind+'.jsonc','utf8'));
  assert.equal(config.name,'ar3d-calling-'+kind);
  assert.equal(config.workers_dev,false);assert.equal(config.preview_urls,false);
  assert.deepEqual(config.routes,[]);
  assert.equal(config.main,'../src/private-'+kind+'-worker.mjs');
  assert.equal(config.d1_databases,undefined);
  assert.equal(config.r2_buckets,undefined);
 }
});
