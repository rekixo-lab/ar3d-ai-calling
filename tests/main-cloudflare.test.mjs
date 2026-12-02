import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  REQUIRED_HANDOFF_ATTEMPT_TRIGGERS, checkHandoffAttemptTriggers, REQUIRED_HANDOFF_ROUTE_TRIGGERS, checkHandoffRouteTriggers, REQUIRED_GST_IRP_TRIGGERS, checkGstIrpTriggers, REQUIRED_EXTERNAL_CRM_TRIGGERS, checkExternalCrmTriggers, REQUIRED_SEMANTIC_CLAIM_TRIGGERS, checkSemanticClaimTriggers, REQUIRED_CHARGEBACK_ADJUSTMENT_TRIGGERS, checkChargebackAdjustmentTriggers, REQUIRED_BILLING_RECONCILE_TRIGGERS, checkBillingReconcileTriggers, REQUIRED_GST_DOCUMENT_TRIGGERS, checkGstDocumentTriggers, REQUIRED_RAZORPAY_SUBSCRIPTION_TRIGGERS, checkRazorpaySubscriptionTriggers, REQUIRED_RAZORPAY_MONTHLY_PLAN_TRIGGERS, checkRazorpayMonthlyPlanTriggers, REQUIRED_RAZORPAY_ADJUSTMENT_TRIGGERS, checkRazorpayAdjustmentTriggers, REQUIRED_CREDIT_PACKAGE_TRIGGERS, checkCreditPackageTriggers, REQUIRED_RAZORPAY_TRIGGERS, checkRazorpayTriggers, REQUIRED_TOPUP_TRIGGERS, checkTopupTriggers, REQUIRED_BEHAVIOR_FOLLOWUP_TRIGGERS, checkBehaviorFollowupTriggers, REQUIRED_BEHAVIOR_CALL_JOB_TRIGGERS, checkBehaviorCallJobTriggers, REQUIRED_AI_BEHAVIOR_VOICE_TRIGGERS, checkAiBehaviorVoiceTriggers, REQUIRED_AI_BEHAVIOR_TRIGGERS, checkAiBehaviorTriggers, REQUIRED_COLUMNS, REQUIRED_TABLES, REQUIRED_SAFETY_TRIGGERS, REQUIRED_GLOBAL_SUPPRESSION_TRIGGERS, checkGlobalSuppressionTriggers, INDUSTRY_SNAPSHOT_TABLES, REQUIRED_INDUSTRY_SNAPSHOT_TRIGGERS, checkIndustrySnapshotTriggers, REQUIRED_INDUSTRY_LAUNCH_TRIGGERS, checkIndustryLaunchTriggers, REQUIRED_DISPATCH_PAUSE_TRIGGERS, checkDispatchPauseTriggers, REQUIRED_SCHOOL_AUDIO_TRIGGERS, checkSchoolAudioTriggers, INDUSTRY_CAMPAIGN_TABLES, REQUIRED_INDUSTRY_CAMPAIGN_TRIGGERS, checkIndustryCampaignTriggers, REQUIRED_INDUSTRY_JOB_TRIGGERS, checkIndustryJobTriggers, REQUIRED_INDUSTRY_ADMISSION_TRIGGERS, checkIndustryAdmissionTriggers, REQUIRED_INDUSTRY_CDR_TRIGGERS, checkIndustryCdrTriggers, REQUIRED_INDUSTRY_TERMINAL_TRIGGERS, checkIndustryTerminalTriggers, REQUIRED_INDUSTRY_DISPATCH_TRIGGERS, checkIndustryDispatchTriggers, REQUIRED_NOTICE_JOB_TRIGGERS, checkNoticeJobTriggers, REQUIRED_MINUTE_LEDGER_TRIGGERS, REQUIRED_HOLD_TRIGGERS, REQUIRED_PROVIDER_JOURNAL_TRIGGERS, REQUIRED_PURCHASE_TRIGGERS, REQUIRED_PROVIDER_SAFETY_TRIGGERS, REQUIRED_PROVIDER_RESERVE_TRIGGERS, REQUIRED_PROVIDER_RECONCILE_TRIGGERS, REQUIRED_FUNDING_SETTINGS_TRIGGERS, REQUIRED_MANUAL_BALANCE_TRIGGERS, checkManualBalanceTriggers, checkFundingSettingsTriggers, checkProviderReconcileTriggers, checkProviderReserveTriggers, checkProviderSafetyTriggers, checkPurchaseTriggers, checkProviderJournalTriggers, checkHoldTriggers, checkMinuteLedgerTriggers, getCredentials, makeMainConfig, configuredPrivateServices, checkTables, checkColumns, checkSafetyTriggers, inspectCloudflare, verifiedSchemaState,
} from '../scripts/main-cloudflare.mjs';

test('new CDR cost observation is additive only and guarded by exact Calling CRM state',async()=>{
 const missing=['verified_provider_call_costs'];
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>!missing.includes(x));
 const prior=REQUIRED_TABLES.CRM_DB.filter(x=>!['lead_staff_assignments',...missing].includes(x));
 const controls=REQUIRED_TABLES.CONTROL_DB.filter(x=>!['tenant_credit_budgets','tenant_credit_audit'].includes(x));
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_cdr_upgrade');
 assert.equal(checkTables(prior,'CRM_DB','preflight'),'crm_staff_cdr_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_cdr_upgrade'}),'crm_cdr_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_staff_cdr_upgrade'}),'crm_staff_cdr_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_credit_upgrade',CRM_DB:'crm_cdr_upgrade'}),'credit_cdr_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_credit_upgrade',CRM_DB:'crm_staff_cdr_upgrade'}),'credit_staff_cdr_upgrade');
 assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(prior.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(controls.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 const inspection=await inspectCloudflare({
  credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:prior})
 });
 assert.equal(inspection.modes.CRM_DB,'crm_staff_cdr_upgrade');
 assert.equal(inspection.modes.CONTROL_DB,'ready');
 await assert.rejects(inspectCloudflare({
  credentials:getCredentials(env),mode:'ready',template,
  apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:prior})
 }),/missing tables/);
 assert.throws(()=>checkColumns(['tenant_id','job_id'],'CRM_DB','verified_provider_call_costs'),/missing columns/);
});

test('isolated credit wallet + staff CRM additions have exact fail-closed main deploy states',async()=>{
 const missingControl=['tenant_credit_budgets','tenant_credit_audit'];
 const oldControl=REQUIRED_TABLES.CONTROL_DB.filter(name=>!missingControl.includes(name));
 const oldCrm=REQUIRED_TABLES.CRM_DB.filter(name=>name!=='lead_staff_assignments');
 assert.equal(checkTables(oldControl,'CONTROL_DB','preflight'),'control_credit_upgrade');
 assert.equal(checkTables(oldCrm,'CRM_DB','preflight'),'crm_staff_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_credit_upgrade',CRM_DB:'crm_staff_upgrade'}),'credit_staff_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_credit_upgrade',CRM_DB:'ready'}),'control_credit_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_staff_upgrade'}),'crm_staff_upgrade');
 assert.throws(()=>checkTables(oldControl,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(oldCrm,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(oldControl.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(oldCrm.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 const state=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm})});
 assert.equal(state.modes.CONTROL_DB,'control_credit_upgrade');
 assert.equal(state.modes.CRM_DB,'crm_staff_upgrade');
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm})}),/missing tables/);
});

test('Calling Control company change queue is a single additive isolated migration',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='company_change_requests');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_company_change_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_company_change_upgrade',CRM_DB:'ready'}),'control_company_change_upgrade');
 assert.throws(()=>checkTables(old.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 const state=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(state.modes.CONTROL_DB,'control_company_change_upgrade');
});
test('client account migration accepts only exact complete prior Calling Control schema',async()=>{
  const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='client_account_contacts');
  assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_client_accounts_upgrade');
  assert.throws(()=>checkTables(old.filter(x=>x!=='human_invitations'),'CONTROL_DB','preflight'),/partial schema/);
  assert.equal(verifiedSchemaState({CONTROL_DB:'control_client_accounts_upgrade',CRM_DB:'ready'}),'control_client_accounts_upgrade');
  const checked=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
    apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
  assert.equal(checked.modes.CONTROL_DB,'control_client_accounts_upgrade');
});
test('conversation script upgrade only accepts the complete previous control schema',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(t=>!t.startsWith('calling_script_'));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_script_upgrade');
 assert.throws(()=>checkTables(old.filter(t=>t!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables([...old,'calling_script_versions'],'CONTROL_DB','preflight'),/partial schema/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_script_upgrade',CRM_DB:'ready'}),'control_script_upgrade');
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(inspected.modes.CONTROL_DB,'control_script_upgrade');
});

const env = {
  CLOUDFLARE_API_TOKEN: 'top-secret-api-token-placeholder-1234',
  AR3D_PLIVO_CALLER_NUMBER: '+918012345678',
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
  CONTROL_DB_ID: '11111111-1111-4111-8111-111111111111',
  CRM_DB_ID: '22222222-2222-4222-8222-222222222222',
};
const template = {
  name:'ar3d-ai-calling', main:'./src/index.mjs', workers_dev:false,
  vars:{AR3D_PLIVO_CALLER_NUMBER:'+918012345678',AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED:'enabled'},
  routes:[{pattern:'aicalling.ar3dstudio.in',custom_domain:true}],
  triggers:{crons:['* * * * *']},
  queues:{producers:[{binding:'WHATSAPP_TICKS',queue:'ar3d-calling-whatsapp'},{binding:'BEHAVIOR_TICKS',queue:'ar3d-calling-behavior'}],
    consumers:[{queue:'ar3d-calling-whatsapp',max_batch_size:1,max_batch_timeout:1,max_retries:2,max_concurrency:1,retry_delay:60},{queue:'ar3d-calling-behavior',max_batch_size:1,max_batch_timeout:1,max_retries:2,max_concurrency:4,retry_delay:60}]},
  d1_databases:[
    {binding:'CONTROL_DB',database_name:'ar3d-calling-control',database_id:'PLACEHOLDER'},
    {binding:'CRM_DB',database_name:'ar3d-calling-shared-crm',database_id:'PLACEHOLDER'},
  ],
  r2_buckets:[{binding:'RECORDINGS',bucket_name:'ar3d-calling-recordings'}],
};

test('validates account and two independent D1 IDs', () => {
  const credentials = getCredentials(env);
  assert.equal(credentials.account, 'a'.repeat(32));
  assert.throws(() => getCredentials({...env, CLOUDFLARE_ACCOUNT_ID:env.CONTROL_DB_ID}), /invalid/);
  assert.throws(() => getCredentials({...env, CRM_DB_ID:env.CONTROL_DB_ID}), /invalid/);

});
test('config binds only main Calling resources and exact approved custom domain', () => {
  const config = makeMainConfig(template,getCredentials(env));
  assert.throws(()=>makeMainConfig(template,getCredentials(env),'+919876543210'),/Unsafe/);
  assert.throws(()=>makeMainConfig(template,getCredentials(env),''),/Unsafe/);
  assert.equal(config.name,'ar3d-ai-calling');
  assert.equal(config.workers_dev,true);
  assert.equal(config.d1_databases[0].database_id, env.CONTROL_DB_ID);
  assert.equal(config.r2_buckets[0].bucket_name,'ar3d-calling-recordings');
  assert.deepEqual(config.routes,[{pattern:'aicalling.ar3dstudio.in',custom_domain:true}]);
  assert.deepEqual(config.triggers,{crons:['* * * * *']});
  assert.deepEqual(config.vars,{AR3D_PLIVO_CALLER_NUMBER:'+918012345678',AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED:'enabled'});
  assert.equal(config.vars.AR3D_SCRIPTED_CAMPAIGNS_ENABLED,undefined);
});
test('rejects existing production Cloudflare routes and wrong database/bucket names', () => {
  assert.throws(() => makeMainConfig({...template,routes:[{pattern:'admin.rekixo.com/*'}]},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,routes:[{pattern:'aicalling.ar3dstudio.in',custom_domain:false}]},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,routes:[{pattern:'aicalling.ar3dstudio.in',custom_domain:true},{pattern:'rekixo.com',custom_domain:true}]},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,routes:[{pattern:'aicalling.ar3dstudio.in',custom_domain:true,zone_name:'ar3dstudio.in'}]},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,routes:[]},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,vars:{AR3D_PLIVO_CALLER_NUMBER:'+912269833332'}},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,vars:{...template.vars,AR3D_SCRIPTED_CAMPAIGNS_ENABLED:'enabled'}},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,vars:{}},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,vars:{...template.vars,AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED:'disabled'}},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,vars:{AR3D_PLIVO_CALLER_NUMBER:'+918012345678'}},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,triggers:{crons:['0 */6 * * *']}},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,triggers:{crons:['0 */6 * * *','* * * * *','*/2 * * * *']}},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,triggers:{crons:['* * * * *'],queues:['other']}},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,triggers:undefined},getCredentials(env)), /Unsafe/);
  assert.throws(() => makeMainConfig({...template,d1_databases:[{...template.d1_databases[0],database_name:'tiyansh-production'},template.d1_databases[1]]},getCredentials(env)), /Unexpected/);
  assert.throws(() => makeMainConfig({...template,r2_buckets:[{binding:'RECORDINGS',bucket_name:'rekixo-3d-assets'}]},getCredentials(env)), /Wrong/);
});
test('fresh initialization refuses partially initialized tables', () => {
  assert.equal(checkTables([], 'CRM_DB','fresh'), 'fresh');
  assert.throws(() => checkTables(['leads'],'CRM_DB','fresh'), /not empty/);
});

