/**
 * AR3D AI Calling — guarded main Cloudflare D1 preflight.
 * Pure checks below can be tested without credentials. Never prints tokens.
 * This script does not write to Cloudflare; the guarded main-only GitHub
 * workflow separately performs one-time fresh initialization and deployment.
 */
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const D1_NAME = Object.freeze({
  CONTROL_DB: 'ar3d-calling-control',
  CRM_DB: 'ar3d-calling-shared-crm',
});
export const PROPERTY_TABLES=Object.freeze([
  'properties','property_assets','campaign_property_settings','campaign_properties','property_media_shares',
]);
export const WHATSAPP_TABLES=Object.freeze([
  'whatsapp_rules','whatsapp_permissions','whatsapp_threads','whatsapp_messages','whatsapp_inbound_messages','whatsapp_event_receipts',
]);
export const CONTROL_WHATSAPP_TABLES=Object.freeze(['whatsapp_connections','whatsapp_webhook_batches','whatsapp_dispatch_ticks']);
export const INDUSTRY_DRAFT_TABLES=Object.freeze(['tenant_industry_profiles','ai_flow_definitions']);
export const INDUSTRY_SNAPSHOT_TABLES=Object.freeze(['ai_flow_snapshots','ai_flow_preview_reviews']);
export const INDUSTRY_CAMPAIGN_TABLES=Object.freeze(['industry_campaigns','industry_campaign_candidates','industry_recipient_reviews']);
const messagingUpgradeStates=['control_whatsapp_upgrade','control_whatsapp_queue_upgrade','crm_property_upgrade','crm_whatsapp_upgrade','crm_property_whatsapp_upgrade'];
const messagingMissingTables=state=>state==='control_whatsapp_upgrade'?CONTROL_WHATSAPP_TABLES:
  state==='control_whatsapp_queue_upgrade'?['whatsapp_dispatch_ticks']:
  state==='crm_property_upgrade'?PROPERTY_TABLES:state==='crm_whatsapp_upgrade'?WHATSAPP_TABLES:
  state==='crm_property_whatsapp_upgrade'?[...PROPERTY_TABLES,...WHATSAPP_TABLES]:[];
export const REQUIRED_TABLES = Object.freeze({
  CONTROL_DB: Object.freeze([
    ...CONTROL_WHATSAPP_TABLES,...INDUSTRY_DRAFT_TABLES,...INDUSTRY_SNAPSHOT_TABLES,'ai_behavior_versions','ai_behavior_reviews','ai_behavior_audio_assets','industry_launch_requests','calling_dispatch_pause_events','school_audio_preparations','whatsapp_platform',
    'tenants','tenant_keys','project_links','tenant_numbers','tenant_audit_events',
    'human_users','tenant_memberships','human_sessions','human_invitations',
    'human_login_limits','human_bootstrap_claim','human_ip_login_limits','human_mfa_settings','human_mfa_challenges','human_mfa_recovery_codes','provider_event_inbox','calling_script_bindings','calling_script_versions','company_profile_versions','calling_agent_publications','shared_voice_gateway','voice_call_routes','client_account_contacts','company_change_requests','scripted_phone_pilots','tenant_credit_budgets','tenant_credit_audit','tenant_minute_ledger','tenant_minute_holds','provider_financial_journal','tenant_credit_purchases','tenant_credit_topups','razorpay_topup_links','razorpay_adjustment_events','razorpay_monthly_plans','razorpay_subscriptions','razorpay_subscription_charges','razorpay_refund_recoveries','credit_gst_documents','razorpay_reconcile_jobs','razorpay_subscription_adjustment_events','razorpay_chargeback_recoveries','razorpay_chargeback_adjustments','ai_semantic_request_claims','credit_gst_irp_registrations','credit_packages','credit_package_orders','provider_safety_events','provider_cost_reservations','provider_cost_reconciliations','calling_dispatch_settings','calling_company_settings','calling_capacity_signals','calling_funding_settings','provider_balance_snapshots','provider_balance_covered_calls','provider_manual_funding_control','external_crm_connectors','ai_handoff_routes','global_call_suppressions'
  ]),
  CRM_DB: Object.freeze([
    ...PROPERTY_TABLES,...WHATSAPP_TABLES,...INDUSTRY_CAMPAIGN_TABLES,'industry_call_jobs','industry_funded_admissions','verified_industry_call_costs','industry_terminal_closures','industry_dispatch_releases','industry_notice_jobs','ai_behavior_call_jobs','ai_behavior_followups',
    'leads','agents','calls','site_visits','crm_audit_events',
    'lead_notes','conversation_simulations','lead_opt_out_events','lead_consent_evidence','lead_consent_claims','call_campaign_drafts','call_campaign_candidates','call_intent_proposals','calling_policies','calling_clearances','calling_runs','calling_jobs','scripted_call_results','lead_staff_assignments','verified_provider_call_costs','external_crm_sync_settings','external_crm_outbox','ai_handoff_attempts',
  ]),
});
export const REQUIRED_COLUMNS = Object.freeze({
  CONTROL_DB: Object.freeze({
    whatsapp_connections: Object.freeze(['tenant_id','messaging_account_id','phone_number_id','display_phone','verified_name','status','credentials_ciphertext','verify_token_hash','templates_json','webhook_verified_at','connected_at','updated_at','last_polled_at','revision']),
    whatsapp_webhook_batches: Object.freeze(['batch_hash','signature_hash','next_group','group_count','pending_phone_ids_json','received_at','updated_at','processed_at']),
    whatsapp_dispatch_ticks: Object.freeze(['slot_start_ms','claimed_at','finished_at','outcome']),
    tenant_industry_profiles: Object.freeze(['tenant_id','industry_code','revision','updated_by','updated_at']),
    ai_behavior_reviews: Object.freeze(['tenant_id','agent_id','revision','config_sha256','decision','reason','reviewed_by','reviewed_at']),
    ai_behavior_audio_assets: Object.freeze(['tenant_id','agent_id','revision','prompt_id','config_sha256','speech_sha256','source','state','reserved_micros','funding_sequence','claimed_by','claimed_at','finished_at','audio_sha256','byte_count','reviewed_by','reviewed_at','review_reason']),
    ai_behavior_versions: Object.freeze(['tenant_id','agent_id','revision','config_json','config_sha256','created_by','created_at']),
    ai_flow_definitions: Object.freeze(['tenant_id','id','template_id','industry_code','name','config_json','status','revision','created_by','created_at','updated_by','updated_at']),
    ai_flow_snapshots: Object.freeze(['tenant_id','id','flow_id','source_revision','template_id','config_json','graph_json','graph_sha256','compiler_version','status','created_by','created_at']),
    ai_flow_preview_reviews: Object.freeze(['tenant_id','snapshot_id','decision','review_note','reviewed_by','reviewed_at']),
    industry_launch_requests: Object.freeze(['tenant_id','id','snapshot_id','graph_sha256','purpose','requested_by','requested_at','state','decided_by','decided_at','review_reference']),
    tenants: Object.freeze(['id','plan_code','storage_mode','suspended_from_status']),
    human_users: Object.freeze(['id','global_role','password_hash']),
    human_sessions: Object.freeze(['token_hash','expires_at']),
    human_mfa_settings: Object.freeze(['user_id','recovery_generation_id','enabled_at']),
    human_mfa_recovery_codes: Object.freeze(['user_id','code_hash','used_at']),
    provider_event_inbox: Object.freeze(['tenant_id','provider','event_id','status']),
    company_profile_versions: Object.freeze(['tenant_id','revision','config_json','created_by','created_at']),
    calling_agent_publications: Object.freeze(['tenant_id','id','script_revision','profile_revision','prompt','greeting','provider_state','provider_version','provider_bot_id','provider_assistant_id']),
    shared_voice_gateway: Object.freeze(['id','bot_id','flow_id','template_assistant_id','template_version','guard_assistant_id','gateway_version','state','last_verified_at']),
    voice_call_routes: Object.freeze(['call_key','tenant_id','publication_id','job_id','operator_request_id','created_at','expires_at']),
    client_account_contacts: Object.freeze(['tenant_id','email','mobile_e164','created_by','created_at','updated_at']),
    scripted_phone_pilots: Object.freeze(['id','tenant_id','lead_id','lead_updated_at','actor_id','language','destination','caller','rate_slot','expires_at','phase','provider_call_id','provider_request_id','turn','survey_json','created_at','provider_account_id','job_id','hangup_at','duration_seconds']),
    company_change_requests: Object.freeze(['tenant_id','id','message','status','created_by','created_at','handled_by','handled_at','resolution_note']),
    tenant_credit_budgets: Object.freeze(['tenant_id','planned_paise','updated_by','updated_at']),
    tenant_credit_audit: Object.freeze(['id','tenant_id','actor','previous_paise','new_paise','reason','created_at']),
    tenant_minute_ledger: Object.freeze(['sequence','id','tenant_id','kind','delta_seconds','previous_seconds','balance_seconds','actor','reason','created_at']),
    provider_cost_reconciliations: Object.freeze(['tenant_id','job_id','provider','currency','actual_micros','journal_id','evidence_ref','actor','created_at']),
    provider_cost_reservations: Object.freeze(['tenant_id','job_id','reserved_seconds','plivo_currency','plivo_micros','sarvam_currency','sarvam_micros','created_at']),
    provider_safety_events: Object.freeze(['sequence','provider','kind','code','evidence_ref','actor','created_at']),
    credit_gst_irp_registrations: Object.freeze(['document_id','tenant_id','snapshot_sha256','payload_json','payload_sha256','approval_ref','created_by','created_at','state','posted_at','irn','ack_no','ack_date','signed_invoice','signed_qr','registered_at']),
    ai_semantic_request_claims: Object.freeze(['tenant_id','session_id','turn','day_utc','created_at','approval_ref','request_bytes']),
    razorpay_chargeback_adjustments: Object.freeze(['id','purchase_id','tenant_id','account_id','payment_id','refunded_paise','deducted_paise','net_loss_paise','previous_revision','previous_recovered_seconds','target_seconds','delta_seconds','evidence_json','evidence_digest','settlement_ref','actor','created_at']),
    razorpay_chargeback_recoveries: Object.freeze(['id','purchase_id','tenant_id','account_id','payment_id','refunded_paise','deducted_paise','net_loss_paise','target_seconds','applied_delta_seconds','evidence_json','evidence_digest','settlement_ref','actor','created_at']),
    razorpay_reconcile_jobs: Object.freeze(['kind','object_id','tenant_id','account_id','due_ms','generation','attempts','lease_id','lease_until','last_outcome','checked_ms']),
    razorpay_subscription_adjustment_events: Object.freeze(['account_id','event_digest','charge_id','tenant_id','payment_id','object_id','kind','amount_paise','provider_created_at','received_at']),
    credit_gst_documents: Object.freeze(['id','purchase_id','tenant_id','kind','supplier_gstin','fiscal_year','series','serial_no','document_no','issue_date','gross_paise','snapshot_json','snapshot_sha256','linked_voucher_id','approval_ref','reviewed_by','numbered_at','state','finalized_at','finalized_by','finalization_ref','pdf_base64','pdf_sha256']),
    razorpay_refund_recoveries: Object.freeze(['id','purchase_id','tenant_id','account_id','payment_id','refunded_paise','target_seconds','evidence_digest','verified_at','state','applied_delta_seconds','applied_at','applied_by']),
    razorpay_subscriptions: Object.freeze(['id','tenant_id','plan_id','account_id','provider_plan_id','amount_paise','purchased_seconds','total_count','created_by','created_at','expires_at','provider_id','checkout_url','status','cancel_requested_at','checked_at']),
    razorpay_subscription_charges: Object.freeze(['id','subscription_id','tenant_id','invoice_id','payment_id','order_id','billing_start','billing_end','amount_paise','purchased_seconds','paid_at','verified_at','state','credited_at']),
    razorpay_monthly_plans: Object.freeze(['id','account_id','provider_plan_id','name','amount_paise','purchased_seconds','total_count','verified_at','created_by','state','retired_by','retired_at']),
    razorpay_adjustment_events: Object.freeze(['account_id','event_digest','topup_id','tenant_id','payment_id','object_id','kind','amount_paise','provider_created_at','received_at']),
    credit_packages: Object.freeze(['id','name','amount_paise','purchased_seconds','published_by','published_at','state','retired_by','retired_at']),
    credit_package_orders: Object.freeze(['id','tenant_id','package_id','amount_paise','purchased_seconds','created_by','created_at','expires_at']),
    razorpay_topup_links: Object.freeze(['topup_id','tenant_id','account_id','amount_paise','purchased_seconds','expires_at','created_at','created_by','state','link_id','checkout_url','payment_id','order_id','paid_at','verified_at','credited_at','closed_at']),
    tenant_credit_topups: Object.freeze(['id','tenant_id','requested_seconds','requested_by','requested_at','state','quoted_paise','quoted_by','quoted_at','quote_expires_at','receipt_ref','submitted_by','submitted_at','closed_by','closed_at','close_reason']),
    tenant_credit_purchases: Object.freeze(['sequence','id','tenant_id','receipt_ref','paid_paise','purchased_seconds','previous_seconds','actor','created_at']),
    provider_financial_journal: Object.freeze(['sequence','id','provider','currency','kind','amount_micros','evidence_ref','reason','actor','created_at']),
    tenant_minute_holds: Object.freeze(['tenant_id','job_id','reserved_seconds','created_at','state','charged_seconds','evidence_ref','closed_at']),
    calling_script_bindings: Object.freeze(['tenant_id','bot_id','assistant_id','source_version']),
    calling_script_versions: Object.freeze(['tenant_id','id','revision','config_json','prompt','provider_state','provider_version']),
    human_ip_login_limits: Object.freeze(['ip_hash','attempt_count','blocked_until']),
    whatsapp_platform: Object.freeze(['id','app_id','config_id','secrets','verify_token_hash']),
    school_audio_preparations: Object.freeze(['tenant_id','launch_id','snapshot_id','graph_sha256','state','char_count','node_count','reserved_micros','rate_micros','funding_reference','attempted_nodes','claimed_by','claimed_at','deadline','manifest_json','manifest_sha256','reviewed_by','reviewed_at','review_reference']),
    calling_dispatch_pause_events: Object.freeze(['revision','paused','reason','actor','created_at']),
    calling_dispatch_settings: Object.freeze(['id','max_concurrent_calls','max_calls_per_company','updated_by','updated_at']),
    calling_company_settings: Object.freeze(['tenant_id','consent_mode','updated_by','updated_at']),
    calling_capacity_signals: Object.freeze(['provider','throttled_until','updated_at']),
    calling_funding_settings: Object.freeze(['id','mode','plivo_currency','plivo_pulse_micros','sarvam_currency','sarvam_pulse_micros','revision','evidence_ref','updated_by','updated_at']),
    provider_balance_snapshots: Object.freeze(['sequence','id','provider','currency','balance_micros','actor','created_at']),
    provider_balance_covered_calls: Object.freeze(['provider','tenant_id','job_id','snapshot_sequence']),
    provider_manual_funding_control: Object.freeze(['id','enabled','revision','updated_by','updated_at']),
    ai_handoff_routes: Object.freeze(['tenant_id','revision','state','staff_user_id','staff_number','consent_ref','provider_ref','expires_at','actor_id','created_at']),
    global_call_suppressions: Object.freeze(['mobile_e164','source','reason','actor','created_at']),
    external_crm_connectors: Object.freeze(['tenant_id','provider','state','settings_json','credential_ciphertext','test_state','tested_at','last_success_at','last_error_code','created_by','updated_by','created_at','updated_at']),
  }),
  CRM_DB: Object.freeze({
    ai_behavior_followups:Object.freeze(['tenant_id','job_id','lead_id','kind','state','created_at','closed_at','closed_by','resolution']),
    ai_behavior_call_jobs:Object.freeze(["tenant_id","id","lead_id","agent_id","revision","config_sha256","manifest_sha256","purpose_code","max_seconds","language","destination","lead_updated_at","review_sha256","consent_ref","dnd_ref","provider_ref","provider_account_id","caller","reviewed_by","reviewed_at","review_expires_at","state","actor_id","authorized_at","release_expires_at","claimed_at","session_id","revoked_at","revoked_by","updated_at","request_id","call_uuid","hangup_at","billed_seconds","connected_seconds","reported_amount","result","result_json","verified_at"]),
    industry_notice_jobs:Object.freeze(['tenant_id','id','lead_id','snapshot_id','graph_sha256','template_id','language','delivery_mode','destination','lead_updated_at','review_sha256','consent_ref','dnd_ref','provider_ref','private_speech_ref','reviewed_by','reviewed_at','review_expires_at','state','actor_id','authorized_at','release_expires_at','claimed_at','session_id','revoked_at','revoked_by','updated_at','request_id','call_uuid','hangup_at','billed_seconds','connected_seconds','reported_amount','result','verified_at']),
    industry_dispatch_releases:Object.freeze(['tenant_id','job_id','approved_by','approval_reference','approved_at','expires_at','state','session_id','claimed_at','updated_at']),
    industry_terminal_closures:Object.freeze(['tenant_id','job_id','session_id','provider_call_uuid','hangup_at','billed_seconds','settled_at','closed_at']),
    verified_industry_call_costs:Object.freeze(['tenant_id','job_id','session_id','provider_request_id','provider_call_uuid','reported_amount','billed_seconds','call_seconds','currency_status','hangup_at','verified_at']),
    industry_funded_admissions:Object.freeze(['tenant_id','job_id','lead_id','manifest_sha256','max_seconds','approved_by','approval_reference','approved_at','expires_at','state','claimed_at','finished_at','outcome']),
    industry_call_jobs:Object.freeze(['tenant_id','id','campaign_id','lead_id','review_revision','snapshot_id','graph_sha256','manifest_sha256','purpose','review_expires_at','state','created_by','created_at','cancelled_by','cancelled_at','cancel_reason']),
    industry_campaigns:Object.freeze(['tenant_id','id','launch_request_id','snapshot_id','graph_sha256','purpose','name','created_by','created_at','archived_by','archived_at']),
    industry_campaign_candidates:Object.freeze(['tenant_id','campaign_id','lead_id','added_by','added_at']),
    industry_recipient_reviews:Object.freeze(['tenant_id','campaign_id','lead_id','revision','decision','destination','lead_updated_at','consent_ref','dnd_ref','expires_at','reason','reviewed_by','reviewed_at']),
    properties: Object.freeze(['tenant_id','id','name','property_type','city','city_aliases_json','locality','locality_aliases_json','address','map_url','price_min_inr','price_max_inr','price_basis','size_min','size_max','size_unit','bhk','description','amenities','contact_name','contact_phone','website_url','status','revision','last_write_id','created_by','updated_by','created_at','updated_at']),
    property_assets: Object.freeze(['tenant_id','id','property_id','kind','file_name','content_type','size_bytes','object_key','active','created_by','created_at']),
    campaign_property_settings: Object.freeze(['tenant_id','campaign_id','revision','last_write_id','updated_by','updated_at']),
    campaign_properties: Object.freeze(['tenant_id','campaign_id','property_id','position']),
    property_media_shares: Object.freeze(['tenant_id','token_hash','asset_id','expires_at','created_at']),
    whatsapp_rules: Object.freeze(['tenant_id','enabled','enabled_at','first_delay_minutes','second_enabled','second_delay_hours','visit_reminder_enabled','template_name','template_language','followup_template_name','followup_template_language','visit_template_name','visit_template_language','daily_limit','cursor_at','cursor_job_id','updated_at','revision']),
    whatsapp_permissions: Object.freeze(['tenant_id','lead_id','status','source','reference','captured_at','actor','updated_at']),
    whatsapp_threads: Object.freeze(['tenant_id','lead_id','paused','last_inbound_at','updated_at']),
    whatsapp_messages: Object.freeze(['tenant_id','id','source_key','lead_id','campaign_id','property_id','visit_id','kind','due_at','status','reason','template_name','template_language','provider_message_id','source_at','payload_json','created_at','updated_at','submitted_at','delivered_at','read_at']),
    whatsapp_inbound_messages: Object.freeze(['tenant_id','id','lead_id','text','message_type','received_at']),
    whatsapp_event_receipts: Object.freeze(['tenant_id','event_key','payload_json','processed_at','received_at','cursor']),
    leads: Object.freeze(['tenant_id','consent_status','dnd_status','interest_status','followup_at',
      'customer_segment','plot_size_preference','visit_date_preference','lead_source_detail','lead_source_reference','enquiry_at']),
    lead_consent_claims: Object.freeze(['tenant_id','id','lead_id','destination','declared_status','consent_type','purpose_code','channel','evidence_reference','captured_at','expires_at','source_name','source_reference','submitted_by','submitted_at','review_status','reviewed_by','reviewed_at','review_reason']),
    conversation_simulations: Object.freeze(['tenant_id','state_json','expires_at']),
    lead_opt_out_events: Object.freeze(['tenant_id','id','lead_id','source','reason','actor','created_at']),
    lead_consent_evidence: Object.freeze(['tenant_id','lead_id','review_status','submitted_by']),
    call_campaign_drafts: Object.freeze(['tenant_id','status','language_mode']),
    call_campaign_candidates: Object.freeze(['tenant_id','campaign_id','lead_id']),
    agents: Object.freeze(['tenant_id','status','questions_json']),
    calling_policies: Object.freeze(['tenant_id','enabled','flow_id','expires_at','daily_limit','max_seconds']),
    calling_clearances: Object.freeze(['tenant_id','lead_id','purpose','expires_at']),
    calling_runs: Object.freeze(['tenant_id','id','campaign_id','state']),
    scripted_call_results: Object.freeze(['tenant_id','job_id','session_id','answers_json','saved_to_lead','captured_at']),
    calling_jobs: Object.freeze(['tenant_id','id','run_id','lead_id','state','provider_call_sid','reserved_at']),
    call_intent_proposals: Object.freeze(['tenant_id','id','campaign_id','lead_id','purpose','state','created_by','created_at']),
    lead_staff_assignments: Object.freeze(['tenant_id','lead_id','user_id','assigned_by','assigned_at']),
    verified_provider_call_costs: Object.freeze(['tenant_id','job_id','provider_call_uuid','reported_amount','billed_seconds','call_seconds','currency_status','verified_by','verified_at']),
    ai_handoff_attempts:Object.freeze(['tenant_id','job_id','id','session_id','route_revision','primary_uuid','staff_uuid','state','created_at','deadline','updated_at','reserved_seconds','offered_at','dial_status','optout_at','optout_saved_at','billed_seconds','connected_seconds','reported_amount','verified_at']),
    external_crm_sync_settings: Object.freeze(['tenant_id','enabled','config_version','updated_at']),
    external_crm_outbox: Object.freeze(['tenant_id','id','lead_id','event_type','source_updated_at','state','attempts','due_ms','lease_id','lease_until','last_http_status','last_error_code','created_at','delivered_at']),
  }),
});
const accountPattern = /^[a-f0-9]{32}$/i;
const databasePattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function getCredentials(input) {
  const credentials = {
    token: String(input.CLOUDFLARE_API_TOKEN || ''),
    account: String(input.CLOUDFLARE_ACCOUNT_ID || ''),
    control: String(input.CONTROL_DB_ID || ''),
    crm: String(input.CRM_DB_ID || ''),
  };
  if (credentials.token.length < 20 || !accountPattern.test(credentials.account) ||
      !databasePattern.test(credentials.control) || !databasePattern.test(credentials.crm) ||
      credentials.control.toLowerCase() === credentials.crm.toLowerCase()) {
    throw Error('Missing/invalid Cloudflare environment secrets. Account ID: 32 hex; D1 IDs: two distinct UUIDs.');
  }
  return credentials;
}

