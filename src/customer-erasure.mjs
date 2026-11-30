import {currentSuperAdminMfa} from './human-auth.mjs';
import {resolveCrmDb} from './core.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const retained='Retained history or an unresolved delivery requires private case review';

export async function handleCustomerErasure(req,env,user){
 const url=new URL(req.url),match=url.pathname.match(/^\/v1\/human\/leads\/([^/]+)\/erase-profile$/);
 if(!match)return null;
 const lead=match[1],tenant=url.searchParams.get('tenantId');
 if(!['GET','POST'].includes(req.method))return respond({error:'method not allowed'},405);
 if(!uuid.test(lead)||!uuid.test(tenant)||[...url.searchParams].length!==1)return respond({error:'invalid scope'},400);
 const control=env.CONTROL_DB;
 if(!await currentSuperAdminMfa(control,user))return respond({error:'current MFA Super Admin required'},403);
 if(req.method==='GET'){
  try{
   const entry=await control.prepare('SELECT case_ref AS caseRef,lead_version AS expectedUpdatedAt,completed_at AS completedAt FROM customer_erasure_cases WHERE tenant_id=? AND lead_id=?').bind(tenant,lead).first();
   return entry?respond(entry):respond({error:'case not found'},404);
  }catch{return respond({error:'case lookup unavailable'},503)}
 }
 let d;
 try{d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)))}catch{return respond({error:'invalid request'},400)}
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json'||!d||!uuid.test(d.caseRef)||
    typeof d.expectedUpdatedAt!=='string'||d.expectedUpdatedAt.length>64||!d.expectedUpdatedAt||
    d.confirm!=='ERASE_THIS_CRM_PROFILE'||d.identityVerified!==true||d.retentionReleased!==true)
  return respond({error:'confirmed case, verified requester, retention release and lead version required'},400);
 try{
  const member=await control.prepare('SELECT id AS tenant_id,storage_mode,dedicated_binding FROM tenants WHERE id=?').bind(tenant).first();
  if(!member)return respond({error:'tenant not found'},404);
  if(member.storage_mode!=='shared')return respond({error:'Dedicated CRM requires tenant-specific recovery review'},409);
  const db=resolveCrmDb(env,member),at=new Date().toISOString();
  const getCase=()=>control.prepare('SELECT case_ref,lead_version,completed_at,mobile_e164 FROM customer_erasure_cases WHERE tenant_id=? AND lead_id=?').bind(tenant,lead).first();
  let owner=await getCase();
  if(!owner){
   const target=await db.prepare('SELECT updated_at,mobile_e164 FROM leads WHERE tenant_id=? AND id=?').bind(tenant,lead).first();
   if(!target)return respond({error:'lead not found'},404);
   if(target.updated_at!==d.expectedUpdatedAt)return respond({error:'lead changed; review again'},409);
   const blockers=await db.prepare(`SELECT
    EXISTS(SELECT 1 FROM calls WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM calling_jobs WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM industry_campaign_candidates WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM industry_recipient_reviews WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM industry_call_jobs WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM industry_funded_admissions WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM industry_dispatch_releases d JOIN industry_call_jobs j ON j.tenant_id=d.tenant_id AND j.id=d.job_id WHERE j.tenant_id=? AND j.lead_id=?)
    OR EXISTS(SELECT 1 FROM industry_terminal_closures z JOIN industry_call_jobs j ON j.tenant_id=z.tenant_id AND j.id=z.job_id WHERE j.tenant_id=? AND j.lead_id=?)
    OR EXISTS(SELECT 1 FROM verified_industry_call_costs c JOIN industry_call_jobs j ON j.tenant_id=c.tenant_id AND j.id=c.job_id WHERE j.tenant_id=? AND j.lead_id=?)
    OR EXISTS(SELECT 1 FROM industry_notice_jobs WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM ai_behavior_call_jobs WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM ai_behavior_followups WHERE tenant_id=? AND lead_id=?)
    OR EXISTS(SELECT 1 FROM whatsapp_messages WHERE tenant_id=? AND lead_id=? AND status IN ('unknown','submitted'))
    OR EXISTS(SELECT 1 FROM whatsapp_event_receipts WHERE tenant_id=? AND event_key LIKE 'batch:%' AND processed_at IS NULL)
    AS blocked`)
    .bind(tenant,lead,tenant,lead,tenant,lead,tenant,lead,tenant,lead,tenant,lead,tenant,lead,
      tenant,lead,tenant,lead,tenant,lead,tenant,lead,tenant,lead,tenant,lead,tenant,lead,tenant,lead,
      tenant,lead,tenant,lead,tenant,lead,tenant).first();
   if(blockers?.blocked!==0)return respond({error:retained},409);
   // Serialize admission and the session fence on Control D1.
   await control.prepare(`INSERT INTO customer_erasure_cases(tenant_id,lead_id,case_ref,mobile_e164,lead_version,actor,opened_at)
    SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM scripted_phone_pilots WHERE tenant_id=? AND lead_id=?)
    ON CONFLICT DO NOTHING`).bind(tenant,lead,d.caseRef,target.mobile_e164,target.updated_at,user.id,at,tenant,lead).run();
   owner=await getCase();
  }
  if(!owner||owner.case_ref!==d.caseRef)return respond({error:retained},409);
  const getReceipt=()=>db.prepare('SELECT case_ref FROM customer_erasure_receipts WHERE tenant_id=? AND lead_id=?').bind(tenant,lead).first();
  let receipt=await getReceipt();
  if(!receipt){
   // The CRM trigger removes the profile and its eligible children in the same transaction.
   await db.prepare(`INSERT INTO customer_erasure_receipts(tenant_id,lead_id,mobile_e164,case_ref,actor,erased_at)
    SELECT tenant_id,id,mobile_e164,?,?,? FROM leads WHERE tenant_id=? AND id=? AND mobile_e164=? AND updated_at=?
    ON CONFLICT DO NOTHING`).bind(d.caseRef,user.id,at,tenant,lead,owner.mobile_e164,d.expectedUpdatedAt).run();
   receipt=await getReceipt();
  }
  if(receipt?.case_ref!==d.caseRef)return respond({error:'profile changed; refresh the review before retrying'},409);
  if(!owner.completed_at)await control.prepare('UPDATE customer_erasure_cases SET completed_at=? WHERE tenant_id=? AND lead_id=? AND case_ref=? AND completed_at IS NULL').bind(at,tenant,lead,d.caseRef).run();
  return respond({caseRef:d.caseRef,crmProfileDeleted:true,suppressionPreserved:true,externalCopies:'separate_review'});
 }catch(e){
  if(/retained or unresolved|FOREIGN KEY constraint|erasure target changed/i.test(String(e.message)))return respond({error:retained},409);
  return respond({error:'Erasure could not be verified; retry the same case'},503);
 }
}
