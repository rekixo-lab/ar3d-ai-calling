import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {privateNoticeWorker,privateGstWorker,noticeAuthorityRegistry,gstAuthorityConfig} from '../src/private-industry-authorities.mjs';
import {noticeIssuerRegistryConfigured,retrieveVerifiedIndustryNotice} from '../src/industry-notice-connectors.mjs';
import {privateDeploymentPlan,privateDeploymentSecrets} from '../scripts/prepare-private-worker-deploy.mjs';

const tenantId='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const scope={tenantId,leadId:'33333333-3333-4333-8333-333333333333',sessionId:'44444444-4444-4444-8444-444444444444',callUuid:'55555555-5555-4555-8555-555555555555',templateId:'finance_due_notice_v1',graphSha256:'a'.repeat(64),recipientReviewSha256:'b'.repeat(64),language:'en'};
const now=Date.UTC(2026,11,1,10),expiry=new Date(now+86400000).toISOString();
const recordKeyHex='c'.repeat(64),identityKeyHex='d'.repeat(64);
const row=(role,id=tenantId)=>({tenantId:id,keyHex:role==='record'?recordKeyHex:identityKeyHex,endpoint:'https://'+role+'.example.com/v1/check',token:'synthetic-'+role+'-unique-authority-credential',approvalRef:'provider-reviewed-contract',approvalUntil:expiry});
const roleEnv=role=>({NOTICE_AUTHORITIES_JSON:JSON.stringify([row(role)])});
const mainEnv={AR3D_NOTICE_ISSUER_KEYS_JSON:JSON.stringify([{tenantId,recordKeyHex,identityKeyHex}])};
const stamp=new Date(now-1000).toISOString();
const base={version:1,purpose:'finance_due_notice',source:'loan_servicing_system',scope};
const post=(url,body,origin=false)=>new Request(url,{method:'POST',headers:{'Content-Type':'application/json',...(origin?{Origin:'https://public.example.com'}:{})},body:JSON.stringify(body)});
test('private notice Workers use independent tenant credentials and validated proofs; only record gets business fields',async()=>{
 const requests=[];
 const record=privateNoticeWorker('record',{clock:()=>now,fetcher:async(url,init)=>{
  assert.equal(url,row('record').endpoint);assert.equal(init.headers.Authorization,'Bearer '+row('record').token);assert.equal(init.redirect,'manual');
  const d=JSON.parse(init.body);requests.push(d);
  return Response.json({scope:d.scope,purpose:d.purpose,source:d.source,approved:true,asOf:now-1000,recordRevision:1,fields:{customerName:'Fictional Customer',amountPaise:12500,dueDate:'2026-12-15'}});
 }});
 const identity=privateNoticeWorker('identity',{clock:()=>now,fetcher:async(url,init)=>{
  assert.equal(url,row('identity').endpoint);assert.equal(init.headers.Authorization,'Bearer '+row('identity').token);
  const d=JSON.parse(init.body);requests.push(d);
  assert.equal(Object.hasOwn(d,'fields'),false);
  assert.equal(Object.hasOwn(d,'recordSha256'),true);
  return Response.json({scope:d.scope,purpose:d.purpose,recordSha256:d.recordSha256,method:'authenticated_customer_portal',approved:true,authenticatedAt:now-2000,expiresAt:now+30000});
 }});
 const env={...mainEnv,INDUSTRY_NOTICE_RECORD_SERVICE:{fetch:r=>record.fetch(r,roleEnv('record'))},INDUSTRY_NOTICE_IDENTITY_SERVICE:{fetch:r=>identity.fetch(r,roleEnv('identity'))}};
 const result=await retrieveVerifiedIndustryNotice(env,{scope,assertCurrent:async()=>true,now,clock:()=>now});
 assert.equal(result.ok,true);assert.match(result.speech,/125/);assert.equal(requests.length,2);
 assert.equal(JSON.stringify(requests[1]).includes('Fictional Customer'),false);
});
test('unknown tenant, expired authority and invalid public ingress fail without an upstream lookup',async()=>{
 let calls=0;
 const relay=privateNoticeWorker('record',{clock:()=>now,fetcher:async()=>{calls++;throw Error('must not contact')}});
 const url='https://industry-record.internal/v1/approved-notice';
 const expired={NOTICE_AUTHORITIES_JSON:JSON.stringify([{...row('record'),approvalUntil:new Date(now-1).toISOString()}])};
 for(const response of [
  await relay.fetch(post(url,{...base,scope:{...scope,tenantId:other}}),roleEnv('record')),
  await relay.fetch(post(url,base),expired),
  await relay.fetch(post(url,base,true),roleEnv('record')),
  await relay.fetch(post('https://public.example.com/v1/approved-notice',base),roleEnv('record'))
 ])assert.notEqual(response.status,200);
 assert.equal(calls,0);
});
test('private registries support secret shards but reject duplicate tenants and cross-role key reuse',()=>{
 const next={...row('record',other),keyHex:'e'.repeat(64),token:'synthetic-independent-other-tenant-token'};
 assert.equal(noticeAuthorityRegistry({...roleEnv('record'),NOTICE_AUTHORITIES_JSON_01:JSON.stringify([next])}).size,2);
 assert.equal(noticeAuthorityRegistry({...roleEnv('record'),NOTICE_AUTHORITIES_JSON_01:JSON.stringify([row('record')])}),null);
 assert.equal(noticeIssuerRegistryConfigured(mainEnv),true);
 const second={tenantId:other,recordKeyHex:'e'.repeat(64),identityKeyHex:'f'.repeat(64)};
 assert.equal(noticeIssuerRegistryConfigured({...mainEnv,AR3D_NOTICE_ISSUER_KEYS_JSON_01:JSON.stringify([second])}),true);
 assert.equal(noticeIssuerRegistryConfigured({...mainEnv,AR3D_NOTICE_ISSUER_KEYS_JSON_01:JSON.stringify([{...second,identityKeyHex:recordKeyHex}])}),false);
});
const gstEnv={AUTHORITY_LOOKUP_URL:'https://gst.example.com/v1/lookup',AUTHORITY_GENERATE_URL:'https://gst.example.com/v1/generate',AUTHORITY_TOKEN:'synthetic-gst-provider-token-123456',AUTHORITY_APPROVAL_REF:'reviewed-gst-contract',AUTHORITY_APPROVAL_UNTIL:expiry,AUTHORITY_SUPPLIER_GSTIN:'22AAAAA0000A1Z5'};
const invoice={Version:'1.1',TranDtls:{TaxSch:'GST',SupTyp:'B2B',RegRev:'N',IgstOnIntra:'N'},DocDtls:{Typ:'INV',No:'AR3D-001',Dt:'01/12/2026'},SellerDtls:{Gstin:gstEnv.AUTHORITY_SUPPLIER_GSTIN},BuyerDtls:{Gstin:'27BBBBB1111B1Z5'},ItemList:[{IsServc:'Y',HsnCd:'998599'}],ValDtls:{TotInvVal:125}};
test('GST relay scopes lookup and generate to the approved supplier and never retries an uncertain create',async()=>{
 let calls=[];
 const worker=privateGstWorker({clock:()=>now,fetcher:async(url,init)=>{
  calls.push({url,body:JSON.parse(init.body)});
  assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');
  if(url===gstEnv.AUTHORITY_LOOKUP_URL)return Response.json({status:'not_found'});
  throw Error('synthetic timeout');
 }});
 const lookup={version:1,supplierGstin:gstEnv.AUTHORITY_SUPPLIER_GSTIN,document:invoice.DocDtls};
 assert.equal((await worker.fetch(post('https://gst-irp.internal/v1/lookup',lookup),gstEnv)).status,200);
 assert.equal((await worker.fetch(post('https://gst-irp.internal/v1/generate',{version:1,invoice}),gstEnv)).status,503);
 assert.equal(calls.length,2);
 assert.equal((await worker.fetch(post('https://gst-irp.internal/v1/generate',{version:1,invoice:{...invoice,SellerDtls:{Gstin:invoice.BuyerDtls.Gstin}}}),gstEnv)).status,403);
 assert.equal((await worker.fetch(post('https://gst-irp.internal/v1/lookup',{...lookup,document:{...lookup.document,Dt:'31/02/2026'}}),gstEnv)).status,403);
 assert.equal((await worker.fetch(post('https://gst-irp.internal/v1/generate',{version:1,invoice},true),gstEnv)).status,403);
 assert.equal(calls.length,2);
 assert.equal(gstAuthorityConfig({...gstEnv,AUTHORITY_GENERATE_URL:gstEnv.AUTHORITY_LOOKUP_URL}),null);
});
test('GST relay returns only normalized evidence shape and never treats not_found as successful generation',async()=>{
 const worker=privateGstWorker({clock:()=>now,fetcher:async()=>Response.json({status:'not_found'})});
 assert.equal((await worker.fetch(post('https://gst-irp.internal/v1/generate',{version:1,invoice}),gstEnv)).status,503);
 const expired={...gstEnv,AUTHORITY_APPROVAL_UNTIL:stamp};
 assert.equal((await worker.fetch(post('https://gst-irp.internal/v1/generate',{version:1,invoice}),expired)).status,503);
});
test('production deployment plan validates all selected credentials and isolated Worker configs before upload',()=>{
 const auth=role=>({AUTHORITY_URL:'https://'+role+'.example.com/v1/check',AUTHORITY_TOKEN:'synthetic-'+role+'-distinct-credential-123',AUTHORITY_APPROVAL_REF:'reviewed-provider-contract'});
 const env={AR3D_PRIVATE_CONSENT_SECRETS_JSON:JSON.stringify(auth('consent')),AR3D_PRIVATE_DND_SECRETS_JSON:JSON.stringify(auth('dnd')),
  AR3D_PRIVATE_NOTICE_RECORD_SECRETS_JSON:JSON.stringify(roleEnv('record')),AR3D_PRIVATE_NOTICE_IDENTITY_SECRETS_JSON:JSON.stringify(roleEnv('identity')),
  AR3D_PRIVATE_GST_IRP_SECRETS_JSON:JSON.stringify(gstEnv)};
 assert.deepEqual(privateDeploymentPlan('all',env,now).map(x=>x.kind),['consent','dnd','notice-record','notice-identity','gst-irp']);
 assert.throws(()=>privateDeploymentPlan('calling-authorities',{...env,AR3D_PRIVATE_DND_SECRETS_JSON:''},now),/credentials_missing:dnd/);
 assert.throws(()=>privateDeploymentPlan('calling-authorities',{...env,AR3D_PRIVATE_DND_SECRETS_JSON:env.AR3D_PRIVATE_CONSENT_SECRETS_JSON},now),/credential_reuse/);
 assert.throws(()=>privateDeploymentSecrets('gst-irp',JSON.stringify({...gstEnv,EXTRA:'ignored'}),now),/credentials_invalid/);
 assert.throws(()=>privateDeploymentPlan('unknown',env,now),/invalid_private_service_group/);
 const workflow=readFileSync('.github/workflows/deploy-private-authorities.yml','utf8');
 for(const text of ['workflow_dispatch:',"github.ref == 'refs/heads/main'","environment: production",'authority_reviewed','--secrets-file','prepare-private-worker-deploy.mjs','if: always()'])assert.ok(workflow.includes(text));
 for(const text of ['pull_request:','d1 execute','--temporary','AR3D_CONSENT_BINDING_READY=true'])assert.equal(workflow.includes(text),false);
});

