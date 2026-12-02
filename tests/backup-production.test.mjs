import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBackupBundle,verifyBackupBundle,r2ArchiveTag,requireFreshBackup,safeBackupFailureCode} from '../scripts/backup-production.mjs';

const evidence=()=>({passed:true,control:{passed:true,requiredObjects:10},crm:{passed:true,requiredObjects:20},paired:{
 passed:true,sharedScopeMismatches:0,settledHoldsChecked:2,mismatchedReceipts:0,
 brokenLedgerLinks:0,overcommittedWallets:0,erasureEvidenceMismatches:0,reactivatedContacts:0
}});
function fixture(){
 const root=mkdtempSync(join(tmpdir(),'ar3d-backup-test-')),work=join(root,'work'),bundle=join(root,'bundle');
 mkdirSync(work,{mode:0o700});mkdirSync(bundle,{mode:0o700});
 writeFileSync(join(work,'control.sql'),'CREATE TABLE synthetic_control(id INTEGER);',{mode:0o600});
 writeFileSync(join(work,'crm.sql'),'CREATE TABLE synthetic_crm(id INTEGER);',{mode:0o600});
 const snapshot=join(work,'r2-'+'a'.repeat(32)),objects=join(snapshot,'objects');
 mkdirSync(snapshot,{mode:0o700});mkdirSync(objects,{mode:0o700});
 writeFileSync(join(objects,'encrypted-object-1'),'synthetic encrypted recording bytes',{mode:0o600});
 writeFileSync(join(objects,'nested-encrypted-object'),'synthetic second encrypted object',{mode:0o600});
 const key=Buffer.alloc(32,7);
 return {root,work,bundle,snapshot,objects,key,cleanup:()=>{key.fill(0);rmSync(root,{recursive:true,force:true})}};
}
async function prepare(f){
 const tag=await r2ArchiveTag(f.objects,f.key);
 writeFileSync(join(f.snapshot,'archive.hmac'),tag+'\n',{mode:0o600});
}
test('production bundle encrypts paired D1 exports and authenticates the encrypted R2 snapshot',async()=>{
 const f=fixture();try{
  await prepare(f);
  const created=await createBackupBundle({workDirectory:f.work,bundleDirectory:f.bundle,key:f.key,now:Date.UTC(2026,10,30),verifyPair:evidence});
  assert.equal(created.r2Objects,2);assert.equal(created.restoreEvidence.controlSchemaObjects,10);
  assert.deepEqual((await verifyBackupBundle({bundleDirectory:f.bundle,key:f.key,verifyPair:evidence})).restoreVerified,true);
  assert.equal(readFileSync(join(f.bundle,'backup-manifest.json'),'utf8').includes('synthetic'),false);
  assert.equal(readFileSync(join(f.bundle,'calling-d1-pair.enc')).includes(Buffer.from('CREATE TABLE')),false);
  assert.equal(readFileSync(join(f.bundle,'r2-'+'a'.repeat(32),'objects','encrypted-object-1'),'utf8'),'synthetic encrypted recording bytes');
 }finally{f.cleanup()}
});
test('bundle verifier detects D1 archive tampering',async()=>{
 const f=fixture();try{
  await prepare(f);await createBackupBundle({workDirectory:f.work,bundleDirectory:f.bundle,key:f.key,verifyPair:evidence});
  const path=join(f.bundle,'calling-d1-pair.enc'),bytes=readFileSync(path);bytes[bytes.length-1]^=1;writeFileSync(path,bytes,{mode:0o600});
  await assert.rejects(()=>verifyBackupBundle({bundleDirectory:f.bundle,key:f.key,verifyPair:evidence}),/backup_d1_checksum_mismatch/);
 }finally{f.cleanup()}
});
test('bundle verifier detects R2 object tampering after upload/download',async()=>{
 const f=fixture();try{
  await prepare(f);await createBackupBundle({workDirectory:f.work,bundleDirectory:f.bundle,key:f.key,verifyPair:evidence});
  writeFileSync(join(f.bundle,'r2-'+'a'.repeat(32),'objects','encrypted-object-1'),'tampered',{mode:0o600});
  await assert.rejects(()=>verifyBackupBundle({bundleDirectory:f.bundle,key:f.key,verifyPair:evidence}),/backup_r2_authentication_failed/);
 }finally{f.cleanup()}
});
test('backup refuses invalid R2 HMAC, symlinks and unexpected bundle entries',async()=>{
 const f=fixture();try{
  writeFileSync(join(f.snapshot,'archive.hmac'),'0'.repeat(64)+'\n',{mode:0o600});
  await assert.rejects(()=>createBackupBundle({workDirectory:f.work,bundleDirectory:f.bundle,key:f.key,verifyPair:evidence}),/r2_snapshot_authentication_failed/);
 }finally{f.cleanup()}
 const g=fixture();try{
  await prepare(g);writeFileSync(join(g.bundle,'unexpected'),'no',{mode:0o600});
  await assert.rejects(()=>createBackupBundle({workDirectory:g.work,bundleDirectory:g.bundle,key:g.key,verifyPair:evidence}),/backup_bundle_directory_not_empty/);
 }finally{g.cleanup()}
});
test('R2 archive tag rejects symlinked objects',async()=>{
 const f=fixture();try{
  await prepare(f);
  const {symlinkSync}=await import('node:fs');
  symlinkSync(join(f.objects,'nested-encrypted-object'),join(f.objects,'linked-object'));
  await assert.rejects(()=>r2ArchiveTag(f.objects,f.key),/backup_symlink_rejected/);
 }finally{f.cleanup()}
});


