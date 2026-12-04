import {currentPropertyFollowup} from './ai-behavior-property-followup.mjs';
// Super Admin reviews exact static script/recipient/route, Client Admin releases
// only reviewed jobs. No provider POST, paid generation or automatic consent.
import {currentSuperAdminMfa,requireMembership,mutationOriginAllowed} from './human-auth.mjs';
import {currentIndustryDispatchAuthorizer} from './industry-dispatch-authority.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {approvedCampaignPhone} from './scripted-phone-pilot.mjs';
import {readApprovedBehaviorPack,readInternalJobPack,ownerScope} from './ai-behavior-voice-routes.mjs';
import {assertCurrentPropertyKnowledge} from './ai-behavior-property-knowledge.mjs';
import {uuid,digest,exact,reference,purposeCode,callSeconds,behaviorReviewDigest,behaviorEligibility,behaviorJob,validatePublicCallPack,currentBehaviorPack,behaviorDeadline,realtimeBehaviorPack,realtimeBudgetOkay,behaviorRealtimePolicy,realtimeDurationAllowed,realtimeConcurrencyLimit,behaviorVoiceEvidence,behaviorCommunicationType} from './ai-behavior-jobs-common.mjs';
import {behaviorDispatchConfig,behaviorDispatchReadiness,behaviorJobBudget} from './ai-behavior-dispatch.mjs';
import {providerBudgetPosition} from './provider-cost-reservations.mjs';
import {readBehaviorAccountingRows,behaviorProviderEvidence,staffProviderEvidence} from './ai-behavior-provider-evidence.mjs';
import {firstPartyConsentExpiry,firstPartyDndExpiry} from './first-party-calling-policy.mjs';
import {semanticFundingConfig} from './ai-behavior-semantic.mjs';
const BASE='/v1/human/ai-behavior-jobs';
const reply=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const err=(error,status=400)=>reply({error},status);
const ids=x=>Array.isArray(x)&&x.length>0&&x.length<=50&&x.every(uuid)&&new Set(x.map(v=>v.toLowerCase())).size===x.length;
const phone=x=>typeof x==='string'&&/^\+91[6-9]\d{9}$/.test(x);
const view=(j,voiceEvidence=null)=>({id:j.id,leadId:j.lead_id,agentId:j.agent_id,revision:j.revision,configDigest:j.config_sha256,manifestDigest:j.manifest_sha256,purposeCode:j.purpose_code,maxSeconds:j.max_seconds,
 state:j.state,reviewExpiresAt:j.review_expires_at,releaseExpiresAt:j.release_expires_at,revoked:j.revoked_at!==null,connectedSeconds:j.connected_seconds,chargedSeconds:j.billed_seconds,
 result:j.result,resultDetails:j.result_json?JSON.parse(j.result_json):null,destinationLast4:j.destination.slice(-4),voiceEvidence,
 handoff:j.handoff_state?{state:j.handoff_state,billedSeconds:j.handoff_billed_seconds,connectedSeconds:j.handoff_connected_seconds}:null,
 followup:j.followup_kind?{kind:j.followup_kind,state:j.followup_state,createdAt:j.followup_created_at,closedAt:j.followup_closed_at,resolution:j.followup_resolution,contactBlocked:j.followup_contact_blocked===1}:null});
const taskContactScope="EXISTS(SELECT 1 FROM leads l WHERE l.tenant_id=j.tenant_id AND l.id=j.lead_id AND l.mobile_e164=j.destination AND l.consent_status<>'denied' AND l.dnd_status<>'blocked' AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)))";
const reviewFields=['tenantId','action','agentId','revision','configDigest','manifestDigest','purposeCode','maxSeconds','leadIds','dndReference','providerReference','reviewExpiresAt','confirmReviewedPublicPurpose'];

const INTERNAL_TEST_PURPOSE='internal_ai_test';
const INTERNAL_TEST_CONSENT_CONFIRM='I_OWN_THIS_INTERNAL_TEST_NUMBER_AND_CONSENT_TO_LIVE_AI_SPEECH_PROCESSING_AND_TRANSCRIPT_RETENTION';
const INTERNAL_TEST_PREPARE_CONFIRM='PREPARE_ONE_INTERNAL_CUSTOM_AI_TEST';

