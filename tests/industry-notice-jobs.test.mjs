import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,configureScriptedCampaign,tid,lead,now,at} from './helpers/calling-fixture.mjs';
import {randomUUID} from 'node:crypto';
import {reviewDigest,noticeSessionDoc,exactNoticeSession,noticeDeliveryAvailable} from '../src/industry-notice-common.mjs';
const id='77777777-7777-4777-8777-777777777777',snapshot='88888888-8888-4888-8888-888888888888';
function seedConsent(f,leadId,destination,purpose,reference){
 const capturedAt=new Date(now-3600000).toISOString();
 f.r.db.prepare(`INSERT INTO lead_consent_claims
  (tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,evidence_reference,captured_at,
   expires_at,source_name,source_reference,submitted_by,submitted_at,review_status,reviewed_by,reviewed_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  .run(tid,randomUUID(),leadId,destination,'yes','explicit',purpose,'website_form',reference,capturedAt,
   new Date(now+86400000).toISOString(),'Website enquiry','notice-source-'+leadId,'client',at,'approved','admin',at);
}
async function seed(f,template='finance_due_notice_v1'){
 seedConsent(f,lead,'+919000000001',template,'consent-ref');
 const j={tenant_id:tid,id,lead_id:lead,snapshot_id:snapshot,graph_sha256:'a'.repeat(64),template_id:template,language:'hi',delivery_mode:'general',destination:'+919000000001',lead_updated_at:at,consent_ref:'consent-ref',dnd_ref:'dnd-ref',provider_ref:'provider-reviewed',private_speech_ref:null,reviewed_by:'admin',reviewed_at:now,review_expires_at:now+3600000,updated_at:now};
 j.review_sha256=await reviewDigest(j);
 const keys=Object.keys(j);
 f.r.db.prepare('INSERT INTO industry_notice_jobs('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')').run(...Object.values(j));
 return j;
}
test('four industry notices have distinct immutable review scopes and cannot skip authorization',async()=>{
 for(const template of ['appointment_reminder_v1','finance_due_notice_v1','banking_service_v1','insurance_renewal_v1']){
  const f=fixture();try{
   const j=await seed(f,template);
   assert.throws(()=>f.r.db.prepare("UPDATE industry_notice_jobs SET state='funded' WHERE id=?").run(id));
   assert.throws(()=>f.r.db.prepare("UPDATE industry_notice_jobs SET destination='+919000000002' WHERE id=?").run(id));
   assert.throws(()=>f.r.db.prepare("DELETE FROM industry_notice_jobs WHERE id=?").run(id));
   assert.equal(j.review_sha256.length,64);
   assert.notEqual(await reviewDigest({...j,language:'en'}),j.review_sha256);
   assert.equal(f.r.db.prepare("SELECT state FROM industry_notice_jobs WHERE id=?").get(id).state,'reviewed');
  }finally{f.close()}
 }
});
test('notice claims are one-use and the exact session contains no private record fields',async()=>{
 const f=fixture();try{
  const j=await seed(f),session='99999999-9999-4999-8999-999999999999';
  const db=f.r.db;
  db.prepare("UPDATE industry_notice_jobs SET state='authorized',actor_id='client',authorized_at=?,release_expires_at=?,updated_at=? WHERE id=?").run(now+1,now+1800000,now+1,id);
  db.prepare("UPDATE industry_notice_jobs SET state='claiming',claimed_at=?,updated_at=? WHERE id=?").run(now+2,now+2,id);
  db.prepare("UPDATE industry_notice_jobs SET state='funded',updated_at=? WHERE id=?").run(now+3,id);
  db.prepare("UPDATE industry_notice_jobs SET state='claimed',session_id=?,updated_at=? WHERE id=?").run(session,now+4,id);
  db.prepare("UPDATE industry_notice_jobs SET state='posting',updated_at=? WHERE id=?").run(now+5,id);
  db.prepare("UPDATE industry_notice_jobs SET state='unknown',updated_at=? WHERE id=?").run(now+6,id);
  assert.throws(()=>db.prepare("UPDATE industry_notice_jobs SET state='authorized' WHERE id=?").run(id));
  const row=db.prepare('SELECT * FROM industry_notice_jobs WHERE id=?').get(id),doc=noticeSessionDoc(row);
  const p={id:session,job_id:id,tenant_id:tid,lead_id:lead,destination:j.destination,lead_updated_at:at,actor_id:'client',language:'hi',rate_slot:null,turn:0,survey_json:JSON.stringify(doc)};
  assert.equal(exactNoticeSession(row,p),true);
  assert.equal(exactNoticeSession(row,{...p,tenant_id:snapshot}),false);
  assert.ok(!JSON.stringify(doc).includes('amountPaise'));
 }finally{f.close()}
});

import {fundNoticeJob,dispatchNoticeJob,recoverNoticeJob,noticeDispatchConfig} from '../src/industry-notice-dispatch.mjs';
import {handleScriptedPhoneCallback} from '../src/scripted-phone-pilot.mjs';
import {createHmac} from 'node:crypto';
test('notice readiness requires independent consent and carrier DND authorities before review or funding',async()=>{
 const f=fixture();try{
  configureScriptedCampaign(f);
  Object.assign(f.env,{AR3D_AUTO_CDR_SETTLEMENT:'approved',AR3D_NOTICE_CARRIER_APPROVAL_REFERENCE:'provider-reviewed'});
  const j=await seed(f);
  assert.ok(await noticeDispatchConfig(f.env,{now}));
  assert.equal(noticeDeliveryAvailable(f.env,j),true);
  const consent=f.env.CALLING_CONSENT_SERVICE;delete f.env.CALLING_CONSENT_SERVICE;
  assert.equal(await noticeDispatchConfig(f.env,{now}),null);
  assert.equal(noticeDeliveryAvailable(f.env,j),false);
  f.env.CALLING_CONSENT_SERVICE=consent;
  const dnd=f.env.CALLING_DND_SERVICE;delete f.env.CALLING_DND_SERVICE;
  assert.equal(await noticeDispatchConfig(f.env,{now}),null);
  assert.equal(noticeDeliveryAvailable(f.env,j),false);
  f.env.CALLING_DND_SERVICE=dnd;
  assert.ok(await noticeDispatchConfig(f.env,{now}));
 }finally{f.close()}
});

test('reviewed general notice shares wallet, submits once, handles signed consent and settles exact CDR',async()=>{
 const f=fixture();try{
  configureScriptedCampaign(f);
  Object.assign(f.env,{AR3D_AUTO_CDR_SETTLEMENT:'approved',AR3D_NOTICE_CARRIER_APPROVAL_REFERENCE:'provider-reviewed'});
  await seed(f);
  f.r.db.prepare("UPDATE industry_notice_jobs SET state='authorized',actor_id='client',authorized_at=?,release_expires_at=?,updated_at=? WHERE id=?").run(now+1,now+1800000,now+1,id);
  const scope={tenantId:tid,jobId:id,now:now+1000};
  const funded=await fundNoticeJob(f.env,scope);assert.equal(funded.state,'funded',JSON.stringify(funded));
  let posts=0;
  const dial=await dispatchNoticeJob(f.env,{...scope,now:now+2000,fetcher:async()=>{posts++;return Response.json({request_uuid:'synthetic-notice-request'},{status:202})}});
  assert.equal(dial.state,'submitted',JSON.stringify(dial));assert.equal(posts,1);
  const j=f.r.db.prepare('SELECT * FROM industry_notice_jobs WHERE id=?').get(id);
  const call='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const signed=(step,extra={})=>{
   const u=new URL('https://app.example.invalid/v1/provider/plivo/scripted-pilot/'+j.session_id+'/'+step);
   const caller=f.c.db.prepare('SELECT caller FROM scripted_phone_pilots WHERE id=?').get(j.session_id)?.caller||'+918000000000';
   for(const [k,v] of Object.entries({CallUUID:call,RequestUUID:'synthetic-notice-request',Direction:'outbound',From:(caller.startsWith('+')?caller.slice(1):caller),To:'919000000001',...extra}))u.searchParams.set(k,v);
   const nonce='synthetic-notice-nonce',pairs=[...u.searchParams].sort(([a],[b])=>a<b?-1:a>b?1:0);
   const sig=createHmac('sha256',f.env.PLIVO_AUTH_TOKEN).update(u.origin+u.pathname+'?'+pairs.map(([k,v])=>k+'='+v).join('&')+'.'+nonce).digest('base64');
   return new Request(u,{headers:{'X-Plivo-Signature-V3':sig,'X-Plivo-Signature-V3-Nonce':nonce}});
  };
  const answer=await handleScriptedPhoneCallback(signed('answer'),f.env,{now:now+3000});assert.match(await answer.text(),/GetDigits/);
  const consent=await handleScriptedPhoneCallback(signed('notice-consent',{Digits:'1'}),f.env,{now:now+4000});assert.match(await consent.text(),/<Speak/);
  const repeat=await handleScriptedPhoneCallback(signed('notice-consent',{Digits:'1'}),f.env,{now:now+5000});assert.doesNotMatch(await repeat.text(),/<Speak/);
  const ended=await handleScriptedPhoneCallback(signed('hangup',{Duration:'35'}),f.env,{now:now+40000});assert.equal(ended.status,204);
  const settled=await recoverNoticeJob(f.env,{...scope,now:now+110000,fetcher:async()=>{
   const sessionCaller=f.c.db.prepare('SELECT caller FROM scripted_phone_pilots WHERE id=?').get(j.session_id)?.caller||f.env.AR3D_PLIVO_SERVICE_CALLER_NUMBER;
   return Response.json({call_uuid:call,call_direction:'outbound',
    from_number:sessionCaller.startsWith('+')?sessionCaller.slice(1):sessionCaller,
    to_number:'919000000001',billed_duration:60,call_duration:35,total_amount:'0.02'});
  }});
  assert.equal(settled.state,'settled',JSON.stringify(settled));
  const {readAllCallingReport}=await import('../src/operations-report-routes.mjs');
  const report=await readAllCallingReport(f.env.CRM_DB,tid,{queued:0,reserved:0,submitted:0,completed:0,failed:0,blocked:0,unknown:0});
  assert.equal(report.byEngine.finance.settled,1);assert.equal(report.byEngine.banking.total,0);assert.equal(report.totals.closedRecords,1);
  assert.equal(f.c.db.prepare('SELECT charged_seconds FROM tenant_minute_holds WHERE job_id=?').get(id).charged_seconds,60);
 }finally{f.close()}
});

import {handleIndustryNoticeJobs} from '../src/industry-notice-routes.mjs';
import {admin} from './helpers/calling-fixture.mjs';
const noticeReq=d=>new Request('https://app.example.invalid/v1/human/industry-notice-jobs',{method:'POST',headers:{Origin:'https://app.example.invalid','Content-Type':'application/json'},body:JSON.stringify({tenantId:tid,...d})});
test('expired unstarted reviews can be retired without a hold or provider access',async()=>{
 const f=fixture();try{
  await seed(f);
  const result=await recoverNoticeJob(f.env,{tenantId:tid,jobId:id,now:now+3600001,fetcher:async()=>assert.fail('expired review must not call provider')});
  assert.equal(result.state,'revoked');
  assert.equal(f.r.db.prepare('SELECT state FROM industry_notice_jobs WHERE id=?').get(id).state,'revoked');
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds WHERE job_id=?').get(id).n,0);
 }finally{f.close()}
});
test('provider authorization is checked against the supplied exact review reference before snapshot lookup',async()=>{
 const f=fixture();try{
  configureScriptedCampaign(f);
  f.env.AR3D_NOTICE_CARRIER_APPROVAL_REFERENCE='provider-reviewed';
  const body={action:'review',snapshotId:snapshot,leadIds:[lead],dndReference:'dnd-ref',providerReference:'provider-reviewed',privateSpeechReference:null,deliveryMode:'general',reviewExpiresAt:now+3600000,confirmReviewedRecipients:true};
  const response=await handleIndustryNoticeJobs(noticeReq(body),f.env,admin,{now});
  assert.equal(response.status,409);
  assert.equal((await response.json()).error,'reviewed_current_announcement_snapshot_required');
  const denied=await handleIndustryNoticeJobs(noticeReq({...body,providerReference:'wrong-provider-reference'}),f.env,admin,{now});
  assert.equal(denied.status,409);
  assert.equal((await denied.json()).error,'notice_provider_or_private_setup_required');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_notice_jobs').get().n,0);
 }finally{f.close()}
});

import {handleIndustryAgentRequest} from '../src/industry-agent-routes.mjs';
import {handleIndustryFlowSnapshots} from '../src/industry-flow-snapshots.mjs';
import {defaultIndustryAgentDraft} from '../src/industry-template-catalog.mjs';
test('real review and release APIs atomically authorize all 50 reviewed recipients without reserving credits',async()=>{
 const f=fixture();try{
  configureScriptedCampaign(f);
  Object.assign(f.env,{AR3D_AUTO_CDR_SETTLEMENT:'approved',AR3D_NOTICE_CARRIER_APPROVAL_REFERENCE:'provider-reviewed'});
  const token='b'.repeat(64),actor={id:'client',globalRole:'user',token_hash:token};
  f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(token,actor.id,at,now+86400000);
  const post=(path,body)=>new Request('https://app.example.invalid/v1/human/'+path,{method:'POST',headers:{Origin:'https://app.example.invalid','Content-Type':'application/json'},body:JSON.stringify({tenantId:tid,...body})});
  const config={...defaultIndustryAgentDraft('finance_due_notice_v1'),language:'en'};
  const created=await handleIndustryAgentRequest(post('ai-flows',{config}),f.env,actor,{now});assert.equal(created.status,201,await created.clone().text());
  const flowId=(await created.json()).draft.id;
  const frozen=await handleIndustryFlowSnapshots(post('ai-flow-snapshots',{flowId,baseRevision:1}),f.env,actor,{now});assert.equal(frozen.status,201,await frozen.clone().text());
  const snapshotId=(await frozen.json()).snapshot.id;
  const reviewed=await handleIndustryFlowSnapshots(post('ai-flow-snapshots/'+snapshotId+'/review',{decision:'simulation_reviewed',reason:'Synthetic independent review',acknowledgeSimulationOnly:true}),f.env,admin,{now});assert.ok(reviewed.ok,await reviewed.clone().text());
  const leadIds=[lead];
  for(let i=2;i<=50;i++){
   const next=crypto.randomUUID();leadIds.push(next);
   f.r.db.prepare("INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,created_at,updated_at) VALUES(?,?,?,?,'excel',?,?)").run(tid,next,'Synthetic recipient '+i,'+919000000'+String(i).padStart(3,'0'),at,at);
  }
  for(const leadId of leadIds){const row=f.r.db.prepare('SELECT mobile_e164 FROM leads WHERE tenant_id=? AND id=?').get(tid,leadId);seedConsent(f,leadId,row.mobile_e164,'finance_due_notice_v1','notice-consent-'+leadId)}
  const review={action:'review',snapshotId,leadIds,dndReference:'synthetic-DND-reference',providerReference:'provider-reviewed',privateSpeechReference:null,deliveryMode:'general',reviewExpiresAt:now+3600000,confirmReviewedRecipients:true};
  const result=await handleIndustryNoticeJobs(noticeReq(review),f.env,admin,{now});assert.equal(result.status,201,await result.clone().text());
  const ids=(await result.json()).jobIds;assert.equal(ids.length,50);
  const start={action:'start',jobIds:ids,confirmDialing:true};
  const wrong=await handleIndustryNoticeJobs(noticeReq({...start,jobIds:[...ids.slice(0,49),crypto.randomUUID()]}),f.env,actor,{now:now+1000});assert.equal(wrong.status,409);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM industry_notice_jobs WHERE state='reviewed'").get().n,50);
  const released=await handleIndustryNoticeJobs(noticeReq(start),f.env,actor,{now:now+2000});assert.equal(released.status,202,await released.clone().text());
  const body=await released.json();assert.equal(body.authorized,50);assert.equal(body.callsStarted,0);assert.equal(body.maxReservedSeconds,4500);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM industry_notice_jobs WHERE state='authorized' AND actor_id='client'").get().n,50);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
  assert.equal((await handleIndustryNoticeJobs(noticeReq(start),f.env,actor,{now:now+3000})).status,409);
 }finally{f.close()}
});
