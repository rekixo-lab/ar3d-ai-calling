// Reconcile actual processed refunds, never issue a provider refund. Only the
// immutable purchase and current provider evidence can determine the recovery.
import {currentSuperAdminMfa,mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {readRecordedCreditPurchase} from './credit-receipts.mjs';
import {minutePosition} from './minute-holds.mjs';
import {enqueueRefundReconciliation} from './razorpay-reconcile-work.mjs';
const BASE='/v1/human/credits/refund-recovery';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const id=(v,p)=>typeof v==='string'&&v.length<=80&&new RegExp('^'+p+'[A-Za-z0-9]+$').test(v);
const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const iso=n=>new Date(n).toISOString();
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const fail=(error,status=400)=>json({error},status);
const autoEnabled=env=>env.AR3D_RAZORPAY_REFUND_RECOVERY_ENABLED==='true';
async function source(db,tid,purchaseId){
 const p=await readRecordedCreditPurchase(db,tid,purchaseId);
 if(!p||p.actor!=='system:razorpay'||!id(p.payment_id,'pay_'))return null;
 const r=await db.prepare("SELECT account_id,order_id,payment_id FROM razorpay_topup_links WHERE topup_id=? AND tenant_id=? AND state='credited'").bind(p.id,tid).first();
 const s=await db.prepare("SELECT x.account_id,c.order_id,c.payment_id FROM razorpay_subscription_charges c JOIN razorpay_subscriptions x ON x.id=c.subscription_id AND x.tenant_id=c.tenant_id WHERE c.id=? AND c.tenant_id=? AND c.state='credited'").bind(p.id,tid).first();
 const evidence=r||s;
 if(!evidence||r&&s||evidence.payment_id!==p.payment_id||!id(evidence.order_id,'order_'))throw Error('refund purchase scope conflict');
 return {...p,account_id:evidence.account_id,order_id:evidence.order_id};
}
async function verify(db,p,c,vendor,fetcher,now){
 if(p.account_id!==c.account)throw Error('refund merchant mismatch');
 const pid=p.payment_id,remote=await vendor(c,'payments/'+pid,{fetcher});
 if(remote?.id!==pid||remote.order_id!==p.order_id||remote.amount!==p.paid_paise||remote.currency!=='INR'||!['captured','refunded'].includes(remote.status)||!Number.isSafeInteger(remote.amount_refunded)||remote.amount_refunded<0||remote.amount_refunded>p.paid_paise||p.subscription_invoice_id&&remote.invoice_id!==p.subscription_invoice_id)throw Error('refund payment mismatch');
 const total=remote.amount_refunded;
 const prior=await db.prepare('SELECT MAX(refunded_paise) AS n FROM razorpay_refund_recoveries WHERE purchase_id=?').bind(p.id).first();
 if(prior.n!==null&&prior.n>total)throw Error('refund total regressed; review required');
 if(total===0)return {total:0,target:0,row:null};
 if(remote.refund_status!==(total===p.paid_paise?'full':'partial'))throw Error('refund status mismatch');
 const seen=new Set(),processed=[];
 let complete=false,sum=0;
 for(let skip=0;skip<=100;skip+=20){
  const data=await vendor(c,'payments/'+pid+'/refunds?count=20&skip='+skip,{fetcher});
  if(data?.entity!=='collection'||!Array.isArray(data.items)||data.count!==data.items.length||data.items.length>20)throw Error('refund list unavailable');
  for(const r of data.items){
   if(r?.entity!=='refund'||!id(r.id,'rfnd_')||seen.has(r.id)||r.payment_id!==pid||r.currency!=='INR'||!Number.isSafeInteger(r.amount)||r.amount<1||r.amount>p.paid_paise||!['processed','pending','failed'].includes(r.status))throw Error('refund record mismatch');
   seen.add(r.id);
   if(r.status==='processed'){processed.push([r.id,r.amount]);sum+=r.amount}
  }
  if(data.items.length<20){complete=true;break}
 }
 if(!complete||sum!==total)throw Error('processed refund coverage not confirmed');
 processed.sort((a,b)=>a[0].localeCompare(b[0]));
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(processed)))),x=>x.toString(16).padStart(2,'0')).join('');
 const target=Number(BigInt(p.purchased_seconds)*BigInt(total)/BigInt(p.paid_paise));
 await db.prepare("INSERT INTO razorpay_refund_recoveries(id,purchase_id,tenant_id,account_id,payment_id,refunded_paise,target_seconds,evidence_digest,verified_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(purchase_id,refunded_paise) DO NOTHING").bind(crypto.randomUUID(),p.id,p.tenant_id,c.account,pid,total,target,digest,iso(now)).run();
 const row=await db.prepare('SELECT * FROM razorpay_refund_recoveries WHERE purchase_id=? AND refunded_paise=?').bind(p.id,total).first();
 if(!row||row.tenant_id!==p.tenant_id||row.account_id!==c.account||row.payment_id!==pid||row.target_seconds!==target||row.evidence_digest!==digest)throw Error('refund recovery evidence conflict');
 return {total,target,row};
}
async function position(db,p,v,env){
 const rec=await db.prepare("SELECT COALESCE(SUM(applied_delta_seconds),0) AS n FROM razorpay_refund_recoveries WHERE purchase_id=? AND state='applied'").bind(p.id).first();
 const pos=await minutePosition(db,p.tenant_id),due=Math.max(0,v.target-rec.n);
 return {purchaseId:p.id,paymentId:p.payment_id,paidPaise:p.paid_paise,refundedPaise:v.total,targetSeconds:v.target,recoveredSeconds:rec.n,pendingSeconds:due,uncommittedSeconds:pos.uncommittedSeconds,canRecover:pos.uncommittedSeconds>=due,automaticEnabled:autoEnabled(env),policy:'proportional_pooled_uncommitted_only',walletChanged:false};
}
async function apply(db,p,v,actor,env,now){
 const before=await position(db,p,v,env);
 if(!v.row||v.row.state==='applied'||!before.canRecover)return before;
 // The update and ledger insertion share one SQLite statement. A concurrent
 // hold or recovery can never create a negative or overcommitted balance.
 let changed=false;
 try{
  const q=await db.prepare("UPDATE razorpay_refund_recoveries SET state='applied',applied_delta_seconds=MAX(0,target_seconds-COALESCE((SELECT SUM(r.applied_delta_seconds) FROM razorpay_refund_recoveries r WHERE r.purchase_id=? AND r.state='applied'),0)),applied_by=?,applied_at=? WHERE id=? AND state='verified' AND tenant_id=?").bind(p.id,actor,iso(now),v.row.id,p.tenant_id).run();
  if(q.meta.changes===1){const row=await db.prepare('SELECT applied_delta_seconds FROM razorpay_refund_recoveries WHERE id=? AND tenant_id=?').bind(v.row.id,p.tenant_id).first();changed=(row?.applied_delta_seconds||0)>0;}
 }catch{/* Keep verified evidence pending if credits are committed. */}
 return {...await position(db,p,v,env),walletChanged:changed};
}
export async function handleRefundRecovery(req,env,user,{now,fetcher,c,vendor}){
 const u=new URL(req.url);if(u.pathname!==BASE)return null;
 if(req.method!=='POST')return fail('method not allowed',405);
 if(u.search||!mutationOriginAllowed(req))return fail('same origin required',403);
 const db=env.CONTROL_DB;if(!db||!c)return fail('refund verification unavailable',503);
 if(user?.globalRole!=='super_admin'||!user.id||!(/^[a-f0-9]{64}$/.test(user.token_hash||'')))return fail('current Super Admin MFA required',403);
 try{
  if(!await currentSuperAdminMfa(db,user,now))return fail('current Super Admin MFA required',403);
  let d;
  try{if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return fail('invalid request');d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)))}catch{return fail('invalid request')}
  if(typeof d?.tenantId!=='string'||typeof d?.purchaseId!=='string'||!UUID.test(d.tenantId)||!UUID.test(d.purchaseId)||!['verify','recover'].includes(d.action))return fail('invalid refund recovery request');
  if(d.action==='verify'&&!exact(d,['tenantId','purchaseId','action'])||d.action==='recover'&&(!exact(d,['tenantId','purchaseId','action','expectedRefundedPaise','expectedTargetSeconds','confirmed'])||d.confirmed!==true||!Number.isSafeInteger(d.expectedRefundedPaise)||!Number.isSafeInteger(d.expectedTargetSeconds)))return fail('reviewed recovery confirmation required');
  const p=await source(db,d.tenantId,d.purchaseId);if(!p)return fail('verified gateway purchase not found',404);
  const v=await verify(db,p,c,vendor,fetcher,now);
  if(d.action==='verify')return json(await position(db,p,v,env));
  if(d.expectedRefundedPaise!==v.total||d.expectedTargetSeconds!==v.target)return fail('refund amount changed; verify again',409);
  if(!await currentSuperAdminMfa(db,user,Date.now()))return fail('current Super Admin MFA required',403);
  return json(await apply(db,p,v,user.id,env,now));
 }catch{console.error('Processed refund recovery verification pending');return fail('Refund evidence unavailable or incomplete; no automatic recovery confirmed.',503)}
}
export async function automaticRefundRecovery(db,env,c,event,{now,fetcher,vendor}){
 if(event.event!=='refund.processed')return null;
 const e=event.payload?.refund?.entity;
 if(e?.entity!=='refund'||!id(e.id,'rfnd_')||!id(e.payment_id,'pay_')||e.currency!=='INR'||!Number.isSafeInteger(e.amount)||e.amount<1)return null;
 const row=await db.prepare("SELECT id,tenant_id FROM tenant_credit_purchases WHERE receipt_ref=? AND actor='system:razorpay'").bind('RAZORPAY:'+e.payment_id.toUpperCase()).first();
 if(!row)return null;
 const p=await source(db,row.tenant_id,row.id);
 if(!p||p.payment_id!==e.payment_id||p.account_id!==c.account)return null;
 // Even if automatic application is not enabled yet, retain a durable retry.
 await enqueueRefundReconciliation(db,p,now);
 if(!autoEnabled(env))return null;
 const v=await verify(db,p,c,vendor,fetcher,now);
 if(v.total<e.amount)throw Error('processed refund not confirmed');
 return apply(db,p,v,'system:razorpay',env,now);
}

export async function reconcileRefundJob(db,env,c,job,{now,fetcher,vendor}){
 if(!autoEnabled(env))return {outcome:'waiting',delay:3600000};
 const p=await source(db,job.tenant_id,job.object_id);
 if(!p||p.account_id!==c.account||job.account_id!==c.account)throw Error('refund job scope mismatch');
 const v=await verify(db,p,c,vendor,fetcher,now);
 if(v.total===0)throw Error('signed processed refund not yet confirmed');
 const result=await apply(db,p,v,'system:razorpay',env,now);
 return result.pendingSeconds>0?{outcome:'pending_credits',delay:3600000}:{outcome:'recovered',delay:null};
}
