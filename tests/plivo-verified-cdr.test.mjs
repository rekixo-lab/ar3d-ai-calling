import test from 'node:test';
import assert from 'node:assert/strict';
import {readVerifiedPlivoCdr,readVerifiedPlivoTransferCdr} from '../src/plivo-verified-cdr.mjs';

const env={PLIVO_AUTH_ID:'TESTACCOUNT123',PLIVO_AUTH_TOKEN:'SYNTHETICAUTHTOKEN123'};
const job={accountSid:env.PLIVO_AUTH_ID,callUuid:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',caller:'+918000000000',destination:'+919000000001'};
const good={call_uuid:job.callUuid,call_direction:'outbound',from_number:'918000000000',to_number:'919000000001',billed_duration:60,call_duration:40,total_amount:'0.01234'};
const gateway=data=>async()=>Response.json(data);

test('shared CDR verifier uses the configured account and exact call identity, and projects only needed fields',async()=>{
 let reads=0;
 const result=await readVerifiedPlivoCdr(env,job,{fetcher:async(url,opts)=>{
  reads++;
  assert.equal(url,'https://api.plivo.com/v1/Account/TESTACCOUNT123/Call/'+job.callUuid+'/');
  assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
  assert.equal(opts.headers.Authorization,'Basic '+btoa(env.PLIVO_AUTH_ID+':'+env.PLIVO_AUTH_TOKEN));
  return Response.json({...good,private_metadata:'must not escape'});
 }});
 assert.equal(reads,1);
 assert.deepEqual(result,{ok:true,cdr:{call_uuid:job.callUuid,billed_duration:60,call_duration:40,total_amount:'0.01234'}});
});

test('invalid expected account, call UUID or phone identity fails before provider access',async()=>{
 let reads=0;
 for(const bad of [{...job,accountSid:'OTHERACCOUNT'},{...job,callUuid:'../untrusted'},{...job,caller:null},{...job,destination:''},{...job,caller:'91800-000-0000'},{...job,destination:'0000000000'}]){
  const result=await readVerifiedPlivoCdr(env,bad,{fetcher:async()=>{reads++;throw Error('unexpected provider access')}});
  assert.equal(result.ok,false);
 }
 assert.equal(reads,0);
});

test('malformed, contradictory, or non-outbound CDR evidence is rejected',async()=>{
 for(const bad of [null,[],{...good,from_number:null},{...good,to_number:'919000000099'},{...good,call_direction:'inbound'},{...good,call_uuid:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'},{...good,billed_duration:30},{...good,billed_duration:'60'},{...good,total_amount:0.01},{...good,total_amount:'1e-5'}]){
  assert.equal((await readVerifiedPlivoCdr(env,job,{fetcher:gateway(bad)})).ok,false);
 }
});

test('CDR body is bounded by actual UTF-8 bytes even without content-length',async()=>{
 let cancelled=false;
 const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(4096));controller.enqueue(new Uint8Array(4097));},cancel(){cancelled=true;}});
 const result=await readVerifiedPlivoCdr(env,job,{fetcher:async()=>new Response(stream,{headers:{'Content-Type':'application/json'}})});
 assert.equal(result.ok,false);assert.equal(cancelled,true);
 const invalidUtf8=new Uint8Array([0x7b,0x22,0xff,0x22,0x7d]);
 for(const response of [
  new Response(invalidUtf8,{headers:{'Content-Type':'application/json'}}),
  new Response(JSON.stringify(good),{headers:{'Content-Type':'text/html'}}),
  new Response(JSON.stringify(good),{headers:{'Content-Type':'application/json','Content-Length':'8193'}}),
  new Response(JSON.stringify(good),{status:302,headers:{'Content-Type':'application/json'}})
 ]){
  assert.equal((await readVerifiedPlivoCdr(env,job,{fetcher:async()=>response})).ok,false);
 }
});

const staffCallUuid='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const staffDestination='+919000000002';
const transfer={...job,staffCallUuid,staffDestination};
const staffGood={...good,call_uuid:staffCallUuid,to_number:staffDestination,parent_call_uuid:job.callUuid,call_duration:15,billed_duration:30,total_amount:'0.00617'};
const legs=(a,b)=>async url=>Response.json(url.endsWith('/'+job.callUuid+'/')?a:b);
test('a primary call cannot be settled with an explicitly linked B-leg CDR',async()=>{
 assert.equal((await readVerifiedPlivoCdr(env,job,{fetcher:gateway({...good,parent_call_uuid:staffCallUuid})})).ok,false);
 assert.equal((await readVerifiedPlivoCdr(env,job,{fetcher:gateway({...good,parent_call_uuid:null})})).ok,true);
});
test('transfer CDRs are individually scoped to the account, destinations and provider parent linkage',async()=>{
 const result=await readVerifiedPlivoTransferCdr(env,transfer,{fetcher:legs(good,staffGood)});
 assert.equal(result.ok,true);
 assert.equal(result.primary.billed_duration,60);
 assert.equal(result.staff.billed_duration,30);
 assert.equal(result.staff.total_amount,'0.00617');
 assert.equal(result.staff.call_uuid,staffCallUuid);
 assert.equal(Object.hasOwn(result,'total_amount'),false);
 for(const bad of [
  {...staffGood,parent_call_uuid:null},
  {...staffGood,parent_call_uuid:staffCallUuid},
  {...staffGood,parent_call_uuid:undefined},
  {...staffGood,to_number:job.destination},
  {...staffGood,from_number:staffDestination},
  {...staffGood,call_uuid:job.callUuid},
  {...staffGood,billed_duration:0}
 ])assert.equal((await readVerifiedPlivoTransferCdr(env,transfer,{fetcher:legs(good,bad)})).ok,false);
});
test('ambiguous or repeated transfer legs fail before any provider request',async()=>{
 let reads=0;
 for(const bad of [{...transfer,staffCallUuid:job.callUuid},{...transfer,staffDestination:job.destination},{...transfer,staffDestination:job.caller},{...transfer,staffDestination:'sip:unknown@example.com'},{...transfer,staffCallUuid:''}]){
  const r=await readVerifiedPlivoTransferCdr(env,bad,{fetcher:async()=>{reads++;throw Error('unexpected request')}});
  assert.equal(r.ok,false);
 }
 assert.equal(reads,0);
});
