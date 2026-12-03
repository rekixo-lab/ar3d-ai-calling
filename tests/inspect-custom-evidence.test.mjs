import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCustomEvidence} from '../scripts/inspect-custom-evidence.mjs';

const tenantId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const job={tenant_id:tenantId,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
 session_id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',call_uuid:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
 request_id:'request-12345678',hangup_at:1760000000000,max_seconds:90,billed_seconds:30};

test('Custom AI evidence is scoped to the selected internal tenant',async()=>{
 const calls=[];
 const select=async(db,sql,params)=>{
  calls.push({db,sql,params});
  if(db==='crm'&&sql.includes('COUNT(*)'))return [{total:1,settled:1,receipt:0}];
  if(db==='crm'&&sql.includes('SELECT tenant_id,id'))return [job];
  if(db==='control')return [{signedSessionMatched:1,streamFinished:1,streamWithPlaybackAck:1,
   streamWithMeasuredReply:1,streamUsageVerified:1,clientWalletMatched:1,
   plivoExpenseReconciled:1,sarvamExpenseReconciled:1,bothExpensesReconciled:1}];
  throw new Error('unexpected query');
 };
 const result=await inspectCustomEvidence(select,{tenantId});
 assert.equal(result.totalReviewedJobs,1);
 assert.equal(result.settledCdrJobs,1);
 assert.equal(result.bothExpensesReconciled,1);
 assert.match(calls[0].sql,/FROM ai_behavior_call_jobs WHERE tenant_id=\?/);
 assert.deepEqual(calls[0].params,[tenantId]);
 assert.match(calls[1].sql,/state='settled' AND tenant_id=\?/);
 assert.deepEqual(calls[1].params,[tenantId]);
 assert.equal(calls[2].db,'control');
});

test('invalid tenant scope is rejected before querying',async()=>{
 let called=false;
 await assert.rejects(()=>inspectCustomEvidence(async()=>{called=true;return []},{tenantId:'not-a-tenant'}),/invalid evidence scope/);
 assert.equal(called,false);
});

test('no custom jobs reports zero verified evidence for that tenant',async()=>{
 const result=await inspectCustomEvidence(async(db,sql)=>db==='crm'&&sql.includes('COUNT(*)')?
  [{total:0,settled:0,receipt:0}]:[]);
 assert.equal(result.totalReviewedJobs,0);
 assert.equal(result.settledCdrJobs,0);
 assert.equal(result.bothExpensesReconciled,0);
 assert.equal(result.handsetQualityVerified,false);
});