export function withMainWorkerCaller(template,internalCaller){
  if(!/^\\+9180\\d{8}$/.test(internalCaller||'')||!template||typeof template!=='object'||
     !template.vars||typeof template.vars!=='object'||Array.isArray(template.vars))
    throw Error('invalid_verified_080_caller');
  return {...template,vars:{...template.vars,AR3D_PLIVO_CALLER_NUMBER:internalCaller}};
}
export function makeMainConfig(template, credentials, internalCaller=template?.vars?.AR3D_PLIVO_CALLER_NUMBER) {
  // Lock this Worker to its one explicitly approved custom hostname only.
  // Never accept wildcard routes or another AR3D project's hostname.
  const domainRoutes = template?.routes;
  const onlyCallingDomain = Array.isArray(domainRoutes) && domainRoutes.length === 1 &&
    domainRoutes[0]?.pattern === 'aicalling.ar3dstudio.in' &&
    domainRoutes[0]?.custom_domain === true &&
    Object.keys(domainRoutes[0]).length === 2;
  // The existing 080 caller is used for the verified internal pilot and
  // non-promotional service/enquiry follow-ups. Promotional and BFSI calls
  // still require their separate 140/1600 routes; syntax is not route approval.
  // Enable the deployed School product switch per owner direction.
  // This does not supply carrier, funding or recipient authorization.
  // The shared persistent emergency pause remains effective.
  // Reject any other variable before a remote write.
  const verified080InternalCaller = typeof internalCaller==='string'&&/^\+9180\d{8}$/.test(internalCaller);
  const onlyApprovedCaller = template?.vars && verified080InternalCaller &&
    Object.keys(template.vars).length === 2 &&
    template.vars.AR3D_PLIVO_CALLER_NUMBER === internalCaller &&
    template.vars.AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED === 'enabled';
  // Reuse the existing minute schedule. WhatsApp runs through one dedicated
  // queue consumer, keeping its D1 budget separate without another cron slot.
  const onlyCallingCrons = template?.triggers &&
    Object.keys(template.triggers).length === 1 &&
    Array.isArray(template.triggers.crons) &&
    template.triggers.crons.length === 1 &&
    template.triggers.crons[0] === '* * * * *';
  const exactRow=(row,expected)=>row&&Object.keys(row).length===Object.keys(expected).length&&
    Object.entries(expected).every(([key,value])=>row[key]===value);
  const onlyDedicatedQueues=template?.queues&&Object.keys(template.queues).length===2&&
    Array.isArray(template.queues.producers)&&template.queues.producers.length===2&&
    exactRow(template.queues.producers[0],{binding:'WHATSAPP_TICKS',queue:'ar3d-calling-whatsapp'})&&
    exactRow(template.queues.producers[1],{binding:'BEHAVIOR_TICKS',queue:'ar3d-calling-behavior'})&&
    Array.isArray(template.queues.consumers)&&template.queues.consumers.length===2&&
    exactRow(template.queues.consumers[0],{queue:'ar3d-calling-whatsapp',max_batch_size:1,max_batch_timeout:1,max_retries:2,max_concurrency:1,retry_delay:60})&&
    exactRow(template.queues.consumers[1],{queue:'ar3d-calling-behavior',max_batch_size:1,max_batch_timeout:1,max_retries:2,max_concurrency:4,retry_delay:60});
  if (template?.name !== 'ar3d-ai-calling' || template.main !== './src/index.mjs' ||
      template.route || !onlyCallingDomain || !onlyCallingCrons || !onlyDedicatedQueues || !onlyApprovedCaller || template.services ||
      !Array.isArray(template.d1_databases) || template.d1_databases.length !== 2 ||
      !Array.isArray(template.r2_buckets) || template.r2_buckets.length !== 1) {
    throw Error('Unsafe Worker template: wrong project, routes, resources or entry point.');
  }
  for (const [key, name] of Object.entries(D1_NAME)) {
    const row = template.d1_databases.find(item => item.binding === key);
    if (!row || row.database_name !== name) throw Error('Unexpected D1 binding: ' + key);
  }
  const bucket = template.r2_buckets[0];
  if (bucket.binding !== 'RECORDINGS' || bucket.bucket_name !== 'ar3d-calling-recordings')
    throw Error('Wrong main R2 bucket name');
  return {
    ...template,
    workers_dev: true,
    d1_databases: template.d1_databases.map(row => ({
      ...row,
      database_id: row.binding === 'CONTROL_DB' ? credentials.control : credentials.crm,
    })),
  };
}


