import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,cid,lead,admin,client,now,until,route,configureScriptedCampaign,accepted,at,setup} from './helpers/calling-fixture.mjs';
import {approvedCampaignPhone} from '../src/scripted-phone-pilot.mjs';
import {tickScriptedTenant} from '../src/scripted-campaign-dispatch.mjs';

// Client declarations remain intake metadata only. They never replace an
// independently verified purpose-specific consent record at the final dial gate.
test('client-declared consent mode is rejected and legacy declarations cannot start a campaign',async()=>{
 const f=fixture();
 try{
  configureScriptedCampaign(f);
  const invalid=await route(f,'policy',{tenantId:tid,enabled:true,approvalReference:'provider-approval-ref',
   expiresAt:until,maxSeconds:180,consentMode:'client_declared'},admin);
  assert.equal(invalid.status,400);
  const saved=await route(f,'policy',{tenantId:tid,enabled:true,approvalReference:'provider-approval-ref',
   expiresAt:until,maxSeconds:180,consentMode:'reviewed'},admin);
  assert.equal(saved.status,200,await saved.text());
  assert.equal((await (await route(f,'policy',{tenantId:tid},admin,'GET')).json()).consentMode,'reviewed');
  // Simulate a tenant carrying the legacy value from an earlier deployment.
  f.c.db.prepare("UPDATE calling_company_settings SET consent_mode='client_declared' WHERE tenant_id=?").run(tid);
  const start=await route(f,'runs',{tenantId:tid,campaignId:cid,action:'start',
   consent:{source:'website_enquiry',confirmed:true}});
  assert.equal(start.status,409);
  assert.equal((await start.json()).error,'independent_consent_verification_required');
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_clearances').get().n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_runs').get().n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,0);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM crm_audit_events WHERE action='calling.consent_declared'").get().n,0);
  const policy=()=>f.r.db.prepare('SELECT * FROM calling_policies WHERE tenant_id=?').get(tid);
  const before=policy();
  assert.equal((await route(f,'reviewed-consent',{tenantId:tid},client)).status,403);
  assert.equal((await route(f,'reviewed-consent',{tenantId:tid,enabled:true},admin)).status,400);
  for(let attempt=0;attempt<2;attempt++)assert.equal((await route(f,'reviewed-consent',{tenantId:tid},admin)).status,200);
  assert.equal((await (await route(f,'policy',{tenantId:tid},admin,'GET')).json()).consentMode,'reviewed');
  assert.deepEqual(policy(),before);
  assert.equal(f.c.db.prepare("SELECT COUNT(*) AS n FROM tenant_audit_events WHERE tenant_id=? AND action='calling.consent_mode_reviewed'").get(tid).n,1);
  for(const table of ['calling_clearances','calling_runs','calling_jobs'])
   assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n,0);
 }finally{f.close()}
});

test('legacy queued client-declared clearance is skipped before funding or carrier submission',async()=>{
 const f=fixture();
 try{
  await setup(f);
  f.r.db.prepare("UPDATE calling_clearances SET consent_reference='client-declared:website_enquiry:legacy' WHERE tenant_id=? AND lead_id=?").run(tid,lead);
  const config=await approvedCampaignPhone(f.env);let posts=0;
  const result=await tickScriptedTenant(f.env,f.r.wrap,tid,config,{now:now+1000,apiFetch:async()=>{posts++;return accepted()}});
  assert.equal(result.state,'idle_or_clearance_required');
  assert.equal(posts,0);
  assert.equal(f.r.db.prepare('SELECT state FROM calling_jobs WHERE tenant_id=? AND lead_id=?').get(tid,lead).state,'queued');
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
 }finally{f.close()}
});

test('reviewed mode keeps per-customer Super Admin clearance; declaration is ignored',async()=>{
 const f=fixture();
 try{
  configureScriptedCampaign(f);
  assert.equal((await route(f,'policy',{tenantId:tid,enabled:true,approvalReference:'provider-approval-ref',expiresAt:until,dailyLimit:10,maxSeconds:180},admin)).status,200);
  assert.equal((await (await route(f,'policy',{tenantId:tid},admin,'GET')).json()).consentMode,'reviewed');
  const r=await route(f,'runs',{tenantId:tid,campaignId:cid,action:'start',consent:{source:'referral',confirmed:true}});
  assert.equal(r.status,202,await r.text());
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_clearances').get().n,0);
  const config=await approvedCampaignPhone(f.env);
  assert.equal((await tickScriptedTenant(f.env,f.r.wrap,tid,config,{now:now+1000,apiFetch:()=>assert.fail('needs clearance')})).state,'idle_or_clearance_required');
 }finally{f.close()}
});

test('platform capacity is Super Admin only, bounded, and returned with live calls',async()=>{
 const f=fixture();
 try{
  configureScriptedCampaign(f);
  assert.equal((await route(f,'capacity',{},client,'GET')).status,403);
  assert.equal((await route(f,'capacity',{maxConcurrent:50,maxPerCompany:5},client)).status,403);
  let d=await (await route(f,'capacity',{},admin,'GET')).json();
  assert.equal(d.maxConcurrent,8);assert.equal(d.saved,false);assert.equal(d.liveCalls,0);
  assert.equal((await route(f,'capacity',{maxConcurrent:0,maxPerCompany:5},admin)).status,400);
  assert.equal((await route(f,'capacity',{maxConcurrent:3000,maxPerCompany:5},admin)).status,400);
  assert.equal((await route(f,'capacity',{maxConcurrent:50,maxPerCompany:5,extra:1},admin)).status,400);
  d=await (await route(f,'capacity',{maxConcurrent:300,maxPerCompany:20},admin)).json();
  assert.deepEqual([d.maxConcurrent,d.maxPerCompany,d.saved],[300,20,true]);
  // Per-company limit can never exceed the platform limit.
  d=await (await route(f,'capacity',{maxConcurrent:10,maxPerCompany:40},admin)).json();
  assert.equal(d.maxPerCompany,10);
 }finally{f.close()}
});
