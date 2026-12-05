import {listPropertyFollowups,currentPropertyFollowup} from './ai-behavior-property-followup.mjs';
// Tenant-admin draft authoring and current-MFA Super Admin management. Review and dispatch stay separate.
import {industryEditorDenied} from './industry-editor-access.mjs';
import {mutationOriginAllowed} from './human-auth.mjs';
import {sha256hex} from './core.mjs';
import {validateBehaviorConfig,runBehaviorRehearsal} from './ai-behavior-core.mjs';
import {propertyKnowledgeDraft} from './ai-behavior-property-knowledge.mjs';
import {getIndustryTemplate,validateIndustryAgentDraft} from './industry-template-catalog.mjs';
const BASE='/v1/human/ai-behaviors',MAX_BYTES=56000;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(code,status=400)=>json({error:code},status);
const revision=x=>Number.isInteger(x)&&x>=1&&x<=100;
const digest=(tid,id,rev,configJson)=>sha256hex('ar3d:behavior:v1:'+JSON.stringify([tid,id,rev,configJson]));
async function body(req){
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||Number(req.headers.get('content-length'))>MAX_BYTES||!req.body)
  throw Error('invalid_behavior_payload');
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,raw='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('invalid_behavior_payload')}raw+=decoder.decode(value,{stream:true})}
  raw+=decoder.decode();
 }finally{reader.releaseLock()}
 try{const d=JSON.parse(raw);if(!d||typeof d!=='object'||Array.isArray(d))throw Error();return d}catch{throw Error('invalid_behavior_payload')}
}
export async function verifyBehaviorVersion(row){
 if(!row||!revision(row.revision)||await digest(row.tenant_id,row.agent_id,row.revision,row.config_json)!==row.config_sha256)
  throw Error('behavior_version_integrity');
 let config;
 try{config=validateBehaviorConfig(JSON.parse(row.config_json))}catch{throw Error('behavior_version_integrity')}
 if(JSON.stringify(config)!==row.config_json)throw Error('behavior_version_integrity');
 return {id:row.agent_id,revision:row.revision,digest:row.config_sha256,createdAt:row.created_at,config,callable:false,published:false};
}
function summary(v){const c=v.config;return {id:v.id,revision:v.revision,digest:v.digest,createdAt:v.createdAt,category:c.category,purpose:c.purpose,name:c.name,mode:c.mode,callable:false,published:false}}
async function row(db,tid,id,rev=null){
 return rev===null?db.prepare('SELECT * FROM ai_behavior_versions WHERE tenant_id=? AND agent_id=? ORDER BY revision DESC LIMIT 1').bind(tid,id).first():
  db.prepare('SELECT * FROM ai_behavior_versions WHERE tenant_id=? AND agent_id=? AND revision=?').bind(tid,id,rev).first();
}
// Internal read for scoped review, speech planning and future version-pinned runtime.
export async function readBehaviorVersion(db,tid,id,rev){
 if(!uuid(tid)||!uuid(id)||!revision(rev))throw Error('invalid_behavior_scope');
 const selected=await row(db,tid,id,rev);
 return selected?{...await verifyBehaviorVersion(selected),createdBy:selected.created_by}:null;
}
export async function handleAiBehaviorRequest(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url),path=url.pathname;
 if(path!==BASE&&!path.startsWith(BASE+'/'))return null;
 const propertyFaq=path===BASE+'/property-faq',propertyFollowups=path===BASE+'/property-followup-options',propertyLookup=propertyFaq||propertyFollowups;
 const importIndustry=path===BASE+'/import-industry';
 const matched=path===BASE||propertyLookup||importIndustry?null:path.match(/^\/v1\/human\/ai-behaviors\/([^/]+)(?:\/(rehearse))?$/);
 if(path!==BASE&&!propertyLookup&&!importIndustry&&(!matched||!uuid(matched[1])))return error('not_found',404);
 const id=matched?.[1]||null,rehearse=matched?.[2]==='rehearse',method=req.method;
 const allowed=propertyLookup?['GET']:importIndustry?['POST']:rehearse?['POST']:id?['GET','PATCH']:['GET','POST'];
 if(!allowed.includes(method))return error('method_not_allowed',405);
 const admin=user?.globalRole==='super_admin';
 if(!user?.id)return error('forbidden',403);
 if(method!=='GET'&&(!mutationOriginAllowed(req)||url.search))return error('same_origin_required',403);
 try{
  const d=method==='GET'?Object.fromEntries(url.searchParams):await body(req),tid=d.tenantId;
  if(!uuid(tid))return error('invalid_behavior_tenant');
  if(propertyFollowups){
   if(!exact(d,['tenantId'])||[...url.searchParams].length!==1)return error('invalid_behavior_property_scope');
   const denied=await industryEditorDenied(env.CONTROL_DB,user,tid,{write:!admin,now});if(denied)return error(denied.code,denied.status);
   const t=await env.CONTROL_DB.prepare("SELECT id FROM tenants WHERE id=? AND status IN('active','trial') AND storage_mode='shared'").bind(tid).first();
   if(!t)return error('behavior_property_shared_tenant_required',409);
   return json({options:await listPropertyFollowups(env.CRM_DB,tid)});
  }
  if(propertyFaq){
   const keys=Object.hasOwn(d,'propertyId')?['tenantId','propertyId','language']:['tenantId'];
   if(!exact(d,keys)||[...url.searchParams].length!==keys.length||Object.hasOwn(d,'propertyId')&&(!uuid(d.propertyId)||!['hi','en','hi-en'].includes(d.language)))return error('invalid_behavior_property_scope');
   const denied=await industryEditorDenied(env.CONTROL_DB,user,tid,{write:!admin,now});
   if(denied)return error(denied.code,denied.status);
   const t=await env.CONTROL_DB.prepare("SELECT id FROM tenants WHERE id=? AND status IN('active','trial') AND storage_mode='shared'").bind(tid).first();
   if(!t)return error('behavior_property_shared_tenant_required',409);
   const preview=await propertyKnowledgeDraft(env.CRM_DB,tid,d);
   return preview?json(preview):error('behavior_property_not_available',404);
  }
  if(method==='GET'){
   const keys=id&&Object.hasOwn(d,'revision')?['tenantId','revision']:['tenantId'];
   if(!exact(d,keys)||[...url.searchParams].length!==keys.length||
    Object.hasOwn(d,'revision')&&(!/^[1-9]\d{0,2}$/.test(d.revision)||!revision(Number(d.revision))))return error('invalid_behavior_scope');
  }
  const db=env.CONTROL_DB,denied=await industryEditorDenied(db,user,tid,{write:!admin||method!=='GET',now});
  if(denied)return error(denied.code,denied.status);
 if(importIndustry){
  if(!exact(d,['tenantId','industryDraftId','confirmImport'])||!uuid(d.industryDraftId)||d.confirmImport!==true)
   return error('invalid_behavior_industry_import');
  const source=await db.prepare("SELECT id,template_id,industry_code,config_json,revision,status FROM ai_flow_definitions WHERE tenant_id=? AND id=? AND status='draft'")
   .bind(tid,d.industryDraftId).first();
  if(!source)return error('industry_draft_not_found',404);
  const template=getIndustryTemplate(source.template_id);
  if(!template||template.regulated||!['property_enquiry_v1','school_admission_v1'].includes(template.id))
   return error('industry_template_requires_verified_notice_path',409);
  let sourceConfig;
  try{sourceConfig=validateIndustryAgentDraft(JSON.parse(source.config_json),{existingTemplateId:source.template_id})}
  catch{return error('industry_draft_integrity',503)}
  if(JSON.stringify(sourceConfig)!==source.config_json||source.industry_code!==template.industry)
   return error('industry_draft_integrity',503);
  const tenant=await db.prepare("SELECT display_name FROM tenants WHERE id=? AND status IN('active','trial')").bind(tid).first();
  if(!tenant)return error('tenant_unavailable',404);
  const category=template.id==='property_enquiry_v1'?'Real Estate':'Education';
  const purpose=template.id==='property_enquiry_v1'?'Property enquiry and qualification':'School admission enquiry';
  const questions=sourceConfig.questions.map((prompt,index)=>({
   field:'industry_question_'+(index+1),text:prompt,type:'text',choices:[],when:null,rules:[],retries:1,optional:false
  }));
  const companyName=typeof tenant.display_name==='string'?tenant.display_name.normalize('NFC').trim():'';
  const voice={
   delivery:'hybrid',speaker:'default',style:'friendly',pace:0.95,pauseMs:450,bargeIn:true,
   prosodyVersion:1,controlReplyVersion:1,...(companyName?{consentCompany:companyName}:{})
  };
  const config=validateBehaviorConfig({
   schemaVersion:1,category,purpose,name:sourceConfig.name,mode:'interactive',language:sourceConfig.language,
   greeting:sourceConfig.greeting,information:'',questions,faq:[],closing:sourceConfig.closing,voice
  });
  const configJson=JSON.stringify(config),agentId=crypto.randomUUID(),stamp=new Date(now).toISOString();
  const hash=await digest(tid,agentId,1,configJson);
  const clientGuard=admin?'':" AND EXISTS(SELECT 1 FROM tenant_memberships m JOIN tenants t ON t.id=m.tenant_id JOIN human_users u ON u.id=m.user_id JOIN human_sessions s ON s.user_id=u.id WHERE m.tenant_id=? AND m.user_id=? AND m.role='client_admin' AND m.status='active' AND t.status IN('active','trial') AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?)";
  const authArgs=admin?[]:[tid,user.id,user.token_hash,now];
  const insert=db.prepare("INSERT INTO ai_behavior_versions(tenant_id,agent_id,revision,config_json,config_sha256,created_by,created_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ai_flow_definitions f WHERE f.tenant_id=? AND f.id=? AND f.template_id=? AND f.industry_code=? AND f.status='draft' AND f.revision=? AND f.config_json=?) AND (SELECT COUNT(DISTINCT agent_id) FROM ai_behavior_versions WHERE tenant_id=?)<25"+clientGuard)
   .bind(tid,agentId,1,configJson,hash,user.id,stamp,tid,source.id,source.template_id,source.industry_code,source.revision,source.config_json,tid,...authArgs);
  const audit=db.prepare("INSERT INTO tenant_audit_events(id,tenant_id,actor,action,target_id,detail_json,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1")
   .bind(crypto.randomUUID(),tid,'human:'+user.id,'ai_behavior.imported_industry_draft',agentId,
    JSON.stringify({sourceDraftId:source.id,sourceRevision:source.revision,templateId:source.template_id}),stamp);
  const results=await db.batch([insert,audit]);
  if(Number(results[0]?.meta?.changes)!==1)return error('industry_draft_changed_or_agent_limit_reached',409);
  if(Number(results[1]?.meta?.changes)!==1)return error('behavior_save_unconfirmed_refresh',503);
  return json({
   saved:true,imported:true,source:{id:source.id,revision:source.revision,templateId:source.template_id,mode:sourceConfig.mode},
   sourceModeAdjusted:sourceConfig.mode!=='interactive',
   version:{id:agentId,revision:1,digest:hash,createdAt:stamp,config,callable:false,published:false},
   lifecycle:{draft:true,independentReviewRequired:true,voiceApprovalRequired:true,callable:false,published:false}
  },201);
 }
  if(method==='GET'&&!id){
   const records=await db.prepare("SELECT v.* FROM ai_behavior_versions v WHERE v.tenant_id=? AND v.revision=(SELECT MAX(w.revision) FROM ai_behavior_versions w WHERE w.tenant_id=v.tenant_id AND w.agent_id=v.agent_id) ORDER BY v.created_at DESC,v.agent_id LIMIT 25").bind(tid).all();
   const agents=await Promise.all(records.results.map(async r=>summary(await verifyBehaviorVersion(r))));
   return json({agents,callable:false,published:false});
  }
  if(method==='GET'){
   const selected=await row(db,tid,id,Object.hasOwn(d,'revision')?Number(d.revision):null);
   if(!selected)return error('behavior_version_not_found',404);
   const version=await verifyBehaviorVersion(selected),h=await db.prepare('SELECT revision,config_sha256 AS digest,created_at AS createdAt FROM ai_behavior_versions WHERE tenant_id=? AND agent_id=? ORDER BY revision DESC LIMIT 100').bind(tid,id).all();
   const draftEditable=admin||!!await db.prepare("SELECT 1 AS ok FROM ai_behavior_versions v WHERE v.tenant_id=? AND v.agent_id=? AND v.revision=? AND v.created_by=? AND NOT EXISTS(SELECT 1 FROM ai_behavior_reviews r WHERE r.tenant_id=v.tenant_id AND r.agent_id=v.agent_id AND r.decision='approved')").bind(tid,id,h.results[0].revision,user.id).first();
   return json({version:{...version,draftEditable},latestRevision:h.results[0].revision,history:h.results});
  }
  if(rehearse){
   if(!exact(d,['tenantId','revision','answers'])||!revision(d.revision))return error('invalid_behavior_rehearsal');
   const selected=await row(db,tid,id,d.revision);
   if(!selected)return error('behavior_version_not_found',404);
   const v=await verifyBehaviorVersion(selected);
   return json({version:summary(v),...runBehaviorRehearsal(v.config,{answers:d.answers})});
  }
  if(!id&&!exact(d,['tenantId','config'])||id&&(!exact(d,['tenantId','baseRevision','config'])||!revision(d.baseRevision)))
   return error('invalid_behavior_save');
  const config=validateBehaviorConfig(d.config),configJson=JSON.stringify(config);
  if(config.propertyFollowup){
   const t=await db.prepare("SELECT id FROM tenants WHERE id=? AND status IN('active','trial') AND storage_mode='shared'").bind(tid).first();
   if(!t||!await currentPropertyFollowup(env.CRM_DB,tid,config.propertyFollowup))return error('behavior_property_followup_changed',409);
  }
  if(config.voice.consentCompany!==undefined){
   const tenant=await db.prepare("SELECT display_name FROM tenants WHERE id=? AND status IN('active','trial')").bind(tid).first();
   if(typeof tenant?.display_name!=='string'||tenant.display_name.normalize('NFC').trim()!==config.voice.consentCompany)return error('invalid_behavior_consent_company',409);
  }
  const agentId=id||crypto.randomUUID(),next=id?d.baseRevision+1:1,stamp=new Date(now).toISOString();
  if(!revision(next))return error('behavior_version_limit_reached',409);
  if(id&&!await row(db,tid,id))return error('behavior_version_not_found',404);
  const hash=await digest(tid,agentId,next,configJson);
  const values=[tid,agentId,next,configJson,hash,user.id,stamp];
  const sql='INSERT INTO ai_behavior_versions(tenant_id,agent_id,revision,config_json,config_sha256,created_by,created_at) SELECT ?,?,?,?,?,?,? WHERE ';
  // Keep an approved agent immutable from the client workspace. A client
  // can create a separate draft from it; this cannot invalidate queued calls.
  // Recheck membership/session, latest author and absence of approval IN
  // the insertion statement, including a concurrent Super Admin review.
  const clientGuard=admin?'':" AND EXISTS(SELECT 1 FROM tenant_memberships m JOIN tenants t ON t.id=m.tenant_id JOIN human_users u ON u.id=m.user_id JOIN human_sessions s ON s.user_id=u.id WHERE m.tenant_id=? AND m.user_id=? AND m.role='client_admin' AND m.status='active' AND t.status IN('active','trial') AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?)";
  const draftGuard=admin||!id?'':" AND EXISTS(SELECT 1 FROM ai_behavior_versions WHERE tenant_id=? AND agent_id=? AND revision=? AND created_by=?) AND NOT EXISTS(SELECT 1 FROM ai_behavior_reviews WHERE tenant_id=? AND agent_id=? AND decision='approved')";
  const authArgs=admin?[]:[tid,user.id,user.token_hash,now];
  const draftArgs=admin||!id?[]:[tid,id,d.baseRevision,user.id,tid,id];
  const insert=id?db.prepare(sql+'(SELECT MAX(revision) FROM ai_behavior_versions WHERE tenant_id=? AND agent_id=?)=?'+clientGuard+draftGuard).bind(...values,tid,id,d.baseRevision,...authArgs,...draftArgs):
   db.prepare(sql+'(SELECT COUNT(DISTINCT agent_id) FROM ai_behavior_versions WHERE tenant_id=?)<25'+clientGuard).bind(...values,tid,...authArgs);
  const audit=db.prepare("INSERT INTO tenant_audit_events(id,tenant_id,actor,action,target_id,detail_json,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1")
   .bind(crypto.randomUUID(),tid,'human:'+user.id,id?'ai_behavior.version_saved':'ai_behavior.created',agentId,JSON.stringify({revision:next,digest:hash}),stamp);
  const results=await db.batch([insert,audit]);
  if(Number(results[0]?.meta?.changes)!==1)return error(!admin&&id?'behavior_draft_locked_or_changed':id?'behavior_changed_refresh_first':admin?'behavior_agent_limit_reached':'behavior_agent_limit_reached_or_access_changed',409);
  if(Number(results[1]?.meta?.changes)!==1)return error('behavior_save_unconfirmed_refresh',503);
  return json({saved:true,version:{id:agentId,revision:next,digest:hash,createdAt:stamp,config,callable:false,published:false}},id?200:201);
 }catch(e){
  const code=String(e?.message||'');
  if(code.startsWith('invalid_behavior_'))return error(code);
  if(code==='behavior_version_integrity')return error(code,503);
  console.error('Universal behavior request unavailable',String(e?.name||'error'));
  return error('behavior_unavailable',503);
 }
}
