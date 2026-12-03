import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectRuntimeBindings,readRuntimeInventory,renderRuntimeInventory} from '../scripts/production-runtime-inventory.mjs';
const credentials={account:'a'.repeat(32),token:'provider-secret-value',control:'control-private-id',crm:'crm-private-id'};
const now=Date.parse('2026-01-01');
const bindings=[
 {name:'CONTROL_DB',type:'d1',database_id:credentials.control},
 {name:'CRM_DB',type:'d1',id:credentials.crm},
 {name:'RECORDINGS',type:'r2_bucket',bucket_name:'ar3d-calling-recordings'},
 {name:'BEHAVIOR_TICKS',type:'queue',queue_name:'ar3d-calling-behavior'},
 {name:'PLIVO_AUTH_TOKEN',type:'plain_text',text:'do-not-print-credential'},
 {name:'SARVAM_API_KEY',type:'secret_text'},
 {name:'AR3D_NOTICE_ISSUER_KEYS_JSON_01',type:'secret_text'},
 {name:'AR3D_LIVE_HANDOFF_ENABLED',type:'plain_text',text:'approved'},
 {name:'AR3D_GST_IRP_APPROVAL_UNTIL',type:'plain_text',text:'2025-01-01'},
 {name:'AR3D_GST_DOCUMENT_APPROVAL_UNTIL',type:'secret_text'},
 {name:'UNKNOWN_PRIVATE_NAME',type:'plain_text',text:'unknown-secret-value'}
];
test('fixed inventory distinguishes matching bindings, unsafe secrets, expiry and missing configuration',()=>{
 const rows=inspectRuntimeBindings(bindings,credentials,now),status=Object.fromEntries(rows.map(r=>[r.name,r.status]));
 assert.equal(status.CONTROL_DB,'target matched');
 assert.equal(status.CRM_DB,'target matched');
 assert.equal(status.WHATSAPP_TICKS,'missing');
 assert.equal(Object.hasOwn(status,'CALLING_CONSENT_SERVICE'),false);
 assert.equal(Object.hasOwn(status,'CALLING_DND_SERVICE'),false);
 assert.equal(status.PLIVO_AUTH_TOKEN,'unsafe plaintext credential');
 assert.equal(status.SARVAM_API_KEY,'secret present; value unverified');
 assert.equal(status['AR3D_NOTICE_ISSUER_KEYS_JSON (or configured shards)'],'secret present; value unverified');
 assert.equal(status.AR3D_LIVE_HANDOFF_ENABLED,'configured');
 assert.equal(status.AR3D_GST_IRP_APPROVAL_UNTIL,'expired or invalid');
 assert.equal(status.AR3D_GST_DOCUMENT_APPROVAL_UNTIL,'secret present; value unverified');
 const report=renderRuntimeInventory(rows);
 for(const privateValue of ['do-not-print-credential','control-private-id','UNKNOWN_PRIVATE_NAME','unknown-secret-value','provider-secret-value'])assert.ok(!report.includes(privateValue));
});
test('reject duplicate bindings and mismatched database identity',()=>{
 assert.throws(()=>inspectRuntimeBindings([...bindings,bindings[0]],credentials,now),/settings_invalid/);
 const rows=inspectRuntimeBindings([{...bindings[0],id:'another-private-id'}],credentials,now);
 assert.equal(rows.find(r=>r.name==='CONTROL_DB').status,'target mismatch');
});
test('metadata request is fixed GET without redirects; errors never disclose provider payloads',async()=>{
 let calls=0;
 const rows=await readRuntimeInventory(credentials,{now,fetcher:async(url,options)=>{
  calls++;
  assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+credentials.account+'/workers/scripts/ar3d-ai-calling/settings');
  assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');
  assert.equal(options.headers.Authorization,'Bearer '+credentials.token);
  return Response.json({success:true,result:{bindings}});
 }});
 assert.equal(calls,1);assert.ok(rows.length>20);
 for(const fetcher of [
  async()=>Response.json({success:false,errors:[{message:'private-provider-error'}]}),
  async()=>Response.json({success:true,result:{bindings:[bindings[0],bindings[0]]}}),
  async()=>new Response('private-provider-error',{status:403}),
  async()=>{throw Error('private-provider-error')}
 ])await assert.rejects(()=>readRuntimeInventory(credentials,{fetcher}),e=>e.message.startsWith('Deployed Worker settings could not be verified')&&!e.message.includes('private-provider-error'));
});

test('active issuer shard metadata distinguishes missing, invalid and intentionally excluded shards without leaking values',()=>{
 const base='AR3D_NOTICE_ISSUER_KEYS_JSON',selector='AR3D_NOTICE_ISSUER_KEYS_ACTIVE_SHARDS';
 const read=(text,extras=[])=>Object.fromEntries(inspectRuntimeBindings([
  {name:base+'_01',type:'secret_text'},{name:selector,type:'plain_text',text},...extras
 ],credentials,now).map(r=>[r.name,r.status]));
 const active=read(JSON.stringify([base+'_01']),[{name:base+'_02',type:'plain_text',text:'excluded-secret-value'}]);
 assert.equal(active[selector],'configured; selected secret bindings present');
 assert.equal(active[base+' (or configured shards)'],'secret present; value unverified');
 const missing=read(JSON.stringify([base+'_02']));
 assert.equal(missing[selector],'selected issuer binding missing or invalid');
 assert.equal(missing[base+' (or configured shards)'],'unsafe or invalid issuer binding');
 for(const raw of ['not-json',JSON.stringify([base+'_01',base+'_01']),JSON.stringify(['UNKNOWN_PRIVATE_SELECTOR'])]){
  const rows=inspectRuntimeBindings([{name:selector,type:'plain_text',text:raw}],credentials,now);
  assert.equal(rows.find(r=>r.name===selector).status,'invalid active shard manifest');
  assert.ok(!renderRuntimeInventory(rows).includes('UNKNOWN_PRIVATE_SELECTOR'));
 }
});


test('production inventory explicitly detects the separate Sarvam Conversation key and semantic funding controls',()=>{
 const now=Date.parse('2026-01-01T00:00:00Z');
 const values=[
  {name:'SARVAM_CONVERSATION_API_KEY',type:'secret_text'},
  {name:'AR3D_SEMANTIC_FUNDING_APPROVAL_REFERENCE',type:'plain_text',text:'AR3D-INTERNAL-SEMANTIC-TEST-2026'},
  {name:'AR3D_SEMANTIC_DAILY_MAX',type:'plain_text',text:'10'},
  {name:'AR3D_SEMANTIC_FUNDING_APPROVAL_UNTIL',type:'plain_text',text:'2026-01-02T00:00:00Z'}
 ];
 const rows=inspectRuntimeBindings(values,credentials,now);
 const status=Object.fromEntries(rows.map(x=>[x.name,x.status]));
 assert.equal(status.SARVAM_CONVERSATION_API_KEY,'secret present; value unverified');
 assert.equal(status.AR3D_SEMANTIC_FUNDING_APPROVAL_REFERENCE,'present; value unverified');
 assert.equal(status.AR3D_SEMANTIC_DAILY_MAX,'present; value unverified');
 assert.equal(status.AR3D_SEMANTIC_FUNDING_APPROVAL_UNTIL,'future expiry; approval unverified');
 const missing=inspectRuntimeBindings([],credentials,now);
 assert.equal(missing.find(x=>x.name==='SARVAM_CONVERSATION_API_KEY').status,'missing');
});
