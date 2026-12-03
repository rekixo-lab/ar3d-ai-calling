import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,lead,at,now,client,admin,setup,route} from './helpers/calling-fixture.mjs';

const agentId='44444444-4444-4444-8444-444444444444';
const customJobId='55555555-5555-4555-8555-555555555555';
const customSessionId='66666666-6666-4666-8666-666666666666';
const noticeJobId='77777777-7777-4777-8777-777777777777';
const noticeSessionId='88888888-8888-4888-8888-888888888888';

function seedSettledCustom(f){
 const config={name:'Vehicle Assistant',category:'Automobile',questions:[
  {field:'vehicle_type',text:'Which vehicle are you interested in?'},
  {field:'budget',text:'What is your approximate budget?'}
 ]};
 f.c.db.prepare(`INSERT INTO ai_behavior_versions(tenant_id,agent_id,revision,config_json,config_sha256,created_by,created_at)
  VALUES(?,?,1,?,?,?,?)`).run(tid,agentId,JSON.stringify(config),'a'.repeat(64),'client',at);
 f.r.db.prepare(`INSERT INTO ai_behavior_call_jobs(
  tenant_id,id,lead_id,agent_id,revision,config_sha256,manifest_sha256,purpose_code,max_seconds,language,
  destination,lead_updated_at,review_sha256,consent_ref,dnd_ref,provider_ref,provider_account_id,caller,
  reviewed_by,reviewed_at,review_expires_at,state,updated_at
 ) VALUES(?,?,?,?,1,?,?,?,180,'en',?,?,?,?,?,?,?,?,?,?,?,'reviewed',?)`).run(
  tid,customJobId,lead,agentId,'a'.repeat(64),'b'.repeat(64),'vehicle_enquiry',
  '+919000000001',at,'c'.repeat(64),'consent-ref','dnd-ref','provider-approval-ref',
  'SYNTHETIC123','+918000000000','admin',now,now+3600000,now
 );
 const update=(sql,...args)=>f.r.db.prepare(sql).run(...args);
 update("UPDATE ai_behavior_call_jobs SET state='authorized',actor_id='client',authorized_at=?,release_expires_at=?,updated_at=? WHERE tenant_id=? AND id=?",
  now+1,now+300000,now+1,tid,customJobId);
 update("UPDATE ai_behavior_call_jobs SET state='claiming',claimed_at=?,updated_at=? WHERE tenant_id=? AND id=?",
  now+2,now+2,tid,customJobId);
 update("UPDATE ai_behavior_call_jobs SET state='funded',updated_at=? WHERE tenant_id=? AND id=?",now+3,tid,customJobId);
 update("UPDATE ai_behavior_call_jobs SET state='claimed',session_id=?,updated_at=? WHERE tenant_id=? AND id=?",
  customSessionId,now+4,tid,customJobId);
 update("UPDATE ai_behavior_call_jobs SET state='posting',updated_at=? WHERE tenant_id=? AND id=?",now+5,tid,customJobId);
 update("UPDATE ai_behavior_call_jobs SET state='submitted',updated_at=? WHERE tenant_id=? AND id=?",now+6,tid,customJobId);
 const details={status:'completed',fields:{vehicle_type:'SUV',budget:'1500000',mobile_number:'9000000001'},
  skipped:[],effects:[],transcript:['PRIVATE TRANSCRIPT MUST NEVER BE EXPORTED']};
 update(`UPDATE ai_behavior_call_jobs SET state='receipt',request_id='synthetic-request-123',
  call_uuid='synthetic-call-uuid',hangup_at=?,billed_seconds=30,connected_seconds=25,
  reported_amount='0.01',result='completed',result_json=?,verified_at=?,updated_at=?
  WHERE tenant_id=? AND id=?`,now+7,JSON.stringify(details),now+7,now+7,tid,customJobId);
 update("UPDATE ai_behavior_call_jobs SET state='settled',updated_at=? WHERE tenant_id=? AND id=?",now+8,tid,customJobId);
}

