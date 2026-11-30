// Private service adapters for client-owned authoritative systems. Deploy
// separately behind server-only service bindings; never expose to browsers.
// An upstream lookup must authenticate the recipient/business record itself.
// Neither phone possession, caller-supplied flags nor consent is identity.
import {INDUSTRY_NOTICE_CONTRACTS,validIndustryNoticeScope,validateIndustryNoticeFields} from './industry-verified-notice.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
const contracts=new Map(INDUSTRY_NOTICE_CONTRACTS.map(x=>[x.templateId,x]));
const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)&&!/^0{64}$/.test(x);
const time=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const scopeKeys=['tenantId','leadId','sessionId','callUuid','templateId','graphSha256','recipientReviewSha256'];
const scopeFields=s=>Object.fromEntries(scopeKeys.map(k=>[k,s[k]]));
const response=(v,status)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const deny=()=>response({error:'verified_notice_unavailable'},403);
const enc=new TextEncoder();
async function sign(key,domain,value){
 if(!hash(key))throw Error('issuer key unavailable');
 const payload=JSON.stringify(value),bytes=enc.encode(payload);
 if(bytes.length>4096)throw Error('issuer payload limit');
 const k=await crypto.subtle.importKey('raw',Uint8Array.from(key.match(/../g),s=>parseInt(s,16)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(domain+'\n'+payload))),b=>b.toString(16).padStart(2,'0')).join('');
 return response({payload,signature},200);
}
async function request(req,role){
 const url=new URL(req.url),endpoint=role==='record'?'https://industry-record.internal/v1/approved-notice':'https://industry-identity.internal/v1/recipient-proof';
 if(req.method!=='POST'||url.href!==endpoint||req.headers.has('Origin')||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return null;
 const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,4096)));
 if(!exact(value,['version','purpose','source','scope',...(role==='identity'?['recordSha256']:[])])||value.version!==1||!validIndustryNoticeScope(value.scope)||role==='identity'&&!hash(value.recordSha256))return null;
 const contract=contracts.get(value.scope.templateId);
 return contract.purpose===value.purpose&&contract.source===value.source?{...value,scope:Object.freeze({...value.scope})}:null;
}
const sameScope=(actual,expected)=>validIndustryNoticeScope(actual)&&scopeKeys.every(k=>actual[k]===expected[k])&&actual.language===expected.language;
// Use a trusted database/API lookup, NOT an echo of the request. Returned
// record must be approved for this exact recipient, purpose and call scope.
export function createIndustryNoticeRecordIssuer({resolveTenantKey,lookupApprovedRecord,clock=Date.now}={}){
 if(typeof resolveTenantKey!=='function'||typeof lookupApprovedRecord!=='function'||typeof clock!=='function')throw Error('record issuer requires authoritative server lookup');
 return Object.freeze({fetch:async req=>{
  try{
   const d=await request(req,'record');if(!d)return deny();
   const start=clock(),key=await resolveTenantKey(d.scope.tenantId);
   if(!time(start)||!hash(key))return deny();
   const record=await lookupApprovedRecord(Object.freeze({scope:d.scope,purpose:d.purpose,source:d.source}));
   const now=clock();
   if(!time(now)||now<start||now-start>5000||!exact(record,['scope','purpose','source','approved','asOf','recordRevision','fields'])||record.approved!==true||!sameScope(record.scope,d.scope)||record.purpose!==d.purpose||record.source!==d.source||!time(record.asOf)||record.asOf>now||now-record.asOf>=900000||!Number.isSafeInteger(record.recordRevision)||record.recordRevision<1||!validateIndustryNoticeFields(d.scope.templateId,record.fields,now))return deny();
   return sign(key,'ar3d:approved-industry-record:v1',{version:1,audience:'ar3d_notice_record',purpose:d.purpose,source:d.source,...scopeFields(d.scope),issuedAt:now,expiresAt:Math.min(now+120000,record.asOf+900000),asOf:record.asOf,recordRevision:record.recordRevision,fields:record.fields});
  }catch{return deny()}
 }});
}
// The separate identity authority must confirm an authenticated customer
// portal action bound to this exact call and record digest. Never sign from
// CRM name/phone or a DTMF digit. No business fields are sent to this service.
export function createIndustryNoticeIdentityIssuer({resolveTenantKey,lookupAuthenticatedApproval,clock=Date.now}={}){
 if(typeof resolveTenantKey!=='function'||typeof lookupAuthenticatedApproval!=='function'||typeof clock!=='function')throw Error('identity issuer requires authenticated portal lookup');
 return Object.freeze({fetch:async req=>{
  try{
   const d=await request(req,'identity');if(!d)return deny();
   const start=clock(),key=await resolveTenantKey(d.scope.tenantId);
   if(!time(start)||!hash(key))return deny();
   const approval=await lookupAuthenticatedApproval(Object.freeze({scope:d.scope,purpose:d.purpose,recordSha256:d.recordSha256}));
   const now=clock();
   if(!time(now)||now<start||now-start>5000||!exact(approval,['scope','purpose','recordSha256','method','approved','authenticatedAt','expiresAt'])||approval.approved!==true||approval.method!=='authenticated_customer_portal'||!sameScope(approval.scope,d.scope)||approval.purpose!==d.purpose||approval.recordSha256!==d.recordSha256||!time(approval.authenticatedAt)||approval.authenticatedAt>now||now-approval.authenticatedAt>=120000||!time(approval.expiresAt)||approval.expiresAt<=now||approval.expiresAt-approval.authenticatedAt>120000)return deny();
   return sign(key,'ar3d:recipient-proof:v1',{version:1,audience:'ar3d_notice_identity',purpose:d.purpose,method:'authenticated_customer_portal',...scopeFields(d.scope),issuedAt:now,expiresAt:Math.min(approval.expiresAt,now+120000),recordSha256:d.recordSha256});
  }catch{return deny()}
 }});
}
