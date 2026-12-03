// Scheduled production backup bundle builder/verifier.
// D1 dumps are AES-256-GCM encrypted; R2 objects are rclone-crypt encrypted.
// Only encrypted files and a PII-free signed manifest leave the ephemeral runner.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {chmodSync,copyFileSync,lstatSync,mkdirSync,readdirSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openBackup,sealBackup,verifyCurrentRestore} from './backup-archive.mjs';

import {sealStores,verifyStores,encryptedName} from './backup-stores.mjs';

const ROOT=realpathSync(fileURLToPath(new URL('..',import.meta.url)));
const MAX_SQL=64*1024*1024,MAX_ARCHIVE=2*MAX_SQL+4096;
const D1_NAME='calling-d1-pair.enc',MANIFEST='backup-manifest.json',SIGNATURE='backup-manifest.hmac';
const sha=b=>createHash('sha256').update(b).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const privateDirectory=p=>{
 const original=lstatSync(p),path=realpathSync(p),s=statSync(path);
 if(original.isSymbolicLink()||!s.isDirectory()||(s.mode&0o077)!==0||path===ROOT||path.startsWith(ROOT+sep))throw Error('private_backup_directory_required');
 return path;
};
const privateFile=(p,max)=>{
 const original=lstatSync(p),path=realpathSync(p),s=statSync(path);
 if(original.isSymbolicLink()||!s.isFile()||(s.mode&0o077)!==0||s.size<1||s.size>max||path===ROOT||path.startsWith(ROOT+sep))throw Error('private_backup_file_required');
 return path;
};
const keyBytes=key=>{if(!Buffer.isBuffer(key)||key.length!==32)throw Error('backup_key_invalid');return key};
async function hashFile(path){
 const h=createHash('sha256');
 for await(const chunk of createReadStream(path))h.update(chunk);
 return h.digest('hex');
}
function filesUnder(root){
 const out=[];
 function walk(dir){
  for(const e of readdirSync(dir,{withFileTypes:true})){
   const path=join(dir,e.name);
   if(e.isSymbolicLink())throw Error('backup_symlink_rejected');
   if(e.isDirectory())walk(path);
   else if(e.isFile()){
    const s=statSync(path);if((s.mode&0o077)!==0)throw Error('backup_object_permissions_invalid');
    out.push({path,name:relative(root,path).split(sep).join('/')});
   }
   else throw Error('backup_special_file_rejected');
  }
 }
 walk(root);out.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);return out;
}
// Must match scripts/backup-r2-local.py archive_tag byte-for-byte.
export async function r2ArchiveTag(objects,key){
 keyBytes(key);
 const original=lstatSync(objects),root=realpathSync(objects),s=statSync(root);
 if(original.isSymbolicLink()||!s.isDirectory()||(s.mode&0o077)!==0)throw Error('r2_snapshot_objects_invalid');
 const tag=createHmac('sha256',key).update('AR3D R2 archive manifest v1');
 for(const item of filesUnder(root)){
  const name=Buffer.from(item.name,'utf8'),digest=Buffer.from(await hashFile(item.path),'hex'),length=Buffer.alloc(8);
  length.writeBigUInt64BE(BigInt(name.length));
  tag.update(length).update(name).update(digest);
 }
 return tag.digest('hex');
}
const r2Snapshot=(work)=>{
 const matches=readdirSync(work,{withFileTypes:true}).filter(x=>x.isDirectory()&&/^r2-[a-f0-9]{32}$/.test(x.name));
 if(matches.length!==1)throw Error('exactly_one_r2_snapshot_required');
 return matches[0].name;
};
function evidenceSummary(e){
 if(e?.passed!==true||e?.control?.passed!==true||e?.crm?.passed!==true||e?.paired?.passed!==true)throw Error('paired_restore_verification_failed');
 const p=e.paired;
 return {
  controlSchemaObjects:e.control.requiredObjects,crmSchemaObjects:e.crm.requiredObjects,
  sharedScopeMismatches:p.sharedScopeMismatches,settledHoldsChecked:p.settledHoldsChecked,
  mismatchedReceipts:p.mismatchedReceipts,brokenLedgerLinks:p.brokenLedgerLinks,
  overcommittedWallets:p.overcommittedWallets,erasureEvidenceMismatches:p.erasureEvidenceMismatches,
  reactivatedContacts:p.reactivatedContacts
 };
}
function manifestSignature(raw,key){return createHmac('sha256',key).update('ar3d:calling-backup-manifest:v1\n').update(raw).digest('hex')}
function copyTree(source,destination){
 mkdirSync(destination,{recursive:false,mode:0o700});
 for(const e of readdirSync(source,{withFileTypes:true})){
  const from=join(source,e.name),to=join(destination,e.name);
  if(e.isSymbolicLink())throw Error('backup_symlink_rejected');
  if(e.isDirectory())copyTree(from,to);
  else if(e.isFile()){copyFileSync(from,to);chmodSync(to,0o600)}
  else throw Error('backup_special_file_rejected');
 }
}
function validateR2SnapshotLayout(path){
 const entries=readdirSync(path,{withFileTypes:true});
 if(entries.length!==2||!entries.some(e=>e.name==='objects'&&e.isDirectory())||
  !entries.some(e=>e.name==='archive.hmac'&&e.isFile()))throw Error('r2_snapshot_layout_invalid');
 const manifest=statSync(join(path,'archive.hmac'));
 if((manifest.mode&0o077)!==0)throw Error('r2_snapshot_manifest_permissions_invalid');
}
function writePrivate(path,bytes){
 writeFileSync(path,bytes,{flag:'wx',mode:0o600});
}
export async function createBackupBundle({workDirectory,bundleDirectory,key,now=Date.now(),verifyPair=verifyCurrentRestore,streamStores=false}){
 keyBytes(key);if(!Number.isSafeInteger(now)||now<0||typeof verifyPair!=='function')throw Error('backup_options_invalid');
 const work=privateDirectory(workDirectory),bundle=privateDirectory(bundleDirectory);
 if(readdirSync(bundle).length)throw Error('backup_bundle_directory_not_empty');
 let restore,d1;
 if(streamStores){
  const sealed=await sealStores(work,bundle,key);
  restore=await verifyStores(bundle,key,sealed.files);
  d1={files:sealed.files,bytes:sealed.files.reduce((n,f)=>n+f.bytes,0)};
 }else{
  const controlPath=privateFile(join(work,'control.sql'),MAX_SQL),crmPath=privateFile(join(work,'crm.sql'),MAX_SQL);
  if(controlPath===crmPath)throw Error('paired_d1_exports_must_be_distinct');
  const control=readFileSync(controlPath),crm=readFileSync(crmPath);
  const archive=sealBackup(control,crm,key);
  if(archive.length>MAX_ARCHIVE)throw Error('paired_d1_archive_too_large');
  const opened=openBackup(archive,key);
  restore=evidenceSummary(verifyPair(opened.parts));
  d1={name:D1_NAME,bytes:archive.length,sha256:sha(archive)};
  writePrivate(join(bundle,D1_NAME),archive);
 }
 const snapshotName=r2Snapshot(work),snapshotPath=join(work,snapshotName);
 const snapshotInfo=statSync(snapshotPath),hmacPath=join(snapshotPath,'archive.hmac');
 if(!snapshotInfo.isDirectory()||(snapshotInfo.mode&0o077)!==0)throw Error('r2_snapshot_directory_invalid');
 validateR2SnapshotLayout(snapshotPath);
 const r2Hmac=readFileSync(hmacPath,'utf8').trim();
 if(!hex(r2Hmac)||r2Hmac!==await r2ArchiveTag(join(snapshotPath,'objects'),key))throw Error('r2_snapshot_authentication_failed');
 const createdAt=new Date(now).toISOString();
 const version=streamStores?2:1;
 const manifest={
  version,createdAt,format:'ar3d-calling-production-backup-v'+version,
  encryption:{d1:'AES-256-GCM',r2:'rclone-crypt',manifest:'HMAC-SHA256'},
  sources:{controlDatabase:'ar3d-calling-control',crmDatabase:'ar3d-calling-shared-crm',recordingsBucket:'ar3d-calling-recordings'},
  d1,
  r2:{directory:snapshotName,archiveHmac:r2Hmac,objectCount:filesUnder(join(snapshotPath,'objects')).length},
  restoreEvidence:restore
 };
 const raw=Buffer.from(JSON.stringify(manifest));
 const signature=manifestSignature(raw,key);
 copyTree(snapshotPath,join(bundle,snapshotName));
 writePrivate(join(bundle,MANIFEST),raw);
 writePrivate(join(bundle,SIGNATURE),Buffer.from(signature+'\n'));
 return {createdAt,d1ArchiveBytes:d1.bytes,r2Objects:manifest.r2.objectCount,restoreEvidence:restore};
}
export async function verifyBackupBundle({bundleDirectory,key,verifyPair=verifyCurrentRestore,materializeEmptyObjects=false}){
 keyBytes(key);if(typeof verifyPair!=='function')throw Error('backup_verifier_required');
 const bundle=privateDirectory(bundleDirectory),entries=readdirSync(bundle,{withFileTypes:true});
 if(entries.some(e=>e.isSymbolicLink()||!(e.isFile()||e.isDirectory())))throw Error('backup_bundle_entry_invalid');
 const manifestPath=join(bundle,MANIFEST),signaturePath=join(bundle,SIGNATURE),archivePath=join(bundle,D1_NAME);
 const raw=readFileSync(privateFile(manifestPath,1024*1024)),signature=readFileSync(privateFile(signaturePath,256),'utf8').trim();
 const expected=manifestSignature(raw,key);
 if(!hex(signature)||!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(expected,'hex')))throw Error('backup_manifest_authentication_failed');
 const manifest=JSON.parse(raw.toString('utf8'));
 if(JSON.stringify(manifest)!==raw.toString('utf8')||![1,2].includes(manifest.version)||manifest.format!=='ar3d-calling-production-backup-v'+manifest.version||
  !Number.isFinite(Date.parse(manifest.createdAt))||new Date(manifest.createdAt).toISOString()!==manifest.createdAt||
  manifest.encryption?.d1!=='AES-256-GCM'||manifest.encryption?.r2!=='rclone-crypt'||manifest.encryption?.manifest!=='HMAC-SHA256'||
  manifest.sources?.controlDatabase!=='ar3d-calling-control'||manifest.sources?.crmDatabase!=='ar3d-calling-shared-crm'||
  manifest.sources?.recordingsBucket!=='ar3d-calling-recordings'||!manifest.d1||
  !Number.isSafeInteger(manifest.d1?.bytes)||manifest.d1.bytes<1||(manifest.version===1&&(manifest.d1.name!==D1_NAME||manifest.d1.bytes>MAX_ARCHIVE||!hex(manifest.d1.sha256))))throw Error('backup_manifest_invalid');
 const snapshotName=manifest.r2?.directory;
 if(typeof snapshotName!=='string'||!/^r2-[a-f0-9]{32}$/.test(snapshotName)||!hex(manifest.r2.archiveHmac)||
  !Number.isSafeInteger(manifest.r2.objectCount)||manifest.r2.objectCount<0)throw Error('backup_r2_manifest_invalid');
 const files=manifest.d1.files;
 if(manifest.version===2&&(!Array.isArray(files)||files.length<2||files.reduce((n,f)=>n+f.bytes,0)!==manifest.d1.bytes))throw Error('invalid_store_inventory');
 const names=manifest.version===2?files.map((_,i)=>encryptedName(i)):[D1_NAME];
 const allowed=new Set([MANIFEST,SIGNATURE,...names,snapshotName]);
 if(entries.length!==allowed.size||entries.some(e=>!allowed.has(e.name)))throw Error('backup_bundle_contents_invalid');
 let restore;
 if(manifest.version===2)restore=await verifyStores(bundle,key,files);
 else{
  const archive=readFileSync(privateFile(archivePath,MAX_ARCHIVE));
  if(archive.length!==manifest.d1.bytes||sha(archive)!==manifest.d1.sha256)throw Error('backup_d1_checksum_mismatch');
  restore=evidenceSummary(verifyPair(openBackup(archive,key).parts));
 }
 const snapshotPath=join(bundle,snapshotName),snapshotInfo=lstatSync(snapshotPath);
 if(snapshotInfo.isSymbolicLink()||!snapshotInfo.isDirectory()||(snapshotInfo.mode&0o077)!==0)throw Error('backup_r2_snapshot_directory_invalid');
 const objects=join(snapshotPath,'objects');
 // Object stores do not preserve empty directories. Only recreate the empty
 // local directory after verifying the signed manifest AND empty archive tag.
 if(materializeEmptyObjects===true&&manifest.r2.objectCount===0){
  let absent=false;
  try{lstatSync(objects)}catch(e){if(e?.code!=='ENOENT')throw e;absent=true}
  if(absent){
   const children=readdirSync(snapshotPath,{withFileTypes:true});
   if(children.length!==1||children[0].name!=='archive.hmac'||!children[0].isFile())throw Error('r2_snapshot_layout_invalid');
   const emptyTag=createHmac('sha256',key).update('AR3D R2 archive manifest v1').digest('hex');
   const stored=readFileSync(privateFile(join(snapshotPath,'archive.hmac'),256),'utf8').trim();
   if(stored!==emptyTag||manifest.r2.archiveHmac!==emptyTag)throw Error('backup_r2_authentication_failed');
   mkdirSync(objects,{mode:0o700});
  }
 }
 validateR2SnapshotLayout(snapshotPath);
 const hmac=readFileSync(privateFile(join(bundle,snapshotName,'archive.hmac'),256),'utf8').trim();
 if(hmac!==manifest.r2.archiveHmac||hmac!==await r2ArchiveTag(objects,key)||filesUnder(objects).length!==manifest.r2.objectCount)throw Error('backup_r2_authentication_failed');
 if(JSON.stringify(restore)!==JSON.stringify(manifest.restoreEvidence))throw Error('backup_restore_evidence_mismatch');
 return {createdAt:manifest.createdAt,d1ArchiveBytes:manifest.d1.bytes,r2Objects:manifest.r2.objectCount,restoreVerified:true};
}
// Freshness must be checked against the authenticated manifest, not the vault prefix.
export function requireFreshBackup(result,now=Date.now()){
 const created=Date.parse(result?.createdAt);
 if(!Number.isSafeInteger(now)||!Number.isFinite(created)||created>now||now-created>36*60*60*1000)
  throw Error('backup_manifest_stale_or_future');
 return result;
}
export function safeBackupFailureCode(error){
 const code=typeof error?.code==='string'&&/^[A-Z0-9_]{1,80}$/.test(error.code)?error.code:
  typeof error?.message==='string'&&/^[a-z0-9_]{1,80}$/.test(error.message)?error.message:null;
 return code;
}
function cli(){
 const [action,...args]=process.argv.slice(2);
 if(!['create','verify','verify-fresh','verify-downloaded','verify-fresh-downloaded'].includes(action)||action==='create'&&args.length!==3||action!=='create'&&args.length!==2)throw Error('usage');
 const [work,bundleOrKey,keyPath]=args;
 const resolvedKeyPath=action==='create'?keyPath:bundleOrKey;
 const key=readFileSync(privateFile(resolvedKeyPath,32));
 if(key.length!==32)throw Error('backup_key_invalid');
 const task=action==='create'?createBackupBundle({workDirectory:work,bundleDirectory:bundleOrKey,key,streamStores:true}):verifyBackupBundle({bundleDirectory:work,key,materializeEmptyObjects:action.endsWith('-downloaded')});
 return task.then(result=>console.log(JSON.stringify(action.startsWith('verify-fresh')?requireFreshBackup(result):result))).finally(()=>key.fill(0));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 cli().catch(error=>{console.error('Production backup bundle failed. Check private paths, key, paired restore, R2 snapshot and remote identity.');const code=safeBackupFailureCode(error);if(code)console.error('Safe failure code: '+code);if(error?.diagnostics)console.error('Safe restore diagnostics: '+JSON.stringify(error.diagnostics));process.exitCode=1});
}