function seedSettledNotice(f){
 const j={tenant_id:tid,id:noticeJobId,lead_id:lead,snapshot_id:'99999999-9999-4999-8999-999999999999',
  graph_sha256:'a'.repeat(64),template_id:'finance_due_notice_v1',language:'en',delivery_mode:'general',
  destination:'+919000000001',lead_updated_at:at,review_sha256:'b'.repeat(64),consent_ref:'consent-ref',
  dnd_ref:'dnd-ref',provider_ref:'provider-approval-ref',private_speech_ref:null,reviewed_by:'admin',
  reviewed_at:now,review_expires_at:now+3600000,updated_at:now};
 const keys=Object.keys(j);
 f.r.db.prepare('INSERT INTO industry_notice_jobs('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')')
  .run(...Object.values(j));
 const update=(sql,...args)=>f.r.db.prepare(sql).run(...args);
 update("UPDATE industry_notice_jobs SET state='authorized',actor_id='client',authorized_at=?,release_expires_at=?,updated_at=? WHERE tenant_id=? AND id=?",
  now+1,now+300000,now+1,tid,noticeJobId);
 update("UPDATE industry_notice_jobs SET state='claiming',claimed_at=?,updated_at=? WHERE tenant_id=? AND id=?",
  now+2,now+2,tid,noticeJobId);
 update("UPDATE industry_notice_jobs SET state='funded',updated_at=? WHERE tenant_id=? AND id=?",now+3,tid,noticeJobId);
 update("UPDATE industry_notice_jobs SET state='claimed',session_id=?,updated_at=? WHERE tenant_id=? AND id=?",
  noticeSessionId,now+4,tid,noticeJobId);
 update("UPDATE industry_notice_jobs SET state='posting',updated_at=? WHERE tenant_id=? AND id=?",now+5,tid,noticeJobId);
 update("UPDATE industry_notice_jobs SET state='submitted',updated_at=? WHERE tenant_id=? AND id=?",now+6,tid,noticeJobId);
 update(`UPDATE industry_notice_jobs SET state='receipt',request_id='notice-request-123',
  call_uuid='notice-call-uuid',hangup_at=?,billed_seconds=30,connected_seconds=25,
  reported_amount='0.01',result='announcement_issued',verified_at=?,updated_at=?
  WHERE tenant_id=? AND id=?`,now+7,now+7,now+7,tid,noticeJobId);
 update("UPDATE industry_notice_jobs SET state='settled',updated_at=? WHERE tenant_id=? AND id=?",now+8,tid,noticeJobId);
}

test('unified results combine legacy Real Estate, Custom AI and Finance notice calls',async()=>{
 const f=fixture();
 try{
  await setup(f);
  seedSettledCustom(f);seedSettledNotice(f);
  const response=await route(f,'all-results',{tenantId:tid},client,'GET');
  assert.equal(response.status,200,await response.clone().text());
  const body=await response.json();
  assert.equal(body.total,3);
  assert.deepEqual(new Set(body.results.map(x=>x.categoryKey)),new Set(['real_estate','custom:automobile','finance']));
  const custom=body.results.find(x=>x.id===customJobId);
  assert.equal(custom.category,'Automobile');
  assert.equal(custom.agentName,'Vehicle Assistant');
  assert.deepEqual(custom.answers,[
   {field:'vehicle_type',question:'Which vehicle are you interested in?',answer:'SUV'},
   {field:'budget',question:'What is your approximate budget?',answer:'1500000'}
  ]);
  assert.equal(JSON.stringify(body).includes('PRIVATE TRANSCRIPT'),false);
  assert.equal(JSON.stringify(body).includes('9000000001'),false);
  const notice=body.results.find(x=>x.id===noticeJobId);
  assert.equal(notice.category,'Finance');
  assert.equal(notice.outcome,'announcement_issued');
  const property=body.results.find(x=>x.categoryKey==='real_estate');
  assert.equal(property.category,'Real Estate');
 }finally{f.close()}
});

