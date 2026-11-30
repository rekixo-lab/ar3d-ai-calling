// Recurring credit checkout. All real charges originate from a customer
// authorizing a Razorpay-hosted mandate, never from an AR3D timer.
import {currentSuperAdminMfa,requireMembership,mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
const BASE='/v1/human/credits/subscriptions';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const id=(x,p)=>typeof x==='string'&&x.length<=80&&new RegExp('^'+p+'[A-Za-z0-9]+$').test(x);
const link=x=>typeof x==='string'&&x.length<=200&&/^https:\/\/rzp\.io\/[A-Za-z0-9/_-]+$/.test(x);
const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const iso=n=>new Date(n).toISOString();
const json=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const fail=(error,status=400)=>json({error},status);
const states=['created','authenticated','active','pending','halted','paused','cancelled','completed','expired'];
const terminal=x=>['cancelled','completed','expired'].includes(x);
const enable=(env,c)=>c?.enabled===true&&env.AR3D_RAZORPAY_SUBSCRIPTIONS_ENABLED==='true';
const read=(db,sid,tid)=>db.prepare('SELECT * FROM razorpay_subscriptions WHERE id=? AND tenant_id=?').bind(sid,tid).first();
const clientSession="EXISTS(SELECT 1 FROM tenant_memberships m JOIN human_users u ON u.id=m.user_id JOIN human_sessions h ON h.user_id=u.id WHERE m.tenant_id=? AND m.user_id=? AND m.role='client_admin' AND m.status='active' AND u.status='active' AND h.token_hash=? AND h.revoked_at IS NULL AND h.expires_at>?)";
async function allowed(db,user,tid,now){
 if(!user?.id||typeof user.token_hash!=='string'||!/^[a-f0-9]{64}$/.test(user.token_hash))return false;
 if(user.globalRole==='super_admin')return currentSuperAdminMfa(db,user,now);
 if(!await requireMembership(db,user,tid,true))return false;
 return !!await db.prepare('SELECT 1 AS ok WHERE '+clientSession).bind(tid,user.id,user.token_hash,now).first();
}
const rowView=(s,env,c)=>({id:s.id,planId:s.plan_id,providerId:s.provider_id,amountPaise:s.amount_paise,purchasedSeconds:s.purchased_seconds,totalCount:s.total_count,status:s.status,checkoutUrl:enable(env,c)&&s.status==='created'&&!s.cancel_requested_at&&link(s.checkout_url)?s.checkout_url:null,cancelRequestedAt:s.cancel_requested_at,checkedAt:s.checked_at,createdAt:s.created_at});
function verifySubscription(s,v,now){
 const created=Math.floor(Date.parse(s.created_at)/1000);
 if(v?.entity!=='subscription'||!id(v.id,'sub_')||(s.provider_id&&s.provider_id!==v.id)||v.notes?.ar3d_subscription!==s.id||v.plan_id!==s.provider_plan_id||v.quantity!==1||v.total_count!==s.total_count||v.expire_by!==s.expires_at||!states.includes(v.status)||!Number.isSafeInteger(v.created_at)||v.created_at<created||v.created_at>s.expires_at||v.created_at>Math.floor(now/1000)||!Number.isSafeInteger(v.paid_count)||v.paid_count<0||v.paid_count>s.total_count||v.has_scheduled_changes===true||v.offer_id!=null)throw Error('subscription identity or terms mismatch');
 if(v.status==='created'&&!link(v.short_url))throw Error('subscription checkout unavailable');
}
async function remember(db,s,v,now){
 verifySubscription(s,v,now);
 const url=link(v.short_url)?v.short_url:null;
 if(s.checkout_url&&url&&s.checkout_url!==url)throw Error('subscription checkout changed');
 if(!terminal(s.status)){
  await db.prepare("UPDATE razorpay_subscriptions SET provider_id=?,checkout_url=COALESCE(checkout_url,?),status=?,checked_at=? WHERE id=? AND tenant_id=? AND status NOT IN('cancelled','completed','expired') AND (provider_id IS NULL OR provider_id=?) AND (checked_at IS NULL OR checked_at<=?)").bind(v.id,url,v.status,iso(now),s.id,s.tenant_id,v.id,iso(now)).run();
 }
 const r=await read(db,s.id,s.tenant_id);
 if(r?.provider_id!==v.id)throw Error('subscription claim conflict');
 return r;
}
async function fetchSubscription(db,s,c,vendor,fetcher,now,providerId=s.provider_id){
 if(s.account_id!==c.account||!id(providerId,'sub_'))throw Error('subscription not bound');
 const v=await vendor(c,'subscriptions/'+providerId,{fetcher});
 const row=await remember(db,s,v,now);
 return {row,v};
}
async function settleInvoice(db,s,v,c,vendor,fetcher,now,invoiceId,paymentId=null){
 if(!id(invoiceId,'inv_'))throw Error('invalid subscription invoice');
 const existing=await db.prepare('SELECT * FROM razorpay_subscription_charges WHERE invoice_id=?').bind(invoiceId).first();
 if(existing&&(existing.subscription_id!==s.id||existing.tenant_id!==s.tenant_id||(paymentId&&existing.payment_id!==paymentId)))throw Error('subscription invoice conflict');
 if(existing?.state==='credited')return existing;
 const i=await vendor(c,'invoices/'+invoiceId,{fetcher});
 if(i?.id!==invoiceId||i.entity!=='invoice'||i.subscription_id!==s.provider_id||i.status!=='paid'||i.type!=='invoice'||!id(i.payment_id,'pay_')||(paymentId&&i.payment_id!==paymentId)||!id(i.order_id,'order_')||i.amount!==s.amount_paise||i.amount_paid!==s.amount_paise||i.amount_due!==0||i.currency!=='INR'||!Number.isSafeInteger(i.paid_at)||i.paid_at<Math.floor(Date.parse(s.created_at)/1000)||i.paid_at>Math.floor(now/1000)||!Number.isSafeInteger(i.billing_start)||!Number.isSafeInteger(i.billing_end)||i.billing_start<Math.floor(Date.parse(s.created_at)/1000)||i.billing_start>=i.billing_end||v.paid_count<1)throw Error('paid recurring invoice mismatch');
 const p=await vendor(c,'payments/'+i.payment_id,{fetcher});
 if(p?.id!==i.payment_id||p.invoice_id!==i.id||p.order_id!==i.order_id||p.status!=='captured'||p.captured!==true||p.currency!=='INR'||p.amount!==s.amount_paise||p.amount_refunded!==0||p.refund_status!==null||!Number.isSafeInteger(p.created_at)||p.created_at<Math.floor(Date.parse(s.created_at)/1000)||p.created_at>i.paid_at)throw Error('recurring capture mismatch');
 if(!existing){
  await db.prepare("INSERT INTO razorpay_subscription_charges(id,subscription_id,tenant_id,invoice_id,payment_id,order_id,billing_start,billing_end,amount_paise,purchased_seconds,paid_at,verified_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM razorpay_subscription_charges WHERE subscription_id=?)<? AND NOT EXISTS(SELECT 1 FROM razorpay_subscription_charges WHERE invoice_id=?) ON CONFLICT DO NOTHING").bind(crypto.randomUUID(),s.id,s.tenant_id,i.id,p.id,i.order_id,i.billing_start,i.billing_end,s.amount_paise,s.purchased_seconds,iso(i.paid_at*1000),iso(now),s.id,v.paid_count,i.id).run();
 }
 let charge=await db.prepare('SELECT * FROM razorpay_subscription_charges WHERE invoice_id=?').bind(i.id).first();
 if(!charge||charge.subscription_id!==s.id||charge.tenant_id!==s.tenant_id||charge.payment_id!==p.id||charge.order_id!==i.order_id||charge.billing_start!==i.billing_start||charge.billing_end!==i.billing_end||charge.amount_paise!==s.amount_paise||charge.purchased_seconds!==s.purchased_seconds||charge.paid_at!==iso(i.paid_at*1000))throw Error('recurring charge conflict');
 if(charge.state==='captured'){
  try{await db.prepare("UPDATE razorpay_subscription_charges SET state='credited',credited_at=? WHERE id=? AND state='captured'").bind(iso(now),charge.id).run()}catch{/* Persist verified capture for later recovery. */}
 }
 charge=await db.prepare('SELECT * FROM razorpay_subscription_charges WHERE invoice_id=?').bind(i.id).first();
 return charge;
}
async function reconcile(db,s,v,c,vendor,fetcher,now){
 if(v.paid_count===0)return {pending:0,failed:0,checked:0};
 const list=await vendor(c,'invoices?subscription_id='+s.provider_id,{fetcher});
 if(list?.entity!=='collection'||!Array.isArray(list.items)||list.count!==list.items.length||list.items.length>40)throw Error('subscription invoice list unavailable');
 const paid=list.items.filter(x=>x?.status==='paid'),seen=new Set();
 if(paid.length>v.paid_count)throw Error('subscription invoice count mismatch');
 let pending=0,failed=0,checked=0;
 // At most 12 cycles. No provider mutations on retry; older verified
 // captures remain available even if one invoice needs operator review.
 for(const x of paid){
  if(!id(x.id,'inv_')||x.subscription_id!==s.provider_id||seen.has(x.id))throw Error('subscription invoice list mismatch');
  seen.add(x.id);
  try{const r=await settleInvoice(db,s,v,c,vendor,fetcher,now,x.id);checked++;if(r.state!=='credited')pending++}catch{failed++}
 }
 return {pending,failed,checked,reportedPaidCycles:v.paid_count,returnedPaidInvoices:paid.length,coverageComplete:paid.length===v.paid_count};
}
export async function handleSubscriptions(req,env,user,{now,fetcher,c,vendor}){
 const u=new URL(req.url);if(u.pathname!==BASE)return null;
 const db=env.CONTROL_DB;if(!db)return fail('subscriptions unavailable',503);
 if(!['GET','POST'].includes(req.method))return fail('method not allowed',405);
 try{
  if(req.method==='GET'){
   const keys=[...u.searchParams.keys()],tid=u.searchParams.get('tenantId'),offset=u.searchParams.get('offset')??'0';
   if(keys.some(k=>!['tenantId','offset'].includes(k))||new Set(keys).size!==keys.length||!uuid(tid)||!/^\d{1,5}$/.test(offset))return fail('invalid subscription query');
   if(!await allowed(db,user,tid,now))return fail('forbidden',403);
   const admin=user.globalRole==='super_admin';
   const plans=enable(env,c)&&!admin?(await db.prepare("SELECT id,name,amount_paise,purchased_seconds,total_count FROM razorpay_monthly_plans WHERE state='prepared' AND account_id=? ORDER BY amount_paise,id LIMIT 30").bind(c.account).all()).results:[];
   const rows=(await db.prepare('SELECT * FROM razorpay_subscriptions WHERE tenant_id=? ORDER BY created_at DESC,id LIMIT 21 OFFSET ?').bind(tid,Number(offset)).all()).results;
   const charges=(await db.prepare('SELECT id,subscription_id,invoice_id,payment_id,amount_paise,purchased_seconds,state,paid_at,credited_at FROM razorpay_subscription_charges WHERE tenant_id=? ORDER BY paid_at DESC,id LIMIT 51').bind(tid).all()).results;
   return json({enabled:enable(env,c),plans:plans.map(p=>({id:p.id,name:p.name,amountPaise:p.amount_paise,purchasedSeconds:p.purchased_seconds,totalCount:p.total_count})),subscriptions:rows.slice(0,20).map(s=>rowView(s,env,c)),hasMore:rows.length>20,charges:charges.slice(0,50).map(x=>({id:x.id,subscriptionId:x.subscription_id,invoiceId:x.invoice_id,paymentId:x.payment_id,amountPaise:x.amount_paise,purchasedSeconds:x.purchased_seconds,state:x.state,paidAt:x.paid_at,creditedAt:x.credited_at})),hasMoreCharges:charges.length>50});
  }
  if(u.search||!mutationOriginAllowed(req))return fail('same origin required',403);
  let d;
  try{if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return fail('invalid request');d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)))}catch{return fail('invalid request')}
  if(!uuid(d?.tenantId)||!uuid(d?.id)||!['create','refresh','cancel','recover'].includes(d.action))return fail('invalid request');
  if(!await allowed(db,user,d.tenantId,now))return fail('forbidden',403);
  if(!c)return fail('Razorpay live configuration unavailable',503);
  const admin=user.globalRole==='super_admin',readRow=()=>read(db,d.id,d.tenantId),stamp=iso(now);
  let s=await readRow();
  if(d.action==='create'){
   if(admin||!enable(env,c))return fail('recurring checkout not enabled',403);
   if(!exact(d,['tenantId','id','action','planId','amountPaise','purchasedSeconds','totalCount','mandateConfirmed'])||!uuid(d.planId)||d.mandateConfirmed!==true||!Number.isSafeInteger(d.amountPaise)||!Number.isSafeInteger(d.purchasedSeconds)||!Number.isSafeInteger(d.totalCount))return fail('review and accept the exact monthly terms');
   const same=x=>x&&x.created_by===user.id&&x.account_id===c.account&&x.plan_id===d.planId&&x.amount_paise===d.amountPaise&&x.purchased_seconds===d.purchasedSeconds&&x.total_count===d.totalCount;
   if(s)return same(s)?json({subscription:rowView(s,env,c),chargeStarted:false}):fail('subscription request changed',409);
   const plan=await db.prepare("SELECT * FROM razorpay_monthly_plans WHERE id=? AND state='prepared' AND account_id=?").bind(d.planId,c.account).first();
   if(!plan||plan.amount_paise!==d.amountPaise||plan.purchased_seconds!==d.purchasedSeconds||plan.total_count!==d.totalCount)return fail('monthly terms changed',409);
   const p=await vendor(c,'plans/'+plan.provider_plan_id,{fetcher});
   if(p?.entity!=='plan'||p.id!==plan.provider_plan_id||p.period!=='monthly'||p.interval!==1||p.item?.currency!=='INR'||p.item?.amount!==plan.amount_paise)return fail('provider monthly plan changed',409);
   const expires=Math.floor(now/1000)+86400;
   const claim=await db.prepare("INSERT INTO razorpay_subscriptions(id,tenant_id,plan_id,account_id,provider_plan_id,amount_paise,purchased_seconds,total_count,created_by,created_at,expires_at) SELECT ?,t.id,p.id,p.account_id,p.provider_plan_id,p.amount_paise,p.purchased_seconds,p.total_count,?,?,? FROM razorpay_monthly_plans p JOIN tenants t ON t.id=? WHERE p.id=? AND p.state='prepared' AND p.account_id=? AND p.amount_paise=? AND p.purchased_seconds=? AND p.total_count=? AND t.status IN('active','trial') AND "+clientSession+" ON CONFLICT DO NOTHING RETURNING id").bind(d.id,user.id,stamp,expires,d.tenantId,plan.id,c.account,d.amountPaise,d.purchasedSeconds,d.totalCount,d.tenantId,user.id,user.token_hash,now).first();
   s=await readRow();if(!same(s))return fail('another subscription exists or terms changed',409);
   if(!claim)return json({subscription:rowView(s,env,c),chargeStarted:false});
   // A durable unique claim precedes the only create POST. If uncertain,
   // never automatically POST again; signed events or operator recovery bind it.
   const v=await vendor(c,'subscriptions',{fetcher,body:{plan_id:s.provider_plan_id,total_count:s.total_count,quantity:1,customer_notify:true,expire_by:s.expires_at,notes:{ar3d_subscription:s.id}}});
   s=await remember(db,s,v,now);
   return json({subscription:rowView(s,env,c),chargeStarted:false},201);
  }
  if(!s||s.account_id!==c.account)return fail('subscription not found',404);
  if(d.action==='recover'){
   if(!admin||!exact(d,['tenantId','id','action','providerId'])||!id(d.providerId,'sub_'))return fail('MFA admin and verified provider ID required',403);
   const x=await fetchSubscription(db,s,c,vendor,fetcher,now,d.providerId);
   return json({subscription:rowView(x.row,env,c),reconciliation:await reconcile(db,x.row,x.v,c,vendor,fetcher,now)});
  }
  if(d.action==='refresh'&&!exact(d,['tenantId','id','action'])||d.action==='cancel'&&(!exact(d,['tenantId','id','action','confirmed'])||d.confirmed!==true||admin))return fail('invalid subscription request');
  if(!s.provider_id)return fail('creation not confirmed; do not create another mandate. Contact billing support.',409);
  let x=await fetchSubscription(db,s,c,vendor,fetcher,now);
  if(d.action==='cancel'&&!terminal(x.row.status)&&!x.row.cancel_requested_at){
   const claimed=await db.prepare("UPDATE razorpay_subscriptions SET cancel_requested_at=? WHERE id=? AND tenant_id=? AND cancel_requested_at IS NULL AND status NOT IN('cancelled','completed','expired') AND "+clientSession+" RETURNING id").bind(stamp,s.id,s.tenant_id,s.tenant_id,user.id,user.token_hash,now).first();
   if(claimed){
    await vendor(c,'subscriptions/'+s.provider_id+'/cancel',{fetcher,body:{cancel_at_cycle_end:false}});
    x=await fetchSubscription(db,await readRow(),c,vendor,fetcher,now);
   }
  }
  return json({subscription:rowView(await readRow(),env,c),reconciliation:await reconcile(db,x.row,x.v,c,vendor,fetcher,now)});
 }catch(e){console.error('Recurring subscription verification pending',String(e?.name||'error'));return fail('Subscription status not confirmed. Refresh; do not pay or create again.',503)}
}
// The caller has already authenticated the unmodified webhook and account.
export async function subscriptionWebhook(db,c,event,{now,fetcher,vendor}){
 const v=event.payload?.subscription?.entity;
 if(!id(v?.id,'sub_'))return json({ignored:true});
 let s=await db.prepare('SELECT * FROM razorpay_subscriptions WHERE provider_id=? AND account_id=?').bind(v.id,c.account).first();
 if(!s&&uuid(v.notes?.ar3d_subscription))s=await db.prepare('SELECT * FROM razorpay_subscriptions WHERE id=? AND account_id=?').bind(v.notes.ar3d_subscription,c.account).first();
 if(!s)return json({ignored:true});
 const x=await fetchSubscription(db,s,c,vendor,fetcher,now,v.id);
 if(event.event==='subscription.charged'){
  const p=event.payload?.payment?.entity;
  if(!id(p?.id,'pay_')||!id(p.invoice_id,'inv_'))return fail('missing recurring charge evidence',400);
  const charge=await settleInvoice(db,x.row,x.v,c,vendor,fetcher,now,p.invoice_id,p.id);
  return json({received:true,creditsAllocated:charge.state==='credited',allocationPending:charge.state==='captured'});
 }
 return json({received:true,creditsAllocated:false});
}