test('first-party consent and global DND upgrades are explicit additive production states',()=>{
 const control=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='global_call_suppressions');
 const crm=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='lead_consent_claims');
 assert.equal(checkTables(control,'CONTROL_DB','preflight'),'control_global_suppressions_upgrade');
 assert.equal(checkTables(crm,'CRM_DB','preflight'),'crm_first_party_consent_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_global_suppressions_upgrade',CRM_DB:'crm_first_party_consent_upgrade'}),'first_party_calling_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_first_party_consent_upgrade'}),'crm_first_party_consent_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_global_suppressions_upgrade',CRM_DB:'ready'}),'control_global_suppressions_upgrade');
 checkGlobalSuppressionTriggers(mockTriggers.filter(row=>row.name.startsWith('trg_global_call_suppressions_')));
 assert.throws(()=>checkGlobalSuppressionTriggers([]),/trigger missing or invalid/);
});

test('combined recent production upgrades include first-party consent and global DND migrations',async()=>{
 const oldControl=REQUIRED_TABLES.CONTROL_DB.filter(x=>!['ai_handoff_routes','global_call_suppressions'].includes(x));
 const oldCrm=REQUIRED_TABLES.CRM_DB.filter(x=>!['ai_handoff_attempts','lead_consent_claims'].includes(x));
 assert.equal(checkTables(oldControl,'CONTROL_DB','preflight'),'control_recent_release_upgrade');
 assert.equal(checkTables(oldCrm,'CRM_DB','preflight'),'crm_recent_release_upgrade');
 assert.equal(verifiedSchemaState({
  CONTROL_DB:'control_recent_release_upgrade',CRM_DB:'crm_recent_release_upgrade'
 }),'recent_release_upgrade');
 const inspection=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm,
   leadColumns:['tenant_id','consent_status','dnd_status','interest_status','followup_at','customer_segment','plot_size_preference','visit_date_preference'],
   leadOptOutColumns:REQUIRED_COLUMNS.CRM_DB.lead_opt_out_events.filter(x=>x!=='captured_at')})});
 assert.deepEqual(inspection.modes,{
  CONTROL_DB:'control_recent_release_upgrade',CRM_DB:'crm_recent_release_upgrade'
 });
 assert.ok(inspection.pendingRelease.includes('global_suppressions'));
 assert.ok(inspection.pendingRelease.includes('first_party_consent'));
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 assert.ok(workflow.includes("steps.schema.outputs.needs_first_party_consent == 'true'"));
 assert.ok(workflow.includes('migrations/crm/0037_first_party_consent_claims.sql'));
 assert.ok(workflow.includes("steps.schema.outputs.needs_global_suppressions == 'true'"));
 assert.ok(workflow.includes('migrations/control/0059_global_call_suppressions.sql'));
});

test('preflight only allows fully fresh or ready schema', () => {
  assert.equal(checkTables([], 'CONTROL_DB','preflight'), 'fresh');
  assert.equal(checkTables(REQUIRED_TABLES.CONTROL_DB,'CONTROL_DB','preflight'), 'ready');
  assert.throws(() => checkTables(['tenants'], 'CONTROL_DB','preflight'), /partial schema/);
});
test('ready requires every required migration table', () => {
  assert.throws(() => checkTables(['leads'], 'CRM_DB','ready'), /missing tables/);
  assert.equal(checkTables(REQUIRED_TABLES.CRM_DB,'CRM_DB','ready'), 'ready');
  assert.throws(() => checkColumns(['tenant_id','consent_status'],'CRM_DB','leads'), /missing columns/);
});

const mockTriggers=Object.entries({...REQUIRED_HANDOFF_ATTEMPT_TRIGGERS,...REQUIRED_HANDOFF_ROUTE_TRIGGERS,...REQUIRED_GST_IRP_TRIGGERS,...REQUIRED_SEMANTIC_CLAIM_TRIGGERS,...REQUIRED_CHARGEBACK_ADJUSTMENT_TRIGGERS,...REQUIRED_BILLING_RECONCILE_TRIGGERS,...REQUIRED_GST_DOCUMENT_TRIGGERS,...REQUIRED_RAZORPAY_SUBSCRIPTION_TRIGGERS,...REQUIRED_RAZORPAY_MONTHLY_PLAN_TRIGGERS,...REQUIRED_RAZORPAY_ADJUSTMENT_TRIGGERS,...REQUIRED_CREDIT_PACKAGE_TRIGGERS,...REQUIRED_RAZORPAY_TRIGGERS,...REQUIRED_TOPUP_TRIGGERS,...REQUIRED_SAFETY_TRIGGERS,...REQUIRED_AI_BEHAVIOR_TRIGGERS,...REQUIRED_AI_BEHAVIOR_VOICE_TRIGGERS,...REQUIRED_INDUSTRY_SNAPSHOT_TRIGGERS,...REQUIRED_INDUSTRY_LAUNCH_TRIGGERS,...REQUIRED_DISPATCH_PAUSE_TRIGGERS,...REQUIRED_SCHOOL_AUDIO_TRIGGERS,...REQUIRED_INDUSTRY_CAMPAIGN_TRIGGERS,...REQUIRED_INDUSTRY_JOB_TRIGGERS,...REQUIRED_INDUSTRY_ADMISSION_TRIGGERS,...REQUIRED_INDUSTRY_CDR_TRIGGERS,...REQUIRED_INDUSTRY_TERMINAL_TRIGGERS,...REQUIRED_INDUSTRY_DISPATCH_TRIGGERS,...REQUIRED_NOTICE_JOB_TRIGGERS,...REQUIRED_BEHAVIOR_CALL_JOB_TRIGGERS,...REQUIRED_BEHAVIOR_FOLLOWUP_TRIGGERS,...REQUIRED_MINUTE_LEDGER_TRIGGERS,...REQUIRED_HOLD_TRIGGERS,...REQUIRED_PROVIDER_JOURNAL_TRIGGERS,...REQUIRED_PURCHASE_TRIGGERS,...REQUIRED_PROVIDER_SAFETY_TRIGGERS,...REQUIRED_PROVIDER_RESERVE_TRIGGERS,...REQUIRED_PROVIDER_RECONCILE_TRIGGERS,...REQUIRED_FUNDING_SETTINGS_TRIGGERS,...REQUIRED_MANUAL_BALANCE_TRIGGERS,...REQUIRED_EXTERNAL_CRM_TRIGGERS,...REQUIRED_GLOBAL_SUPPRESSION_TRIGGERS}).map(([name,parts])=>
  ({name,sql:'CREATE TRIGGER '+name+' '+parts.join(' ')+(name==='trg_razorpay_purchase_guard'?' razorpay_subscription_charges c':name==='trg_razorpay_refund_recovery_update'?' razorpay_chargeback_recoveries c razorpay_chargeback_adjustments a':'')+' BEGIN SELECT RAISE(ABORT, "deny"); END'}));
