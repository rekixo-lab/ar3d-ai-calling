// Fail closed before any production D1 migration if an explicitly enabled
// private Worker service binding points at a missing Cloudflare Worker.
import {readBoundedBytes} from '../src/scripted-speech.mjs';
const API='https://api.cloudflare.com/client/v4';
const kinds=['consent','dnd','notice-record','notice-identity','gst-irp'];
const servicesFor=env=>{
 const out=[];
 if(env.AR3D_CONSENT_BINDING_READY==='true')out.push({binding:'CALLING_CONSENT_SERVICE',service:'ar3d-calling-consent'});
 if(env.AR3D_DND_BINDING_READY==='true')out.push({binding:'CALLING_DND_SERVICE',service:'ar3d-calling-dnd'});
 if(env.AR3D_NOTICE_BINDINGS_READY==='true'){
  out.push({binding:'INDUSTRY_NOTICE_RECORD_SERVICE',service:'ar3d-calling-notice-record'});
  out.push({binding:'INDUSTRY_NOTICE_IDENTITY_SERVICE',service:'ar3d-calling-notice-identity'});
 }
 if(env.AR3D_GST_IRP_BINDING_READY==='true')out.push({binding:'GST_IRP_SERVICE',service:'ar3d-calling-gst-irp'});
 return out;
};
// Existence alone does not establish that a private authority has no public
// entry point. Read exact Cloudflare metadata without exposing hostnames,
// tokens, script contents or provider error payloads.
async function readMetadata(url,token,fetcher,service){
 try{
  const r=await fetcher(url,{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(5000)});
  if(!r.ok||r.redirected||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||'')){
   try{await r.body?.cancel()}catch{}
   throw Error('metadata unavailable');
  }
  const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(r,65536)));
  if(value?.success!==true||!Object.hasOwn(value,'result'))throw Error('metadata invalid');
  return value;
 }catch{throw Error('private_worker_exposure_inspection_unavailable:'+service)}
}
async function verifyExposure(accountId,token,service,fetcher){
 const base=API+'/accounts/'+accountId+'/workers';
 const subdomain=await readMetadata(base+'/scripts/'+encodeURIComponent(service)+'/subdomain',token,fetcher,service);
 if(subdomain.result?.enabled!==false||subdomain.result?.previews_enabled!==false)
  throw Error('private_worker_public_or_preview_url:'+service);
 const domains=await readMetadata(base+'/domains?'+new URLSearchParams({service}),token,fetcher,service);
 if(!Array.isArray(domains.result)||domains.result_info?.count>domains.result.length||domains.result_info?.total_pages>1)
  throw Error('private_worker_domain_inventory_incomplete:'+service);
 // Require no custom domain at all, including disabled/preview-only domains.
 if(domains.result.length)throw Error('private_worker_custom_domain_present:'+service);
}
export async function verifyPrivateWorkerServices({accountId,token,env=process.env,fetcher=fetch,kind=null}={}){
 if(typeof accountId!=='string'||!/^[a-f0-9]{32}$/i.test(accountId)||typeof token!=='string'||token.length<20)
  throw Error('private_worker_inspection_credentials_missing');
 if(kind!==null&&!kinds.includes(kind))throw Error('invalid_private_worker_kind');
 const required=kind===null?servicesFor(env):[{service:'ar3d-calling-'+kind}];
 const verified=[],missing=[];
 for(const item of required){
  let response;
  try{
   response=await fetcher(API+'/accounts/'+accountId+'/workers/scripts/'+encodeURIComponent(item.service),{
    method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/javascript'},
    signal:AbortSignal.timeout(5000)
   });
  }catch{throw Error('private_worker_inspection_unavailable:'+item.service)}
  if(response.status===404){
   try{await response.body?.cancel()}catch{}
   missing.push(item.service);
   continue;
  }
  if(!response.ok||response.redirected){
   try{await response.body?.cancel()}catch{}
   throw Error('private_worker_inspection_rejected:'+item.service+':'+response.status);
  }
  try{await response.body?.cancel()}catch{}
  verified.push(item.service);
 }
 if(missing.length)throw Error('required_private_workers_missing:'+missing.join(','));
 for(const service of verified)await verifyExposure(accountId,token,service,fetcher);
 return {verified};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 try{
  const args=process.argv.slice(2);
  if(args.length&&!(args.length===2&&args[0]==='--kind'&&kinds.includes(args[1])))throw Error('invalid_private_worker_kind');
  const result=await verifyPrivateWorkerServices({
   accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
   token:process.env.CLOUDFLARE_API_TOKEN,
   env:process.env,kind:args[1]??null
  });
  console.log('Private Worker services verified:',result.verified.length?result.verified.join(', '):'none required');
 }catch(e){
  console.error('Production publish blocked by private Worker preflight:',String(e?.message||'inspection failed'));
  process.exitCode=1;
 }
}
