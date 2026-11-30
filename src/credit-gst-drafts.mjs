// Read-only GST review for a recorded credit purchase. No invoice number,
// issuance, tax registration validation, provider request or ledger mutation.
import {currentSuperAdminMfa,mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {readRecordedCreditPurchase} from './credit-receipts.mjs';
const BASE='/v1/human/credits/gst-draft';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const GSTIN=/^(?:0[1-9]|[12][0-9]|3[0-8])[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const STATE=/^(?:0[1-9]|[12][0-9]|3[0-8])$/;
const UT=new Set(['04','26','31','35','38']);
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const reply=(d,status=200)=>Response.json(d,{status,headers}),fail=(e,status=400)=>reply({error:e},status);
const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const clean=(v,min,max)=>typeof v==='string'&&v.length>=min&&v.length<=max&&v.trim()===v&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
// Price is inclusive of the operator-reviewed GST. Calculate in integer
// paise; round the aggregate once, then split an odd paisa deterministically.
export function inclusiveGst(gross,rateBps,mode){
 if(!Number.isSafeInteger(gross)||gross<1||gross>1000000000||!Number.isSafeInteger(rateBps)||rateBps<1||rateBps>10000||!['igst','cgst_sgst','cgst_utgst'].includes(mode))throw Error('invalid GST inputs');
 const denominator=10000+rateBps;
 const taxable=Math.floor((gross*10000+Math.floor(denominator/2))/denominator),tax=gross-taxable;
 const components=mode==='igst'?[{kind:'IGST',paise:tax}]:[{kind:'CGST',paise:Math.ceil(tax/2)},{kind:mode==='cgst_sgst'?'SGST':'UTGST',paise:Math.floor(tax/2)}];
 return {grossPaise:gross,taxablePaise:taxable,taxPaise:tax,rateBps,components};
}
export async function handleCreditGstDraft(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url);if(url.pathname!==BASE)return null;
 if(req.method!=='POST')return fail('method not allowed',405);
 if(url.search||!mutationOriginAllowed(req))return fail('same origin required',403);
 const db=env.CONTROL_DB;
 if(!db)return fail('GST review unavailable',503);
 if(user?.globalRole!=='super_admin'||!user.id||!(/^[a-f0-9]{64}$/.test(user.token_hash||'')))return fail('current Super Admin MFA required',403);
 try{
  if(!await currentSuperAdminMfa(db,user,now))return fail('current Super Admin MFA required',403);
  let d;
  try{
   if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return fail('invalid request');
   d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,4096)));
  }catch{return fail('invalid request')}
  if(!exact(d,['tenantId','id','documentKind','supplierName','supplierGstin','supplierAddress','recipientName','recipientGstin','recipientAddress','placeOfSupplyCode','sac','rateBps','reviewConfirmed'])||!UUID.test(d.tenantId||'')||!UUID.test(d.id||'')||!['tax_invoice','receipt_voucher'].includes(d.documentKind)||!clean(d.supplierName,2,120)||!GSTIN.test(d.supplierGstin||'')||!clean(d.supplierAddress,5,300)||!clean(d.recipientName,2,120)||!(d.recipientGstin===''||GSTIN.test(d.recipientGstin||''))||!clean(d.recipientAddress,5,300)||!STATE.test(d.placeOfSupplyCode||'')||typeof d.sac!=='string'||!/^(?:[0-9]{4}|[0-9]{6})$/.test(d.sac)||!Number.isSafeInteger(d.rateBps)||d.rateBps<1||d.rateBps>10000||d.reviewConfirmed!==true)return fail('invalid or unreviewed GST draft inputs');
  // Limited to domestic ordinary forward-charge supplies. The operator
  // explicitly confirms place of supply rather than inferring it from phone or IP.
  const supplierState=d.supplierGstin.slice(0,2);
  if(d.recipientGstin&&d.recipientGstin.slice(0,2)!==d.placeOfSupplyCode)return fail('recipient GSTIN and reviewed place of supply differ; use accountant review');
  const mode=supplierState!==d.placeOfSupplyCode?'igst':UT.has(supplierState)?'cgst_utgst':'cgst_sgst';
  const p=await readRecordedCreditPurchase(db,d.tenantId,d.id);
  if(!p)return fail('recorded payment not found',404);
  const calculation=inclusiveGst(p.paid_paise,d.rateBps,mode);
  return reply({kind:'gst_review_draft',documentKind:d.documentKind,documentIssued:false,registrationVerified:false,einvoiceGenerated:false,refundStatusVerified:false,reviewedAt:new Date(now).toISOString(),purchase:{id:p.id,tenantId:p.tenant_id,company:p.company,receiptRef:p.receipt_ref,purchasedSeconds:p.purchased_seconds,recordedAt:p.created_at},supplier:{name:d.supplierName,gstin:d.supplierGstin,address:d.supplierAddress},recipient:{name:d.recipientName,gstin:d.recipientGstin||null,address:d.recipientAddress},placeOfSupplyCode:d.placeOfSupplyCode,sac:d.sac,taxMode:mode,calculation,notice:'DRAFT ONLY — not a tax invoice or receipt voucher. Tax rate, registration, supply date, treatment of advances, rounding, IRN applicability and refunds require accountant review before issuance.'});
 }catch(e){console.error('GST review unavailable',String(e?.name||'error'));return fail('GST review unavailable',503)}
}