function cloudflareMock({ controlTables=[],crmTables=[],controlName='ar3d-calling-control',crmName='ar3d-calling-shared-crm',leadColumns=['tenant_id','consent_status','dnd_status','interest_status','followup_at','customer_segment','plot_size_preference','visit_date_preference','lead_source_detail','lead_source_reference','enquiry_at'],leadOptOutColumns=REQUIRED_COLUMNS.CRM_DB.lead_opt_out_events,bucketName='ar3d-calling-recordings',triggers=mockTriggers }={}) {
  return async (url,opts) => {
    const control=url.includes(env.CONTROL_DB_ID);
    const tableNames=control?controlTables:crmTables;
    let result;
    if(url.includes('/r2/buckets/')) result={name:bucketName};
    else if(!url.endsWith('/query')) result = { name: control ? controlName : crmName };
    else {
      const sql=JSON.parse(opts.body).sql;
      let rows;
      if(sql.includes("type='trigger'")) rows=sql.includes('trg_minute_ledger_')?triggers.filter(x=>x.name.startsWith('trg_minute_ledger_')):triggers;
      else if(sql.includes('sqlite_master')) rows=tableNames.map(name=>({name}));
      else if(sql.includes('PRAGMA')) {
        const table=sql.match(/PRAGMA table_info\(([^)]+)\)/)?.[1];
        if(['ai_handoff_routes','ai_handoff_attempts','external_crm_connectors','external_crm_sync_settings','external_crm_outbox','global_call_suppressions','lead_consent_claims'].includes(table)&&!tableNames.includes(table)) rows=[];
      else if(['whatsapp_connections','whatsapp_webhook_batches','whatsapp_dispatch_ticks','tenant_industry_profiles','ai_flow_definitions','ai_flow_snapshots','ai_flow_preview_reviews','ai_behavior_versions','ai_behavior_reviews','ai_behavior_audio_assets','industry_launch_requests','calling_dispatch_pause_events','school_audio_preparations','whatsapp_platform','industry_campaigns','industry_campaign_candidates','industry_recipient_reviews','industry_call_jobs','industry_funded_admissions','verified_industry_call_costs','industry_terminal_closures','industry_dispatch_releases','industry_notice_jobs','ai_behavior_call_jobs','ai_behavior_followups','properties','property_assets','campaign_property_settings','campaign_properties','property_media_shares','whatsapp_rules','whatsapp_permissions','whatsapp_threads','whatsapp_messages','whatsapp_inbound_messages','whatsapp_event_receipts','ai_handoff_routes','ai_handoff_attempts','external_crm_connectors','external_crm_sync_settings','external_crm_outbox','global_call_suppressions','lead_consent_claims'].includes(table))
          rows=REQUIRED_COLUMNS[control?'CONTROL_DB':'CRM_DB'][table].map(name=>({name}));
        else if(sql.includes('provider_balance_snapshots')) rows=REQUIRED_COLUMNS.CONTROL_DB.provider_balance_snapshots.map(name=>({name}));
        else if(sql.includes('provider_balance_covered_calls')) rows=REQUIRED_COLUMNS.CONTROL_DB.provider_balance_covered_calls.map(name=>({name}));
        else if(sql.includes('provider_manual_funding_control')) rows=REQUIRED_COLUMNS.CONTROL_DB.provider_manual_funding_control.map(name=>({name}));
        else if(sql.includes('calling_funding_settings')) rows=REQUIRED_COLUMNS.CONTROL_DB.calling_funding_settings.map(name=>({name}));
        else if(sql.includes('calling_dispatch_settings')) rows=REQUIRED_COLUMNS.CONTROL_DB.calling_dispatch_settings.map(name=>({name}));
        else if(sql.includes('calling_company_settings')) rows=REQUIRED_COLUMNS.CONTROL_DB.calling_company_settings.map(name=>({name}));
        else if(sql.includes('calling_capacity_signals')) rows=REQUIRED_COLUMNS.CONTROL_DB.calling_capacity_signals.map(name=>({name}));
        else if(sql.includes('leads')) rows=leadColumns.map(name=>({name}));
        else if(sql.includes('conversation_simulations')) rows=['tenant_id','state_json','expires_at'].map(name=>({name}));
        else if(sql.includes('tenants')) rows=['id','plan_code','storage_mode','suspended_from_status'].map(name=>({name}));
        else if(sql.includes('human_users')) rows=['id','global_role','password_hash'].map(name=>({name}));
        else if(sql.includes('human_mfa_settings')) rows=['user_id','recovery_generation_id','enabled_at'].map(name=>({name}));
        else if(sql.includes('human_mfa_recovery_codes')) rows=['user_id','code_hash','used_at'].map(name=>({name}));
        else if(sql.includes('provider_event_inbox')) rows=['tenant_id','provider','event_id','status'].map(name=>({name}));
        else if(sql.includes('human_ip_login_limits')) rows=['ip_hash','attempt_count','blocked_until'].map(name=>({name}));
        else if(sql.includes('lead_opt_out_events')) rows=leadOptOutColumns.map(name=>({name}));
        else if(sql.includes('lead_consent_evidence')) rows=['tenant_id','lead_id','review_status','submitted_by'].map(name=>({name}));
        else if(sql.includes('call_campaign_drafts')) rows=['tenant_id','status','language_mode'].map(name=>({name}));
        else if(sql.includes('call_campaign_candidates')) rows=['tenant_id','campaign_id','lead_id'].map(name=>({name}));
        else if(sql.includes('scripted_call_results')) rows=REQUIRED_COLUMNS.CRM_DB.scripted_call_results.map(name=>({name}));
        else if(sql.includes('tenant_credit_budgets')) rows=REQUIRED_COLUMNS.CONTROL_DB.tenant_credit_budgets.map(name=>({name}));
        else if(sql.includes('tenant_credit_audit')) rows=REQUIRED_COLUMNS.CONTROL_DB.tenant_credit_audit.map(name=>({name}));
        else if(sql.includes('tenant_minute_ledger')) rows=REQUIRED_COLUMNS.CONTROL_DB.tenant_minute_ledger.map(name=>({name}));
        else if(sql.includes('provider_cost_reconciliations')) rows=REQUIRED_COLUMNS.CONTROL_DB.provider_cost_reconciliations.map(name=>({name}));
        else if(sql.includes('provider_cost_reservations')) rows=REQUIRED_COLUMNS.CONTROL_DB.provider_cost_reservations.map(name=>({name}));
        else if(sql.includes('provider_safety_events')) rows=REQUIRED_COLUMNS.CONTROL_DB.provider_safety_events.map(name=>({name}));
        else if(sql.includes('credit_packages')||sql.includes('credit_package_orders')) rows=REQUIRED_COLUMNS.CONTROL_DB[table].map(name=>({name}));
        else if(table==='credit_gst_irp_registrations') rows=REQUIRED_COLUMNS.CONTROL_DB[table].map(name=>({name}));
        else if(table==='ai_semantic_request_claims') rows=REQUIRED_COLUMNS.CONTROL_DB[table].map(name=>({name}));
        else if(table==='razorpay_chargeback_adjustments') rows=REQUIRED_COLUMNS.CONTROL_DB[table].map(name=>({name}));
        else if(['razorpay_reconcile_jobs','razorpay_subscription_adjustment_events','razorpay_chargeback_recoveries'].includes(table)) rows=REQUIRED_COLUMNS.CONTROL_DB[table].map(name=>({name}));
        else if(table==='credit_gst_documents') rows=REQUIRED_COLUMNS.CONTROL_DB[table].map(name=>({name}));
        else if(['razorpay_subscriptions','razorpay_subscription_charges','razorpay_refund_recoveries'].includes(table)) rows=REQUIRED_COLUMNS.CONTROL_DB[table].map(name=>({name}));
        else if(sql.includes('razorpay_monthly_plans')) rows=REQUIRED_COLUMNS.CONTROL_DB.razorpay_monthly_plans.map(name=>({name}));
        else if(sql.includes('razorpay_adjustment_events')) rows=REQUIRED_COLUMNS.CONTROL_DB.razorpay_adjustment_events.map(name=>({name}));
        else if(sql.includes('razorpay_topup_links')) rows=REQUIRED_COLUMNS.CONTROL_DB.razorpay_topup_links.map(name=>({name}));
        else if(sql.includes('tenant_credit_topups')) rows=REQUIRED_COLUMNS.CONTROL_DB.tenant_credit_topups.map(name=>({name}));
        else if(sql.includes('tenant_credit_purchases')) rows=REQUIRED_COLUMNS.CONTROL_DB.tenant_credit_purchases.map(name=>({name}));
        else if(sql.includes('provider_financial_journal')) rows=REQUIRED_COLUMNS.CONTROL_DB.provider_financial_journal.map(name=>({name}));
        else if(sql.includes('tenant_minute_holds')) rows=REQUIRED_COLUMNS.CONTROL_DB.tenant_minute_holds.map(name=>({name}));
        else if(sql.includes('lead_staff_assignments')) rows=REQUIRED_COLUMNS.CRM_DB.lead_staff_assignments.map(name=>({name}));
        else if(sql.includes('verified_provider_call_costs')) rows=REQUIRED_COLUMNS.CRM_DB.verified_provider_call_costs.map(name=>({name}));
        else if(sql.includes('call_intent_proposals')) rows=['tenant_id','id','campaign_id','lead_id','purpose','state','created_by','created_at'].map(name=>({name}));
        else if(sql.includes('company_profile_versions')) rows=REQUIRED_COLUMNS.CONTROL_DB.company_profile_versions.map(name=>({name}));
        else if(sql.includes('client_account_contacts')) rows=REQUIRED_COLUMNS.CONTROL_DB.client_account_contacts.map(name=>({name}));
        else if(sql.includes('company_change_requests')) rows=REQUIRED_COLUMNS.CONTROL_DB.company_change_requests.map(name=>({name}));
        else if(sql.includes('scripted_phone_pilots')) rows=REQUIRED_COLUMNS.CONTROL_DB.scripted_phone_pilots.map(name=>({name}));
        else if(sql.includes('shared_voice_gateway')) rows=REQUIRED_COLUMNS.CONTROL_DB.shared_voice_gateway.map(name=>({name}));
        else if(sql.includes('voice_call_routes')) rows=REQUIRED_COLUMNS.CONTROL_DB.voice_call_routes.map(name=>({name}));
        else if(sql.includes('calling_agent_')) {const t=sql.match(/PRAGMA table_info\(([^)]+)\)/)[1];rows=REQUIRED_COLUMNS.CONTROL_DB[t].map(name=>({name}));}
        else if(sql.includes('calling_script_')) {const t=sql.match(/PRAGMA table_info\(([^)]+)\)/)[1];rows=REQUIRED_COLUMNS.CONTROL_DB[t].map(name=>({name}));}
        else if(sql.includes('calling_')) {const t=sql.match(/PRAGMA table_info\(([^)]+)\)/)[1];rows=REQUIRED_COLUMNS.CRM_DB[t].map(name=>({name}));}
        else if(sql.includes('agents')) rows=['tenant_id','status','questions_json'].map(name=>({name}));
        else rows=['token_hash','expires_at'].map(name=>({name}));
      } else throw Error('Unexpected SQL');
      result = [{ success:true,results:rows }];
    }
    return {ok:true,json:async()=>({success:true,result})};
  };
}
test('preflight accepts new empty resources with correct Cloudflare identities', async () => {
  const r = await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock()});
  assert.deepEqual(r.modes,{CONTROL_DB:'fresh',CRM_DB:'fresh'});
});
test('identity mismatch blocks touching any resource', async () => {
  await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'fresh',template,apiFetch:cloudflareMock({controlName:'tiyansh-production'})}),/mismatch/);
});
test('production preflight accepts the isolated scripted phone upgrade with ready CRM', async () => {
  const controlTables=REQUIRED_TABLES.CONTROL_DB.filter(name=>name!=='scripted_phone_pilots');
  const check=(crmTables,mode='preflight')=>inspectCloudflare({
    credentials:getCredentials(env),mode,template,apiFetch:cloudflareMock({controlTables,crmTables})
  });
  const {modes}=await check(REQUIRED_TABLES.CRM_DB);
  assert.deepEqual(modes,{CONTROL_DB:'control_scripted_pilot_upgrade',CRM_DB:'ready'});
  assert.equal(verifiedSchemaState(modes),'control_scripted_pilot_upgrade');
  await assert.rejects(check([]),/mixed or invalid/);
  await assert.rejects(check(REQUIRED_TABLES.CRM_DB,'ready'),/scripted_phone_pilots/);
});

test('mixed empty/initialized state is not accepted without human inspection', async () => {
  await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB})}),/mixed/);
});
test('ready passes complete schema with expected lead columns', async () => {
  const r=await inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB})});
  assert.deepEqual(r.modes,{CONTROL_DB:'ready',CRM_DB:'ready'});
});
test('ready blocks missing lead workflow columns', async () => {
  await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB,leadColumns:['tenant_id','consent_status']})}),/missing columns/);
});


test('CRM trigger signature validation rejects missing or replaced calling safety triggers', () => {
  assert.doesNotThrow(()=>checkSafetyTriggers(mockTriggers));
  assert.throws(()=>checkSafetyTriggers(mockTriggers.filter(x=>x.name!=='trg_no_call_launch')),/trg_no_call_launch/);
  assert.throws(()=>checkSafetyTriggers(mockTriggers.map(x=>x.name==='trg_no_call_launch'?
    {...x,sql:'CREATE TRIGGER trg_no_call_launch BEFORE INSERT ON calls BEGIN SELECT 1; END'}:x)),/trg_no_call_launch/);
});
test('main deploy preflight refuses an incorrectly named or missing R2 bucket', async () => {
  await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
    apiFetch:cloudflareMock({bucketName:'some-other-AR3D-bucket'})}),/R2 bucket/);
});
test('ready schema refuses absent CRM safety triggers even when all tables exist', async () => {
  await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,
    apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,
      crmTables:REQUIRED_TABLES.CRM_DB,triggers:mockTriggers.filter(t=>t.name!==Object.keys(REQUIRED_SAFETY_TRIGGERS)[0])})}),/safety trigger/);
});
test('ready schema checks post-migration safety columns, not just original tables', async () => {
  assert.throws(()=>checkColumns(['tenant_id','status'],'CRM_DB','call_campaign_drafts'),/missing columns/);
  assert.throws(()=>checkColumns(['user_id'],'CONTROL_DB','human_mfa_recovery_codes'),/missing columns/);
   assert.throws(()=>checkColumns(['tenant_id','status'],'CRM_DB','call_intent_proposals'),/missing columns/);
});

test('ready deployment blocks missing tenant suspension state tracking', () => {
  assert.throws(()=>checkColumns(['id','plan_code','storage_mode'],'CONTROL_DB','tenants'),/missing columns/);
});

test('preflight refuses incomplete provider event inbox schema',()=>{
  assert.throws(()=>checkColumns(['tenant_id','provider'],'CONTROL_DB','provider_event_inbox'),/missing columns/);
});


test('unattended operations allow only both new-empty or both verified-ready schemas',()=>{
  assert.equal(verifiedSchemaState({CONTROL_DB:'fresh',CRM_DB:'fresh'}),'fresh');
  assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'ready'}),'ready');
  assert.throws(()=>verifiedSchemaState({CONTROL_DB:'fresh',CRM_DB:'ready'}),/mixed or invalid/);
  assert.throws(()=>verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'partial'}),/mixed or invalid/);
  assert.throws(()=>verifiedSchemaState({CONTROL_DB:'unsafe',CRM_DB:'unsafe'}),/mixed or invalid/);
});

