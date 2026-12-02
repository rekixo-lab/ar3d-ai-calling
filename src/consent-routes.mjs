// Consent evidence intake creates a first-party claim, not automatic approval.
// A Super Admin reviews the purpose-bound evidence in AR3D's own ledger before
// dispatch. AR3D also checks its own opt-out registry; the telecom access
// provider separately applies network-level preference scrubbing on approved routes.
import {requireMembership} from './human-auth.mjs';
import {resolveCrmDb,parseJsonBody} from './core.mjs';
import {handleFirstPartyConsentAdmin} from './first-party-consent-admin.mjs';

const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const fail=(error,status=400)=>json({error},status);
const sources=['website_form','signed_form','in_person','other'];
const purposeCode=value=>typeof value==='string'&&/^[a-z][a-z0-9_]{2,63}$/.test(value);
const reviewQueuePath='/v1/human/consent-review-queue';
const paths=/^\/v1\/human\/leads\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/(consent-evidence|consent-claims|call-readiness)$/i;

async function boundedPayload(req){
  if(Number(req.headers.get('content-length'))>4096)throw Error('request body too large');
  if(!req.body)throw Error('request body required');
  const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0,value='';
  try{
    while(true){
      const {done,value:part}=await reader.read();if(done)break;
      size+=part.byteLength;
      if(size>4096){await reader.cancel();throw Error('request body too large')}
      value+=decoder.decode(part,{stream:true});
    }
    value+=decoder.decode();
  }finally{reader.releaseLock()}
  return parseJsonBody(value,4096);
}
function validateIntake(body){
  if(Object.keys(body).some(k=>!['tenantId','source','purpose','reference','capturedAt'].includes(k)))
    throw Error('invalid evidence field');
  if(!sources.includes(body.source))throw Error('invalid evidence source');
  const purpose=typeof body.purpose==='string'?body.purpose.trim().toLowerCase().replace(/[\s-]+/g,'_'):'';
  if(!purposeCode(purpose))throw Error('invalid evidence purpose');
  if(typeof body.reference!=='string'||body.reference.trim().length<4||
     body.reference.trim().length>160||/[\u0000-\u001f]/u.test(body.reference))
    throw Error('invalid evidence reference');
  if(typeof body.capturedAt!=='string'||
     !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/u.test(body.capturedAt)||
     !Number.isFinite(Date.parse(body.capturedAt)))
    throw Error('invalid evidence timestamp');
  const capturedAt=new Date(body.capturedAt).toISOString();
  if(Date.parse(capturedAt)>Date.now()+60000)throw Error('evidence timestamp cannot be in the future');
  return {source:body.source,purpose,reference:body.reference.trim(),capturedAt};
}

