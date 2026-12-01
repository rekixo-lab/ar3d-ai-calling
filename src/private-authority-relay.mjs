// Private, read-only relay to an independently approved authority adapter.
// Never manufactures consent or DND clearance from local CRM data.
import {readBoundedBytes} from './scripted-speech.mjs';
const exact=(o,k)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const mobile=x=>typeof x==='string'&&/^\+91[6-9]\d{9}$/.test(x);
const purpose=x=>typeof x==='string'&&/^[a-z0-9_]{3,64}$/.test(x);
const reference=x=>typeof x==='string'&&x.length>=4&&x.length<=160&&x.trim()===x&&!/^client-declared:/i.test(x)&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(x);
const json=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const denied=()=>json({decision:'denied'},403);
const unavailable=()=>json({error:'authority_unavailable'},503);
const isJson=x=>x.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='application/json';
const scopeKeys=Object.freeze({
 consent:['version','tenantId','leadId','destination','purpose','consentReference','nonce'],
 dnd:['tenantId','destination','purpose','nonce']
});
export function authorityConfig(env){
 try{
  const token=env?.AUTHORITY_TOKEN,approval=env?.AUTHORITY_APPROVAL_REF,raw=env?.AUTHORITY_URL;
  if(typeof raw!=='string'||raw.length>2048||typeof token!=='string'||!/^[!-~]{24,2048}$/.test(token)||
   typeof approval!=='string'||!reference(approval))return null;
  const url=new URL(raw);
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||
    url.pathname==='/'||!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(url.hostname)||
    /\.(?:internal|local|localhost|invalid|test|example)$/i.test(url.hostname))return null;
  return {url:url.href,token};
 }catch{return null}
}
function validScope(kind,x){
 return exact(x,scopeKeys[kind])&&uuid(x.tenantId)&&mobile(x.destination)&&purpose(x.purpose)&&uuid(x.nonce)&&
  (kind==='dnd'||x.version===1&&uuid(x.leadId)&&reference(x.consentReference));
}
function validProof(kind,scope,p,started,now){
 const keys=[...scopeKeys[kind],'decision','expiresAt',...(kind==='consent'?['audience','evidenceSha256','consentRecordedAt']:[])];
 return exact(p,keys)&&scopeKeys[kind].every(k=>p[k]===scope[k])&&p.decision==='allowed'&&
   Number.isSafeInteger(p.expiresAt)&&p.expiresAt>now&&p.expiresAt<=started+60000&&
   (kind==='dnd'||p.audience==='ar3d_calling_consent'&&typeof p.evidenceSha256==='string'&&/^[a-f0-9]{64}$/.test(p.evidenceSha256)&&
    Number.isSafeInteger(p.consentRecordedAt)&&p.consentRecordedAt>0&&p.consentRecordedAt<=started);
}
export function privateAuthorityWorker(kind,{fetcher=fetch,clock=Date.now}={}){
 if(!Object.hasOwn(scopeKeys,kind))throw Error('invalid_authority_kind');
 const internal='https://calling-'+kind+'.internal/v1/check';
 return {async fetch(request,env){
  if(request.url!==internal)return json({error:'not_found'},404);
  if(request.method!=='POST')return json({error:'method_not_allowed'},405);
  if(!isJson(request))return denied();
  let scope;
  try{scope=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(request,2048)))}catch{return denied()}
  if(!validScope(kind,scope))return denied();
  const cfg=authorityConfig(env);
  if(!cfg)return unavailable();
  const started=clock();
  if(!Number.isSafeInteger(started)||started<0)return unavailable();
  try{
   const response=await fetcher(cfg.url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(1800),
    headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json','Accept':'application/json','Cache-Control':'no-store'},
    body:JSON.stringify(scope)});
   if(!(response instanceof Response)||response.status!==200||response.redirected||!isJson(response)){
    try{await response?.body?.cancel()}catch{}
    return response?.status===403||response?.status===404?denied():unavailable();
   }
   const proof=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(response,4096)));
   const now=clock();
   if(!Number.isSafeInteger(now)||now<started||!validProof(kind,scope,proof,started,now))return denied();
   // Return the independent authority's exact proof without altering nonce,
   // expiry, timestamp, consent reference, evidence digest or decision.
   return json(proof);
  }catch{return unavailable()}
 }};
}
