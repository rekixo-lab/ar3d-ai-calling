// Immutable optional property follow-up mapping. Does not grant permission.
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const keys=['campaignId','propertyId','propertyRevision','propertyName','interestField'];
export function validPropertyFollowup(m){
 return !!m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).length===keys.length&&keys.every(k=>Object.hasOwn(m,k))&&
 typeof m.campaignId==='string'&&UUID.test(m.campaignId)&&typeof m.propertyId==='string'&&UUID.test(m.propertyId)&&
 Number.isSafeInteger(m.propertyRevision)&&m.propertyRevision>0&&typeof m.propertyName==='string'&&m.propertyName.length<=160&&m.propertyName.trim()===m.propertyName&&!!m.propertyName&&
 !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(m.propertyName)&&
 typeof m.interestField==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(m.interestField)&&!['constructor','prototype','__proto__'].includes(m.interestField);
}
export function validatePropertyFollowup(m,questions){
 if(!validPropertyFollowup(m)||!questions.some(q=>q.field===m.interestField&&q.type==='yes_no'))throw Error('invalid_behavior_property_followup');
 return Object.fromEntries(keys.map(k=>[k,m[k]]));
}
const scope=" FROM campaign_properties cp JOIN call_campaign_drafts c ON c.tenant_id=cp.tenant_id AND c.id=cp.campaign_id JOIN properties p ON p.tenant_id=cp.tenant_id AND p.id=cp.property_id WHERE cp.tenant_id=? AND c.purpose='property_information' AND p.status='available' AND p.map_url LIKE 'https://%' AND EXISTS(SELECT 1 FROM property_assets a WHERE a.tenant_id=p.tenant_id AND a.property_id=p.id AND a.kind='brochure' AND a.active=1)";
export async function listPropertyFollowups(db,tid){
 const rows=await db.prepare("SELECT c.id AS campaignId,c.name AS campaignName,p.id AS propertyId,p.revision AS propertyRevision,p.name AS propertyName"+scope+" ORDER BY c.name,p.name,c.id,p.id LIMIT 100").bind(tid).all();
 return rows.results||[];
}
export async function currentPropertyFollowup(db,tid,m,leadId=null){
 if(!validPropertyFollowup(m))return false;
 const row=await db.prepare("SELECT 1 AS ok"+scope+" AND c.id=? AND p.id=? AND p.revision=? AND p.name=?"+(leadId?" AND EXISTS(SELECT 1 FROM call_campaign_candidates x WHERE x.tenant_id=c.tenant_id AND x.campaign_id=c.id AND x.lead_id=?)":"")).bind(tid,m.campaignId,m.propertyId,m.propertyRevision,m.propertyName,...(leadId?[leadId]:[])).first();
 return !!row;
}
export function positivePropertyFollowup(config,j,status,fields){
 const m=config.propertyFollowup;
 return validPropertyFollowup(m)&&j.purpose_code==='property_information'&&j.revoked_at===null&&['completed','callback_requested'].includes(status)&&Object.hasOwn(fields,m.interestField)&&fields[m.interestField]==='yes'?m:null;
}