test('unified result category, outcome, date and customer filters are applied together',async()=>{
 const f=fixture();
 try{
  await setup(f);seedSettledCustom(f);seedSettledNotice(f);
  let response=await route(f,'all-results',{tenantId:tid,category:'custom',outcome:'completed',from:'2026-11-20',to:'2026-11-20'},client,'GET');
  assert.equal(response.status,200,await response.clone().text());
  let body=await response.json();assert.equal(body.total,1);assert.equal(body.results[0].id,customJobId);
  response=await route(f,'all-results',{tenantId:tid,category:'finance',outcome:'announcement_issued',q:'fictional'},client,'GET');
  assert.equal(response.status,200);body=await response.json();assert.equal(body.total,1);assert.equal(body.results[0].id,noticeJobId);
  response=await route(f,'all-results',{tenantId:tid,category:'custom:automobile'},client,'GET');
  assert.equal(response.status,200);body=await response.json();assert.equal(body.total,1);assert.equal(body.results[0].id,customJobId);
  response=await route(f,'all-results',{tenantId:tid,category:'school'},client,'GET');
  assert.equal(response.status,200);assert.equal((await response.json()).total,0);
 }finally{f.close()}
});

test('unified Excel-compatible CSV exports all filtered engines without full phone numbers or transcripts',async()=>{
 const f=fixture();
 try{
  await setup(f);seedSettledCustom(f);seedSettledNotice(f);
  const response=await route(f,'all-results',{tenantId:tid,format:'csv',category:'all'},client,'GET');
  assert.equal(response.status,200,await response.clone().text());
  assert.match(response.headers.get('content-type'),/text\/csv/);
  const bytes=new Uint8Array(await response.arrayBuffer());
  assert.deepEqual(Array.from(bytes.slice(0,3)),[239,187,191]);
  const csv=new TextDecoder().decode(bytes);
  assert.ok(csv.includes('"Customer","Mobile last 4","Category","AI agent"'));
  assert.match(csv,/Vehicle Assistant/);assert.match(csv,/Finance Notice AI/);
  assert.match(csv,/SUV/);assert.match(csv,/1500000/);
  assert.equal(csv.includes('9000000001'),false);
  assert.equal(csv.includes('PRIVATE TRANSCRIPT'),false);
  assert.equal(response.headers.get('X-AR3D-Export-Count'),'3');
 }finally{f.close()}
});

test('unified results and CSV export stay tenant-scoped and exports require admin membership',async()=>{
 const f=fixture();
 try{
  await setup(f);seedSettledCustom(f);
  const other='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const denied=await route(f,'all-results',{tenantId:other},client,'GET');assert.equal(denied.status,403);
  const viewer={id:'viewer',globalRole:'user'};
  const read=await route(f,'all-results',{tenantId:tid},viewer,'GET');assert.equal(read.status,200);
  const exportDenied=await route(f,'all-results',{tenantId:tid,format:'csv'},viewer,'GET');assert.equal(exportDenied.status,403);
  const adminExport=await route(f,'all-results',{tenantId:tid,format:'csv'},admin,'GET');assert.equal(adminExport.status,200);
 }finally{f.close()}
});

test('historical date and customer search include records beyond 5,001 newer jobs',async()=>{
 const f=fixture();
 try{
  await setup(f);
  const db=f.r.db;
  const old=db.prepare('SELECT * FROM calling_jobs WHERE tenant_id=?').get(tid);
  const columns=Object.keys(old),later='2026-11-22T00:00:00.000Z';
  const insertJob=db.prepare('INSERT INTO calling_jobs ('+columns.join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')');
  const insertLead=db.prepare("INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,created_at,updated_at) VALUES(?,?,'New customer',?,'excel',?,?)");
  db.exec('BEGIN');
  for(let i=0;i<5002;i++){
   const id=crypto.randomUUID(),leadId=crypto.randomUUID();
   insertLead.run(tid,leadId,'+9191'+String(i).padStart(8,'0'),later,later);
   const job={...old,id,lead_id:leadId,created_at:later,updated_at:later};
   insertJob.run(...columns.map(k=>job[k]));
  }
  db.exec('COMMIT');
  for(const filter of [{from:'2026-11-20',to:'2026-11-20'},{q:'Fictional buyer'}]){
   const args={tenantId:tid,category:'real_estate',...filter};
   const response=await route(f,'all-results',args,client,'GET');
   assert.equal(response.status,200);
   assert.deepEqual((await response.json()).results.map(r=>r.id),[old.id]);
   const csv=await route(f,'all-results',{...args,format:'csv'},client,'GET');
   assert.equal(csv.headers.get('X-AR3D-Export-Count'),'1');
  }
 }finally{f.close()}
});