async function internalTestScope(env,tenantId,now){
 const leadId=env.AR3D_SCRIPTED_PILOT_LEAD_ID,destination=env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER;
 if(!uuid(tenantId)||!uuid(leadId)||!phone(destination))return {state:'configuration_missing'};
 if(tenantId!==env.AR3D_SCRIPTED_PILOT_TENANT_ID)return {state:'internal_test_tenant_mismatch'};
 const tenant=await env.CONTROL_DB.prepare("SELECT id,display_name,status,storage_mode FROM tenants WHERE id=? AND status='active' AND storage_mode='shared'").bind(tenantId).first();
 if(!tenant)return {state:'internal_tenant_unavailable'};
 const db=env.CRM_DB,lead=await db.prepare("SELECT id,name,mobile_e164,updated_at,consent_status,dnd_status FROM leads WHERE tenant_id=? AND id=?").bind(tenantId,leadId).first();
 if(!lead||lead.mobile_e164!==destination)return {state:'internal_test_lead_unavailable'};
 const [global,localOptOut,erased,claim]=await Promise.all([
  env.CONTROL_DB.prepare('SELECT 1 AS blocked FROM global_call_suppressions WHERE mobile_e164=? LIMIT 1').bind(destination).first(),
  db.prepare('SELECT 1 AS blocked FROM lead_opt_out_events WHERE tenant_id=? AND lead_id=? LIMIT 1').bind(tenantId,leadId).first(),
  db.prepare('SELECT 1 AS blocked FROM customer_erasure_receipts WHERE tenant_id=? AND (lead_id=? OR mobile_e164=?) LIMIT 1').bind(tenantId,leadId,destination).first(),
  db.prepare("SELECT id,declared_status AS declaredStatus,consent_type AS consentType,purpose_code AS purpose,channel,evidence_reference AS evidenceReference,captured_at AS capturedAt,expires_at AS expiresAt,review_status AS reviewStatus,submitted_at AS submittedAt FROM lead_consent_claims WHERE tenant_id=? AND lead_id=? AND destination=? AND purpose_code=? ORDER BY submitted_at DESC,id DESC LIMIT 1").bind(tenantId,leadId,destination,INTERNAL_TEST_PURPOSE).first()
 ]);
 const blocked=!!global||!!localOptOut||!!erased||lead.consent_status==='denied'||lead.dnd_status==='blocked';
 const used=claim?.reviewStatus==='approved'?await db.prepare('SELECT id FROM ai_behavior_call_jobs WHERE tenant_id=? AND lead_id=? AND purpose_code=? AND consent_ref=? LIMIT 1').bind(tenantId,leadId,INTERNAL_TEST_PURPOSE,claim.evidenceReference).first():null;
 let consentStatus='missing';
 if(blocked)consentStatus='blocked';
 else if(claim){
  if(claim.declaredStatus!=='yes')consentStatus='declined';
  else if(claim.reviewStatus==='pending')consentStatus='pending';
  else if(claim.reviewStatus==='approved'){
   const scope={tenantId,leadId,destination,purpose:INTERNAL_TEST_PURPOSE,consentReference:claim.evidenceReference};
   const [consentUntil,dndUntil]=await Promise.all([
    firstPartyConsentExpiry(db,scope,{now}),
    firstPartyDndExpiry(env.CONTROL_DB,db,scope,{now})
   ]);
   consentStatus=consentUntil!==null&&dndUntil!==null?(used?'used':'approved'):'expired_or_suppressed';
  }else consentStatus='rejected';
 }
 return {state:'ready',tenant,lead,leadId,destination,blocked,globalSuppressed:!!global,claim,consentStatus};
}

function internalTestBudget(env,scope){
 return behaviorJobBudget(env,{tenant_id:scope.tenant.id,lead_id:scope.leadId,destination:scope.destination,
  purpose_code:INTERNAL_TEST_PURPOSE,max_seconds:90,consent_ref:scope.claim?.evidenceReference});
}

async function internalTestSemanticCapacity(env,now){
 const policy=semanticFundingConfig(env);
 if(!policy||policy.until<=now)return {ready:false,remaining:0};
 const day=new Date(now).toISOString().slice(0,10);
 const row=await env.CONTROL_DB.prepare('SELECT COUNT(*) AS n FROM ai_semantic_request_claims WHERE day_utc=?').bind(day).first();
 const remaining=Math.max(0,policy.limit-Number(row?.n||0));
 return {ready:remaining>=2,remaining,until:policy.until};
}

