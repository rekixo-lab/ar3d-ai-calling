import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPrivateWorkerServices,privateServiceReadinessOverrides} from '../scripts/verify-private-worker-services.mjs';

const accountId='a'.repeat(32),token='synthetic-cloudflare-api-token-for-tests';

test('verifies every explicitly enabled private Worker binding before deployment',async()=>{
 const requested=[];
 const result=await verifyPrivateWorkerServices({accountId,token,env:{
  AR3D_CONSENT_BINDING_READY:'true',AR3D_DND_BINDING_READY:'true',
  AR3D_NOTICE_BINDINGS_READY:'true',AR3D_GST_IRP_BINDING_READY:'true'
 },fetcher:async(url,init)=>{
  requested.push({url,init});
  if(url.endsWith('/subdomain'))return Response.json({success:true,result:{enabled:false,previews_enabled:false}});
  if(url.includes('/workers/domains?'))return Response.json({success:true,result:[]});
  return new Response('synthetic worker script',{status:200});
 }});
 assert.deepEqual(result.verified,[
  'ar3d-calling-consent','ar3d-calling-dnd','ar3d-calling-notice-record',
  'ar3d-calling-notice-identity','ar3d-calling-gst-irp'
 ]);
 assert.equal(requested.length,15);
 assert.ok(requested.every(x=>x.init.method==='GET'&&x.init.redirect==='manual'));
 assert.ok(requested.every(x=>x.url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+accountId+'/workers/')));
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
 assert.deepEqual(result,{verified:[],missing:[]});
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

test('private Worker script existence is not enough when public, preview or custom-domain exposure is enabled',async()=>{
 for(const [sub,domains,expected] of [
  [{enabled:true,previews_enabled:false},[],/public_or_preview_url/],
  [{enabled:false,previews_enabled:true},[],/public_or_preview_url/],
  [{enabled:false},[],/public_or_preview_url/],
  [{enabled:false,previews_enabled:false},[{service:'ar3d-calling-consent',hostname:'private-host.invalid'}],/custom_domain_present/]
 ]){
  await assert.rejects(verifyPrivateWorkerServices({accountId,token,env:{},kind:'consent',fetcher:async url=>{
   if(url.endsWith('/subdomain'))return Response.json({success:true,result:sub});
   if(url.includes('/workers/domains?'))return Response.json({success:true,result:domains});
   return new Response('synthetic script');
  }}),e=>expected.test(e.message)&&!e.message.includes('private-host.invalid'));
 }
});
test('metadata failure, truncated domain inventory and invalid explicit kind never pass private exposure verification',async()=>{
 for(const [result,pattern] of [
  [()=>new Response('provider private body',{status:403}),/exposure_inspection_unavailable/],
  [()=>Response.json({success:false,result:[]}),/exposure_inspection_unavailable/],
  [()=>Response.json({success:true,result:[],result_info:{count:1,total_pages:2}}),/domain_inventory_incomplete/]
 ]){
  await assert.rejects(verifyPrivateWorkerServices({accountId,token,kind:'dnd',fetcher:async url=>{
   if(url.endsWith('/subdomain'))return Response.json({success:true,result:{enabled:false,previews_enabled:false}});
   if(url.includes('/workers/domains?'))return result();
   return new Response('synthetic script');
  }}),e=>pattern.test(e.message)&&!e.message.includes('provider private body'));
 }
 let calls=0;
 await assert.rejects(verifyPrivateWorkerServices({accountId,token,kind:'unrelated-production',fetcher:async()=>{calls++;throw Error('unexpected')}}),/invalid_private_worker_kind/);
 assert.equal(calls,0);
});

test('safe publish reports missing optional authorities without trusting or binding them',async()=>{
 const result=await verifyPrivateWorkerServices({accountId,token,allowMissing:true,env:{
  AR3D_CONSENT_BINDING_READY:'true',AR3D_DND_BINDING_READY:'true'
 },fetcher:async url=>{
  if(url.endsWith('/ar3d-calling-consent'))return new Response('missing',{status:404});
  if(url.endsWith('/subdomain'))return Response.json({success:true,result:{enabled:false,previews_enabled:false}});
  if(url.includes('/workers/domains?'))return Response.json({success:true,result:[]});
  return new Response('synthetic private Worker');
 }});
 assert.deepEqual(result,{verified:['ar3d-calling-dnd'],missing:['ar3d-calling-consent']});
 assert.deepEqual(privateServiceReadinessOverrides(result.missing),{
  AR3D_CONSENT_BINDING_READY:'false',AR3D_DND_BINDING_READY:'false'
 });
});

test('a missing member disables the whole notice authority pair and unapproved GST IRP stays off',()=>{
 assert.deepEqual(privateServiceReadinessOverrides(['ar3d-calling-notice-record']),{
  AR3D_NOTICE_BINDINGS_READY:'false'
 });
 assert.deepEqual(privateServiceReadinessOverrides(['ar3d-calling-gst-irp']),{
  AR3D_GST_IRP_BINDING_READY:'false'
 });
 assert.throws(()=>privateServiceReadinessOverrides(['ar3d-calling-gst-irp'],{
  AR3D_GST_IRP_ENABLED:'approved'
 }),/gst_irp_worker_missing_when_enabled/);
});

test('existing private Worker exposure or metadata errors still block safe publish',async()=>{
 await assert.rejects(verifyPrivateWorkerServices({accountId,token,allowMissing:true,env:{
  AR3D_DND_BINDING_READY:'true'
 },fetcher:async url=>{
  if(url.endsWith('/subdomain'))return Response.json({success:true,result:{enabled:true,previews_enabled:false}});
  return new Response('synthetic private Worker');
 }}),/private_worker_public_or_preview_url/);
});
