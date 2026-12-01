// Tenant-scoped review, bulk release and revocation for announcement calls.
// No caller-provided private record, recipient proof, phone number or amount.
import {currentSuperAdminMfa,requireMembership,mutationOriginAllowed} from './human-auth.mjs';
import {currentIndustryDispatchAuthorizer} from './industry-dispatch-authority.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {industryNoticeConnectorStatus} from './industry-notice-connectors.mjs';
import {uuid,exact,reference,reviewDigest,readNoticeSnapshot,noticeEligibility,noticeJob,contractFor,NOTICE_SECONDS} from './industry-notice-common.mjs';
import {noticeDispatchConfig,noticeDeliveryAvailable} from './industry-notice-dispatch.mjs';
const BASE='/v1/human/industry-notice-jobs';
const reply=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const err=(error,status=400)=>reply({error},status);
const ids=x=>Array.isArray(x)&&x.length>0&&x.length<=50&&x.every(uuid)&&new Set(x).size===x.length;
const phone=x=>typeof x==='string'&&/^\+91[6-9]\d{9}$/.test(x);
const publicJob=j=>({id:j.id,leadId:j.lead_id,templateId:j.template_id,language:j.language,deliveryMode:j.delivery_mode,state:j.state,reviewExpiresAt:j.review_expires_at,releaseExpiresAt:j.release_expires_at,revoked:!!j.revoked_at,connectedSeconds:j.connected_seconds,chargedSeconds:j.billed_seconds,result:j.result,destinationLast4:j.destination.slice(-4)});
const reviewFields=['tenantId','action','snapshotId','leadIds','dndReference','providerReference','privateSpeechReference','deliveryMode','reviewExpiresAt','confirmReviewedRecipients'];
export async function handleIndustryNoticeJobs(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url);if(url.pathname!==BASE)return null;
 if(!['GET','POST'].includes(req.method))return err('method_not_allowed',405);
 let d,tid;
 try{
  if(req.method==='POST'){
   if(url.search||!mutationOriginAllowed(req)||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid_notice_request',400);
   d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,8192)));tid=d?.tenantId;
  }else tid=url.searchParams.get('tenantId');
 }catch{return err('invalid_notice_request',400)}
 if(!uuid(tid)||!user?.id)return err('forbidden',403);
 const c=env.CONTROL_DB,db=env.CRM_DB,started=Date.now(),clock=()=>now+Math.max(0,Date.now()-started);
 try{
  const admin=user.globalRole==='super_admin';
  if(admin){if(!await currentSuperAdminMfa(c,user,now))return err('forbidden',403)}
  else if(!await requireMembership(c,user,tid,req.method==='POST'))return err('forbidden',403);
  if(!await c.prepare("SELECT 1 AS ok FROM tenants WHERE id=? AND status='active' AND storage_mode='shared'").bind(tid).first())return err('active_shared_tenant_required',403);
  if(req.method==='GET'){
   const q=(url.searchParams.get('q')||'').trim();
   if(q.length>80||[...url.searchParams].some(([k])=>!['tenantId','q','offset'].includes(k)))return err('invalid_notice_request');
   const offset=Number(url.searchParams.get('offset')||0);
   if(!Number.isSafeInteger(offset)||offset<0||offset>10000)return err('invalid_notice_request');
   const jobs=await db.prepare('SELECT * FROM industry_notice_jobs WHERE tenant_id=? ORDER BY reviewed_at DESC,id LIMIT 51 OFFSET ?').bind(tid,offset).all();
   const snapshots=admin?await c.prepare("SELECT v.id,v.template_id,v.graph_sha256,v.source_revision,v.config_json FROM ai_flow_snapshots v JOIN ai_flow_definitions f ON f.tenant_id=v.tenant_id AND f.id=v.flow_id JOIN ai_flow_preview_reviews r ON r.tenant_id=v.tenant_id AND r.snapshot_id=v.id WHERE v.tenant_id=? AND r.decision='simulation_reviewed' AND v.source_revision=f.revision AND v.config_json=f.config_json ORDER BY v.created_at DESC LIMIT 100").bind(tid).all():{results:[]};
   const leads=admin?await db.prepare("SELECT id,name,mobile_e164 FROM leads l WHERE tenant_id=? AND consent_status<>'denied' AND dnd_status<>'blocked' AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)) AND (instr(lower(COALESCE(name,'')),lower(?))>0 OR instr(mobile_e164,?)>0) ORDER BY updated_at DESC,id LIMIT 50").bind(tid,q,q).all():{results:[]};
   const ready=await noticeDispatchConfig(env,{now}),connectors=industryNoticeConnectorStatus(env,tid),privateApprovalConfigured=reference(env.AR3D_NOTICE_PRIVATE_SPEECH_APPROVAL_REFERENCE,10);
   return reply({jobs:jobs.results.slice(0,50).map(publicJob),hasMore:jobs.results.length>50,maxSeconds:NOTICE_SECONDS,carrierReady:!!ready,carrierApprovalConfigured:reference(env.AR3D_NOTICE_CARRIER_APPROVAL_REFERENCE,10),callingWindowOpen:ready?.windowOpen??false,connectors,privateApprovalConfigured,privateSpeechConfigured:privateApprovalConfigured&&connectors.state==='configured_unverified',snapshots:snapshots.results.filter(x=>contractFor(x.template_id)&&JSON.parse(x.config_json).mode==='announcement').map(x=>({id:x.id,templateId:x.template_id,digest:x.graph_sha256,revision:x.source_revision})),leads:leads.results.filter(x=>phone(x.mobile_e164)).map(x=>({id:x.id,name:x.name,last4:x.mobile_e164.slice(-4)}))});
  }
  if(!await currentIndustryDispatchAuthorizer(c,user,tid,now))return err('forbidden',403);
  if(d.action==='review'){
   if(!admin)return err('independent_super_admin_required',403);
   if(!exact(d,reviewFields)||!uuid(d.snapshotId)||!ids(d.leadIds)||d.confirmReviewedRecipients!==true||!reference(d.dndReference)||!reference(d.providerReference,10)||!['general','verified'].includes(d.deliveryMode)||!Number.isSafeInteger(d.reviewExpiresAt)||d.reviewExpiresAt<=now+120000||d.reviewExpiresAt>now+7*86400000|| (d.deliveryMode==='general'?d.privateSpeechReference!==null:!reference(d.privateSpeechReference,10)))return err('invalid_notice_review');
   if(!noticeDeliveryAvailable(env,{tenant_id:tid,delivery_mode:d.deliveryMode,provider_ref:d.providerReference.trim(),private_speech_ref:d.privateSpeechReference?.trim()??null}))return err('notice_provider_or_private_setup_required',409);
   const frozen=await readNoticeSnapshot(c,tid,d.snapshotId,{latest:true});
   if(!frozen||frozen.row.created_by===user.id)return err('reviewed_current_announcement_snapshot_required',409);
   // One read for the full batch. Each exact row is then guarded by the
   // immutable insert trigger, which rechecks recipient version and suppression.
   const found=await db.prepare("SELECT id,mobile_e164,updated_at FROM leads l WHERE tenant_id=? AND id IN(SELECT value FROM json_each(?)) AND consent_status<>'denied' AND dnd_status<>'blocked' AND NOT EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164))").bind(tid,JSON.stringify(d.leadIds)).all();
   const recipients=new Map(found.results.map(l=>[l.id,l]));
   if(recipients.size!==d.leadIds.length)return err('recipient_unavailable',409);
   const stamp=clock(),rows=[];
   if(d.reviewExpiresAt<=stamp+120000)return err('invalid_notice_review',409);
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
       AND (n.submitted_at>c.submitted_at OR (n.submitted_at=c.submitted_at AND n.id>c.id)))`)
    .bind(tid,JSON.stringify(d.leadIds),frozen.row.template_id,new Date(stamp).toISOString()).all();
   const consentByLead=new Map(consentRows.results.map(row=>[row.leadId,row.consentReference]));
   if(consentByLead.size!==d.leadIds.length)return err('first_party_consent_claim_not_approved_for_every_recipient',409);
   for(const leadId of d.leadIds){
    const l=recipients.get(leadId),consentReference=consentByLead.get(leadId);
    if(!l||!phone(l.mobile_e164)||!reference(consentReference))return err('recipient_unavailable',409);
    const j={tenant_id:tid,id:crypto.randomUUID(),lead_id:leadId,snapshot_id:d.snapshotId,graph_sha256:frozen.row.graph_sha256,template_id:frozen.row.template_id,language:frozen.language,delivery_mode:d.deliveryMode,destination:l.mobile_e164,lead_updated_at:l.updated_at,consent_ref:consentReference,dnd_ref:d.dndReference.trim(),provider_ref:d.providerReference.trim(),private_speech_ref:d.privateSpeechReference?.trim()??null,reviewed_by:user.id,reviewed_at:stamp,review_expires_at:d.reviewExpiresAt,updated_at:stamp};
    j.review_sha256=await reviewDigest(j);rows.push(j);
   }
   if(!await currentSuperAdminMfa(c,user,clock()))return err('forbidden',403);
   // All keys are server-constructed. One statement makes the entire batch
   // atomic and avoids D1's 100-bind and per-invocation statement ceilings.
   const keys=Object.keys(rows[0]);
   const saved=await db.prepare('INSERT INTO industry_notice_jobs('+keys.join(',')+') SELECT '+keys.map(k=>"json_extract(value,'$."+k+"')").join(',')+' FROM json_each(?)').bind(JSON.stringify(rows)).run();
   if(saved.meta.changes!==rows.length)throw Error('notice_review_conflict');
   return reply({reviewed:rows.length,jobIds:rows.map(x=>x.id),callsStarted:0},201);
  }
  if(d.action==='start'){
   if(!exact(d,['tenantId','action','jobIds','confirmDialing'])||!ids(d.jobIds)||d.confirmDialing!==true)return err('invalid_notice_release');
   const ready=await noticeDispatchConfig(env,{now});if(!ready)return err('provider_funding_or_settlement_required',409);
   const jobIds=JSON.stringify(d.jobIds);
   const rows=await db.prepare("SELECT * FROM industry_notice_jobs WHERE tenant_id=? AND id IN(SELECT value FROM json_each(?))").bind(tid,jobIds).all();
   const stamp=clock(),end=Math.min(stamp+55*60000,...rows.results.map(j=>j.review_expires_at));
   if(rows.results.length!==d.jobIds.length||end<=stamp+115000||rows.results.some(j=>j.state!=='reviewed'||j.revoked_at!==null||!noticeDeliveryAvailable(env,j)))return err('review_or_setup_changed',409);
   for(const j of rows.results){if(await reviewDigest(j)!==j.review_sha256)return err('review_or_setup_changed',409)}
   if(!await currentIndustryDispatchAuthorizer(c,user,tid,clock()))return err('forbidden',403);
   // A single conditional UPDATE is all-or-none in the serialized shared CRM.
   const guard="tenant_id=? AND state='reviewed' AND revoked_at IS NULL AND review_expires_at>=? AND "+noticeEligibility+" AND id IN(SELECT value FROM json_each(?))";
   const result=await db.prepare("UPDATE industry_notice_jobs SET state='authorized',actor_id=?,authorized_at=?,release_expires_at=?,updated_at=? WHERE "+guard+" AND (SELECT COUNT(*) FROM industry_notice_jobs WHERE "+guard+")=?")
    .bind(user.id,stamp,end,stamp,tid,end,jobIds,tid,end,jobIds,d.jobIds.length).run();
   if(result.meta.changes!==d.jobIds.length)return err('review_or_recipient_changed',409);
   return reply({authorized:d.jobIds.length,maxReservedSeconds:d.jobIds.length*NOTICE_SECONDS,callsStarted:0,releaseExpiresAt:end},202);
  }
  if(d.action==='revoke'){
   if(!exact(d,['tenantId','action','jobId'])||!uuid(d.jobId))return err('invalid_notice_revoke');
   const stamp=clock();
   const result=await db.prepare("UPDATE industry_notice_jobs SET state=CASE WHEN state IN('reviewed','authorized') THEN 'revoked' ELSE state END,revoked_at=?,revoked_by=?,updated_at=? WHERE tenant_id=? AND id=? AND revoked_at IS NULL AND state IN('reviewed','authorized','claiming','funded','claimed','posting','submitted','unknown','receipt','no_post')").bind(stamp,user.id,stamp,tid,d.jobId).run();
   return result.meta.changes===1?reply({revoked:true}):err('notice_job_not_revocable',409);
  }
  return err('invalid_notice_action');
 }catch{return err('notice_request_conflict_or_unavailable',409)}
}
