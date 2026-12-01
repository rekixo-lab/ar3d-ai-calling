import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPrivateWorkerServices} from '../scripts/verify-private-worker-services.mjs';

const accountId='a'.repeat(32),token='synthetic-cloudflare-api-token-for-tests';

test('verifies every explicitly enabled private Worker binding before deployment',async()=>{
 const requested=[];
 const result=await verifyPrivateWorkerServices({accountId,token,env:{
  AR3D_CONSENT_BINDING_READY:'true',AR3D_DND_BINDING_READY:'true',
  AR3D_NOTICE_BINDINGS_READY:'true',AR3D_GST_IRP_BINDING_READY:'true'
 },fetcher:async(url,init)=>{
  requested.push({url,init});
  return new Response('synthetic worker script',{status:200});
 }});
 assert.deepEqual(result.verified,[
  'ar3d-calling-consent','ar3d-calling-dnd','ar3d-calling-notice-record',
  'ar3d-calling-notice-identity','ar3d-calling-gst-irp'
 ]);
 assert.equal(requested.length,5);
 assert.ok(requested.every(x=>x.init.method==='GET'&&x.init.redirect==='manual'));
 assert.ok(requested.every(x=>x.url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+accountId+'/workers/scripts/')));
 assert.ok(requested.every(x=>x.init.headers.Authorization==='Bearer '+token));
});

test('missing private consent Worker blocks before any migration can run',async()=>{
 await assert.rejects(verifyPrivateWorkerServices({accountId,token,env:{
  AR3D_CONSENT_BINDING_READY:'true'
 },fetcher:async()=>new Response('not found',{status:404})}),/required_private_workers_missing:ar3d-calling-consent/);
});

test('permission and redirect errors fail closed without exposing provider response bodies',async()=>{
 for(const status of [301,302,401,403,500]){
  await assert.rejects(verifyPrivateWorkerServices({accountId,token,env:{
   AR3D_DND_BINDING_READY:'true'
  },fetcher:async()=>new Response('private body must not be logged',{status})}),/private_worker_inspection_rejected:ar3d-calling-dnd:/);
 }
});

test('no optional private service is requested unless its readiness flag is explicit',async()=>{
 let calls=0;
 const result=await verifyPrivateWorkerServices({accountId,token,env:{},fetcher:async()=>{calls++;return new Response('unused')}});
 assert.deepEqual(result,{verified:[]});
 assert.equal(calls,0);
});

test('invalid Cloudflare inspection credentials fail closed',async()=>{
 await assert.rejects(verifyPrivateWorkerServices({accountId:'invalid',token,env:{}}),/credentials_missing/);
 await assert.rejects(verifyPrivateWorkerServices({accountId,token:'short',env:{}}),/credentials_missing/);
});


test('reports all missing private Workers in one read-only preflight',async()=>{
 const missing=[];
 await assert.rejects(verifyPrivateWorkerServices({accountId,token,env:{
  AR3D_CONSENT_BINDING_READY:'true',AR3D_DND_BINDING_READY:'true'
 },fetcher:async url=>{
  const service=url.split('/').at(-1);missing.push(service);
  return new Response('not found',{status:404});
 }}),/required_private_workers_missing:ar3d-calling-consent,ar3d-calling-dnd/);
 assert.deepEqual(missing,['ar3d-calling-consent','ar3d-calling-dnd']);
});