function internalPackScope(scope,user){
 return {tenant_id:scope.tenant.id,lead_id:scope.leadId,destination:scope.destination,reviewed_by:user.id,
  purpose_code:INTERNAL_TEST_PURPOSE,max_seconds:90,consent_ref:scope.claim?.evidenceReference};
}
async function internalTestSnapshot(env,tenantId,now,user){
 const scope=await internalTestScope(env,tenantId,now);
 if(scope.state!=='ready')return reply({state:scope.state,tenantId:uuid(tenantId)?tenantId:null,configuredNumberLast4:typeof env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER==='string'?env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER.slice(-4):null,
  notice:'Configure the existing AR3D Internal test tenant, lead and verified test number before preparing a call.'});
 const readiness=await behaviorDispatchReadiness(env,{now,purposeCode:INTERNAL_TEST_PURPOSE});
 const semanticCapacity=await internalTestSemanticCapacity(env,now),semanticConfigured=semanticCapacity.ready,versions=[];
 const wallet=await env.CONTROL_DB.prepare('SELECT balance_seconds AS seconds FROM tenant_minute_ledger WHERE tenant_id=? ORDER BY sequence DESC LIMIT 1').bind(tenantId).first();
 const walletSeconds=Number.isSafeInteger(wallet?.seconds)?wallet.seconds:0;
 const budgetConfig=readiness.ready?internalTestBudget(readiness.ready.env,scope):null;
 const providerPosition=budgetConfig?await providerBudgetPosition(env.CONTROL_DB,budgetConfig):{ready:false,remainingSeconds:0,reason:'provider_funding_not_configured'};
 const providerFundingReady=providerPosition.ready===true&&providerPosition.remainingSeconds>=90;
 const rows=await env.CONTROL_DB.prepare("SELECT v.agent_id AS id,v.revision,v.config_sha256 AS digest,v.config_json AS configJson FROM ai_behavior_versions v JOIN (SELECT tenant_id,agent_id,revision,decision FROM ai_behavior_reviews UNION SELECT tenant_id,agent_id,revision,decision FROM ai_owner_test_reviews) r ON r.tenant_id=v.tenant_id AND r.agent_id=v.agent_id AND r.revision=v.revision AND r.decision='approved' WHERE v.tenant_id=? AND v.revision=(SELECT MAX(w.revision) FROM ai_behavior_versions w WHERE w.tenant_id=v.tenant_id AND w.agent_id=v.agent_id) ORDER BY v.created_at DESC LIMIT 25").bind(tenantId).all();
 for(const row of rows.results){
  try{
   const config=JSON.parse(row.configJson),voice=config.voice||{};
   if(config.mode!=='conversational'||voice.delivery!=='live'||voice.streamAudio!=='mulaw8k'||
      voice.semanticVersion!==1||voice.groundedRepliesVersion!==1)continue;
   const pack=await validatePublicCallPack(await readInternalJobPack(env,{tenantId,agentId:row.id,revision:row.revision,configDigest:row.digest},internalPackScope(scope,user)));
   if(!realtimeBehaviorPack(pack))continue;
   await assertCurrentPropertyKnowledge(env.CRM_DB,tenantId,pack.config);
   const fundingReady=providerFundingReady&&!!budgetConfig&&realtimeBudgetOkay(budgetConfig,pack)&&realtimeDurationAllowed(env,90);
   versions.push({id:row.id,revision:row.revision,digest:row.digest,manifestDigest:pack.manifestSha256,
    name:pack.config.name,category:pack.config.category,language:pack.config.language,prompts:pack.manifest.entries.length,
    realtime:true,naturalReady:semanticConfigured,fundingReady,
    reason:!semanticConfigured?'semantic_funding_required':!fundingReady?'realtime_funding_or_capacity_required':null});
  }catch{/* Incomplete, stale, rejected or unverified packages are not testable. */}
 }
 const jobs=await env.CRM_DB.prepare("SELECT id,state,result,connected_seconds AS connectedSeconds,billed_seconds AS billedSeconds,verified_at AS verifiedAt,review_expires_at AS reviewExpiresAt FROM ai_behavior_call_jobs WHERE tenant_id=? AND lead_id=? AND purpose_code=? ORDER BY reviewed_at DESC,id DESC LIMIT 5").bind(tenantId,scope.leadId,INTERNAL_TEST_PURPOSE).all();
 const ownerVersions=await ownerScope(env,tenantId,user.id)?(await env.CONTROL_DB.prepare("SELECT v.agent_id AS id,v.revision,v.config_sha256 AS digest,json_extract(v.config_json,'$.name') AS name FROM ai_behavior_versions v WHERE v.tenant_id=? AND v.created_by=? AND json_extract(v.config_json,'$.voice.groundedRepliesVersion')=1 AND json_extract(v.config_json,'$.mode')='conversational' AND v.revision=(SELECT MAX(w.revision) FROM ai_behavior_versions w WHERE w.tenant_id=v.tenant_id AND w.agent_id=v.agent_id) ORDER BY v.created_at DESC LIMIT 25").bind(tenantId,user.id).all()).results:[];
 return reply({state:'ready',ownerVersions,tenantId,tenantName:scope.tenant.display_name,numberLast4:scope.destination.slice(-4),
  consent:{status:scope.consentStatus,blocked:scope.blocked,claimId:scope.claim?.id||null,expiresAt:scope.claim?.expiresAt||null},
  readiness:{carrierReady:!!readiness.ready,reason:readiness.reason,callingWindowOpen:readiness.windowOpen,
   semanticFundingConfigured:semanticConfigured,semanticRequestsRemaining:semanticCapacity.remaining,walletSeconds,walletReady:walletSeconds>=90,
   testReserveMicros:budgetConfig?.plivo.currency==='INR'&&budgetConfig.sarvam.currency==='INR'?{plivo:3*budgetConfig.plivo.pulseMicros,sarvam:3*budgetConfig.sarvam.pulseMicros}:null,
   providerBudgetReady:providerFundingReady,providerRemainingSeconds:providerPosition.remainingSeconds,providerBudgetReason:providerPosition.reason||null,realtimeMaxSeconds:behaviorRealtimePolicy(env).maxSeconds,
   configuredSharedSlots:realtimeConcurrencyLimit(env),providerAccountLiveVerified:false},
  versions,jobs:jobs.results.map(j=>({...j,verifiedAt:Number.isSafeInteger(j.verifiedAt)?new Date(j.verifiedAt).toISOString():null,
   reviewExpiresAt:Number.isSafeInteger(j.reviewExpiresAt)?new Date(j.reviewExpiresAt).toISOString():null})),
  notice:'This panel prepares one call to the configured AR3D Internal test device. It uses the approved real-time conversational package, not the legacy fixed-question MP3 questionnaire. No call is placed by Refresh, consent submission, consent review or Prepare.'});
}