test('historical carrier-only tables are ignored by the required active schema',()=>{
 const expanded=[...REQUIRED_TABLES.CONTROL_DB,'retired_carrier_receipts'];
 assert.equal(checkTables(expanded,'CONTROL_DB','preflight'),'ready');
 assert.equal(checkTables(expanded,'CONTROL_DB','ready'),'ready');
 assert.throws(()=>checkTables(REQUIRED_TABLES.CONTROL_DB.filter(t=>t!=='human_sessions'),
  'CONTROL_DB','preflight'),/partial schema/);
});
test('Calling CRM v10 upgrade permits exactly one missing blocked-proposal table',async()=>{
  const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='call_intent_proposals');
  assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_call_intent_upgrade');
  assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
  assert.throws(()=>checkTables(old.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
  assert.equal(verifiedSchemaState({
    CONTROL_DB:'ready',CRM_DB:'crm_call_intent_upgrade'
  }),'crm_call_intent_upgrade');
  const retained=mockTriggers.filter(x=>!x.name.startsWith('trg_call_intent_'));
  const checked=await inspectCloudflare({
    credentials:getCredentials(env),mode:'preflight',template,
    apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,
      crmTables:old,triggers:retained})
  });
  assert.deepEqual(checked.modes,{CONTROL_DB:'ready',CRM_DB:'crm_call_intent_upgrade'});
  await assert.rejects(inspectCloudflare({
    credentials:getCredentials(env),mode:'preflight',template,
    apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,
      crmTables:old,triggers:retained.filter(x=>x.name!=='trg_no_call_launch')})
  }),/safety trigger/);
  assert.throws(()=>checkColumns(['tenant_id','id'],'CRM_DB','call_intent_proposals'),
    /missing columns/);
  assert.throws(()=>verifiedSchemaState({
    CONTROL_DB:'unknown_upgrade',CRM_DB:'crm_call_intent_upgrade'
  }),/mixed or invalid/);
});
test('campaign dispatch upgrade requires exactly four missing tables on the complete v10 baseline',async()=>{
 const added=['calling_policies','calling_clearances','calling_runs','calling_jobs'];
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>!added.includes(x));
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_dispatch_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_dispatch_upgrade'}),'crm_dispatch_upgrade');
 assert.throws(()=>checkTables([...old,'calling_policies'],'CRM_DB','preflight'),/partial/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.equal(result.modes.CRM_DB,'crm_dispatch_upgrade');
});
test('company profile upgrade requires complete prior Control schema and preserves all existing columns',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='company_profile_versions');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_profile_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_profile_upgrade',CRM_DB:'ready'}),'control_profile_upgrade');
 assert.throws(()=>checkTables(old.filter(x=>x!=='human_users'),'CONTROL_DB','preflight'),/partial/);
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/missing tables/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_profile_upgrade');
});
test('agent publication upgrade requires exactly three missing tables on the complete profile baseline',async()=>{
 const added=['calling_agent_publications','shared_voice_gateway','voice_call_routes'];const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>!added.includes(x));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_publication_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_publication_upgrade',CRM_DB:'ready'}),'control_publication_upgrade');
 assert.throws(()=>checkTables(old.filter(x=>x!=='company_profile_versions'),'CONTROL_DB','preflight'),/partial/);
 assert.throws(()=>checkTables([...old,added[0]],'CONTROL_DB','preflight'),/partial/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});assert.equal(result.modes.CONTROL_DB,'control_publication_upgrade');
});

test('production preflight accepts the exact scripted results CRM upgrade', async () => {
  const crmTables=REQUIRED_TABLES.CRM_DB.filter(name=>name!=='scripted_call_results');
  const {modes}=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
    apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables})});
  assert.equal(verifiedSchemaState(modes),'crm_scripted_results_upgrade');
  assert.throws(()=>checkTables(crmTables,'CRM_DB','ready'),/scripted_call_results/);
});

test('minute ledger upgrade requires exact prior schema and ready CRM',()=>{const old=REQUIRED_TABLES.CONTROL_DB.filter(t=>t!=='tenant_minute_ledger');assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_minute_ledger_upgrade');assert.equal(verifiedSchemaState({CONTROL_DB:'control_minute_ledger_upgrade',CRM_DB:'ready'}),'control_minute_ledger_upgrade');assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/tenant_minute_ledger/);assert.throws(()=>checkTables(old.filter(t=>t!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/)});

test('minute ledger triggers required on complete schema',()=>{const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_MINUTE_LEDGER_TRIGGERS,x.name));checkMinuteLedgerTriggers(rows);assert.throws(()=>checkMinuteLedgerTriggers(rows.slice(1)),/Minute ledger safety trigger/);});

test('exact hold migration and mandatory triggers',()=>{const old=REQUIRED_TABLES.CONTROL_DB.filter(t=>t!=='tenant_minute_holds');assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_minute_holds_upgrade');assert.equal(verifiedSchemaState({CONTROL_DB:'control_minute_holds_upgrade',CRM_DB:'ready'}),'control_minute_holds_upgrade');assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/tenant_minute_holds/);const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_HOLD_TRIGGERS,x.name));checkHoldTriggers(rows);assert.throws(()=>checkHoldTriggers(rows.slice(1)),/Minute hold safety trigger/)});

test('provider journal additive upgrade and immutable trigger verification',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='provider_financial_journal');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_provider_journal_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_provider_journal_upgrade',CRM_DB:'ready'}),'control_provider_journal_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkProviderJournalTriggers([]),/Provider journal safety trigger/);
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(r.modes.CONTROL_DB,'control_provider_journal_upgrade');
});

test('credit purchase isolated migration requires atomic allocation trigger',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='tenant_credit_purchases');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_credit_purchase_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_credit_purchase_upgrade',CRM_DB:'ready'}),'control_credit_purchase_upgrade');
 assert.throws(()=>checkPurchaseTriggers([]),/Credit purchase safety trigger/);
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(r.modes.CONTROL_DB,'control_credit_purchase_upgrade');
});

test('provider safety history requires isolated migration and immutable triggers',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='provider_safety_events');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_provider_safety_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_provider_safety_upgrade',CRM_DB:'ready'}),'control_provider_safety_upgrade');
 assert.throws(()=>checkProviderSafetyTriggers([]),/Provider safety trigger/);
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(r.modes.CONTROL_DB,'control_provider_safety_upgrade');
});

test('provider monetary reservation migration verifies atomic hold trigger',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='provider_cost_reservations');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_provider_reserve_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_provider_reserve_upgrade',CRM_DB:'ready'}),'control_provider_reserve_upgrade');
 assert.throws(()=>checkProviderReserveTriggers([]),/Provider reservation safety trigger/);
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(r.modes.CONTROL_DB,'control_provider_reserve_upgrade');
});

test('provider reconciliation migration verifies expense evidence and overrun safety triggers',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='provider_cost_reconciliations');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_provider_reconcile_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_provider_reconcile_upgrade',CRM_DB:'ready'}),'control_provider_reconcile_upgrade');
 assert.throws(()=>checkProviderReconcileTriggers([]),/Provider reconciliation safety trigger/);
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(r.modes.CONTROL_DB,'control_provider_reconcile_upgrade');
});

test('capacity settings migration is a recognized additive upgrade, also for fresh databases',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>!['calling_dispatch_settings','calling_company_settings','calling_capacity_signals'].includes(x));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_dispatch_settings_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_dispatch_settings_upgrade',CRM_DB:'ready'}),'control_dispatch_settings_upgrade');
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(r.modes.CONTROL_DB,'control_dispatch_settings_upgrade');
 const {readFileSync}=await import('node:fs');
 const flow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 assert.match(flow,/schema_state == 'control_dispatch_settings_upgrade'[\s\S]*0028_calling_dispatch_settings\.sql[\s\S]*0022_parallel_company_calls\.sql/);
 for(const file of ['migrations/control/0028_calling_dispatch_settings.sql','migrations/crm/0022_parallel_company_calls.sql'])
  assert.equal(flow.split(file).length-1,2,file+' must run in the upgrade and the fresh initialization');
});

test('funding settings migrate only the exact prior Control schema and keep deployment guards',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='calling_funding_settings');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_funding_settings_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_funding_settings_upgrade',CRM_DB:'ready'}),'control_funding_settings_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/calling_funding_settings/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='provider_financial_journal'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>verifiedSchemaState({CONTROL_DB:'control_funding_settings_upgrade',CRM_DB:'crm_cdr_upgrade'}),/mixed/);
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(r.modes.CONTROL_DB,'control_funding_settings_upgrade');
 assert.throws(()=>checkColumns(['id','mode','revision'],'CONTROL_DB','calling_funding_settings'),/missing columns/);
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,
  apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB,
   triggers:mockTriggers.filter(x=>x.name!=='trg_calling_funding_revision')})}),/Calling funding settings safety trigger/);
 const {readFileSync}=await import('node:fs');
 const flow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 const migration='migrations/control/0030_calling_funding_settings.sql';
 assert.match(flow,/schema_state == 'control_funding_settings_upgrade'\s+run: npx --yes wrangler@4\.169\.0 d1 execute ar3d-calling-control[^\n]*0030_calling_funding_settings\.sql/);
 assert.equal(flow.split(migration).length-1,2,'funding migration runs on exact upgrade and fresh initialization only');
 assert.match(flow,/Initialize NEW AR3D Calling Control D1 database[\s\S]*0030_calling_funding_settings\.sql[\s\S]*Initialize NEW AR3D Calling Shared CRM D1 database/);
});

test('funding schema seeds no allowance, validates values and preserves disablement through revision guards',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {readFileSync}=await import('node:fs');
 const db=new DatabaseSync(':memory:');
 try{
  for(const file of ['0001_init.sql','0002_human_access.sql','0030_calling_funding_settings.sql'])
   db.exec(readFileSync('migrations/control/'+file,'utf8'));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM calling_funding_settings').get().n,0);
  checkColumns(db.prepare('PRAGMA table_info(calling_funding_settings)').all().map(x=>x.name),'CONTROL_DB','calling_funding_settings');
  checkFundingSettingsTriggers(db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_calling_funding_%'").all());
  const at='2026-11-26T11:00:00.000Z';
  db.prepare("INSERT INTO human_users(id,email,password_salt,password_hash,password_iterations,global_role,created_at,updated_at) VALUES('funding-admin','funding@example.invalid','salt','hash',200000,'super_admin',?,?)").run(at,at);
  const insert=db.prepare('INSERT INTO calling_funding_settings(id,mode,plivo_currency,plivo_pulse_micros,sarvam_currency,sarvam_pulse_micros,revision,evidence_ref,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
  const valid=[1,'journal','USD',20000,'INR',500000,1,'reviewed-provider-rates','funding-admin',at];
  for(const [index,value] of [[0,2],[1,'automatic'],[2,'EUR'],[3,0],[3,1000000001],[3,1.5],[4,'USD'],[5,-1],[6,0],[7,'short'],[9,'not-a-date']]){
   const values=[...valid];values[index]=value;
   assert.throws(()=>insert.run(...values),/CHECK constraint failed/);
  }
  assert.throws(()=>insert.run(...valid.slice(0,8),'missing-admin',at),/FOREIGN KEY constraint failed/);
  insert.run(...valid);
  assert.throws(()=>db.exec("UPDATE calling_funding_settings SET mode='disabled'"),/revision must advance once/);
  assert.throws(()=>db.exec("UPDATE calling_funding_settings SET revision=3"),/revision must advance once/);
  const disable=db.prepare("UPDATE calling_funding_settings SET mode='disabled',revision=revision+1 WHERE id=1 AND revision=?");
  assert.equal(Number(disable.run(1).changes),1);
  assert.equal(Number(disable.run(1).changes),0,'stale write cannot change a newer settings revision');
  assert.equal(db.prepare('SELECT mode FROM calling_funding_settings').get().mode,'disabled');
  assert.throws(()=>db.exec('DELETE FROM calling_funding_settings'),/cannot be deleted/);
  // Migration retries never reset the retained disablement or current revision.
  db.exec(readFileSync('migrations/control/0030_calling_funding_settings.sql','utf8'));
  assert.deepEqual({...db.prepare('SELECT mode,revision FROM calling_funding_settings').get()},{mode:'disabled',revision:2});
 }finally{db.close()}
});

test('manual balance migration accepts only the exact previous schema and verifies immutable coverage guards',async()=>{
 const added=['provider_balance_snapshots','provider_balance_covered_calls','provider_manual_funding_control'];
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>!added.includes(x));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_manual_balances_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_manual_balances_upgrade',CRM_DB:'ready'}),'control_manual_balances_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='calling_funding_settings'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables([...old,added[0]],'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>verifiedSchemaState({CONTROL_DB:'control_manual_balances_upgrade',CRM_DB:'crm_cdr_upgrade'}),/mixed/);
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(r.modes.CONTROL_DB,'control_manual_balances_upgrade');
 for(const table of added)assert.throws(()=>checkColumns(['id'],'CONTROL_DB',table),/missing columns/);
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,
  apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB,
   triggers:mockTriggers.filter(x=>x.name!=='trg_provider_balance_cover_validate')})}),/Manual balance safety trigger/);
 const {readFileSync,readdirSync}=await import('node:fs');
 const {DatabaseSync}=await import('node:sqlite');
 const db=new DatabaseSync(':memory:');
 try{
  for(const file of readdirSync('migrations/control').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/control/'+file,'utf8'));
  for(const table of added){
   assert.equal(db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n,0,'migration supplies no balances or implicit owner enablement');
   checkColumns(db.prepare('PRAGMA table_info('+table+')').all().map(x=>x.name),'CONTROL_DB',table);
  }
  checkManualBalanceTriggers(db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND (name LIKE 'trg_provider_balance_%' OR name LIKE 'trg_provider_manual_%')").all());
 }finally{db.close()}
 const flow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 const migration='migrations/control/0031_manual_provider_balances.sql';
 assert.match(flow,/schema_state == 'control_manual_balances_upgrade'\s+run: npx --yes wrangler@4\.169\.0 d1 execute ar3d-calling-control[^\n]*0031_manual_provider_balances\.sql/);
 assert.equal(flow.split(migration).length-1,2,'only exact upgrade and fresh initialization apply the migration');
 assert.match(flow,/Initialize NEW AR3D Calling Control D1 database[\s\S]*0031_manual_provider_balances\.sql[\s\S]*Initialize NEW AR3D Calling Shared CRM D1 database/);
});


