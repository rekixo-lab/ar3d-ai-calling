import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {fixture,tid,admin,client,now,at} from './helpers/calling-fixture.mjs';
import {handleRazorpaySubscriptions,handleRazorpayWebhook} from '../src/razorpay-topups.mjs';
import {readRecordedCreditPurchase} from '../src/credit-receipts.mjs';
const base='https://app.example.invalid',url=base+'/v1/human/credits/subscriptions';
const plan='12345678-1111-4111-8111-111111111111',sid='87654321-1111-4111-8111-111111111111';
const actor={...client,token_hash:'d'.repeat(64)},account='acc_Synthetic123',secret='synthetic-webhook-secret-only';
const request=(d,origin=base)=>new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(d)});
const data={tenantId:tid,id:sid,action:'create',planId:plan,amountPaise:11800,purchasedSeconds:6000,totalCount:3,mandateConfirmed:true};
const purchaseCount=f=>f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_credit_purchases').get().n;
const wallet=f=>f.c.db.prepare('SELECT COALESCE((SELECT balance_seconds FROM tenant_minute_ledger ORDER BY sequence DESC LIMIT 1),0) AS n').get().n;
test('recurring checkout is consent-bound, recovered from verified invoices, allocates once and cancels future charges',async()=>{
 const f=fixture();try{
  f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(actor.token_hash,actor.id,at,now+86400000);
  Object.assign(f.env,{AR3D_RAZORPAY_KEY_ID:'rzp_live_Synthetic123',AR3D_RAZORPAY_KEY_SECRET:'synthetic-key-secret-only',AR3D_RAZORPAY_WEBHOOK_SECRET:secret,AR3D_RAZORPAY_ACCOUNT_ID:account,AR3D_RAZORPAY_LIVE_ENABLED:'true'});
  f.c.db.prepare('INSERT INTO razorpay_monthly_plans(id,account_id,provider_plan_id,name,amount_paise,purchased_seconds,total_count,verified_at,created_by) VALUES(?,?,?,?,?,?,?,?,?)').run(plan,account,'plan_Synthetic','Monthly',11800,6000,3,at,admin.id);
  let sub=null,creates=0,cancels=0,invoice=null,payment=null,refunds=[];
  const fetcher=async(url,o)=>{
   assert.equal(o.redirect,'manual');
   if(url.endsWith('/plans/plan_Synthetic'))return Response.json({id:'plan_Synthetic',entity:'plan',period:'monthly',interval:1,item:{amount:11800,currency:'INR'}});
   if(url.endsWith('/subscriptions')&&o.method==='POST'){
    creates++;const b=JSON.parse(o.body);assert.equal(b.total_count,3);assert.equal(b.quantity,1);assert.equal(b.notes.ar3d_subscription,sid);
    sub={id:'sub_Synthetic',entity:'subscription',notes:b.notes,plan_id:b.plan_id,quantity:1,total_count:3,status:'created',paid_count:0,created_at:Math.floor(now/1000)+2,expire_by:b.expire_by,short_url:'https://rzp.io/rzp/SyntheticSub'};
    return Response.json(sub);
   }
   if(url.endsWith('/subscriptions/sub_Synthetic/cancel')){cancels++;assert.deepEqual(JSON.parse(o.body),{cancel_at_cycle_end:false});sub.status='cancelled';return Response.json(sub)}
   if(url.endsWith('/subscriptions/sub_Synthetic'))return Response.json(sub);
   if(url.endsWith('/invoices?subscription_id=sub_Synthetic'))return Response.json({entity:'collection',count:invoice?1:0,items:invoice?[invoice]:[]});
   if(url.endsWith('/invoices/inv_Synthetic'))return Response.json(invoice);
   if(url.endsWith('/payments/pay_Subscription/refunds?count=20&skip=0'))return Response.json({entity:'collection',count:refunds.length,items:refunds});
   if(url.endsWith('/payments/pay_Subscription'))return Response.json(payment);
   throw Error('unexpected provider request');
  };
  const call=(d=data,u=actor,stamp=now+2000)=>handleRazorpaySubscriptions(request(d),f.env,u,{now:stamp,fetcher});
  assert.equal((await call()).status,403);assert.equal(creates,0);
  f.env.AR3D_RAZORPAY_SUBSCRIPTIONS_ENABLED='true';
  assert.equal((await call({...data,mandateConfirmed:false})).status,400);
  assert.equal((await call(data,admin)).status,403);
  const pair=await Promise.all([call(),call()]);assert.ok(pair.every(r=>[200,201].includes(r.status)));assert.equal(creates,1);
  assert.equal(purchaseCount(f),0);assert.equal(wallet(f),0);
  const hook=(event,stamp=now+6000)=>{const raw=JSON.stringify(event);return handleRazorpayWebhook(new Request(base+'/v1/provider/razorpay/webhook',{method:'POST',headers:{'X-Razorpay-Signature':createHmac('sha256',secret).update(raw).digest('hex')},body:raw}),f.env,{now:stamp,fetcher})};
  const event=kind=>({entity:'event',account_id:account,event:kind,payload:{subscription:{entity:sub},...(payment?{payment:{entity:payment}}:{})}});
  sub.status='authenticated';assert.equal((await hook(event('subscription.authenticated'))).status,200);assert.equal(purchaseCount(f),0);
  sub.status='active';sub.paid_count=1;
  invoice={id:'inv_Synthetic',entity:'invoice',type:'invoice',subscription_id:sub.id,status:'paid',payment_id:'pay_Subscription',order_id:'order_Subscription',amount:11800,amount_paid:11800,amount_due:0,currency:'INR',paid_at:Math.floor(now/1000)+4,billing_start:Math.floor(now/1000)+3,billing_end:Math.floor(now/1000)+2592000};
  payment={id:invoice.payment_id,invoice_id:invoice.id,order_id:invoice.order_id,status:'captured',captured:true,currency:'INR',amount:11800,amount_refunded:0,refund_status:null,created_at:invoice.paid_at};
  const e=event('subscription.charged');
  payment.amount=1;assert.equal((await hook(e)).status,503);assert.equal(purchaseCount(f),0);payment.amount=11800;
  f.c.db.prepare("UPDATE tenants SET status='suspended',suspended_from_status='active' WHERE id=?").run(tid);
  assert.equal((await hook(e)).status,200);assert.equal(purchaseCount(f),0);assert.equal(f.c.db.prepare('SELECT state FROM razorpay_subscription_charges').get().state,'captured');
  f.c.db.prepare("UPDATE tenants SET status='active',suspended_from_status=NULL WHERE id=?").run(tid);
  const refresh=await call({tenantId:tid,id:sid,action:'refresh'},actor,now+7000);assert.equal(refresh.status,200);assert.equal(purchaseCount(f),1);assert.equal(wallet(f),6000);
  assert.equal((await hook(e,now+8000)).status,200);assert.equal(purchaseCount(f),1);
  const charge=f.c.db.prepare('SELECT * FROM razorpay_subscription_charges').get(),receipt=await readRecordedCreditPurchase(f.env.CONTROL_DB,tid,charge.id);
  assert.equal(receipt.payment_id,'pay_Subscription');assert.equal(receipt.subscription_invoice_id,'inv_Synthetic');
  assert.throws(()=>f.c.db.exec("UPDATE razorpay_subscription_charges SET amount_paise=1"),/immutable recurring charge/);
  assert.equal((await call({tenantId:tid,id:sid,action:'cancel',confirmed:true},actor,now+9000)).status,200);assert.equal(cancels,1);
  assert.equal((await call({tenantId:tid,id:sid,action:'cancel',confirmed:true},actor,now+10000)).status,200);assert.equal(cancels,1);
  assert.equal(f.c.db.prepare('SELECT status FROM razorpay_subscriptions').get().status,'cancelled');assert.equal(wallet(f),6000);
  const refundEvent=r=>({entity:'event',account_id:account,event:'refund.processed',created_at:Math.floor(now/1000)+11,payload:{refund:{entity:r}}});
  refunds=[{entity:'refund',id:'rfnd_SyntheticA',payment_id:payment.id,currency:'INR',amount:5900,status:'processed'}];
  payment.amount_refunded=5900;payment.refund_status='partial';
  assert.equal((await hook(refundEvent(refunds[0]),now+12000)).status,200);assert.equal(wallet(f),6000);
  f.env.AR3D_RAZORPAY_REFUND_RECOVERY_ENABLED='true';
  const partial=await hook(refundEvent(refunds[0]),now+13000);assert.equal(partial.status,200);assert.equal((await partial.json()).refundRecovery.recoveredSeconds,3000);assert.equal(wallet(f),3000);
  assert.equal((await hook(refundEvent(refunds[0]),now+14000)).status,200);assert.equal(wallet(f),3000);
  f.c.db.prepare('INSERT INTO tenant_minute_holds(tenant_id,job_id,reserved_seconds,created_at) VALUES(?,?,?,?)').run(tid,'synthetic-held',3000,at);
  refunds.push({entity:'refund',id:'rfnd_SyntheticB',payment_id:payment.id,currency:'INR',amount:5900,status:'processed'});
  payment.amount_refunded=11800;payment.refund_status='full';payment.status='refunded';
  const full=await hook(refundEvent(refunds[1]),now+15000);assert.equal(full.status,200);assert.equal((await full.json()).refundRecovery.pendingSeconds,3000);assert.equal(wallet(f),3000);
  f.c.db.prepare("UPDATE tenant_minute_holds SET state='released',charged_seconds=0,evidence_ref='verified synthetic release',closed_at=? WHERE tenant_id=? AND job_id='synthetic-held'").run(at,tid);
  const retry=await hook(refundEvent(refunds[1]),now+16000);assert.equal(retry.status,200);assert.equal((await retry.json()).refundRecovery.recoveredSeconds,6000);assert.equal(wallet(f),0);assert.equal(purchaseCount(f),1);
  assert.equal(f.c.db.prepare("SELECT COUNT(*) AS n FROM tenant_minute_ledger WHERE kind='recovery'").get().n,2);
 }finally{f.close()}
});