async function submitInternalTestConsent(env,user,tenantId,d,now){
 if(!exact(d,['tenantId','action','confirm'])||d.tenantId!==tenantId||d.action!=='consent'||d.confirm!==INTERNAL_TEST_CONSENT_CONFIRM)return err('explicit_internal_test_consent_required',400);
 const scope=await internalTestScope(env,tenantId,now);
 if(scope.state!=='ready')return err(scope.state,409);
 if(scope.blocked)return err('internal_test_number_suppressed_or_blocked',409);
 if(scope.claim?.declaredStatus==='no')return err('internal_test_consent_declined',409);
 if(scope.consentStatus==='approved')return reply({consent:{status:'approved',claimId:scope.claim.id,expiresAt:scope.claim.expiresAt},callsStarted:0,replayed:true});
 if(scope.consentStatus==='pending')return reply({consent:{status:'pending',claimId:scope.claim.id,expiresAt:scope.claim.expiresAt},callsStarted:0,replayed:true});
 const id=crypto.randomUUID(),at=new Date(now).toISOString(),expiresAt=new Date(now+86400000).toISOString(),
  evidenceReference='internal-ai-test-owner:'+id,sourceReference='AR3D internal test recipient confirmation';
 if(!await currentSuperAdminMfa(env.CONTROL_DB,user,now))return err('forbidden',403);
 const [insert]=await env.CRM_DB.batch([
  env.CRM_DB.prepare("INSERT INTO lead_consent_claims(tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,evidence_reference,captured_at,expires_at,source_name,source_reference,submitted_by,submitted_at,review_status) SELECT ?,?,?,?,'yes','explicit',?,'other',?,?,?,?,?,?,?,'pending' WHERE (SELECT id FROM lead_consent_claims WHERE tenant_id=? AND lead_id=? AND destination=? AND purpose_code=? ORDER BY submitted_at DESC,id DESC LIMIT 1) IS ?")
   .bind(tenantId,id,scope.leadId,scope.destination,INTERNAL_TEST_PURPOSE,evidenceReference,at,expiresAt,'AR3D Internal Test',sourceReference,user.id,at,tenantId,scope.leadId,scope.destination,INTERNAL_TEST_PURPOSE,scope.claim?.id??null),
  env.CRM_DB.prepare("INSERT INTO crm_audit_events(tenant_id,id,actor,action,target_id,created_at) SELECT ?,?,'human:'||?,'consent_claim.submitted',?,? WHERE changes()=1")
   .bind(tenantId,crypto.randomUUID(),user.id,scope.leadId,at)
 ]);
 if(insert.meta.changes===0){
  const latest=await internalTestScope(env,tenantId,now);
  if(latest.consentStatus==='pending'||latest.consentStatus==='approved'){
   return reply({consent:{status:latest.consentStatus,claimId:latest.claim.id,expiresAt:latest.claim.expiresAt},callsStarted:0,replayed:true});
  }
  return err('internal_test_consent_changed',409);
 }
 return reply({consent:{status:'pending',claimId:id,expiresAt},consentGranted:false,executionAllowed:false,callsStarted:0,
  notice:'One-time internal test consent evidence was recorded as pending. Review it before preparing the call.'},201);
}

async function prepareInternalTestJob(env,user,tenantId,d,now){
 if(!exact(d,['tenantId','action','agentId','revision','configDigest','manifestDigest','confirm'])||
  d.tenantId!==tenantId||d.action!=='prepare'||d.confirm!==INTERNAL_TEST_PREPARE_CONFIRM||
  !uuid(d.agentId)||!Number.isInteger(d.revision)||d.revision<1||d.revision>100||
  !digest(d.configDigest)||!digest(d.manifestDigest))return err('invalid_internal_test_prepare',400);
 const scope=await internalTestScope(env,tenantId,now);
 if(scope.state!=='ready')return err(scope.state,409);
 if(scope.blocked||scope.consentStatus!=='approved'||!scope.claim?.evidenceReference)return err('internal_test_consent_or_suppression_not_ready',409);
 const consentScope={tenantId,leadId:scope.leadId,destination:scope.destination,purpose:INTERNAL_TEST_PURPOSE,consentReference:scope.claim.evidenceReference};
 const [consentUntil,dndUntil]=await Promise.all([
  firstPartyConsentExpiry(env.CRM_DB,consentScope,{now}),
  firstPartyDndExpiry(env.CONTROL_DB,env.CRM_DB,consentScope,{now})
 ]);
 if(consentUntil===null||dndUntil===null)return err('internal_test_consent_or_dnd_not_ready',409);
 const readiness=await behaviorDispatchReadiness(env,{now,purposeCode:INTERNAL_TEST_PURPOSE});
 if(!readiness.ready)return err(readiness.reason||'internal_test_dispatch_not_ready',409);
 if(!readiness.ready.windowOpen)return err('outside_calling_hours',409);
 const semanticCapacity=await internalTestSemanticCapacity(env,now);
 if(!semanticCapacity.ready)return err('semantic_funding_required_or_daily_limit_exhausted',409);
 const phoneConfig=readiness.ready.config;
 if(phoneConfig.communicationType!=='service'||phoneConfig.tenant!==tenantId||
  phoneConfig.lead!==scope.leadId||phoneConfig.destination!==scope.destination||
  !reference(phoneConfig.callerApprovalReference,10))return err('internal_test_service_caller_not_ready',409);
 let pack;
 try{
  pack=await validatePublicCallPack(await readInternalJobPack(env,{tenantId,agentId:d.agentId,revision:d.revision,
   configDigest:d.configDigest,manifestDigest:d.manifestDigest},internalPackScope(scope,user)));
  await assertCurrentPropertyKnowledge(env.CRM_DB,tenantId,pack.config);
 }catch{return err('internal_test_voice_package_not_approved_or_current',409)}
 if(pack.config.mode!=='conversational'||!realtimeBehaviorPack(pack)||
  pack.config.voice.semanticVersion!==1||pack.config.voice.groundedRepliesVersion!==1)
  return err('internal_test_requires_live_grounded_conversational_agent',409);
 const budgetConfig=internalTestBudget(readiness.ready.env,scope),providerPosition=await providerBudgetPosition(env.CONTROL_DB,budgetConfig);
 if(!providerPosition.ready||providerPosition.remainingSeconds<90)return err('provider_balance_or_budget_insufficient',409);
 if(!realtimeDurationAllowed(env,90)||!realtimeBudgetOkay(budgetConfig,pack))
  return err('realtime_funding_or_capacity_required',409);
 const wallet=await env.CONTROL_DB.prepare('SELECT balance_seconds AS seconds FROM tenant_minute_ledger WHERE tenant_id=? ORDER BY sequence DESC LIMIT 1').bind(tenantId).first();
 if(!Number.isSafeInteger(wallet?.seconds)||wallet.seconds<90)return err('internal_test_wallet_minutes_required',409);
 const active=await env.CRM_DB.prepare("SELECT id,state FROM ai_behavior_call_jobs WHERE tenant_id=? AND lead_id=? AND purpose_code=? AND state NOT IN('settled','revoked','not_submitted','blocked') ORDER BY reviewed_at DESC LIMIT 1")
  .bind(tenantId,scope.leadId,INTERNAL_TEST_PURPOSE).first();
 if(active)return err('previous_internal_test_job_still_active',409);
 const stamp=now,reviewExpiresAt=now+15*60000;
 if(!await currentSuperAdminMfa(env.CONTROL_DB,user,stamp))return err('forbidden',403);
 const job={tenant_id:tenantId,id:crypto.randomUUID(),lead_id:scope.leadId,agent_id:d.agentId,revision:d.revision,
  config_sha256:pack.manifest.configDigest,manifest_sha256:pack.manifestSha256,purpose_code:INTERNAL_TEST_PURPOSE,
  max_seconds:90,language:pack.config.language==='en'?'en':'hi',destination:scope.destination,lead_updated_at:scope.lead.updated_at,
  consent_ref:scope.claim.evidenceReference,dnd_ref:'internal-ai-test-dnd:'+scope.claim.id,
  provider_ref:phoneConfig.callerApprovalReference,provider_account_id:phoneConfig.authId,caller:phoneConfig.caller,
  reviewed_by:user.id,reviewed_at:stamp,review_expires_at:reviewExpiresAt,updated_at:stamp};
 job.review_sha256=await behaviorReviewDigest(job);
 const saved=await env.CRM_DB.prepare("INSERT INTO ai_behavior_call_jobs(tenant_id,id,lead_id,agent_id,revision,config_sha256,manifest_sha256,purpose_code,max_seconds,language,destination,lead_updated_at,consent_ref,dnd_ref,provider_ref,provider_account_id,caller,reviewed_by,reviewed_at,review_expires_at,updated_at,review_sha256) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM ai_behavior_call_jobs WHERE tenant_id=? AND lead_id=? AND purpose_code=? AND consent_ref=?)")
  .bind(job.tenant_id,job.id,job.lead_id,job.agent_id,job.revision,job.config_sha256,job.manifest_sha256,job.purpose_code,
   job.max_seconds,job.language,job.destination,job.lead_updated_at,job.consent_ref,job.dnd_ref,job.provider_ref,
   job.provider_account_id,job.caller,job.reviewed_by,job.reviewed_at,job.review_expires_at,job.updated_at,job.review_sha256,job.tenant_id,job.lead_id,job.purpose_code,job.consent_ref).run();
 if(Number(saved.meta?.changes||0)!==1)return err('internal_test_job_conflict',409);
 return reply({jobId:job.id,state:'reviewed',maxSeconds:job.max_seconds,destinationLast4:job.destination.slice(-4),
  callsStarted:0,notice:'One reviewed real-time Custom AI test job is ready. No call has been placed. Use Start one test call to authorize the single call.'},201);
}

