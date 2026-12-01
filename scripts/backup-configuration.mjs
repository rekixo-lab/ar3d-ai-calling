// Never emit credential values. Distinct credentials are necessary but do not
// establish bucket scope, read-only access, or provider authorization.
import {fileURLToPath} from 'node:url';
const roles=['AR3D_CALLING_R2','AR3D_BACKUP_R2','AR3D_BACKUP_RESTORE_R2'];
const present=v=>typeof v==='string'&&v.trim().length>0;
export const backupKeyValid=v=>typeof v==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(v)&&Buffer.from(v,'base64').length===32&&Buffer.from(v,'base64').toString('base64')===v;
export function backupCredentialsComplete(env){
 return roles.every(role=>present(env[role+'_ACCESS_KEY_ID'])&&present(env[role+'_SECRET_ACCESS_KEY']));
}
export function backupRestoreCredentialsComplete(env){
 return present(env.AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID)&&present(env.AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY);
}
export function backupCredentialReuse(env){
 for(const suffix of ['_ACCESS_KEY_ID','_SECRET_ACCESS_KEY']){
  const seen=new Set();
  for(const role of roles){
   const value=env[role+suffix];
   if(!present(value))continue;
   const normalized=value.trim();
   if(seen.has(normalized))return true;
   seen.add(normalized);
  }
 }
 return false;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const restoreOnly=process.argv[2]==='--restore-only';
 if(restoreOnly?!backupRestoreCredentialsComplete(process.env):!backupCredentialsComplete(process.env)){
  console.error(restoreOnly?'::error::The isolated restore-reader R2 credential pair is incomplete.':'::error::All three independent R2 credential pairs must be configured before creating a backup.');
  process.exitCode=1;
 }
 if(!backupKeyValid(process.env.AR3D_BACKUP_ENCRYPTION_KEY_B64)){
  console.error('::error::Invalid backup encryption key format. Expected a canonical base64 encoding of 32 bytes.');
  process.exitCode=1;
 }
 if(backupCredentialReuse(process.env)){
  console.error('::error::Use independent R2 credentials for recording reads, backup vault writes and isolated restore reads.');
  process.exitCode=1;
 }
}
