import test from 'node:test';
import assert from 'node:assert/strict';
import {auditPrivateWorkerRoutes} from '../scripts/private-worker-route-audit.mjs';
const accountId='a'.repeat(32),token='synthetic-route-read-token-123456';
const zone=(n)=>({id:n.toString(16).padStart(32,'0'),account:{id:accountId},name:'private-zone-name.example.com'});
const route=(script)=>({id:'f'.repeat(32),pattern:'private-route-name.example.com/*',script});
const list=(zones,page,total)=>Response.json({success:true,result:zones,result_info:{page,count:zones.length,per_page:50,total_count:total,total_pages:Math.ceil(total/50)}});
const routes=(items)=>Response.json({success:true,result:items});
test('audit scans all visible pages using bounded GETs and returns only known private script names',async()=>{
 const zones=Array.from({length:51},(_,i)=>zone(i+1)),calls=[];
 const result=await auditPrivateWorkerRoutes({accountId,token,fetcher:async(raw,init)=>{
  const url=new URL(raw);calls.push(url.pathname);assert.equal(url.origin,'https://api.cloudflare.com');
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.headers.Authorization,'Bearer '+token);
  if(url.pathname==='/client/v4/zones'){
   assert.equal(url.searchParams.get('account.id'),accountId);
   const page=Number(url.searchParams.get('page'));return list(zones.slice((page-1)*50,page*50),page,51);
  }
  const id=url.pathname.split('/')[4];return routes(id===zones[50].id?[route('ar3d-calling-notice-record')]:[route('unrelated-worker')]);
 }});
 assert.deepEqual(result,{complete:true,checkedZones:51,exposed:['ar3d-calling-notice-record']});
 assert.equal(calls.length,53);assert.ok(!JSON.stringify(result).includes('private-route-name'));
});
test('incomplete inventory or unreadable zone never reports a complete clean audit',async()=>{
 for(const mode of ['forbidden','zero','missing_page','foreign_account','route_partial']){
  const result=await auditPrivateWorkerRoutes({accountId,token,fetcher:async(raw)=>{
   const url=new URL(raw);
   if(url.pathname==='/client/v4/zones'){
    if(mode==='forbidden')return new Response(null,{status:403});
    if(mode==='zero')return list([],1,0);
    if(mode==='missing_page')return list([zone(1)],1,51);
    if(mode==='foreign_account')return list([{...zone(1),account:{id:'b'.repeat(32)}}],1,1);
    return list([zone(1)],1,1);
   }
   return Response.json({success:true,result:[],result_info:{total_pages:2}});
  }});
  assert.equal(result.complete,false,mode);assert.deepEqual(result.exposed,[]);
 }
});
test('positive exposure survives a second inaccessible zone',async()=>{
 const result=await auditPrivateWorkerRoutes({accountId,token,fetcher:async(raw)=>{
  const url=new URL(raw);
  if(url.pathname==='/client/v4/zones')return list([zone(1),zone(2)],1,2);
  return url.pathname.includes(zone(1).id)?routes([route('ar3d-calling-notice-record')]):new Response(null,{status:403});
 }});
 assert.deepEqual(result,{complete:false,checkedZones:1,exposed:['ar3d-calling-notice-record']});
});
