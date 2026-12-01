import test from 'node:test';
import assert from 'node:assert/strict';
import {configurationInventory,readinessReport,renderReadiness} from '../scripts/production-readiness.mjs';
const valid={CLOUDFLARE_API_TOKEN:'private-token-DO-NOT-PRINT-123456',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),AR3D_MAIN_CONTROL_DB_ID:'11111111-1111-4111-8111-111111111111',AR3D_MAIN_CRM_DB_ID:'22222222-2222-4222-8222-222222222222'};
test('inventory identifies exact missing items, invalid backup key and invalid private credentials',()=>{
 const rows=configurationInventory({...valid,AR3D_BACKUP_ENCRYPTION_KEY_B64:'bad-secret',AR3D_PRIVATE_CONSENT_SECRETS_JSON:'bad-json'});
 const by=Object.fromEntries(rows.map(r=>[r.name,r.status]));
 assert.equal(by.AR3D_PRIVATE_DND_SECRETS_JSON,'missing');
 assert.equal(by.AR3D_PRIVATE_CONSENT_SECRETS_JSON,'invalid format or expired');
 assert.equal(by.AR3D_BACKUP_ENCRYPTION_KEY_B64,'invalid format');
 assert.equal(by['Cloudflare identity formats'],'valid');
 const report=renderReadiness(rows);
 for(const value of Object.values(valid))assert.ok(!report.includes(value));
 assert.ok(!report.includes('bad-secret')&&!report.includes('bad-json'));
});
test('remote inspection always checks exact private groups and never emits provider errors or asserts live acceptance',async()=>{
 const flags=[];
 const rows=await readinessReport(valid,{inspect:async opts=>{assert.equal(opts.mode,'preflight');return {modes:{CONTROL_DB:'ready',CRM_DB:'ready'}}},verify:async opts=>{flags.push(Object.keys(opts.env));if(opts.env.AR3D_DND_BINDING_READY)throw Error('PRIVATE_PROVIDER_BODY')}});
 assert.equal(flags.length,4);assert.ok(flags.every(x=>x.length===1));
 const by=Object.fromEntries(rows.map(r=>[r.name,r.status]));
 assert.equal(by['Production database and R2 identity/schema'],'verified');
 assert.equal(by['AR3D_DND_BINDING_READY private Worker presence'],'not verified');
 assert.equal(by['Live human handoff, both call legs and opt-out'],'external acceptance required');
 assert.ok(!renderReadiness(rows).includes('PRIVATE_PROVIDER_BODY'));
});
test('missing or duplicated production identities prevent remote access',async()=>{
 let calls=0;
 const rows=await readinessReport({...valid,AR3D_MAIN_CRM_DB_ID:valid.AR3D_MAIN_CONTROL_DB_ID},{inspect:async()=>{calls++},verify:async()=>{calls++}});
 assert.equal(calls,0);
 assert.ok(rows.some(r=>r.name==='Cloudflare identity formats'&&r.status==='invalid or missing'));
});

test('backup credential reuse is detected even with incomplete configuration and values are not emitted',async()=>{
 const {backupCredentialReuse,backupKeyValid}=await import('../scripts/backup-configuration.mjs');
 const env={...valid,AR3D_CALLING_R2_ACCESS_KEY_ID:'synthetic-id',AR3D_BACKUP_R2_ACCESS_KEY_ID:'synthetic-id'};
 assert.equal(backupCredentialReuse(env),true);
 assert.equal(backupCredentialReuse({AR3D_BACKUP_R2_SECRET_ACCESS_KEY:'synthetic-secret',AR3D_BACKUP_RESTORE_R2_SECRET_ACCESS_KEY:'synthetic-secret'}),true);
 assert.equal(backupCredentialReuse({AR3D_CALLING_R2_ACCESS_KEY_ID:'one',AR3D_BACKUP_R2_ACCESS_KEY_ID:'two',AR3D_BACKUP_RESTORE_R2_ACCESS_KEY_ID:'three'}),false);
 const rows=configurationInventory(env);
 assert.equal(rows.find(r=>r.name==='Independent R2 backup credentials').status,'invalid or reused');
 assert.ok(!renderReadiness(rows).includes('synthetic-id'));
 assert.equal(backupKeyValid(Buffer.alloc(32,1).toString('base64')),true);
 assert.equal(backupKeyValid('invalid'),false);
});
