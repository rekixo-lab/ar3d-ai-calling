// Validate all selected production private services before creating any
// temporary secret file. Values never reach stdout, Git or workflow output.
import {readFileSync,writeFileSync,lstatSync,realpathSync,statSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {authorityConfig} from '../src/private-authority-relay.mjs';
import {noticeAuthorityRegistry,gstAuthorityConfig,NOTICE_AUTHORITY_SECRET_NAMES,GST_AUTHORITY_SECRET_NAMES} from '../src/private-industry-authorities.mjs';
const ROOT=realpathSync(fileURLToPath(new URL('..',import.meta.url)));
export const privateGroups=Object.freeze({'calling-authorities':['consent','dnd'],'notice-issuers':['notice-record','notice-identity'],'gst-irp':['gst-irp'],all:['consent','dnd','notice-record','notice-identity','gst-irp']});
const secretName=kind=>'AR3D_PRIVATE_'+kind.toUpperCase().replaceAll('-','_')+'_SECRETS_JSON';
const authNames=['AUTHORITY_URL','AUTHORITY_TOKEN','AUTHORITY_APPROVAL_REF'];
const exactKeys=(o,keys)=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function validValues(v){
 return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length>0&&
  Object.values(v).every(x=>typeof x==='string'&&x.length>0&&Buffer.byteLength(x,'utf8')<=5120);
}
export function privateDeploymentSecrets(kind,raw,now=Date.now()){
 if(typeof raw!=='string'||!raw.length||Buffer.byteLength(raw,'utf8')>48000)throw Error('private_service_credentials_missing:'+kind);
 let v;
 try{v=JSON.parse(raw)}catch{throw Error('private_service_credentials_invalid:'+kind)}
 let ok=false;
 if(validValues(v)&&Number.isSafeInteger(now)){
  if(kind==='consent'||kind==='dnd')ok=exactKeys(v,authNames)&&!!authorityConfig(v);
  else if(kind==='notice-record'||kind==='notice-identity'){
   const registry=noticeAuthorityRegistry(v);
   ok=Object.keys(v).every(k=>NOTICE_AUTHORITY_SECRET_NAMES.includes(k))&&!!registry&&[...registry.values()].every(x=>x.expires>now);
  }else if(kind==='gst-irp'){
   const cfg=gstAuthorityConfig(v);
   ok=exactKeys(v,GST_AUTHORITY_SECRET_NAMES)&&!!cfg&&cfg.expires>now;
  }
 }
 if(!ok)throw Error('private_service_credentials_invalid:'+kind);
 if(kind.startsWith('notice-')){
  // Deployment secrets omitted from Wrangler's --secrets-file survive a
  // redeploy. Set an explicit new active-shard manifest on every deployment.
  v.NOTICE_AUTHORITIES_ACTIVE_SHARDS=JSON.stringify(Object.keys(v).sort());
 }
 return v;
}
export function privateDeploymentPlan(group,env=process.env,now=Date.now()){
 if(!Object.hasOwn(privateGroups,group))throw Error('invalid_private_service_group');
 const result=privateGroups[group].map(kind=>{
  const config=JSON.parse(readFileSync(join(ROOT,'deploy/private-'+kind+'.jsonc'),'utf8'));
  const allowed=['name','main','compatibility_date','workers_dev','preview_urls','routes','observability'];
  if(!exactKeys(config,allowed)||config.name!=='ar3d-calling-'+kind||
   config.main!=='../src/private-'+kind+'-worker.mjs'||config.workers_dev!==false||config.preview_urls!==false||
   !Array.isArray(config.routes)||config.routes.length!==0||config.observability?.enabled!==false)
   throw Error('unsafe_private_service_config:'+kind);
  return {kind,secrets:privateDeploymentSecrets(kind,env[secretName(kind)],now)};
 });
 // A deployment of a subset must also compare the other configured groups.
 // Valid-shaped expired credentials may still be accepted by an upstream
 // service; inspect their identity for reuse without activating them.
 const selected=new Set(result.map(item=>item.kind));
 const candidates=[...result];
 for(const kind of privateGroups.all){
  if(selected.has(kind))continue;
  try{candidates.push({kind,secrets:privateDeploymentSecrets(kind,env[secretName(kind)],0)})}catch{}
 }
 assertIndependentAuthorityCredentials(candidates);
 return result;
}
export function assertIndependentAuthorityCredentials(items){
 const used=new Set();
 for(const {kind,secrets} of items){
  const values=kind.startsWith('notice-')?[...noticeAuthorityRegistry(secrets).values()].flatMap(x=>[x.keyHex,x.token]):[secrets.AUTHORITY_TOKEN];
  for(const value of values){if(used.has(value))throw Error('private_service_credential_reuse');used.add(value)}
 }
}
function cli(){
 const [group,directory]=process.argv.slice(2);
 if(process.argv.length!==4||!process.env.RUNNER_TEMP||process.env.GITHUB_REF!=='refs/heads/main')throw Error('production_main_required');
 const temp=realpathSync(process.env.RUNNER_TEMP),original=lstatSync(directory),out=realpathSync(directory);
 if(original.isSymbolicLink()||!original.isDirectory()||dirname(out)!==temp||(statSync(out).mode&0o077)!==0||out.startsWith(ROOT+'/'))throw Error('private_deployment_directory_required');
 const plan=privateDeploymentPlan(group);
 for(const item of plan)writeFileSync(join(out,item.kind+'.json'),JSON.stringify(item.secrets),{flag:'wx',mode:0o600});
 writeFileSync(join(out,'plan.txt'),plan.map(x=>x.kind).join('\n')+'\n',{flag:'wx',mode:0o600});
 console.log('Validated private production services: '+plan.map(x=>x.kind).join(', '));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{cli()}catch(e){
  const code=String(e?.message||'');
  console.error(/^(?:private_service_credentials_(?:missing|invalid)|unsafe_private_service_config):[a-z-]+$|^(?:invalid_private_service_group|private_service_credential_reuse|production_main_required|private_deployment_directory_required)$/.test(code)?code:'private_deployment_preparation_failed');
  process.exitCode=1;
 }
}
