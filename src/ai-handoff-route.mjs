// Tenant-owned staff destination preparation. No provider requests or call creation.
import {currentIndustryDispatchAuthorizer} from './industry-dispatch-authority.mjs';
import {mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {uuid,exact,reference} from './industry-notice-common.mjs';
const PATH='/v1/human/ai-handoff-route';
const mobile=x=>typeof x==='string'&&/^\+91[6-9]\d{9}$/.test(x);
const memberId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
const revision=x=>Number.isSafeInteger(x)&&x>=0&&x<1000000;
const reply=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const err=(error,status=400)=>reply({error},status);
const latest=(db,tid)=>db.prepare('SELECT * FROM ai_handoff_routes WHERE tenant_id=? ORDER BY revision DESC LIMIT 1').bind(tid).first();
const activeTenant="EXISTS(SELECT 1 FROM tenants t WHERE t.id=? AND t.status='active' AND t.storage_mode='shared')";
const activeStaff="EXISTS(SELECT 1 FROM tenant_memberships m JOIN human_users u ON u.id=m.user_id WHERE m.tenant_id=? AND m.user_id=? AND m.status='active' AND u.status='active')";
const sessionGuard="EXISTS(SELECT 1 FROM human_sessions s JOIN human_users u ON u.id=s.user_id WHERE s.user_id=? AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.status='active' AND ((u.global_role='super_admin' AND EXISTS(SELECT 1 FROM human_mfa_settings m WHERE m.user_id=u.id AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at)) OR (?<>'approved' AND u.global_role='user' AND EXISTS(SELECT 1 FROM tenant_memberships m WHERE m.tenant_id=? AND m.user_id=u.id AND m.role='client_admin' AND m.status='active') AND NOT EXISTS(SELECT 1 FROM human_mfa_settings m WHERE m.user_id=u.id AND m.enabled_at IS NOT NULL AND s.created_at<m.enabled_at))))";
// Return only the latest still-reviewed route; a new proposal immediately
// supersedes the previous approval. Revalidate membership, tenant, reviewer,
// MFA and expiry in one read. The caller must independently reserve funds and
// verify live consent and carrier policy before emitting any Dial XML.
export async function currentApprovedHandoffRoute(db,tid,now=Date.now()){
 if(!uuid(tid)||!Number.isSafeInteger(now)||now<0)return null;
 return db.prepare("SELECT r.* FROM ai_handoff_routes r JOIN tenants t ON t.id=r.tenant_id JOIN human_users a ON a.id=r.actor_id JOIN human_users u ON u.id=r.staff_user_id JOIN tenant_memberships m ON m.tenant_id=r.tenant_id AND m.user_id=u.id WHERE r.tenant_id=? AND r.revision=(SELECT MAX(revision) FROM ai_handoff_routes WHERE tenant_id=r.tenant_id) AND r.state='approved' AND r.created_at<=? AND r.expires_at>? AND t.status='active' AND t.storage_mode='shared' AND a.status='active' AND a.global_role='super_admin' AND EXISTS(SELECT 1 FROM human_mfa_settings f WHERE f.user_id=a.id AND f.enabled_at IS NOT NULL) AND u.status='active' AND m.status='active'").bind(tid,now,now).first();
}
function publicRoute(row,admin,active){
 if(!row)return null;
 return {revision:row.revision,state:row.state,staffUserId:row.staff_user_id,staffLast4:row.staff_number.slice(-4),expiresAt:row.expires_at,active:!!active,
  ...(admin?{staffNumber:row.staff_number,consentReference:row.consent_ref,providerReference:row.provider_ref}: {})};
}
export async function handleHandoffRoute(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url);if(url.pathname!==PATH)return null;
 if(!['GET','POST'].includes(req.method))return err('method_not_allowed',405);
 let data,tid;
 try{
  if(req.method==='GET'){
   if([...url.searchParams].length!==1||url.searchParams.getAll('tenantId').length!==1)return err('invalid_handoff_query');
   tid=url.searchParams.get('tenantId');
  }else{
   if(url.search||!mutationOriginAllowed(req)||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid_handoff_request');
   data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,4096)));tid=data?.tenantId;
  }
 }catch{return err('invalid_handoff_request')}
 if(!uuid(tid)||!user?.id)return err('forbidden',403);
 const db=env.CONTROL_DB,admin=user.globalRole==='super_admin',start=Date.now(),clock=()=>now+Math.max(0,Date.now()-start);
 try{
  if(!await currentIndustryDispatchAuthorizer(db,user,tid,clock())||!await db.prepare('SELECT 1 AS ok WHERE '+activeTenant).bind(tid).first())return err('forbidden',403);
  const prior=await latest(db,tid);
  if(req.method==='GET'){
   const members=await db.prepare("SELECT m.user_id AS id,u.email FROM tenant_memberships m JOIN human_users u ON u.id=m.user_id WHERE m.tenant_id=? AND m.status='active' AND u.status='active' ORDER BY u.email LIMIT 100").bind(tid).all();
   return reply({route:publicRoute(prior,admin,await currentApprovedHandoffRoute(db,tid,clock())),members:members.results,liveTransferImplemented:false});
  }
  const action=data?.action;
  if(!revision(data?.expectedRevision)||data.expectedRevision!==(prior?.revision??0))return err('handoff_route_changed',409);
  let state,staff,number,consent,provider=null,expiry=null;
  if(action==='propose'){
   if(!exact(data,['tenantId','action','expectedRevision','staffUserId','staffNumber','consentReference'])||!memberId(data.staffUserId)||!mobile(data.staffNumber)||!reference(data.consentReference)||data.staffNumber===env.AR3D_PLIVO_CALLER_NUMBER||/^client-declared:/i.test(data.consentReference.trim()))return err('invalid_handoff_proposal');
   state='proposed';staff=data.staffUserId;number=data.staffNumber;consent=data.consentReference.trim();
  }else if(action==='approve'){
   if(!admin)return err('super_admin_required',403);
   if(!exact(data,['tenantId','action','expectedRevision','providerReference','expiresAt','confirmReviewed'])||data.confirmReviewed!==true||!reference(data.providerReference,10)||/^client-declared:/i.test(data.providerReference.trim())||prior?.state!=='proposed'||!Number.isSafeInteger(data.expiresAt)||data.expiresAt<=clock()+60000||data.expiresAt>clock()+2592000000)return err('invalid_handoff_approval');
   state='approved';staff=prior.staff_user_id;number=prior.staff_number;consent=prior.consent_ref;provider=data.providerReference.trim();expiry=data.expiresAt;
  }else if(action==='revoke'){
   if(!exact(data,['tenantId','action','expectedRevision'])||!['approved','proposed'].includes(prior?.state))return err('invalid_handoff_revoke');
   state='revoked';staff=prior.staff_user_id;number=prior.staff_number;consent=prior.consent_ref;
  }else return err('invalid_handoff_action');
  const observed=clock(),stamp=Math.max(observed,prior?.created_at??0);
  if(stamp-observed>1000)return err('handoff_route_clock_conflict',409);
  if(!await currentIndustryDispatchAuthorizer(db,user,tid,stamp))return err('forbidden',403);
  const next=await db.prepare("INSERT INTO ai_handoff_routes(tenant_id,revision,state,staff_user_id,staff_number,consent_ref,provider_ref,expires_at,actor_id,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE "+activeTenant+" AND "+sessionGuard+" AND (?='revoked' OR "+activeStaff+") AND COALESCE((SELECT MAX(revision) FROM ai_handoff_routes WHERE tenant_id=?),0)=? RETURNING revision").bind(tid,data.expectedRevision+1,state,staff,number,consent,provider,expiry,user.id,stamp,tid,user.id,user.token_hash,stamp,state,tid,state,tid,staff,tid,data.expectedRevision).first();
  return next?.revision===data.expectedRevision+1?reply({saved:true,revision:next.revision,state,callsStarted:0,liveTransferImplemented:false},201):err('handoff_route_changed_or_unavailable',409);
 }catch{return err('handoff_route_unavailable',409)}
}