export async function handleBehaviorCallJobs(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url),internalTest=url.pathname===BASE+'/internal-test';if(url.pathname!==BASE&&!internalTest)return null;
 if(!['GET','POST'].includes(req.method))return err('method_not_allowed',405);
 let d,tid;
 try{
  if(req.method==='POST'){
   if(url.search||!mutationOriginAllowed(req)||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid_behavior_job_request');
   d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,12000)));tid=d?.tenantId;
  }else{if(internalTest&&url.search)return err('invalid_internal_test_query');tid=internalTest?env.AR3D_SCRIPTED_PILOT_TENANT_ID:url.searchParams.get('tenantId')}
 }catch{return err('invalid_behavior_job_request')}
 if(!user?.id)return err('forbidden',403);
 const c=env.CONTROL_DB,db=env.CRM_DB,started=Date.now(),clock=()=>now+Math.max(0,Date.now()-started);
 try{
  const admin=user.globalRole==='super_admin';
  if(admin){if(!await currentSuperAdminMfa(c,user,now))return err('forbidden',403)}
  else if(internalTest||!await requireMembership(c,user,tid,req.method==='POST'))return err('forbidden',403);
  if(!uuid(tid))return internalTest&&req.method==='GET'?reply({state:'configuration_missing',configuredNumberLast4:typeof env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER==='string'?env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER.slice(-4):null,notice:'Configure the existing AR3D Internal test tenant, lead and verified number settings.'}):internalTest?err('internal_test_configuration_missing',409):err('forbidden',403);
  const tenant=await c.prepare("SELECT id,display_name FROM tenants WHERE id=? AND status='active' AND storage_mode='shared'").bind(tid).first();
  if(!tenant)return internalTest?err('internal_test_tenant_unavailable',409):err('active_shared_tenant_required',403);
  if(internalTest&&req.method==='GET')return internalTestSnapshot(env,tid,clock(),user);
  if(internalTest&&d?.action==='consent')return submitInternalTestConsent(env,user,tid,d,clock());
  if(internalTest&&d?.action==='prepare')return prepareInternalTestJob(env,user,tid,d,clock());
  if(internalTest&&d?.action!=='start')return err('invalid_internal_test_action');
  if(req.method==='GET'){
   const q=(url.searchParams.get('q')||'').trim(),offset=Number(url.searchParams.get('offset')||0);
   if(q.length>80||!Number.isSafeInteger(offset)||offset<0||offset>10000||[...url.searchParams].some(([k])=>!['tenantId','q','offset'].includes(k)||url.searchParams.getAll(k).length!==1))return err('invalid_behavior_job_query');
   const jobs=await db.prepare("SELECT j.*,a.state AS handoff_state,a.billed_seconds AS handoff_billed_seconds,a.connected_seconds AS handoff_connected_seconds,a.id AS handoff_id,a.primary_uuid AS handoff_primary_uuid,a.staff_uuid AS handoff_staff_uuid,a.reported_amount AS handoff_reported_amount,a.verified_at AS handoff_verified_at,f.kind AS followup_kind,f.state AS followup_state,f.created_at AS followup_created_at,f.closed_at AS followup_closed_at,f.resolution AS followup_resolution,CASE WHEN "+taskContactScope+" THEN 0 ELSE 1 END AS followup_contact_blocked FROM ai_behavior_call_jobs j LEFT JOIN ai_behavior_followups f ON f.tenant_id=j.tenant_id AND f.job_id=j.id LEFT JOIN ai_handoff_attempts a ON a.tenant_id=j.tenant_id AND a.job_id=j.id WHERE j.tenant_id=? AND j.purpose_code<>? ORDER BY j.reviewed_at DESC,j.id LIMIT 51 OFFSET ?").bind(tid,INTERNAL_TEST_PURPOSE,offset).all();
   const versions=admin?await c.prepare("SELECT v.agent_id,v.revision,v.config_sha256,v.config_json FROM ai_behavior_versions v JOIN ai_behavior_reviews r ON r.tenant_id=v.tenant_id AND r.agent_id=v.agent_id AND r.revision=v.revision AND r.decision='approved' WHERE v.tenant_id=? AND v.revision=(SELECT MAX(w.revision) FROM ai_behavior_versions w WHERE w.tenant_id=v.tenant_id AND w.agent_id=v.agent_id) ORDER BY v.created_at DESC LIMIT 25").bind(tid).all():{results:[]};
   const leads=admin?await db.prepare("SELECT id,name,mobile_e164 FROM leads l WHERE tenant_id=? AND consent_status<>'denied' AND dnd_status<>'blocked' AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)) AND (instr(lower(COALESCE(name,'')),lower(?))>0 OR instr(mobile_e164,?)>0) ORDER BY updated_at DESC,id LIMIT 50").bind(tid,q,q).all():{results:[]};
   const readiness=await behaviorDispatchReadiness(env,{now}),ready=readiness.ready;
   const page=jobs.results.slice(0,50),sessionIds=page.filter(j=>uuid(j.session_id)).map(j=>j.session_id);
   const sessions=sessionIds.length?(await c.prepare('SELECT * FROM scripted_phone_pilots WHERE tenant_id=? AND id IN(SELECT value FROM json_each(?))').bind(tid,JSON.stringify(sessionIds)).all()).results:[];
   const bySession=new Map(sessions.map(s=>[s.id,s]));
   // Admin-only provider money evidence, in one bounded tenant-scoped read.
   const [accounting,staffAccounting]=admin?await Promise.all([
    readBehaviorAccountingRows(c,tid,page.map(j=>j.id)),
    readBehaviorAccountingRows(c,tid,page.map(j=>j.handoff_id).filter(uuid))
   ]):[[],[]];
   const byJob=new Map(accounting.map(a=>[a.job_id,a])),byStaff=new Map(staffAccounting.map(a=>[a.job_id,a]));
   return reply({jobs:page.map(j=>{
    const row=bySession.get(j.session_id),item=view(j,behaviorVoiceEvidence(j,row));
    return admin?{...item,providerEvidence:behaviorProviderEvidence(j,row,byJob.get(j.id)),staffProviderEvidence:staffProviderEvidence(j,row,byStaff.get(j.handoff_id))}:item;
   }),hasMore:jobs.results.length>50,carrierReady:!!ready,callingWindowOpen:ready?.windowOpen??false,
    ...(admin?{readiness:{reason:readiness.reason,callingHoursOpen:readiness.windowOpen,realtimeMaxSeconds:behaviorRealtimePolicy(env).maxSeconds,configuredSharedSlots:realtimeConcurrencyLimit(env),extendedCapacityConfigured:behaviorRealtimePolicy(env).extended,providerAccountLiveVerified:false}}:{}),
    versions:versions.results.map(v=>({id:v.agent_id,revision:v.revision,digest:v.config_sha256,name:JSON.parse(v.config_json).name,category:JSON.parse(v.config_json).category})),
    leads:leads.results.filter(l=>phone(l.mobile_e164)).map(l=>({id:l.id,name:l.name,last4:l.mobile_e164.slice(-4)}))});
  }
  if(!await currentIndustryDispatchAuthorizer(c,user,tid,now))return err('forbidden',403);
  if(d.action==='pack'){
   if(!admin||!exact(d,['tenantId','action','agentId','revision'])||!uuid(d.agentId)||!Number.isInteger(d.revision)||d.revision<1||d.revision>100)return err('invalid_behavior_pack_scope');
   const p=await validatePublicCallPack(await readApprovedBehaviorPack(env,{tenantId:tid,agentId:d.agentId,revision:d.revision}));
   await assertCurrentPropertyKnowledge(db,tid,p.config);
   return reply({id:p.manifest.agentId,revision:p.manifest.revision,configDigest:p.manifest.configDigest,manifestDigest:p.manifestSha256,
    category:p.config.category,purpose:p.config.purpose,mode:p.config.mode,language:p.config.language,prompts:p.manifest.entries.length,deliveryMode:realtimeBehaviorPack(p)?'realtime':'recorded',maxSeconds:realtimeBehaviorPack(p)?behaviorRealtimePolicy(env).maxSeconds:600,...(realtimeBehaviorPack(p)?{realtimeSharedSlots:realtimeConcurrencyLimit(env)}:{}),reviewReady:true,callsStarted:0});
  }
  if(d.action==='review'){
   if(!admin)return err('super_admin_required',403);
   if(d.purposeCode===INTERNAL_TEST_PURPOSE)return err('internal_test_requires_internal_test_panel',403);
   if(!exact(d,reviewFields)||!uuid(d.agentId)||!Number.isInteger(d.revision)||d.revision<1||d.revision>100||!digest(d.configDigest)||!digest(d.manifestDigest)||
    !purposeCode(d.purposeCode)||!callSeconds(d.maxSeconds)||!ids(d.leadIds)||d.confirmReviewedPublicPurpose!==true||!reference(d.dndReference)||
    !reference(d.providerReference,10)||!Number.isSafeInteger(d.reviewExpiresAt)||d.reviewExpiresAt<=now+d.maxSeconds*1000+30000||d.reviewExpiresAt>now+7*86400000)return err('invalid_behavior_recipient_review');
   const phoneConfig=await approvedCampaignPhone(env,{communicationType:behaviorCommunicationType(env,d.purposeCode)});
   if(!phoneConfig)return err('approved_carrier_setup_required',409);
   const pack=await validatePublicCallPack(await readApprovedBehaviorPack(env,{tenantId:tid,agentId:d.agentId,revision:d.revision,configDigest:d.configDigest,manifestDigest:d.manifestDigest}));
   await assertCurrentPropertyKnowledge(db,tid,pack.config);
   const mapping=pack.config.propertyFollowup;
   if(mapping){
    if(d.purposeCode!=='property_information'||!await currentPropertyFollowup(db,tid,mapping))return err('behavior_property_followup_changed',409);
    const members=await db.prepare('SELECT COUNT(*) AS n FROM call_campaign_candidates WHERE tenant_id=? AND campaign_id=? AND lead_id IN(SELECT value FROM json_each(?))').bind(tid,mapping.campaignId,JSON.stringify(d.leadIds)).first();
    if(Number(members?.n)!==d.leadIds.length)return err('behavior_property_recipient_outside_campaign',409);
   }
   if(realtimeBehaviorPack(pack)&&!realtimeDurationAllowed(env,d.maxSeconds))return err('behavior_realtime_duration_exceeds_reviewed_capacity',409);
   const found=await db.prepare("SELECT id,mobile_e164,updated_at FROM leads l WHERE tenant_id=? AND id IN(SELECT value FROM json_each(?)) AND consent_status<>'denied' AND dnd_status<>'blocked' AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164))").bind(tid,JSON.stringify(d.leadIds)).all();
   const recipients=new Map(found.results.map(l=>[l.id,l])),stamp=clock(),rows=[];
   if(recipients.size!==d.leadIds.length||d.reviewExpiresAt<=stamp+d.maxSeconds*1000+30000)return err('recipient_or_review_changed',409);
   const consentRows=await db.prepare(`SELECT c.lead_id AS leadId,c.evidence_reference AS consentReference
    FROM lead_consent_claims c JOIN leads l ON l.tenant_id=c.tenant_id AND l.id=c.lead_id
    WHERE c.tenant_id=? AND c.lead_id IN(SELECT value FROM json_each(?)) AND c.destination=l.mobile_e164
     AND c.purpose_code=? AND c.declared_status='yes' AND c.review_status='approved'
     AND (c.expires_at IS NULL OR c.expires_at>?)
     AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id)
     AND c.id=(SELECT x.id FROM lead_consent_claims x WHERE x.tenant_id=c.tenant_id AND x.lead_id=c.lead_id
       AND x.purpose_code=c.purpose_code ORDER BY x.submitted_at DESC,x.id DESC LIMIT 1)
     AND NOT EXISTS(SELECT 1 FROM lead_consent_claims n WHERE n.tenant_id=c.tenant_id
       AND n.lead_id=c.lead_id AND n.declared_status='no'
       AND n.submitted_at>=c.submitted_at)`)
    .bind(tid,JSON.stringify(d.leadIds),d.purposeCode,new Date(stamp).toISOString()).all();
   const consentByLead=new Map(consentRows.results.map(row=>[row.leadId,row.consentReference]));
   if(consentByLead.size!==d.leadIds.length)return err('first_party_consent_claim_not_approved_for_every_recipient',409);
   for(const leadId of d.leadIds){
    const l=recipients.get(leadId),consentReference=consentByLead.get(leadId);
    if(!l||!phone(l.mobile_e164)||!reference(consentReference))return err('recipient_unavailable',409);
    const j={tenant_id:tid,id:crypto.randomUUID(),lead_id:leadId,agent_id:d.agentId,revision:d.revision,config_sha256:pack.manifest.configDigest,manifest_sha256:pack.manifestSha256,
     purpose_code:d.purposeCode,max_seconds:d.maxSeconds,language:pack.config.language==='en'?'en':'hi',destination:l.mobile_e164,lead_updated_at:l.updated_at,consent_ref:consentReference,dnd_ref:d.dndReference.trim(),
     provider_ref:d.providerReference.trim(),provider_account_id:phoneConfig.authId,caller:phoneConfig.caller,reviewed_by:user.id,reviewed_at:stamp,review_expires_at:d.reviewExpiresAt,updated_at:stamp};
    j.review_sha256=await behaviorReviewDigest(j);rows.push(j);
   }
   if(!await currentSuperAdminMfa(c,user,clock()))return err('forbidden',403);
   const keys=Object.keys(rows[0]),saved=await db.prepare('INSERT INTO ai_behavior_call_jobs('+keys.join(',')+') SELECT '+keys.map(k=>"json_extract(value,'$."+k+"')").join(',')+' FROM json_each(?)').bind(JSON.stringify(rows)).run();
   if(saved.meta.changes!==rows.length)throw Error('behavior_review_conflict');
   return reply({reviewed:rows.length,jobIds:rows.map(x=>x.id),callsStarted:0},201);
  }
  if(d.action==='start'){
   if(!exact(d,['tenantId','action','jobIds','confirmDialing'])||!ids(d.jobIds)||d.confirmDialing!==true)return err('invalid_behavior_release');
   const ready=await behaviorDispatchConfig(env,{now,purposeCode:internalTest?INTERNAL_TEST_PURPOSE:null});if(!ready)return err('provider_funding_or_settlement_required',409);
   if(internalTest&&!ready.windowOpen)return err('outside_calling_hours',409);
   const jobIds=JSON.stringify(d.jobIds),rows=await db.prepare("SELECT * FROM ai_behavior_call_jobs WHERE tenant_id=? AND id IN(SELECT value FROM json_each(?))").bind(tid,jobIds).all();
   if(internalTest&&(d.jobIds.length!==1||rows.results.length!==1||rows.results[0].purpose_code!==INTERNAL_TEST_PURPOSE||rows.results[0].lead_id!==env.AR3D_SCRIPTED_PILOT_LEAD_ID||tid!==env.AR3D_SCRIPTED_PILOT_TENANT_ID))return err('internal_test_job_scope_changed',409);
   if(!internalTest&&rows.results.some(j=>j.purpose_code===INTERNAL_TEST_PURPOSE))return err('internal_test_release_requires_internal_test_panel',403);
   const stamp=clock(),end=Math.min(stamp+55*60000,...rows.results.map(j=>j.review_expires_at)),packages=new Map();
   if(rows.results.length!==d.jobIds.length||rows.results.some(j=>j.state!=='reviewed'||j.revoked_at!==null||end<=stamp+behaviorDeadline(j)||j.provider_account_id!==ready.config.authId||j.caller!==ready.config.caller))return err('review_or_setup_changed',409);
   for(const j of rows.results){
    if(await behaviorReviewDigest(j)!==j.review_sha256)return err('review_or_setup_changed',409);
    const key=j.agent_id+':'+j.revision+':'+j.config_sha256+':'+j.manifest_sha256;
    if(!packages.has(key)){
     if(packages.size>=5)return err('release_at_most_five_distinct_agent_versions',409);
     const pack=await currentBehaviorPack(env,j,{latest:true});
     await assertCurrentPropertyKnowledge(db,tid,pack.config);
     packages.set(key,pack);
    }
    const pack=packages.get(key);
    if(realtimeBehaviorPack(pack)){
     if(!realtimeDurationAllowed(env,j.max_seconds))return err('behavior_realtime_duration_exceeds_reviewed_capacity',409);
     if(!realtimeBudgetOkay(behaviorJobBudget(ready.env,j),pack))return err('behavior_realtime_funding_rate_required',409);
    }
   }
   if(!await currentIndustryDispatchAuthorizer(c,user,tid,clock()))return err('forbidden',403);
   const guard="tenant_id=? AND state='reviewed' AND revoked_at IS NULL AND review_expires_at>=? AND "+behaviorEligibility+" AND id IN(SELECT value FROM json_each(?))";
   const result=await db.prepare("UPDATE ai_behavior_call_jobs SET state='authorized',actor_id=?,authorized_at=?,release_expires_at=?,updated_at=? WHERE "+guard+" AND (SELECT COUNT(*) FROM ai_behavior_call_jobs WHERE "+guard+")=?").bind(user.id,stamp,end,stamp,tid,end,jobIds,tid,end,jobIds,d.jobIds.length).run();
   if(result.meta.changes!==d.jobIds.length)return err('review_or_recipient_changed',409);
   return reply({authorized:d.jobIds.length,maxReservedSeconds:rows.results.reduce((n,j)=>n+j.max_seconds,0),callsStarted:0,releaseExpiresAt:end},202);
  }
  if(d.action==='resolve_followup'){
   if(!exact(d,['tenantId','action','jobId','resolution'])||!uuid(d.jobId)||!['handled','dismissed'].includes(d.resolution))return err('invalid_behavior_followup_resolution');
   const stamp=clock();
   const updated=await db.prepare("UPDATE ai_behavior_followups SET state='closed',closed_at=MAX(created_at,?),closed_by=?,resolution=? WHERE tenant_id=? AND job_id=? AND state='open' AND (?='dismissed' OR EXISTS(SELECT 1 FROM ai_behavior_call_jobs j WHERE j.tenant_id=ai_behavior_followups.tenant_id AND j.id=ai_behavior_followups.job_id AND "+taskContactScope+")) RETURNING job_id").bind(stamp,user.id,d.resolution,tid,d.jobId,d.resolution).first();
   if(updated?.job_id===d.jobId)return reply({closed:true,replayed:false});
   const old=await db.prepare('SELECT state,resolution FROM ai_behavior_followups WHERE tenant_id=? AND job_id=?').bind(tid,d.jobId).first();
   return old?.state==='closed'&&old.resolution===d.resolution?reply({closed:true,replayed:true}):err('behavior_followup_unavailable_or_contact_suppressed',409);
  }
  if(d.action==='revoke'){
   if(!exact(d,['tenantId','action','jobId'])||!uuid(d.jobId))return err('invalid_behavior_revoke');
   const stamp=clock(),r=await db.prepare("UPDATE ai_behavior_call_jobs SET state=CASE WHEN state IN('reviewed','authorized') THEN 'revoked' ELSE state END,revoked_at=?,revoked_by=?,updated_at=? WHERE tenant_id=? AND id=? AND revoked_at IS NULL AND state IN('reviewed','authorized','claiming','funded','claimed','posting','submitted','unknown','receipt','no_post')").bind(stamp,user.id,stamp,tid,d.jobId).run();
   return r.meta.changes===1?reply({revoked:true}):err('behavior_job_not_revocable',409);
  }
  return err('invalid_behavior_job_action');
 }catch(e){return err(e?.message==='behavior_property_knowledge_stale_reimport_and_review'?'behavior_property_knowledge_stale_reimport_and_review':'behavior_job_conflict_or_unavailable',409)}
}