// Tenant-admin-only pre-KYC evidence queue. No mutation, DND lookup, lead
// permission update or dial. A submitted reference is NOT verified consent.
async function pendingEvidenceQueue(req,env,user,url){
 if(req.method!=='GET')return fail('method not allowed',405);
 const allowed=new Set(['tenantId','purpose','limit','offset']);
 if([...url.searchParams.keys()].some(key=>!allowed.has(key)||
    url.searchParams.getAll(key).length!==1))
  return fail('invalid review queue query',400);
 const tenantId=url.searchParams.get('tenantId');
 // Allow the central operator to inspect pending references only with a fresh
 // MFA Super Admin session. Ordinary clients need their own admin membership.
 let member;
 if(user?.globalRole==='super_admin'){
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(tenantId||'')||
     !/^[a-f0-9]{64}$/i.test(user.token_hash||''))return fail('forbidden',403);
  const now=Date.now();
  const fresh=await env.CONTROL_DB.prepare(
   'SELECT 1 AS verified FROM human_mfa_settings m JOIN human_sessions s '+
   'ON s.user_id=m.user_id WHERE m.user_id=? AND s.token_hash=? '+
   'AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at '+
   'AND s.revoked_at IS NULL AND s.expires_at>? LIMIT 1')
   .bind(user.id,user.token_hash,now).first();
  if(!fresh)return fail('current Super Admin MFA session required',403);
  const tenant=await env.CONTROL_DB.prepare(
   "SELECT id AS tenant_id,storage_mode,dedicated_binding FROM tenants "+
   "WHERE id=? AND status IN('trial','active') LIMIT 1").bind(tenantId).first();
  if(!tenant)return fail('forbidden',403);
  member=tenant;
 }else{
  member=await requireMembership(env.CONTROL_DB,user,tenantId,true);
  if(!member)return fail('forbidden',403);
 }
 const purpose=url.searchParams.get('purpose')||'all';
 const rawLimit=url.searchParams.get('limit')||'25';
 const rawOffset=url.searchParams.get('offset')||'0';
 if(!(purpose==='all'||purposeCode(purpose))||!/^\d{1,3}$/.test(rawLimit)||
    !/^\d{1,5}$/.test(rawOffset))return fail('invalid review queue pagination or purpose',400);
 const limit=Number(rawLimit),offset=Number(rawOffset);
 if(limit<1||limit>100||offset>10000)
  return fail('invalid review queue pagination or purpose',400);
 const db=resolveCrmDb(env,member),tid=member.tenant_id;
 const filter="e.tenant_id=? AND e.review_status='pending' AND (?='all' OR e.purpose=?)";
 const join=' FROM lead_consent_evidence e JOIN leads l ON l.tenant_id=e.tenant_id AND l.id=e.lead_id WHERE ';
 const [records,total]=await Promise.all([
  db.prepare('SELECT e.id,e.lead_id AS leadId,e.source,e.purpose,e.reference,'+
    'e.captured_at AS capturedAt,e.received_at AS receivedAt,'+
    'l.name AS leadName,l.consent_status AS consentStatus,'+
    'l.dnd_status AS dndStatus,l.customer_segment AS customerSegment,'+
    'EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=e.tenant_id AND o.lead_id=e.lead_id) AS optedOut'+
    join+filter+' ORDER BY e.received_at DESC,e.id DESC LIMIT ? OFFSET ?')
   .bind(tid,purpose,purpose,limit,offset).all(),
  db.prepare('SELECT COUNT(*) AS total'+join+filter).bind(tid,purpose,purpose).first()
 ]);
 const [claims,claimsTotal]=await Promise.all([
  db.prepare(`SELECT c.id,c.lead_id AS leadId,substr(c.destination,-4) AS destinationLast4,
    c.declared_status AS declaredStatus,c.consent_type AS consentType,c.purpose_code AS purpose,
    c.channel,c.evidence_reference AS evidenceReference,c.captured_at AS capturedAt,
    c.expires_at AS expiresAt,c.source_name AS sourceName,c.source_reference AS sourceReference,
    c.submitted_at AS submittedAt,l.name AS leadName,l.consent_status AS consentStatus,
    l.dnd_status AS dndStatus,l.enquiry_at AS enquiryAt,
    EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=c.tenant_id AND o.lead_id=c.lead_id) AS optedOut
   FROM lead_consent_claims c JOIN leads l ON l.tenant_id=c.tenant_id AND l.id=c.lead_id
   WHERE c.tenant_id=? AND c.review_status='pending' AND (?='all' OR c.purpose_code=?)
   ORDER BY c.submitted_at DESC,c.id DESC LIMIT ? OFFSET ?`)
   .bind(tid,purpose,purpose,limit,offset).all(),
  db.prepare(`SELECT COUNT(*) AS total FROM lead_consent_claims
   WHERE tenant_id=? AND review_status='pending' AND (?='all' OR purpose_code=?)`)
   .bind(tid,purpose,purpose).first()
 ]);
 return json({tenantId:tid,purpose,limit,offset,total:Number(total?.total||0),
  items:records.results.map(row=>({...row,optedOut:!!row.optedOut,
   verificationStatus:'not_verified',executionAllowed:false})),
  claims:claims.results.map(row=>({...row,optedOut:!!row.optedOut,verificationStatus:'pending_review',executionAllowed:false})),
  claimsTotal:Number(claimsTotal?.total||0),verificationPerformed:false,executionAllowed:false,
  notice:'Client declarations and evidence references are pending review only. Approval is purpose-specific and does not replace official telecom DND scrubbing.'});
}

