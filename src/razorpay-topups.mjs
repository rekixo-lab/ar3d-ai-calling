// Hosted Razorpay checkout. The browser never receives API credentials.
// Payment Links: https://razorpay.com/docs/api/payments/payment-links/
import {currentSuperAdminMfa,requireMembership,mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {handleSubscriptions,subscriptionWebhook,reconcileSubscriptionJob} from './razorpay-subscriptions.mjs';
import {handleRefundRecovery,automaticRefundRecovery,reconcileRefundJob,handleChargebackRecovery} from './razorpay-refund-recovery.mjs';
import {runReconcileJob} from './razorpay-reconcile-work.mjs';
import {readRecordedCreditPurchase} from './credit-receipts.mjs';
const BASE='/v1/human/credits/razorpay',HOOK='/v1/provider/razorpay/webhook';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const validId=(v,prefix)=>typeof v==='string'&&v.length<=80&&new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(v);
const linkUrl=v=>typeof v==='string'&&v.length<=200&&/^https:\/\/rzp\.io\/[A-Za-z0-9/_-]+$/.test(v);
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const err=(error,status=400)=>json({error},status);
const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const iso=n=>new Date(n).toISOString();
const secret=v=>typeof v==='string'&&v.length>=16&&v.length<=512&&/^[!-~]+$/.test(v);
function config(env){
 const key=env.AR3D_RAZORPAY_KEY_ID,pass=env.AR3D_RAZORPAY_KEY_SECRET,webhook=env.AR3D_RAZORPAY_WEBHOOK_SECRET,account=env.AR3D_RAZORPAY_ACCOUNT_ID;
 if(!validId(key,'rzp_live_')||!secret(pass)||!secret(webhook)||pass===webhook||!validId(account,'acc_'))return null;
 return {key,pass,webhook,account,enabled:env.AR3D_RAZORPAY_LIVE_ENABLED==='true'};
}
export const razorpayCheckoutAvailable=env=>config(env)?.enabled===true;
export function razorpayView(row,env){
 if(!row?.razorpay_state)return null;
 return {state:row.razorpay_state,checkoutUrl:row.razorpay_state==='ready'&&razorpayCheckoutAvailable(env)&&linkUrl(row.razorpay_url)?row.razorpay_url:null,paymentId:row.razorpay_payment_id||null};
}
const read=(db,id)=>db.prepare('SELECT * FROM razorpay_topup_links WHERE topup_id=?').bind(id).first();
const report=(row,c)=>({state:row.state,checkoutUrl:row.state==='ready'&&c.enabled&&linkUrl(row.checkout_url)?row.checkout_url:null,paymentId:row.payment_id||null,creditsAllocated:row.state==='credited'});
async function vendor(c,path,{body,fetcher}){
 // Only fixed Razorpay API paths, bounded read, no redirects or raw vendor
 // errors in logs. Never automatically repeat a create POST.
 const response=await fetcher('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+btoa(c.key+':'+c.pass),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(8000)});
 if(!response.ok||response.redirected){try{await response.body?.cancel()}catch{}throw Error('razorpay_api_unavailable')}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(response,131072)));
}
function validateLink(l,row){
 if(!l||!validId(l.id,'plink_')||l.reference_id!==row.topup_id||l.currency!=='INR'||l.amount!==row.amount_paise||l.accept_partial!==false||l.expire_by!==row.expires_at||!linkUrl(l.short_url)||!['created','paid','expired','cancelled','partially_paid'].includes(l.status)||(row.link_id&&l.id!==row.link_id))throw Error('razorpay_link_mismatch');
}
async function rememberLink(db,row,l){
 validateLink(l,row);
 if(row.state==='creating')await db.prepare("UPDATE razorpay_topup_links SET state='ready',link_id=?,checkout_url=? WHERE topup_id=? AND state='creating'").bind(l.id,l.short_url,row.topup_id).run();
 const next=await read(db,row.topup_id);
 if(next.link_id!==l.id||next.checkout_url!==l.short_url)throw Error('razorpay_link_conflict');
 return next;
}
async function refreshLink(db,row,c,{now,fetcher,webhookLink=null,webhookPayment=null}){
 if(row.account_id!==c.account)throw Error('razorpay_account_changed');
 if(row.state==='credited')return row;
 let l;
 if(row.link_id||webhookLink){
  if(webhookLink&&row.link_id&&webhookLink!==row.link_id)throw Error('razorpay_link_conflict');
  l=await vendor(c,'payment_links/'+(row.link_id||webhookLink),{fetcher});
 }else{
  const found=await vendor(c,'payment_links?reference_id='+encodeURIComponent(row.topup_id),{fetcher});
  if(!Array.isArray(found.payment_links)||found.payment_links.length>1)throw Error('razorpay_link_recovery_mismatch');
  if(found.payment_links.length===0)return row; // uncertain POST: never retry or pretend unpaid
  l=found.payment_links[0];
 }
 row=await rememberLink(db,row,l);
 if(row.state==='credited')return row;
 if(row.state==='closed'){
  if(l.status==='paid')throw Error('razorpay_late_payment_review_required');
  return row;
 }
 if(['expired','cancelled'].includes(l.status)&&l.amount_paid===0&&(l.payments===null||Array.isArray(l.payments)&&!l.payments.length)){
  if(row.state==='ready')await db.prepare("UPDATE razorpay_topup_links SET state='closed',closed_at=? WHERE topup_id=? AND state='ready'").bind(iso(now),row.topup_id).run();
  return read(db,row.topup_id);
 }
 if(l.status!=='paid')return row;
 if(l.amount_paid!==row.amount_paise||!validId(l.order_id,'order_')||!Array.isArray(l.payments)||l.payments.length!==1)throw Error('razorpay_paid_link_mismatch');
 const item=l.payments[0],pid=item.payment_id;
 if(!validId(pid,'pay_')||item.amount!==row.amount_paise||item.status!=='captured'||(webhookPayment&&webhookPayment!==pid))throw Error('razorpay_payment_mismatch');
 const p=await vendor(c,'payments/'+pid,{fetcher});
 if(p.id!==pid||p.order_id!==l.order_id||p.status!=='captured'||p.captured!==true||p.currency!=='INR'||p.amount!==row.amount_paise||p.amount_refunded!==0||p.refund_status!==null||!Number.isSafeInteger(p.created_at))throw Error('razorpay_capture_mismatch');
 const q=await db.prepare('SELECT state,quoted_at,quote_expires_at FROM tenant_credit_topups WHERE id=? AND tenant_id=?').bind(row.topup_id,row.tenant_id).first();
 if(!q)throw Error('razorpay_quote_missing');
 // Provider uses whole seconds; allow only the subsecond rounding of the
 // original quote time, never a payment created outside the quote window.
 const paidMs=p.created_at*1000,quotedMs=Date.parse(q.quoted_at);
 if(!Number.isSafeInteger(paidMs)||paidMs<Math.floor(quotedMs/1000)*1000||paidMs>=row.expires_at*1000||paidMs>now)throw Error('razorpay_payment_time_mismatch');
 const paidAt=iso(Math.max(paidMs,quotedMs));
 if(row.state==='ready')await db.prepare("UPDATE razorpay_topup_links SET state='captured',payment_id=?,order_id=?,paid_at=?,verified_at=? WHERE topup_id=? AND state='ready'").bind(pid,l.order_id,paidAt,iso(now),row.topup_id).run();
 row=await read(db,row.topup_id);
 if(row.payment_id!==pid||row.order_id!==l.order_id||row.paid_at!==paidAt)throw Error('razorpay_capture_conflict');
 if(row.state==='credited')return row;
 // Retain provider-verified capture even if a suspended tenant or full
 // wallet prevents crediting. Retry only after rechecking the provider.
 if(row.state==='captured'){
  try{await db.prepare("UPDATE razorpay_topup_links SET state='credited',credited_at=? WHERE topup_id=? AND state='captured'").bind(iso(now),row.topup_id).run()}
  catch{return read(db,row.topup_id)}
 }
 return read(db,row.topup_id);
}
// Post-capture review is deliberately separate from immutable credit allocation.
const REVIEW_PAGE=20;
function reviewCollection(data){
 if(data?.entity!=='collection'||!Array.isArray(data.items)||data.count!==data.items.length||data.items.length>REVIEW_PAGE)throw Error('razorpay_review_collection_mismatch');
 return data.items;
}
const moneyWithin=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
async function reviewPayment(row,c,{now,fetcher,offset=0}){
 if(row.account_id!==c.account||!validId(row.payment_id,'pay_')||!validId(row.order_id,'order_'))throw Error('razorpay_review_identity_mismatch');
 const pid=row.payment_id;
 const p=await vendor(c,'payments/'+pid,{fetcher});
 if(p?.id!==pid||p.order_id!==row.order_id||p.currency!=='INR'||p.amount!==row.amount_paise||!moneyWithin(p.amount_refunded,row.amount_paise))throw Error('razorpay_review_payment_mismatch');
 const refunded=p.amount_refunded,refundStatus=refunded===0?null:refunded===p.amount?'full':'partial';
 if(p.refund_status!==refundStatus||!(p.status==='captured'&&p.captured===true&&refundStatus!=='full'||p.status==='refunded'&&refundStatus==='full'))throw Error('razorpay_review_payment_state_mismatch');
 // Only fixed GET paths. The account-wide dispute page is filtered server-side
 // before returning any information; absence from this bounded page proves nothing.
 const [refundResult,disputeResult]=await Promise.allSettled([
  vendor(c,'payments/'+pid+'/refunds?count='+REVIEW_PAGE+'&skip='+offset,{fetcher}).then(data=>{
   const items=reviewCollection(data),seen=new Set();
   const rows=items.map(r=>{
    if(r?.entity!=='refund'||!validId(r.id,'rfnd_')||seen.has(r.id)||r.payment_id!==pid||r.currency!=='INR'||!moneyWithin(r.amount,p.amount)||r.amount===0||!['pending','processed','failed'].includes(r.status))throw Error('razorpay_review_refund_mismatch');
    seen.add(r.id);return {id:r.id,amountPaise:r.amount,status:r.status};
   });
   return {rows,hasMore:items.length===REVIEW_PAGE};
  }),
  vendor(c,'disputes?count='+REVIEW_PAGE+'&skip='+offset,{fetcher}).then(data=>{
   const items=reviewCollection(data),seen=new Set(),matches=[];
   for(const d of items){
    if(d?.entity!=='dispute'||!validId(d.id,'disp_')||seen.has(d.id)||!validId(d.payment_id,'pay_'))throw Error('razorpay_review_dispute_mismatch');
    seen.add(d.id);if(d.payment_id!==pid)continue;
    if(d.currency!=='INR'||!moneyWithin(d.amount,p.amount)||d.amount===0||!moneyWithin(d.amount_deducted,p.amount)||!['open','under_review','won','lost','closed'].includes(d.status)||!['fraud','retrieval','chargeback','pre_arbitration','arbitration'].includes(d.phase))throw Error('razorpay_review_dispute_mismatch');
    matches.push({id:d.id,amountPaise:d.amount,amountDeductedPaise:d.amount_deducted,status:d.status,phase:d.phase});
   }
   return {rows:matches,hasMore:items.length===REVIEW_PAGE};
  })
 ]);
 const refundPage=refundResult.status==='fulfilled'?refundResult.value:null,disputePage=disputeResult.status==='fulfilled'?disputeResult.value:null;
 const refunds=refundPage?.rows??null,disputes=disputePage?.rows??null;
 return {paymentId:pid,currency:'INR',amountPaise:p.amount,paymentStatus:p.status,refundedPaise:refunded,refundStatus,refunds,disputes,
  refundCoverage:refunds===null?'unavailable':'bounded_page',disputeCoverage:disputes===null?'unavailable':'bounded_account_page',
  providerPage:{offset,limit:REVIEW_PAGE,refundHasMore:refundPage?.hasMore??null,disputeHasMore:disputePage?.hasMore??null},
  checkedAt:iso(now),creditsAllocated:row.state==='credited',walletChanged:false,settlementVerified:false};
}

