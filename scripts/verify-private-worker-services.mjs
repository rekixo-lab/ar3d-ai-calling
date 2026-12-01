// Fail closed before any production D1 migration if an explicitly enabled
// private Worker service binding points at a missing Cloudflare Worker.
const API='https://api.cloudflare.com/client/v4';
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
export async function verifyPrivateWorkerServices({accountId,token,env=process.env,fetcher=fetch}={}){
 if(typeof accountId!=='string'||!/^[a-f0-9]{32}$/i.test(accountId)||typeof token!=='string'||token.length<20)
  throw Error('private_worker_inspection_credentials_missing');
 const required=servicesFor(env);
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
 return {verified};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 try{
  const result=await verifyPrivateWorkerServices({
   accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
   token:process.env.CLOUDFLARE_API_TOKEN,
   env:process.env
  });
  console.log('Private Worker services verified:',result.verified.length?result.verified.join(', '):'none required');
 }catch(e){
  console.error('Production publish blocked by private Worker preflight:',String(e?.message||'inspection failed'));
  process.exitCode=1;
 }
}
