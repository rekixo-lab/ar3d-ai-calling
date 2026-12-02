// Private industry/GST adapters to operator-pinned normalized upstream
// authorities. They do not mint IRNs, accept client evidence, or auto-retry
// statutory submission. The main Worker still independently verifies proofs.
import {authorityConfig} from './private-authority-config.mjs';
import {registryNames,readRegistryRows} from './private-secret-registry.mjs';
import {createIndustryNoticeRecordIssuer,createIndustryNoticeIdentityIssuer} from './industry-notice-issuers.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
const exact=(o,k)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const key=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)&&!/^0{64}$/.test(x);
const gstin=x=>typeof x==='string'&&/^(?:0[1-9]|[12][0-9]|3[0-8])[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(x);
const until=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x?Date.parse(x):null;
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const deny=()=>json({error:'private_authority_unavailable'},503);
const isJson=m=>m.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='application/json';
const parse=async(m,max)=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(m,max)));
export const NOTICE_AUTHORITY_SECRET_NAMES=Object.freeze(registryNames('NOTICE_AUTHORITIES_JSON'));
export function noticeAuthorityRegistry(env){
 const rows=readRegistryRows(env,'NOTICE_AUTHORITIES_JSON');
 if(!rows)return null;
 const map=new Map(),keys=new Set(),tokens=new Set();
 for(const row of rows){
  if(!exact(row,['tenantId','keyHex','endpoint','token','approvalRef','approvalUntil'])||!uuid(row.tenantId)||!key(row.keyHex)||
   map.has(row.tenantId)||keys.has(row.keyHex)||tokens.has(row.token))return null;
  const cfg=authorityConfig({AUTHORITY_URL:row.endpoint,AUTHORITY_TOKEN:row.token,AUTHORITY_APPROVAL_REF:row.approvalRef});
  const expires=until(row.approvalUntil);
  if(!cfg||expires===null)return null;
  map.set(row.tenantId,Object.freeze({...cfg,keyHex:row.keyHex,expires}));
  keys.add(row.keyHex);tokens.add(row.token);
 }
 return map;
}
async function upstream(cfg,body,max,timeout,fetcher){
 const response=await fetcher(cfg.url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(timeout),
  headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json','Accept':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body)});
 if(!(response instanceof Response)||response.status!==200||response.redirected||!isJson(response)){
  try{await response?.body?.cancel()}catch{}
  throw Error('private_authority_rejected');
 }
 return parse(response,max);
}
export function privateNoticeWorker(role,{fetcher=fetch,clock=Date.now}={}){
 if(!['record','identity'].includes(role))throw Error('invalid_notice_authority_role');
 return Object.freeze({async fetch(request,env){
  const registry=noticeAuthorityRegistry(env);
  if(!registry)return deny();
  const current=id=>{
   const entry=registry.get(id);
   return entry&&Number.isSafeInteger(clock())&&clock()<entry.expires?entry:null;
  };
  // Only the matched tenant's scoped lookup and key can be accessed. The
  // identity issuer's upstream body never contains the private business fields.
  const resolveTenantKey=async id=>current(id)?.keyHex??null;
  const lookup=async body=>{
   const cfg=current(body.scope.tenantId);
   if(!cfg)return null;
   const result=await upstream(cfg,{version:1,...body},8192,3000,fetcher);
   return current(body.scope.tenantId)?result:null;
  };
  const issuer=role==='record'?createIndustryNoticeRecordIssuer({resolveTenantKey,lookupApprovedRecord:lookup,clock}):
   createIndustryNoticeIdentityIssuer({resolveTenantKey,lookupAuthenticatedApproval:lookup,clock});
  return issuer.fetch(request);
 }});
}
export const GST_AUTHORITY_SECRET_NAMES=Object.freeze(['AUTHORITY_LOOKUP_URL','AUTHORITY_GENERATE_URL','AUTHORITY_TOKEN','AUTHORITY_APPROVAL_REF','AUTHORITY_APPROVAL_UNTIL','AUTHORITY_SUPPLIER_GSTIN']);
export function gstAuthorityConfig(env){
 const shared={AUTHORITY_TOKEN:env?.AUTHORITY_TOKEN,AUTHORITY_APPROVAL_REF:env?.AUTHORITY_APPROVAL_REF};
 const lookup=authorityConfig({...shared,AUTHORITY_URL:env?.AUTHORITY_LOOKUP_URL});
 const generate=authorityConfig({...shared,AUTHORITY_URL:env?.AUTHORITY_GENERATE_URL});
 const expires=until(env?.AUTHORITY_APPROVAL_UNTIL),supplier=env?.AUTHORITY_SUPPLIER_GSTIN;
 return lookup&&generate&&lookup.url!==generate.url&&expires!==null&&gstin(supplier)?{lookup,generate,expires,supplier}:null;
}
function invoiceDocument(d){
 if(!exact(d,['Typ','No','Dt'])||d.Typ!=='INV'||typeof d.No!=='string'||!/^[A-Z0-9][A-Z0-9/-]{0,15}$/.test(d.No)||
  typeof d.Dt!=='string'||!/^\d{2}\/\d{2}\/\d{4}$/.test(d.Dt))return false;
 const [day,month,year]=d.Dt.split('/').map(Number),date=new Date(Date.UTC(year,month-1,day));
 return year>=2000&&year<=2100&&date.getUTCFullYear()===year&&date.getUTCMonth()+1===month&&date.getUTCDate()===day;
}
function gstScope(kind,value,supplier){
 if(kind==='lookup')return exact(value,['version','supplierGstin','document'])&&value.version===1&&value.supplierGstin===supplier&&invoiceDocument(value.document);
 const invoice=value?.invoice;
 return exact(value,['version','invoice'])&&value.version===1&&
  exact(invoice,['Version','TranDtls','DocDtls','SellerDtls','BuyerDtls','ItemList','ValDtls'])&&invoice.Version==='1.1'&&
  exact(invoice.TranDtls,['TaxSch','SupTyp','RegRev','IgstOnIntra'])&&invoice.TranDtls.TaxSch==='GST'&&invoice.TranDtls.SupTyp==='B2B'&&
  invoice.TranDtls.RegRev==='N'&&invoice.TranDtls.IgstOnIntra==='N'&&invoiceDocument(invoice.DocDtls)&&
  invoice.SellerDtls?.Gstin===supplier&&gstin(invoice.BuyerDtls?.Gstin)&&invoice.BuyerDtls.Gstin!==supplier&&
  Array.isArray(invoice.ItemList)&&invoice.ItemList.length===1&&invoice.ItemList[0]?.IsServc==='Y'&&
  /^9\d{5}$/.test(invoice.ItemList[0]?.HsnCd||'')&&Number.isFinite(invoice.ValDtls?.TotInvVal)&&invoice.ValDtls.TotInvVal>0;
}
const jws=(v,max)=>typeof v==='string'&&v.length>=100&&v.length<=max&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
function validIrpResponse(kind,value){
 if(kind==='lookup'&&exact(value,['status'])&&value.status==='not_found')return true;
 return exact(value,['status','irn','ackNo','ackDate','signedInvoice','signedQrCode'])&&value.status==='active'&&key(value.irn)&&
  typeof value.ackNo==='string'&&/^\d{1,18}$/.test(value.ackNo)&&typeof value.ackDate==='string'&&/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value.ackDate)&&
  jws(value.signedInvoice,32768)&&jws(value.signedQrCode,4096);
}
export function privateGstWorker({fetcher=fetch,clock=Date.now}={}){
 return Object.freeze({async fetch(request,env){
  const kind=request.url==='https://gst-irp.internal/v1/lookup'?'lookup':request.url==='https://gst-irp.internal/v1/generate'?'generate':null;
  if(!kind||request.method!=='POST'||request.headers.has('Origin')||!isJson(request))return json({error:'private_irp_request_denied'},403);
  try{
   const cfg=gstAuthorityConfig(env),started=clock();
   if(!cfg||!Number.isSafeInteger(started)||started>=cfg.expires)return deny();
   const body=await parse(request,16384);
   if(!gstScope(kind,body,cfg.supplier))return json({error:'private_irp_scope_denied'},403);
   // The main Worker owns its durable lookup-before-generate claim. Never
   // repeat an uncertain POST or infer success from an upstream HTTP 200.
   const value=await upstream(cfg[kind],body,48000,5000,fetcher);
   if(clock()<started||clock()>=cfg.expires||!validIrpResponse(kind,value))return deny();
   return json(value);
  }catch{return deny()}
 }});
}
