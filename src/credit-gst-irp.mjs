// Approved domestic B2B service e-invoice registration. A private IRP/GSP
// adapter owns provider-specific authentication and transport. Never invent
// an IRN or accept an unsigned response. No cancellation or statutory filing.
import {readBoundedBytes} from './scripted-speech.mjs';
import {currentSuperAdminMfa} from './human-auth.mjs';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const clean=(s,min,max)=>typeof s==='string'&&s.length>=min&&s.length<=max&&s===s.trim()&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(s);
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const stamp=n=>new Date(n).toISOString();
const gstin=x=>typeof x==='string'&&/^(?:0[1-9]|[12][0-9]|3[0-8])[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(x);
export function gstIrpConfig(env,now=Date.now()){
 const key=env.AR3D_GST_IRP_PUBLIC_KEY_SPKI,issuer=env.AR3D_GST_IRP_ISSUER,approval=env.AR3D_GST_IRP_APPROVAL_REF,until=Date.parse(env.AR3D_GST_IRP_APPROVAL_UNTIL||'');
 if(env.AR3D_GST_IRP_ENABLED!=='approved'||typeof env.GST_IRP_SERVICE?.fetch!=='function'||typeof key!=='string'||key.length<300||key.length>4096||!/^[A-Za-z0-9+/]+={0,2}$/.test(key)||!clean(issuer,2,64)||!clean(approval,10,160)||!Number.isFinite(until)||until<=now)return null;
 return {key,issuer,approval,until,service:env.GST_IRP_SERVICE};
}
function currentIrpApproval(env,cfg,at){
 const current=gstIrpConfig(env,at);
 return !!cfg&&!!current&&at<cfg.until&&current.key===cfg.key&&current.issuer===cfg.issuer&&current.approval===cfg.approval&&current.service===cfg.service;
}
export function validIrpAddress(x){
 return exact(x,['sellerCity','sellerPin','buyerCity','buyerPin'])&&clean(x.sellerCity,2,50)&&clean(x.buyerCity,2,50)&&typeof x.sellerPin==='string'&&/^[1-9]\d{5}$/.test(x.sellerPin)&&typeof x.buyerPin==='string'&&/^[1-9]\d{5}$/.test(x.buyerPin);
}
function address(s){
 if(!clean(s,3,200))throw Error('IRP address limit');
 if(s.length<=100)return {Addr1:s};
 let i=s.lastIndexOf(' ',100);if(i< s.length-101||i<3)i=100;
 const a=s.slice(0,i).trim(),b=s.slice(i).trim();
 if(!clean(a,3,100)||!clean(b,1,100))throw Error('IRP address limit');
 return {Addr1:a,Addr2:b};
}
export function buildGstIrpPayload(r,d){
 if(r.kind!=='tax_invoice'||d.documentKind!=='tax_invoice'||d.irpRequired!==true||r.linked_voucher_id!==null||!validIrpAddress(d.irpAddress)||!gstin(d.supplier?.gstin)||!gstin(d.recipient?.gstin)||d.supplier.gstin===d.recipient.gstin||!clean(d.supplier.name,3,100)||!clean(d.recipient.name,3,100)||!clean(d.description,4,200)||!/^\d{6}$/.test(d.sac)||!/^9\d{5}$/.test(d.sac)||!/^[A-Z0-9][A-Z0-9/-]{0,15}$/.test(r.document_no)||!/^\d{4}-\d{2}-\d{2}$/.test(r.issue_date)||d.recipient.gstin.slice(0,2)!==d.placeOfSupplyCode||r.supplier_gstin!==d.supplier.gstin)throw Error('Unsupported IRP invoice scope');
 const c=d.calculation,money=x=>{if(!Number.isSafeInteger(x)||x<0||x>1000000000)throw Error('IRP money invalid');return x/100};
 if(!Number.isSafeInteger(c?.rateBps)||c.rateBps<=0||c.rateBps>10000||c.grossPaise!==r.gross_paise||c.taxablePaise<=0||c.taxablePaise+c.taxPaise!==c.grossPaise||!Array.isArray(c.components)||c.components.reduce((n,x)=>n+x.paise,0)!==c.taxPaise)throw Error('IRP calculation mismatch');
 const interstate=d.supplier.gstin.slice(0,2)!==d.placeOfSupplyCode;
 const names=c.components.map(x=>x.kind).join(',');
 if(interstate?d.taxMode!=='igst'||names!=='IGST':!['cgst_sgst','cgst_utgst'].includes(d.taxMode)||names!==(d.taxMode==='cgst_utgst'?'CGST,UTGST':'CGST,SGST'))throw Error('IRP tax mode mismatch');
 // Do not silently adjust odd split amounts: the accountant must review
 // any invoice which cannot use the supported single-item tax breakdown.
 if(!interstate&&c.components[0].paise!==c.components[1].paise)throw Error('IRP split tax rounding requires accountant review');
 const val=money(c.taxablePaise),gross=money(c.grossPaise),tax=interstate?{IgstAmt:money(c.taxPaise)}:{CgstAmt:money(c.components[0].paise),SgstAmt:money(c.components[1].paise)};
 return {Version:'1.1',TranDtls:{TaxSch:'GST',SupTyp:'B2B',RegRev:'N',IgstOnIntra:'N'},DocDtls:{Typ:'INV',No:r.document_no,Dt:r.issue_date.split('-').reverse().join('/')},
  SellerDtls:{Gstin:d.supplier.gstin,LglNm:d.supplier.name,...address(d.supplier.address),Loc:d.irpAddress.sellerCity,Pin:Number(d.irpAddress.sellerPin),Stcd:d.supplier.gstin.slice(0,2)},
  BuyerDtls:{Gstin:d.recipient.gstin,LglNm:d.recipient.name,Pos:d.placeOfSupplyCode,...address(d.recipient.address),Loc:d.irpAddress.buyerCity,Pin:Number(d.irpAddress.buyerPin),Stcd:d.recipient.gstin.slice(0,2)},
  ItemList:[{SlNo:'1',PrdDesc:d.description,IsServc:'Y',HsnCd:d.sac,Qty:1,Unit:'OTH',UnitPrice:val,TotAmt:val,AssAmt:val,GstRt:c.rateBps/100,...tax,TotItemVal:gross}],
  ValDtls:{AssVal:val,...(interstate?{IgstVal:tax.IgstAmt}:{CgstVal:tax.CgstAmt,SgstVal:tax.SgstAmt}),TotInvVal:gross}};
}
function b64url(x){
 if(typeof x!=='string'||!x.length||!/^[A-Za-z0-9_-]+$/.test(x)||x.length%4===1)throw Error('Invalid IRP JWS');
 const s=x.replaceAll('-','+').replaceAll('_','/');return Uint8Array.from(atob(s+'='.repeat((4-s.length%4)%4)),v=>v.charCodeAt(0));
}
async function jws(token,cfg,max){
 if(typeof token!=='string'||token.length<100||token.length>max)throw Error('Invalid IRP signature');
 const a=token.split('.');if(a.length!==3)throw Error('Invalid IRP signature');
 const header=JSON.parse(dec.decode(b64url(a[0])));
 if(header?.alg!=='RS256'||header.crit!==undefined||header.jwk!==undefined||header.jku!==undefined||header.x5u!==undefined)throw Error('Unsupported IRP signature');
 const key=await crypto.subtle.importKey('spki',Uint8Array.from(atob(cfg.key),v=>v.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(key.algorithm.modulusLength<2048||!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64url(a[2]),enc.encode(a[0]+'.'+a[1])))throw Error('IRP signature verification failed');
 const payload=JSON.parse(dec.decode(b64url(a[1])));
 if(payload?.iss!==cfg.issuer||typeof payload.data!=='string')throw Error('IRP issuer mismatch');
 return JSON.parse(payload.data);
}
function subset(actual,expected){
 if(expected===null||typeof expected!=='object')return actual===expected;
 if(Array.isArray(expected))return Array.isArray(actual)&&actual.length===expected.length&&expected.every((x,i)=>subset(actual[i],x));
 return !!actual&&typeof actual==='object'&&!Array.isArray(actual)&&Object.entries(expected).every(([k,v])=>Object.hasOwn(actual,k)&&subset(actual[k],v));
}
export async function verifyIrpEvidence(value,cfg,payload){
 if(!exact(value,['status','irn','ackNo','ackDate','signedInvoice','signedQrCode'])||value.status!=='active'||!digest(value.irn)||typeof value.ackNo!=='string'||!/^\d{1,18}$/.test(value.ackNo)||typeof value.ackDate!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value.ackDate))throw Error('IRP registration unavailable');
 const invoice=await jws(value.signedInvoice,cfg,32768),qr=await jws(value.signedQrCode,cfg,4096);
 const expectedQr={SellerGstin:payload.SellerDtls.Gstin,BuyerGstin:payload.BuyerDtls.Gstin,DocNo:payload.DocDtls.No,DocTyp:'INV',DocDt:payload.DocDtls.Dt,TotInvVal:payload.ValDtls.TotInvVal,ItemCnt:1,MainHsnCode:payload.ItemList[0].HsnCd,Irn:value.irn};
 const zeroOrAbsent=(actual,expected,keys)=>keys.every(k=>Object.hasOwn(expected,k)||!Object.hasOwn(actual,k)||actual[k]===0);
 if(!invoice?.ValDtls||!invoice?.ItemList?.[0]||!zeroOrAbsent(invoice.ValDtls,payload.ValDtls,['IgstVal','CgstVal','SgstVal','CesVal','StCesVal','Discount','OthChrg','RndOffAmt','TotInvValFc'])||!zeroOrAbsent(invoice.ItemList[0],payload.ItemList[0],['IgstAmt','CgstAmt','SgstAmt','CesRt','CesAmt','CesNonAdvlAmt','StateCesRt','StateCesAmt','StateCesNonAdvlAmt','Discount','PreTaxVal','OthChrg','FreeQty']))throw Error('Unexpected signed tax or charge');
 if(!subset(invoice,payload)||invoice.Irn!==value.irn||String(invoice.AckNo)!==value.ackNo||invoice.AckDt!==value.ackDate||!subset(qr,expectedQr))throw Error('Signed IRP invoice or QR does not match reserved document');
 return value;
}
const mfaSql="EXISTS(SELECT 1 FROM human_users u JOIN human_sessions s ON s.user_id=u.id JOIN human_mfa_settings m ON m.user_id=u.id WHERE u.id=? AND u.global_role='super_admin' AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at)";
export const readIrpRegistration=(db,r)=>db.prepare('SELECT * FROM credit_gst_irp_registrations WHERE document_id=? AND tenant_id=?').bind(r.id,r.tenant_id).first();
async function adapter(cfg,kind,payload){
 const body=kind==='lookup'?{version:1,supplierGstin:payload.SellerDtls.Gstin,document:payload.DocDtls}:{version:1,invoice:payload};
 const response=await cfg.service.fetch(new Request('https://gst-irp.internal/v1/'+kind,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','Accept':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)}));
 if(!response.ok||response.redirected||response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json'){try{await response.body?.cancel()}catch{}throw Error('IRP adapter unavailable')}
 const data=JSON.parse(dec.decode(await readBoundedBytes(response,48000)));
 if(kind==='lookup'&&exact(data,['status'])&&data.status==='not_found')return null;
 return verifyIrpEvidence(data,cfg,payload);
}
function parsePinned(r){
 if(!r||r.state!=='numbered')throw Error('Unissued numbered invoice required');
 const d=JSON.parse(r.snapshot_json);return {d,payload:buildGstIrpPayload(r,d)};
}
async function checkedPayload(r){
 if(await hash(r.snapshot_json)!==r.snapshot_sha256)throw Error('GST snapshot integrity');
 return parsePinned(r).payload;
}
// Idempotent registration: lookup first. The only provider create is after
// a durable posting CAS. After timeout/crash, lookup only; never blind POST.
export async function registerGstIrp({db,env,r,user,documentApproved,clock=Date.now}){
 const cfg=gstIrpConfig(env,clock());
 const approved=()=>currentIrpApproval(env,cfg,clock())&&typeof documentApproved==='function'&&documentApproved()===true;
 const authorized=async()=>approved()&&await currentSuperAdminMfa(db,user,clock())&&approved();
 if(!await authorized())throw Error('Approved IRP connection required');
 const payload=await checkedPayload(r),raw=JSON.stringify(payload),pin=await hash(raw),auth=()=>[user.id,user.token_hash,clock()];
 if(!approved())throw Error('IRP approval expired');
 await db.prepare("INSERT INTO credit_gst_irp_registrations(document_id,tenant_id,snapshot_sha256,payload_json,payload_sha256,approval_ref,created_by,created_at) SELECT ?,?,?,?,?,?,?,? WHERE "+mfaSql+" ON CONFLICT DO NOTHING").bind(r.id,r.tenant_id,r.snapshot_sha256,raw,pin,cfg.approval,user.id,stamp(clock()),...auth()).run();
 let reg=await readIrpRegistration(db,r);
 if(!reg||reg.snapshot_sha256!==r.snapshot_sha256||reg.payload_sha256!==pin||reg.payload_json!==raw||reg.approval_ref!==cfg.approval)throw Error('IRP registration scope changed');
 if(!await authorized())throw Error('IRP approval expired');
 let result=await adapter(cfg,'lookup',payload);
 if(!result){
  if(reg.state!=='reserved')throw Error('Previous IRP submission uncertain; no duplicate submission attempted');
  // A lookup may have outlasted either the document or IRP approval.
  // Do not reserve or submit a new statutory request on stale authority.
  if(!await authorized())throw Error('IRP approval expired');
  const claim=await db.prepare("UPDATE credit_gst_irp_registrations SET state='posting',posted_at=? WHERE document_id=? AND tenant_id=? AND state='reserved' AND "+mfaSql+" RETURNING document_id").bind(stamp(clock()),r.id,r.tenant_id,...auth()).first();
  if(!claim||!await authorized())throw Error('IRP submission claim unavailable');
  result=await adapter(cfg,'generate',payload);
 }
 if(!result||!await authorized())throw Error('IRP registration not confirmed');
 if(reg.state==='registered'){
  if(reg.irn!==result.irn||reg.ack_no!==result.ackNo||reg.ack_date!==result.ackDate||reg.signed_invoice!==result.signedInvoice||reg.signed_qr!==result.signedQrCode)throw Error('IRP evidence changed');
  return reg;
 }
 const registeredAt=stamp(Math.max(clock(),Date.parse(reg.posted_at||reg.created_at)||0));
 await db.prepare("UPDATE credit_gst_irp_registrations SET state='registered',irn=?,ack_no=?,ack_date=?,signed_invoice=?,signed_qr=?,registered_at=? WHERE document_id=? AND tenant_id=? AND state IN('reserved','posting') AND "+mfaSql).bind(result.irn,result.ackNo,result.ackDate,result.signedInvoice,result.signedQrCode,registeredAt,r.id,r.tenant_id,...auth()).run();
 reg=await readIrpRegistration(db,r);
 if(reg?.state!=='registered'||reg.irn!==result.irn||reg.signed_invoice!==result.signedInvoice||reg.signed_qr!==result.signedQrCode)throw Error('IRP registration not persisted; refresh lookup');
 return reg;
}
export async function registeredGstIrp({db,env,r,now=Date.now(),live=false,clock:readClock}){
 const started=Date.now(),clock=readClock||(()=>now+Math.max(0,Date.now()-started));
 const reg=await readIrpRegistration(db,r);if(reg?.state!=='registered')return null;
 const cfg=gstIrpConfig(env,clock());if(!cfg)throw Error('Approved IRP verification key required');
 const payload=await checkedPayload(r),raw=JSON.stringify(payload);
 if(reg.snapshot_sha256!==r.snapshot_sha256||reg.payload_json!==raw||reg.payload_sha256!==await hash(raw)||reg.approval_ref!==cfg.approval)throw Error('IRP stored scope mismatch');
 const evidence={status:'active',irn:reg.irn,ackNo:reg.ack_no,ackDate:reg.ack_date,signedInvoice:reg.signed_invoice,signedQrCode:reg.signed_qr};
 await verifyIrpEvidence(evidence,cfg,payload);
 if(!currentIrpApproval(env,cfg,clock()))throw Error('IRP approval expired');
 if(live){
  const actual=await adapter(cfg,'lookup',payload);
  if(!actual||Object.keys(evidence).some(k=>evidence[k]!==actual[k]))throw Error('Active IRP registration not confirmed');
  if(!currentIrpApproval(env,cfg,clock()))throw Error('IRP approval expired');
 }
 return reg;
}
