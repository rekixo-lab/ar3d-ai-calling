// Number, print, and retain the authorized signed original for domestic regular
// forward-charge services. No IRP registration, e-signature, tax return or
// automatic document issuance. A numbered working copy is NOT an issued invoice.
import {currentSuperAdminMfa,requireMembership,mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {handleCreditGstDraft} from './credit-gst-drafts.mjs';
import {gstIrpConfig,validIrpAddress,buildGstIrpPayload,registerGstIrp,registeredGstIrp,readIrpRegistration} from './credit-gst-irp.mjs';
import qrcode from 'qrcode-generator';
const BASE='/v1/human/credits/gst-documents',UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const GSTIN=/^(?:0[1-9]|[12][0-9]|3[0-8])[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const MAX_PDF=524288;
const h={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'};
const json=(d,status=200)=>Response.json(d,{status,headers:h}),fail=(error,status=400)=>json({error},status);
const clean=(v,min,max)=>typeof v==='string'&&v.length>=min&&v.length<=max&&v.trim()===v&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const uid=x=>typeof x==='string'&&UUID.test(x);
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
const enc=new TextEncoder();
const gstinValid=s=>{
 if(typeof s!=='string'||!GSTIN.test(s))return false;
 const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';let sum=0;
 for(let i=0;i<14;i++){const n=alphabet.indexOf(s[i])*(i%2?2:1);sum+=Math.floor(n/36)+n%36}
 return s[14]===alphabet[(36-sum%36)%36];
};
const states=Object.freeze({'01':'Jammu and Kashmir','02':'Himachal Pradesh','03':'Punjab','04':'Chandigarh','05':'Uttarakhand','06':'Haryana','07':'Delhi','08':'Rajasthan','09':'Uttar Pradesh','10':'Bihar','11':'Sikkim','12':'Arunachal Pradesh','13':'Nagaland','14':'Manipur','15':'Mizoram','16':'Tripura','17':'Meghalaya','18':'Assam','19':'West Bengal','20':'Jharkhand','21':'Odisha','22':'Chhattisgarh','23':'Madhya Pradesh','24':'Gujarat','26':'Dadra and Nagar Haveli and Daman and Diu','27':'Maharashtra','29':'Karnataka','30':'Goa','31':'Lakshadweep','32':'Kerala','33':'Tamil Nadu','34':'Puducherry','35':'Andaman and Nicobar Islands','36':'Telangana','37':'Andhra Pradesh','38':'Ladakh'});
function approvedProfile(env,now){
 const gstin=env.AR3D_GST_SUPPLIER_GSTIN,name=env.AR3D_GST_SUPPLIER_NAME,address=env.AR3D_GST_SUPPLIER_ADDRESS,series=env.AR3D_GST_DOCUMENT_SERIES,approval=env.AR3D_GST_DOCUMENT_APPROVAL_REF,expires=Date.parse(env.AR3D_GST_DOCUMENT_APPROVAL_UNTIL||'');
 if(env.AR3D_GST_DOCUMENTS_ENABLED!=='true'||!gstinValid(gstin)||!states[gstin.slice(0,2)]||!clean(name,2,120)||!clean(address,5,300)||typeof series!=='string'||!/^[A-Z0-9]{2,4}$/.test(series)||!clean(approval,8,160)||!Number.isFinite(expires)||expires<=now)return null;
 return {gstin,name,address,series,approval};
}
const sameProfile=(a,b)=>!!a&&!!b&&a.gstin===b.gstin&&a.name===b.name&&a.address===b.address&&a.series===b.series&&a.approval===b.approval;
export function gstFiscalDate(now){
 const date=new Date(now+19800000).toISOString().slice(0,10),year=Number(date.slice(0,4)),month=Number(date.slice(5,7));
 return {date,year:month>=4?year:year-1};
}
const summary=r=>({id:r.id,purchaseId:r.purchase_id,kind:r.kind,documentNo:r.document_no,issueDate:r.issue_date,grossPaise:r.gross_paise,state:r.state,linkedVoucherId:r.linked_voucher_id,numberedAt:r.numbered_at,finalizedAt:r.finalized_at,...(JSON.parse(r.snapshot_json).irpRequired===true?{irpRequired:true}:{})});
const select="id,purchase_id,tenant_id,kind,supplier_gstin,fiscal_year,series,serial_no,document_no,issue_date,gross_paise,snapshot_json,snapshot_sha256,linked_voucher_id,approval_ref,reviewed_by,numbered_at,state,finalized_at,finalized_by,finalization_ref,pdf_sha256";
const row=(db,tid,id)=>db.prepare('SELECT '+select+' FROM credit_gst_documents WHERE tenant_id=? AND id=?').bind(tid,id).first();
const mfaSql="EXISTS(SELECT 1 FROM human_users u JOIN human_sessions s ON s.user_id=u.id JOIN human_mfa_settings m ON m.user_id=u.id WHERE u.id=? AND u.global_role='super_admin' AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at)";
async function permitted(db,user,tid,now){
 if(!user?.id||typeof user.token_hash!=='string'||!/^[a-f0-9]{64}$/.test(user.token_hash))return false;
 if(user.globalRole==='super_admin')return currentSuperAdminMfa(db,user,now);
 if(!await requireMembership(db,user,tid,true))return false;
 return !!await db.prepare("SELECT 1 AS ok FROM human_sessions s JOIN human_users u ON u.id=s.user_id WHERE u.id=? AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?").bind(user.id,user.token_hash,now).first();
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const money=n=>'₹'+(n/100).toFixed(2);
function workingCopy(r,d,voucherNo,irp=null){
 let irpBlock='';
 if(d.irpRequired===true){
  if(irp){const qr=qrcode(0,'M');qr.addData(irp.signed_qr);qr.make();irpBlock='<section><h2>Verified IRP registration</h2><p>IRN: '+esc(irp.irn)+'</p><p>Acknowledgement: '+esc(irp.ack_no)+' · '+esc(irp.ack_date)+'</p>'+qr.createSvgTag({cellSize:3,margin:12,scalable:true})+'<p>Signed QR code must be retained on the final issued invoice.</p></section>'}
  else irpBlock='<p class="notice">IRP registration required. Do not issue before signed invoice and QR verification.</p>';
 }
 const c=d.calculation,title=r.kind==='tax_invoice'?'Tax invoice — numbered working copy':'Receipt voucher — numbered working copy';
 const lines=[['Document number',r.document_no],['Document date',r.issue_date],['Supplier',d.supplier.name],['Supplier GSTIN',d.supplier.gstin],['Supplier address',d.supplier.address],['Recipient',d.recipient.name],['Recipient GSTIN',d.recipient.gstin||'Unregistered'],['Recipient / delivery address',d.recipient.address],['Place of supply',states[d.placeOfSupplyCode]+' ('+d.placeOfSupplyCode+')'],['Reverse charge','No'],['Description',d.description],['SAC',d.sac],['Calling credits',d.purchase.purchasedSeconds/60+' minutes'],['Taxable value',money(c.taxablePaise)],...c.components.map(x=>[x.kind+' ('+(x.kind==='IGST'?c.rateBps/100:c.rateBps/200)+'%)',money(x.paise)]),['Total GST',money(c.taxPaise)],['Total including GST',money(c.grossPaise)],['Recorded payment reference',d.purchase.receiptRef],...(r.kind==='receipt_voucher'?[['Advance received',money(c.grossPaise)]]:[['Supply date',d.supplyDate],['Amount paid',money(c.grossPaise)],['Balance due',money(0)]]),...(voucherNo?[['Previously issued advance voucher',voucherNo],['Advance applied',money(c.grossPaise)],['GST on advance','Reconcile against the linked voucher; no additional payment collected']]:[])];
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+'</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#16202c;margin:0}main{max-width:760px;padding:24px;margin:auto}h1{font-size:23px}.notice{border:1px solid #64748b;padding:10px}table{width:100%;border-collapse:collapse}th,td{padding:7px 8px;text-align:left;vertical-align:top;border-bottom:1px solid #d1d5db;overflow-wrap:anywhere}th{width:38%;font-weight:500}footer{margin-top:28px} @media print{main{padding:0}tr{break-inside:avoid}}</style></head><body><main><h1>'+esc(title)+'</h1><p class="notice">NOT ISSUED. Authorized supplier must review and sign the final original before release. '+(d.irpRequired===true?'IRP evidence is shown only when verified.':'No IRN is required for this reviewed document.')+' No statutory filing or supplier signature is generated by AR3D.</p>'+irpBlock+'<table>'+lines.map(([k,v])=>'<tr><th>'+esc(k)+'</th><td>'+esc(v)+'</td></tr>').join('')+'</table><footer>Authorized supplier / representative signature: __________________________<p>Use the approved signed final PDF to complete issuance in the document register.</p></footer></main></body></html>';
}
function pdfBytes(s){
 if(typeof s!=='string'||s.length<32||s.length>699052||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('invalid PDF encoding');
 const raw=atob(s),bytes=Uint8Array.from(raw,ch=>ch.charCodeAt(0));
 if(bytes.length>MAX_PDF||!raw.startsWith('%PDF-')||!raw.slice(-1024).trimEnd().endsWith('%%EOF')||btoa(raw)!==s)throw Error('invalid PDF');
 return bytes;
}
export async function handleCreditGstDocuments(req,env,user,{now=Date.now(),clock:readClock}={}){
 const u=new URL(req.url);if(![BASE,BASE+'/working-copy',BASE+'/pdf'].includes(u.pathname))return null;
 const db=env.CONTROL_DB;if(!db)return fail('GST register unavailable',503);
 const admin=user?.globalRole==='super_admin',profile=approvedProfile(env,now),stamp=new Date(now).toISOString(),started=Date.now(),clock=readClock||(()=>now+Math.max(0,Date.now()-started));
 const documentApproved=()=>sameProfile(profile,approvedProfile(env,clock()));
 try{
  if(req.method==='GET'){
   const tid=u.searchParams.get('tenantId'),keys=[...u.searchParams.keys()];
   if(!uid(tid)||keys.some(k=>u.searchParams.getAll(k).length!==1)||!await permitted(db,user,tid,now))return fail('forbidden or invalid query',403);
   if(u.pathname===BASE){
    const offset=u.searchParams.get('offset')??'0';
    if(keys.some(k=>!['tenantId','offset'].includes(k))||!/^\d{1,5}$/.test(offset))return fail('invalid document query');
    const rows=(await db.prepare('SELECT '+select+' FROM credit_gst_documents WHERE tenant_id=?'+(admin?'':" AND state='issued'")+' ORDER BY numbered_at DESC,id LIMIT 51 OFFSET ?').bind(tid,Number(offset)).all()).results;
    return json({documents:rows.slice(0,50).map(summary),hasMore:rows.length>50,numberingEnabled:admin&&!!profile,irpConfigured:admin&&!!gstIrpConfig(env,now),supplier:admin&&profile?{name:profile.name,gstin:profile.gstin,address:profile.address,series:profile.series}:null});
   }
   const id=u.searchParams.get('id');
   if(keys.sort().join(',')!=='id,tenantId'||!uid(id))return fail('invalid document query');
   const r=await row(db,tid,id);if(!r)return fail('document not found',404);
   if(u.pathname.endsWith('/pdf')){
    if(r.state!=='issued')return fail('issued document not found',404);
    const f=await db.prepare("SELECT pdf_base64,pdf_sha256 FROM credit_gst_documents WHERE tenant_id=? AND id=? AND state='issued'").bind(tid,id).first();
    const bytes=pdfBytes(f?.pdf_base64);
    if(await hash(bytes)!==f.pdf_sha256)throw Error('stored document integrity mismatch');
    return new Response(bytes,{headers:{...h,'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+r.document_no.replaceAll('/','-')+'.pdf"','Content-Security-Policy':"default-src 'none'; sandbox"}});
   }
   if(!admin||r.state!=='numbered')return fail('working copy unavailable',404);
   if(await hash(enc.encode(r.snapshot_json))!==r.snapshot_sha256)throw Error('GST snapshot mismatch');
   const v=r.linked_voucher_id?await row(db,tid,r.linked_voucher_id):null;
   const d=JSON.parse(r.snapshot_json),irp=d.irpRequired===true?await registeredGstIrp({db,env,r,now,clock}):null;
   return new Response(workingCopy(r,d,v?.document_no,irp),{headers:{...h,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
  }
  if(req.method!=='POST'||u.pathname!==BASE)return fail('method not allowed',405);
  if(!admin||!await currentSuperAdminMfa(db,user,now)||u.search||!mutationOriginAllowed(req))return fail('current Super Admin MFA and same origin required',403);
  let d;
  try{
   if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return fail('invalid request');
   d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,710000)));
  }catch{return fail('invalid document request')}
  if(!uid(d?.id)||!uid(d?.tenantId)||!['number','issue','void','register-irp'].includes(d.action))return fail('invalid document request');
  const read=()=>row(db,d.tenantId,d.id),old=await read(),auth=at=>[user.id,user.token_hash,at];
  if(d.action==='number'){
   if(!profile)return fail('approved GST numbering profile not configured',503);
   const useIrp=Object.hasOwn(d,'irpAddress');
   if(useIrp&&(!gstIrpConfig(env,now)||!validIrpAddress(d.irpAddress)||d.draft?.documentKind!=='tax_invoice'||!d.draft.recipientGstin||d.linkedVoucherId!==null))return fail('Approved IRP connection and reviewed registered B2B service invoice without advance voucher required',409);
   if(!exact(d,['id','tenantId','action','draft','description','supplyDate','linkedVoucherId','reviewReference','legalReviewConfirmed',...(useIrp?['irpAddress']:[])])||d.legalReviewConfirmed!==true||!clean(d.description,4,200)||!clean(d.reviewReference,8,160)||!(d.linkedVoucherId===null||uid(d.linkedVoucherId))||d.draft?.tenantId!==d.tenantId||d.draft?.supplierGstin!==profile.gstin||d.draft?.supplierName!==profile.name||d.draft?.supplierAddress!==profile.address||!states[d.draft?.placeOfSupplyCode]||d.draft?.recipientGstin&&!gstinValid(d.draft.recipientGstin))return fail('approved supplier and document-specific tax review required');
   const {date,year}=gstFiscalDate(now);
   if(d.draft.documentKind==='tax_invoice'){
    const sd=Date.parse(d.supplyDate+'T00:00:00Z');
    if(typeof d.supplyDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.supplyDate)||!Number.isFinite(sd)||new Date(sd).toISOString().slice(0,10)!==d.supplyDate||d.supplyDate>date)return fail('reviewed completed supply date required');
   }else if(d.supplyDate!==null||d.linkedVoucherId!==null)return fail('advance receipt voucher cannot link another voucher');
   const draftReq=new Request(new URL('/v1/human/credits/gst-draft',req.url),{method:'POST',headers:{Origin:req.headers.get('Origin')||'','Content-Type':'application/json'},body:JSON.stringify(d.draft)});
   const verified=await handleCreditGstDraft(draftReq,env,user,{now});
   if(!verified.ok)return verified;
   const x=await verified.json();
   const doc={schemaVersion:1,documentKind:x.documentKind,purchase:x.purchase,supplier:x.supplier,recipient:x.recipient,placeOfSupplyCode:x.placeOfSupplyCode,sac:x.sac,taxMode:x.taxMode,calculation:x.calculation,description:d.description,supplyDate:d.supplyDate,reviewReference:d.reviewReference,legalReview:useIrp?'ordinary domestic B2B forward charge; accountant confirmed IRP applicability and reviewed service supply with no prior advance voucher or conflicting invoice':'ordinary domestic forward charge; accountant confirmed no IRP/QR mandate, correct supply/advance treatment and no conflicting issued document',...(useIrp?{irpRequired:true,irpAddress:d.irpAddress}:{})};
   if(useIrp){try{buildGstIrpPayload({kind:'tax_invoice',document_no:profile.series+'/0000/000001',issue_date:date,supplier_gstin:profile.gstin,gross_paise:x.calculation.grossPaise,linked_voucher_id:null},doc)}catch{return fail('Unsupported IRP tax, address, service code or rounding; review before numbering',409)}}
   const snapshot=JSON.stringify(doc);
   const digest=await hash(enc.encode(snapshot));
   if(old)return old.snapshot_sha256===digest&&old.linked_voucher_id===d.linkedVoucherId?json({document:summary(old)}):fail('numbering request changed',409);
   // The statement and trigger allocate the next number atomically. A void
   // remains in the series forever; no reuse after a failure or cancellation.
   const committedAt=clock();
   if(!sameProfile(profile,approvedProfile(env,committedAt))||gstFiscalDate(committedAt).date!==date||useIrp&&!gstIrpConfig(env,committedAt))return fail('GST approval or document date changed during review',409);
   const saved=await db.prepare("INSERT INTO credit_gst_documents(id,purchase_id,tenant_id,kind,supplier_gstin,fiscal_year,series,serial_no,document_no,issue_date,gross_paise,snapshot_json,snapshot_sha256,linked_voucher_id,approval_ref,reviewed_by,numbered_at) SELECT ?,?,?,?,?,?,?,n,?||'/'||printf('%02d%02d',?%100,(?+1)%100)||'/'||printf('%06d',n),?,?,?,?,?,?,?,? FROM (SELECT 1+COALESCE(MAX(serial_no),0) AS n FROM credit_gst_documents WHERE supplier_gstin=? AND fiscal_year=? AND series=?) WHERE n<=999999 AND "+mfaSql+" ON CONFLICT DO NOTHING RETURNING id").bind(d.id,x.purchase.id,d.tenantId,x.documentKind,profile.gstin,year,profile.series,profile.series,year,year,date,x.calculation.grossPaise,snapshot,digest,d.linkedVoucherId,profile.approval,user.id,stamp,profile.gstin,year,profile.series,...auth(committedAt)).first();
   const r=await read();if(!r||r.snapshot_sha256!==digest||r.linked_voucher_id!==d.linkedVoucherId)return fail('purchase already numbered or review changed',409);
   return json({document:summary(r)},saved?201:200);
  }
  if(!old)return fail('document not found',404);
  const requiresIrp=JSON.parse(old.snapshot_json).irpRequired===true;
  if(d.action==='register-irp'){
   if(!exact(d,['id','tenantId','action','confirmed'])||d.confirmed!==true||!requiresIrp||!profile||old.state!=='numbered'||profile.gstin!==old.supplier_gstin||profile.approval!==old.approval_ref)return fail('reviewed current IRP invoice required',409);
   const r=await registerGstIrp({db,env,r:old,user,clock,documentApproved});
   return json({document:summary(old),irp:{state:r.state,irn:r.irn,ackNo:r.ack_no,ackDate:r.ack_date}});
  }
  if(d.action==='void'){
   if(requiresIrp&&await readIrpRegistration(db,old))return fail('IRP submission exists; use statutory cancellation review before any document action',409);
   if(!exact(d,['id','tenantId','action','reference','confirmed'])||d.confirmed!==true||!clean(d.reference,8,160))return fail('void reason required');
   if(old.state==='void')return old.finalization_ref===d.reference?json({document:summary(old)}):fail('void record differs',409);
   if(old.state!=='numbered')return fail('issued documents require accountant credit/debit note or statutory cancellation; cannot void here',409);
   await db.prepare("UPDATE credit_gst_documents SET state='void',finalized_at=?,finalized_by=?,finalization_ref=? WHERE id=? AND tenant_id=? AND state='numbered' AND "+mfaSql).bind(stamp,user.id,d.reference,d.id,d.tenantId,...auth(clock())).run();
  }else{
   if(!exact(d,['id','tenantId','action','reference','signedPdfBase64','confirmed'])||d.confirmed!==true||!clean(d.reference,8,160))return fail('signed original and reviewed issuance confirmation required');
   let bytes;try{bytes=pdfBytes(d.signedPdfBase64)}catch{return fail('valid PDF of at most 512 KiB required')}
   const digest=await hash(bytes);
   if(old.state==='issued')return old.pdf_sha256===digest&&old.finalization_ref===d.reference?json({document:summary(old)}):fail('issued document cannot be replaced',409);
   if(!profile||old.state!=='numbered'||profile.gstin!==old.supplier_gstin||profile.approval!==old.approval_ref||gstFiscalDate(now).date!==old.issue_date)return fail('numbered copy requires current approved profile and same document date; use accountant review',409);
   if(requiresIrp&&!await registeredGstIrp({db,env,r:old,now:clock(),live:true,clock}))return fail('Verified active IRP registration and signed QR required before issuance',409);
   if(!await currentSuperAdminMfa(db,user,clock()))return fail('current Super Admin MFA required',403);
   // The live IRP lookup and cryptographic verification can cross an
   // approval deadline or the Indian invoice day boundary. Recheck at
   // the final write, including the session expiry in the atomic MFA SQL.
   const committedAt=clock();
   if(!sameProfile(profile,approvedProfile(env,committedAt))||gstFiscalDate(committedAt).date!==old.issue_date||requiresIrp&&!gstIrpConfig(env,committedAt))return fail('GST approval or document date changed during issuance',409);
   await db.prepare("UPDATE credit_gst_documents SET state='issued',finalized_at=?,finalized_by=?,finalization_ref=?,pdf_base64=?,pdf_sha256=? WHERE id=? AND tenant_id=? AND state='numbered' AND "+mfaSql).bind(stamp,user.id,d.reference,d.signedPdfBase64,digest,d.id,d.tenantId,...auth(committedAt)).run();
  }
  const result=await read();
  return result?.state===(d.action==='issue'?'issued':'void')?json({document:summary(result)}):fail('document changed; refresh',409);
 }catch(e){const reason=typeof e?.message==='string'&&/^(?:IRP |Invalid IRP |Unsupported IRP |Unexpected signed |Signed IRP |GST snapshot|Unissued numbered)/.test(e.message)?e.message:'unexpected';console.error('GST document register unavailable',String(e?.name||'error'),reason);return fail('GST document operation not confirmed; refresh and review before retrying',503)}
}