/**
 * Check the safety-critical CRM triggers, not merely tables with expected
 * names. An incomplete migration must never be treated as deploy-ready.
 * This is not a substitute for manual data integrity and security review.
 */
export const REQUIRED_SAFETY_TRIGGERS = Object.freeze({
  trg_prevent_lead_opt_out_reversal: ['before update','on leads','lead_opt_out_events','raise(abort'],
  trg_block_unverified_consent_update: ['before update','on leads','raise(abort'],
  trg_block_unverified_consent_insert: ['before insert on leads','raise(abort'],
  trg_no_call_launch: ['before insert on calls','raise(abort'],
  trg_agents_block_active_insert: ['before insert on agents','raise(abort'],
  trg_agents_block_active_update: ['before update of status on agents','raise(abort'],
  trg_call_intent_proposal_immutable: ['before update on call_intent_proposals','raise(abort'],
  trg_call_intent_proposal_no_provider: ['before insert on call_intent_proposals','raise(abort'],
  trg_lead_consent_claim_update: ['before update on lead_consent_claims','old.review_status','raise(abort'],
  trg_lead_consent_claim_no_delete: ['before delete on lead_consent_claims','raise(abort'],
});

export const REQUIRED_HANDOFF_ATTEMPT_TRIGGERS=Object.freeze({
 trg_handoff_attempt_insert:['before insert on ai_handoff_attempts','ai_behavior_call_jobs','raise(abort'],
 trg_handoff_attempt_update:['before update on ai_handoff_attempts','old.state','old.staff_uuid','raise(abort'],
 trg_handoff_attempt_delete:['before delete on ai_handoff_attempts','raise(abort']
});
export function checkHandoffAttemptTriggers(records){
 const rows=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_HANDOFF_ATTEMPT_TRIGGERS))if(parts.some(p=>!rows.get(name)?.includes(p)))throw Error('Handoff attempt safety trigger missing or invalid: '+name);
}
export const REQUIRED_HANDOFF_ROUTE_TRIGGERS=Object.freeze({
 trg_handoff_route_insert:['before insert on ai_handoff_routes','max(revision)','tenant_memberships','human_mfa_settings','raise(abort'],
 trg_handoff_route_no_update:['before update on ai_handoff_routes','raise(abort'],
 trg_handoff_route_no_delete:['before delete on ai_handoff_routes','raise(abort'],
 trg_handoff_route_audit:['after insert on ai_handoff_routes','insert into tenant_audit_events']
});
export function checkHandoffRouteTriggers(records){
 const rows=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_HANDOFF_ROUTE_TRIGGERS))if(parts.some(p=>!rows.get(name)?.includes(p)))throw Error('Handoff route trigger missing or invalid: '+name);
}
export const REQUIRED_EXTERNAL_CRM_TRIGGERS=Object.freeze({
 trg_external_crm_outbox_lead_insert:Object.freeze(['after insert on leads','external_crm_sync_settings','enabled=1','insert into external_crm_outbox','lead.upsert']),
 trg_external_crm_outbox_lead_update:Object.freeze(['after update of name,mobile_e164','on leads','external_crm_sync_settings','enabled=1','insert into external_crm_outbox','lead.upsert']),
 trg_external_crm_outbox_erasure:Object.freeze(['after insert on customer_erasure_receipts','external_crm_sync_settings','enabled=1','insert into external_crm_outbox','lead.erased'])
});
export function checkExternalCrmTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid external CRM trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_EXTERNAL_CRM_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('External CRM outbox trigger missing or invalid: '+name);
 }
}

