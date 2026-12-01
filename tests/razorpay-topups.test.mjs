import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import worker from '../src/index.mjs';
import {fixture,tid,now,at,admin,client} from './helpers/calling-fixture.mjs';
import {handleCreditTopups} from '../src/credit-topup-routes.mjs';
import {handleRazorpayTopup,handleRazorpayWebhook,handleRazorpayMonthlyPlans,handleRazorpaySettlementRecon,razorpayCheckoutAvailable} from '../src/razorpay-topups.mjs';
const actor={...client,token_hash:'d'.repeat(64)},id='77777777-7777-4777-8777-777777777777',other='99999999-9999-4999-8999-999999999999';
const origin='https://app.example.invalid',linkId='plink_Synthetic123',payId='pay_Synthetic123',orderId='order_Synthetic123',merchant='acc_Synthetic123',secret='synthetic-webhook-secret-only';
const url=origin+'/v1/human/credits/';
const request=(path,body,headers={})=>new Request(url+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
const topup=(f,user,action,data={},stamp=now)=>handleCreditTopups(request('topups',{tenantId:tid,id,action,...data}),f.env,user,{now:stamp});
function setup(f){
 f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(actor.token_hash,actor.id,at,now+86400000);
 Object.assign(f.env,{AR3D_RAZORPAY_KEY_ID:'rzp_live_Synthetic123',AR3D_RAZORPAY_KEY_SECRET:'synthetic-key-secret-only',AR3D_RAZORPAY_WEBHOOK_SECRET:secret,AR3D_RAZORPAY_ACCOUNT_ID:merchant,AR3D_RAZORPAY_LIVE_ENABLED:'true'});
}
async function quote(f){
 assert.equal((await topup(f,actor,'request',{requestedSeconds:6000})).status,201);
 assert.equal((await topup(f,admin,'quote',{quotedPaise:12345},now+1000)).status,200);
}
function provider({createFailure=false}={}){
 let posts=0,reads=0,link=null;
 const payment={id:payId,order_id:orderId,amount:12345,currency:'INR',status:'captured',captured:true,amount_refunded:0,refund_status:null,created_at:Math.floor((now+4000)/1000)};
 const api=async(url,opts)=>{
  assert.equal(opts.headers.Authorization,'Basic '+btoa('rzp_live_Synthetic123:synthetic-key-secret-only'));
  assert.ok(url.startsWith('https://api.razorpay.com/v1/'));
  assert.equal(opts.redirect,'manual');
  if(opts.method==='POST'){
   posts++;assert.equal(url,'https://api.razorpay.com/v1/payment_links');
   const body=JSON.parse(opts.body);assert.equal(body.amount,12345);assert.equal(body.currency,'INR');assert.equal(body.reference_id,id);assert.equal(body.accept_partial,false);
   assert.equal(body.callback_url,'https://aicalling.ar3dstudio.in/app/razorpay-return');
   assert.deepEqual(body.notify,{sms:false,email:false,whatsapp:false});assert.equal(body.reminder_enable,false);assert.equal(Object.hasOwn(body,'customer'),false);
   link={id:linkId,reference_id:id,amount:body.amount,currency:'INR',accept_partial:false,expire_by:body.expire_by,short_url:'https://rzp.io/rzp/Synthetic123',status:'created',amount_paid:0,payments:null};
   if(createFailure)throw Error('synthetic ambiguous timeout');
   return Response.json(link);
  }
  reads++;
  if(url.endsWith('payment_links?reference_id='+id))return Response.json({payment_links:link?[link]:[]});
  if(url.endsWith('payment_links/'+linkId))return Response.json(link);
  if(url.endsWith('payments/'+payId))return Response.json(payment);
  throw Error('unexpected provider request');
 };
 return {api,payment,paid(){Object.assign(link,{status:'paid',amount_paid:12345,order_id:orderId,payments:[{payment_id:payId,amount:12345,status:'captured'}]})},expire(){link.status='expired'},get link(){return link},get posts(){return posts},get reads(){return reads}};
}
const go=(f,v,action='create',user=actor,stamp=now+2000,body={})=>handleRazorpayTopup(request('razorpay',{tenantId:tid,id,action,...body}),f.env,user,{now:stamp,fetcher:v.api});
const event=()=>({entity:'event',account_id:merchant,event:'payment_link.paid',payload:{payment_link:{entity:{id:linkId,reference_id:id}},payment:{entity:{id:payId}}}});
function hook(f,v,body=event(),signature=null,stamp=now+6000){
 const raw=JSON.stringify(body),sig=signature??createHmac('sha256',secret).update(raw).digest('hex');
 return handleRazorpayWebhook(new Request(origin+'/v1/provider/razorpay/webhook',{method:'POST',headers:{'X-Razorpay-Signature':sig},body:raw}),f.env,{now:stamp,fetcher:v.api});
}
const balance=f=>f.c.db.prepare('SELECT COALESCE(MAX(balance_seconds),0) AS n FROM tenant_minute_ledger').get().n;
const count=f=>f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_credit_purchases').get().n;
test('one hosted link, verified provider capture and replay-safe atomic wallet credit',async()=>{
 const f=fixture(),v=provider();try{setup(f);await quote(f);
 assert.equal(razorpayCheckoutAvailable(f.env),true);
 assert.equal((await go(f,v,'create',actor,now+2000,{amount:1})).status,400);
 assert.equal((await go(f,v,'create',admin)).status,403);
 const pair=await Promise.all([go(f,v),go(f,v)]);assert.ok(pair.every(x=>x.status===200||x.status===201));assert.equal(v.posts,1);
 assert.equal(count(f),0);assert.equal(balance(f),0);
 assert.equal((await topup(f,actor,'submit',{quotedPaise:12345,receiptRef:'bank-reference'},now+3000)).status,409);
 assert.equal((await topup(f,actor,'cancel',{reason:'No payment was made'},now+3000)).status,409);
 assert.equal((await hook(f,v,event(),'a'.repeat(64))).status,401);
 assert.equal((await hook(f,v,{...event(),account_id:'acc_Other123'})).status,403);
 assert.equal(count(f),0);
 v.paid();v.payment.amount=1;assert.equal((await hook(f,v)).status,503);assert.equal(count(f),0);v.payment.amount=12345;
 const result=await Promise.all([hook(f,v),hook(f,v)]);
 assert.ok(result.every(x=>x.status===200));assert.equal(count(f),1);assert.equal(balance(f),6000);
 const q=f.c.db.prepare('SELECT * FROM tenant_credit_topups WHERE id=?').get(id);assert.equal(q.state,'credited');
 const purchase=f.c.db.prepare('SELECT * FROM tenant_credit_purchases').get();assert.equal(purchase.actor,'system:razorpay');assert.equal(purchase.paid_paise,12345);
 assert.equal(f.c.db.prepare('SELECT state FROM razorpay_topup_links').get().state,'credited');
 assert.equal((await go(f,v,'refresh',actor,now+7000)).status,200);assert.equal(count(f),1);
 const wrong=event();wrong.payload.payment.entity.id='pay_Other123';assert.equal((await hook(f,v,wrong)).status,409);
 const returned=await worker.fetch(new Request(origin+'/app/razorpay-return?razorpay_payment_id=pay_Fake&razorpay_signature=fake'),f.env);
 assert.equal(returned.status,303);assert.equal(returned.headers.get('Location'),'/app#wallet');assert.equal(count(f),1);
 assert.throws(()=>f.c.db.prepare("UPDATE human_users SET status='active' WHERE id='system:razorpay'").run(),/immutable/);
 assert.throws(()=>f.c.db.exec('DELETE FROM razorpay_topup_links'),/immutable/);
 }finally{f.close()}
});
test('uncertain create recovers by unique reference without repeating a payment-link POST',async()=>{
 const f=fixture(),v=provider({createFailure:true});try{setup(f);await quote(f);
 assert.equal((await go(f,v)).status,503);assert.equal(v.posts,1);
 assert.equal(f.c.db.prepare('SELECT state FROM razorpay_topup_links').get().state,'creating');
 const recovered=await go(f,v,'refresh',actor,now+3000);assert.equal(recovered.status,200);assert.equal((await recovered.json()).state,'ready');
 assert.equal(v.posts,1);assert.equal(count(f),0);
 v.expire();assert.equal((await go(f,v,'refresh',actor,now+5000)).status,200);
 assert.equal(f.c.db.prepare('SELECT state FROM razorpay_topup_links').get().state,'closed');
 assert.equal((await topup(f,actor,'cancel',{reason:'Verified expired payment link'},now+6000)).status,200);
 assert.equal(count(f),0);
 }finally{f.close()}
});
test('captured payment persists if tenant suspended; disabled checkout still reconciles, no double credit',async()=>{
 const f=fixture(),v=provider();try{setup(f);await quote(f);assert.equal((await go(f,v)).status,201);
 f.env.AR3D_RAZORPAY_LIVE_ENABLED='false';assert.equal(razorpayCheckoutAvailable(f.env),false);
 f.c.db.prepare("UPDATE tenants SET status='suspended',suspended_from_status='active' WHERE id=?").run(tid);
 v.paid();const result=await hook(f,v);assert.equal(result.status,200);assert.equal((await result.json()).allocationPending,true);
 assert.equal(f.c.db.prepare('SELECT state FROM razorpay_topup_links').get().state,'captured');assert.equal(count(f),0);
 f.c.db.prepare("UPDATE tenants SET status='active',suspended_from_status=NULL WHERE id=?").run(tid);
 const retry=await hook(f,v,event(),null,now+7000);assert.equal(retry.status,200);assert.equal(count(f),1);assert.equal(balance(f),6000);
 }finally{f.close()}
});
test('unconfigured/test credentials never create live links, other tenants and disabled sessions denied',async()=>{
 const f=fixture(),v=provider();try{setup(f);await quote(f);
 f.env.AR3D_RAZORPAY_KEY_ID='rzp_test_Synthetic123';assert.equal((await go(f,v)).status,503);assert.equal(v.posts,0);
 f.env.AR3D_RAZORPAY_KEY_ID='rzp_live_Synthetic123';assert.equal((await go(f,v,'create',actor,now+2000,{tenantId:other})).status,403);
 f.c.db.prepare("UPDATE human_sessions SET revoked_at=? WHERE user_id='client'").run(at);
 assert.equal((await go(f,v)).status,403);assert.equal(v.posts,0);assert.equal(count(f),0);
 assert.throws(()=>f.c.db.prepare("INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) VALUES(?,?,'RAZORPAY:PAY_FAKE',12345,6000,0,'admin',?)").run(other,tid,at),/unverified Razorpay purchase/);
 }finally{f.close()}
});

test('raw Razorpay payment IDs cannot bypass gateway verification through manual receipts',async()=>{
 const f=fixture(),v=provider();try{setup(f);await quote(f);
 assert.equal((await topup(f,actor,'submit',{quotedPaise:12345,receiptRef:payId},now+1500)).status,409);
 assert.equal((await go(f,v)).status,201);
 for(const ref of [payId,'RAZORPAY:'+payId])assert.throws(()=>f.c.db.prepare("INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) VALUES(?,?,?,12345,6000,0,'admin',?)").run(other,tid,ref,at),/unverified Razorpay purchase/);
 assert.equal(count(f),0);
 }finally{f.close()}
});

test('post-payment review is MFA admin only, bounded and leaves the immutable wallet unchanged',async()=>{
 const f=fixture(),v=provider();try{setup(f);await quote(f);assert.equal((await go(f,v)).status,201);
 v.paid();assert.equal((await hook(f,v)).status,200);
 let reads=0;
 const api=async(url,opts)=>{
  assert.equal(opts.method,'GET');reads++;
  if(url.endsWith('/payments/'+payId))return Response.json({...v.payment,amount_refunded:2345,refund_status:'partial'});
  if(url.endsWith('/payments/'+payId+'/refunds?count=20&skip=0'))return Response.json({entity:'collection',count:1,items:[{entity:'refund',id:'rfnd_Synthetic123',payment_id:payId,currency:'INR',amount:2345,status:'processed'}]});
  if(url.endsWith('/disputes?count=20&skip=0'))return Response.json({entity:'collection',count:2,items:[{entity:'dispute',id:'disp_Synthetic123',payment_id:payId,currency:'INR',amount:1000,amount_deducted:0,status:'open',phase:'chargeback'},{entity:'dispute',id:'disp_Other123',payment_id:'pay_Other123'}]});
  throw Error('unexpected review request');
 };
 const review={api};
 assert.equal((await go(f,review,'reconcile',actor,now+8000)).status,403);assert.equal(reads,0);
 const res=await go(f,review,'reconcile',admin,now+8000);assert.equal(res.status,200);const d=await res.json();
 assert.equal(d.refundedPaise,2345);assert.equal(d.refunds.length,1);assert.equal(d.disputes.length,1);assert.equal(d.disputes[0].id,'disp_Synthetic123');assert.equal(d.disputeCoverage,'bounded_account_page');
 assert.equal(d.walletChanged,false);assert.equal(d.settlementVerified,false);assert.equal(reads,3);assert.equal(count(f),1);assert.equal(balance(f),6000);
 const unavailable={api:async(url,opts)=>url.includes('/disputes?')?new Response('',{status:503}):api(url,opts)};
 const partial=await go(f,unavailable,'reconcile',admin,now+9000);assert.equal(partial.status,200);assert.equal((await partial.json()).disputes,null);
 const mismatch={api:async()=>Response.json({...v.payment,amount:1})};
 assert.equal((await go(f,mismatch,'reconcile',admin,now+10000)).status,503);assert.equal(count(f),1);assert.equal(balance(f),6000);
 }finally{f.close()}
});

test('signed adjustment evidence is immutable, replay-safe and tenant-scoped without changing credits',async()=>{
 const f=fixture(),v=provider();try{setup(f);await quote(f);assert.equal((await go(f,v)).status,201);v.paid();assert.equal((await hook(f,v)).status,200);
 const never={api:async()=>{throw Error('no provider request expected')}};
 const refund={entity:'event',event:'refund.processed',account_id:merchant,created_at:Math.floor((now+7000)/1000),payload:{refund:{entity:{entity:'refund',id:'rfnd_Synthetic123',payment_id:payId,currency:'INR',amount:2345}},payment:{entity:{id:payId,order_id:orderId,currency:'INR',amount:12345,contact:'private data must not be stored'}}}};
 const dispute={entity:'event',event:'payment.dispute.created',account_id:merchant,created_at:Math.floor((now+7000)/1000),payload:{dispute:{entity:{entity:'dispute',id:'disp_Synthetic123',payment_id:payId,currency:'INR',amount:1000}}}};
 assert.equal((await hook(f,never,refund,'a'.repeat(64),now+8000)).status,401);
 assert.equal((await hook(f,never,{...refund,account_id:'acc_Other123'},null,now+8000)).status,403);
 for(const e of [refund,refund,dispute])assert.equal((await hook(f,never,e,null,now+8000)).status,200);
 const rows=f.c.db.prepare('SELECT * FROM razorpay_adjustment_events').all();assert.equal(rows.length,2);assert.equal(rows.every(x=>x.tenant_id===tid&&x.payment_id===payId),true);assert.equal(JSON.stringify(rows).includes('private data'),false);
 const unknown=structuredClone(dispute);unknown.payload.dispute.entity.payment_id='pay_Other123';assert.equal((await hook(f,never,unknown,null,now+8000)).status,200);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM razorpay_adjustment_events').get().n,2);
 assert.equal((await go(f,never,'adjustments',actor,now+8000)).status,403);
 const history=await go(f,never,'adjustments',admin,now+8000);assert.equal(history.status,200);assert.equal((await history.json()).adjustmentHistory.events.length,2);
 assert.throws(()=>f.c.db.exec("UPDATE razorpay_adjustment_events SET amount_paise=1"),/immutable adjustment/);assert.throws(()=>f.c.db.exec('DELETE FROM razorpay_adjustment_events'),/immutable adjustment/);
 assert.equal(count(f),1);assert.equal(balance(f),6000);
 }finally{f.close()}
});

test('monthly plan preparation verifies actual INR amount and monthly interval, never charges or credits',async()=>{
 const f=fixture();try{setup(f);
 const data={id:'55555555-5555-4555-8555-555555555555',action:'prepare',providerPlanId:'plan_Synthetic123',name:'Monthly 100',amountPaise:12345,purchasedSeconds:6000,totalCount:12};
 let reads=0;
 const p={id:data.providerPlanId,entity:'plan',period:'monthly',interval:1,item:{amount:12345,currency:'INR'}};
 const fetcher=async(url,opts)=>{reads++;assert.equal(url,'https://api.razorpay.com/v1/plans/'+data.providerPlanId);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');return Response.json(p)};
 const call=(body=data,user=admin)=>handleRazorpayMonthlyPlans(request('razorpay-monthly-plans',body),f.env,user,{now:now+2000,fetcher});
 assert.equal((await call(data,actor)).status,403);assert.equal(reads,0);
 p.interval=2;assert.equal((await call()).status,409);
 p.interval=1;p.item.amount=1;assert.equal((await call()).status,409);
 p.item.amount=12345;const r=await call();assert.equal(r.status,201);assert.equal((await r.json()).mandateCreationEnabled,false);
 assert.equal((await call()).status,200);assert.equal(reads,3);
 assert.equal((await call({...data,amountPaise:1})).status,400);
 assert.equal((await call({...data,amountPaise:20000})).status,409);
 assert.throws(()=>f.c.db.exec('UPDATE razorpay_monthly_plans SET amount_paise=100'),/immutable monthly plan/);
 assert.throws(()=>f.c.db.exec('DELETE FROM razorpay_monthly_plans'),/immutable monthly plan/);
 const result=await handleRazorpayMonthlyPlans(new Request(url+'razorpay-monthly-plans'),f.env,admin,{now:now+2000,fetcher});
 assert.equal(result.status,200);assert.equal((await result.json()).plans.length,1);
 assert.equal((await call({id:data.id,action:'retire'})).status,200);
 assert.equal(f.c.db.prepare('SELECT state FROM razorpay_monthly_plans').get().state,'retired');
 assert.equal(count(f),0);assert.equal(balance(f),0);
 }finally{f.close()}
});

test('older signed adjustment evidence uses stable cursor pagination even without current credentials',async()=>{
 const f=fixture(),v=provider();try{setup(f);await quote(f);assert.equal((await go(f,v)).status,201);v.paid();assert.equal((await hook(f,v)).status,200);
 const stamp=now+8000,t=Math.floor(stamp/1000),never={api:async()=>{throw Error('no provider request expected')}};
 for(let i=0;i<53;i++){
  const event={entity:'event',event:'refund.processed',account_id:merchant,created_at:t,payload:{refund:{entity:{entity:'refund',id:'rfnd_Page'+i,payment_id:payId,currency:'INR',amount:100}}}};
  assert.equal((await hook(f,never,event,null,stamp)).status,200);
 }
 delete f.env.AR3D_RAZORPAY_KEY_ID;
 const first=await go(f,never,'adjustments',admin,stamp);assert.equal(first.status,200);const a=(await first.json()).adjustmentHistory;
 assert.equal(a.events.length,50);assert.equal(a.hasMore,true);assert.ok(a.nextCursor);
 const second=await go(f,never,'adjustments',admin,stamp,{cursor:a.nextCursor});assert.equal(second.status,200);const b=(await second.json()).adjustmentHistory;
 assert.equal(b.events.length,3);assert.equal(b.hasMore,false);assert.equal(b.nextCursor,null);
 assert.equal(new Set([...a.events,...b.events].map(x=>x.objectId)).size,53);
 assert.equal((await go(f,never,'adjustments',admin,stamp,{cursor:{beforeAt:0,beforeDigest:'bad'}})).status,400);
 assert.equal((await go(f,never,'adjustments',actor,stamp)).status,403);
 assert.equal(count(f),1);assert.equal(balance(f),6000);
 }finally{f.close()}
});
test('provider reconciliation reads requested bounded pages and preserves partial coverage',async()=>{
 const f=fixture(),v=provider();try{setup(f);await quote(f);assert.equal((await go(f,v)).status,201);v.paid();assert.equal((await hook(f,v)).status,200);
 const api=async(url,opts)=>{
  assert.equal(opts.method,'GET');
  if(url.endsWith('/payments/'+payId))return Response.json(v.payment);
  if(url.endsWith('/payments/'+payId+'/refunds?count=20&skip=20'))return Response.json({entity:'collection',count:0,items:[]});
  if(url.endsWith('/disputes?count=20&skip=20'))return Response.json({entity:'collection',count:1,items:[{entity:'dispute',id:'disp_Older',payment_id:payId,currency:'INR',amount:1000,amount_deducted:0,status:'open',phase:'chargeback'}]});
  throw Error('unexpected page');
 };
 const r=await go(f,{api},'reconcile',admin,now+8000,{offset:20});assert.equal(r.status,200);const d=await r.json();
 assert.deepEqual(d.providerPage,{offset:20,limit:20,refundHasMore:false,disputeHasMore:false});assert.equal(d.disputes[0].id,'disp_Older');
 for(const offset of [-1,1,10020])assert.equal((await go(f,{api},'reconcile',admin,now+8000,{offset})).status,400);
 assert.equal(count(f),1);assert.equal(balance(f),6000);
 }finally{f.close()}
});

test('settlement reconciliation is MFA-only, read-only and matches Razorpay payment, fees, tax and UTR',async()=>{
 const f=fixture(),v=provider();try{
  setup(f);await quote(f);assert.equal((await go(f,v)).status,201);v.paid();assert.equal((await hook(f,v)).status,200);
  let detailMode='verified',reportMode='verified',detailReads=0;
  const api=async(url,opts)=>{
   if(url.endsWith('/settlements/setl_Synthetic123')){
    detailReads++;assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
    if(detailMode==='unavailable')return new Response(null,{status:503});
    if(detailMode==='redirect')return new Response(null,{status:302,headers:{Location:'https://example.invalid/'}});
    return Response.json({id:detailMode==='wrong_id'?'setl_Other':'setl_Synthetic123',entity:'settlement',amount:999999,fees:1234,tax:123,status:detailMode==='failed'?'failed':detailMode==='created'?'created':'processed',utr:detailMode==='wrong_utr'?'UTR-OTHER':detailMode==='blank_utr'?'':'UTR-SYNTHETIC-123',created_at:Math.floor((now+7000)/1000)});
   }
   if(url.includes('/settlements/recon/combined?')){
    assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
    return Response.json({entity:'collection',count:3,items:[
     {entity_id:'pay_Unrelated',type:'payment',notes:'other tenant data'},
     {entity_id:payId,type:'payment',order_id:orderId,amount:12345,debit:0,credit:12095,fee:250,tax:45,currency:'INR',settled:true,on_hold:reportMode==='hold',created_at:Math.floor((now+4000)/1000),settled_at:Math.floor((now+(reportMode==='future'?60000:7000))/1000),settlement_id:'setl_Synthetic123',settlement_utr:reportMode==='blank_utr'?'':reportMode==='space_utr'?'   ':'UTR-SYNTHETIC-123',payment_id:reportMode==='wrong_payment'?'pay_Other':null},
     {entity_id:'rfnd_Synthetic123',type:'refund',amount:1000,debit:1000,credit:0,fee:0,tax:0,currency:'INR',settled:false,on_hold:false,created_at:Math.floor((now+5000)/1000),payment_id:payId}
    ]});
   }
   return v.api(url,opts);
  };
  const body={tenantId:tid,purchaseId:id,settlementDate:'2026-11-20'};
  const request=(d,u=admin)=>handleRazorpaySettlementRecon(new Request(origin+'/v1/human/credits/settlement-recon',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(d)}),f.env,u,{now:now+9000,fetcher:api});
  const before=count(f),wallet=balance(f);
  const denied=await request(body,actor);assert.equal(denied.status,403);
  assert.equal((await request({...body,tenantId:other})).status,404);
  const result=await request(body);assert.equal(result.status,200,await result.clone().text());
  const data=await result.json();assert.equal(data.amountMatches,true);assert.equal(data.orderMatches,true);assert.equal(data.settlementVerified,true);assert.equal(data.bankCreditConfirmed,false);assert.equal(data.walletChanged,false);
  assert.equal(data.transactions.length,2);assert.equal(data.transactions[0].feePaise,250);assert.equal(data.transactions[0].taxPaise,45);assert.equal(data.transactions[0].settlementUtr,'UTR-SYNTHETIC-123');
  assert.deepEqual(data.settlementEvidence,{state:'verified',providerStatus:'processed',settlementAmountPaise:999999,settlementFeePaise:1234,settlementTaxPaise:123});assert.equal(detailReads,1);
  assert.equal(data.amountPaise,12345,'purchase amount remains transaction-specific');
  assert.equal(data.settlementEvidence.settlementAmountPaise,999999,'batch total is separately labeled and never attributed to the purchase');
  for(const [mode,state,providerStatus] of [['unavailable','detail_unavailable',null],['redirect','detail_unavailable',null],['wrong_id','detail_mismatch',null],['wrong_utr','detail_mismatch','processed'],['blank_utr','detail_mismatch','processed'],['failed','detail_not_processed','failed'],['created','detail_not_processed','created']]){
   detailMode=mode;
   const response=await request(body);assert.equal(response.status,200,mode);
   const d=await response.json();assert.equal(d.settlementVerified,false,mode);assert.equal(d.bankCreditConfirmed,false);assert.equal(d.walletChanged,false);assert.equal(d.settlementEvidence.state,state,mode);assert.equal(d.settlementEvidence.providerStatus,providerStatus,mode);
   if(['wrong_utr','blank_utr','failed','created'].includes(mode)){assert.equal(d.settlementEvidence.settlementAmountPaise,999999);assert.equal(d.settlementEvidence.settlementFeePaise,1234);assert.equal(d.settlementEvidence.settlementTaxPaise,123)}else assert.equal(d.settlementEvidence.settlementAmountPaise,null);
   assert.equal(JSON.stringify(d).includes('UTR-OTHER'),false);
  }
  const reads=detailReads;detailMode='verified';
  for(const mode of ['blank_utr','hold','future']){
   reportMode=mode;const response=await request(body);assert.equal(response.status,200,mode);
   const d=await response.json();assert.equal(d.settlementVerified,false,mode);assert.equal(d.settlementEvidence.state,'report_incomplete');
  }
  for(const mode of ['wrong_payment','space_utr']){reportMode=mode;assert.equal((await request(body)).status,503,mode)}
  assert.equal(detailReads,reads,'incomplete or conflicting report must not request settlement details');
  assert.equal(count(f),before);assert.equal(balance(f),wallet);
  assert.equal((await request({...body,settlementDate:'2026-02-31'})).status,400);
 }finally{f.close()}
});