test('multi-industry draft storage is an exact isolated Control D1-only upgrade',()=>{
 const controlOld=REQUIRED_TABLES.CONTROL_DB.filter(x=>!['tenant_industry_profiles','ai_flow_definitions'].includes(x));
 assert.equal(checkTables(controlOld,'CONTROL_DB','preflight'),'control_industry_drafts_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_industry_drafts_upgrade',CRM_DB:'ready'}),'control_industry_drafts_upgrade');
 assert.throws(()=>checkTables(controlOld,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(controlOld.filter(x=>x!=='tenants'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>verifiedSchemaState({CONTROL_DB:'control_industry_drafts_upgrade',CRM_DB:'crm_staff_upgrade'}));
 assert.equal(checkTables(REQUIRED_TABLES.CONTROL_DB,'CONTROL_DB','ready'),'ready');
 assert.equal(checkTables(REQUIRED_TABLES.CRM_DB,'CRM_DB','ready'),'ready');
 const schema=readFileSync('migrations/control/0034_multi_industry_drafts.sql','utf8');
 assert.match(schema,/status TEXT NOT NULL DEFAULT 'draft' CHECK\(status='draft'\)/);
 assert.doesNotMatch(schema,/CREATE TABLE.*calling_jobs|UPDATE\s+leads|INSERT\s+INTO\s+calling/i);
});


test('immutable simulation version storage requires exact new Control D1 tables and triggers',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>!INDUSTRY_SNAPSHOT_TABLES.includes(x));
 assert.deepEqual(INDUSTRY_SNAPSHOT_TABLES,['ai_flow_snapshots','ai_flow_preview_reviews']);
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_industry_snapshots_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_industry_snapshots_upgrade',CRM_DB:'ready'}),'control_industry_snapshots_upgrade');
 assert.throws(()=>verifiedSchemaState({CONTROL_DB:'control_industry_snapshots_upgrade',CRM_DB:'crm_staff_upgrade'}),/mixed or invalid/);
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='tenants'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkColumns(['tenant_id','id'],'CONTROL_DB','ai_flow_snapshots'),/missing columns/);
 const flow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 assert.match(flow,/schema_state == 'control_industry_snapshots_upgrade'[\s\S]*0035_ai_flow_simulation_snapshots\.sql/);
 assert.equal(flow.split('migrations/control/0035_ai_flow_simulation_snapshots.sql').length-1,2);
 const migration=readFileSync('migrations/control/0035_ai_flow_simulation_snapshots.sql','utf8');
 assert.match(migration,/CHECK\(status='simulation_only'\)/);
 assert.doesNotMatch(migration,/CREATE TABLE calling_jobs|UPDATE\s+leads|INSERT INTO calling_agent_publications/i);
 const {DatabaseSync}=await import('node:sqlite');
 const {readdirSync}=await import('node:fs');
 const db=new DatabaseSync(':memory:');
 try{
  for(const f of readdirSync('migrations/control').filter(x=>x.endsWith('.sql')).sort())
   db.exec(readFileSync('migrations/control/'+f,'utf8'));
  const records=db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_ai_flow_%'").all();
  assert.equal(records.length,4);
  checkIndustrySnapshotTriggers(records);
  assert.throws(()=>checkIndustrySnapshotTriggers(records.slice(0,3)),/immutability trigger/);
 }finally{db.close()}
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(inspected.modes.CONTROL_DB,'control_industry_snapshots_upgrade');
 const ready=await inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,
  apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(ready.modes.CONTROL_DB,'ready');
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,
  apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB,
   triggers:mockTriggers.filter(x=>x.name!=='trg_ai_flow_snapshot_immutable')})}),/immutability trigger/);
});

test('industry launch reviews are an exact additive production schema upgrade',()=>{
 const prior=REQUIRED_TABLES.CONTROL_DB.filter(t=>t!=='industry_launch_requests');
 assert.equal(checkTables(prior,'CONTROL_DB','preflight'),'control_industry_launch_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_industry_launch_upgrade',CRM_DB:'ready'}),'control_industry_launch_upgrade');
 assert.throws(()=>checkTables(prior,'CONTROL_DB','ready'),/industry_launch_requests/);
 assert.throws(()=>verifiedSchemaState({CONTROL_DB:'control_industry_launch_upgrade',CRM_DB:'crm_staff_upgrade'}),/mixed or invalid/);
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_INDUSTRY_LAUNCH_TRIGGERS,x.name));
 checkIndustryLaunchTriggers(rows);assert.throws(()=>checkIndustryLaunchTriggers(rows.slice(1)),/Industry launch request safety trigger/);
});

test('industry campaign CRM upgrade accepts only the exact reviewed schema group',()=>{
 const prior=REQUIRED_TABLES.CRM_DB.filter(t=>!INDUSTRY_CAMPAIGN_TABLES.includes(t));
 assert.equal(checkTables(prior,'CRM_DB','preflight'),'crm_industry_campaign_upgrade');
 assert.throws(()=>checkTables([...prior,'industry_campaigns'],'CRM_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(prior,'CRM_DB','ready'),/missing tables/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_industry_campaign_upgrade'}),'crm_industry_campaign_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_industry_launch_upgrade',CRM_DB:'crm_industry_campaign_upgrade'}),'industry_launch_campaign_upgrade');
 assert.throws(()=>verifiedSchemaState({CONTROL_DB:'control_credit_upgrade',CRM_DB:'crm_industry_campaign_upgrade'}),/mixed or invalid/);
 const rows=mockTriggers.filter(t=>Object.hasOwn(REQUIRED_INDUSTRY_CAMPAIGN_TRIGGERS,t.name));
 checkIndustryCampaignTriggers(rows);assert.throws(()=>checkIndustryCampaignTriggers(rows.slice(1)),/Industry campaign safety trigger/);
});

test('emergency dispatch pause only migrates exact isolated prior Control schema and verifies immutable triggers',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='calling_dispatch_pause_events');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_dispatch_pause_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_dispatch_pause_upgrade',CRM_DB:'ready'}),'control_dispatch_pause_upgrade');
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(inspected.modes.CONTROL_DB,'control_dispatch_pause_upgrade');
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_DISPATCH_PAUSE_TRIGGERS,x.name));
 assert.doesNotThrow(()=>checkDispatchPauseTriggers(rows));
 assert.throws(()=>checkDispatchPauseTriggers(rows.slice(1)),/missing or invalid/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('0037_calling_dispatch_pause.sql').length-1,2);
});

test('School audio migration accepts only exact prior isolated schema and checks all immutable triggers',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='school_audio_preparations');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_school_audio_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_school_audio_upgrade',CRM_DB:'ready'}),'control_school_audio_upgrade');
 const out=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(out.modes.CONTROL_DB,'control_school_audio_upgrade');
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_SCHOOL_AUDIO_TRIGGERS,x.name));
 assert.doesNotThrow(()=>checkSchoolAudioTriggers(rows));assert.throws(()=>checkSchoolAudioTriggers(rows.slice(1)),/missing or invalid/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('0038_school_audio_preparation.sql').length-1,2);
});

test('industry job queue migration is exact additive CRM upgrade with verified immutability',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='industry_call_jobs');
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_industry_jobs_upgrade');
 assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_industry_jobs_upgrade'}),'crm_industry_jobs_upgrade');
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.equal(r.modes.CRM_DB,'crm_industry_jobs_upgrade');
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_INDUSTRY_JOB_TRIGGERS,x.name));
 assert.doesNotThrow(()=>checkIndustryJobTriggers(rows));assert.throws(()=>checkIndustryJobTriggers(rows.slice(1)),/missing or invalid/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('0026_industry_call_jobs.sql').length-1,2);
});

test('funded industry admission upgrade checks exact prior shared CRM and immutable safety triggers',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='industry_funded_admissions');
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_industry_admission_upgrade');
 assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_industry_admission_upgrade'}),'crm_industry_admission_upgrade');
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.equal(inspected.modes.CRM_DB,'crm_industry_admission_upgrade');
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_INDUSTRY_ADMISSION_TRIGGERS,x.name));
 assert.doesNotThrow(()=>checkIndustryAdmissionTriggers(rows));assert.throws(()=>checkIndustryAdmissionTriggers(rows.slice(1)),/missing or invalid/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('0027_industry_funded_admissions.sql').length-1,2);
});

test('industry CDR migration requires exact prior schema and immutable receipt triggers',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='verified_industry_call_costs');
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_industry_cdr_upgrade');
 assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_industry_cdr_upgrade'}),'crm_industry_cdr_upgrade');
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.equal(inspected.modes.CRM_DB,'crm_industry_cdr_upgrade');
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_INDUSTRY_CDR_TRIGGERS,x.name));
 assert.doesNotThrow(()=>checkIndustryCdrTriggers(rows));
 assert.throws(()=>checkIndustryCdrTriggers(rows.slice(1)),/missing or invalid/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('0028_verified_industry_call_costs.sql').length-1,2);
});

test('industry terminal closure upgrade requires exact prior schema and immutable evidence triggers',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='industry_terminal_closures');
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_industry_terminal_upgrade');
 assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='verified_industry_call_costs'),'CRM_DB','preflight'),/partial schema/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_industry_terminal_upgrade'}),'crm_industry_terminal_upgrade');
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.equal(inspected.modes.CRM_DB,'crm_industry_terminal_upgrade');
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_INDUSTRY_TERMINAL_TRIGGERS,x.name));
 assert.doesNotThrow(()=>checkIndustryTerminalTriggers(rows));
 assert.throws(()=>checkIndustryTerminalTriggers(rows.slice(1)),/missing or invalid/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('0029_industry_terminal_closures.sql').length-1,2);
});

test('industry dispatch upgrade requires exact prior schema and one-use safety triggers',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='industry_dispatch_releases');
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_industry_dispatch_upgrade');
 assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(old.filter(x=>x!=='industry_terminal_closures'),'CRM_DB','preflight'),/partial schema/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_industry_dispatch_upgrade'}),'crm_industry_dispatch_upgrade');
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.equal(inspected.modes.CRM_DB,'crm_industry_dispatch_upgrade');
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_INDUSTRY_DISPATCH_TRIGGERS,x.name));
 assert.doesNotThrow(()=>checkIndustryDispatchTriggers(rows));
 assert.throws(()=>checkIndustryDispatchTriggers(rows.slice(1)),/missing or invalid/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('0030_industry_dispatch_releases.sql').length-1,2);
});

test('notice migration is recognized only against the complete previous schema',()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='industry_notice_jobs');
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_notice_jobs_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_notice_jobs_upgrade'}),'crm_notice_jobs_upgrade');
 const rows=mockTriggers.filter(x=>Object.hasOwn(REQUIRED_NOTICE_JOB_TRIGGERS,x.name));
 checkNoticeJobTriggers(rows);
 assert.throws(()=>checkNoticeJobTriggers(rows.slice(1)),/Notice job safety trigger/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('0031_industry_notice_jobs.sql').length-1,2);
});

test('preflight accepts the isolated WhatsApp platform settings upgrade',async()=>{
 const controlTables=REQUIRED_TABLES.CONTROL_DB.filter(name=>name!=='whatsapp_platform');
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(verifiedSchemaState(result.modes),'control_whatsapp_platform_upgrade');
});

test('custom AI behavior version migration is additive, immutable and required before deployment',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(t=>t!=='ai_behavior_versions');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_ai_behavior_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_ai_behavior_upgrade',CRM_DB:'ready'}),'control_ai_behavior_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/ai_behavior_versions/);
 assert.throws(()=>checkTables(old.filter(t=>t!=='human_users'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkAiBehaviorTriggers([]),/AI behavior version safety trigger/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_ai_behavior_upgrade');
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB,triggers:mockTriggers.filter(t=>t.name!=='trg_ai_behavior_version_immutable')})}),/AI behavior version safety trigger/);
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 assert.equal(workflow.split('migrations/control/0043_ai_behavior_versions.sql').length-1,2);
});

