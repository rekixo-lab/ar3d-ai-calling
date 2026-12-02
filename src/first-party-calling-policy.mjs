// First-party consent and suppression checks for every commercial Plivo path.
// Client CSV declarations are claims only. A Super Admin must review the
// purpose-bound evidence in AR3D's own immutable consent ledger. The dial path
// rechecks that ledger and AR3D's own opt-out registry immediately before Plivo.
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const mobile=x=>typeof x==='string'&&/^\+91[6-9]\d{9}$/.test(x);
const purpose=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{2,63}$/.test(x);
const reference=x=>typeof x==='string'&&x.trim()===x&&x.length>=4&&x.length<=160&&
 !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(x);
const validScope=scope=>!!scope&&typeof scope==='object'&&!Array.isArray(scope)&&
 (Object.keys(scope).length===5||Object.keys(scope).length===6&&Object.hasOwn(scope,'communicationType')&&
  ['promotional','service','bfsi_service'].includes(scope.communicationType))&&
 ['tenantId','leadId','destination','purpose','consentReference'].every(k=>Object.hasOwn(scope,k))&&
 uuid(scope.tenantId)&&uuid(scope.leadId)&&mobile(scope.destination)&&purpose(scope.purpose)&&reference(scope.consentReference);

const DIGITAL_ENQUIRY_SOURCES=new Set([
 'website','web','websiteform','webform','online','onlineform','landingpage','email','emailform',
 'whatsapp','whatsappbusiness','sms','mobileapp','app','clientportal','crmapi','chatbot',
 'facebook','facebookleadform','facebookleadads','instagram','instagramleadform','instagramleadads',
 'google','googleform','googleleadform','meta','metaform','socialmediaform','digitalenquiry','ecommerce'
]);
const enquiryTimestamp=value=>{
 if(typeof value!=='string'||!value)return NaN;
 if(/^\\d{4}-\\d{2}-\\d{2}$/.test(value))return Date.parse(value+'T00:00:00+05:30');
 return Date.parse(value);
};
function verifiedDigitalEnquiry(row,{now=Date.now()}={}){
 if(!row||!mobile(row.mobile)||row.consentStatus==='denied'||row.dndStatus==='blocked'||
    Number(row.optedOut)!==0||Number(row.erased)!==0||Number(row.newerNo)!==0)return null;
 const source=String(row.source||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 if(!DIGITAL_ENQUIRY_SOURCES.has(source)||!reference(row.sourceReference)||row.sourceReference.length>152)return null;
 const captured=enquiryTimestamp(row.enquiryAt),expiresAt=captured+7*86400000;
 if(!Number.isFinite(captured)||captured<=0||captured>now||expiresAt<=now)return null;
 return {reference:'enquiry:'+row.sourceReference,source,sourceReference:row.sourceReference,
  enquiryAt:row.enquiryAt,expiresAt,basis:'digital_enquiry'};
}
const enquirySelect=`SELECT l.id AS leadId,l.mobile_e164 AS mobile,l.lead_source_detail AS source,
 l.lead_source_reference AS sourceReference,l.enquiry_at AS enquiryAt,
 l.consent_status AS consentStatus,l.dnd_status AS dndStatus,
 EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AS optedOut,
 EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id
  AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)) AS erased,
 EXISTS(SELECT 1 FROM lead_consent_claims n WHERE n.tenant_id=l.tenant_id AND n.lead_id=l.id
  AND n.purpose_code=? AND n.declared_status='no' AND julianday(n.submitted_at)>=julianday(l.enquiry_at)) AS newerNo
 FROM leads l`;
export async function firstPartyEnquiryReference(db,{tenantId,leadId,destination,purpose:purposeCode},{now=Date.now()}={}){
 if(!db?.prepare||!uuid(tenantId)||!uuid(leadId)||!mobile(destination)||!purpose(purposeCode)||
    !Number.isSafeInteger(now)||now<0)return null;
 try{
  const row=await db.prepare(enquirySelect+' WHERE l.tenant_id=? AND l.id=? AND l.mobile_e164=? LIMIT 1')
   .bind(purposeCode,tenantId,leadId,destination).first();
  return verifiedDigitalEnquiry(row,{now});
 }catch{return null}
}
export async function firstPartyEnquiryReferences(db,{tenantId,leadIds,purpose:purposeCode},{now=Date.now()}={}){
 if(!db?.prepare||!uuid(tenantId)||!Array.isArray(leadIds)||leadIds.length<1||leadIds.length>200||
    leadIds.some(id=>!uuid(id))||!purpose(purposeCode)||!Number.isSafeInteger(now)||now<0)return new Map();
 try{
  const rows=await db.prepare(enquirySelect+' WHERE l.tenant_id=? AND l.id IN(SELECT value FROM json_each(?))')
   .bind(purposeCode,tenantId,JSON.stringify([...new Set(leadIds)])).all();
  return new Map((rows.results||[]).map(row=>[row.leadId,verifiedDigitalEnquiry(row,{now})]).filter(([,value])=>!!value));
 }catch{return new Map()}
}

export async function firstPartyConsentExpiry(db,scope,{now=Date.now()}={}){
 if(!db?.prepare||!validScope(scope)||!Number.isSafeInteger(now)||now<0)return null;
 try{
  const row=await db.prepare(`SELECT c.captured_at AS capturedAt,c.expires_at AS expiresAt,
    c.consent_type AS consentType,c.review_status AS reviewStatus,c.declared_status AS declaredStatus,
    c.destination AS destination,l.mobile_e164 AS mobile,
    l.consent_status AS consentStatus,l.dnd_status AS dndStatus,
    EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AS optedOut,
    EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id
      AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)) AS erased
   FROM lead_consent_claims c JOIN leads l
    ON l.tenant_id=c.tenant_id AND l.id=c.lead_id
   WHERE c.tenant_id=? AND c.lead_id=? AND c.destination=? AND l.mobile_e164=?
    AND c.purpose_code=? AND c.evidence_reference=?
    AND c.declared_status='yes' AND c.review_status='approved'
    AND c.id=(SELECT x.id FROM lead_consent_claims x WHERE x.tenant_id=c.tenant_id
      AND x.lead_id=c.lead_id AND x.purpose_code=c.purpose_code
      ORDER BY x.submitted_at DESC,x.id DESC LIMIT 1)
    AND NOT EXISTS(SELECT 1 FROM lead_consent_claims n WHERE n.tenant_id=c.tenant_id
      AND n.lead_id=c.lead_id AND n.declared_status='no'
      AND n.submitted_at>=c.submitted_at)
   ORDER BY c.reviewed_at DESC,c.id DESC LIMIT 1`)
   .bind(scope.tenantId,scope.leadId,scope.destination,scope.destination,scope.purpose,scope.consentReference).first();
  if(!row){
   if(scope.communicationType!=='promotional'||!scope.consentReference.startsWith('enquiry:'))return null;
   const enquiry=await firstPartyEnquiryReference(db,scope,{now});
   if(!enquiry||enquiry.reference!==scope.consentReference)return null;
   return Math.min(now+60000,enquiry.expiresAt);
  }
  if(row.reviewStatus!=='approved'||row.declaredStatus!=='yes'||row.destination!==scope.destination||
     row.mobile!==scope.destination||row.consentStatus==='denied'||row.dndStatus==='blocked'||
     Number(row.optedOut)!==0||Number(row.erased)!==0)return null;
  const captured=Date.parse(row.capturedAt);
  if(!Number.isFinite(captured)||captured<=0||captured>now)return null;
  const expiry=row.expiresAt===null?Number.POSITIVE_INFINITY:Date.parse(row.expiresAt);
  if(row.expiresAt!==null&&(!Number.isFinite(expiry)||expiry<=now))return null;
  if(['inferred','service'].includes(row.consentType)&&row.expiresAt===null)return null;
  return Math.min(now+60000,expiry);
 }catch{return null}
}

export async function firstPartyDndExpiry(controlDb,crmDb,scope,{now=Date.now(),localVerified=false}={}){
 if(!controlDb?.prepare||!crmDb?.prepare||!scope||!uuid(scope.tenantId)||
    !uuid(scope.leadId)||!mobile(scope.destination)||!purpose(scope.purpose)||
    !Number.isSafeInteger(now)||now<0)return null;
 try{
  const globalBlock=await controlDb.prepare('SELECT 1 AS blocked FROM global_call_suppressions WHERE mobile_e164=? LIMIT 1')
   .bind(scope.destination).first();
  if(globalBlock)return null;
  // When localVerified is supplied, the caller must have just run
  // firstPartyConsentExpiry for this exact scope. That query already checks
  // tenant opt-out, erasure, consent and local DND. Keep this helper's
  // platform-wide suppression lookup separate to avoid duplicate D1 reads.
  if(localVerified)return now+60000;
  const local=await crmDb.prepare(`SELECT l.mobile_e164 AS mobile,l.consent_status AS consentStatus,l.dnd_status AS dndStatus,
    EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AS optedOut,
    EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id
      AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)) AS erased
   FROM leads l WHERE l.tenant_id=? AND l.id=? AND l.mobile_e164=? LIMIT 1`)
   .bind(scope.tenantId,scope.leadId,scope.destination).first();
  if(!local||local.mobile!==scope.destination||local.consentStatus==='denied'||
     local.dndStatus==='blocked'||Number(local.optedOut)!==0||Number(local.erased)!==0)return null;
  return now+60000;
 }catch{return null}
}

export async function firstPartyNumberSuppressionExpiry(controlDb,crmDb,tenantId,destination,{now=Date.now()}={}){
 if(!controlDb?.prepare||!crmDb?.prepare||!uuid(tenantId)||!mobile(destination)||
    !Number.isSafeInteger(now)||now<0)return null;
 try{
  const globalBlock=await controlDb.prepare('SELECT 1 AS blocked FROM global_call_suppressions WHERE mobile_e164=? LIMIT 1')
   .bind(destination).first();
  if(globalBlock)return null;
  const local=await crmDb.prepare(`SELECT l.mobile_e164 AS mobile,l.consent_status AS consentStatus,l.dnd_status AS dndStatus,
    EXISTS(SELECT 1 FROM lead_opt_out_events o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id) AS optedOut,
    EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id
      AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164)) AS erased
   FROM leads l WHERE l.tenant_id=? AND l.mobile_e164=? LIMIT 1`)
   .bind(tenantId,destination).first();
  if(local&&(local.mobile!==destination||local.consentStatus==='denied'||local.dndStatus==='blocked'||
     Number(local.optedOut)!==0||Number(local.erased)!==0))return null;
  return now+60000;
 }catch{return null}
}

export async function firstPartyCallingPermission(controlDb,crmDb,scope,{now=Date.now()}={}){
 const consentUntil=await firstPartyConsentExpiry(crmDb,scope,{now});
 if(consentUntil===null)return {allowed:false,reason:'first_party_consent_not_verified'};
 const dndUntil=await firstPartyDndExpiry(controlDb,crmDb,scope,{now});
 if(dndUntil===null)return {allowed:false,reason:'first_party_suppression_blocked'};
 return {allowed:true,consentUntil,dndUntil,expiresAt:Math.min(consentUntil,dndUntil)};
}
