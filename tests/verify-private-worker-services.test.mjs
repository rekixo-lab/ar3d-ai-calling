import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPrivateWorkerServices,privateServiceReadinessOverrides} from '../scripts/verify-private-worker-services.mjs';

const accountId='a'.repeat(32),token='synthetic-cloudflare-api-token-for-tests';

test('verifies only the remaining optional notice and GST private Worker bindings',async()=>{
 const requested=[];
 const result=await verifyPrivateWorkerServices({accountId,token,env:{
  AR3D_NOTICE_BINDINGS_READY:'true',AR3D_GST_IRP_BINDING_READY:'true'
 },fetcher:async(url,init)=>{
  requested.push({url,init});
  if(url.endsWith('/subdomain'))return Response.json({success:true,result:{enabled:false,previews_enabled:false}});
  if(url.includes('/workers/domains?'))return Response.json({success:true,result:[]});
  return new Response('synthetic worker script',{status:200});
 }});
 assert.deepEqual(result.verified,[
  'ar3d-calling-notice-record','ar3d-calling-notice-identity','ar3d-calling-gst-irp'
 ]);
 assert.equal(requested.length,9);
 assert.ok(requested.every(x=>x.init.method==='GET'&&x.init.redirect==='manual'));
 assert.ok(requested.every(x=>x.url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+accountId+'/workers/')));
 assert.ok(requested.every(x=>x.init.headers.Authorization==='Bearer '+token));
});

test('consent and DND are first-party application services, not optional private Workers',async()=>{
 let calls=0;
 for(const kind of ['consent','dnd']){
  await assert.rejects(verifyPrivateWorkerServices({accountId,token,kind,fetcher:async()=>{calls++;return new Response('unused')}}),/invalid_private_worker_kind/);
 }
 assert.equal(calls,0);
 const result=await verifyPrivateWorkerServices({accountId,token,env:{},fetcher:async()=>{calls++;return new Response('unused')}});
 assert.deepEqual(result,{verified:[],missing:[]});
 assert.equal(calls,0);
});

test('a missing notice Worker disables only the optional notice lane',async()=>{
 const result=await verifyPrivateWorkerServices({accountId,token,allowMissing:true,env:{
  AR3D_NOTICE_BINDINGS_READY:'true'
 },fetcher:async url=>{
  if(url.endsWith('/ar3d-calling-notice-identity'))return new Response('missing',{status:404});
  if(url.endsWith('/subdomain'))return Response.json({success:true,result:{enabled:false,previews_enabled:false}});
  if(url.includes('/workers/domains?'))return Response.json({success:true,result:[]});
  return new Response('synthetic private Worker');
 }});
 assert.deepEqual(result,{verified:['ar3d-calling-notice-record'],missing:['ar3d-calling-notice-identity']});
 assert.deepEqual(privateServiceReadinessOverrides(result.missing),{AR3D_NOTICE_BINDINGS_READY:'false'});
});

test('missing GST IRP remains a hard block when statutory e-invoicing is approved',()=>{
 assert.throws(()=>privateServiceReadinessOverrides(['ar3d-calling-gst-irp'],{
  AR3D_GST_IRP_ENABLED:'approved'
 }),/gst_irp_worker_missing_when_enabled/);
 assert.deepEqual(privateServiceReadinessOverrides(['ar3d-calling-gst-irp']),{
  AR3D_GST_IRP_BINDING_READY:'false'
 });
});

test('permission and redirect errors fail closed without exposing provider response bodies',async()=>{
 for(const status of [301,302,401,403,500]){
  await assert.rejects(verifyPrivateWorkerServices({accountId,token,env:{
   AR3D_NOTICE_BINDINGS_READY:'true'
  },fetcher:async()=>new Response('private body must not be logged',{status})}),/private_worker_inspection_rejected:ar3d-calling-notice-record:/);
 }
});

test('private Worker script existence is not enough when public, preview or custom-domain exposure is enabled',async()=>{
 for(const [sub,domains,expected] of [
  [{enabled:true,previews_enabled:false},[],/public_or_preview_url/],
  [{enabled:false,previews_enabled:true},[],/public_or_preview_url/],
  [{enabled:false},[],/public_or_preview_url/],
  [{enabled:false,previews_enabled:false},[{service:'ar3d-calling-notice-record',hostname:'private-host.invalid'}],/custom_domain_present/]
 ]){
  await assert.rejects(verifyPrivateWorkerServices({accountId,token,kind:'notice-record',fetcher:async url=>{
   if(url.endsWith('/subdomain'))return Response.json({success:true,result:sub});
   if(url.includes('/workers/domains?'))return Response.json({success:true,result:domains});
   return new Response('synthetic script');
  }}),e=>expected.test(e.message)&&!e.message.includes('private-host.invalid'));
 }
});

test('metadata failure and truncated domain inventory never pass private exposure verification',async()=>{
 for(const [result,pattern] of [
  [()=>new Response('provider private body',{status:403}),/exposure_inspection_unavailable/],
  [()=>Response.json({success:false,result:[]}),/exposure_inspection_unavailable/],
  [()=>Response.json({success:true,result:[],result_info:{count:1,total_pages:2}}),/domain_inventory_incomplete/]
 ]){
  await assert.rejects(verifyPrivateWorkerServices({accountId,token,kind:'notice-record',fetcher:async url=>{
   if(url.endsWith('/subdomain'))return Response.json({success:true,result:{enabled:false,previews_enabled:false}});
   if(url.includes('/workers/domains?'))return result();
   return new Response('synthetic script');
  }}),e=>pattern.test(e.message)&&!e.message.includes('provider private body'));
 }
});