test('new notice deployments pin active shards and ignore removed secrets preserved by the platform',()=>{
 const primary=roleEnv('record');
 const next={...row('record',other),keyHex:'e'.repeat(64),token:'synthetic-other-tenant-credential'};
 const prepared=privateDeploymentSecrets('notice-record',JSON.stringify(primary),now);
 assert.deepEqual(JSON.parse(prepared.NOTICE_AUTHORITIES_ACTIVE_SHARDS),['NOTICE_AUTHORITIES_JSON']);
 const preserved={...prepared,NOTICE_AUTHORITIES_JSON_01:JSON.stringify([next])};
 assert.equal(noticeAuthorityRegistry(preserved).size,1);
 assert.equal(noticeAuthorityRegistry(preserved).has(other),false);
 assert.equal(noticeAuthorityRegistry({...preserved,NOTICE_AUTHORITIES_ACTIVE_SHARDS:'["NOTICE_AUTHORITIES_JSON_02"]'}),null);
 const main={...mainEnv,AR3D_NOTICE_ISSUER_KEYS_JSON_01:JSON.stringify([{tenantId:other,recordKeyHex:recordKeyHex,identityKeyHex:'f'.repeat(64)}])};
 assert.equal(noticeIssuerRegistryConfigured(main),false);
 assert.equal(noticeIssuerRegistryConfigured({...main,AR3D_NOTICE_ISSUER_KEYS_ACTIVE_SHARDS:'["AR3D_NOTICE_ISSUER_KEYS_JSON"]'}),true);
});

