// Production configuration inventory. Never print secret values, provider bodies,
// database rows, customer data or exception messages. Presence is not acceptance.
import {readFileSync,appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {getCredentials,inspectCloudflare,verifiedSchemaState,withMainWorkerCaller} from './main-cloudflare.mjs';
import {privateDeploymentSecrets,privateDeploymentPlan,assertIndependentAuthorityCredentials} from './prepare-private-worker-deploy.mjs';
import {auditPrivateWorkerRoutes} from './private-worker-route-audit.mjs';
import {verifyPrivateWorkerServices} from './verify-private-worker-services.mjs';
import {backupCredentialReuse,backupKeyValid} from './backup-configuration.mjs';
const kinds=['notice-record','notice-identity','gst-irp'];
const privateName=k=>'AR3D_PRIVATE_'+k.toUpperCase().replaceAll('-','_')+'_SECRETS_JSON';
const core=["CLOUDFLARE_API_TOKEN","CLOUDFLARE_ACCOUNT_ID","AR3D_MAIN_CONTROL_DB_ID","AR3D_MAIN_CRM_DB_ID"];
const backup=["AR3D_BACKUP_ENCRYPTION_KEY_B64","AR3D_CALLING_R2_ACCESS_KEY_ID","AR3D_CALLING_R2_SECRET_ACCESS_KEY","AR3D_BACKUP_R2_ACCESS_KEY_ID","AR3D_BACKUP_R2_SECRET_ACCESS_KEY","AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID","AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY"];
const bindingFlags=["AR3D_NOTICE_BINDINGS_READY","AR3D_GST_IRP_BINDING_READY"];
const present=v=>typeof v==='string'&&v.trim().length>0;
export function configurationInventory(env,now=Date.now()){
 const rows=[];
 const add=(name,status)=>rows.push({name,status});
 for(const k of core)add(k,present(env[k])?'present':'missing');
 const cf={CLOUDFLARE_API_TOKEN:env.CLOUDFLARE_API_TOKEN,CLOUDFLARE_ACCOUNT_ID:env.CLOUDFLARE_ACCOUNT_ID,CONTROL_DB_ID:env.AR3D_MAIN_CONTROL_DB_ID,CRM_DB_ID:env.AR3D_MAIN_CRM_DB_ID};
 try{getCredentials(cf);add('Cloudflare identity formats','valid')}catch{add('Cloudflare identity formats','invalid or missing')}
 for(const kind of kinds){
  const k=privateName(kind);
  if(!present(env[k])){add(k,'missing');continue}
  try{privateDeploymentSecrets(kind,env[k],now);add(k,'valid format')}catch{add(k,'invalid format or expired')}
 }
 // Check distinct authority secrets across every configured group, not just
 // the group selected in a deployment; never expose the conflicting values.
 try{
  const candidates=[];
  for(const kind of kinds){try{candidates.push({kind,secrets:privateDeploymentSecrets(kind,env[privateName(kind)],0)})}catch{}}
  assertIndependentAuthorityCredentials(candidates);
  if(kinds.every(k=>rows.find(r=>r.name===privateName(k))?.status==='valid format')){
   privateDeploymentPlan('all',env,now);add('Optional private issuer credential set','valid');
  }else add('Optional private issuer credential set','not verified');
 }catch{add('Optional private issuer credential set','invalid or reused')}
 for(const k of bindingFlags)add(k,env[k]==='true'?'configured (not provider approval)':'not configured');
 add('AR3D_GST_IRP_ENABLED',env.AR3D_GST_IRP_ENABLED==='approved'?'operator marked approved':'not marked approved');
 for(const k of backup){
  if(!present(env[k]))add(k,'missing');
  else add(k,k==='AR3D_BACKUP_ENCRYPTION_KEY_B64'?(backupKeyValid(env[k])?'valid format':'invalid format'):'present');
 }
 add('Independent R2 backup credentials',backupCredentialReuse(env)?'invalid or reused':backup.slice(1).every(k=>present(env[k]))?'valid':'not verified');
 const bucket=env.AR3D_BACKUP_R2_BUCKET;
 add('AR3D_BACKUP_R2_BUCKET',!present(bucket)?'missing':/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)&&bucket!=='ar3d-calling-recordings'?'valid format':'invalid format');
 return rows;
}
export async function readinessReport(env,{now=Date.now(),inspect=inspectCloudflare,verify=verifyPrivateWorkerServices,auditRoutes=auditPrivateWorkerRoutes,template}={}){
 const rows=configurationInventory(env,now);
 const add=(name,status)=>rows.push({name,status});
 let credentials;
 try{credentials=getCredentials({CLOUDFLARE_API_TOKEN:env.CLOUDFLARE_API_TOKEN,CLOUDFLARE_ACCOUNT_ID:env.CLOUDFLARE_ACCOUNT_ID,CONTROL_DB_ID:env.AR3D_MAIN_CONTROL_DB_ID,CRM_DB_ID:env.AR3D_MAIN_CRM_DB_ID})}catch{}
 if(credentials){
  try{
   const base=template??JSON.parse(readFileSync(new URL('../wrangler.example.jsonc',import.meta.url),'utf8'));
   const configured=withMainWorkerCaller(base,env.AR3D_PLIVO_CALLER_NUMBER||base.vars?.AR3D_PLIVO_CALLER_NUMBER);
   const result=await inspect({credentials,mode:'preflight',template:configured});
   const state=verifiedSchemaState(result.modes);
   add('Production database and R2 identity/schema',state==='ready'?'verified': 'migration or initialization needed');
  }catch{add('Production database and R2 identity/schema','not verified')}
  for(const flag of bindingFlags){
   // Inspect each exact private Worker group, regardless of current flag,
   // using a local inspection-only object. Never mutate readiness flags.
   try{await verify({accountId:credentials.account,token:credentials.token,env:{[flag]:'true'}});add(flag+' private Worker presence','verified')}
   catch{add(flag+' private Worker presence','not verified')}
  }
  try{
   const audit=await auditRoutes({accountId:credentials.account,token:credentials.token});
   const status=audit.exposed.length?'public route detected':audit.complete?'no matching routes in visible zones':'not verified';
   add('Private Worker routes in token-visible zones',status);
  }catch{add('Private Worker routes in token-visible zones','not verified')}
 }else{
  add('Private Worker routes in token-visible zones','not verified');
  add('Production database and R2 identity/schema','not verified');
  for(const flag of bindingFlags)add(flag+' private Worker presence','not verified');
 }
 const operator=['Plivo route, telecom preference scrubbing and recording acceptance','Plivo and Sarvam live call, approved routes and billing','Industry record and identity source acceptance','Razorpay settlement, GST applicability and GSP acceptance','External CRM credentials and delivery acceptance','Production backup and restore success','Live human handoff, both call legs and opt-out','Independent security and commercial acceptance'];
 for(const name of operator)add(name,'external acceptance required');
 // No overall READY boolean: even all checks passing does not establish
 // valid provider permission or an end-to-end production release.
 return rows;
}
export function renderReadiness(rows){
 return ['## Production readiness — configuration and read-only checks','','| Check | Result |','|---|---|',...rows.map(r=>'| '+r.name+' | '+r.status+' |'),'','Values are never displayed. Private Worker verification checks script existence, disabled workers.dev/preview URLs, and absence of custom domains. Zone route checks cover only zones visible to the current token; verify token scope and all inaccessible zones independently. Provider authorization still requires independent acceptance.','Manual action: fill missing/invalid entries in the production environment, obtain real provider acceptance, and run the guarded deployment.','Backup/restore evidence is reported by the separate acceptance jobs when requested.'].join('\n')+'\n';
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  if(process.env.GITHUB_REF!=='refs/heads/main')throw Error('main_required');
  const rows=await readinessReport(process.env);
  const report=renderReadiness(rows);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
  console.log(report);
  if(rows.some(r=>['missing','invalid format','invalid format or expired','invalid or missing','invalid or reused','not configured','not verified','migration or initialization needed','public route detected'].includes(r.status)))process.exitCode=1;
 }catch{console.error('Production readiness inspection failed. No secret values or provider details emitted.');process.exitCode=1}
}
