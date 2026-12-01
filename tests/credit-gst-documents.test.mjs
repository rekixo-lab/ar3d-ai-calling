import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {verifyIrpEvidence} from '../src/credit-gst-irp.mjs';
import {fixture,tid,admin,client,now,at} from './helpers/calling-fixture.mjs';
import {handleCreditGstDocuments,gstFiscalDate} from '../src/credit-gst-documents.mjs';
const base='https://app.example.invalid/v1/human/credits/gst-documents';
const purchase='11111111-2222-4333-8444-555555555555',first='11111111-2222-4333-8444-555555555556',voucher='11111111-2222-4333-8444-555555555557',invoice='11111111-2222-4333-8444-555555555558';
function gstin(prefix){
 const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';let sum=0;
 for(let i=0;i<prefix.length;i++){const n=alphabet.indexOf(prefix[i])*(i%2?2:1);sum+=Math.floor(n/36)+n%36}
 return prefix+alphabet[(36-sum%36)%36];
}
test('numbered GST register reserves unique immutable numbers, releases only signed originals, and links advance vouchers',async()=>{
 const f=fixture();try{
 const stamp=new Date(now+1000).toISOString(),gst=gstin('22ABCDE1234F1Z'),actor={...client,token_hash:'d'.repeat(64)};
 f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(actor.token_hash,actor.id,at,now+86400000);
 f.c.db.prepare('INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) VALUES(?,?,?,?,?,?,?,?)').run(purchase,tid,'SYNTHETIC-GST-REFERENCE',11800,6000,0,admin.id,at);
 const draft={tenantId:tid,id:purchase,documentKind:'receipt_voucher',supplierName:'Synthetic Supplier',supplierGstin:gst,supplierAddress:'Synthetic registered address',recipientName:'Synthetic Recipient',recipientGstin:'',recipientAddress:'Synthetic delivery address',placeOfSupplyCode:'22',sac:'9983',rateBps:1800,reviewConfirmed:true};
 const number=(id,kind='receipt_voucher',linkedVoucherId=null)=>({tenantId:tid,id,action:'number',draft:{...draft,documentKind:kind},description:'Synthetic reviewed calling service',supplyDate:kind==='tax_invoice'?gstFiscalDate(now).date:null,linkedVoucherId,reviewReference:'Synthetic accountant review',legalReviewConfirmed:true});
 const post=(d,user=admin,ts=now+1000,origin='https://app.example.invalid')=>handleCreditGstDocuments(new Request(base,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(d)}),f.env,user,{now:ts});
 const get=(user=admin,part='',id=null)=>handleCreditGstDocuments(new Request(base+part+'?'+new URLSearchParams({tenantId:tid,...(id?{id}:{})})),f.env,user,{now:now+1000});
 assert.equal((await post(number(first))).status,503);
 Object.assign(f.env,{AR3D_GST_DOCUMENTS_ENABLED:'true',AR3D_GST_SUPPLIER_GSTIN:gst,AR3D_GST_SUPPLIER_NAME:draft.supplierName,AR3D_GST_SUPPLIER_ADDRESS:draft.supplierAddress,AR3D_GST_DOCUMENT_SERIES:'AR',AR3D_GST_DOCUMENT_APPROVAL_REF:'Synthetic approval',AR3D_GST_DOCUMENT_APPROVAL_UNTIL:new Date(now+86400000).toISOString()});
 assert.equal((await post(number(first),actor)).status,403);
 assert.equal((await post(number(first),admin,now+1000,'https://evil.invalid')).status,403);
 const one=await post(number(first));assert.equal(one.status,201,await one.clone().text());assert.equal((await one.json()).document.documentNo,'AR/2627/000001');
 assert.equal((await post(number(first))).status,200);
 assert.equal((await get(actor,'/working-copy',first)).status,404);
 assert.equal((await get(actor,'/pdf',first)).status,404);
 const html=await get(admin,'/working-copy',first);assert.equal(html.status,200);assert.match(await html.text(),/NOT ISSUED/);
 assert.equal((await post({tenantId:tid,id:first,action:'void',reference:'Synthetic unused number',confirmed:true})).status,200);
 const two=await post(number(voucher));assert.equal(two.status,201,await two.clone().text());assert.equal((await two.json()).document.documentNo,'AR/2627/000002');
 const pdf=btoa('%PDF-1.4\n% synthetic fixture only, not a signed real invoice\n%%EOF');
 const issue=(id,reference='Synthetic issuance approval')=>({tenantId:tid,id,action:'issue',reference,signedPdfBase64:pdf,confirmed:true});
 assert.equal((await post({...issue(voucher),signedPdfBase64:btoa('not a PDF')})).status,400);
 assert.equal((await post(issue(voucher))).status,200);
 assert.equal((await post(issue(voucher))).status,200);
 assert.equal((await post(issue(voucher,'Changed approval reference'))).status,409);
 assert.equal((await post({tenantId:tid,id:voucher,action:'void',reference:'Synthetic prohibited void',confirmed:true})).status,409);
 const download=await get(actor,'/pdf',voucher);assert.equal(download.status,200);assert.equal(download.headers.get('Content-Type'),'application/pdf');assert.equal(await download.text(),atob(pdf));
 const list=await get(actor);assert.equal(list.status,200);assert.deepEqual((await list.json()).documents.map(x=>x.id),[voucher]);
 const three=await post(number(invoice,'tax_invoice',voucher));assert.equal(three.status,201,await three.clone().text());assert.equal((await three.json()).document.documentNo,'AR/2627/000003');
 assert.equal((await post(issue(invoice))).status,200);
 assert.throws(()=>f.c.db.prepare("UPDATE credit_gst_documents SET document_no='INVALID' WHERE id=?").run(invoice),/immutable GST document/);
 assert.throws(()=>f.c.db.prepare('DELETE FROM credit_gst_documents WHERE id=?').run(invoice),/immutable GST document history/);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_credit_purchases').get().n,1);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_ledger').get().n,1);
 assert.deepEqual(gstFiscalDate(Date.parse('2027-03-31T18:30:00Z')),{date:'2027-04-01',year:2027});
 }finally{f.close()}
});