test('partial private deployment also detects reuse of credentials in another configured group',()=>{
 const token='synthetic-shared-upstream-token-123456';
 const consent={AUTHORITY_URL:'https://consent.example.com/v1/check',AUTHORITY_TOKEN:token,AUTHORITY_APPROVAL_REF:'reviewed-provider-contract'};
 const dnd={AUTHORITY_URL:'https://dnd.example.com/v1/check',AUTHORITY_TOKEN:'synthetic-dnd-token-123456',AUTHORITY_APPROVAL_REF:'reviewed-provider-contract'};
 const env={AR3D_PRIVATE_CONSENT_SECRETS_JSON:JSON.stringify(consent),AR3D_PRIVATE_DND_SECRETS_JSON:JSON.stringify(dnd)};
 assert.equal(privateDeploymentPlan('calling-authorities',env,now).length,2);
 const reused={...env,AR3D_PRIVATE_GST_IRP_SECRETS_JSON:JSON.stringify({...gstEnv,AUTHORITY_TOKEN:token,AUTHORITY_APPROVAL_UNTIL:stamp})};
 assert.throws(()=>privateDeploymentPlan('calling-authorities',reused,now),/private_service_credential_reuse/);
 const current={...reused,AR3D_PRIVATE_GST_IRP_SECRETS_JSON:JSON.stringify({...gstEnv,AUTHORITY_TOKEN:token})};
 assert.throws(()=>privateDeploymentPlan('gst-irp',current,now),/private_service_credential_reuse/);
 // Missing or malformed inactive config is still independently pending; it
 // must not prevent commissioning an unrelated correctly configured group.
 assert.equal(privateDeploymentPlan('calling-authorities',{...env,AR3D_PRIVATE_GST_IRP_SECRETS_JSON:'not-configured'},now).length,2);
});