export const REQUIRED_MINUTE_LEDGER_TRIGGERS=Object.freeze({
 trg_minute_ledger_no_update:['before update on tenant_minute_ledger','raise(abort'],
 trg_minute_ledger_no_delete:['before delete on tenant_minute_ledger','raise(abort'],
 trg_minute_ledger_chain:['before insert on tenant_minute_ledger','new.previous_seconds','new.tenant_id','order by sequence desc','raise(abort']
});
export const REQUIRED_HOLD_TRIGGERS=Object.freeze({
 trg_minute_hold_insert:['before insert on tenant_minute_holds','new.reserved_seconds','raise(abort'],
 trg_minute_hold_close:['before update on tenant_minute_holds','old.state','raise(abort'],
 trg_minute_hold_delete:['before delete on tenant_minute_holds','raise(abort'],
 trg_minute_ledger_commitments:['before insert on tenant_minute_ledger','new.balance_seconds','tenant_minute_holds','raise(abort']
});
export const REQUIRED_PROVIDER_JOURNAL_TRIGGERS=Object.freeze({
 trg_provider_journal_no_update:['before update on provider_financial_journal','raise(abort'],
 trg_provider_journal_no_delete:['before delete on provider_financial_journal','raise(abort'],
 trg_provider_journal_opening_first:['before insert on provider_financial_journal','new.kind','raise(abort']
});
export const REQUIRED_PURCHASE_TRIGGERS=Object.freeze({
 trg_credit_purchase_no_update:['before update on tenant_credit_purchases','raise(abort'],
 trg_credit_purchase_no_delete:['before delete on tenant_credit_purchases','raise(abort'],
 trg_credit_purchase_allocate:['after insert on tenant_credit_purchases','insert into tenant_minute_ledger','new.purchased_seconds','new.previous_seconds','raise(abort']
});
export const REQUIRED_PROVIDER_SAFETY_TRIGGERS=Object.freeze({
 trg_provider_safety_no_update:['before update on provider_safety_events','raise(abort'],
 trg_provider_safety_no_delete:['before delete on provider_safety_events','raise(abort']
});
export const REQUIRED_PROVIDER_RESERVE_TRIGGERS=Object.freeze({
 trg_provider_reserve_hold:['after insert on provider_cost_reservations','insert into tenant_minute_holds','new.reserved_seconds'],
 trg_provider_reserve_no_update:['before update on provider_cost_reservations','raise(abort'],
 trg_provider_reserve_no_delete:['before delete on provider_cost_reservations','raise(abort']
});
export const REQUIRED_PROVIDER_RECONCILE_TRIGGERS=Object.freeze({
 trg_provider_cost_reconcile_validate:['before insert on provider_cost_reconciliations','tenant_minute_holds','provider_financial_journal','raise(abort'],
 trg_provider_cost_reconcile_overrun:['after insert on provider_cost_reconciliations','insert into provider_safety_events','cost_over_reserve'],
 trg_provider_cost_reconcile_no_update:['before update on provider_cost_reconciliations','raise(abort'],
 trg_provider_cost_reconcile_no_delete:['before delete on provider_cost_reconciliations','raise(abort'],
 trg_provider_cost_zero_evidence_guard:['before insert on provider_financial_journal','provider_cost_reconciliations','raise(abort']
});
export const REQUIRED_FUNDING_SETTINGS_TRIGGERS=Object.freeze({
 trg_calling_funding_no_delete:['before delete on calling_funding_settings','raise(abort'],
 trg_calling_funding_revision:['before update on calling_funding_settings','new.revision<>old.revision+1','raise(abort']
});
export const REQUIRED_MANUAL_BALANCE_TRIGGERS=Object.freeze({
 trg_provider_balance_no_update:['before update on provider_balance_snapshots','raise(abort'],
 trg_provider_balance_no_delete:['before delete on provider_balance_snapshots','raise(abort'],
 trg_provider_balance_cover_validate:['before insert on provider_balance_covered_calls','provider_balance_snapshots','tenant_minute_holds',"h.state='settled'","'-60 seconds'",'raise(abort'],
 trg_provider_balance_cover_no_update:['before update on provider_balance_covered_calls','raise(abort'],
 trg_provider_balance_cover_no_delete:['before delete on provider_balance_covered_calls','raise(abort'],
 trg_provider_manual_control_no_delete:['before delete on provider_manual_funding_control','raise(abort'],
 trg_provider_manual_control_revision:['before update on provider_manual_funding_control','new.revision<>old.revision+1','raise(abort']
});
export function checkManualBalanceTriggers(records){
 const map=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_MANUAL_BALANCE_TRIGGERS))if(parts.some(p=>!map.get(name)?.includes(p)))throw Error('Manual balance safety trigger missing or invalid: '+name);
}
export function checkFundingSettingsTriggers(records){
 const map=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_FUNDING_SETTINGS_TRIGGERS))if(parts.some(p=>!map.get(name)?.includes(p)))throw Error('Calling funding settings safety trigger missing or invalid: '+name);
}
export function checkProviderReconcileTriggers(records){
 const map=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_PROVIDER_RECONCILE_TRIGGERS))if(parts.some(p=>!map.get(name)?.includes(p)))throw Error('Provider reconciliation safety trigger missing or invalid: '+name);
}
export function checkProviderReserveTriggers(records){
 const map=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_PROVIDER_RESERVE_TRIGGERS))if(parts.some(p=>!map.get(name)?.includes(p)))throw Error('Provider reservation safety trigger missing or invalid: '+name);
}
export function checkProviderSafetyTriggers(records){
 const map=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_PROVIDER_SAFETY_TRIGGERS))if(parts.some(p=>!map.get(name)?.includes(p)))throw Error('Provider safety trigger missing or invalid: '+name);
}
export function checkPurchaseTriggers(records){
 const map=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_PURCHASE_TRIGGERS))if(parts.some(p=>!map.get(name)?.includes(p)))throw Error('Credit purchase safety trigger missing or invalid: '+name);
}
export function checkProviderJournalTriggers(records){
 const map=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_PROVIDER_JOURNAL_TRIGGERS))if(parts.some(p=>!map.get(name)?.includes(p)))throw Error('Provider journal safety trigger missing or invalid: '+name);
}
export function checkHoldTriggers(records){
 const map=new Map(records.map(r=>[r.name,String(r.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_HOLD_TRIGGERS))if(parts.some(p=>!map.get(name)?.includes(p)))throw Error('Minute hold safety trigger missing or invalid: '+name);
}
export function checkMinuteLedgerTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid minute ledger trigger inspection');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_MINUTE_LEDGER_TRIGGERS)){
  if(parts.some(p=>!rows.get(name)?.includes(p)))throw Error('Minute ledger safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_AI_BEHAVIOR_VOICE_TRIGGERS=Object.freeze({
 trg_ai_behavior_review_insert:Object.freeze(['before insert','on ai_behavior_reviews','v.created_by<>new.reviewed_by','raise(abort']),
 trg_ai_behavior_review_immutable:Object.freeze(['before update','on ai_behavior_reviews','raise(abort']),
 trg_ai_behavior_review_no_delete:Object.freeze(['before delete','on ai_behavior_reviews','raise(abort']),
 trg_ai_behavior_audio_insert:Object.freeze(['before insert','on ai_behavior_audio_assets',"new.state<>'claimed'","r.decision='approved'",'raise(abort']),
 trg_ai_behavior_audio_transition:Object.freeze(['before update','on ai_behavior_audio_assets','new.reserved_micros<>old.reserved_micros',"old.state='claimed'","old.state='ready'",'raise(abort']),
 trg_ai_behavior_audio_no_delete:Object.freeze(['before delete','on ai_behavior_audio_assets','raise(abort'])
});
export function checkAiBehaviorVoiceTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_AI_BEHAVIOR_VOICE_TRIGGERS))
  if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('AI behavior voice safety trigger missing or invalid: '+name);
}
export const REQUIRED_CREDIT_PACKAGE_TRIGGERS=Object.freeze({
 trg_credit_package_insert:['before insert on credit_packages',"new.state<>'active'","global_role='super_admin'",'raise(abort'],
 trg_credit_package_retire:['before update on credit_packages','new.amount_paise<>old.amount_paise',"new.state<>'retired'",'raise(abort'],
 trg_credit_package_no_delete:['before delete on credit_packages','raise(abort'],
 trg_credit_package_order_insert:['before insert on credit_package_orders','p.amount_paise=new.amount_paise',"m.role='client_admin'",'tenant_credit_topups','raise(abort'],
 trg_credit_package_order_quote:['after insert on credit_package_orders','insert into tenant_credit_topups',"set state='quoted'",'new.amount_paise','raise(abort'],
 trg_credit_package_order_update:['before update on credit_package_orders','raise(abort'],
 trg_credit_package_order_delete:['before delete on credit_package_orders','raise(abort']
});
export function checkCreditPackageTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_CREDIT_PACKAGE_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('Credit package safety trigger missing or invalid: '+name);
}
export const REQUIRED_CHARGEBACK_ADJUSTMENT_TRIGGERS=Object.freeze({
 trg_razorpay_legacy_chargeback_freeze:['before insert on razorpay_chargeback_recoveries','raise(abort'],
 trg_razorpay_chargeback_adjustment_insert:['before insert on razorpay_chargeback_adjustments','new.previous_revision<>','new.previous_recovered_seconds<>coalesce','new.refunded_paise<>coalesce','sum(a.delta_seconds)','p.tenant_id=new.tenant_id','new.target_seconds=(p.purchased_seconds*new.net_loss_paise)/p.paid_paise',"json_extract(x.value,'$.status')='won'",'raise(abort'],
 trg_razorpay_chargeback_adjustment_update:['before update on razorpay_chargeback_adjustments','raise(abort'],
 trg_razorpay_chargeback_adjustment_delete:['before delete on razorpay_chargeback_adjustments','raise(abort'],
 trg_razorpay_chargeback_adjustment_ledger:['after insert on razorpay_chargeback_adjustments','insert into tenant_minute_ledger','-new.delta_seconds',"then 'allocation' else 'recovery'"]
});
export const REQUIRED_GST_IRP_TRIGGERS=Object.freeze({
 trg_gst_irp_insert:['before insert on credit_gst_irp_registrations','d.tenant_id=new.tenant_id','d.snapshot_sha256=new.snapshot_sha256','raise(abort'],
 trg_gst_irp_update:['before update on credit_gst_irp_registrations','new.payload_sha256<>old.payload_sha256',"old.state='posting'",'raise(abort'],
 trg_gst_irp_delete:['before delete on credit_gst_irp_registrations','raise(abort'],
 trg_gst_irp_document_gate:['before update on credit_gst_documents',"new.state='issued'","i.state='registered'",'raise(abort']
});
export function checkGstIrpTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_GST_IRP_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('GST IRP safety trigger missing: '+name);
}
export const REQUIRED_SEMANTIC_CLAIM_TRIGGERS=Object.freeze({
 trg_ai_semantic_claim_insert:['before insert on ai_semantic_request_claims','new.tenant_id','new.session_id','new.turn','day_utc=new.day_utc','>=1000','>=20','>=40','session_id=new.session_id','created_at>new.created_at-30000','created_at>new.created_at-60000',
  "json_extract(s.survey_json,'$.phonemeta.mode')='ai_behavior_call_v1'",
  "json_extract(s.survey_json,'$.phonemeta.streamstate')='claimed'","s.phase='question'",'raise(abort'],
 trg_ai_semantic_claim_update:['before update on ai_semantic_request_claims','raise(abort'],
 trg_ai_semantic_claim_delete:['before delete on ai_semantic_request_claims','raise(abort']
});
export function checkSemanticClaimTriggers(records,{requireGrounded=false}={}){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const name of ['trg_ai_semantic_claim_update','trg_ai_semantic_claim_delete'])
  if(REQUIRED_SEMANTIC_CLAIM_TRIGGERS[name].some(part=>!map.get(name)?.includes(part)))throw Error('Semantic claim guard missing: '+name);
 const insert=map.get('trg_ai_semantic_claim_insert')||'';
 const grounded=REQUIRED_SEMANTIC_CLAIM_TRIGGERS.trg_ai_semantic_claim_insert.every(part=>insert.includes(part));
 if(grounded)return true;
 const legacy=['before insert on ai_semantic_request_claims','new.tenant_id','new.session_id','new.turn','>=1000','>=2','raise(abort'].every(part=>insert.includes(part));
 if(!requireGrounded&&legacy)return false;
 throw Error('Grounded semantic claim guard missing: trg_ai_semantic_claim_insert');
}
export function checkChargebackAdjustmentTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_CHARGEBACK_ADJUSTMENT_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('Chargeback adjustment safety trigger missing or invalid: '+name);
 if(!map.get('trg_razorpay_refund_recovery_update')?.includes('razorpay_chargeback_adjustments a'))throw Error('Chargeback adjustment missing refund net recovery guard');
}
export const REQUIRED_BILLING_RECONCILE_TRIGGERS=Object.freeze({
 trg_razorpay_chargeback_insert:['before insert on razorpay_chargeback_recoveries','new.target_seconds=(p.purchased_seconds*new.net_loss_paise)/p.paid_paise','sum(r.applied_delta_seconds)','sum(c.applied_delta_seconds)','raise(abort'],
 trg_razorpay_chargeback_update:['before update on razorpay_chargeback_recoveries','raise(abort'],
 trg_razorpay_chargeback_delete:['before delete on razorpay_chargeback_recoveries','raise(abort'],
 trg_razorpay_chargeback_ledger:['after insert on razorpay_chargeback_recoveries','insert into tenant_minute_ledger','new.applied_delta_seconds>0'],
 trg_razorpay_reconcile_insert:['before insert on razorpay_reconcile_jobs','p.tenant_id=new.tenant_id','p.account_id=new.account_id','raise(abort'],
 trg_razorpay_reconcile_update:['before update on razorpay_reconcile_jobs','new.generation<old.generation','new.account_id<>old.account_id','raise(abort'],
 trg_razorpay_reconcile_delete:['before delete on razorpay_reconcile_jobs','raise(abort'],
 trg_razorpay_reconcile_topup:['after insert on razorpay_topup_links','insert into razorpay_reconcile_jobs'],
 trg_razorpay_reconcile_subscription:['after update on razorpay_subscriptions','old.provider_id is null','insert into razorpay_reconcile_jobs'],
 trg_razorpay_reconcile_refund:['after insert on razorpay_refund_recoveries','insert into razorpay_reconcile_jobs','generation=generation+1'],
 trg_razorpay_subscription_adjustment_insert:['before insert on razorpay_subscription_adjustment_events','c.tenant_id=new.tenant_id','s.account_id=new.account_id','raise(abort'],
 trg_razorpay_subscription_adjustment_update:['before update on razorpay_subscription_adjustment_events','raise(abort'],
 trg_razorpay_subscription_adjustment_delete:['before delete on razorpay_subscription_adjustment_events','raise(abort']
});
export function checkBillingReconcileTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_BILLING_RECONCILE_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('Billing reconciliation safety trigger missing or invalid: '+name);
 if(!map.get('trg_razorpay_refund_recovery_update')?.includes('razorpay_chargeback_recoveries c'))throw Error('Billing reconciliation safety trigger missing combined recovery guard');
}
export const REQUIRED_GST_DOCUMENT_TRIGGERS=Object.freeze({
 trg_credit_gst_document_insert:['before insert on credit_gst_documents','new.serial_no<>1+coalesce','p.tenant_id=new.tenant_id','new.linked_voucher_id','raise(abort'],
 trg_credit_gst_document_update:['before update on credit_gst_documents',"old.state<>'numbered'",'new.snapshot_sha256<>old.snapshot_sha256','raise(abort'],
 trg_credit_gst_document_delete:['before delete on credit_gst_documents','raise(abort']
});
export function checkGstDocumentTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_GST_DOCUMENT_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('GST document safety trigger missing or invalid: '+name);
}
export const REQUIRED_RAZORPAY_SUBSCRIPTION_TRIGGERS=Object.freeze({
 trg_razorpay_refund_recovery_insert:['before insert on razorpay_refund_recoveries','new.target_seconds=(p.purchased_seconds*new.refunded_paise)/p.paid_paise','p.tenant_id=new.tenant_id','raise(abort'],
 trg_razorpay_refund_recovery_update:['before update on razorpay_refund_recoveries',"new.state<>'applied'",'sum(r.applied_delta_seconds)','raise(abort'],
 trg_razorpay_refund_recovery_delete:['before delete on razorpay_refund_recoveries','raise(abort'],
 trg_razorpay_refund_recovery_ledger:['after update on razorpay_refund_recoveries','insert into tenant_minute_ledger',"new.applied_delta_seconds>0"],
 trg_razorpay_subscription_insert:['before insert on razorpay_subscriptions',"new.status<>'creating'","m.role='client_admin'",'raise(abort'],
 trg_razorpay_subscription_update:['before update on razorpay_subscriptions','new.amount_paise<>old.amount_paise','new.provider_id is not old.provider_id','raise(abort'],
 trg_razorpay_subscription_delete:['before delete on razorpay_subscriptions','raise(abort'],
 trg_razorpay_subscription_charge_insert:['before insert on razorpay_subscription_charges','s.tenant_id=new.tenant_id','s.total_count','raise(abort'],
 trg_razorpay_subscription_charge_update:['before update on razorpay_subscription_charges',"new.state<>'credited'",'new.payment_id<>old.payment_id','raise(abort'],
 trg_razorpay_subscription_charge_delete:['before delete on razorpay_subscription_charges','raise(abort'],
 trg_razorpay_subscription_credit:['after update on razorpay_subscription_charges',"old.state='captured' and new.state='credited'",'insert into tenant_credit_purchases','raise(abort']
});
export function checkRazorpaySubscriptionTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_RAZORPAY_SUBSCRIPTION_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('Recurring subscription safety trigger missing or invalid: '+name);
 if(!map.get('trg_razorpay_purchase_guard')?.includes('razorpay_subscription_charges c'))throw Error('Recurring purchase guard missing');
}
export const REQUIRED_RAZORPAY_MONTHLY_PLAN_TRIGGERS=Object.freeze({
 trg_razorpay_monthly_plan_insert:['before insert on razorpay_monthly_plans',"new.state<>'prepared'","global_role='super_admin'",'raise(abort'],
 trg_razorpay_monthly_plan_retire:['before update on razorpay_monthly_plans','new.amount_paise<>old.amount_paise','new.total_count<>old.total_count',"new.state<>'retired'",'raise(abort'],
 trg_razorpay_monthly_plan_delete:['before delete on razorpay_monthly_plans','raise(abort']
});
export function checkRazorpayMonthlyPlanTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_RAZORPAY_MONTHLY_PLAN_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('Razorpay monthly plan safety trigger missing or invalid: '+name);
}
export const REQUIRED_RAZORPAY_ADJUSTMENT_TRIGGERS=Object.freeze({
 trg_razorpay_adjustment_insert:['before insert on razorpay_adjustment_events','p.payment_id=new.payment_id','p.tenant_id=new.tenant_id','raise(abort'],
 trg_razorpay_adjustment_update:['before update on razorpay_adjustment_events','raise(abort'],
 trg_razorpay_adjustment_delete:['before delete on razorpay_adjustment_events','raise(abort']
});
export function checkRazorpayAdjustmentTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_RAZORPAY_ADJUSTMENT_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('Razorpay adjustment safety trigger missing or invalid: '+name);
}
export const REQUIRED_RAZORPAY_TRIGGERS=Object.freeze({
 trg_razorpay_actor_update:['before update on human_users',"old.id='system:razorpay'",'raise(abort'],
 trg_razorpay_actor_delete:['before delete on human_users',"old.id='system:razorpay'",'raise(abort'],
 trg_razorpay_link_insert:['before insert on razorpay_topup_links',"new.state<>'creating'",'q.quoted_paise=new.amount_paise','raise(abort'],
 trg_razorpay_link_transition:['before update on razorpay_topup_links','new.amount_paise<>old.amount_paise',"old.state='captured' and new.state='credited'",'raise(abort'],
 trg_razorpay_link_delete:['before delete on razorpay_topup_links','raise(abort'],
 trg_razorpay_topup_guard:['before update on tenant_credit_topups',"new.submitted_by='system:razorpay'","p.state<>'closed'",'raise(abort'],
 trg_razorpay_purchase_guard:['before insert on tenant_credit_purchases',"p.state='credited'",'new.paid_paise=p.amount_paise',"upper(substr(new.receipt_ref,1,4))='pay_'",'raise(abort'],
 trg_razorpay_credit:['after update on razorpay_topup_links',"old.state='captured' and new.state='credited'",'insert into tenant_credit_purchases','receipt_ref=upper(new.payment_id)','raise(abort']
});
export function checkRazorpayTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_RAZORPAY_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('Razorpay safety trigger missing or invalid: '+name);
}
export const REQUIRED_TOPUP_TRIGGERS=Object.freeze({
 trg_topup_insert:['before insert on tenant_credit_topups',"new.state<>'requested'",'raise(abort'],
 trg_topup_transition:['before update on tenant_credit_topups','new.requested_seconds<>old.requested_seconds',"new.state='credited'",'tenant_credit_purchases','raise(abort'],
 trg_topup_no_delete:['before delete on tenant_credit_topups','raise(abort'],
 trg_topup_purchase_guard:['before insert on tenant_credit_purchases','q.tenant_id=new.tenant_id','q.receipt_ref=new.receipt_ref','q.quoted_paise=new.paid_paise','raise(abort'],
 trg_topup_purchase_close:['after insert on tenant_credit_purchases',"set state='credited'","where id=new.id and state='submitted'"]
});
export function checkTopupTriggers(records){
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_TOPUP_TRIGGERS))if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('Credit top-up safety trigger missing or invalid: '+name);
}
export const REQUIRED_AI_BEHAVIOR_TRIGGERS=Object.freeze({
 trg_ai_behavior_version_sequence:Object.freeze(['before insert','on ai_behavior_versions','new.revision<>coalesce','raise(abort']),
 trg_ai_behavior_version_immutable:Object.freeze(['before update','on ai_behavior_versions','raise(abort']),
 trg_ai_behavior_version_no_delete:Object.freeze(['before delete','on ai_behavior_versions','raise(abort'])
});
export function checkAiBehaviorTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid AI behavior trigger inspection');
 const map=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_AI_BEHAVIOR_TRIGGERS))
  if(parts.some(part=>!map.get(name)?.includes(part)))throw Error('AI behavior version safety trigger missing or invalid: '+name);
}
export const REQUIRED_INDUSTRY_SNAPSHOT_TRIGGERS=Object.freeze({
  trg_ai_flow_snapshot_immutable:Object.freeze(['before update','on ai_flow_snapshots','raise(abort']),
  trg_ai_flow_snapshot_no_delete:Object.freeze(['before delete','on ai_flow_snapshots','raise(abort']),
  trg_ai_flow_review_immutable:Object.freeze(['before update','on ai_flow_preview_reviews','raise(abort']),
  trg_ai_flow_review_no_delete:Object.freeze(['before delete','on ai_flow_preview_reviews','raise(abort'])
});
export function checkIndustrySnapshotTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid simulation snapshot trigger inspection.');
 const triggers=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_INDUSTRY_SNAPSHOT_TRIGGERS)){
  const sql=triggers.get(name);
  if(!sql||parts.some(x=>!sql.includes(x)))
   throw Error('Control simulation snapshot immutability trigger missing or invalid: '+name+'. Deployment refused.');
 }
}
export const REQUIRED_SCHOOL_AUDIO_TRIGGERS=Object.freeze({
 trg_school_audio_insert:Object.freeze(['before insert','on school_audio_preparations',"new.state<>'claimed'",'raise(abort']),
 trg_school_audio_update:Object.freeze(['before update','on school_audio_preparations','new.reserved_micros<>old.reserved_micros','new.attempted_nodes=old.attempted_nodes+1','raise(abort']),
 trg_school_audio_delete:Object.freeze(['before delete','on school_audio_preparations','raise(abort'])
});
export function checkSchoolAudioTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid School audio trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_SCHOOL_AUDIO_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('School audio safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_DISPATCH_PAUSE_TRIGGERS=Object.freeze({
 trg_dispatch_pause_sequence:Object.freeze(['before insert','on calling_dispatch_pause_events','max(revision)','new.paused=coalesce','raise(abort']),
 trg_dispatch_pause_no_update:Object.freeze(['before update','on calling_dispatch_pause_events','raise(abort']),
 trg_dispatch_pause_no_delete:Object.freeze(['before delete','on calling_dispatch_pause_events','raise(abort'])
});
export function checkDispatchPauseTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid dispatch pause trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_DISPATCH_PAUSE_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Dispatch pause safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_INDUSTRY_LAUNCH_TRIGGERS=Object.freeze({
 trg_industry_launch_request_guard:Object.freeze(['before update','on industry_launch_requests',"old.state<>'requested'",'raise(abort']),
 trg_industry_launch_request_no_delete:Object.freeze(['before delete','on industry_launch_requests','raise(abort'])
});
export function checkIndustryLaunchTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid industry launch trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_INDUSTRY_LAUNCH_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Industry launch request safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_BEHAVIOR_FOLLOWUP_TRIGGERS=Object.freeze({
 trg_behavior_followup_insert:Object.freeze(['before insert','on ai_behavior_followups',"j.state='settled'",'from lead_opt_out_events','raise(abort']),
 trg_behavior_followup_update:Object.freeze(['before update','on ai_behavior_followups',"old.state<>'open'","new.state<>'closed'",'raise(abort']),
 trg_behavior_followup_delete:Object.freeze(['before delete','on ai_behavior_followups','raise(abort']),
 trg_behavior_followup_settled:Object.freeze(['after update of state','on ai_behavior_call_jobs',"old.state='receipt'","new.state='settled'",'insert into ai_behavior_followups','from lead_opt_out_events']),
 trg_behavior_followup_note:Object.freeze(['after insert','on ai_behavior_followups','insert into lead_notes','insert into crm_audit_events']),
 trg_behavior_followup_closed:Object.freeze(['after update of state','on ai_behavior_followups','insert into crm_audit_events'])
});
export function checkBehaviorFollowupTriggers(records){
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_BEHAVIOR_FOLLOWUP_TRIGGERS))
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Behavior followup safety trigger missing or invalid: '+name);
}
export const REQUIRED_BEHAVIOR_CALL_JOB_TRIGGERS=Object.freeze({
 trg_behavior_call_job_insert:Object.freeze(['before insert','on ai_behavior_call_jobs',"new.state<>'reviewed'",'from leads','raise(abort']),
 trg_behavior_call_job_update:Object.freeze(['before update','on ai_behavior_call_jobs',"old.state='claiming'","old.state='posting'","old.state='receipt'","new.review_sha256<>old.review_sha256","new.manifest_sha256<>old.manifest_sha256",'raise(abort']),
 trg_behavior_call_job_delete:Object.freeze(['before delete','on ai_behavior_call_jobs','raise(abort']),
 trg_behavior_call_erasure_guard:Object.freeze(['before insert','on customer_erasure_receipts','from ai_behavior_call_jobs','raise(abort'])
});
export function checkBehaviorCallJobTriggers(records){
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ')]));
 for(const [name,parts] of Object.entries(REQUIRED_BEHAVIOR_CALL_JOB_TRIGGERS))
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Behavior call safety trigger missing or invalid: '+name);
}
export const REQUIRED_NOTICE_JOB_TRIGGERS=Object.freeze({
 trg_notice_job_insert:Object.freeze(['before insert','on industry_notice_jobs',"new.state<>'reviewed'",'from leads','raise(abort']),
 trg_notice_job_update:Object.freeze(['before update','on industry_notice_jobs',"old.state='claiming'","old.state='posting'","old.state='receipt'","new.review_sha256<>old.review_sha256",'raise(abort']),
 trg_notice_job_delete:Object.freeze(['before delete','on industry_notice_jobs','raise(abort'])
});
export function checkNoticeJobTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid notice trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_NOTICE_JOB_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Notice job safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_INDUSTRY_DISPATCH_TRIGGERS=Object.freeze({
 trg_industry_dispatch_insert:Object.freeze(['before insert','on industry_dispatch_releases',"new.state<>'authorized'",'from industry_funded_admissions','raise(abort']),
 trg_industry_dispatch_update:Object.freeze(['before update','on industry_dispatch_releases',"old.state='claimed'","old.state='posting'",'new.session_id is old.session_id','raise(abort']),
 trg_industry_dispatch_delete:Object.freeze(['before delete','on industry_dispatch_releases','raise(abort'])
});
export function checkIndustryDispatchTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid industry dispatch trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_INDUSTRY_DISPATCH_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Industry dispatch safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_INDUSTRY_TERMINAL_TRIGGERS=Object.freeze({
 trg_industry_terminal_insert:Object.freeze(['before insert','on industry_terminal_closures','from verified_industry_call_costs','c.billed_seconds=new.billed_seconds',"a.state='funded'",'raise(abort']),
 trg_industry_terminal_update:Object.freeze(['before update','on industry_terminal_closures','raise(abort']),
 trg_industry_terminal_delete:Object.freeze(['before delete','on industry_terminal_closures','raise(abort'])
});
export function checkIndustryTerminalTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid industry terminal trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_INDUSTRY_TERMINAL_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Industry terminal safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_INDUSTRY_CDR_TRIGGERS=Object.freeze({
 trg_industry_cdr_insert:Object.freeze(['before insert','on verified_industry_call_costs',"a.state='funded'",'from calling_jobs','from verified_provider_call_costs','raise(abort']),
 trg_industry_cdr_update:Object.freeze(['before update','on verified_industry_call_costs','raise(abort']),
 trg_industry_cdr_delete:Object.freeze(['before delete','on verified_industry_call_costs','raise(abort'])
});
export function checkIndustryCdrTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid industry CDR trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_INDUSTRY_CDR_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Industry CDR safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_INDUSTRY_ADMISSION_TRIGGERS=Object.freeze({
 trg_industry_admission_insert:Object.freeze(['before insert','on industry_funded_admissions',"new.state<>'released'",'raise(abort']),
 trg_industry_admission_update:Object.freeze(['before update','on industry_funded_admissions','new.max_seconds<>old.max_seconds',"old.state='claiming'",'raise(abort']),
 trg_industry_admission_delete:Object.freeze(['before delete','on industry_funded_admissions','raise(abort']),
 trg_industry_admission_cancel_guard:Object.freeze(['before update','on industry_call_jobs',"a.state in('claiming','funded','unknown')",'raise(abort'])
});
export function checkIndustryAdmissionTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid industry admission trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_INDUSTRY_ADMISSION_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Industry admission safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_INDUSTRY_JOB_TRIGGERS=Object.freeze({
 trg_industry_job_insert:Object.freeze(['before insert','on industry_call_jobs',"new.state<>'prepared'","v.decision='cleared'",'raise(abort']),
 trg_industry_job_update:Object.freeze(['before update','on industry_call_jobs','new.manifest_sha256<>old.manifest_sha256',"new.state<>'cancelled'",'raise(abort']),
 trg_industry_job_delete:Object.freeze(['before delete','on industry_call_jobs','raise(abort'])
});
export function checkIndustryJobTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid industry job trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_INDUSTRY_JOB_TRIGGERS)){
  if(parts.some(part=>!rows.get(name)?.includes(part)))throw Error('Industry job safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_INDUSTRY_CAMPAIGN_TRIGGERS=Object.freeze({
 trg_industry_campaign_guard:Object.freeze(['before update','on industry_campaigns','old.archived_at is not null','raise(abort']),
 trg_industry_campaign_no_delete:Object.freeze(['before delete','on industry_campaigns','raise(abort']),
 trg_industry_candidate_no_update:Object.freeze(['before update','on industry_campaign_candidates','raise(abort']),
 trg_industry_candidate_no_delete:Object.freeze(['before delete','on industry_campaign_candidates','raise(abort']),
 trg_industry_review_no_update:Object.freeze(['before update','on industry_recipient_reviews','raise(abort']),
 trg_industry_review_no_delete:Object.freeze(['before delete','on industry_recipient_reviews','raise(abort']),
 trg_industry_review_sequence:Object.freeze(['before insert','on industry_recipient_reviews','max(r.revision)','raise(abort'])
});
export function checkIndustryCampaignTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid industry campaign trigger inspection.');
 const rows=new Map(records.map(r=>[r?.name,String(r?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_INDUSTRY_CAMPAIGN_TRIGGERS)){
  if(parts.some(p=>!rows.get(name)?.includes(p)))throw Error('Industry campaign safety trigger missing or invalid: '+name);
 }
}
export const REQUIRED_GLOBAL_SUPPRESSION_TRIGGERS=Object.freeze({
 trg_global_call_suppressions_no_update:['before update on global_call_suppressions','raise(abort'],
 trg_global_call_suppressions_no_delete:['before delete on global_call_suppressions','raise(abort']
});
export function checkGlobalSuppressionTriggers(records){
 if(!Array.isArray(records))throw Error('Invalid global suppression trigger inspection.');
 const triggers=new Map(records.map(row=>[row?.name,String(row?.sql||'').toLowerCase().replace(/\s+/g,' ').trim()]));
 for(const [name,parts] of Object.entries(REQUIRED_GLOBAL_SUPPRESSION_TRIGGERS))
  if(parts.some(part=>!triggers.get(name)?.includes(part)))throw Error('Global suppression safety trigger missing or invalid: '+name);
}
export function checkSafetyTriggers(records,{allowCallIntentUpgrade=false,allowFirstPartyConsentUpgrade=false}={}) {
  if (!Array.isArray(records)) throw Error('Invalid CRM trigger inspection result.');
  const triggers = new Map(records.map(row => [row?.name, String(row?.sql || '')
    .toLowerCase().replace(/\s+/g, ' ').trim()]));
  for (const [name, signatures] of Object.entries(REQUIRED_SAFETY_TRIGGERS)) {
    if (allowCallIntentUpgrade && name.startsWith('trg_call_intent_')) continue;
    if (allowFirstPartyConsentUpgrade && name.startsWith('trg_lead_consent_claim_')) continue;
    const sql = triggers.get(name);
    if (!sql || signatures.some(signature => !sql.includes(signature)))
      throw Error('CRM safety trigger missing or invalid: ' + name + '. Deployment refused.');
  }
}

const presentMinuteLedger=names=>names.includes('tenant_minute_ledger');

// Recent releases can accumulate while an external deployment prerequisite is
// missing. Recognize only complete reviewed migration groups. A missing member
// of a multi-table group or an unrelated table is still a hard schema error.
const recentControlGroups=Object.freeze({
 gst_documents:['credit_gst_documents'],
 billing_reconcile:['razorpay_reconcile_jobs','razorpay_subscription_adjustment_events','razorpay_chargeback_recoveries'],
 chargeback_adjustments:['razorpay_chargeback_adjustments'],
 semantic_claims:['ai_semantic_request_claims'],
 gst_irp:['credit_gst_irp_registrations'],
 external_crm_control:['external_crm_connectors'],
 handoff_routes:['ai_handoff_routes'],
 global_suppressions:['global_call_suppressions']
});
const recentCrmGroups=Object.freeze({
 external_crm_outbox:['external_crm_sync_settings','external_crm_outbox'],
 handoff_attempts:['ai_handoff_attempts'],
 first_party_consent:['lead_consent_claims']
});
const recentControlStates=new Set(['control_recent_release_upgrade','control_global_suppressions_upgrade','control_gst_document_upgrade','control_billing_reconcile_upgrade','control_chargeback_adjustment_upgrade','control_semantic_irp_upgrade','control_semantic_claim_upgrade','control_gst_irp_upgrade','control_external_crm_connector_upgrade']);
export function recentReleasePlan(missing,binding){
 if(!Array.isArray(missing)||new Set(missing).size!==missing.length)return null;
 if(!missing.length)return [];
 const set=new Set(missing);
 const groups=binding==='CONTROL_DB'?recentControlGroups:binding==='CRM_DB'?recentCrmGroups:null;
 if(!groups)return null;
 const selected=[];
 for(const [key,tables] of Object.entries(groups)){
  const count=tables.filter(t=>set.has(t)).length;
  if(count&&count!==tables.length)return null;
  if(count){selected.push(key);for(const t of tables)set.delete(t)}
 }
 if(set.size)return null;
 return selected;
}

export function checkTables(tables, binding, mode) {
  const expected = REQUIRED_TABLES[binding];
  if (!expected || !Array.isArray(tables)) throw Error('Invalid schema inspection input.');
  const present = new Set(tables);
  if (mode === 'fresh') {
    if (present.size !== 0) throw Error(D1_NAME[binding] + ' is not empty: manual inspection required; no migrations run.');
    return 'fresh';
  }
  const missing = expected.filter(name => !present.has(name));
  if(mode==='preflight'){
    const exact=names=>missing.length===names.length&&names.every(name=>missing.includes(name));
    if(binding==='CONTROL_DB'&&exact(['global_call_suppressions']))return 'control_global_suppressions_upgrade';
    if(binding==='CRM_DB'&&exact(['lead_consent_claims']))return 'crm_first_party_consent_upgrade';
    if(binding==='CONTROL_DB'&&exact(['external_crm_connectors']))return 'control_external_crm_connector_upgrade';
    if(binding==='CRM_DB'&&exact(['external_crm_sync_settings','external_crm_outbox']))return 'crm_external_crm_outbox_upgrade';
    if(binding==='CRM_DB'&&recentReleasePlan(missing,binding)?.length)return 'crm_recent_release_upgrade';
    if(binding==='CONTROL_DB'&&exact(['ai_semantic_request_claims','credit_gst_irp_registrations']))return 'control_semantic_irp_upgrade';
    if(binding==='CONTROL_DB'&&exact(['credit_gst_irp_registrations']))return 'control_gst_irp_upgrade';
    if(binding==='CONTROL_DB'&&exact(['ai_semantic_request_claims']))return 'control_semantic_claim_upgrade';
    if(binding==='CONTROL_DB'&&exact(['razorpay_chargeback_adjustments']))return 'control_chargeback_adjustment_upgrade';
    if(binding==='CONTROL_DB'&&exact(['razorpay_reconcile_jobs','razorpay_subscription_adjustment_events','razorpay_chargeback_recoveries']))return 'control_billing_reconcile_upgrade';
    if(binding==='CONTROL_DB'&&exact(['credit_gst_documents']))return 'control_gst_document_upgrade';
    if(binding==='CONTROL_DB'&&exact(['razorpay_subscriptions','razorpay_subscription_charges','razorpay_refund_recoveries']))return 'control_razorpay_subscriptions_upgrade';
    if(binding==='CONTROL_DB'&&exact(['razorpay_monthly_plans']))return 'control_razorpay_monthly_upgrade';
    if(binding==='CONTROL_DB'&&exact(['razorpay_adjustment_events']))return 'control_razorpay_adjustment_upgrade';
    if(binding==='CONTROL_DB'&&exact(['credit_packages','credit_package_orders']))return 'control_credit_packages_upgrade';
    if(binding==='CONTROL_DB'&&exact(['razorpay_topup_links']))return 'control_razorpay_upgrade';
    if(binding==='CONTROL_DB'&&exact(['tenant_credit_topups']))return 'control_credit_topup_upgrade';
    if(binding==='CONTROL_DB'){
      const plan=recentReleasePlan(missing,binding);
      if(plan?.length>=1&&(!plan.includes('gst_documents')||plan.includes('gst_irp'))&&
       (!plan.includes('billing_reconcile')||plan.includes('chargeback_adjustments')))return 'control_recent_release_upgrade';
    }
    if(binding==='CONTROL_DB'&&exact(['ai_behavior_reviews','ai_behavior_audio_assets']))return 'control_ai_behavior_voice_upgrade';
    if(binding==='CONTROL_DB'&&exact(['ai_behavior_versions']))return 'control_ai_behavior_upgrade';
    if(binding==='CONTROL_DB'&&exact(['whatsapp_platform']))return 'control_whatsapp_platform_upgrade';
    if(binding==='CONTROL_DB'&&exact(['school_audio_preparations']))return 'control_school_audio_upgrade';
    if(binding==='CONTROL_DB'&&exact(['calling_dispatch_pause_events']))return 'control_dispatch_pause_upgrade';
    if(binding==='CONTROL_DB'&&exact(['industry_launch_requests']))return 'control_industry_launch_upgrade';
    if(binding==='CONTROL_DB'&&exact(INDUSTRY_SNAPSHOT_TABLES))return 'control_industry_snapshots_upgrade';
    if(binding==='CONTROL_DB'&&exact(INDUSTRY_DRAFT_TABLES))return 'control_industry_drafts_upgrade';
    if(binding==='CONTROL_DB'&&exact(CONTROL_WHATSAPP_TABLES))return 'control_whatsapp_upgrade';
    if(binding==='CONTROL_DB'&&exact(['whatsapp_dispatch_ticks']))return 'control_whatsapp_queue_upgrade';
    if(binding==='CRM_DB'){
      if(exact(['ai_behavior_followups']))return 'crm_behavior_followup_upgrade';
      if(exact(['ai_behavior_call_jobs']))return 'crm_behavior_call_upgrade';
      if(exact(['industry_notice_jobs']))return 'crm_notice_jobs_upgrade';
      if(exact(['industry_dispatch_releases']))return 'crm_industry_dispatch_upgrade';
      if(exact(['industry_terminal_closures']))return 'crm_industry_terminal_upgrade';
      if(exact(['verified_industry_call_costs']))return 'crm_industry_cdr_upgrade';
      if(exact(['industry_funded_admissions']))return 'crm_industry_admission_upgrade';
      if(exact(['industry_call_jobs']))return 'crm_industry_jobs_upgrade';
      if(exact(INDUSTRY_CAMPAIGN_TABLES))return 'crm_industry_campaign_upgrade';
      if(exact([...PROPERTY_TABLES,...WHATSAPP_TABLES]))return 'crm_property_whatsapp_upgrade';
      if(exact(PROPERTY_TABLES))return 'crm_property_upgrade';
      if(exact(WHATSAPP_TABLES))return 'crm_whatsapp_upgrade';
    }
  }
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===3&&['provider_balance_snapshots','provider_balance_covered_calls','provider_manual_funding_control'].every(t=>missing.includes(t)))return 'control_manual_balances_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='calling_funding_settings')return 'control_funding_settings_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===3&&['calling_dispatch_settings','calling_company_settings','calling_capacity_signals'].every(t=>missing.includes(t)))return 'control_dispatch_settings_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='provider_cost_reconciliations')return 'control_provider_reconcile_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='provider_cost_reservations')return 'control_provider_reserve_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='provider_safety_events')return 'control_provider_safety_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='tenant_credit_purchases')return 'control_credit_purchase_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='provider_financial_journal')return 'control_provider_journal_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='tenant_minute_holds')return 'control_minute_holds_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='tenant_minute_ledger')return 'control_minute_ledger_upgrade';
  // Exact additive credit/staff tables are safe for the isolated Calling D1.
  // Any missing unrelated table still fails closed rather than deploying.
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===2&&
     ['tenant_credit_budgets','tenant_credit_audit'].every(t=>missing.includes(t)))return 'control_credit_upgrade';
  if(mode==='preflight'&&binding==='CRM_DB'&&missing.length===2&&
     ['lead_staff_assignments','verified_provider_call_costs'].every(t=>missing.includes(t)))return 'crm_staff_cdr_upgrade';
  if(mode==='preflight'&&binding==='CRM_DB'&&missing.length===1&&missing[0]==='verified_provider_call_costs')return 'crm_cdr_upgrade';
  if(mode==='preflight'&&binding==='CRM_DB'&&missing.length===1&&missing[0]==='lead_staff_assignments')return 'crm_staff_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='scripted_phone_pilots')return 'control_scripted_pilot_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='company_change_requests')return 'control_company_change_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='client_account_contacts')return 'control_client_accounts_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===1&&missing[0]==='company_profile_versions')return 'control_profile_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===3&&['calling_agent_publications','shared_voice_gateway','voice_call_routes'].every(t=>missing.includes(t)))return 'control_publication_upgrade';
  const dispatchTables=['calling_policies','calling_clearances','calling_runs','calling_jobs'];
  if(mode==='preflight'&&binding==='CRM_DB'&&missing.length===1&&missing[0]==='scripted_call_results')return 'crm_scripted_results_upgrade';
  if(mode==='preflight'&&binding==='CRM_DB'&&missing.length===4&&dispatchTables.every(x=>missing.includes(x)))return 'crm_dispatch_upgrade';
  if(mode==='preflight'&&binding==='CONTROL_DB'&&missing.length===2&&['calling_script_bindings','calling_script_versions'].every(t=>missing.includes(t)))return 'control_script_upgrade';
  if (mode === 'ready') {
    if (missing.length) throw Error(D1_NAME[binding] + ' missing tables: ' + missing.join(', '));
    return 'ready';
  }
  if (mode === 'preflight') {
    if (present.size === 0) return 'fresh';
    // Only one specifically reviewed ADDITIVE table may be absent on an
    // existing CRM D1. Every original table and calling safety trigger must
    // already exist; unknown partial schemas still fail closed.
    if (binding === 'CRM_DB' && missing.length === 1 &&
        missing[0] === 'call_intent_proposals')
      return 'crm_call_intent_upgrade';
    if (missing.length) throw Error(D1_NAME[binding] + ' has partial schema; inspect manually: ' + missing.join(', '));
    return 'ready';
  }
  throw Error('Invalid verification mode');
}