export async function handleConsentRequest(req,env,user){
  const adminResponse=await handleFirstPartyConsentAdmin(req,env,user);
  if(adminResponse)return adminResponse;
  const url=new URL(req.url),match=url.pathname.match(paths);
  if(!match&&url.pathname!==reviewQueuePath)return null;
  if(!env.CONTROL_DB)return fail('control database unavailable',503);
  if(url.pathname===reviewQueuePath){
   try{return await pendingEvidenceQueue(req,env,user,url)}
   catch(e){
    console.error('AR3D consent-review queue unavailable',e);
    return fail('service unavailable',503);
   }
  }
  const leadId=match[1],route=match[2],method=req.method;
  try{
    let data=null;
    if(method==='POST'){
      if(!['consent-evidence','consent-claims'].includes(route))return fail('method not allowed',405);
      data=await boundedPayload(req);
    }else if(method!=='GET')return fail('method not allowed',405);
    const tenantId=method==='GET'?url.searchParams.get('tenantId'):data.tenantId;
    const member=await requireMembership(env.CONTROL_DB,user,tenantId,method==='POST');
    if(!member)return fail('forbidden',403);
    const db=resolveCrmDb(env,member),tid=member.tenant_id;
    const lead=await db.prepare('SELECT id,mobile_e164,consent_status,dnd_status,customer_segment FROM leads WHERE tenant_id=? AND id=?')
      .bind(tid,leadId).first();
    if(!lead)return fail('lead not found',404);
    if(route==='consent-claims'&&method==='POST'){
      const ev=validateIntake(data),claimId=crypto.randomUUID(),at=new Date().toISOString();
      await db.batch([
        db.prepare(`INSERT OR IGNORE INTO lead_consent_claims
          (tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,
           evidence_reference,captured_at,source_name,source_reference,submitted_by,submitted_at,review_status)
          VALUES(?,?,?,?,'yes','explicit',?,?,?,?,?,?,?,?,'pending')`)
          .bind(tid,claimId,leadId,lead.mobile_e164,ev.purpose,ev.source,ev.reference,ev.capturedAt,
            ev.source,ev.reference,user.id,at),
        db.prepare(`INSERT INTO crm_audit_events(tenant_id,id,actor,action,target_id,created_at)
          VALUES(?,?,'human:'||?,'consent_claim.submitted',?,?)`)
          .bind(tid,crypto.randomUUID(),user.id,leadId,at)
      ]);
      return json({id:claimId,reviewStatus:'pending',consentGranted:false,executionAllowed:false,
        notice:'First-party consent claim saved for Super Admin review. No calling permission was granted.'},201);
    }
    if(route==='call-readiness'){
      // Read-only facts from this authenticated tenant's CRM. Even a previously
      // enquired customer or submitted evidence NEVER authorizes a call.
      const requestedPurpose=url.searchParams.get('purpose')||'';
      if([...url.searchParams.keys()].some(key=>!['tenantId','purpose'].includes(key))||
         [...url.searchParams.keys()].some(key=>url.searchParams.getAll(key).length!==1)||
         requestedPurpose&&!/^[a-z][a-z0-9_]{2,63}$/.test(requestedPurpose))return fail('invalid readiness query',400);
      const [optOut,evidence,claims,approved,global]=await Promise.all([
        db.prepare('SELECT COUNT(*) AS total FROM lead_opt_out_events WHERE tenant_id=? AND lead_id=?')
          .bind(tid,leadId).first(),
        db.prepare("SELECT COUNT(*) AS total FROM lead_consent_evidence WHERE tenant_id=? AND lead_id=? AND review_status='pending'")
          .bind(tid,leadId).first(),
        db.prepare("SELECT COUNT(*) AS total FROM lead_consent_claims WHERE tenant_id=? AND lead_id=? AND review_status='pending'")
          .bind(tid,leadId).first(),
        db.prepare("SELECT COUNT(*) AS total FROM lead_consent_claims WHERE tenant_id=? AND lead_id=? AND review_status='approved' AND declared_status='yes' AND (?='' OR purpose_code=?) AND destination=? AND (expires_at IS NULL OR expires_at>?)")
          .bind(tid,leadId,requestedPurpose,requestedPurpose,lead.mobile_e164,new Date().toISOString()).first(),
        env.CONTROL_DB.prepare('SELECT 1 AS blocked FROM global_call_suppressions WHERE mobile_e164=? LIMIT 1')
          .bind(lead.mobile_e164).first()
      ]);
      const optOutRecorded=Number(optOut?.total||0)>0;
      const pendingEvidence=Math.max(0,Number(evidence?.total||0));
      const pendingClaims=Math.max(0,Number(claims?.total||0));
      const approvedClaims=Math.max(0,Number(approved?.total||0));
      const globalSuppressed=!!global;
      const reasons=[];
      if(globalSuppressed)reasons.push('This number is on the platform-wide Do Not Call list.');
      if(optOutRecorded)reasons.push('Customer opt-out is recorded for this client. No further calls.');
      if(lead.consent_status==='denied')reasons.push('Lead has denied contact permission.');
      if(!requestedPurpose){
        reasons.push('Select a calling purpose; consent approval is purpose-specific.');
        if(approvedClaims===0)reasons.push(pendingEvidence===0&&pendingClaims===0
          ?'No pending evidence exists, and no approved first-party consent claim can be confirmed.'
          :'No approved first-party consent claim can be confirmed until a purpose is selected.');
      }else if(approvedClaims===0)reasons.push(pendingEvidence===0&&pendingClaims===0
        ?'No pending evidence exists, but no approved first-party consent claim exists for this number and purpose.'
        :'No approved first-party consent claim exists for this number and purpose.');
      if(lead.dnd_status==='blocked')reasons.push('Lead is blocked by this client’s DND (Do Not Call) preference.');
      if(pendingEvidence>0||pendingClaims>0)
        reasons.push('Customer-supplied evidence is pending review; it does not grant permission.');
      if(!['prior_inquiry','unknown_contact'].includes(lead.customer_segment))
        reasons.push('Customer segment is not classified.');
      reasons.push('Official telecom voice-preference scrubbing, caller ID/traffic registration and campaign approval are separate final gates.');
      // This is a read-only preparation report, not a client-supplied compliance switch.
      return json({eligible:false,executionAllowed:false,leadId,tenantId:tid,purpose:requestedPurpose||null,
        consentStatus:lead.consent_status,dndStatus:lead.dnd_status,
        optOutRecorded,globalSuppressed,pendingEvidenceCount:pendingEvidence,
        pendingConsentClaimsCount:pendingClaims,approvedConsentClaimsCount:approvedClaims,
        customerSegment:lead.customer_segment||'unclassified',
        reasons,notice:'Read-only compliance preparation: this screen never authorizes a call.'});
    }
    if(method==='GET'){
      const rows=await db.prepare('SELECT id,source,purpose,reference,captured_at AS capturedAt,received_at AS receivedAt,review_status AS reviewStatus FROM lead_consent_evidence WHERE tenant_id=? AND lead_id=? ORDER BY received_at DESC,id DESC LIMIT 50')
        .bind(tid,leadId).all();
      return json({items:rows.results,notice:'Evidence is unverified; no calling authorization has been granted.'});
    }
    const ev=validateIntake(data),id=crypto.randomUUID(),at=new Date().toISOString();
    await db.batch([
      db.prepare('INSERT INTO lead_consent_evidence(tenant_id,id,lead_id,source,purpose,reference,captured_at,received_at,submitted_by,review_status) VALUES(?,?,?,?,?,?,?,?,?,?)')
        .bind(tid,id,leadId,ev.source,ev.purpose,ev.reference,ev.capturedAt,at,user.id,'pending'),
      db.prepare("INSERT INTO crm_audit_events(tenant_id,id,actor,action,target_id,created_at) VALUES(?,?,'human:'||?,'consent_evidence.submitted',?,?)")
        .bind(tid,crypto.randomUUID(),user.id,leadId,at)
    ]);
    return json({id,reviewStatus:'pending',notice:'Reference saved for review; consent and DND status were NOT changed.'},201);
  }catch(e){
    const msg=String(e?.message||'');
    if(/invalid|request body|timestamp|future|too large|JSON/i.test(msg))return fail(msg,400);
    if(/not provisioned|not configured/i.test(msg))return fail('database not provisioned',503);
    console.error('AR3D consent-intake request failed',e);
    return fail('internal server error',500);
  }
}
