// Private service binding owned by the deployment operator. The service checks
// the carrier's suppression source for this recipient and calling purpose.
import {readBoundedBytes} from './scripted-speech.mjs';

export async function providerAllowsCall(binding,scope){
 if(typeof binding?.fetch!=='function')return false;
 const nonce=crypto.randomUUID();
 try{
  const response=await binding.fetch(new Request('https://calling-dnd.internal/v1/check',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(3000),
   headers:{'Content-Type':'application/json','Cache-Control':'no-store'},
   body:JSON.stringify({...scope,nonce})
  }));
  if(response.status!==200||response.headers.get('content-type')?.split(';')[0]!=='application/json')return false;
  const proof=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(response,2048)));
  const now=Date.now();
  return proof.decision==='allowed'&&proof.nonce===nonce&&proof.tenantId===scope.tenantId&&
   proof.destination===scope.destination&&proof.purpose===scope.purpose&&
   Number.isSafeInteger(proof.expiresAt)&&proof.expiresAt>now&&proof.expiresAt<=now+60000;
 }catch{return false}
}
