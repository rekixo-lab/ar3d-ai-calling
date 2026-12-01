import {inspectScriptedPromptPack,inspectInternalPilotLead} from './scripted-phone-pilot.mjs';
import {fundingCap} from './minute-holds.mjs';
import {moneyBudgetConfig} from './provider-cost-reservations.mjs';
import {resolveFundingEnv,resolvedFunding} from './provider-funding.mjs';
import {liveHandoffConfigured} from './ai-handoff-live.mjs';
import {behaviorRealtimePolicy,behaviorCallsEnabled} from './ai-behavior-jobs-common.mjs';
import {semanticFundingConfig} from './ai-behavior-semantic.mjs';
import {gstIrpConfig} from './credit-gst-irp.mjs';
import {noticeIssuerRegistryConfigured} from './industry-notice-connectors.mjs';
import {razorpayRecoveryConfigured,razorpayCheckoutAvailable} from './razorpay-topups.mjs';
// Super Admin, current-MFA only. This endpoint is strictly read-only:
// it never calls Plivo, creates secrets, changes CRM consent, or enables dialing.
// Public descriptions are intentionally code-backed/explicitly unverified.
export const PATH='/v1/human/launch-readiness';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const json=(body,status=200)=>Response.json(body,{status,headers});
const valid=(s,re)=>typeof s==='string'&&re.test(s);
const authId=s=>valid(s,/^[A-Za-z0-9]{8,64}$/);
const authToken=s=>valid(s,/^[A-Za-z0-9]{16,128}$/);
const indiaNumber=s=>valid(s,/^\+91[1-9]\d{9}$/);
const indiaMobile=s=>valid(s,/^\+91[6-9]\d{9}$/);
const secureOrigin=s=>valid(s,/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i);
const uuid=s=>valid(s,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i);

