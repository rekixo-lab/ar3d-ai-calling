import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {configurationInventory,readinessReport,renderReadiness} from '../scripts/production-readiness.mjs';
const valid={AR3D_PLIVO_CALLER_NUMBER:'+918000000000',CLOUDFLARE_API_TOKEN:'private-token-DO-NOT-PRINT-123456',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),AR3D_MAIN_CONTROL_DB_ID:'11111111-1111-4111-8111-111111111111',AR3D_MAIN_CRM_DB_ID:'22222222-2222-4222-8222-222222222222'};
test('inventory identifies missing optional issuer credentials and invalid backup key without consent or DND secrets',()=>{
 const rows=configurationInventory({...valid,AR3D_BACKUP_ENCRYPTION_KEY_B64:'bad-secret',AR3D_PRIVATE_NOTICE_RECORD_SECRETS_JSON:'bad-json'});
 const by=Object.fromEntries(rows.map(r=>[r.name,r.status]));
 assert.equal(by.AR3D_PRIVATE_NOTICE_RECORD_SECRETS_JSON,'invalid format or expired');
 assert.equal(by.AR3D_PRIVATE_NOTICE_IDENTITY_SECRETS_JSON,'missing');
 assert.equal(by.AR3D_PRIVATE_GST_IRP_SECRETS_JSON,'missing');
 assert.equal(Object.hasOwn(by,'AR3D_PRIVATE_CONSENT_SECRETS_JSON'),false);
 assert.equal(Object.hasOwn(by,'AR3D_PRIVATE_DND_SECRETS_JSON'),false);
 assert.equal(by.AR3D_BACKUP_ENCRYPTION_KEY_B64,'invalid format');
 assert.equal(by['Cloudflare identity formats'],'valid');
 const report=renderReadiness(rows);
 for(const value of Object.values(valid))assert.ok(!report.includes(value));
 assert.ok(!report.includes('bad-secret')&&!report.includes('bad-json'));
});
test('remote inspection always checks exact private groups and never emits provider errors or asserts live acceptance',async()=>{
 const flags=[];
 const rows=await readinessReport(valid,{auditRoutes:async()=>({complete:true,checkedZones:1,exposed:[]}),inspect:async opts=>{assert.equal(opts.mode,'preflight');assert.equal(opts.template.vars.AR3D_PLIVO_CALLER_NUMBER,valid.AR3D_PLIVO_CALLER_NUMBER);return {modes:{CONTROL_DB:'ready',CRM_DB:'ready'}}},verify:async opts=>{flags.push(Object.keys(opts.env));if(opts.env.AR3D_NOTICE_BINDINGS_READY)throw Error('PRIVATE_PROVIDER_BODY')}});
 assert.equal(flags.length,2);assert.ok(flags.every(x=>x.length===1));
 const by=Object.fromEntries(rows.map(r=>[r.name,r.status]));
 assert.equal(by['Production database and R2 identity/schema'],'verified');
 assert.equal(by['AR3D_NOTICE_BINDINGS_READY private Worker presence'],'not verified');
 assert.equal(by['Private Worker routes in token-visible zones'],'no matching routes in visible zones');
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

test('first-party consent and suppression require no external authority credentials',()=>{
 const rows=configurationInventory(valid);
 const names=rows.map(x=>x.name);
 assert.equal(names.includes('AR3D_PRIVATE_CONSENT_SECRETS_JSON'),false);
 assert.equal(names.includes('AR3D_PRIVATE_DND_SECRETS_JSON'),false);
 assert.equal(names.includes('AR3D_CONSENT_BINDING_READY'),false);
 assert.equal(names.includes('AR3D_DND_BINDING_READY'),false);
 assert.equal(rows.find(x=>x.name==='Optional private issuer credential set').status,'not verified');
});
test('readiness distinguishes public exposure from a partial or inaccessible zone audit',async()=>{
 for(const [audit,status] of [[{complete:true,checkedZones:1,exposed:[]},'no matching routes in visible zones'],[{complete:false,checkedZones:1,exposed:[]},'not verified'],[{complete:false,checkedZones:1,exposed:['ar3d-calling-notice-record']},'public route detected']]){
  const rows=await readinessReport(valid,{inspect:async()=>({modes:{CONTROL_DB:'ready',CRM_DB:'ready'}}),verify:async()=>({verified:[]}),auditRoutes:async()=>audit});
  assert.equal(rows.find(x=>x.name==='Private Worker routes in token-visible zones').status,status);
 }
});


test('read-only production readiness inventory runs on a six-hour schedule without enabling backup restore',()=>{
 const workflow=readFileSync('.github/workflows/production-readiness.yml','utf8');
 assert.match(workflow,/schedule:\s+- cron: '23 \*\/6 \* \* \*'/);
 assert.match(workflow,/backup_and_restore:[\s\S]*?default: false/);
 assert.ok(workflow.includes('Check all setup items without disclosing values or writing production'));
 assert.ok(workflow.includes('Check exact public production revision without calls or writes'));
 assert.ok(workflow.includes('Inspect AR3D Internal legacy and Custom AI evidence without calls'));
 assert.ok(workflow.includes('run: node scripts/inspect-internal-pilot.mjs'));
 assert.doesNotMatch(workflow,/plivo calls? enabled|dispatch campaign|d1 execute|wrangler deploy/i);
});