test('IRP claim recovers ambiguous submission without duplicate, verifies signed invoice and QR before release',async()=>{
 const f=fixture();try{
 const supplier=gstin('22ABCDE1234F1Z'),buyer=gstin('22XYZAB1234C1Z');
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const key=publicKey.export({type:'spki',format:'der'}).toString('base64');
 const issuer='Synthetic IRP';
 const token=value=>{const a=Buffer.from(JSON.stringify({alg:'RS256',typ:'JWT'})).toString('base64url'),b=Buffer.from(JSON.stringify({iss:issuer,data:JSON.stringify(value)})).toString('base64url');return a+'.'+b+'.'+sign('RSA-SHA256',Buffer.from(a+'.'+b),privateKey).toString('base64url')};
 const irn='a'.repeat(64),ackNo='12345678901',ackDate='2026-11-30 12:00:00';
 let generated=0,saved,payload,logicalNow=now+1000,afterLookup=()=>{};
 const service={fetch:async req=>{
  const body=await req.json(),path=new URL(req.url).pathname;
  if(path==='/v1/lookup'){afterLookup();return Response.json(saved||{status:'not_found'})}
  assert.equal(path,'/v1/generate');generated++;payload=body.invoice;
  saved={status:'active',irn,ackNo,ackDate,signedInvoice:token({...payload,Irn:irn,AckNo:Number(ackNo),AckDt:ackDate}),signedQrCode:token({SellerGstin:supplier,BuyerGstin:buyer,DocNo:payload.DocDtls.No,DocTyp:'INV',DocDt:payload.DocDtls.Dt,TotInvVal:payload.ValDtls.TotInvVal,ItemCnt:1,MainHsnCode:payload.ItemList[0].HsnCd,Irn:irn})};
  throw Error('Synthetic lost response after submission');
 }};
 f.c.db.prepare('INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) VALUES(?,?,?,?,?,?,?,?)').run(purchase,tid,'SYNTHETIC-IRP-PAYMENT',11800,6000,0,admin.id,at);
 const draft={tenantId:tid,id:purchase,documentKind:'tax_invoice',supplierName:'Synthetic Supplier',supplierGstin:supplier,supplierAddress:'Synthetic registered address',recipientName:'Synthetic Recipient',recipientGstin:buyer,recipientAddress:'Synthetic delivery address',placeOfSupplyCode:'22',sac:'998311',rateBps:1800,reviewConfirmed:true};
 Object.assign(f.env,{AR3D_GST_DOCUMENTS_ENABLED:'true',AR3D_GST_SUPPLIER_GSTIN:supplier,AR3D_GST_SUPPLIER_NAME:draft.supplierName,AR3D_GST_SUPPLIER_ADDRESS:draft.supplierAddress,AR3D_GST_DOCUMENT_SERIES:'AR',AR3D_GST_DOCUMENT_APPROVAL_REF:'Synthetic approval',AR3D_GST_DOCUMENT_APPROVAL_UNTIL:new Date(now+86400000).toISOString(),AR3D_GST_IRP_ENABLED:'approved',AR3D_GST_IRP_PUBLIC_KEY_SPKI:key,AR3D_GST_IRP_ISSUER:issuer,AR3D_GST_IRP_APPROVAL_REF:'Synthetic IRP approval',AR3D_GST_IRP_APPROVAL_UNTIL:new Date(now+86400000).toISOString(),GST_IRP_SERVICE:service});
 const post=(d,user=admin)=>handleCreditGstDocuments(new Request(base,{method:'POST',headers:{Origin:'https://app.example.invalid','Content-Type':'application/json'},body:JSON.stringify(d)}),f.env,user,{now:logicalNow,clock:()=>logicalNow});
 const number={tenantId:tid,id:invoice,action:'number',draft,description:'Synthetic reviewed calling service',supplyDate:gstFiscalDate(now).date,linkedVoucherId:null,reviewReference:'Synthetic accountant review',legalReviewConfirmed:true,irpAddress:{sellerCity:'Raipur',sellerPin:'492001',buyerCity:'Raipur',buyerPin:'492001'}};
 const register={tenantId:tid,id:invoice,action:'register-irp',confirmed:true};
 const issue={tenantId:tid,id:invoice,action:'issue',reference:'Synthetic issuance review',signedPdfBase64:btoa('%PDF-1.4\n% synthetic fixture only\n%%EOF'),confirmed:true};
 const numbered=await post(number);assert.equal(numbered.status,201,await numbered.clone().text());
 assert.equal((await post(issue)).status,409);
 assert.equal((await post(register,client)).status,403);
 // A valid lookup may return after the supplier's document approval expired.
 // No new IRP generate request or posting claim is permitted in this case.
 const expiry=f.env.AR3D_GST_DOCUMENT_APPROVAL_UNTIL;
 f.env.AR3D_GST_DOCUMENT_APPROVAL_UNTIL=new Date(logicalNow+1000).toISOString();
 afterLookup=()=>{logicalNow+=1000};
 assert.equal((await post(register)).status,503);assert.equal(generated,0);
 assert.equal(f.c.db.prepare('SELECT state FROM credit_gst_irp_registrations WHERE document_id=?').get(invoice).state,'reserved');
 f.env.AR3D_GST_DOCUMENT_APPROVAL_UNTIL=expiry;afterLookup=()=>{};
 assert.equal((await post(register)).status,503);
 assert.equal(generated,1);
 assert.equal((await post({tenantId:tid,id:invoice,action:'void',reference:'Synthetic cancellation',confirmed:true})).status,409);
 const recovered=await post(register);assert.equal(recovered.status,200,await recovered.clone().text());assert.equal((await recovered.json()).irp.irn,irn);
 assert.equal(generated,1);
 const persisted=f.c.db.prepare('SELECT posted_at,registered_at FROM credit_gst_irp_registrations WHERE document_id=?').get(invoice);
 assert.ok(Date.parse(persisted.registered_at)>=Date.parse(persisted.posted_at));
 assert.equal(payload.ValDtls.TotInvVal,118);
 await assert.rejects(verifyIrpEvidence({...saved,signedQrCode:saved.signedQrCode.replace(/\.[^.]+$/,'.AAAA')},{key,issuer},payload));
 await assert.rejects(verifyIrpEvidence({...saved,signedInvoice:token({...payload,ValDtls:{...payload.ValDtls,OthChrg:1},Irn:irn,AckNo:Number(ackNo),AckDt:ackDate})},{key,issuer},payload));
 const html=await handleCreditGstDocuments(new Request(base+'/working-copy?'+new URLSearchParams({tenantId:tid,id:invoice})),f.env,admin,{now:now+1000});
 assert.equal(html.status,200);assert.match(await html.text(),/Verified IRP registration/);
 // A previously registered and cryptographically valid IRP response is not
 // authority to issue after either approval expires while lookup is pending.
 for(const name of ['AR3D_GST_DOCUMENT_APPROVAL_UNTIL','AR3D_GST_IRP_APPROVAL_UNTIL']){
  const expiry=f.env[name];f.env[name]=new Date(logicalNow+1000).toISOString();
  afterLookup=()=>{logicalNow+=1000};
  const denied=await post(issue);assert.ok([409,503].includes(denied.status),await denied.clone().text());
  assert.equal(f.c.db.prepare('SELECT state FROM credit_gst_documents WHERE id=?').get(invoice).state,'numbered');
  f.env[name]=expiry;afterLookup=()=>{};
 }
 const issued=await post(issue);assert.equal(issued.status,200,await issued.clone().text());assert.equal(generated,1);
 }finally{f.close()}
});