export function buildPlivoReadinessSnapshot(env){
 const configured=[
  ['plivoAuthId',authId(env?.PLIVO_AUTH_ID),'Plivo Auth ID is syntactically configured'],
  ['plivoAuthToken',authToken(env?.PLIVO_AUTH_TOKEN),'Plivo Auth Token is syntactically configured'],
  ['plivoCallerNumber',indiaNumber(env?.AR3D_PLIVO_CALLER_NUMBER),'Indian E.164 caller ID is configured'],
  ['recordingAuthorizationMarked',env?.AR3D_PLIVO_RECORDING_AUTH==='confirmed','Recording authorization is operator-marked confirmed'],
  ['pilotOrigin',secureOrigin(env?.AR3D_SCRIPTED_PILOT_ORIGIN),'Secure callback origin is configured'],
  ['pilotEnabled',env?.AR3D_SCRIPTED_PILOT_ENABLED==='enabled','Internal pilot switch is enabled'],
  ['pilotDestination',indiaMobile(env?.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER),'Internal pilot destination is configured'],
  ['pilotTenantId',uuid(env?.AR3D_SCRIPTED_PILOT_TENANT_ID),'Internal pilot tenant ID is configured'],
  ['pilotLeadId',uuid(env?.AR3D_SCRIPTED_PILOT_LEAD_ID),'Internal pilot CRM lead ID is configured'],
  ['sarvamSpeech',typeof env?.SARVAM_API_KEY==='string'&&Boolean(env.SARVAM_API_KEY.trim()),'Sarvam speech credential is configured (presence only)'],
  ['fundingReview',(env?.AR3D_FUNDED_CAMPAIGN_DISPATCH==='approved'||resolvedFunding(env)?.source==='manual_balance')&&fundingCap(env)!==null&&moneyBudgetConfig(env)!==null,'Owner funding settings configured; between manual syncs, available balances are estimated'],
  ['privateRecordings',typeof env?.RECORDINGS?.get==='function'&&
    typeof env?.RECORDINGS?.head==='function','Private R2 recording/prompt binding exists'],
  ['customerDispatchSwitch',env?.AR3D_SCRIPTED_CAMPAIGNS_ENABLED==='enabled','Customer campaign switch is enabled']
 ].map(([id,present,label])=>({id,configured:Boolean(present),label}));
 const semantic=semanticFundingConfig(env||{}),semanticFundingReady=!!semantic&&semantic.until>Date.now();
 const groundedVoiceRepliesReady=semanticFundingReady&&typeof env?.SARVAM_API_KEY==='string'&&Boolean(env.SARVAM_API_KEY.trim())&&
  env?.AR3D_CAMPAIGN_SARVAM_DISCLOSURE==='approved'&&
  ((env?.AR3D_FUNDED_CAMPAIGN_DISPATCH==='approved'||resolvedFunding(env)?.source==='manual_balance')&&fundingCap(env)!==null&&moneyBudgetConfig(env)!==null);
 const engineering=[
  {id:'grounded_voice_replies',ready:true,label:'Grounded natural-language voice replies from approved public FAQs are implemented; model and speech funding readiness is reported separately.'},
  {id:'open_conversation',ready:false,label:'Unrestricted world-knowledge conversation is intentionally unsupported; answers remain limited to reviewed public FAQs.'},
  {id:'provider_dnd',ready:typeof env?.CALLING_DND_SERVICE?.fetch==='function',label:'Private carrier suppression connector configured; each commercial call requires a fresh matching decision'},
  {id:'privacy_disaster_recovery',ready:false,label:'Current paired-schema and cross-database restore verification is implemented; production PII deletion, backup scheduling and a real restore drill are not signed off'},
  {id:'billing',ready:false,label:'Razorpay hosted payments, monthly renewals, immutable credit allocation, processed-refund recovery and GST document register are implemented. Live merchant settlement, chargeback reconciliation, funding and accepted call costs still require verification.'}
 ];
 const external=[
  {id:'india_kyc',verified:false,label:'India business KYC and permitted traffic classification require Plivo/provider confirmation'},
  {id:'approved_caller',verified:false,label:'Approved Plivo Indian caller number and verified live route require provider confirmation'},
  {id:'consent_dnd',verified:false,label:'Live recipient consent, DND evidence, call-time rules and recording notice require operator sign-off'},
  {id:'internal_pilot',verified:false,label:'Real signed Plivo internal pilot call, audio quality and CRM result require human acceptance'},
  {id:'admin_mfa',verified:false,label:'Per-account MFA rollout and operator access review require production sign-off'}
 ];
 return {
  provider:'Plivo',
  checkedAt:new Date().toISOString(),
  mode:'prelaunch_read_only',
  environment:configured,
  engineering,
  external,
  scriptedCallingImplemented:true,
  realTimeConversationImplemented:false, // unrestricted world-knowledge LLM (legacy field)
  groundedRealTimeConversationImplemented:true,
  boundedCustomRealtimeImplemented:true,
  customRealtime:{maxConfiguredSeconds:behaviorRealtimePolicy(env).maxSeconds,callingSwitchConfigured:behaviorCallsEnabled(env),liveAudioVerified:false,liveStaffTransferImplemented:true,liveStaffTransferConfigured:liveHandoffConfigured(env),liveStaffTransferVerified:false},
  billing:{gateway:'Razorpay',credentialsSyntacticallyConfigured:razorpayRecoveryConfigured(env),newCheckoutEnabled:razorpayCheckoutAvailable(env),recurringCheckoutConfigured:razorpayCheckoutAvailable(env)&&env.AR3D_RAZORPAY_SUBSCRIPTIONS_ENABLED==='true',automaticRefundRecoveryConfigured:env.AR3D_RAZORPAY_REFUND_RECOVERY_ENABLED==='true',recoveryQueueConfigured:typeof env.BEHAVIOR_TICKS?.send==='function',gstNumberingSwitchConfigured:env.AR3D_GST_DOCUMENTS_ENABLED==='true',merchantSettlementVerified:false,liveRenewalVerified:false,statutoryIssuanceVerified:false,gstIrpRegistrationImplemented:true,gstIrpConfigured:!!gstIrpConfig(env||{})},
  commercialControls:{semanticSelectionImplemented:true,semanticFundingConfigured:semanticFundingReady,groundedVoiceRepliesImplemented:true,groundedVoiceRepliesReady,privateRecordIssuerAdapterImplemented:true,privateIdentityIssuerAdapterImplemented:true,consentIssuerBindingConfigured:typeof env?.CALLING_CONSENT_SERVICE?.fetch==='function',privateIssuerBindingsConfigured:typeof env?.INDUSTRY_NOTICE_RECORD_SERVICE?.fetch==='function'&&typeof env?.INDUSTRY_NOTICE_IDENTITY_SERVICE?.fetch==='function',privateIssuerKeyRegistryPresent:noticeIssuerRegistryConfigured(env),carrierDndBindingConfigured:typeof env?.CALLING_DND_SERVICE?.fetch==='function',strictPairedRestoreImplemented:true,productionBackupVerified:false,independentSecurityReviewVerified:false},
  approvedLocalCallerBinding:env?.AR3D_PLIVO_CALLER_NUMBER==='+918065491333',
  productionOriginMatched:env?.AR3D_SCRIPTED_PILOT_ORIGIN==='https://aicalling.ar3dstudio.in',
  credentialsValidatedWithProvider:false,
  kycStatusVerified:false,
  liveCallAttempted:false,
  customerCallsAuthorizedByThisReport:false,
  canClaimProductionReady:false,
  notice:'Grounded natural-language answers from approved public FAQs are implemented in the selected live voice. Unrestricted world-knowledge answers are not implemented. Staff transfer is gated by tenant route review, independent funding and carrier approval; live carrier acceptance remains unverified. Configuration, stored audio and payment code do not establish carrier approval, merchant settlement or live audio quality.'
 };
}