const SETTLEMENT_PAGE=50;
const settlementPrefixes={payment:'pay_',refund:'rfnd_',transfer:'trf_',adjustment:'adj_'};
function settlementUtr(value){
 if(value===undefined||value===null||value==='')return null;
 if(typeof value!=='string'||value.length>80||value!==value.trim()||/[\u0000-\u0020\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value))throw Error('razorpay_settlement_utr_mismatch');
 return value;
}
function settlementRecord(v){
 const prefix=settlementPrefixes[v?.type];
 if(!prefix||!validId(v.entity_id,prefix)||v.currency!=='INR'||
    !moneyWithin(v.amount,1000000000000)||v.amount===0||
    !moneyWithin(v.debit,1000000000000)||!moneyWithin(v.credit,1000000000000)||
    !moneyWithin(v.fee,1000000000000)||!moneyWithin(v.tax,1000000000000)||
    typeof v.settled!=='boolean'||typeof v.on_hold!=='boolean'||
    !Number.isSafeInteger(v.created_at)||v.created_at<1)throw Error('razorpay_settlement_record_mismatch');
 const settlementId=v.settlement_id??null,settledAt=v.settled_at??null,paymentId=v.payment_id??null,orderId=v.order_id??null,utr=settlementUtr(v.settlement_utr);
 if(settlementId!==null&&!validId(settlementId,'setl_'))throw Error('razorpay_settlement_id_mismatch');
 if(orderId!==null&&!validId(orderId,'order_'))throw Error('razorpay_settlement_order_id_mismatch');
 if(paymentId!==null&&!validId(paymentId,'pay_'))throw Error('razorpay_settlement_payment_id_mismatch');
 if(settledAt!==null&&(!Number.isSafeInteger(settledAt)||settledAt<1))throw Error('razorpay_settlement_date_mismatch');
 if(v.type==='payment'&&paymentId!==null&&paymentId!==v.entity_id)throw Error('razorpay_settlement_payment_id_mismatch');
 if(v.settled&&(!settlementId||!settledAt||settledAt<v.created_at))throw Error('razorpay_settlement_evidence_incomplete');
 return {id:v.entity_id,type:v.type,amountPaise:v.amount,debitPaise:v.debit,creditPaise:v.credit,
  feePaise:v.fee,taxPaise:v.tax,currency:v.currency,settled:v.settled,onHold:v.on_hold,
  createdAt:v.created_at,settledAt,settlementId,settlementUtr:utr,paymentId,orderId};
}
function settlementCollection(data,paymentId){
 if(data?.entity!=='collection'||!Array.isArray(data.items)||data.count!==data.items.length||data.items.length>SETTLEMENT_PAGE)throw Error('razorpay_settlement_collection_mismatch');
 // Filter merchant-wide rows before parsing; never return unrelated transactions.
 return data.items.filter(x=>(x?.type==='payment'&&x.entity_id===paymentId)||(['refund','transfer'].includes(x?.type)&&x.payment_id===paymentId)).map(settlementRecord);
}
// A combined report is a transaction-to-settlement mapping, not independent
// evidence that the corresponding settlement entity is processed. Match the
// second GET by exact ID and UTR; keep bank credit unconfirmed at all times.
// The aggregate settlement amount covers other purchases, so never expose it
// as this tenant's individual payment amount or infer fee arithmetic from it.
async function settlementDetailEvidence(c,payment,{now,fetcher}){
 if(!payment.settled||payment.onHold||!payment.settlementUtr||payment.settledAt>Math.floor(now/1000))
  return {state:'report_incomplete',providerStatus:null,settlementAmountPaise:null,settlementFeePaise:null,settlementTaxPaise:null};
 let detail;
 try{detail=await vendor(c,'settlements/'+payment.settlementId,{fetcher})}
 catch{return {state:'detail_unavailable',providerStatus:null,settlementAmountPaise:null,settlementFeePaise:null,settlementTaxPaise:null}}
 try{
  if(detail?.entity!=='settlement'||detail.id!==payment.settlementId||!['created','processed','failed'].includes(detail.status)||
    !moneyWithin(detail.amount,1000000000000)||!moneyWithin(detail.fees,1000000000000)||!moneyWithin(detail.tax,1000000000000)||
    !Number.isSafeInteger(detail.created_at)||detail.created_at<1||detail.created_at>Math.floor(now/1000))
   throw Error('razorpay_settlement_detail_mismatch');
  const totals={settlementAmountPaise:detail.amount,settlementFeePaise:detail.fees,settlementTaxPaise:detail.tax};
  const utr=settlementUtr(detail.utr);
  if(detail.status!=='processed')return {state:'detail_not_processed',providerStatus:detail.status,...totals};
  if(!utr||utr!==payment.settlementUtr)return {state:'detail_mismatch',providerStatus:detail.status,...totals};
  return {state:'verified',providerStatus:detail.status,...totals};
 }catch{return {state:'detail_mismatch',providerStatus:null,settlementAmountPaise:null,settlementFeePaise:null,settlementTaxPaise:null}}
}
function settlementDay(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const [year,month,day]=value.split('-').map(Number),date=new Date(Date.UTC(year,month-1,day));
 if(year<2000||year>2100||month<1||month>12||day<1||day>31||
    date.getUTCFullYear()!==year||date.getUTCMonth()+1!==month||date.getUTCDate()!==day)return null;
 return {year,month,day};
}
export async function handleRazorpaySettlementRecon(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 const url=new URL(req.url);if(url.pathname!=='/v1/human/credits/settlement-recon')return null;
 if(req.method!=='POST')return err('method not allowed',405);
 if(url.search||!mutationOriginAllowed(req))return err('same origin required',403);
 const db=env.CONTROL_DB,c=config(env);if(!db||!c)return err('Razorpay settlement reconciliation is not configured',503);
 let d;
 try{
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid request');
  d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)));
 }catch{return err('invalid request')}
 const keys=['tenantId','purchaseId','settlementDate',...(d&&Object.hasOwn(d,'offset')?['offset']:[])];
 if(!exact(d,keys)||typeof d.tenantId!=='string'||!UUID.test(d.tenantId)||
    typeof d.purchaseId!=='string'||!UUID.test(d.purchaseId)||!settlementDay(d.settlementDate)||
    Object.hasOwn(d,'offset')&&(!Number.isSafeInteger(d.offset)||d.offset<0||d.offset>10000||d.offset%SETTLEMENT_PAGE!==0))return err('invalid settlement reconciliation request');
 try{
  if(user?.globalRole!=='super_admin'||!await currentSuperAdminMfa(db,user,now))return err('current MFA Super Admin required',403);
  const topup=await db.prepare("SELECT topup_id AS purchase_id,tenant_id,account_id,payment_id,order_id,amount_paise,state FROM razorpay_topup_links WHERE topup_id=? AND tenant_id=? AND account_id=? AND state IN('captured','credited')").bind(d.purchaseId,d.tenantId,c.account).first();
  const recurring=await db.prepare("SELECT c.id AS purchase_id,c.tenant_id,s.account_id,c.payment_id,c.order_id,c.amount_paise,c.state FROM razorpay_subscription_charges c JOIN razorpay_subscriptions s ON s.id=c.subscription_id AND s.tenant_id=c.tenant_id WHERE c.id=? AND c.tenant_id=? AND s.account_id=? AND c.state IN('captured','credited')").bind(d.purchaseId,d.tenantId,c.account).first();
  if(topup&&recurring)throw Error('razorpay_settlement_purchase_identity_conflict');
  const purchase=topup||recurring;
  if(!purchase)return err('verified Razorpay purchase not found',404);
  if(!validId(purchase.payment_id,'pay_')||!validId(purchase.order_id,'order_')||!Number.isSafeInteger(purchase.amount_paise)||purchase.amount_paise<1)return err('verified Razorpay payment identity unavailable',409);
  const day=settlementDay(d.settlementDate),offset=d.offset??0;
  const query=new URLSearchParams({year:String(day.year),month:String(day.month).padStart(2,'0'),day:String(day.day).padStart(2,'0'),count:String(SETTLEMENT_PAGE),skip:String(offset)});
  const report=await vendor(c,'settlements/recon/combined?'+query.toString(),{fetcher});
  const transactions=settlementCollection(report,purchase.payment_id);
  if(new Set(transactions.map(x=>x.id)).size!==transactions.length||transactions.some(x=>x.orderId!==null&&x.orderId!==purchase.order_id))throw Error('razorpay_settlement_scope_mismatch');
  const paymentRows=transactions.filter(x=>x.type==='payment');
  const payment=paymentRows.length===1?paymentRows[0]:null;
  const amountMatches=!!payment&&payment.amountPaise===purchase.amount_paise;
  const orderMatches=!!payment&&payment.orderId===purchase.order_id;
  const settlementEvidence=amountMatches&&orderMatches?await settlementDetailEvidence(c,payment,{now,fetcher}):{state:'not_matched',providerStatus:null};
  return json({tenantId:d.tenantId,purchaseId:d.purchaseId,paymentId:purchase.payment_id,purchaseState:purchase.state,
   amountPaise:purchase.amount_paise,settlementDate:d.settlementDate,transactions:transactions.map(x=>({...x,amountMatches:x.type==='payment'?x.amountPaise===purchase.amount_paise:null})),
   providerPage:{offset,limit:SETTLEMENT_PAGE,scanned:report.items.length,hasMore:report.items.length===SETTLEMENT_PAGE},
   amountMatches,orderMatches,settlementEvidence,settlementVerified:settlementEvidence.state==='verified',bankCreditConfirmed:false,walletChanged:false,checkedAt:iso(now),
   notice:'Razorpay report and settlement entity are provider evidence only. Match the settlement UTR and batch total against the bank statement separately; no wallet balance changed.'});
 }catch(e){
  console.error('Razorpay settlement reconciliation unavailable',String(e?.name||'error'));
  return err('Settlement report not confirmed. Check the settlement date and retry.',503);
 }
}
async function authorized(db,user,tid,now){
 if(!user?.id||typeof user.token_hash!=='string'||!/^[a-f0-9]{64}$/.test(user.token_hash))return false;
 const admin=user.globalRole==='super_admin';
 if(admin)return currentSuperAdminMfa(db,user,now);
 if(!await requireMembership(db,user,tid,true))return false;
 return !!await db.prepare("SELECT 1 AS ok FROM human_users u JOIN human_sessions s ON s.user_id=u.id WHERE u.id=? AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?").bind(user.id,user.token_hash,now).first();
}
export async function handleRazorpayTopup(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 const url=new URL(req.url);if(url.pathname!==BASE)return null;
 if(req.method!=='POST')return err('method not allowed',405);
 if(url.search||!mutationOriginAllowed(req))return err('same origin required',403);
 const db=env.CONTROL_DB,c=config(env);if(!db)return err('Payment data unavailable',503);
 let d;
 try{
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid request');
  d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)));
 }catch{return err('invalid request')}
 const historyAction=d?.action==='adjustments',pageAction=d?.action==='reconcile';
 const keys=['tenantId','id','action',...(historyAction&&Object.hasOwn(d,'cursor')?['cursor']:[]),...(pageAction&&Object.hasOwn(d,'offset')?['offset']:[])];
 if(!exact(d,keys)||typeof d.tenantId!=='string'||typeof d.id!=='string'||!UUID.test(d.tenantId)||!UUID.test(d.id)||!['create','refresh','reconcile','adjustments'].includes(d.action))return err('invalid request');
 if(historyAction&&Object.hasOwn(d,'cursor')&&(!exact(d.cursor,['beforeAt','beforeDigest'])||!Number.isSafeInteger(d.cursor.beforeAt)||d.cursor.beforeAt<1||typeof d.cursor.beforeDigest!=='string'||!/^[a-f0-9]{64}$/.test(d.cursor.beforeDigest)))return err('invalid history cursor');
 if(pageAction&&Object.hasOwn(d,'offset')&&(!Number.isSafeInteger(d.offset)||d.offset<0||d.offset>10000||d.offset%REVIEW_PAGE!==0))return err('invalid provider page');
 if(!historyAction&&!c)return err('Razorpay live configuration is not connected',503);
 try{
  if(!await authorized(db,user,d.tenantId,now))return err('forbidden',403);
  const q=await db.prepare('SELECT * FROM tenant_credit_topups WHERE tenant_id=? AND id=?').bind(d.tenantId,d.id).first();
  if(!q)return err('top-up not found',404);
  let row=await read(db,d.id);
  if(row&&row.tenant_id!==d.tenantId)return err('top-up not found',404);
  if(d.action==='reconcile'||d.action==='adjustments'){
   if(user.globalRole!=='super_admin')return err('forbidden',403);
   if(!row||!['captured','credited'].includes(row.state))return err('A verified capture is required for review',409);
   const history=await adjustmentHistory(db,row,d.cursor??null);
   if(d.action==='adjustments')return json({adjustmentHistory:history,walletChanged:false,settlementVerified:false});
   return json({...await reviewPayment(row,c,{now,fetcher,offset:d.offset??0}),adjustmentHistory:history});
  }
  if(row){
   // Creating, ready and captured links are recovered via read-only API.
   row=await refreshLink(db,row,c,{now,fetcher});
   return json(report(row,c));
  }
  if(d.action!=='create')return err('checkout has not been created',409);
  if(user.globalRole==='super_admin'||!c.enabled)return err('Client checkout is not enabled',403);
  if(q.state!=='quoted'||q.quoted_paise<100||Date.parse(q.quote_expires_at)<now+120000)return err('An active INR quote of at least 1 rupee is required',409);
  const expires=Math.floor(Date.parse(q.quote_expires_at)/1000),stamp=iso(now);
  // Recheck current membership, session, quote and tenant in the claim.
  const result=await db.prepare("INSERT INTO razorpay_topup_links(topup_id,tenant_id,account_id,amount_paise,purchased_seconds,expires_at,created_at,created_by) SELECT q.id,q.tenant_id,?,q.quoted_paise,q.requested_seconds,?,?,? FROM tenant_credit_topups q JOIN tenants t ON t.id=q.tenant_id WHERE q.id=? AND q.tenant_id=? AND q.state='quoted' AND q.quoted_paise=? AND q.quote_expires_at=? AND t.status IN('trial','active') AND EXISTS(SELECT 1 FROM tenant_memberships m JOIN human_users u ON u.id=m.user_id JOIN human_sessions s ON s.user_id=u.id WHERE m.tenant_id=q.tenant_id AND m.user_id=? AND m.role='client_admin' AND m.status='active' AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?) ON CONFLICT DO NOTHING RETURNING topup_id").bind(c.account,expires,stamp,user.id,q.id,q.tenant_id,q.quoted_paise,q.quote_expires_at,user.id,user.token_hash,now).first();
  row=await read(db,d.id);if(!row)return err('quote changed; refresh',409);
  if(!result)return json(report(row,c));
  // Unique reference_id, one writer. No customer contact details or
  // automated notifications. Provider owns card/UPI input and capture.
  const l=await vendor(c,'payment_links',{fetcher,body:{amount:row.amount_paise,currency:'INR',accept_partial:false,upi_link:false,expire_by:row.expires_at,reference_id:row.topup_id,description:'AR3D AI Calling - '+row.purchased_seconds/60+' prepaid calling minutes',notify:{sms:false,email:false,whatsapp:false},reminder_enable:false,callback_url:'https://aicalling.ar3dstudio.in/app/razorpay-return',callback_method:'get'}});
  row=await rememberLink(db,row,l);return json(report(row,c),201);
 }catch(e){
  console.error('Razorpay checkout requires reconciliation',String(e?.name||'error'));
  return err('Razorpay status not confirmed. Refresh payment status; do not pay again.',503);
 }
}
export async function validRazorpaySignature(bytes,signature,secretValue){
 if(typeof signature!=='string'||!/^[a-fA-F0-9]{64}$/.test(signature))return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secretValue),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const sig=Uint8Array.from(signature.match(/../g),v=>parseInt(v,16));
 return crypto.subtle.verify('HMAC',key,sig,bytes);
}
const adjustmentKinds=new Set(['refund.created','refund.processed','refund.failed','refund.speed_changed','payment.dispute.created','payment.dispute.won','payment.dispute.lost','payment.dispute.closed','payment.dispute.under_review','payment.dispute.action_required']);
// Called only after signature and merchant verification. Store minimal evidence,
// not customer PII, payment instrument data or raw payload. History is not a
// current status, settlement confirmation or authorization to alter credits.
async function recordAdjustment(db,c,event,bytes,now){
 const refund=event.event.startsWith('refund.'),v=event.payload?.[refund?'refund':'dispute']?.entity;
 if(v?.entity!==(refund?'refund':'dispute')||!validId(v.id,refund?'rfnd_':'disp_')||!validId(v.payment_id,'pay_')||v.currency!=='INR'||!Number.isSafeInteger(v.amount)||v.amount<1||!Number.isSafeInteger(event.created_at)||event.created_at<1||event.created_at>Math.floor(now/1000)+300)return err('invalid adjustment event');
 const topup=await db.prepare("SELECT * FROM razorpay_topup_links WHERE payment_id=? AND account_id=? AND state IN('captured','credited')").bind(v.payment_id,c.account).first();
 const recurring=await db.prepare("SELECT c.*,s.account_id FROM razorpay_subscription_charges c JOIN razorpay_subscriptions s ON s.id=c.subscription_id AND s.tenant_id=c.tenant_id WHERE c.payment_id=? AND s.account_id=?").bind(v.payment_id,c.account).first();
 if(topup&&recurring)throw Error('adjustment payment identity conflict');
 const row=topup||recurring;
 if(!row)return json({ignored:true}); // unrelated or not-yet-verified payment
 if(v.amount>row.amount_paise)return err('adjustment amount mismatch',409);
 const p=event.payload?.payment?.entity;
 if(p&&(p.id!==v.payment_id||p.order_id!==row.order_id||p.amount!==row.amount_paise||p.currency!=='INR'||recurring&&p.invoice_id!==row.invoice_id))return err('adjustment payment mismatch',409);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 const insert=recurring?"INSERT INTO razorpay_subscription_adjustment_events(account_id,event_digest,charge_id,tenant_id,payment_id,object_id,kind,amount_paise,provider_created_at,received_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(account_id,event_digest) DO NOTHING":"INSERT INTO razorpay_adjustment_events(account_id,event_digest,topup_id,tenant_id,payment_id,object_id,kind,amount_paise,provider_created_at,received_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(account_id,event_digest) DO NOTHING";
 await db.prepare(insert).bind(c.account,digest,recurring?row.id:row.topup_id,row.tenant_id,row.payment_id,v.id,event.event,v.amount,event.created_at,iso(now)).run();
 return json({received:true,walletChanged:false});
}
async function adjustmentHistory(db,row,cursor=null){
 const recurring=!!row.subscription_id;
 const args=[row.tenant_id,recurring?row.id:row.topup_id,row.account_id,row.payment_id];
 const where=cursor?' AND (provider_created_at<? OR (provider_created_at=? AND event_digest>?))':'';
 if(cursor)args.push(cursor.beforeAt,cursor.beforeAt,cursor.beforeDigest);
 const data=await db.prepare("SELECT object_id,kind,amount_paise,provider_created_at,received_at,event_digest FROM "+(recurring?'razorpay_subscription_adjustment_events WHERE tenant_id=? AND charge_id=?':'razorpay_adjustment_events WHERE tenant_id=? AND topup_id=?')+" AND account_id=? AND payment_id=?"+where+" ORDER BY provider_created_at DESC,event_digest LIMIT 51").bind(...args).all();
 const rows=data.results,visible=rows.slice(0,50),last=visible.at(-1),hasMore=rows.length>50;
 return {events:visible.map(v=>({objectId:v.object_id,kind:v.kind,amountPaise:v.amount_paise,providerCreatedAt:v.provider_created_at,receivedAt:v.received_at})),hasMore,nextCursor:hasMore?{beforeAt:last.provider_created_at,beforeDigest:last.event_digest}:null};
}

