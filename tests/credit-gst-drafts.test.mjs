import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,admin,client} from './helpers/calling-fixture.mjs';
import {inclusiveGst,handleCreditGstDraft} from '../src/credit-gst-drafts.mjs';
const id='12345678-1111-4111-8111-111111111111',other='99999999-9999-4999-8999-999999999999';
const url='https://app.example.invalid/v1/human/credits/gst-draft';
test('GST calculation uses integer paise and preserves the recorded gross',()=>{
 assert.deepEqual(inclusiveGst(11800,1800,'cgst_sgst'),{grossPaise:11800,taxablePaise:10000,taxPaise:1800,rateBps:1800,components:[{kind:'CGST',paise:900},{kind:'SGST',paise:900}]});
 assert.deepEqual(inclusiveGst(11800,1800,'igst').components,[{kind:'IGST',paise:1800}]);
 for(const gross of [1,9,117,119,1000000000]){
  const x=inclusiveGst(gross,1800,'cgst_utgst');
  assert.equal(x.taxablePaise+x.taxPaise,gross);assert.equal(x.components.reduce((a,b)=>a+b.paise,0),x.taxPaise);
 }
 for(const args of [[-1,1800,'igst'],[100,0,'igst'],[100,1800,'unknown']])assert.throws(()=>inclusiveGst(...args));
});
test('GST draft is MFA-only, tied to recorded purchase, read-only and explicitly unissued',async()=>{
 const f=fixture();try{
 const now=Date.now(),at=new Date(now).toISOString();
 f.c.db.prepare("UPDATE human_sessions SET created_at=?,expires_at=? WHERE user_id='admin'").run(at,now+3600000);
 const data={tenantId:tid,id,documentKind:'receipt_voucher',supplierName:'Synthetic Supplier',supplierGstin:'22ABCDE1234F1Z5',supplierAddress:'Synthetic address 1',recipientName:'Synthetic Recipient',recipientGstin:'22ABCDE1234F1Z6',recipientAddress:'Synthetic address 2',placeOfSupplyCode:'22',sac:'9983',rateBps:1800,reviewConfirmed:true};
 const req=(d=data,origin='https://app.example.invalid')=>new Request(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(d)});
 const run=(d=data,u=admin,origin)=>handleCreditGstDraft(req(d,origin),f.env,u,{now});
 assert.equal((await run(data,client)).status,403);
 assert.equal((await run(data,admin,'https://evil.invalid')).status,403);
 assert.equal((await run()).status,404);
 f.c.db.prepare("INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) VALUES(?,?,?,11800,30000,0,'admin',?)").run(id,tid,'REF-GST',at);
 const r=await run();assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
 const d=await r.json();assert.equal(d.documentIssued,false);assert.equal(d.registrationVerified,false);assert.equal(d.einvoiceGenerated,false);assert.equal(d.calculation.grossPaise,11800);assert.equal(d.calculation.taxablePaise,10000);assert.equal(d.taxMode,'cgst_sgst');assert.equal(d.purchase.receiptRef,'REF-GST');
 const inter=await run({...data,recipientGstin:'27ABCDE1234F1Z6',placeOfSupplyCode:'27'});assert.equal(inter.status,200);assert.equal((await inter.json()).taxMode,'igst');
 assert.equal((await run({...data,tenantId:other})).status,404);
 for(const bad of [{...data,reviewConfirmed:false},{...data,recipientGstin:'27ABCDE1234F1Z6'},{...data,rateBps:0},{...data,grossPaise:1}])assert.equal((await run(bad)).status,400);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) n FROM tenant_credit_purchases').get().n,1);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) n FROM tenant_minute_ledger').get().n,1);
 }finally{f.close()}
});
