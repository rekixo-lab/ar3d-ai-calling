// Read deployed settings only. Never disclose binding values, identifiers,
// unknown binding names, response bodies, or provider exception messages.
import {appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {getCredentials} from './main-cloudflare.mjs';
import {readBoundedBytes} from '../src/scripted-speech.mjs';
import {registryNames} from '../src/private-secret-registry.mjs';

const secretNames=['PLIVO_AUTH_ID','PLIVO_AUTH_TOKEN','SARVAM_API_KEY','SARVAM_CONVERSATION_API_KEY','MFA_ENCRYPTION_KEY','AR3D_RAZORPAY_KEY_SECRET','AR3D_RAZORPAY_WEBHOOK_SECRET'];
const switches={
 AR3D_PLIVO_CALLER_NUMBER:'+918065491333',
 AR3D_SCRIPTED_PILOT_ORIGIN:'https://aicalling.ar3dstudio.in',
 AR3D_PLIVO_RECORDING_AUTH:'confirmed',
 AR3D_SCRIPTED_CAMPAIGNS_ENABLED:'enabled',
 AR3D_CAMPAIGN_SARVAM_DISCLOSURE:'approved',
 AR3D_INDUSTRY_SCHOOL_DISPATCH_ENABLED:'enabled',
 AR3D_LIVE_HANDOFF_ENABLED:'approved',
 AR3D_RAZORPAY_LIVE_ENABLED:'true',
 AR3D_RAZORPAY_SUBSCRIPTIONS_ENABLED:'true',
 AR3D_RAZORPAY_REFUND_RECOVERY_ENABLED:'true',
 AR3D_GST_DOCUMENTS_ENABLED:'true',
 AR3D_GST_IRP_ENABLED:'approved'
};
const values=['AR3D_RAZORPAY_KEY_ID','AR3D_RAZORPAY_ACCOUNT_ID','AR3D_LIVE_HANDOFF_CARRIER_APPROVAL_REF','AR3D_SEMANTIC_FUNDING_APPROVAL_REFERENCE','AR3D_SEMANTIC_DAILY_MAX','AR3D_GST_IRP_PUBLIC_KEY_SPKI','AR3D_GST_IRP_ISSUER','AR3D_GST_IRP_APPROVAL_REF','AR3D_GST_SUPPLIER_GSTIN','AR3D_GST_SUPPLIER_NAME','AR3D_GST_SUPPLIER_ADDRESS','AR3D_GST_DOCUMENT_SERIES','AR3D_GST_DOCUMENT_APPROVAL_REF'];
const dates=['AR3D_SEMANTIC_FUNDING_APPROVAL_UNTIL','AR3D_GST_IRP_APPROVAL_UNTIL','AR3D_GST_DOCUMENT_APPROVAL_UNTIL'];
const services={
 CALLING_CONSENT_SERVICE:'ar3d-calling-consent',
 CALLING_DND_SERVICE:'ar3d-calling-dnd',
 INDUSTRY_NOTICE_RECORD_SERVICE:'ar3d-calling-notice-record',
 INDUSTRY_NOTICE_IDENTITY_SERVICE:'ar3d-calling-notice-identity',
 GST_IRP_SERVICE:'ar3d-calling-gst-irp'
};
const present=v=>typeof v==='string'&&v.trim().length>0;
const same=(a,b)=>present(a)&&present(b)&&a.toLowerCase()===b.toLowerCase();
export function inspectRuntimeBindings(bindings,credentials,now=Date.now()){
 if(!Array.isArray(bindings)||bindings.length>2000)throw Error('settings_invalid');
 const by=new Map();
 for(const b of bindings){
  if(!b||!present(b.name)||!present(b.type)||by.has(b.name))throw Error('settings_invalid');
  by.set(b.name,b);
 }
 const rows=[];
 const add=(name,status)=>rows.push({name,status});
 const check=(name,type,match)=>{
  const b=by.get(name);
  add(name,!b?'missing':b.type!==type?'wrong binding type':match(b)?'target matched':'target mismatch');
 };
 for(const [name,target] of [['CONTROL_DB',credentials.control],['CRM_DB',credentials.crm]])
  check(name,'d1',b=>same(b.database_id??b.id,target)&&(!b.database_id||!b.id||same(b.database_id,b.id)));
 check('RECORDINGS','r2_bucket',b=>b.bucket_name==='ar3d-calling-recordings');
 check('WHATSAPP_TICKS','queue',b=>b.queue_name==='ar3d-calling-whatsapp');
 check('BEHAVIOR_TICKS','queue',b=>b.queue_name==='ar3d-calling-behavior');
 for(const [name,target] of Object.entries(services))check(name,'service',b=>b.service===target&&(!b.environment||b.environment==='production')&&!b.entrypoint);
 for(const name of secretNames){
  const b=by.get(name);
  add(name,!b?'missing':b.type==='secret_text'?'secret present; value unverified':b.type==='plain_text'?'unsafe plaintext credential':'wrong binding type');
 }
 const issuerNames=registryNames('AR3D_NOTICE_ISSUER_KEYS_JSON');
 const active=by.get('AR3D_NOTICE_ISSUER_KEYS_ACTIVE_SHARDS');
 let selected=issuerNames,selectorStatus='not configured; all present shards are active',invalid=false,unverified=false;
 if(active){
  if(active.type==='secret_text'){selectorStatus='secret present; value unverified';unverified=true}
  else if(active.type!=='plain_text'){selectorStatus='wrong binding type';invalid=true}
  else try{
   if(typeof active.text!=='string'||Buffer.byteLength(active.text,'utf8')>5120)throw Error('invalid');
   const parsed=JSON.parse(active.text);
   if(!Array.isArray(parsed)||!parsed.length||parsed.length>issuerNames.length||new Set(parsed).size!==parsed.length||parsed.some(n=>!issuerNames.includes(n)))throw Error('invalid');
   selected=parsed;
   selectorStatus=selected.every(n=>by.get(n)?.type==='secret_text')?'configured; selected secret bindings present':'selected issuer binding missing or invalid';
   if(!selected.every(n=>by.get(n)?.type==='secret_text'))invalid=true;
  }catch{selectorStatus='invalid active shard manifest';invalid=true}
 }
 const issuer=selected.map(n=>by.get(n)).filter(Boolean);
 add('AR3D_NOTICE_ISSUER_KEYS_ACTIVE_SHARDS',selectorStatus);
 add('AR3D_NOTICE_ISSUER_KEYS_JSON (or configured shards)',invalid||issuer.some(b=>b.type!=='secret_text')?'unsafe or invalid issuer binding':!issuer.length?'missing':unverified?'secret present; value unverified':'secret present; value unverified');
 for(const [name,wanted] of Object.entries(switches)){
  const b=by.get(name);
  add(name,!b?'missing':b.type==='secret_text'?'secret present; value unverified':b.type!=='plain_text'?'wrong binding type':b.text===wanted?'configured':'not configured');
 }
 for(const name of values){
  const b=by.get(name);
  add(name,!b?'missing':b.type==='secret_text'?'secret present; value unverified':b.type!=='plain_text'?'wrong binding type':present(b.text)?'present; value unverified':'not configured');
 }
 for(const name of dates){
  const b=by.get(name),expiry=Date.parse(b?.text);
  add(name,!b?'missing':b.type==='secret_text'?'secret present; value unverified':b.type!=='plain_text'?'wrong binding type':Number.isFinite(expiry)&&expiry>now?'future expiry; approval unverified':'expired or invalid');
 }
 return rows;
}
export async function readRuntimeInventory(credentials,{fetcher=fetch,now=Date.now()}={}){
 try{
  if(!/^[a-f0-9]{32}$/i.test(credentials.account)||!present(credentials.token))throw Error('invalid_credentials');
  const response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+credentials.account+'/workers/scripts/ar3d-ai-calling/settings',{
   method:'GET',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+credentials.token,Accept:'application/json'}
  });
  if(!response.ok||response.redirected||!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('settings_unavailable');
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(response,1024*1024)));
  if(data.success!==true||!data.result)throw Error('settings_invalid');
  return inspectRuntimeBindings(data.result.bindings,credentials,now);
 }catch{throw Error('Deployed Worker settings could not be verified (check account, permissions and deployment).')}
}
export function renderRuntimeInventory(rows){
 return ['## Deployed production Worker configuration','',
  'Read-only metadata. No secret values, provider calls, customer data or changes. Presence does not establish valid credentials, consent, approval or live acceptance.','',
  '| Setting or binding | Status |','| --- | --- |',
  ...rows.map(r=>'| '+r.name+' | '+r.status+' |'),'',
  'WhatsApp and external CRM connections, tenant funding and staff permissions require separate dashboard review. No database records were inspected.',''
 ].join('\n');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  const credentials=getCredentials({...process.env,CONTROL_DB_ID:process.env.AR3D_MAIN_CONTROL_DB_ID,CRM_DB_ID:process.env.AR3D_MAIN_CRM_DB_ID});
  const rows=await readRuntimeInventory(credentials);
  const report=renderRuntimeInventory(rows);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n');
  console.log(report);
  if(rows.some(r=>['missing','wrong binding type','target mismatch','unsafe plaintext credential','unsafe or invalid issuer binding','selected issuer binding missing or invalid','invalid active shard manifest','not configured','expired or invalid'].includes(r.status)))process.exitCode=1;
 }catch{
  const msg='Deployed Worker settings could not be verified. Inspect Cloudflare read permissions and deployment.';
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'\n## Deployed production Worker configuration\n\n'+msg+'\n');
  console.error(msg);process.exitCode=1;
 }
}