test('custom AI behavior voice upgrade requires both new tables, review and immutable audio triggers',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(t=>!['ai_behavior_reviews','ai_behavior_audio_assets'].includes(t));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_ai_behavior_voice_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_ai_behavior_voice_upgrade',CRM_DB:'ready'}),'control_ai_behavior_voice_upgrade');
 assert.throws(()=>checkTables([...old,'ai_behavior_reviews'],'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkAiBehaviorVoiceTriggers([]),/AI behavior voice safety trigger/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_ai_behavior_voice_upgrade');
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB,triggers:mockTriggers.filter(t=>t.name!=='trg_ai_behavior_audio_transition')})}),/AI behavior voice safety trigger/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('migrations/control/0044_ai_behavior_voice.sql').length-1,2);
});

test('purpose-aware custom behavior jobs are a guarded additive CRM upgrade',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='ai_behavior_call_jobs');
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_behavior_call_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_behavior_call_upgrade'}),'crm_behavior_call_upgrade');
 assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkBehaviorCallJobTriggers([]),/Behavior call safety trigger/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.equal(result.modes.CRM_DB,'crm_behavior_call_upgrade');
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB,triggers:mockTriggers.filter(t=>t.name!=='trg_behavior_call_job_update')})}),/Behavior call safety trigger/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('migrations/crm/0033_ai_behavior_call_jobs.sql').length-1,2);
});

test('automatic custom follow-ups are a guarded additive CRM upgrade',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='ai_behavior_followups');
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_behavior_followup_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_behavior_followup_upgrade'}),'crm_behavior_followup_upgrade');
 assert.throws(()=>checkTables(old,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkBehaviorFollowupTriggers([]),/Behavior followup safety trigger/);
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.equal(r.modes.CRM_DB,'crm_behavior_followup_upgrade');
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:REQUIRED_TABLES.CRM_DB,triggers:mockTriggers.filter(t=>t.name!=='trg_behavior_followup_settled')})}),/Behavior followup safety trigger/);
 assert.equal(readFileSync('.github/workflows/deploy-production.yml','utf8').split('migrations/crm/0034_ai_behavior_followups.sql').length-1,2);
});

test('production queue configuration allows only the two approved isolated queues and bounded consumers',()=>{
 assert.deepEqual(makeMainConfig(template,getCredentials(env)).queues,template.queues);
 for(const mutation of [
  q=>q.producers[1].queue='foreign-queue',
  q=>q.consumers[1].max_concurrency=100,
  q=>q.consumers.push({...q.consumers[1],queue:'foreign-queue'}),
  q=>q.producers.pop(),
 ]){const queues=structuredClone(template.queues);mutation(queues);assert.throws(()=>makeMainConfig({...template,queues},getCredentials(env)),/Unsafe/)}
});

test('credit top-up migration is an exact isolated Control upgrade and rejects missing receipt guards',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='tenant_credit_topups');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_credit_topup_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/tenant_credit_topups/);
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_credit_topup_upgrade',CRM_DB:'ready'}),'control_credit_topup_upgrade');
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_credit_topup_upgrade');
 assert.throws(()=>checkTopupTriggers(mockTriggers.filter(x=>x.name!=='trg_topup_purchase_guard')),/trg_topup_purchase_guard/);
});

test('Razorpay upgrade requires the entire preceding schema and verified settlement guards',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='razorpay_topup_links');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_razorpay_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_razorpay_upgrade',CRM_DB:'ready'}),'control_razorpay_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/razorpay_topup_links/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_razorpay_upgrade');
 assert.throws(()=>checkRazorpayTriggers(mockTriggers.filter(x=>x.name!=='trg_razorpay_credit')),/trg_razorpay_credit/);
});

test('credit package migration only accepts the complete preceding Control schema and checks immutable quote triggers',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>!['credit_packages','credit_package_orders'].includes(x));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_credit_packages_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_credit_packages_upgrade',CRM_DB:'ready'}),'control_credit_packages_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/credit_packages/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_credit_packages_upgrade');
 assert.throws(()=>checkCreditPackageTriggers(mockTriggers.filter(x=>x.name!=='trg_credit_package_order_quote')),/trg_credit_package_order_quote/);
});

test('signed Razorpay adjustment migration requires preceding schema and immutable evidence guards',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='razorpay_adjustment_events');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_razorpay_adjustment_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_razorpay_adjustment_upgrade',CRM_DB:'ready'}),'control_razorpay_adjustment_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/razorpay_adjustment_events/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_razorpay_adjustment_upgrade');
 assert.throws(()=>checkRazorpayAdjustmentTriggers(mockTriggers.filter(x=>x.name!=='trg_razorpay_adjustment_update')),/trg_razorpay_adjustment_update/);
});

test('monthly plan migration requires preceding schema and immutable verified plan guards',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='razorpay_monthly_plans');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_razorpay_monthly_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_razorpay_monthly_upgrade',CRM_DB:'ready'}),'control_razorpay_monthly_upgrade');
 assert.throws(()=>checkTables(old,'CONTROL_DB','ready'),/razorpay_monthly_plans/);
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_razorpay_monthly_upgrade');
 assert.throws(()=>checkRazorpayMonthlyPlanTriggers(mockTriggers.filter(x=>x.name!=='trg_razorpay_monthly_plan_retire')),/trg_razorpay_monthly_plan_retire/);
});

test('recurring subscription schema preflight requires immutable charge and purchase guards',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>!['razorpay_subscriptions','razorpay_subscription_charges','razorpay_refund_recoveries'].includes(x));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_razorpay_subscriptions_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_razorpay_subscriptions_upgrade',CRM_DB:'ready'}),'control_razorpay_subscriptions_upgrade');
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_razorpay_subscriptions_upgrade');
 assert.throws(()=>checkRazorpaySubscriptionTriggers(mockTriggers.filter(x=>x.name!=='trg_razorpay_subscription_credit')),/trg_razorpay_subscription_credit/);
});

test('numbered GST documents require the exact migration and immutable record guards',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='credit_gst_documents');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_gst_document_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_gst_document_upgrade',CRM_DB:'ready'}),'control_gst_document_upgrade');
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_gst_document_upgrade');
 assert.throws(()=>checkGstDocumentTriggers(mockTriggers.filter(x=>x.name!=='trg_credit_gst_document_update')),/trg_credit_gst_document_update/);
});

test('billing recovery migration requires tenant-scoped jobs and immutable adjustment event guards',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>!['razorpay_reconcile_jobs','razorpay_subscription_adjustment_events','razorpay_chargeback_recoveries'].includes(x));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_billing_reconcile_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_billing_reconcile_upgrade',CRM_DB:'ready'}),'control_billing_reconcile_upgrade');
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_billing_reconcile_upgrade');
 assert.throws(()=>checkBillingReconcileTriggers(mockTriggers.filter(x=>x.name!=='trg_razorpay_reconcile_insert')),/trg_razorpay_reconcile_insert/);
});

test('chargeback adjustment upgrade requires immutable journal and shared refund net recovery guard',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='razorpay_chargeback_adjustments');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_chargeback_adjustment_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_chargeback_adjustment_upgrade',CRM_DB:'ready'}),'control_chargeback_adjustment_upgrade');
 const result=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.equal(result.modes.CONTROL_DB,'control_chargeback_adjustment_upgrade');
 assert.throws(()=>checkChargebackAdjustmentTriggers(mockTriggers.filter(x=>x.name!=='trg_razorpay_chargeback_adjustment_insert')),/trg_razorpay_chargeback_adjustment_insert/);
});

test('semantic request allowance has immutable per-turn claim guard',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='ai_semantic_request_claims');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_semantic_claim_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_semantic_claim_upgrade',CRM_DB:'ready'}),'control_semantic_claim_upgrade');
 assert.throws(()=>checkSemanticClaimTriggers(mockTriggers.filter(x=>x.name!=='trg_ai_semantic_claim_insert')),/trg_ai_semantic_claim_insert/);
});

test('grounded semantic claim migration upgrades legacy caps and ready rejects the old trigger',()=>{
 const legacy=[
  {name:'trg_ai_semantic_claim_insert',sql:"CREATE TRIGGER trg_ai_semantic_claim_insert BEFORE INSERT ON ai_semantic_request_claims WHEN (SELECT COUNT(*) FROM ai_semantic_request_claims WHERE day_utc=NEW.day_utc)>=1000 OR NEW.tenant_id IS NULL OR NEW.turn<0 OR (SELECT COUNT(*) FROM ai_semantic_request_claims WHERE session_id=NEW.session_id)>=2 BEGIN SELECT RAISE(ABORT,'deny'); END"},
  {name:'trg_ai_semantic_claim_update',sql:"CREATE TRIGGER trg_ai_semantic_claim_update BEFORE UPDATE ON ai_semantic_request_claims BEGIN SELECT RAISE(ABORT,'deny'); END"},
  {name:'trg_ai_semantic_claim_delete',sql:"CREATE TRIGGER trg_ai_semantic_claim_delete BEFORE DELETE ON ai_semantic_request_claims BEGIN SELECT RAISE(ABORT,'deny'); END"}
 ];
 assert.equal(checkSemanticClaimTriggers(legacy),false,'preflight may inspect the legacy trigger before applying the additive upgrade');
 assert.throws(()=>checkSemanticClaimTriggers(legacy,{requireGrounded:true}),/Grounded semantic claim guard/);
 assert.equal(checkSemanticClaimTriggers(mockTriggers),true,'the grounded trigger enforces 20 per call, 40 per minute and claimed live sessions');
 assert.throws(()=>checkSemanticClaimTriggers(mockTriggers.filter(x=>x.name!=='trg_ai_semantic_claim_insert'),{requireGrounded:true}),/Grounded semantic claim guard/);
});

test('combined semantic and IRP upgrade and partial migration recovery are exact',()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>!['ai_semantic_request_claims','credit_gst_irp_registrations'].includes(x));
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_semantic_irp_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_semantic_irp_upgrade',CRM_DB:'ready'}),'control_semantic_irp_upgrade');
 assert.equal(checkTables(REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='credit_gst_irp_registrations'),'CONTROL_DB','preflight'),'control_gst_irp_upgrade');
 assert.throws(()=>checkGstIrpTriggers(mockTriggers.filter(x=>x.name!=='trg_gst_irp_document_gate')),/trg_gst_irp_document_gate/);
});

test('production config retains consent, DND and both industry issuer bindings together',()=>{
 const services=configuredPrivateServices([{binding:'EXISTING_SERVICE',service:'existing-service'}],{
  AR3D_CONSENT_BINDING_READY:'true',
  AR3D_DND_BINDING_READY:'true',
  AR3D_NOTICE_BINDINGS_READY:'true'
 });
 assert.deepEqual(services,[
  {binding:'EXISTING_SERVICE',service:'existing-service'},
  {binding:'CALLING_CONSENT_SERVICE',service:'ar3d-calling-consent'},
  {binding:'CALLING_DND_SERVICE',service:'ar3d-calling-dnd'},
  {binding:'INDUSTRY_NOTICE_RECORD_SERVICE',service:'ar3d-calling-notice-record'},
  {binding:'INDUSTRY_NOTICE_IDENTITY_SERVICE',service:'ar3d-calling-notice-identity'}
 ]);
 assert.equal(configuredPrivateServices(services,{
  AR3D_CONSENT_BINDING_READY:'true',AR3D_DND_BINDING_READY:'true',AR3D_NOTICE_BINDINGS_READY:'true'
 }).length,5,'reapplying the same settings is idempotent');
 assert.throws(()=>configuredPrivateServices([{binding:'CALLING_DND_SERVICE',service:'wrong-service'}],{
  AR3D_DND_BINDING_READY:'true'
 }),/Conflicting private service binding/);
 assert.throws(()=>configuredPrivateServices([{binding:'A',service:'same'},{binding:'B',service:'same'}],{}),/Unsafe duplicate/);
});