export function checkColumns(columns, binding, tableName, allowMissing=[]) {
  const expected = REQUIRED_COLUMNS[binding]?.[tableName];
  if (!expected || !Array.isArray(columns)||!Array.isArray(allowMissing)) throw Error('Invalid column inspection input.');
  const missing = expected.filter(column => !columns.includes(column)&&!allowMissing.includes(column));
  if (missing.length) throw Error(D1_NAME[binding] + '.' + tableName + ' missing columns: ' + missing.join(', ') + '; existing columns: ' + columns.join(', '));
}

export async function inspectCloudflare({ credentials, mode, apiFetch = fetch, template, internalCaller=template?.vars?.AR3D_PLIVO_CALLER_NUMBER }) {
  if (!['preflight','fresh','ready'].includes(mode)) throw Error('Choose preflight, fresh or ready.');
  // Fail closed on unexpected Wrangler routing or database identity BEFORE all API calls.
  const config = makeMainConfig(template, credentials, internalCaller);
  const base = 'https://api.cloudflare.com/client/v4/accounts/' + credentials.account + '/d1/database/';
  const headers = { Authorization: 'Bearer ' + credentials.token, 'Content-Type': 'application/json' };
  async function call(url, options = {}) {
    const response = await apiFetch(url, { ...options, headers });
    let data;
    try { data = await response.json(); } catch { throw Error('Cloudflare API did not return JSON.'); }
    if (!response.ok || data.success !== true) throw Error('Cloudflare API rejected D1 access. Review account/token permissions.');
    return data.result;
  }
  async function query(id, sql) {
    const result = await call(base + id + '/query', { method:'POST', body:JSON.stringify({sql}) });
    if (!Array.isArray(result) || result[0]?.success === false || !Array.isArray(result[0]?.results))
      throw Error('Cloudflare D1 query returned an unexpected result.');
    return result[0].results;
  }
  const modes = {},pendingRelease=[];
  for (const [binding, id] of [['CONTROL_DB', credentials.control], ['CRM_DB', credentials.crm]]) {
    const info = await call(base + id);
    if (info?.name !== D1_NAME[binding]) throw Error('D1 ID/name mismatch for ' + D1_NAME[binding]);
    const rows = await query(id, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'");
    const names = rows.map(x => x.name);
    const state = checkTables(names, binding, mode);
    modes[binding] = state;
    if(mode==='preflight'&&state!=='fresh'){
      const plan=recentReleasePlan(REQUIRED_TABLES[binding].filter(x=>!names.includes(x)),binding);
      if(plan)pendingRelease.push(...plan);
    }
    if (['control_recent_release_upgrade','crm_recent_release_upgrade','control_global_suppressions_upgrade','crm_first_party_consent_upgrade','first_party_calling_upgrade',...messagingUpgradeStates,'control_semantic_irp_upgrade','control_gst_irp_upgrade','control_semantic_claim_upgrade','control_chargeback_adjustment_upgrade','control_billing_reconcile_upgrade','control_gst_document_upgrade','control_razorpay_subscriptions_upgrade','control_razorpay_monthly_upgrade','control_razorpay_adjustment_upgrade','control_credit_packages_upgrade','control_razorpay_upgrade','control_credit_topup_upgrade','control_ai_behavior_voice_upgrade','control_ai_behavior_upgrade','control_industry_drafts_upgrade','control_industry_snapshots_upgrade','control_industry_launch_upgrade','control_dispatch_pause_upgrade','control_school_audio_upgrade','control_whatsapp_platform_upgrade','control_client_accounts_upgrade','control_publication_upgrade','control_profile_upgrade',
         'control_script_upgrade','crm_dispatch_upgrade','ready','crm_call_intent_upgrade',
         'crm_scripted_results_upgrade','crm_industry_campaign_upgrade','crm_industry_jobs_upgrade','crm_industry_admission_upgrade','crm_industry_cdr_upgrade','crm_industry_terminal_upgrade','crm_industry_dispatch_upgrade','crm_notice_jobs_upgrade','crm_behavior_call_upgrade','crm_behavior_followup_upgrade','control_company_change_upgrade','control_external_crm_connector_upgrade','crm_external_crm_outbox_upgrade','external_crm_connectors_upgrade',
         'control_scripted_pilot_upgrade','control_dispatch_settings_upgrade','control_funding_settings_upgrade','control_manual_balances_upgrade','control_credit_upgrade','control_minute_ledger_upgrade','control_minute_holds_upgrade','control_provider_journal_upgrade','control_credit_purchase_upgrade','control_provider_safety_upgrade','control_provider_reserve_upgrade','control_provider_reconcile_upgrade','crm_staff_upgrade','crm_cdr_upgrade','crm_staff_cdr_upgrade'].includes(state)) {
      if (binding === 'CRM_DB') {
        const triggers = await query(id, "SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_%'");
        checkSafetyTriggers(triggers,{allowCallIntentUpgrade:state === 'crm_call_intent_upgrade',
          allowFirstPartyConsentUpgrade:['crm_first_party_consent_upgrade','first_party_calling_upgrade'].includes(state)||
           pendingRelease.includes('first_party_consent')});
        if(names.includes('industry_campaigns'))checkIndustryCampaignTriggers(triggers);
        if(names.includes('industry_call_jobs'))checkIndustryJobTriggers(triggers);
        if(names.includes('industry_funded_admissions'))checkIndustryAdmissionTriggers(triggers);
        if(names.includes('verified_industry_call_costs'))checkIndustryCdrTriggers(triggers);
        if(names.includes('industry_terminal_closures'))checkIndustryTerminalTriggers(triggers);
        if(names.includes('industry_dispatch_releases'))checkIndustryDispatchTriggers(triggers);
        if(names.includes('industry_notice_jobs'))checkNoticeJobTriggers(triggers);
        if(names.includes('ai_behavior_call_jobs'))checkBehaviorCallJobTriggers(triggers);
        if(names.includes('ai_behavior_followups'))checkBehaviorFollowupTriggers(triggers);
        if(names.includes('ai_handoff_attempts'))checkHandoffAttemptTriggers(triggers);
        if(names.includes('external_crm_outbox'))checkExternalCrmTriggers(await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_external_crm_outbox_%'"));
      }
      if(binding==='CONTROL_DB'&&names.includes('global_call_suppressions')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_global_call_suppressions_%'");
        checkGlobalSuppressionTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('ai_handoff_routes')){
        checkHandoffRouteTriggers(await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_handoff_route_%'"));
      }
      if(binding==='CONTROL_DB'&&presentMinuteLedger(names)){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_minute_ledger_%'");
        checkMinuteLedgerTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('school_audio_preparations')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_school_audio_%'");
        checkSchoolAudioTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('calling_dispatch_pause_events')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_dispatch_pause_%'");
        checkDispatchPauseTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('industry_launch_requests')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_industry_launch_%'");
        checkIndustryLaunchTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('ai_behavior_reviews')&&names.includes('ai_behavior_audio_assets')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_ai_behavior_%'");
        checkAiBehaviorVoiceTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('ai_behavior_versions')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_ai_behavior_version_%'");
        checkAiBehaviorTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('ai_flow_snapshots')){
        const immutable=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_ai_flow_%'");
        checkIndustrySnapshotTriggers(immutable);
      }
      if(binding==='CONTROL_DB'&&names.includes('tenant_minute_holds')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_minute_%'");
        checkHoldTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('provider_financial_journal')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_provider_journal_%'");
        checkProviderJournalTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('credit_packages')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_credit_package_%'");
        checkCreditPackageTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('credit_gst_irp_registrations')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_gst_irp_%'");checkGstIrpTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('ai_semantic_request_claims')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_ai_semantic_claim_%'");checkSemanticClaimTriggers(triggers,{requireGrounded:mode==='ready'});
      }
      if(binding==='CONTROL_DB'&&names.includes('razorpay_reconcile_jobs')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_razorpay_%'");
        checkBillingReconcileTriggers(triggers);
        if(names.includes('razorpay_chargeback_adjustments'))checkChargebackAdjustmentTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('credit_gst_documents')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_credit_gst_document_%'");
        checkGstDocumentTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('razorpay_subscriptions')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_razorpay_%'");
        checkRazorpaySubscriptionTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('razorpay_monthly_plans')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_razorpay_monthly_plan_%'");
        checkRazorpayMonthlyPlanTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('razorpay_adjustment_events')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_razorpay_adjustment_%'");
        checkRazorpayAdjustmentTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('razorpay_topup_links')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_razorpay_%'");
        checkRazorpayTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('tenant_credit_topups')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_topup_%'");
        checkTopupTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('tenant_credit_purchases')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_credit_purchase_%'");
        checkPurchaseTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('provider_safety_events')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_provider_safety_%'");
        checkProviderSafetyTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('provider_cost_reservations')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_provider_reserve_%'");
        checkProviderReserveTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('provider_cost_reconciliations')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_provider_cost_%'");
        checkProviderReconcileTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('calling_funding_settings')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'trg_calling_funding_%'");
        checkFundingSettingsTriggers(triggers);
      }
      if(binding==='CONTROL_DB'&&names.includes('provider_balance_snapshots')){
        const triggers=await query(id,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND (name LIKE 'trg_provider_balance_%' OR name LIKE 'trg_provider_manual_%')");
        checkManualBalanceTriggers(triggers);
      }
      for (const table of Object.keys(REQUIRED_COLUMNS[binding])) {
        if(messagingMissingTables(state).includes(table))continue;
        if(['control_global_suppressions_upgrade','first_party_calling_upgrade'].includes(state)&&binding==='CONTROL_DB'&&table==='global_call_suppressions')continue;
        if(['crm_first_party_consent_upgrade','first_party_calling_upgrade'].includes(state)&&binding==='CRM_DB'&&table==='lead_consent_claims')continue;
        if(state==='control_recent_release_upgrade'&&!names.includes(table)&&Object.values(recentControlGroups).flat().includes(table))continue;
        if(state==='crm_recent_release_upgrade'&&!names.includes(table)&&Object.values(recentCrmGroups).flat().includes(table))continue;
        if(state==='control_external_crm_connector_upgrade'&&table==='external_crm_connectors')continue;
        if(state==='crm_external_crm_outbox_upgrade'&&['external_crm_sync_settings','external_crm_outbox'].includes(table))continue;
        if(state==='control_semantic_irp_upgrade'&&['ai_semantic_request_claims','credit_gst_irp_registrations'].includes(table))continue;
        if(state==='control_gst_irp_upgrade'&&table==='credit_gst_irp_registrations')continue;
        if(state==='control_semantic_claim_upgrade'&&table==='ai_semantic_request_claims')continue;
        if(state==='control_chargeback_adjustment_upgrade'&&table==='razorpay_chargeback_adjustments')continue;
        if(state==='control_billing_reconcile_upgrade'&&['razorpay_reconcile_jobs','razorpay_subscription_adjustment_events','razorpay_chargeback_recoveries'].includes(table))continue;
        if(state==='control_gst_document_upgrade'&&table==='credit_gst_documents')continue;
        if(state==='control_razorpay_subscriptions_upgrade'&&['razorpay_subscriptions','razorpay_subscription_charges','razorpay_refund_recoveries'].includes(table))continue;
        if(state==='control_razorpay_monthly_upgrade'&&table==='razorpay_monthly_plans')continue;
        if(state==='control_razorpay_adjustment_upgrade'&&table==='razorpay_adjustment_events')continue;
        if(state==='control_credit_packages_upgrade'&&['credit_packages','credit_package_orders'].includes(table))continue;
        if(state==='control_razorpay_upgrade'&&table==='razorpay_topup_links')continue;
        if(state==='control_credit_topup_upgrade'&&table==='tenant_credit_topups')continue;
        if(state==='control_ai_behavior_voice_upgrade'&&['ai_behavior_reviews','ai_behavior_audio_assets'].includes(table))continue;
        if(state==='control_ai_behavior_upgrade'&&table==='ai_behavior_versions')continue;
        if(state==='crm_behavior_followup_upgrade'&&table==='ai_behavior_followups')continue;
        if(state==='crm_behavior_call_upgrade'&&table==='ai_behavior_call_jobs')continue;
        if(state==='crm_notice_jobs_upgrade'&&table==='industry_notice_jobs')continue;
        if(state==='crm_industry_dispatch_upgrade'&&table==='industry_dispatch_releases')continue;
        if(state==='crm_industry_terminal_upgrade'&&table==='industry_terminal_closures')continue;
        if(state==='crm_industry_cdr_upgrade'&&table==='verified_industry_call_costs')continue;
        if(state==='crm_industry_admission_upgrade'&&table==='industry_funded_admissions')continue;
        if(state==='crm_industry_jobs_upgrade'&&table==='industry_call_jobs')continue;
        if(state==='crm_industry_campaign_upgrade'&&INDUSTRY_CAMPAIGN_TABLES.includes(table))continue;
         if(state==='control_industry_drafts_upgrade'&&INDUSTRY_DRAFT_TABLES.includes(table))continue;
         if(state==='control_industry_snapshots_upgrade'&&INDUSTRY_SNAPSHOT_TABLES.includes(table))continue;
         if(state==='control_whatsapp_platform_upgrade'&&table==='whatsapp_platform')continue;
         if(state==='control_school_audio_upgrade'&&table==='school_audio_preparations')continue;
         if(state==='control_dispatch_pause_upgrade'&&table==='calling_dispatch_pause_events')continue;
         if(state==='control_industry_launch_upgrade'&&table==='industry_launch_requests')continue;
        if(state==='control_manual_balances_upgrade'&&['provider_balance_snapshots','provider_balance_covered_calls','provider_manual_funding_control'].includes(table))continue;
        if(state==='control_funding_settings_upgrade'&&table==='calling_funding_settings')continue;
        if(state==='control_dispatch_settings_upgrade'&&['calling_dispatch_settings','calling_company_settings','calling_capacity_signals'].includes(table))continue;
        if(state==='control_provider_reconcile_upgrade'&&table==='provider_cost_reconciliations')continue;
        if(state==='control_provider_reserve_upgrade'&&table==='provider_cost_reservations')continue;
        if(state==='control_provider_safety_upgrade'&&table==='provider_safety_events')continue;
        if(state==='control_credit_purchase_upgrade'&&table==='tenant_credit_purchases')continue;
        if(state==='control_provider_journal_upgrade'&&table==='provider_financial_journal')continue;
        if(state==='control_client_accounts_upgrade'&&table==='client_account_contacts')continue;
        if(state==='control_credit_upgrade'&&['tenant_credit_budgets','tenant_credit_audit'].includes(table))continue;
        if(state==='control_minute_ledger_upgrade'&&table==='tenant_minute_ledger')continue;
        if(state==='control_minute_holds_upgrade'&&table==='tenant_minute_holds')continue;
        if(['crm_staff_upgrade','crm_staff_cdr_upgrade'].includes(state)&&table==='lead_staff_assignments')continue;
        if(['crm_cdr_upgrade','crm_staff_cdr_upgrade'].includes(state)&&table==='verified_provider_call_costs')continue;
        if(state==='control_company_change_upgrade'&&table==='company_change_requests')continue;
        if(state==='control_scripted_pilot_upgrade'&&table==='scripted_phone_pilots')continue;
        if(state==='control_publication_upgrade'&&['calling_agent_publications','shared_voice_gateway','voice_call_routes'].includes(table))continue;
        if(state==='control_profile_upgrade'&&table==='company_profile_versions')continue;
        if(state==='control_script_upgrade'&&table.startsWith('calling_script_'))continue;
        if(state==='crm_dispatch_upgrade'&&table.startsWith('calling_'))continue;
        if (state === 'crm_call_intent_upgrade' && table === 'call_intent_proposals')continue;
        if (state === 'crm_scripted_results_upgrade' && table === 'scripted_call_results')continue;
        const columns = await query(id, 'PRAGMA table_info(' + table + ')');
        let allowMissing=[];
        if(binding==='CRM_DB'&&(['crm_first_party_consent_upgrade','first_party_calling_upgrade'].includes(state)||pendingRelease.includes('first_party_consent'))){
          const presentColumns=new Set(columns.map(x=>x.name));
          if(table==='leads'){
            const sourceColumns=['lead_source_detail','lead_source_reference','enquiry_at'];
            const missingSource=sourceColumns.filter(column=>!presentColumns.has(column));
            if(missingSource.length>0&&missingSource.length!==sourceColumns.length)
              throw Error('CRM_DB.leads has a partial first-party source migration; manual inspection required.');
            allowMissing=missingSource;
          }
        }
        checkColumns(columns.map(x => x.name), binding, table,allowMissing);
      }
    }
  }
  // The separate private R2 bucket must exist in the same account. This is
  // read-only verification, never a bucket create/delete operation.
  const bucketResult = await call('https://api.cloudflare.com/client/v4/accounts/' +
    credentials.account + '/r2/buckets/ar3d-calling-recordings');
  if (bucketResult?.name !== 'ar3d-calling-recordings')
    throw Error('Main R2 bucket is missing or belongs to an unexpected resource.');
  // Use the same allowlist for inspection and the deployment decision.
  if (mode === 'preflight') verifiedSchemaState(modes);
  return { config, modes, pendingRelease };
}

// A single clean state is mandatory for unattended deployment. Mixed/partial
// schemas are NEVER safe to automatically initialize or deploy.
export function verifiedSchemaState(modes) {
  // These are whole, explicitly reviewed additive groups on the complete
  // prior Calling schema. A completed group can be resumed after a failed
  // deployment; arbitrary partial tables or unrelated upgrades still fail.
  if(modes?.CONTROL_DB==='control_global_suppressions_upgrade'&&modes?.CRM_DB==='crm_first_party_consent_upgrade')return 'first_party_calling_upgrade';
  if(modes?.CONTROL_DB==='control_global_suppressions_upgrade'&&modes?.CRM_DB==='ready')return 'control_global_suppressions_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_first_party_consent_upgrade')return 'crm_first_party_consent_upgrade';
  if(modes?.CONTROL_DB==='control_external_crm_connector_upgrade'&&modes?.CRM_DB==='crm_external_crm_outbox_upgrade')return 'external_crm_connectors_upgrade';
  if(modes?.CONTROL_DB==='control_external_crm_connector_upgrade'&&modes?.CRM_DB==='ready')return 'control_external_crm_connector_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_external_crm_outbox_upgrade')return 'crm_external_crm_outbox_upgrade';
  const recentCrmStates=new Set(['crm_recent_release_upgrade','crm_external_crm_outbox_upgrade','crm_first_party_consent_upgrade']);
  if(recentControlStates.has(modes?.CONTROL_DB)&&recentCrmStates.has(modes?.CRM_DB))return 'recent_release_upgrade';
  if(modes?.CONTROL_DB==='ready'&&recentCrmStates.has(modes?.CRM_DB))return 'recent_release_upgrade';
  if(modes?.CONTROL_DB==='control_recent_release_upgrade'&&modes?.CRM_DB==='ready')return 'recent_release_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_behavior_followup_upgrade')return 'crm_behavior_followup_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_behavior_call_upgrade')return 'crm_behavior_call_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_notice_jobs_upgrade')return 'crm_notice_jobs_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_industry_dispatch_upgrade')return 'crm_industry_dispatch_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_industry_terminal_upgrade')return 'crm_industry_terminal_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_industry_cdr_upgrade')return 'crm_industry_cdr_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_industry_admission_upgrade')return 'crm_industry_admission_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_industry_jobs_upgrade')return 'crm_industry_jobs_upgrade';
  if(modes?.CONTROL_DB==='control_semantic_irp_upgrade'&&modes?.CRM_DB==='ready')return 'control_semantic_irp_upgrade';
  if(modes?.CONTROL_DB==='control_gst_irp_upgrade'&&modes?.CRM_DB==='ready')return 'control_gst_irp_upgrade';
  if(modes?.CONTROL_DB==='control_semantic_claim_upgrade'&&modes?.CRM_DB==='ready')return 'control_semantic_claim_upgrade';
  if(modes?.CONTROL_DB==='control_chargeback_adjustment_upgrade'&&modes?.CRM_DB==='ready')return 'control_chargeback_adjustment_upgrade';
  if(modes?.CONTROL_DB==='control_billing_reconcile_upgrade'&&modes?.CRM_DB==='ready')return 'control_billing_reconcile_upgrade';
  if(modes?.CONTROL_DB==='control_gst_document_upgrade'&&modes?.CRM_DB==='ready')return 'control_gst_document_upgrade';
  if(modes?.CONTROL_DB==='control_razorpay_subscriptions_upgrade'&&modes?.CRM_DB==='ready')return 'control_razorpay_subscriptions_upgrade';
  if(modes?.CONTROL_DB==='control_razorpay_monthly_upgrade'&&modes?.CRM_DB==='ready')return 'control_razorpay_monthly_upgrade';
  if(modes?.CONTROL_DB==='control_razorpay_adjustment_upgrade'&&modes?.CRM_DB==='ready')return 'control_razorpay_adjustment_upgrade';
  if(modes?.CONTROL_DB==='control_credit_packages_upgrade'&&modes?.CRM_DB==='ready')return 'control_credit_packages_upgrade';
  if(modes?.CONTROL_DB==='control_razorpay_upgrade'&&modes?.CRM_DB==='ready')return 'control_razorpay_upgrade';
  if(modes?.CONTROL_DB==='control_credit_topup_upgrade'&&modes?.CRM_DB==='ready')return 'control_credit_topup_upgrade';
  if(modes?.CONTROL_DB==='control_ai_behavior_voice_upgrade'&&modes?.CRM_DB==='ready')return 'control_ai_behavior_voice_upgrade';
  if(modes?.CONTROL_DB==='control_ai_behavior_upgrade'&&modes?.CRM_DB==='ready')return 'control_ai_behavior_upgrade';
  if(modes?.CONTROL_DB==='control_whatsapp_platform_upgrade'&&modes?.CRM_DB==='ready')return 'control_whatsapp_platform_upgrade';
  if(modes?.CONTROL_DB==='control_school_audio_upgrade'&&modes?.CRM_DB==='ready')return 'control_school_audio_upgrade';
  if(modes?.CONTROL_DB==='control_dispatch_pause_upgrade'&&modes?.CRM_DB==='ready')return 'control_dispatch_pause_upgrade';
  if(modes?.CONTROL_DB==='control_industry_launch_upgrade'&&modes?.CRM_DB==='crm_industry_campaign_upgrade')return 'industry_launch_campaign_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_industry_campaign_upgrade')return 'crm_industry_campaign_upgrade';
  if(modes?.CONTROL_DB==='control_industry_launch_upgrade'&&modes?.CRM_DB==='ready')return 'control_industry_launch_upgrade';
  if(modes?.CONTROL_DB==='control_industry_snapshots_upgrade'&&modes?.CRM_DB==='ready')return 'control_industry_snapshots_upgrade';
  if(modes?.CONTROL_DB==='control_industry_drafts_upgrade'&&modes?.CRM_DB==='ready')return 'control_industry_drafts_upgrade';
   if(modes?.CONTROL_DB==='control_whatsapp_queue_upgrade'&&modes?.CRM_DB==='ready')return 'whatsapp_queue_upgrade';
  if(['ready','control_whatsapp_upgrade','control_whatsapp_queue_upgrade'].includes(modes?.CONTROL_DB)&&
     ['ready','crm_property_upgrade','crm_whatsapp_upgrade','crm_property_whatsapp_upgrade'].includes(modes?.CRM_DB)&&
     (modes.CONTROL_DB!=='ready'||modes.CRM_DB!=='ready'))return 'property_whatsapp_upgrade';
  if(modes?.CONTROL_DB==='control_credit_upgrade'&&modes?.CRM_DB==='crm_staff_cdr_upgrade')return 'credit_staff_cdr_upgrade';
  if(modes?.CONTROL_DB==='control_credit_upgrade'&&modes?.CRM_DB==='crm_cdr_upgrade')return 'credit_cdr_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_staff_cdr_upgrade')return 'crm_staff_cdr_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_cdr_upgrade')return 'crm_cdr_upgrade';
  if(modes?.CONTROL_DB==='control_credit_upgrade'&&modes?.CRM_DB==='crm_staff_upgrade')return 'credit_staff_upgrade';
  if(modes?.CONTROL_DB==='control_credit_upgrade'&&modes?.CRM_DB==='ready')return 'control_credit_upgrade';
  if(modes?.CONTROL_DB==='control_minute_ledger_upgrade'&&modes?.CRM_DB==='ready')return 'control_minute_ledger_upgrade';
  if(modes?.CONTROL_DB==='control_dispatch_settings_upgrade'&&modes?.CRM_DB==='ready')return 'control_dispatch_settings_upgrade';
  if(modes?.CONTROL_DB==='control_funding_settings_upgrade'&&modes?.CRM_DB==='ready')return 'control_funding_settings_upgrade';
  if(modes?.CONTROL_DB==='control_manual_balances_upgrade'&&modes?.CRM_DB==='ready')return 'control_manual_balances_upgrade';
  if(modes?.CONTROL_DB==='control_provider_reconcile_upgrade'&&modes?.CRM_DB==='ready')return 'control_provider_reconcile_upgrade';
  if(modes?.CONTROL_DB==='control_provider_reserve_upgrade'&&modes?.CRM_DB==='ready')return 'control_provider_reserve_upgrade';
  if(modes?.CONTROL_DB==='control_provider_safety_upgrade'&&modes?.CRM_DB==='ready')return 'control_provider_safety_upgrade';
  if(modes?.CONTROL_DB==='control_credit_purchase_upgrade'&&modes?.CRM_DB==='ready')return 'control_credit_purchase_upgrade';
  if(modes?.CONTROL_DB==='control_provider_journal_upgrade'&&modes?.CRM_DB==='ready')return 'control_provider_journal_upgrade';
  if(modes?.CONTROL_DB==='control_minute_holds_upgrade'&&modes?.CRM_DB==='ready')return 'control_minute_holds_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_staff_upgrade')return 'crm_staff_upgrade';
  if(modes?.CONTROL_DB==='control_scripted_pilot_upgrade'&&modes?.CRM_DB==='ready')return 'control_scripted_pilot_upgrade';
  if(modes?.CONTROL_DB==='control_company_change_upgrade'&&modes?.CRM_DB==='ready')return 'control_company_change_upgrade';
  if(modes?.CONTROL_DB==='control_client_accounts_upgrade'&&modes?.CRM_DB==='ready')return 'control_client_accounts_upgrade';
  if(modes?.CONTROL_DB==='control_publication_upgrade'&&modes?.CRM_DB==='ready')return 'control_publication_upgrade';
  if(modes?.CONTROL_DB==='control_profile_upgrade'&&modes?.CRM_DB==='ready')return 'control_profile_upgrade';
  if(modes?.CONTROL_DB==='control_script_upgrade'&&modes?.CRM_DB==='ready')return 'control_script_upgrade';
  if(modes?.CONTROL_DB==='ready'&&modes?.CRM_DB==='crm_dispatch_upgrade')return 'crm_dispatch_upgrade';
  if (modes?.CONTROL_DB === 'ready' && modes?.CRM_DB === 'crm_scripted_results_upgrade')return 'crm_scripted_results_upgrade';
  if (modes?.CONTROL_DB === 'ready' && modes?.CRM_DB === 'crm_call_intent_upgrade')
    return 'crm_call_intent_upgrade';
  if (!modes || !['fresh','ready'].includes(modes.CONTROL_DB) ||
      modes.CONTROL_DB !== modes.CRM_DB)
    throw Error('Refusing automated deployment: D1 schema states are mixed or invalid.');
  return modes.CONTROL_DB;
}