// This concise operator checklist is derived only from Worker binding shape
// and R2 metadata. It does not prove telecom authorization, deployment or
// actual provider calls; no secrets or customer records are exposed.
export function productionSetupActions(snapshot,audioPacks,internalLead){
 const flags=Object.fromEntries((snapshot?.environment||[]).map(x=>[x.id,!!x.configured]));
 const hindi=Array.isArray(audioPacks)?audioPacks.find(x=>x?.language==='hi'):null;
 const step=(id,owner,label,ready,note)=>({id,owner,label,ready:Boolean(ready),note});
 return [
  step('deploy','Operator','Verify production Cloudflare main-push deployment',false,
   'Check the latest deploy-production.yml main run and Cloudflare ar3d-ai-calling Deployments. Confirm the safe POST Hangup smoke. PR CI is not proof of deployment.'),
  step('plivo_secrets','Operator','Set server-side Plivo Auth ID and Token',
   flags.plivoAuthId&&flags.plivoAuthToken,
   'Use Worker Secrets PLIVO_AUTH_ID and PLIVO_AUTH_TOKEN, not chat, code or a public Variable.'),
  step('caller','Operator','Verify selected 080 caller and Plivo number ownership',
   flags.plivoCallerNumber&&snapshot?.approvedLocalCallerBinding,
   'Caller must be +918065491333; use MFA-only Check Plivo API & rented numbers. A matching number does not authorize promotional calling.'),
  step('callback','Operator','Set exact HTTPS callback origin',
   flags.pilotOrigin&&snapshot?.productionOriginMatched,
   'AR3D_SCRIPTED_PILOT_ORIGIN must be https://aicalling.ar3dstudio.in in the isolated Worker.'),
  step('hindi_audio','Operator','Review Hindi private R2 prompt pack and actual sound',
   !!hindi?.ready,
   'All scripted-phone-pilot/hi required MP3 object metadata must be ready; listen to opening, question and closing manually.'),
  step('recording','Operator','Confirm recording authorization and notice',
   flags.recordingAuthorizationMarked,
   'Set AR3D_PLIVO_RECORDING_AUTH=confirmed only after verifying recording permission, access and recipient notice.'),
  step('recipient','Operator','Enter owned verified internal mobile and CRM identifiers',
   flags.pilotDestination&&flags.pilotTenantId&&flags.pilotLeadId,
   'Configure AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER, AR3D_SCRIPTED_PILOT_TENANT_ID and AR3D_SCRIPTED_PILOT_LEAD_ID for an internal consenting recipient.'),
  step('recipient_match','Operator','Check internal CRM tenant and mobile match (no call)',
   internalLead?.ready===true,
   ({matched:'Configured lead matches the mobile in an available tenant and is not locally blocked. This is not proof of consent or external DND clearance.',
     configuration_missing:'Set a valid Indian mobile, tenant UUID and lead UUID first.',
     tenant_unavailable:'Configured tenant is unavailable or its CRM binding cannot be resolved.',
     lead_unavailable:'Lead is missing, mobile does not match, or local opt-out/consent/DND prevents the pilot.',
     check_unavailable:'CRM readiness read failed; retry the read-only check.'})[internalLead?.state]||'Internal CRM match has not been checked.'),
  step('traffic','Plivo/provider','Verify permitted service/transactional calling purpose',false,
   'India Business KYC and 080 caller ownership do not authorize promotional builder lead calls or unrelated client traffic.'),
  step('internal_call','Operator','Complete one signed Production acceptance call',false,
   'With allowed purpose and verified owned recipient only, temporarily enable the internal pilot, then review Plivo Logs, seven Hindi turns, signed callbacks and CRM.'),
  step('customer_campaigns','Provider/operator','Obtain independent traffic authorization before customer campaigns',false,
   'Do not bypass AR3D_SCRIPTED_CAMPAIGNS_ENABLED or suppression gates. Obtain written Plivo permission for the exact campaign purpose, verify the caller route, consent and DND rules, then enable the production switch. Allocated minutes and a funding envelope do not grant dial permission.'),
  step('consent_issuer','Operator/data provider','Bind independent purpose-specific consent verification service',
   snapshot?.commercialControls?.consentIssuerBindingConfigured,
   'Configure CALLING_CONSENT_SERVICE. Every commercial call must receive a fresh nonce-bound proof matching tenant, lead, number, purpose and consent record; a stored reference or client checkbox is not proof.'),
  step('carrier_dnd','Operator/provider','Bind private carrier DND suppression service',
   snapshot?.commercialControls?.carrierDndBindingConfigured,
   'Configure the private CALLING_DND_SERVICE binding. Every outbound attempt must receive a fresh nonce-bound allowed decision for the exact tenant, Indian mobile and purpose; a present binding is not proof of live carrier health.'),
  step('industry_notice_issuers','Operator/data provider','Bind independent industry record and recipient identity issuers',
   snapshot?.commercialControls?.privateIssuerBindingsConfigured&&snapshot?.commercialControls?.privateIssuerKeyRegistryPresent,
   'Configure separate INDUSTRY_NOTICE_RECORD_SERVICE and INDUSTRY_NOTICE_IDENTITY_SERVICE bindings plus tenant-specific AR3D_NOTICE_ISSUER_KEYS_JSON. Verify independent keys and signed live records; no customer data is sent to the identity issuer.'),
  step('semantic_faq','Operator','Configure funded grounded natural AI voice replies',
   snapshot?.commercialControls?.groundedVoiceRepliesReady,
   'Configure SARVAM_CONVERSATION_API_KEY, the existing SARVAM_API_KEY speech credential, written funding reference, daily request cap and expiry. Eligible live conversational agents use the selected reviewed voice automatically. Answers are short paraphrases grounded in one approved public FAQ; unsupported or private questions fall back to the reviewed answer. No CRM lookup, private records, external facts or actions are exposed to the model.'),
  step('razorpay_live','Payment provider/operator','Verify Razorpay merchant settlement, webhook signatures and refund reconciliation',false,
   'Complete live merchant onboarding, verify successful INR settlement and signed webhook delivery, and reconcile a real refund/chargeback before accepting customer money or enabling automatic renewal.'),
  step('gst_irp_live','GST provider/operator','Verify GST IRP/GSP registration and accepted e-invoice issuance',false,
   'Confirm GSTIN, authorized GSP credentials, production IRP registration and a successfully accepted statutory invoice. Numbering code alone is not statutory issuance.'),
  step('backup_restore','Operator','Configure scheduled encrypted paired D1/R2 backups and pass an isolated restore drill',false,
   'Configure the dedicated private backup R2 bucket, 32-byte encryption key and scoped source/destination credentials described in docs/production-backup.md. Then run the scheduled workflow and verify the downloaded encrypted D1/R2 bundle; no production restore is performed.'),
  step('custom_ai_acceptance','Operator/customer','Complete real Custom AI call and reconcile audio, CRM, wallet, CDR and provider costs',false,
   'Use an explicitly consenting internal recipient only after carrier/DND gates pass. Verify signed session, interruption, playback acknowledgement, measured reply, CRM result, wallet settlement and both Plivo/Sarvam expenses.'),
  step('live_staff_transfer','Operator','Verify a staffed human handoff destination and signed completion',false,
   'Configure an actually staffed destination and prove transfer, fallback, opt-out and audit behavior. A handoff request or callback task is not a live transfer.'),
  step('independent_security_review','Independent reviewer','Complete independent security and commercial audit',false,
   'Review tenant isolation, auth/MFA, consent/DND, billing, Razorpay, GST, privacy deletion, backup/restore, logging and production deployment evidence.')
 ];
}
export async function handleLaunchReadiness(req,env,user){
 const url=new URL(req.url);
 if(url.pathname!==PATH)return null;
 if(req.method!=='GET')return json({error:'method not allowed'},405);
 if(url.search)return json({error:'unsupported query'},400);
 if(user?.globalRole!=='super_admin')return json({error:'forbidden'},403);
 const now=Date.now();
 const mfa=await env.CONTROL_DB.prepare(`SELECT 1 AS verified
  FROM human_mfa_settings m JOIN human_sessions s ON s.user_id=m.user_id
  WHERE m.user_id=? AND s.token_hash=? AND m.enabled_at IS NOT NULL
    AND s.created_at>=m.enabled_at AND s.revoked_at IS NULL AND s.expires_at>? LIMIT 1`)
   .bind(user.id,user.token_hash,now).first();
 if(!mfa)return json({error:'current Super Admin MFA session required'},403);
 env=await resolveFundingEnv(env);
 // R2 HEAD metadata only, after fresh MFA verification. No audio-body reads.
 const audioPacks=await Promise.all(['hi','en'].map(language=>
  inspectScriptedPromptPack(env,language)));
 const internalLead=await inspectInternalPilotLead(env);
 const snapshot=buildPlivoReadinessSnapshot(env);
 return json({...snapshot,audioPacks,internalLead,
  setupActions:productionSetupActions(snapshot,audioPacks,internalLead)});
}