test('daily restore drill restores encrypted D1 and R2 into isolated runner storage without production write credentials',()=>{
 const workflow=readFileSync('.github/workflows/restore-drill.yml','utf8');
 for(const value of ["cron: '47 4 * * *'","environment: production",'AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID',
  'AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY','backup-production.mjs verify','backup-r2-local.py',
  '--restore-from','older than 36 hours','isolated runner storage'])assert.ok(workflow.includes(value),value);
 for(const forbidden of ['CLOUDFLARE_API_TOKEN','AR3D_MAIN_CONTROL_DB_ID','AR3D_MAIN_CRM_DB_ID',
  'wrangler deploy','d1 execute','wrangler secret put'])assert.equal(workflow.includes(forbidden),false,forbidden);
});


test('daily restore drill restores encrypted D1 and R2 into isolated runner storage without production write credentials',()=>{
 const workflow=readFileSync('.github/workflows/restore-drill.yml','utf8');
 for(const value of ["cron: '47 4 * * *'","environment: production","AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID",
  "AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY","backup-production.mjs verify","backup-r2-local.py",
  "--restore-from","older than 36 hours","isolated runner storage"])assert.ok(workflow.includes(value),value);
 for(const forbidden of ['CLOUDFLARE_API_TOKEN','AR3D_MAIN_CONTROL_DB_ID','AR3D_MAIN_CRM_DB_ID',
  'wrangler deploy','d1 execute','wrangler secret put'])assert.equal(workflow.includes(forbidden),false,forbidden);
});

test('restore freshness checks the authenticated creation timestamp rather than the storage directory name',()=>{
 const now=Date.UTC(2026,11,1);
 const recent={createdAt:new Date(now-36*3600000).toISOString()};
 assert.equal(requireFreshBackup(recent,now),recent);
 for(const createdAt of [new Date(now-36*3600000-1).toISOString(),new Date(now+1).toISOString(),'invalid'])
  assert.throws(()=>requireFreshBackup({createdAt},now),/backup_manifest_stale_or_future/);
 const workflow=readFileSync('.github/workflows/restore-drill.yml','utf8');
 assert.ok(workflow.includes('backup-production.mjs verify-fresh'));
});
test('missing backup configuration fails visibly and both workflows reject the live source bucket as a vault',()=>{
 const backup=readFileSync('.github/workflows/backup-production.yml','utf8');
 const restore=readFileSync('.github/workflows/restore-drill.yml','utf8');
 assert.ok(backup.includes('if [ "$missing" -ne 0 ]; then'));
 assert.ok(backup.includes('::error::Production backup is missing'));
 assert.ok(!backup.includes('ready=false'));
 for(const workflow of [backup,restore])assert.ok(workflow.includes('[ "$AR3D_BACKUP_R2_BUCKET" = ar3d-calling-recordings ]'));
});