// At most one outstanding invoice per queue invocation. No POST, no new
// mandate, and no allocation until the same existing invoice checks pass.
export async function reconcileSubscriptionJob(db,c,job,{now,fetcher,vendor}){
 const s=await read(db,job.object_id,job.tenant_id);
 if(!s||s.account_id!==c.account||job.account_id!==c.account||!s.provider_id)throw Error('subscription job scope mismatch');
 const {row,v}=await fetchSubscription(db,s,c,vendor,fetcher,now);
 const known=(await db.prepare("SELECT invoice_id,state FROM razorpay_subscription_charges WHERE subscription_id=? AND tenant_id=? LIMIT 13").bind(row.id,row.tenant_id).all()).results;
 if(known.length>v.paid_count||known.length>row.total_count)throw Error('recurring paid count regressed');
 const credited=new Set(known.filter(x=>x.state==='credited').map(x=>x.invoice_id));
 if(credited.size===v.paid_count)return terminal(v.status)?{outcome:'recovered',delay:null}:{outcome:'waiting',delay:21600000};
 const list=await vendor(c,'invoices?subscription_id='+row.provider_id,{fetcher});
 if(list?.entity!=='collection'||!Array.isArray(list.items)||list.count!==list.items.length||list.items.length>40)throw Error('subscription invoice list unavailable');
 const paid=list.items.filter(x=>x?.status==='paid'),seen=new Set();
 if(paid.length>v.paid_count)throw Error('subscription invoice count mismatch');
 for(const x of paid){
  if(!id(x.id,'inv_')||x.subscription_id!==row.provider_id||seen.has(x.id))throw Error('subscription invoice identity mismatch');
  seen.add(x.id);
 }
 // Prefer durable captured records even when a listing omits older pages.
 const next=known.find(x=>x.state==='captured')?.invoice_id||paid.find(x=>!credited.has(x.id))?.id;
 if(!next)throw Error('paid recurring invoice not found');
 const charge=await settleInvoice(db,row,v,c,vendor,fetcher,now,next);
 if(charge.state!=='credited')return {outcome:'pending_credits',delay:3600000};
 return credited.size+1===v.paid_count?(terminal(v.status)?{outcome:'recovered',delay:null}:{outcome:'waiting',delay:21600000}):{outcome:'recovered',delay:60000};
}
