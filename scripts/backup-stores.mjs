// Stream production exports to individually authenticated files. Manifest order
// binds each encrypted file to its role; dedicated order comes from Control.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {chmod,lstat,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {pipeline} from 'node:stream/promises';

function inspect(action,dir){
 try{
  const script=fileURLToPath(new URL('./verify-backup-stores.py',import.meta.url));
  return JSON.parse(execFileSync('python3',['-I',script,action,dir],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
 }catch{throw Error('backup_store_'+action+'_failed')}
}
async function exportDedicated(dir,bindings){

 const account=process.env.CLOUDFLARE_ACCOUNT_ID;
 if(!/^[a-f0-9]{32}$/i.test(account))throw Error('invalid_backup_account');
 const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/ar3d-ai-calling/settings',{
  headers:{Authorization:'Bearer '+process.env.CLOUDFLARE_API_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)
 });
 if(!response.ok)throw Error('backup_binding_inventory_unavailable');
 const settings=await response.json();
 if(!settings.success||!Array.isArray(settings.result?.bindings))throw Error('invalid_backup_bindings');
 const deployed=settings.result.bindings.filter(b=>b.type==='d1'&&b.name.startsWith('DEDICATED_DB_'));
 if(deployed.length!==bindings.length)throw Error('unmapped_dedicated_database');
 if(!bindings.length)return;
 const seen=new Set([process.env.CONTROL_DB_ID,process.env.CRM_DB_ID]);
 const selected=bindings.map(binding=>{
  const rows=settings.result.bindings.filter(b=>b.name===binding&&b.type==='d1');
  const id=rows[0]?.id;
  if(rows.length!==1||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(id)||seen.has(id))throw Error('backup_dedicated_binding_mismatch');
  seen.add(id);
  return {binding,database_id:id,database_name:binding};
 });
 const config=join(dir,'dedicated-export.json');
 await writeFile(config,JSON.stringify({name:'ar3d-ai-calling',account_id:account,compatibility_date:'2026-11-17',d1_databases:selected}),{flag:'wx',mode:0o600});
 for(const [i,item] of selected.entries()){
  const destination=join(dir,'dedicated-'+i+'.sql');
  try{execFileSync('npx',['--yes','wrangler@4.169.0','d1','export',item.binding,'--remote','--config',config,'--output',destination],{stdio:'ignore'})}catch{throw Error('dedicated_export_failed')}
  await chmod(destination,0o600);
 }
}
const sourceName=i=>i===0?'control.sql':i===1?'crm.sql':'dedicated-'+(i-2)+'.sql';
export const encryptedName=i=>'store-'+i+'.enc';
export async function sealStores(dir,bundle,key,{exporter=exportDedicated}={}){
 const bindings=inspect('inventory',dir);
 await exporter(dir,bindings);
 const evidence=inspect('verify',dir),files=[];
 for(let i=0;i<evidence.verifiedStores;i++){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from('ar3d-d1-store-v2:'+i));
  const file=join(bundle,encryptedName(i));
  await pipeline(createReadStream(join(dir,sourceName(i))),cipher,createWriteStream(file,{flags:'wx',mode:0o600}));
  files.push({iv:iv.toString('hex'),tag:cipher.getAuthTag().toString('hex'),bytes:(await lstat(file)).size});
 }
 return {files,evidence};
}
export async function verifyStores(bundle,key,files){
 if(!Array.isArray(files)||files.length<2)throw Error('invalid_store_inventory');
 const dir=await mkdtemp(join(tmpdir(),'ar3d-isolated-d1-'));
 try{
  for(const [i,meta] of files.entries()){
   const file=join(bundle,encryptedName(i)),stat=await lstat(file);
   if(!stat.isFile()||(stat.mode&0o077)||!stat.size||stat.size!==meta?.bytes||
     !/^[a-f0-9]{24}$/.test(meta.iv)||!/^[a-f0-9]{32}$/.test(meta.tag))throw Error('invalid_store_metadata');
   const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(meta.iv,'hex'));
   decipher.setAAD(Buffer.from('ar3d-d1-store-v2:'+i));
   decipher.setAuthTag(Buffer.from(meta.tag,'hex'));
   await pipeline(createReadStream(file),decipher,createWriteStream(join(dir,sourceName(i)),{mode:0o600,flags:'wx'}));
  }
  return inspect('verify',dir);
 }finally{await rm(dir,{recursive:true,force:true})}
}