test('downloaded authenticated empty R2 snapshot can be restored without accepting missing nonempty objects',async()=>{
 const f=fixture();try{
  rmSync(join(f.objects,'encrypted-object-1'));rmSync(join(f.objects,'nested-encrypted-object'));
  await prepare(f);await createBackupBundle({workDirectory:f.work,bundleDirectory:f.bundle,key:f.key,verifyPair:evidence});
  const objects=join(f.bundle,'r2-'+'a'.repeat(32),'objects');
  rmSync(objects,{recursive:true});
  await assert.rejects(()=>verifyBackupBundle({bundleDirectory:f.bundle,key:f.key,verifyPair:evidence}),/r2_snapshot_layout_invalid/);
  const result=await verifyBackupBundle({bundleDirectory:f.bundle,key:f.key,verifyPair:evidence,materializeEmptyObjects:true});
  assert.equal(result.r2Objects,0);assert.equal(result.restoreVerified,true);
  rmSync(objects,{recursive:true});
  writeFileSync(join(f.bundle,'r2-'+'a'.repeat(32),'archive.hmac'),'0'.repeat(64),{mode:0o600});
  await assert.rejects(()=>verifyBackupBundle({bundleDirectory:f.bundle,key:f.key,verifyPair:evidence,materializeEmptyObjects:true}),/backup_r2_authentication_failed/);
 }finally{f.cleanup()}
 const g=fixture();try{
  await prepare(g);await createBackupBundle({workDirectory:g.work,bundleDirectory:g.bundle,key:g.key,verifyPair:evidence});
  rmSync(join(g.bundle,'r2-'+'a'.repeat(32),'objects'),{recursive:true});
  await assert.rejects(()=>verifyBackupBundle({bundleDirectory:g.bundle,key:g.key,verifyPair:evidence,materializeEmptyObjects:true}),/r2_snapshot_layout_invalid/);
 }finally{g.cleanup()}
});

test('backup preflight has no dependency on first-party consent or suppression services',()=>{
 const workflow=readFileSync('.github/workflows/backup-production.yml','utf8');
 const start=workflow.indexOf('Verify exact production D1 and recordings R2 identities');
 const end=workflow.indexOf('Export the two verified production D1 databases',start);
 const step=workflow.slice(start,end);
 for(const key of ['AR3D_CONSENT_BINDING_READY','AR3D_DND_BINDING_READY',
  'AR3D_PRIVATE_CONSENT_SECRETS_JSON','AR3D_PRIVATE_DND_SECRETS_JSON','CALLING_CONSENT_SERVICE','CALLING_DND_SERVICE'])
  assert.equal(step.includes(key),false,key);
});

test('production backup validates all three R2 credential scopes with read-only bucket listings before D1 export',()=>{
 const workflow=readFileSync('.github/workflows/backup-production.yml','utf8');
 const probe=workflow.indexOf('Verify all three scoped R2 credentials with read-only listings');
 const d1=workflow.indexOf('Verify exact production D1 and recordings R2 identities');
 const exportStep=workflow.indexOf('Export the two verified production D1 databases');
 assert.ok(probe>0&&d1>probe&&exportStep>d1);
 for(const value of [
  'rclone lsf callingr2:ar3d-calling-recordings',
  'rclone lsf "backupwriter:$AR3D_BACKUP_R2_BUCKET"',
  'rclone lsf "backupreader:$AR3D_BACKUP_R2_BUCKET"',
  'No R2 object was written or deleted.',
  'Pending reviewed additive migration groups'
 ])assert.ok(workflow.includes(value),value);
});

test('backup CLI exposes only safe failure codes and never prints filesystem paths or secret text',()=>{
 assert.equal(safeBackupFailureCode(Object.assign(new Error('r2_snapshot_authentication_failed'),{})),'r2_snapshot_authentication_failed');
 assert.equal(safeBackupFailureCode(Object.assign(new Error('permission denied /home/runner/private/key'),{code:'EACCES'})),'EACCES');
 assert.equal(safeBackupFailureCode(new Error('Production backup bundle failed at /private/path')) ,null);
 assert.equal(safeBackupFailureCode(new Error('Bearer secret-token-value')),null);
});
