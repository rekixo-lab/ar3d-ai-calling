import test from 'node:test';
import assert from 'node:assert/strict';
import {smoke,validateSmokeBase} from '../scripts/smoke-main.mjs';
import {css,js} from '../src/app-assets.mjs';
import {releaseStampSource} from '../scripts/stamp-production-release.mjs';
import worker from '../src/index.mjs';

const host='https://aicalling.ar3dstudio.in';
const xml='<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>';
const simulated=(calls,{wrongXml=false,releaseCommit=null,staleJs=false}={})=>async(url,init)=>{
 const path=new URL(url).pathname;
 calls.push({path,method:init.method,host:new URL(url).host});
 if(path==='/v1/provider/plivo/inbound-unavailable'){
  assert.equal(init.method,'POST');
  return new Response(wrongXml?'<Response><Dial>+911111111111</Dial></Response>':xml,
   {status:200,headers:{'Content-Type':'application/xml; charset=utf-8'}});
 }
 assert.equal(init.method,'GET');
 if(path==='/')return new Response('<title>AR3D AI Calling | AI telecalling software</title>',{headers:{'Content-Type':'text/html'}});
 if(path==='/pricing')return new Response('<title>Pricing | AR3D AI Calling</title>',{headers:{'Content-Type':'text/html'}});
 if(path==='/voices')return new Response('<title>Voices | AR3D AI Calling</title>',{headers:{'Content-Type':'text/html'}});
 if(path==='/health')return Response.json({service:'AR3D AI Calling',status:'foundation'},{headers:releaseCommit?{'X-AR3D-Release-Commit':releaseCommit}:{}});
 if(path==='/app')return new Response('<title>AR3D AI Calling</title>',
  {headers:{'Content-Type':'text/html'}});
 if(path==='/app/assets/style.css')return new Response(css,
  {headers:{'Content-Type':'text/css'}});
 if(path==='/app/assets/app.js')return new Response(staleJs?js+'\n/* stale release */':js,
  {headers:{'Content-Type':'text/javascript'}});
 if(path==='/v1/provider/unknown-transport')return Response.json({error:'not found'},{status:404});
 return Response.json({error:'sign in required'},{status:401});
};

test('Production smoke includes one no-dial Answer POST only on the exact Calling hostname',async()=>{
 const calls=[];
 assert.equal(await smoke(host,simulated(calls)),true);
 assert.equal(calls.filter(c=>c.method==='POST').length,1);
 assert.deepEqual(calls.filter(c=>c.method==='POST').map(c=>c.path),
  ['/v1/provider/plivo/inbound-unavailable']);
 assert.ok(calls.every(c=>c.host==='aicalling.ar3dstudio.in'));
});

test('deployed Answer URL must return immediate Hangup and never Dial',async()=>{
 const calls=[];
 assert.equal(await smoke(host,simulated(calls,{wrongXml:true})),false);
 assert.equal(calls.filter(c=>c.method==='POST').length,1);
});

test('smoke accepts only calling hostname and calling Worker URL',()=>{
 assert.equal(validateSmokeBase(host),host);
 assert.equal(validateSmokeBase('https://ar3d-ai-calling.sample.workers.dev'),
  'https://ar3d-ai-calling.sample.workers.dev');
 for(const url of [
  'https://admin.rekixo.com','http://aicalling.ar3dstudio.in',
  'https://other.ar3dstudio.in','https://aicalling.ar3dstudio.in/path',
  'https://aicalling.ar3dstudio.in?x=true'
 ])assert.throws(()=>validateSmokeBase(url),/isolated Calling Worker|invalid smoke target/);
});


test('read-only production monitor enforces a bounded per-endpoint latency budget',async()=>{
 const calls=[];
 const slow=async(url,init)=>{
  await new Promise(resolve=>setTimeout(resolve,8));
  return simulated(calls)(url,init);
 };
 assert.equal(await smoke(host,slow,{checkPlivoAnswer:false,maxLatencyMs:1,timeoutMs:1000}),false);
 assert.equal(calls.every(c=>c.method==='GET'),true);
});

test('release stamp requires the exact checked-out main revision',async()=>{
 const commit='a'.repeat(40);
 const source=releaseStampSource({ref:'refs/heads/main',commit,head:commit});
 assert.equal((await import('data:text/javascript,'+encodeURIComponent(source))).releaseCommit,commit);
 for(const changes of [{ref:'refs/heads/feature'},{head:'b'.repeat(40)},{commit:'bad'}])
  assert.throws(()=>releaseStampSource({ref:'refs/heads/main',commit,head:commit,...changes}),/Exact main checkout/);
 const response=await worker.fetch(new Request(host+'/health'),{});
 assert.equal(response.headers.get('X-AR3D-Release-Commit'),null);
 assert.equal(response.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(await response.json(),{service:'AR3D AI Calling',status:'foundation'});
});
test('release smoke rejects missing or stale revision and stale JS',async()=>{
 const commit='a'.repeat(40),opts={checkPlivoAnswer:false,expectedReleaseCommit:commit};
 assert.equal(await smoke(host,simulated([],{releaseCommit:commit}),opts),true);
 assert.equal(await smoke(host,simulated([],{releaseCommit:'b'.repeat(40)}),opts),false);
 assert.equal(await smoke(host,simulated([]),opts),false);
 assert.equal(await smoke(host,simulated([],{releaseCommit:commit,staleJs:true}),opts),false);
 await assert.rejects(smoke(host,simulated([]),{...opts,expectedReleaseCommit:''}),/invalid expected release revision/);
 assert.equal(await smoke(host,simulated([]),{checkPlivoAnswer:false}),true);
});