export async function handleRazorpayWebhook(req,env,{now=Date.now(),fetcher=fetch}={}){
 const url=new URL(req.url);if(url.pathname!==HOOK)return null;
 if(req.method!=='POST')return err('method not allowed',405);
 const c=config(env),db=env.CONTROL_DB;if(!c||!db)return err('Razorpay not connected',503);
 if(url.search)return err('invalid webhook');
 let bytes,event;
 try{
  bytes=await readBoundedBytes(req,131072);
  if(!await validRazorpaySignature(bytes,req.headers.get('x-razorpay-signature'),c.webhook))return err('invalid signature',401);
  event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch{return err('invalid webhook')}
 if(event?.account_id!==c.account||event.entity!=='event')return err('invalid merchant',403);
 if(['subscription.authenticated','subscription.activated','subscription.charged','subscription.completed','subscription.updated','subscription.pending','subscription.halted','subscription.paused','subscription.resumed','subscription.cancelled'].includes(event.event)){
  try{return await subscriptionWebhook(db,c,event,{now,fetcher,vendor})}catch{console.error('Recurring payment verification pending');return err('Recurring payment verification pending',503)}
 }
 if(adjustmentKinds.has(event.event)){
  try{const result=await recordAdjustment(db,c,event,bytes,now);if(!result.ok)return result;const recovery=await automaticRefundRecovery(db,env,c,event,{now,fetcher,vendor});return recovery?json({received:true,refundRecovery:recovery}):result}
  catch{console.error('Razorpay adjustment evidence unavailable');return err('adjustment evidence pending',503)}
 }
 if(!['payment_link.paid','payment_link.expired','payment_link.cancelled'].includes(event.event))return json({ignored:true});
 const l=event.payload?.payment_link?.entity,p=event.payload?.payment?.entity;
 if(typeof l?.reference_id!=='string'||!UUID.test(l.reference_id)||!validId(l.id,'plink_'))return json({ignored:true});
 if(event.event==='payment_link.paid'&&!validId(p?.id,'pay_'))return err('invalid payment event');
 try{
  const row=await read(db,l.reference_id);if(!row)return json({ignored:true});
  if(row.account_id!==c.account||row.link_id&&row.link_id!==l.id)return err('link mismatch',409);
  if(row.state==='credited'){
   if(event.event==='payment_link.paid'&&row.payment_id!==p.id)return err('payment mismatch',409);
   return json({received:true,creditsAllocated:true});
  }
  const next=await refreshLink(db,row,c,{now,fetcher,webhookLink:l.id,webhookPayment:event.event==='payment_link.paid'?p.id:null});
  if(event.event==='payment_link.paid'&&next.state!=='credited'&&next.state!=='captured')return err('payment verification pending',503);
  // Captured is durably recorded even if wallet allocation requires repair.
  // A future refresh rechecks Razorpay before attempting credit.
  return json({received:true,creditsAllocated:next.state==='credited',allocationPending:next.state==='captured'});
 }catch(e){console.error('Razorpay webhook reconciliation required',String(e?.name||'error'));return err('payment verification pending',503)}
}

const MONTHLY='/v1/human/credits/razorpay-monthly-plans';
const monthlyView=p=>({id:p.id,providerPlanId:p.provider_plan_id,name:p.name,amountPaise:p.amount_paise,purchasedSeconds:p.purchased_seconds,totalCount:p.total_count,state:p.state,verifiedAt:p.verified_at,retiredAt:p.retired_at});
const adminMfaSql="EXISTS(SELECT 1 FROM human_users u JOIN human_sessions s ON s.user_id=u.id JOIN human_mfa_settings m ON m.user_id=u.id WHERE u.id=? AND u.global_role='super_admin' AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at)";
// Verify a merchant-owned monthly plan using GET only. Creating mandates,
// invoices or debiting a customer is intentionally not possible on this route.
export async function handleRazorpayMonthlyPlans(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 const url=new URL(req.url);if(url.pathname!==MONTHLY)return null;
 if(!['GET','POST'].includes(req.method))return err('method not allowed',405);
 const db=env.CONTROL_DB,c=config(env);
 if(!db)return err('monthly plans unavailable',503);
 if(user?.globalRole!=='super_admin'||!user.id||!(/^[a-f0-9]{64}$/.test(user.token_hash||'')))return err('current Super Admin MFA required',403);
 try{
  if(!await currentSuperAdminMfa(db,user,now))return err('current Super Admin MFA required',403);
  if(req.method==='GET'){
   const keys=[...url.searchParams.keys()],offset=url.searchParams.get('offset')??'0';
   if(keys.length>1||keys.some(k=>k!=='offset')||!/^\d{1,5}$/.test(offset))return err('invalid query');
   const rows=(await db.prepare("SELECT * FROM razorpay_monthly_plans ORDER BY CASE WHEN state='prepared' THEN 0 ELSE 1 END,verified_at DESC,id LIMIT 51 OFFSET ?").bind(Number(offset)).all()).results;
   return json({plans:rows.slice(0,50).map(monthlyView),hasMore:rows.length>50,providerConfigured:!!c,mandateCreationEnabled:false});
  }
  if(url.search||!mutationOriginAllowed(req))return err('same origin required',403);
  let d;
  try{
   if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid request');
   d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)));
  }catch{return err('invalid request')}
  if(typeof d?.id!=='string'||!UUID.test(d.id)||!['prepare','retire'].includes(d.action))return err('invalid monthly plan request');
  const read=()=>db.prepare('SELECT * FROM razorpay_monthly_plans WHERE id=?').bind(d.id).first(),stamp=iso(now),auth=[user.id,user.token_hash,now];
  let row=await read();
  if(d.action==='retire'){
   if(!exact(d,['id','action']))return err('invalid retirement request');
   if(!row)return err('plan not found',404);
   if(row.state==='prepared')await db.prepare("UPDATE razorpay_monthly_plans SET state='retired',retired_by=?,retired_at=? WHERE id=? AND state='prepared' AND "+adminMfaSql).bind(user.id,stamp,d.id,...auth).run();
   row=await read();
   return row?.state==='retired'?json({plan:monthlyView(row),mandateCreationEnabled:false}):err('monthly plan changed',409);
  }
  if(!exact(d,['id','action','providerPlanId','name','amountPaise','purchasedSeconds','totalCount'])||!validId(d.providerPlanId,'plan_')||typeof d.name!=='string'||d.name.trim()!==d.name||d.name.length<2||d.name.length>80||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(d.name)||!Number.isSafeInteger(d.amountPaise)||d.amountPaise<100||d.amountPaise>1000000000||!Number.isSafeInteger(d.purchasedSeconds)||d.purchasedSeconds<60||d.purchasedSeconds>6000000||d.purchasedSeconds%60!==0||!Number.isSafeInteger(d.totalCount)||d.totalCount<1||d.totalCount>12)return err('invalid monthly plan');
  if(!c)return err('Razorpay live configuration is not connected',503);
  const same=p=>p&&p.account_id===c.account&&p.provider_plan_id===d.providerPlanId&&p.name===d.name&&p.amount_paise===d.amountPaise&&p.purchased_seconds===d.purchasedSeconds&&p.total_count===d.totalCount&&p.created_by===user.id;
  if(row)return same(row)?json({plan:monthlyView(row),mandateCreationEnabled:false}):err('plan changed',409);
  const p=await vendor(c,'plans/'+d.providerPlanId,{fetcher});
  if(p?.entity!=='plan'||p.id!==d.providerPlanId||p.period!=='monthly'||p.interval!==1||p.item?.amount!==d.amountPaise||p.item?.currency!=='INR')return err('Razorpay plan amount, currency or period does not match',409);
  const saved=await db.prepare("INSERT INTO razorpay_monthly_plans(id,account_id,provider_plan_id,name,amount_paise,purchased_seconds,total_count,verified_at,created_by) SELECT ?,?,?,?,?,?,?,?,? WHERE "+adminMfaSql+" AND (SELECT COUNT(*) FROM razorpay_monthly_plans WHERE state='prepared')<30 ON CONFLICT DO NOTHING RETURNING id").bind(d.id,c.account,d.providerPlanId,d.name,d.amountPaise,d.purchasedSeconds,d.totalCount,stamp,user.id,...auth).first();
  row=await read();if(!same(row))return err('monthly plan changed or already prepared',409);
  return json({plan:monthlyView(row),mandateCreationEnabled:false},saved?201:200);
 }catch(e){console.error('Razorpay monthly plan verification unavailable',String(e?.name||'error'));return err('Monthly plan verification unavailable',503)}
}

