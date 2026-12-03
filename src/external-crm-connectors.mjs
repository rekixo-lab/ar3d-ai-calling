// Tenant-scoped, outbound-only CRM connectors. Credentials are encrypted at rest.
// The only data sent is an explicitly selected CRM field allowlist; no transcripts,
// recordings, consent evidence references or private call payloads are exported.
import {industryEditorDenied} from './industry-editor-access.mjs';
import {mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';

const BASE='/v1/human/crm-connectors';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const allowedFields=Object.freeze(['name','mobile','interestStatus','consentStatus','dndStatus','preferredLocation','budgetMinInr','budgetMaxInr']);
const defaultFields=Object.freeze(['name','interestStatus','consentStatus','dndStatus']);
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const clean=(x,min,max)=>typeof x==='string'&&x.length>=min&&x.length<=max&&x===x.trim()&&!/[\u0000-\u001f\u007f-\u009f]/u.test(x);
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const error=(code,status=400)=>json({error:code},status);
const iso=n=>new Date(n).toISOString();
const MAX_BODY=8192,MAX_RESPONSE=262144,LEASE_MS=30000,MAX_ATTEMPTS=12;
const providerFieldMap=Object.freeze({
 hubspot:{
  name:['firstname','lastname'],mobile:['phone'],interestStatus:['ar3d_interest_status'],
  consentStatus:['ar3d_consent_status'],dndStatus:['ar3d_dnd_status'],
  preferredLocation:['ar3d_preferred_location'],budgetMinInr:['ar3d_budget_min_inr'],budgetMaxInr:['ar3d_budget_max_inr']
 },
 salesforce:{
  name:['FirstName','LastName'],mobile:['MobilePhone'],interestStatus:['AR3D_Interest_Status__c'],
  consentStatus:['AR3D_Consent_Status__c'],dndStatus:['AR3D_DND_Status__c'],
  preferredLocation:['AR3D_Preferred_Location__c'],budgetMinInr:['AR3D_Budget_Min_INR__c'],budgetMaxInr:['AR3D_Budget_Max_INR__c']
 }
});
function validateFields(value,provider){
 if(!Array.isArray(value)||value.length<1||value.length>allowedFields.length||new Set(value).size!==value.length||
  value.some(x=>!allowedFields.includes(x)))throw Error('invalid_crm_fields');
 if(provider==='salesforce'&&!value.includes('name'))throw Error('salesforce_requires_contact_name');
 return [...value].sort((a,b)=>allowedFields.indexOf(a)-allowedFields.indexOf(b));
}
function salesforceUrl(value){
 if(!clean(value,20,180))throw Error('invalid_salesforce_instance_url');
 let u;try{u=new URL(value)}catch{throw Error('invalid_salesforce_instance_url')}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||
  !/^[a-z0-9-]+(?:\.sandbox)?\.(?:my\.)?salesforce\.com$/i.test(u.hostname))throw Error('invalid_salesforce_instance_url');
 return u.origin;
}
function settings(provider,fields,instanceUrl){
 const selected=validateFields(fields,provider);
 if(provider==='hubspot')return {fields:selected};
 if(provider==='salesforce')return {fields:selected,instanceUrl:salesforceUrl(instanceUrl)};
 throw Error('unsupported_crm_provider');
}
async function credentialKey(env,tenantId){
 const material=String(env.MFA_ENCRYPTION_KEY||'');
 if(material.length<32)throw Error('crm_credential_encryption_unavailable');
 const base=await crypto.subtle.importKey('raw',enc.encode(material),'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode(tenantId),info:enc.encode('ar3d:external-crm:credentials:v1')},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const fromHex=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
async function encryptToken(env,tenantId,token){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(tenantId)},await credentialKey(env,tenantId),enc.encode(token));
 return 'v1.'+hex(iv)+'.'+hex(encrypted);
}
async function decryptToken(env,tenantId,ciphertext){
 const m=String(ciphertext||'').match(/^v1\.([a-f0-9]{24})\.([a-f0-9]{96,10000})$/);
 if(!m)throw Error('crm_credential_unavailable');
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromHex(m[1]),additionalData:enc.encode(tenantId)},await credentialKey(env,tenantId),fromHex(m[2]));
 const token=dec.decode(plain);
 if(!clean(token,24,4096))throw Error('crm_credential_unavailable');
 return token;
}
async function readBody(req){
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||Number(req.headers.get('content-length'))>MAX_BODY||!req.body)
  throw Error('invalid_crm_connector_request');
 const bytes=await readBoundedBytes(req,MAX_BODY);
 try{const d=JSON.parse(dec.decode(bytes));if(!d||typeof d!=='object'||Array.isArray(d))throw Error();return d}catch{throw Error('invalid_crm_connector_request')}
}
async function readJson(response){
 if(!response||response.status<200||response.status>=300||response.redirected||response.status>=300&&response.status<400)throw Error('crm_provider_http_'+(response?.status||0));
 const bytes=await readBoundedBytes(response,MAX_RESPONSE);
 try{return JSON.parse(dec.decode(bytes))}catch{throw Error('crm_provider_response_invalid')}
}
async function requestWithTimeout(fetcher,url,token,options={}){
 const timeoutMs=options.timeoutMs||5000;
 const signal=AbortSignal.timeout(timeoutMs);
 return fetcher(url,{method:options.method||'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{})},...(options.body?{body:JSON.stringify(options.body)}:{}),signal});
}
function hubspotPropertyNames(data){
 if(!Array.isArray(data?.results))throw Error('crm_provider_schema_invalid');
 return new Map(data.results.map(p=>[p.name,p]));
}
function salesforceFieldMap(data){
 if(!Array.isArray(data?.fields))throw Error('crm_provider_schema_invalid');
 return new Map(data.fields.map(p=>[p.name,p]));
}
async function testProvider(provider,config,token,fetcher){
 if(provider==='hubspot'){
  const response=await requestWithTimeout(fetcher,'https://api.hubapi.com/crm/v3/properties/contacts?archived=false',token);
  const data=await readJson(response),fields=hubspotPropertyNames(data),key=fields.get('ar3d_lead_id'),erased=fields.get('ar3d_erased');
  if(!key||key.hasUniqueValue!==true||key.archived===true||key.modificationMetadata?.readOnlyValue===true)throw Error('hubspot_unique_lead_id_property_required');
  if(!erased||erased.archived===true||erased.modificationMetadata?.readOnlyValue===true)throw Error('hubspot_erasure_property_required');
  for(const field of config.fields)for(const name of providerFieldMap.hubspot[field]||[]){
   const p=fields.get(name);if(!p||p.archived===true||p.modificationMetadata?.readOnlyValue===true)throw Error('hubspot_property_missing');
  }
  return {provider,verified:true,uniqueExternalId:true};
 }
 if(provider==='salesforce'){
  const response=await requestWithTimeout(fetcher,config.instanceUrl+'/services/data/v60.0/sobjects/Contact/describe',token);
  const data=await readJson(response),fields=salesforceFieldMap(data),key=fields.get('AR3D_Lead_Id__c'),erased=fields.get('AR3D_Erased__c');
  if(!key||key.externalId!==true||key.unique!==true||key.createable!==true||key.updateable!==true)throw Error('salesforce_unique_external_id_field_required');
  if(!erased||erased.createable!==true||erased.updateable!==true)throw Error('salesforce_erasure_field_required');
  for(const field of config.fields)for(const name of providerFieldMap.salesforce[field]||[]){
   const p=fields.get(name);if(!p||p.createable!==true||p.updateable!==true||name!=='LastName'&&p.nillable!==true)throw Error('salesforce_contact_field_unavailable');
  }
  return {provider,verified:true,uniqueExternalId:true};
 }
 throw Error('unsupported_crm_provider');
}
function nameParts(value){
 const parts=String(value||'').trim().split(/\s+/).filter(Boolean);
 if(!parts.length)return {first:'',last:''};
 if(parts.length===1)return {first:parts[0],last:parts[0]};
 return {first:parts.slice(0,-1).join(' '),last:parts.at(-1)};
}
function mappedLead(provider,config,lead,erased){
 if(erased){
  const props=provider==='hubspot'?{ar3d_lead_id:lead.id,ar3d_erased:'true'}:
   {AR3D_Lead_Id__c:lead.id,AR3D_Erased__c:true};
  // Keep the external tombstone keyed by the stable AR3D ID, but actively
  // clear every field this connector was authorized to send. A tombstone
  // alone would leave the previously synchronized PII in the provider CRM.
  for(const field of config.fields){
   if(field==='name'){
    if(provider==='hubspot'){props.firstname='';props.lastname=''}
    // Salesforce Contact.LastName is mandatory; use a non-PII tombstone.
    else{props.FirstName=null;props.LastName='Erased contact'}
   }else{
    const target=providerFieldMap[provider][field][0];
    props[target]=provider==='salesforce'?null:'';
   }
  }
  return props;
 }
 const props=provider==='hubspot'?{ar3d_lead_id:lead.id,ar3d_erased:'false'}:{AR3D_Lead_Id__c:lead.id,AR3D_Erased__c:false};
 for(const field of config.fields){
  if(field==='name'){
   const parts=nameParts(lead.name);
   if(provider==='hubspot'){props.firstname=parts.first;props.lastname=parts.last}
   else {props.FirstName=parts.first;props.LastName=parts.last}
  }else if(field==='mobile'){
   props[provider==='hubspot'?'phone':'MobilePhone']=lead.mobile_e164;
  }else{
   const target=providerFieldMap[provider][field][0];
   const value=({
    interestStatus:lead.interest_status,consentStatus:lead.consent_status,dndStatus:lead.dnd_status,
    preferredLocation:lead.preferred_location,budgetMinInr:lead.budget_min_inr,budgetMaxInr:lead.budget_max_inr
   })[field];
   if(value!==null&&value!==undefined)props[target]=value;
  }
 }
 return props;
}
function upsertTarget(provider,config,lead,erased){
 if(provider==='hubspot')return {url:'https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert',method:'POST',
  body:{inputs:[{id:lead.id,idProperty:'ar3d_lead_id',properties:mappedLead(provider,config,lead,erased)}]}};
 if(provider==='salesforce')return {url:config.instanceUrl+'/services/data/v60.0/sobjects/Contact/AR3D_Lead_Id__c/'+encodeURIComponent(lead.id),method:'PATCH',
  body:mappedLead(provider,config,lead,erased)};
 throw Error('unsupported_crm_provider');
}
async function connectorRow(control,tenantId){
 return control.prepare('SELECT * FROM external_crm_connectors WHERE tenant_id=?').bind(tenantId).first();
}
// Fence asynchronous provider results to the exact encrypted configuration.
// The CRM-side generation changes whenever operator intent changes.
const connectorGuard="tenant_id=? AND provider=? AND settings_json=? AND credential_ciphertext=? AND state=? AND test_state=? AND tested_at IS ? AND updated_at=? AND updated_by=?";
const connectorArgs=r=>[r.tenant_id,r.provider,r.settings_json,r.credential_ciphertext,r.state,r.test_state,r.tested_at,r.updated_at,r.updated_by];
const sameConnector=(a,b)=>!!a&&!!b&&connectorArgs(a).every((v,i)=>v===connectorArgs(b)[i]);
const markerRow=(db,tenantId)=>db.prepare('SELECT enabled,config_version FROM external_crm_sync_settings WHERE tenant_id=?').bind(tenantId).first();
const advanceMarker=(db,tenantId,enabled,at)=>db.prepare("INSERT INTO external_crm_sync_settings(tenant_id,enabled,config_version,updated_at) VALUES(?,?,1,?) ON CONFLICT(tenant_id) DO UPDATE SET enabled=excluded.enabled,config_version=config_version+1,updated_at=excluded.updated_at RETURNING enabled,config_version").bind(tenantId,enabled,at).first();
const sameMarker=(a,b)=>!!a&&!!b&&a.enabled===b.enabled&&a.config_version===b.config_version;
const pauseMarker=(db,tenantId,marker,at)=>db.prepare('UPDATE external_crm_sync_settings SET enabled=0,config_version=config_version+1,updated_at=? WHERE tenant_id=? AND config_version=?').bind(at,tenantId,marker.config_version).run();
const viewConnector=r=>r?{provider:r.provider,state:r.state,testState:r.test_state,testedAt:r.tested_at,lastSuccessAt:r.last_success_at,lastErrorCode:r.last_error_code,fields:JSON.parse(r.settings_json).fields,configured:true}:null;
async function audit(control,tenantId,user,action,provider,at){
 await control.prepare('INSERT INTO tenant_audit_events(id,tenant_id,actor,action,target_id,detail_json,created_at) VALUES(?,?,?,?,?,?,?)')
  .bind(crypto.randomUUID(),tenantId,'human:'+user.id,'crm_connector.'+action,tenantId,JSON.stringify({provider}),at).run();
}
async function sharedTenant(control,tenantId){
 return control.prepare("SELECT id,status,storage_mode FROM tenants WHERE id=? AND status IN('active','trial')").bind(tenantId).first();
}
export async function handleExternalCrmConnectorRequest(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 const url=new URL(req.url);if(url.pathname!==BASE)return null;
 if(!['GET','POST'].includes(req.method))return error('method_not_allowed',405);
 let data=null,tenantId;
 try{
  if(req.method==='GET'){
   if([...url.searchParams].length!==1||!url.searchParams.has('tenantId'))return error('invalid_crm_connector_scope');
   tenantId=url.searchParams.get('tenantId');
  }else{
   if(url.search||!mutationOriginAllowed(req))return error('same_origin_required',403);
   data=await readBody(req);tenantId=data.tenantId;
  }
 }catch(e){return error(e.message==='same_origin_required'?'same_origin_required':'invalid_crm_connector_request',e.message==='same_origin_required'?403:400)}
 if(!uuid(tenantId)||!user?.id)return error('forbidden',403);
 try{
  const denied=await industryEditorDenied(env.CONTROL_DB,user,tenantId,{write:req.method==='POST',now});
  if(denied)return error(denied.code,denied.status);
  const tenant=await sharedTenant(env.CONTROL_DB,tenantId);
  if(!tenant)return error('tenant_unavailable',404);
  if(tenant.storage_mode!=='shared')return error('shared_crm_connector_required',409);
  const control=env.CONTROL_DB,crm=env.CRM_DB,at=iso(now);
  if(req.method==='GET'){
   const [row,counts]=await Promise.all([
    connectorRow(control,tenantId),
    crm.prepare('SELECT state,COUNT(*) AS count FROM external_crm_outbox WHERE tenant_id=? GROUP BY state').bind(tenantId).all()
   ]);
   return json({connector:viewConnector(row),outbox:Object.fromEntries((counts.results||[]).map(x=>[x.state,x.count])),dataBoundary:{leadFieldsOnly:true,transcripts:false,recordings:false,consentEvidence:false,privateFinancialRecords:false}});
  }
  if(!data||typeof data.action!=='string')return error('invalid_crm_connector_action');
  if(data.action==='configure'){
   if(!exact(data,['tenantId','action','provider','accessToken','fields','instanceUrl','confirmDataTransfer'])||
    !['hubspot','salesforce'].includes(data.provider)||data.confirmDataTransfer!==true||!clean(data.accessToken,24,4096))
    return error('invalid_crm_connector_configuration');
   const cfg=settings(data.provider,data.fields,data.instanceUrl);
   const existing=await connectorRow(control,tenantId);
   if(existing){
    const previous=JSON.parse(existing.settings_json);
    if(existing.provider!==data.provider||JSON.stringify(previous.fields)!==JSON.stringify(cfg.fields)||
     data.provider==='salesforce'&&previous.instanceUrl!==cfg.instanceUrl)
     return error('crm_connector_field_changes_require_external_cleanup',409);
   }
   const cipher=await encryptToken(env,tenantId,data.accessToken);
   // Disable the CRM-side trigger before rotating provider credentials.
   await advanceMarker(crm,tenantId,0,at);
   await control.batch([
    control.prepare("INSERT INTO external_crm_connectors(tenant_id,provider,state,settings_json,credential_ciphertext,test_state,tested_at,last_success_at,last_error_code,created_by,updated_by,created_at,updated_at) VALUES(?,?,'configured',?,?,'pending',NULL,NULL,NULL,?,?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET provider=excluded.provider,state='configured',settings_json=excluded.settings_json,credential_ciphertext=excluded.credential_ciphertext,test_state='pending',tested_at=NULL,last_success_at=NULL,last_error_code=NULL,updated_by=excluded.updated_by,updated_at=excluded.updated_at")
     .bind(tenantId,data.provider,JSON.stringify(cfg),cipher,user.id,user.id,at,at),
    control.prepare("INSERT INTO tenant_audit_events(id,tenant_id,actor,action,target_id,detail_json,created_at) VALUES(?,?,?,'crm_connector.configured',?,?,?)")
     .bind(crypto.randomUUID(),tenantId,'human:'+user.id,tenantId,JSON.stringify({provider:data.provider,fields:cfg.fields}),at)
   ]);
   return json({configured:true,connector:{provider:data.provider,state:'configured',testState:'pending',fields:cfg.fields,configured:true}},201);
  }
  if(data.action==='test'){
   if(!exact(data,['tenantId','action']))return error('invalid_crm_connector_action');
   const row=await connectorRow(control,tenantId);if(!row)return error('crm_connector_not_configured',404);
   const marker=await advanceMarker(crm,tenantId,0,at);
   const started=await control.prepare("UPDATE external_crm_connectors SET state='configured',test_state='pending',tested_at=NULL,last_error_code=NULL,updated_by=?,updated_at=? WHERE "+connectorGuard)
    .bind(user.id,at,...connectorArgs(row)).run();
   if(started.meta?.changes!==1)return error('crm_connector_test_race',409);
   const testing={...row,state:'configured',test_state:'pending',tested_at:null,updated_by:user.id,updated_at:at};
   let result=null,code=null;
   try{
    const cfg=JSON.parse(row.settings_json),token=await decryptToken(env,tenantId,row.credential_ciphertext);
    if(!sameMarker(marker,await markerRow(crm,tenantId)))return error('crm_connector_test_race',409);
    result=await testProvider(row.provider,cfg,token,fetcher);
   }catch(e){code=/^[a-z0-9_]{1,80}$/.test(e.message)?e.message:'crm_provider_test_failed'}
   // Never mark rotated credentials verified (or failed) based on an old response.
   if(!sameMarker(marker,await markerRow(crm,tenantId)))return error('crm_connector_test_race',409);
   const updated=await control.prepare("UPDATE external_crm_connectors SET state=?,test_state=?,tested_at=?,last_error_code=?,updated_by=?,updated_at=? WHERE "+connectorGuard)
    .bind(code?'needs_attention':'configured',code?'failed':'verified',code?null:at,code,user.id,at,...connectorArgs(testing)).run();
   if(updated.meta?.changes!==1||!sameMarker(marker,await markerRow(crm,tenantId)))return error('crm_connector_test_race',409);
   await audit(control,tenantId,user,code?'test_failed':'tested',row.provider,at);
   if(code)return error(code,502);
   return json({tested:true,provider:row.provider,verified:result.verified,uniqueExternalId:result.uniqueExternalId});
  }
  if(data.action==='enable'){
   if(!exact(data,['tenantId','action','confirmDataTransfer'])||data.confirmDataTransfer!==true)return error('explicit_data_transfer_confirmation_required');
   const row=await connectorRow(control,tenantId);
   if(!row||row.test_state!=='verified'||!row.tested_at||Date.parse(row.tested_at)<now-86400000)
    return error('verified_recent_crm_connection_test_required',409);
   const marker=await advanceMarker(crm,tenantId,1,at);
   const updated=await control.prepare("UPDATE external_crm_connectors SET state='enabled',updated_by=?,updated_at=? WHERE "+connectorGuard+" AND tested_at>=?")
    .bind(user.id,at,...connectorArgs(row),iso(now-86400000)).run();
   if(updated.meta?.changes!==1||!sameMarker(marker,await markerRow(crm,tenantId))){
    await pauseMarker(crm,tenantId,marker,at);
    return error('crm_connector_enable_race',409);
   }
   const recovered=await recoverErasureOutbox(crm,tenantId,now);
   await audit(control,tenantId,user,'enabled',row.provider,at);
   return json({enabled:true,erasureRecoveryQueued:Number(recovered.meta?.changes)||0,connector:viewConnector({...row,state:'enabled'})});
  }
  if(data.action==='recover-erasure'){
   if(!exact(data,['tenantId','action','confirmCleanup'])||data.confirmCleanup!==true)return error('explicit_erasure_cleanup_confirmation_required');
   const row=await connectorRow(control,tenantId);
   if(!row||row.state!=='enabled'||row.test_state!=='verified')return error('enabled_verified_crm_connector_required',409);
   const result=await recoverErasureOutbox(crm,tenantId,now);
   await audit(control,tenantId,user,'erasure_recovery_queued',row.provider,at);
   return json({queued:Number(result.meta?.changes)||0,limit:50});
  }
  if(data.action==='backfill'){
   if(!exact(data,['tenantId','action','confirmDataTransfer','limit'])||data.confirmDataTransfer!==true||
    !Number.isSafeInteger(data.limit)||data.limit<1||data.limit>50)return error('explicit_bounded_backfill_confirmation_required');
   const row=await connectorRow(control,tenantId);
   if(!row||row.state!=='enabled'||row.test_state!=='verified')return error('enabled_verified_crm_connector_required',409);
   const result=await crm.prepare("INSERT INTO external_crm_outbox(tenant_id,id,lead_id,event_type,source_updated_at,state,attempts,due_ms,created_at) SELECT l.tenant_id,lower(hex(randomblob(16))),l.id,'lead.upsert',l.updated_at,'pending',0,?,? FROM leads l WHERE l.tenant_id=? AND NOT EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id AND e.lead_id=l.id) AND NOT EXISTS(SELECT 1 FROM external_crm_outbox o WHERE o.tenant_id=l.tenant_id AND o.lead_id=l.id AND o.event_type='lead.upsert' AND o.source_updated_at=l.updated_at AND o.state NOT IN('failed','suppressed')) ORDER BY l.updated_at,l.id LIMIT ? ON CONFLICT(tenant_id,lead_id,event_type,source_updated_at) DO UPDATE SET state='pending',attempts=0,due_ms=excluded.due_ms,last_http_status=NULL,last_error_code=NULL,delivered_at=NULL WHERE external_crm_outbox.state IN('failed','suppressed')")
    .bind(now,at,tenantId,data.limit).run();
   await audit(control,tenantId,user,'backfill_queued',row.provider,at);
   return json({queued:Number(result.meta?.changes)||0,limit:data.limit,notice:'Backfill contains only the explicitly selected CRM fields. It does not place calls.'});
  }
  if(data.action==='disable'){
   if(!exact(data,['tenantId','action']))return error('invalid_crm_connector_action');
   const row=await connectorRow(control,tenantId);
   await crm.prepare('UPDATE external_crm_sync_settings SET enabled=0,config_version=config_version+1,updated_at=? WHERE tenant_id=?').bind(at,tenantId).run();
   if(row)await control.prepare("UPDATE external_crm_connectors SET state='disabled',updated_by=?,updated_at=? WHERE tenant_id=?").bind(user.id,at,tenantId).run();
   if(row)await audit(control,tenantId,user,'disabled',row.provider,at);
   return json({disabled:true});
  }
  return error('invalid_crm_connector_action');
 }catch(e){
  const code=String(e?.message||'');
  if(code.startsWith('invalid_')||code.endsWith('_required')||code.includes('unavailable'))return error(code,code.includes('unavailable')?503:400);
  console.error('External CRM connector request unavailable',String(e?.name||'error'));
  return error('crm_connector_unavailable',503);
 }
}
// Receipts created while a previously configured connector was paused must
// not be lost. Only requeue known prior exports/erasure attempts, never live
// customer fields. A disabled connector sends nothing until explicitly enabled.
async function recoverErasureOutbox(db,tenantId,now){
 return db.prepare("INSERT INTO external_crm_outbox(tenant_id,id,lead_id,event_type,source_updated_at,state,attempts,due_ms,created_at) SELECT e.tenant_id,lower(hex(randomblob(16))),e.lead_id,'lead.erased',e.erased_at,'pending',0,?,? FROM customer_erasure_receipts e WHERE e.tenant_id=? AND EXISTS(SELECT 1 FROM external_crm_outbox p WHERE p.tenant_id=e.tenant_id AND p.lead_id=e.lead_id AND (p.event_type='lead.erased' OR p.state='delivered' OR p.attempts>0 OR p.state='sending')) AND NOT EXISTS(SELECT 1 FROM external_crm_outbox o WHERE o.tenant_id=e.tenant_id AND o.lead_id=e.lead_id AND o.event_type='lead.erased' AND o.source_updated_at=e.erased_at AND o.state IN('pending','retry','sending','delivered')) ORDER BY e.erased_at,e.lead_id LIMIT 50 ON CONFLICT(tenant_id,lead_id,event_type,source_updated_at) DO UPDATE SET state='pending',attempts=0,due_ms=excluded.due_ms,lease_id=NULL,lease_until=NULL,last_http_status=NULL,last_error_code=NULL,delivered_at=NULL WHERE external_crm_outbox.state IN('failed','suppressed')").bind(now,iso(now),tenantId).run();
}
async function markOutbox(db,event,state,{now,status=null,code=null,due=null}={}){
 await db.prepare('UPDATE external_crm_outbox SET state=?,attempts=attempts+1,due_ms=COALESCE(?,due_ms),lease_id=NULL,lease_until=NULL,last_http_status=?,last_error_code=?,delivered_at=? WHERE tenant_id=? AND id=? AND lease_id=?')
  .bind(state,due,status,code,state==='delivered'?iso(now):null,event.tenant_id,event.id,event.lease_id).run();
}
function retryDelay(attempt){return Math.min(6*60*60*1000,60000*2**Math.min(attempt,8))}
async function sendLead(provider,cfg,token,lead,erased,fetcher){
 if(!erased&&cfg.fields.includes('name')&&!clean(lead.name,1,120))throw Object.assign(Error('crm_lead_name_missing'),{status:422});
 const target=upsertTarget(provider,cfg,lead,erased);
 const response=await requestWithTimeout(fetcher,target.url,token,{method:target.method,body:target.body,timeoutMs:7000});
 if(response.status===401||response.status===403)throw Object.assign(Error('crm_provider_auth_rejected'),{status:response.status});
 if(response.status===429||response.status===408||response.status>=500)throw Object.assign(Error('crm_provider_retryable'),{status:response.status,retryable:true});
 if(response.redirected||response.status>=300&&response.status<400)throw Object.assign(Error('crm_provider_redirect_rejected'),{status:response.status});
 if(!response.ok)throw Object.assign(Error('crm_provider_rejected'),{status:response.status});
 if(provider==='hubspot'){
  const data=await readJson(response);
  if(!Array.isArray(data.results)||data.results.length!==1||!data.results[0]?.id)throw Object.assign(Error('crm_provider_response_invalid'),{status:response.status});
 }
 return {status:response.status};
}
async function releaseUnsent(db,event,now){
 await db.prepare("UPDATE external_crm_outbox SET state='pending',due_ms=?,lease_id=NULL,lease_until=NULL,last_error_code='crm_connector_changed' WHERE tenant_id=? AND id=? AND lease_id=? AND state='sending'")
  .bind(now+1000,event.tenant_id,event.id,event.lease_id).run();
 return {processed:1,retried:1};
}
async function processExternalCrmEvent(env,{now,fetcher}){
 const started=Date.now(),clock=()=>now+Math.max(0,Date.now()-started);
 const db=env.CRM_DB,lease=crypto.randomUUID(),due=await db.prepare("SELECT e.tenant_id,e.id FROM external_crm_outbox e WHERE ((e.state IN('pending','retry') AND e.due_ms<=?) OR (e.state='sending' AND e.lease_until<=?)) AND NOT EXISTS(SELECT 1 FROM external_crm_outbox a WHERE a.tenant_id=e.tenant_id AND a.lead_id=e.lead_id AND a.id<>e.id AND a.state='sending' AND a.lease_until>?) ORDER BY CASE WHEN e.event_type='lead.erased' THEN 0 ELSE 1 END,e.due_ms,e.tenant_id,e.id LIMIT 1").bind(now,now,now).first();
 if(!due)return {processed:0};
 // Serialize the same lead across concurrent queue consumers. An erasure
 // must not be dispatched ahead of a still-running earlier upsert.
 const event=await db.prepare("UPDATE external_crm_outbox SET state='sending',lease_id=?,lease_until=? WHERE tenant_id=? AND id=? AND ((state IN('pending','retry') AND due_ms<=?) OR (state='sending' AND lease_until<=?)) AND NOT EXISTS(SELECT 1 FROM external_crm_outbox a WHERE a.tenant_id=external_crm_outbox.tenant_id AND a.lead_id=external_crm_outbox.lead_id AND a.id<>external_crm_outbox.id AND a.state='sending' AND a.lease_until>?) RETURNING *")
  .bind(lease,now+LEASE_MS,due.tenant_id,due.id,now,now,now).first();
 if(!event)return {processed:0};
 const control=env.CONTROL_DB,connector=await connectorRow(control,event.tenant_id),syncSettings=await markerRow(db,event.tenant_id);
 // Enable is a two-database operation: preserve a pending event during the
 // brief marker-first window instead of dropping it as suppressed.
 if(connector?.state==='configured'&&syncSettings?.enabled===1)return releaseUnsent(db,event,clock());
 if(!connector||connector.state!=='enabled'||connector.test_state!=='verified'||syncSettings?.enabled!==1){
  await markOutbox(db,event,'suppressed',{now,code:'connector_not_enabled'});
  return {processed:1,suppressed:1};
 }
 try{
  const cfg=JSON.parse(connector.settings_json),token=await decryptToken(env,event.tenant_id,connector.credential_ciphertext);
  // A pause, credential rotation, tenant suspension or expired lease must
  // invalidate a queued request before the external network operation.
  const current=await control.prepare("SELECT c.* FROM external_crm_connectors c JOIN tenants t ON t.id=c.tenant_id WHERE c.tenant_id=? AND t.status IN('active','trial') AND t.storage_mode='shared'")
   .bind(event.tenant_id).first();
  if(!current){
   await markOutbox(db,event,'suppressed',{now:clock(),code:'crm_tenant_unavailable'});
   return {processed:1,suppressed:1};
  }
  if(!sameConnector(connector,current))return releaseUnsent(db,event,clock());
  // Read the current fields, erasure evidence and exact marker/lease together.
  // Any erasure after this final check still waits for the in-flight upsert.
  const latest=await db.prepare("SELECT l.id AS live_id,l.name,l.mobile_e164,l.interest_status,l.consent_status,l.dnd_status,l.preferred_location,l.budget_min_inr,l.budget_max_inr,EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=o.tenant_id AND e.lead_id=o.lead_id) AS erased FROM external_crm_outbox o JOIN external_crm_sync_settings s ON s.tenant_id=o.tenant_id LEFT JOIN leads l ON l.tenant_id=o.tenant_id AND l.id=o.lead_id WHERE o.tenant_id=? AND o.id=? AND o.lease_id=? AND o.state='sending' AND o.lease_until>? AND s.enabled=1 AND s.config_version=?")
   .bind(event.tenant_id,event.id,event.lease_id,clock(),syncSettings.config_version).first();
  if(!latest||clock()>=event.lease_until)return releaseUnsent(db,event,clock());
  const erased=event.event_type==='lead.erased'||!latest.live_id||!!latest.erased;
  const lead=erased?{id:event.lead_id}:{...latest,id:latest.live_id};
  const sent=await sendLead(connector.provider,cfg,token,lead,erased,fetcher);
  await markOutbox(db,event,'delivered',{now,status:sent.status});
  if(sameMarker(syncSettings,await markerRow(db,event.tenant_id)))await control.prepare("UPDATE external_crm_connectors SET last_success_at=?,last_error_code=NULL WHERE "+connectorGuard)
   .bind(iso(clock()),...connectorArgs(connector)).run();
  return {processed:1,delivered:1,erased:erased?1:0};
 }catch(e){
  const status=Number.isInteger(e.status)?e.status:null,auth=e.message==='crm_provider_auth_rejected'||e.message==='crm_credential_unavailable'||e.message==='crm_credential_encryption_unavailable';
  if(e.message==='crm_lead_name_missing'){
   await markOutbox(db,event,'failed',{now,status,code:'crm_lead_name_missing'});
   return {processed:1,failed:1};
  }
  if(auth||status!==null&&status>=400&&status<500&&status!==408&&status!==429){
   const code=/^[a-z0-9_]{1,80}$/.test(e.message)?e.message:'crm_provider_rejected';
   // An old in-flight request cannot pause a newer tested connector.
   const currentMarker=await markerRow(db,event.tenant_id);
   const changed=sameMarker(syncSettings,currentMarker)?await control.prepare("UPDATE external_crm_connectors SET state='needs_attention',test_state='failed',last_error_code=?,updated_at=? WHERE "+connectorGuard)
    .bind(code,iso(clock()),...connectorArgs(connector)).run():null;
   if(changed?.meta?.changes!==1){
    const retry=event.attempts+1<MAX_ATTEMPTS;
    await markOutbox(db,event,retry?'retry':'failed',{now:clock(),status,code:'crm_connector_changed',due:retry?clock()+retryDelay(event.attempts+1):null});
    return retry?{processed:1,retried:1}:{processed:1,failed:1};
   }
   await pauseMarker(db,event.tenant_id,syncSettings,iso(clock()));
   await markOutbox(db,event,'failed',{now,status,code});
   return {processed:1,failed:1,authRequired:auth};
  }
  const retryable=e.retryable===true||e.message==='crm_provider_timeout'||e.name==='AbortError'||!status;
  const attempts=event.attempts+1;
  if(retryable&&attempts<MAX_ATTEMPTS){
   await markOutbox(db,event,'retry',{now,status,code:e.message==='crm_provider_timeout'?'crm_provider_timeout':'crm_provider_retryable',due:now+retryDelay(attempts)});
   return {processed:1,retried:1};
  }
  await markOutbox(db,event,'failed',{now,status,code:/^[a-z0-9_]{1,80}$/.test(e.message)?e.message:'crm_provider_failed'});
  return {processed:1,failed:1};
 }
}
export {defaultFields as EXTERNAL_CRM_DEFAULT_FIELDS,allowedFields as EXTERNAL_CRM_ALLOWED_FIELDS};

export async function runExternalCrmSync(env,{now=Date.now(),fetcher=fetch,limit=1}={}){
 if(!Number.isSafeInteger(now)||now<0||!Number.isInteger(limit)||limit<1||limit>3)return {processed:0};
 const totals={processed:0,delivered:0,retried:0,failed:0,suppressed:0,erased:0,authRequired:false};
 for(let i=0;i<limit;i++){
  const result=await processExternalCrmEvent(env,{now:now+i,fetcher});
  if(!result.processed)break;
  totals.processed+=result.processed;
  for(const key of ['delivered','retried','failed','suppressed','erased'])totals[key]+=result[key]||0;
  totals.authRequired=totals.authRequired||result.authRequired===true;
 }
 return totals;
}