test('production may publish safe intake while missing private authorities disable their dispatch lanes',()=>{
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 const verify=workflow.indexOf('Verify available private Workers and disable incomplete dispatch lanes');
 const plan=workflow.indexOf('Plan isolated main operation; verify both D1 and R2 identities');
 assert.ok(verify>=0&&plan>verify,'private service inspection and safe fallback must precede preflight and remote writes');
 assert.ok(workflow.includes('node scripts/verify-private-worker-services.mjs --allow-missing'));
 assert.ok(workflow.includes('Report consent authority readiness without enabling commercial dispatch'));
 assert.ok(workflow.includes('Report carrier DND readiness without enabling commercial dispatch'));
 assert.match(workflow,/AR3D_PLIVO_CALLER_NUMBER:\s*\$\{\{ vars\.AR3D_PLIVO_CALLER_NUMBER \|\| '\+918065491333' \}\}/);
 assert.ok(workflow.includes('Require verified 080 internal pilot caller before production publish'));
 assert.ok(workflow.includes('AR3D_PLIVO_CALLER_NUMBER:-'));
 assert.match(workflow,/AR3D_DND_BINDING_READY:\s*\$\{\{ vars\.AR3D_DND_BINDING_READY \}\}/);
 assert.ok(!workflow.includes('Production publish blocked: independent consent authority binding is not ready'));
 assert.ok(!workflow.includes('Production publish blocked: carrier DND suppression binding is not ready'));
 const backup=readFileSync('.github/workflows/backup-production.yml','utf8');
 for(const key of ['AR3D_PLIVO_CALLER_NUMBER','AR3D_CONSENT_BINDING_READY','AR3D_DND_BINDING_READY',
  'AR3D_NOTICE_BINDINGS_READY','AR3D_GST_IRP_BINDING_READY'])
  if(key==='AR3D_PLIVO_CALLER_NUMBER')assert.ok(backup.includes("AR3D_PLIVO_CALLER_NUMBER: ${{ vars.AR3D_PLIVO_CALLER_NUMBER || '+918065491333' }}"));
  else assert.ok(backup.includes(key+': ${{ vars.'+key+' }}'));
 assert.ok(backup.indexOf('AR3D_PLIVO_CALLER_NUMBER:')<backup.indexOf('node scripts/main-cloudflare.mjs preflight'));
});

test('grounded voice migration is applied before every post-migration ready check',()=>{
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 const migration=workflow.indexOf('Install grounded natural voice reply request and usage bounds');
 const postInit=workflow.indexOf('Verify post-initialization schema before proceeding');
 const recheck=workflow.indexOf('Recheck complete safety triggers, columns and identities before deploy');
 assert.ok(migration>=0&&postInit>migration&&recheck>migration);
 assert.ok(workflow.includes('--file migrations/control/0058_ai_grounded_voice_replies.sql'));
 const deployPlan=workflow.indexOf('elif [ "$MANUAL_OPERATION" = deploy ]; then');
 assert.ok(deployPlan>=0&&workflow.slice(deployPlan,deployPlan+500).includes('node scripts/main-cloudflare.mjs preflight'));
 assert.ok(workflow.includes("inputs.operation == 'deploy'"));
 assert.ok(workflow.includes('control_semantic_claim_upgrade')&&workflow.includes('control_semantic_irp_upgrade'));
});


test('external CRM control and CRM migrations are accepted only as exact additive groups',async()=>{
 const controlMissing=['external_crm_connectors'],crmMissing=['external_crm_sync_settings','external_crm_outbox'];
 const oldControl=REQUIRED_TABLES.CONTROL_DB.filter(x=>!controlMissing.includes(x));
 const oldCrm=REQUIRED_TABLES.CRM_DB.filter(x=>!crmMissing.includes(x));
 assert.equal(checkTables(oldControl,'CONTROL_DB','preflight'),'control_external_crm_connector_upgrade');
 assert.equal(checkTables(oldCrm,'CRM_DB','preflight'),'crm_external_crm_outbox_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_external_crm_connector_upgrade',CRM_DB:'crm_external_crm_outbox_upgrade'}),'external_crm_connectors_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_external_crm_connector_upgrade',CRM_DB:'ready'}),'control_external_crm_connector_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_external_crm_outbox_upgrade'}),'crm_external_crm_outbox_upgrade');
 assert.throws(()=>checkTables(oldControl.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(oldCrm.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables([...oldCrm,'external_crm_outbox'],'CRM_DB','preflight'),/partial schema/);
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm})});
 assert.equal(inspected.modes.CONTROL_DB,'control_external_crm_connector_upgrade');
 assert.equal(inspected.modes.CRM_DB,'crm_external_crm_outbox_upgrade');
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm})}),/missing tables/);
 assert.ok(REQUIRED_COLUMNS.CONTROL_DB.external_crm_connectors.includes('credential_ciphertext'));
 assert.ok(REQUIRED_COLUMNS.CRM_DB.external_crm_outbox.includes('lease_until'));
 const triggers=Object.entries(REQUIRED_EXTERNAL_CRM_TRIGGERS).map(([name,parts])=>({name,sql:parts.join(' ')}));
 assert.doesNotThrow(()=>checkExternalCrmTriggers(triggers));
 assert.throws(()=>checkExternalCrmTriggers(triggers.slice(1)),/trigger missing or invalid/);
});


test('approved GST IRP cannot publish without its private service readiness declaration',()=>{
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 assert.ok(workflow.includes('AR3D_GST_IRP_ENABLED'));
 assert.ok(workflow.includes('AR3D_GST_IRP_BINDING_READY'));
 assert.ok(workflow.includes('GST IRP is marked approved but the private GSP/IRP service binding is not ready'));
 const source=readFileSync('scripts/main-cloudflare.mjs','utf8');
 assert.ok(source.includes("add('GST_IRP_SERVICE','ar3d-calling-gst-irp')"));
});

test('a blocked release can safely catch up complete recent migration groups without accepting arbitrary partial schema',async()=>{
 const missing=['credit_gst_documents','razorpay_reconcile_jobs','razorpay_subscription_adjustment_events','razorpay_chargeback_recoveries','razorpay_chargeback_adjustments','ai_semantic_request_claims','credit_gst_irp_registrations','external_crm_connectors'];
 const controls=REQUIRED_TABLES.CONTROL_DB.filter(x=>!missing.includes(x));
 const crms=REQUIRED_TABLES.CRM_DB.filter(x=>!['external_crm_sync_settings','external_crm_outbox'].includes(x));
 assert.equal(checkTables(controls,'CONTROL_DB','preflight'),'control_recent_release_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_recent_release_upgrade',CRM_DB:'crm_external_crm_outbox_upgrade'}),'recent_release_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_semantic_irp_upgrade',CRM_DB:'crm_external_crm_outbox_upgrade'}),'recent_release_upgrade');
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:controls,crmTables:crms})});
 assert.deepEqual(r.pendingRelease,['gst_documents','billing_reconcile','chargeback_adjustments','semantic_claims','gst_irp','external_crm_control','external_crm_outbox']);
 assert.throws(()=>checkTables([...controls,'razorpay_reconcile_jobs'],'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(controls.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>verifiedSchemaState({CONTROL_DB:'control_recent_release_upgrade',CRM_DB:'crm_staff_upgrade'}),/mixed or invalid/);
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,apiFetch:cloudflareMock({controlTables:controls,crmTables:crms})}),/missing tables/);
});
test('manual production deploy executes the same guarded migrations as push and optionally deploys private authorities first',()=>{
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8'),privateWorkflow=readFileSync('.github/workflows/deploy-private-authorities.yml','utf8');
 assert.ok(workflow.includes('private_authorities:')&&workflow.includes('authority_reviewed:'));
 assert.ok(workflow.includes('group: ar3d-ai-calling-main-deployment')&&privateWorkflow.includes('group: ar3d-ai-calling-main-deployment'));
 const readiness=workflow.indexOf('Report carrier DND readiness without enabling commercial dispatch');
 const review=workflow.indexOf('Verify selected private authority review and exact production target');
 const deploy=workflow.indexOf('Deploy only the selected private production Workers');
 const preflight=workflow.indexOf('Verify available private Workers and disable incomplete dispatch lanes');
 const plan=workflow.indexOf('Plan isolated main operation; verify both D1 and R2 identities');
 const migrate=workflow.indexOf('Install immutable numbered GST document register');
 assert.ok(readiness<review&&review<deploy&&deploy<preflight&&preflight<plan&&plan<migrate);
 assert.ok(workflow.slice(review,deploy).includes('AUTHORITY_REVIEWED'));
 assert.ok(workflow.slice(review,deploy).includes('node scripts/main-cloudflare.mjs preflight'));
 for(const line of workflow.split('\n').filter(s=>s.includes('if:')&&s.includes('steps.schema.outputs')&&!s.includes("== 'fresh'")))assert.ok(line.includes("inputs.operation == 'deploy'"),line);
 for(const key of ['gst_documents','billing_reconcile','chargeback_adjustments','semantic_claims','gst_irp','external_crm_control','external_crm_outbox'])assert.ok(workflow.includes('steps.schema.outputs.needs_'+key));
 assert.ok(workflow.indexOf('needs_gst_documents')<workflow.indexOf('needs_gst_irp'));
 assert.ok(workflow.indexOf('needs_billing_reconcile')<workflow.indexOf('needs_chargeback_adjustments'));
 assert.ok(workflow.includes("if: always() && github.event_name == 'workflow_dispatch' && inputs.operation == 'deploy'"));
});

test('tenant handoff registry is a guarded additive migration and existing pending releases can catch up',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='ai_handoff_routes');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_recent_release_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_recent_release_upgrade',CRM_DB:'ready'}),'recent_release_upgrade');
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.deepEqual(r.pendingRelease,['handoff_routes']);
 assert.throws(()=>checkHandoffRouteTriggers([]),/Handoff route trigger missing/);
 assert.ok(readFileSync('.github/workflows/deploy-production.yml','utf8').includes('needs_handoff_routes'));
});

test('staff transfer attempt migration catches up together with pending CRM and Control releases',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>!['ai_handoff_attempts','external_crm_sync_settings','external_crm_outbox'].includes(x));
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_recent_release_upgrade');
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.deepEqual(r.pendingRelease,['external_crm_outbox','handoff_attempts']);assert.throws(()=>checkHandoffAttemptTriggers([]),/safety trigger/);
});

test('first-party consent and platform-wide DND migrations have exact fail-closed release states',async()=>{
 const oldControl=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='global_call_suppressions');
 const oldCrm=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='lead_consent_claims');
 assert.equal(checkTables(oldControl,'CONTROL_DB','preflight'),'control_global_suppressions_upgrade');
 assert.equal(checkTables(oldCrm,'CRM_DB','preflight'),'crm_first_party_consent_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_global_suppressions_upgrade',CRM_DB:'crm_first_party_consent_upgrade'}),'first_party_calling_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_global_suppressions_upgrade',CRM_DB:'ready'}),'control_global_suppressions_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_first_party_consent_upgrade'}),'crm_first_party_consent_upgrade');
 assert.throws(()=>checkTables(oldControl,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(oldCrm,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(oldControl.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(oldCrm.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 const inspection=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm,
   leadColumns:['tenant_id','consent_status','dnd_status','interest_status','followup_at','customer_segment','plot_size_preference','visit_date_preference'],
   leadOptOutColumns:REQUIRED_COLUMNS.CRM_DB.lead_opt_out_events.filter(x=>x!=='captured_at')})});
 assert.deepEqual(inspection.modes,{CONTROL_DB:'control_global_suppressions_upgrade',CRM_DB:'crm_first_party_consent_upgrade'});
 const triggerRows=Object.entries(REQUIRED_GLOBAL_SUPPRESSION_TRIGGERS).map(([name,parts])=>({name,sql:parts.join(' ')}));
 assert.doesNotThrow(()=>checkGlobalSuppressionTriggers(triggerRows));
 assert.throws(()=>checkGlobalSuppressionTriggers(triggerRows.slice(1)),/Global suppression safety trigger/);
 assert.throws(()=>checkSafetyTriggers(mockTriggers.filter(x=>x.name!=='trg_lead_consent_claim_no_delete')),/trg_lead_consent_claim_no_delete/);
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 assert.ok(workflow.includes('migrations/control/0059_global_call_suppressions.sql'));
 assert.ok(workflow.includes('migrations/crm/0037_first_party_consent_claims.sql'));
 assert.ok(workflow.indexOf('migrations/crm/0036_ai_handoff_attempts.sql')<workflow.indexOf('migrations/crm/0037_first_party_consent_claims.sql'));
 assert.equal(workflow.includes('AR3D_CONSENT_BINDING_READY'),true);
 assert.ok(workflow.includes('Report consent authority readiness without enabling commercial dispatch'));
 assert.match(workflow,/AR3D_CONSENT_BINDING_READY:\s*\$\{\{ vars\.AR3D_CONSENT_BINDING_READY \}\}/);
 assert.match(workflow,/AR3D_DND_BINDING_READY:\s*\$\{\{ vars\.AR3D_DND_BINDING_READY \}\}/);
 assert.ok(workflow.includes('if [ "${AR3D_CONSENT_BINDING_READY:-}" != "true" ]'));
 assert.ok(workflow.includes('if [ "${AR3D_DND_BINDING_READY:-}" != "true" ]'));
 const backup=readFileSync('.github/workflows/backup-production.yml','utf8');
 for(const key of ['AR3D_PLIVO_CALLER_NUMBER','AR3D_CONSENT_BINDING_READY','AR3D_DND_BINDING_READY',
  'AR3D_NOTICE_BINDINGS_READY','AR3D_GST_IRP_BINDING_READY'])
  if(key==='AR3D_PLIVO_CALLER_NUMBER')assert.ok(backup.includes("AR3D_PLIVO_CALLER_NUMBER: ${{ vars.AR3D_PLIVO_CALLER_NUMBER || '+918065491333' }}"));
  else assert.ok(backup.includes(key+': ${{ vars.'+key+' }}'));
 assert.ok(backup.indexOf('AR3D_PLIVO_CALLER_NUMBER:')<backup.indexOf('node scripts/main-cloudflare.mjs preflight'));
});

