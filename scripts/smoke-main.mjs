// Strictly non-telecom public smoke tests for the standalone AR3D Calling Worker.
// No authenticated session, customer data, secrets, or live provider calls.
// One safe POST checks the fixed <Hangup/> Plivo Application Answer URL;
// it cannot create a call or modify CRM and is restricted to the exact host.
import { fileURLToPath } from 'node:url';
import {css as expectedCss,js as expectedJs} from '../src/app-assets.mjs';

const PUBLIC_CUSTOM_HOST='aicalling.ar3dstudio.in';
export function validateSmokeBase(raw){
  let url;
  try{url=new URL(raw)}catch{throw Error('invalid smoke target')}
  if(url.protocol!=='https:'||url.username||url.password||url.port||
     url.pathname!=='/'||url.search||url.hash||
     (url.hostname!==PUBLIC_CUSTOM_HOST &&
      !/^ar3d-ai-calling\.[a-z0-9-]+\.workers\.dev$/i.test(url.hostname)))
    throw Error('smoke target must be the isolated Calling Worker or exact calling custom domain');
  return url.origin;
}

export async function smoke(base,fetchFn=fetch,{checkPlivoAnswer=true,maxLatencyMs=0,timeoutMs=5000,expectedReleaseCommit=null}={}){
  const origin=validateSmokeBase(base);
  if(expectedReleaseCommit!==null&&(typeof expectedReleaseCommit!=='string'||!/^[a-f0-9]{40}$/.test(expectedReleaseCommit)))throw Error('invalid expected release revision');
  if(!Number.isSafeInteger(maxLatencyMs)||maxLatencyMs<0||maxLatencyMs>10000||!Number.isSafeInteger(timeoutMs)||timeoutMs<500||timeoutMs>15000)throw Error('invalid smoke performance budget');
  const checks=[
    ['/',200,'text/html',async r=>(await r.text()).includes('<title>AR3D AI Calling | AI telecalling software</title>')],
    ['/pricing',200,'text/html',async r=>(await r.text()).includes('<title>Pricing | AR3D AI Calling</title>')],
    ['/voices',200,'text/html',async r=>(await r.text()).includes('<title>Voices | AR3D AI Calling</title>')],
    ['/health',200,'application/json',async r=>{
      const body=await r.json();return body.service==='AR3D AI Calling'&&body.status==='foundation'&&(expectedReleaseCommit===null||r.headers.get('X-AR3D-Release-Commit')===expectedReleaseCommit);
    }],
    ['/app',200,'text/html',async r=>(await r.text()).includes('AR3D AI Calling')],
    ['/app/assets/style.css',200,'text/css',async r=>{
      return (await r.text())===expectedCss;
    }],
    ['/app/assets/app.js',200,'text/javascript',async r=>{
      const js=await r.text();return js.includes('Calling Setup')&&js.includes('/v1/human/scripted-phone-pilot')&&js.includes('Sign out')&&(expectedReleaseCommit===null||js===expectedJs);
    }],
    ['/v1/human/me',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    ['/v1/human/scripted-phone-pilot',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    ['/v1/provider/unknown-transport',404,'application/json',async r=>(await r.json()).error==='not found'],
    ['/v1/human/leads/33333333-3333-4333-8333-333333333333/qualification',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    ['/v1/human/call-intent-proposals',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    ['/v1/human/voice-preview',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    // Public read-only monitoring ensures sensitive reports, exports and
    // customer-linked test actions never leak without a human login.
    ['/v1/human/operations/report',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    ['/v1/human/launch-readiness',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    ['/v1/human/exports/leads',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    ['/v1/human/audit',401,'application/json',async r=>(await r.json()).error==='sign in required'],
    ['/v1/human/ai-test-crm',401,'application/json',async r=>(await r.json()).error==='sign in required'],
  ];
  let ok=true;
  for(const [path,status,contentType,check] of checks){
    try{
      const started=Date.now();
      const response=await fetchFn(new URL(path,origin),{
        method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(timeoutMs)
      });
      const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
      const valid=response.status===status&&type===contentType&&await check(response);
      const elapsed=Date.now()-started;
      const withinBudget=maxLatencyMs===0||elapsed<=maxLatencyMs;
      console.log(path,'HTTP '+response.status,elapsed+'ms',valid&&withinBudget?'PASS':'FAIL');
      if(!valid||!withinBudget)ok=false;
    }catch{
      // Never print response bodies, internal errors or request metadata.
      console.log(path,'FAIL (network or unexpected response)');
      ok=false;
    }
  }
  // A production Plivo Application needs a *fixed* inbound Answer URL.
  // Its exact URL is deliberately an immediate Hangup with no D1/provider
  // reads or writes. A synthetic POST validates the deployed Cloudflare
  // route and XML before an operator connects the Production Application.
  if(checkPlivoAnswer){
   const path='/v1/provider/plivo/inbound-unavailable';
   try{
    const started=Date.now();
    const response=await fetchFn(new URL(path,origin),{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(timeoutMs),
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:''
    });
    const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    const xml=await response.text();
    const valid=response.status===200&&type==='application/xml'&&
      xml==='<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>';
    const elapsed=Date.now()-started;
    const withinBudget=maxLatencyMs===0||elapsed<=maxLatencyMs;
    console.log(path,'POST HTTP '+response.status,elapsed+'ms',valid&&withinBudget?'PASS':'FAIL');
    if(!valid||!withinBudget)ok=false;
  }catch{
    console.log(path,'POST FAIL (network or unexpected response)');
    ok=false;
   }
  }
  return ok;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  try{
    const ok=await smoke(process.argv[2],fetch,{expectedReleaseCommit:process.env.AR3D_EXPECTED_RELEASE_COMMIT??null});
    if(!ok)process.exitCode=1;
  }catch{
    console.error('Usage: node scripts/smoke-main.mjs https://aicalling.ar3dstudio.in');
    process.exitCode=2;
  }
}