export function configuredPrivateServices(existing=[],env={}) {
  if(!Array.isArray(existing))throw Error('Invalid private service binding list.');
  const services=existing.map(item=>({...item}));
  const add=(binding,service)=>{
    const current=services.find(item=>item?.binding===binding||item?.service===service);
    if(current){
      if(current.binding===binding&&current.service===service)return;
      throw Error('Conflicting private service binding.');
    }
    services.push({binding,service});
  };
  if(env.AR3D_NOTICE_BINDINGS_READY==='true'){
    add('INDUSTRY_NOTICE_RECORD_SERVICE','ar3d-calling-notice-record');
    add('INDUSTRY_NOTICE_IDENTITY_SERVICE','ar3d-calling-notice-identity');
  }
  if(env.AR3D_GST_IRP_BINDING_READY==='true')
    add('GST_IRP_SERVICE','ar3d-calling-gst-irp');
  const bindings=new Set(),targets=new Set();
  for(const item of services){
    if(!item||typeof item.binding!=='string'||!item.binding||
       typeof item.service!=='string'||!item.service||
       bindings.has(item.binding)||targets.has(item.service))
      throw Error('Unsafe duplicate private service binding.');
    bindings.add(item.binding);targets.add(item.service);
  }
  return services;
}

async function run() {
  const mode = process.argv[2] || 'preflight';
  const credentials = getCredentials(process.env);
  const template = JSON.parse(readFileSync('wrangler.example.jsonc', 'utf8'));
  const internalCaller=String(process.env.AR3D_PLIVO_CALLER_NUMBER||'');
  if(!/^\+9180\d{8}$/.test(internalCaller))
    throw Error('Production internal pilot requires the verified 080 caller in AR3D_PLIVO_CALLER_NUMBER (+9180 plus 8 digits).');
  template.vars.AR3D_PLIVO_CALLER_NUMBER=internalCaller;
  const { config, modes, pendingRelease } = await inspectCloudflare({ credentials, mode, template, internalCaller });
  const privateServices=configuredPrivateServices(config.services||[],process.env);
  if(privateServices.length)config.services=privateServices;
  const state = verifiedSchemaState(modes);
  writeFileSync('wrangler.jsonc', JSON.stringify(config, null, 2));
  // Safe output for GitHub Actions step conditions: state only, never any
  // account ID, database UUID, token or credential-derived worker URL.
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT,'schema_state='+state+'\n');
    for(const key of [...Object.keys(recentControlGroups),...Object.keys(recentCrmGroups)])
      appendFileSync(process.env.GITHUB_OUTPUT,'needs_'+key+'='+String(pendingRelease.includes(key))+'\n');
  }
  console.log('AR3D main Cloudflare identity verified. CONTROL_DB=' + modes.CONTROL_DB + ', CRM_DB=' + modes.CRM_DB + '.');
  console.log('Only new ar3d-ai-calling Worker bindings were configured; no other AR3D services were touched.');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  run().catch(err => {
    console.error('AR3D main setup check failed: ' + (err instanceof Error ? err.message : 'unknown error'));
    process.exitCode = 1;
  });
}