export function handleRazorpaySubscriptions(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 return handleSubscriptions(req,env,user,{now,fetcher,c:config(env),vendor});
}

export function handleRazorpayRefundRecovery(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 return handleRefundRecovery(req,env,user,{now,fetcher,c:config(env),vendor});
}

export const razorpayRecoveryConfigured=env=>!!config(env);
export async function runRazorpayRecoveryTick(env,{now=Date.now(),fetcher=fetch}={}){
 const db=env.CONTROL_DB,c=config(env);if(!db||!c)return {processed:0};
 return runReconcileJob(db,c.account,env.AR3D_RAZORPAY_REFUND_RECOVERY_ENABLED==='true',async job=>{
  if(job.kind==='subscription')return reconcileSubscriptionJob(db,c,job,{now,fetcher,vendor});
  if(job.kind==='refund')return reconcileRefundJob(db,env,c,job,{now,fetcher,vendor});
  const row=await read(db,job.object_id);
  if(!row||row.tenant_id!==job.tenant_id||row.account_id!==c.account)throw Error('topup recovery scope mismatch');
  if(['credited','closed'].includes(row.state))return {outcome:'recovered',delay:null};
  const next=await refreshLink(db,row,c,{now,fetcher});
  if(['credited','closed'].includes(next.state))return {outcome:'recovered',delay:null};
  if(next.state==='creating'&&now>next.expires_at*1000+7*86400000)return {outcome:'review_required',delay:null};
  return next.state==='captured'?{outcome:'pending_credits',delay:3600000}:{outcome:'waiting',delay:900000};
 },{now});
}
// Direct dispute-ID lookup for both one-time and recurring credited purchases.
// No dispute acceptance, evidence submission, refund initiation or wallet debit.
export async function handleRazorpayPurchaseAdjustments(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 const u=new URL(req.url);
 if(u.pathname!=='/v1/human/credits/payment-adjustments')return null;
 if(req.method!=='POST')return err('method not allowed',405);
 if(u.search||!mutationOriginAllowed(req))return err('same origin required',403);
 const db=env.CONTROL_DB,c=config(env);
 if(!db)return err('adjustment history unavailable',503);
 if(user?.globalRole!=='super_admin'||!user.id||!await currentSuperAdminMfa(db,user,now))return err('current Super Admin MFA required',403);
 try{
  let d;
  try{if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid request');d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)))}catch{return err('invalid request')}
  if(typeof d?.tenantId!=='string'||!UUID.test(d.tenantId)||typeof d.purchaseId!=='string'||!UUID.test(d.purchaseId)||!['history','dispute','review'].includes(d.action))return err('invalid purchase adjustment request');
  const keys=['tenantId','purchaseId','action',...(d.action==='history'&&Object.hasOwn(d,'cursor')?['cursor']:[]),...(d.action==='dispute'?['disputeId']:[]),...(d.action==='review'&&Object.hasOwn(d,'offset')?['offset']:[])];
  if(!exact(d,keys)||d.action==='dispute'&&!validId(d.disputeId,'disp_')||d.action==='review'&&Object.hasOwn(d,'offset')&&(!Number.isSafeInteger(d.offset)||d.offset<0||d.offset>10000||d.offset%REVIEW_PAGE!==0)||d.action==='history'&&Object.hasOwn(d,'cursor')&&(!exact(d.cursor,['beforeAt','beforeDigest'])||!Number.isSafeInteger(d.cursor.beforeAt)||d.cursor.beforeAt<1||typeof d.cursor.beforeDigest!=='string'||!/^[a-f0-9]{64}$/.test(d.cursor.beforeDigest)))return err('invalid adjustment request');
  const p=await readRecordedCreditPurchase(db,d.tenantId,d.purchaseId);
  if(!p||p.actor!=='system:razorpay')return err('verified gateway purchase not found',404);
  const top=await db.prepare("SELECT * FROM razorpay_topup_links WHERE tenant_id=? AND topup_id=? AND state='credited'").bind(d.tenantId,d.purchaseId).first();
  const recurring=await db.prepare("SELECT c.*,s.account_id FROM razorpay_subscription_charges c JOIN razorpay_subscriptions s ON s.id=c.subscription_id AND s.tenant_id=c.tenant_id WHERE c.tenant_id=? AND c.id=? AND c.state='credited'").bind(d.tenantId,d.purchaseId).first();
  const row=top||recurring;
  if(!row||top&&recurring||row.payment_id!==p.payment_id||row.amount_paise!==p.paid_paise)return err('purchase evidence mismatch',409);
  if(d.action==='history')return json({adjustmentHistory:await adjustmentHistory(db,row,d.cursor??null),walletChanged:false,settlementVerified:false});
  if(!c||row.account_id!==c.account)return err('Razorpay merchant configuration unavailable',503);
  if(d.action==='review')return json(await reviewPayment(row,c,{now,fetcher,offset:d.offset??0}));
  const x=await vendor(c,'disputes/'+d.disputeId,{fetcher});
  if(x?.id!==d.disputeId||x.entity!=='dispute'||x.payment_id!==row.payment_id||x.currency!=='INR'||!moneyWithin(x.amount,row.amount_paise)||x.amount===0||!moneyWithin(x.amount_deducted,x.amount)||!['open','under_review','won','lost','closed'].includes(x.status)||!['fraud','retrieval','chargeback','pre_arbitration','arbitration'].includes(x.phase))return err('dispute identity or evidence mismatch',409);
  return json({dispute:{id:x.id,paymentId:x.payment_id,amountPaise:x.amount,amountDeductedPaise:x.amount_deducted,status:x.status,phase:x.phase,respondBy:Number.isSafeInteger(x.respond_by)?x.respond_by:null},checkedAt:iso(now),walletChanged:false,settlementVerified:false});
 }catch{console.error('Payment adjustment review unavailable');return err('Payment adjustment review unavailable',503)}
}

export function handleRazorpayChargebackRecovery(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 return handleChargebackRecovery(req,env,user,{now,fetcher,c:config(env),vendor});
}
export async function handleRazorpayRecoveryStatus(req,env,user,{now=Date.now()}={}){
 const u=new URL(req.url);if(u.pathname!=='/v1/human/credits/billing-recovery')return null;
 if(req.method!=='GET')return err('method not allowed',405);
 const db=env.CONTROL_DB,c=config(env);
 if(!db)return err('billing recovery unavailable',503);
 if(user?.globalRole!=='super_admin'||!user.id||!await currentSuperAdminMfa(db,user,now))return err('current Super Admin MFA required',403);
 const tid=u.searchParams.get('tenantId'),offset=u.searchParams.get('offset')??'0',keys=[...u.searchParams.keys()];
 if(!UUID.test(tid||'')||!/^\d{1,6}$/.test(offset)||keys.some(k=>!['tenantId','offset'].includes(k)||u.searchParams.getAll(k).length!==1))return err('invalid recovery query');
 try{
  const rows=(await db.prepare("SELECT kind,object_id,account_id,due_ms,attempts,lease_until,last_outcome,checked_ms FROM razorpay_reconcile_jobs WHERE tenant_id=? ORDER BY CASE WHEN due_ms IS NULL THEN 1 ELSE 0 END,due_ms,kind,object_id LIMIT 51 OFFSET ?").bind(tid,Number(offset)).all()).results;
  return json({jobs:rows.slice(0,50).map(x=>({kind:x.kind,id:x.object_id,dueMs:x.due_ms,attempts:x.attempts,leased:x.lease_until!==null&&x.lease_until>now,outcome:x.last_outcome,checkedMs:x.checked_ms,merchantMatched:c?.account===x.account_id,eligible:!!c&&c.account===x.account_id&&(x.kind!=='refund'||env.AR3D_RAZORPAY_REFUND_RECOVERY_ENABLED==='true')})),hasMore:rows.length>50,gatewayConfigured:!!c,queueConfigured:typeof env.BEHAVIOR_TICKS?.send==='function',refundRecoveryEnabled:env.AR3D_RAZORPAY_REFUND_RECOVERY_ENABLED==='true'});
 }catch{return err('billing recovery unavailable',503)}
}
