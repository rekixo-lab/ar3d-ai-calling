// Private service binding owned by the deployment operator. The service checks
// the carrier's suppression source for this recipient and calling purpose.
import {readBoundedBytes} from './scripted-speech.mjs';

const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const mobile=x=>typeof x==='string'&&/^\+91[6-9]\d{9}$/.test(x);
const purpose=x=>typeof x==='string'&&/^[a-z0-9_]{3,64}$/.test(x);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));

export async function providerDndExpiry(binding,scope){
 if(typeof binding?.fetch!=='function'||!exact(scope,['tenantId','destination','purpose'])||
    !uuid(scope.tenantId)||!mobile(scope.destination)||!purpose(scope.purpose))return null;
 const nonce=crypto.randomUUID();
 try{
  const response=await binding.fetch(new Request('https://calling-dnd.internal/v1/check',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(3000),
   headers:{'Content-Type':'application/json','Accept':'application/json','Cache-Control':'no-store'},
   body:JSON.stringify({...scope,nonce})
  }));
  if(!(response instanceof Response)||response.status!==200||response.redirected||
     response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'){
   try{await response?.body?.cancel()}catch{}
   return null;
  }
  const proof=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(response,2048)));
  const now=Date.now();
  return (exact(proof,['tenantId','destination','purpose','nonce','decision','expiresAt'])&&
   proof.decision==='allowed'&&proof.nonce===nonce&&proof.tenantId===scope.tenantId&&
   proof.destination===scope.destination&&proof.purpose===scope.purpose&&
   Number.isSafeInteger(proof.expiresAt)&&proof.expiresAt>now&&proof.expiresAt<=now+60000)?proof.expiresAt:null;
 }catch{return null}
}

export async function providerAllowsCall(binding,scope){return (await providerDndExpiry(binding,scope))!==null}
