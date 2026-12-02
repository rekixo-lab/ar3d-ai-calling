import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {sealBackup,openBackup,verifyRestore} from '../scripts/backup-archive.mjs';
test('offline encrypted D1 archive round-trips both distinct dumps, rejects damage and wrong keys',()=>{
 const key=randomBytes(32),a=Buffer.from('CREATE TABLE control_demo (id);'),b=Buffer.from('CREATE TABLE crm_demo (id);');
 const enc=sealBackup(a,b,key),r=openBackup(enc,key);
 assert.deepEqual(r.parts,[a,b]);assert.equal(r.manifest.files.length,2);
 assert.equal(enc.includes(a),false);assert.notDeepEqual(sealBackup(a,b,key),enc);
 const corrupt=Buffer.from(enc);corrupt[corrupt.length-1]^=1;
 assert.throws(()=>openBackup(corrupt,key),/authentication/);assert.throws(()=>openBackup(enc,randomBytes(32)),/authentication/);
 assert.throws(()=>sealBackup(Buffer.alloc(0),b,key),/dump/);assert.throws(()=>openBackup(enc,Buffer.alloc(31)),/key/);
});

test('offline restore authenticates database roles and rejects dangling references',()=>{
 const schema=names=>names.map(name=>'CREATE TABLE '+name+'(id INTEGER PRIMARY KEY);').join('\n');
 const control=schema(['tenants','human_users','scripted_phone_pilots','whatsapp_connections']);
 const crm=schema(['leads','calling_jobs','lead_opt_out_events','whatsapp_messages']);
 verifyRestore([control,crm]);
 assert.throws(()=>verifyRestore([crm,control]),/control restore failed/);
 assert.throws(()=>verifyRestore([control,crm+'CREATE TABLE children(parent REFERENCES leads(id)); INSERT INTO children VALUES(42);']),/crm restore failed/);
 assert.throws(()=>verifyRestore([control,crm+"ATTACH ':memory:' AS other;"]),/crm restore failed/);
});

import {currentRestoreDiagnostics} from '../scripts/backup-archive.mjs';

test('current restore failure diagnostics expose aggregate counters without customer data',()=>{
 const safe=currentRestoreDiagnostics({
  passed:false,error:'restore_evidence_incomplete',
  control:{requiredObjects:120,missingObjects:0,changedObjects:1,unexpectedObjects:0,integrity:true,foreignKeys:true,passed:false},
  crm:{requiredObjects:80,missingObjects:0,changedObjects:0,unexpectedObjects:0,integrity:true,foreignKeys:true,passed:true},
  paired:{sharedScopeMismatches:0,settledHoldsChecked:12,handoffScopeMismatches:0,
   handoffFundingMismatches:0,mismatchedReceipts:0,brokenLedgerLinks:0,overcommittedWallets:0,
   erasureEvidenceMismatches:0,reactivatedContacts:0,passed:false},
  privatePhone:'+919999999999',customerId:'secret'
 },{status:1,error:{code:'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'}});
 assert.equal(safe.passed,false);
 assert.equal(safe.control.changedObjects,1);
 assert.equal(safe.paired.settledHoldsChecked,12);
 assert.equal(safe.runnerErrorCode,'ERR_CHILD_PROCESS_STDIO_MAXBUFFER');
 assert.equal(JSON.stringify(safe).includes('+919999999999'),false);
 assert.equal(JSON.stringify(safe).includes('secret'),false);
});
