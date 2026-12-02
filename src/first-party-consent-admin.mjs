import {currentSuperAdminMfa,mutationOriginAllowed} from './human-auth.mjs';
import {resolveCrmDb,parseJsonBody} from './core.mjs';
import {purchaseEnquiryConsentWindow} from './first-party-calling-policy.mjs';

const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const fail=(error,status=400)=>json({error},status);
const claimPath=/^\/v1\/human\/consent-claims\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/review$/i;
const globalPath='/v1/human/global-dnd';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const mobile=x=>typeof x==='string'&&/^\+91[6-9]\d{9}$/.test(x);
const purpose=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{2,63}$/.test(x);
const reference=x=>typeof x==='string'&&x.trim()===x&&x.length>=4&&x.length<=160&&!/[\u0000-\u001f\u007f-\u009f]/u.test(x);
async function body(req,max=4096){
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('JSON content type required');
 if(Number(req.headers.get('content-length'))>max)throw Error('request body too large');
 if(!req.body)throw Error('request body required');
 let raw='',size=0;const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('request body too large')}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
 return parseJsonBody(raw,max);
}
async function requireAdmin(env,user,now){
 return user?.globalRole==='super_admin'&&await currentSuperAdminMfa(env.CONTROL_DB,user,now);
}
async function sharedTenant(env,tenantId){
 if(!uuid(tenantId))return null;
 return env.CONTROL_DB.prepare("SELECT id AS tenant_id,storage_mode,dedicated_binding,status FROM tenants WHERE id=? AND status IN('trial','active') LIMIT 1")
  .bind(tenantId).first();
}
async function reviewClaim(req,env,user,claimId,now){
 if(req.method!=='POST')return fail('method not allowed',405);
 if(!mutationOriginAllowed(req))return fail('invalid request origin',403);
 if(!await requireAdmin(env,user,now))return fail('current Super Admin MFA session required',403);
 const d=await body(req,4096);
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!['tenantId','decision','reason'].includes(k))||
    !uuid(d.tenantId)||!['approve','reject'].includes(d.decision))return fail('invalid consent review request');
 const reason=d.reason??'';
 if(d.decision==='reject'&&(typeof reason!=='string'||reason.trim().length<4||reason.trim().length>500||/[\\u0000-\\u001f]/u.test(reason)))return fail('rejection reason must be 4-500 characters');
 if(d.decision==='approve'&&reason!=='')return fail('approval does not accept a rejection reason');
 const tenant=await sharedTenant(env,d.tenantId);
 if(!tenant)return fail('tenant unavailable',404);
 const db=resolveCrmDb(env,tenant),tid=tenant.tenant_id,at=new Date(now).toISOString();
 const claim=await db.prepare(`SELECT c.*,l.mobile_e164 AS currentMobile,l.consent_status AS consentStatus,
   l.dnd_status AS dndStatus,l.enquiry_at AS enquiryAt,
   EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=c.tenant_id AND o.lead_id=c.lead_id) AS optedOut,
   EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=c.tenant_id
     AND (e.lead_id=c.lead_id OR e.mobile_e164=c.destination)) AS erased,
   EXISTS(SELECT 1 FROM lead_consent_claims n WHERE n.tenant_id=c.tenant_id AND n.lead_id=c.lead_id AND n.id<>c.id
     AND ((n.purpose_code=c.purpose_code AND n.submitted_at>=c.submitted_at)
       OR (n.declared_status='no' AND n.submitted_at>=c.submitted_at))) AS superseded
  FROM lead_consent_claims c JOIN leads l ON l.tenant_id=c.tenant_id AND l.id=c.lead_id
  WHERE c.tenant_id=? AND c.id=? LIMIT 1`).bind(tid,claimId).first();
 if(!claim)return fail('consent claim not found',404);
 if(claim.review_status!=='pending')return fail('consent claim already reviewed',409);
 if(d.decision==='approve'){
  const captured=Date.parse(claim.captured_at||'');
  const expires=claim.expires_at===null?Number.POSITIVE_INFINITY:Date.parse(claim.expires_at);
  const global=await env.CONTROL_DB.prepare('SELECT 1 AS blocked FROM global_call_suppressions WHERE mobile_e164=? LIMIT 1').bind(claim.destination).first();
  if(claim.declared_status!=='yes'||claim.destination!==claim.currentMobile||claim.consentStatus==='denied'||
     claim.dndStatus==='blocked'||Number(claim.optedOut)!==0||Number(claim.erased)!==0||Number(claim.superseded)!==0||global||
     !Number.isFinite(captured)||captured<=0||captured>now||
     !purchaseEnquiryConsentWindow({purpose:claim.purpose_code,enquiryAt:claim.enquiryAt,
      capturedAt:claim.captured_at,consentType:claim.consent_type,now}).allowed||
     claim.expires_at!==null&&(!Number.isFinite(expires)||expires<=now)||
     ['inferred','service'].includes(claim.consent_type)&&claim.expires_at===null||
     !purpose(claim.purpose_code)||!reference(claim.evidence_reference))
    return fail('consent evidence is incomplete, expired, withdrawn, suppressed or does not match the current customer number',409);
 }
 const next=d.decision==='approve'?'approved':'rejected';
 // Recheck MFA immediately before the durable decision. Audit only a review
 // that actually changed the pending claim, even if another reviewer won a race.
 if(!await requireAdmin(env,user,now))return fail('current Super Admin MFA session required',403);
 const result=await db.batch([
  db.prepare(`UPDATE lead_consent_claims SET review_status=?,reviewed_by=?,reviewed_at=?,review_reason=?
   WHERE tenant_id=? AND id=? AND review_status='pending'`)
   .bind(next,user.id,at,d.decision==='reject'?reason.trim():null,tid,claimId),
  db.prepare(`INSERT INTO crm_audit_events(tenant_id,id,actor,action,target_id,created_at)
   SELECT ?,?,'human:'||?,?,?,? WHERE changes()=1`)
   .bind(tid,crypto.randomUUID(),user.id,d.decision==='approve'?'consent_claim.approved':'consent_claim.rejected',claimId,at)
 ]);
 if(Number(result[0]?.meta?.changes||0)!==1)return fail('consent claim changed; refresh the review queue',409);
 return json({claimId,reviewStatus:next,consentApproved:d.decision==='approve',
  executionAllowed:false,notice:d.decision==='approve'
   ?'First-party consent evidence approved. This alone does not clear local opt-out, telecom DND, caller registration or campaign requirements.'
   :'Consent claim rejected. No calling permission was created.'});
}
async function globalDnd(req,env,user,now){
 if(!await requireAdmin(env,user,now))return fail('current Super Admin MFA session required',403);
 if(req.method==='GET'){
  const url=new URL(req.url),mobileNumber=url.searchParams.get('mobile');
  if([...url.searchParams.keys()].some(k=>k!=='mobile')||url.searchParams.getAll('mobile').length!==1||!mobile(mobileNumber))return fail('valid mobile query required');
  const row=await env.CONTROL_DB.prepare('SELECT source,reason,actor,created_at AS createdAt FROM global_call_suppressions WHERE mobile_e164=? LIMIT 1').bind(mobileNumber).first();
  return json({blocked:!!row,...(row?{source:row.source,reason:row.reason,createdAt:row.createdAt}:{})});
 }
 if(req.method!=='POST')return fail('method not allowed',405);
 if(!mutationOriginAllowed(req))return fail('invalid request origin',403);
 const d=await body(req,2048);
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!['mobile','reason'].includes(k))||
    !mobile(d.mobile)||d.reason!==undefined&&(typeof d.reason!=='string'||d.reason.length>500||/[\u0000-\u001f]/u.test(d.reason)))
  return fail('invalid global suppression request');
 if(!await requireAdmin(env,user,now))return fail('current Super Admin MFA session required',403);
 const at=new Date(now).toISOString();
 const result=await env.CONTROL_DB.prepare(`INSERT OR IGNORE INTO global_call_suppressions
  (mobile_e164,source,reason,actor,created_at) VALUES(?,'operator_action',?,?,?)`)
  .bind(d.mobile,d.reason?.trim()||'Super Admin suppression',user.id,at).run();
 return json({blocked:true,created:Number(result.meta?.changes||0)===1,
  notice:'This number is blocked across every AR3D client. This endpoint cannot remove a global suppression.'},Number(result.meta?.changes||0)===1?201:200);
}
export async function handleFirstPartyConsentAdmin(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url),claim=url.pathname.match(claimPath);
 if(!claim&&url.pathname!==globalPath)return null;
 if(!env.CONTROL_DB)return fail('control database unavailable',503);
 if(req.method==='POST'&&!mutationOriginAllowed(req))return fail('same_origin_required',403);
 try{
  if(claim)return await reviewClaim(req,env,user,claim[1],now);
  return await globalDnd(req,env,user,now);
 }catch(e){
  const message=String(e?.message||'');
  if(/invalid|request body|too large|JSON/.test(message))return fail(message,400);
  if(/not provisioned|not configured/.test(message))return fail('database not provisioned',503);
  console.error('AR3D first-party consent admin request failed',e);
  return fail('service unavailable',503);
 }
}
