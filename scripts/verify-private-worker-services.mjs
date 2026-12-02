// Verify explicitly enabled private Worker services before production writes.
// A missing optional authority disables its complete dispatch lane; malformed,
// exposed or inaccessible services still block deployment.
import {appendFileSync} from 'node:fs';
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
export function privateServiceReadinessOverrides(missing,env={}){
 if(!Array.isArray(missing)||missing.some(x=>typeof x!=='string'))throw Error('invalid_private_worker_missing_list');
 const set=new Set(missing),overrides={};
 if(set.has('ar3d-calling-consent')||set.has('ar3d-calling-dnd')){
  overrides.AR3D_CONSENT_BINDING_READY='false';
  overrides.AR3D_DND_BINDING_READY='false';
 }
 if(set.has('ar3d-calling-notice-record')||set.has('ar3d-calling-notice-identity'))
  overrides.AR3D_NOTICE_BINDINGS_READY='false';
 if(set.has('ar3d-calling-gst-irp')){
  if(env.AR3D_GST_IRP_ENABLED==='approved')throw Error('gst_irp_worker_missing_when_enabled');
  overrides.AR3D_GST_IRP_BINDING_READY='false';
 }
 return overrides;
}
export async function verifyPrivateWorkerServices({accountId,token,env=process.env,fetcher=fetch,kind=null,allowMissing=false}={}){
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
 if(missing.length&&!allowMissing)throw Error('required_private_workers_missing:'+missing.join(','));
 for(const service of verified)await verifyExposure(accountId,token,service,fetcher);
 return {verified,missing};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 try{
  const args=process.argv.slice(2),allowMissing=args.includes('--allow-missing');
  const kindIndex=args.indexOf('--kind'),kind=kindIndex>=0?args[kindIndex+1]:null;
  if(args.some((arg,i)=>arg==='--kind'&&(i!==kindIndex||!kinds.includes(args[i+1])))||
     args.some(arg=>!['--allow-missing','--kind',...(kind? [kind]:[])].includes(arg))||
     kind!==null&&kindIndex<0||kindIndex>=0&&(!kind||kindIndex!==args.length-2)||
     allowMissing&&kind!==null)throw Error('invalid_private_worker_kind');
  const result=await verifyPrivateWorkerServices({
   accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
   token:process.env.CLOUDFLARE_API_TOKEN,
   env:process.env,kind,allowMissing
  });
  if(allowMissing&&result.missing.length){
   const overrides=privateServiceReadinessOverrides(result.missing,process.env);
   if(Object.keys(overrides).length&&!process.env.GITHUB_ENV)throw Error('private_worker_readiness_output_unavailable');
   for(const [name,value] of Object.entries(overrides))appendFileSync(process.env.GITHUB_ENV,name+'='+value+'\\n',{encoding:'utf8',mode:0o600});
   console.log('Missing private Workers:',result.missing.join(', '));
   console.log('Dependent commercial dispatch lanes disabled for this release.');
  }
  console.log('Private Worker services verified:',result.verified.length?result.verified.join(', '):'none required');
 }catch(e){
  console.error('Production publish blocked by private Worker preflight:',String(e?.message||'inspection failed'));
  process.exitCode=1;
 }
}
