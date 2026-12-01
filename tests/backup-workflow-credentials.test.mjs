import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {backupCredentialsComplete,backupRestoreCredentialsComplete,backupCredentialReuse} from '../scripts/backup-configuration.mjs';
const names=['AR3D_CALLING_R2_ACCESS_KEY_ID','AR3D_CALLING_R2_SECRET_ACCESS_KEY','AR3D_BACKUP_R2_ACCESS_KEY_ID','AR3D_BACKUP_R2_SECRET_ACCESS_KEY','AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID','AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY'];
const valid=Object.fromEntries(names.map((name,i)=>[name,'synthetic-independent-value-'+i]));
test('all three independent R2 roles are required and duplicate IDs or secrets are rejected',()=>{
 assert.equal(backupCredentialsComplete(valid),true);
 assert.equal(backupRestoreCredentialsComplete({AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID:'reader-id',AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY:'reader-secret'}),true);
 assert.equal(backupRestoreCredentialsComplete({AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID:'reader-id'}),false);
 for(const name of names)assert.equal(backupCredentialsComplete(Object.fromEntries(Object.entries(valid).filter(([k])=>k!==name))),false,name);
 assert.equal(backupCredentialReuse(valid),false);
 assert.equal(backupCredentialReuse({...valid,AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY:valid.AR3D_BACKUP_R2_SECRET_ACCESS_KEY}),true);
 assert.equal(backupCredentialReuse({...valid,AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID:valid.AR3D_CALLING_R2_ACCESS_KEY_ID}),true);
});
test('backup and restore workflows pass all three independent pairs to their private configuration check',()=>{
 const backup=readFileSync(new URL('../.github/workflows/backup-production.yml',import.meta.url),'utf8');
 const restore=readFileSync(new URL('../.github/workflows/restore-drill.yml',import.meta.url),'utf8');
 const config=backup.slice(backup.indexOf('- name: Check backup vault configuration'),backup.indexOf('- name: Install pinned rclone'));
 for(const name of ['AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID','AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY'])assert.ok(config.includes(name),'backup '+name);
 for(const name of ['AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID','AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY'])assert.ok(restore.includes(name),'restore '+name);
 for(const name of ['AR3D_CALLING_R2_ACCESS_KEY_ID','AR3D_CALLING_R2_SECRET_ACCESS_KEY','AR3D_BACKUP_R2_ACCESS_KEY_ID','AR3D_BACKUP_R2_SECRET_ACCESS_KEY'])assert.ok(!restore.includes(name),'restore must not receive source/writer credential '+name);
 assert.match(backup,/AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY AR3D_BACKUP_R2_BUCKET/);
 assert.match(restore,/AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY AR3D_BACKUP_R2_BUCKET/);
});