test('grounded voice migration is applied before every post-migration ready check',()=>{
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 const migration=workflow.indexOf('Install grounded natural voice reply request and usage bounds');
 const postInit=workflow.indexOf('Verify post-initialization schema before proceeding');
 const recheck=workflow.indexOf('Recheck complete safety triggers, columns and identities before deploy');
 assert.ok(migration>=0&&postInit>migration&&recheck>migration);
 assert.ok(workflow.includes('--file migrations/control/0058_ai_grounded_voice_replies.sql'));
 const deployPlan=workflow.indexOf('elif [ "$MANUAL_OPERATION" = deploy ]; then');
 assert.ok(deployPlan>=0&&workflow.slice(deployPlan,deployPlan+500).includes('node scripts/main-cloudflare.mjs preflight'));
 assert.ok(workflow.includes("inputs.operation == 'deploy'"));
 assert.ok(workflow.includes('control_semantic_claim_upgrade')&&workflow.includes('control_semantic_irp_upgrade'));
});


test('external CRM control and CRM migrations are accepted only as exact additive groups',async()=>{
 const controlMissing=['external_crm_connectors'],crmMissing=['external_crm_sync_settings','external_crm_outbox'];
 const oldControl=REQUIRED_TABLES.CONTROL_DB.filter(x=>!controlMissing.includes(x));
 const oldCrm=REQUIRED_TABLES.CRM_DB.filter(x=>!crmMissing.includes(x));
 assert.equal(checkTables(oldControl,'CONTROL_DB','preflight'),'control_external_crm_connector_upgrade');
 assert.equal(checkTables(oldCrm,'CRM_DB','preflight'),'crm_external_crm_outbox_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_external_crm_connector_upgrade',CRM_DB:'crm_external_crm_outbox_upgrade'}),'external_crm_connectors_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_external_crm_connector_upgrade',CRM_DB:'ready'}),'control_external_crm_connector_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_external_crm_outbox_upgrade'}),'crm_external_crm_outbox_upgrade');
 assert.throws(()=>checkTables(oldControl.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(oldCrm.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables([...oldCrm,'external_crm_outbox'],'CRM_DB','preflight'),/partial schema/);
 const inspected=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm})});
 assert.equal(inspected.modes.CONTROL_DB,'control_external_crm_connector_upgrade');
 assert.equal(inspected.modes.CRM_DB,'crm_external_crm_outbox_upgrade');
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm})}),/missing tables/);
 assert.ok(REQUIRED_COLUMNS.CONTROL_DB.external_crm_connectors.includes('credential_ciphertext'));
 assert.ok(REQUIRED_COLUMNS.CRM_DB.external_crm_outbox.includes('lease_until'));
 const triggers=Object.entries(REQUIRED_EXTERNAL_CRM_TRIGGERS).map(([name,parts])=>({name,sql:parts.join(' ')}));
 assert.doesNotThrow(()=>checkExternalCrmTriggers(triggers));
 assert.throws(()=>checkExternalCrmTriggers(triggers.slice(1)),/trigger missing or invalid/);
});


test('approved GST IRP cannot publish without its private service readiness declaration',()=>{
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 assert.ok(workflow.includes('AR3D_GST_IRP_ENABLED'));
 assert.ok(workflow.includes('AR3D_GST_IRP_BINDING_READY'));
 assert.ok(workflow.includes('GST IRP is marked approved but the private GSP/IRP service binding is not ready'));
 const source=readFileSync('scripts/main-cloudflare.mjs','utf8');
 assert.ok(source.includes("add('GST_IRP_SERVICE','ar3d-calling-gst-irp')"));
});

test('a blocked release can safely catch up complete recent migration groups without accepting arbitrary partial schema',async()=>{
 const missing=['credit_gst_documents','razorpay_reconcile_jobs','razorpay_subscription_adjustment_events','razorpay_chargeback_recoveries','razorpay_chargeback_adjustments','ai_semantic_request_claims','credit_gst_irp_registrations','external_crm_connectors'];
 const controls=REQUIRED_TABLES.CONTROL_DB.filter(x=>!missing.includes(x));
 const crms=REQUIRED_TABLES.CRM_DB.filter(x=>!['external_crm_sync_settings','external_crm_outbox'].includes(x));
 assert.equal(checkTables(controls,'CONTROL_DB','preflight'),'control_recent_release_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_recent_release_upgrade',CRM_DB:'crm_external_crm_outbox_upgrade'}),'recent_release_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_semantic_irp_upgrade',CRM_DB:'crm_external_crm_outbox_upgrade'}),'recent_release_upgrade');
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:controls,crmTables:crms})});
 assert.deepEqual(r.pendingRelease,['gst_documents','billing_reconcile','chargeback_adjustments','semantic_claims','gst_irp','external_crm_control','external_crm_outbox']);
 assert.throws(()=>checkTables([...controls,'razorpay_reconcile_jobs'],'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(controls.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>verifiedSchemaState({CONTROL_DB:'control_recent_release_upgrade',CRM_DB:'crm_staff_upgrade'}),/mixed or invalid/);
 await assert.rejects(inspectCloudflare({credentials:getCredentials(env),mode:'ready',template,apiFetch:cloudflareMock({controlTables:controls,crmTables:crms})}),/missing tables/);
});
test('manual production deploy executes the same guarded migrations as push and optionally deploys private authorities first',()=>{
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8'),privateWorkflow=readFileSync('.github/workflows/deploy-private-authorities.yml','utf8');
 assert.ok(workflow.includes('private_authorities:')&&workflow.includes('authority_reviewed:'));
 assert.ok(workflow.includes('group: ar3d-ai-calling-main-deployment')&&privateWorkflow.includes('group: ar3d-ai-calling-main-deployment'));
 const readiness=workflow.indexOf('Report carrier DND readiness without enabling commercial dispatch');
 const review=workflow.indexOf('Verify selected private authority review and exact production target');
 const deploy=workflow.indexOf('Deploy only the selected private production Workers');
 const preflight=workflow.indexOf('Verify available private Workers and disable incomplete dispatch lanes');
 const plan=workflow.indexOf('Plan isolated main operation; verify both D1 and R2 identities');
 const migrate=workflow.indexOf('Install immutable numbered GST document register');
 assert.ok(readiness<review&&review<deploy&&deploy<preflight&&preflight<plan&&plan<migrate);
 assert.ok(workflow.slice(review,deploy).includes('AUTHORITY_REVIEWED'));
 assert.ok(workflow.slice(review,deploy).includes('node scripts/main-cloudflare.mjs preflight'));
 for(const line of workflow.split('\n').filter(s=>s.includes('if:')&&s.includes('steps.schema.outputs')&&!s.includes("== 'fresh'")))assert.ok(line.includes("inputs.operation == 'deploy'"),line);
 for(const key of ['gst_documents','billing_reconcile','chargeback_adjustments','semantic_claims','gst_irp','external_crm_control','external_crm_outbox'])assert.ok(workflow.includes('steps.schema.outputs.needs_'+key));
 assert.ok(workflow.indexOf('needs_gst_documents')<workflow.indexOf('needs_gst_irp'));
 assert.ok(workflow.indexOf('needs_billing_reconcile')<workflow.indexOf('needs_chargeback_adjustments'));
 assert.ok(workflow.includes("if: always() && github.event_name == 'workflow_dispatch' && inputs.operation == 'deploy'"));
});

test('tenant handoff registry is a guarded additive migration and existing pending releases can catch up',async()=>{
 const old=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='ai_handoff_routes');
 assert.equal(checkTables(old,'CONTROL_DB','preflight'),'control_recent_release_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_recent_release_upgrade',CRM_DB:'ready'}),'recent_release_upgrade');
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:old,crmTables:REQUIRED_TABLES.CRM_DB})});
 assert.deepEqual(r.pendingRelease,['handoff_routes']);
 assert.throws(()=>checkHandoffRouteTriggers([]),/Handoff route trigger missing/);
 assert.ok(readFileSync('.github/workflows/deploy-production.yml','utf8').includes('needs_handoff_routes'));
});

test('staff transfer attempt migration catches up together with pending CRM and Control releases',async()=>{
 const old=REQUIRED_TABLES.CRM_DB.filter(x=>!['ai_handoff_attempts','external_crm_sync_settings','external_crm_outbox'].includes(x));
 assert.equal(checkTables(old,'CRM_DB','preflight'),'crm_recent_release_upgrade');
 const r=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,apiFetch:cloudflareMock({controlTables:REQUIRED_TABLES.CONTROL_DB,crmTables:old})});
 assert.deepEqual(r.pendingRelease,['external_crm_outbox','handoff_attempts']);assert.throws(()=>checkHandoffAttemptTriggers([]),/safety trigger/);
});

test('first-party consent and platform-wide DND migrations have exact fail-closed release states',async()=>{
 const oldControl=REQUIRED_TABLES.CONTROL_DB.filter(x=>x!=='global_call_suppressions');
 const oldCrm=REQUIRED_TABLES.CRM_DB.filter(x=>x!=='lead_consent_claims');
 assert.equal(checkTables(oldControl,'CONTROL_DB','preflight'),'control_global_suppressions_upgrade');
 assert.equal(checkTables(oldCrm,'CRM_DB','preflight'),'crm_first_party_consent_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_global_suppressions_upgrade',CRM_DB:'crm_first_party_consent_upgrade'}),'first_party_calling_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'control_global_suppressions_upgrade',CRM_DB:'ready'}),'control_global_suppressions_upgrade');
 assert.equal(verifiedSchemaState({CONTROL_DB:'ready',CRM_DB:'crm_first_party_consent_upgrade'}),'crm_first_party_consent_upgrade');
 assert.throws(()=>checkTables(oldControl,'CONTROL_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(oldCrm,'CRM_DB','ready'),/missing tables/);
 assert.throws(()=>checkTables(oldControl.filter(x=>x!=='human_sessions'),'CONTROL_DB','preflight'),/partial schema/);
 assert.throws(()=>checkTables(oldCrm.filter(x=>x!=='leads'),'CRM_DB','preflight'),/partial schema/);
 const inspection=await inspectCloudflare({credentials:getCredentials(env),mode:'preflight',template,
  apiFetch:cloudflareMock({controlTables:oldControl,crmTables:oldCrm,
   leadColumns:['tenant_id','consent_status','dnd_status','interest_status','followup_at','customer_segment','plot_size_preference','visit_date_preference'],
   leadOptOutColumns:REQUIRED_COLUMNS.CRM_DB.lead_opt_out_events.filter(x=>x!=='captured_at')})});
 assert.deepEqual(inspection.modes,{CONTROL_DB:'control_global_suppressions_upgrade',CRM_DB:'crm_first_party_consent_upgrade'});
 const triggerRows=Object.entries(REQUIRED_GLOBAL_SUPPRESSION_TRIGGERS).map(([name,parts])=>({name,sql:parts.join(' ')}));
 assert.doesNotThrow(()=>checkGlobalSuppressionTriggers(triggerRows));
 assert.throws(()=>checkGlobalSuppressionTriggers(triggerRows.slice(1)),/Global suppression safety trigger/);
 assert.throws(()=>checkSafetyTriggers(mockTriggers.filter(x=>x.name!=='trg_lead_consent_claim_no_delete')),/trg_lead_consent_claim_no_delete/);
 const workflow=readFileSync('.github/workflows/deploy-production.yml','utf8');
 assert.ok(workflow.includes('migrations/control/0059_global_call_suppressions.sql'));
 assert.ok(workflow.includes('migrations/crm/0037_first_party_consent_claims.sql'));
 assert.ok(workflow.indexOf('migrations/crm/0036_ai_handoff_attempts.sql')<workflow.indexOf('migrations/crm/0037_first_party_consent_claims.sql'));
 assert.equal(workflow.includes('AR3D_CONSENT_BINDING_READY'),true);
 assert.ok(workflow.includes('Report consent authority readiness without enabling commercial dispatch'));
});
