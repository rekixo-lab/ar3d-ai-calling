// Private service binding that resolves a consent reference against the
// authoritative customer-consent record. A client-supplied reference alone
// never authorizes a call; the verifier must return a fresh scope-bound proof.
import {readBoundedBytes} from './scripted-speech.mjs';

const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const mobile=x=>typeof x==='string'&&/^\+91[6-9]\d{9}$/.test(x);
const purpose=x=>typeof x==='string'&&/^[a-z0-9_]{3,64}$/.test(x);
const reference=x=>typeof x==='string'&&!/^client-declared:/i.test(x)&&x.trim()===x&&x.length>=4&&x.length<=160&&
 !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(x);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));

export async function providerConsentExpiry(binding,scope,{now=Date.now()}={}){
 if(typeof binding?.fetch!=='function'||
    !exact(scope,['tenantId','leadId','destination','purpose','consentReference'])||
    !uuid(scope.tenantId)||!uuid(scope.leadId)||!mobile(scope.destination)||
    !purpose(scope.purpose)||!reference(scope.consentReference)||
    !Number.isSafeInteger(now)||now<0)return null;
 const nonce=crypto.randomUUID(),started=Date.now();
 try{
  const response=await binding.fetch(new Request('https://calling-consent.internal/v1/check',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(3000),
   headers:{'Content-Type':'application/json','Accept':'application/json','Cache-Control':'no-store'},
   body:JSON.stringify({version:1,...scope,nonce})
  }));
  if(!(response instanceof Response)||response.status!==200||response.redirected||
     response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'){
   try{await response?.body?.cancel()}catch{}
   return null;
  }
  const proof=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(response,4096)));
  const observed=now+Math.max(0,Date.now()-started);
  return (Number.isSafeInteger(observed)&&exact(proof,['version','audience','tenantId','leadId','destination','purpose','consentReference',
   'nonce','decision','evidenceSha256','consentRecordedAt','expiresAt'])&&
   proof.version===1&&proof.audience==='ar3d_calling_consent'&&proof.decision==='allowed'&&
   proof.tenantId===scope.tenantId&&proof.leadId===scope.leadId&&
   proof.destination===scope.destination&&proof.purpose===scope.purpose&&
   proof.consentReference===scope.consentReference&&proof.nonce===nonce&&
   typeof proof.evidenceSha256==='string'&&/^[a-f0-9]{64}$/.test(proof.evidenceSha256)&&
   Number.isSafeInteger(proof.consentRecordedAt)&&proof.consentRecordedAt>0&&proof.consentRecordedAt<=observed&&
   Number.isSafeInteger(proof.expiresAt)&&proof.expiresAt>observed&&proof.expiresAt<=observed+60000)?proof.expiresAt:null;
 }catch{return null}
}

export async function providerAllowsConsent(binding,scope,options){return (await providerConsentExpiry(binding,scope,options))!==null}
