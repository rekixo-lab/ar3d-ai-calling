// Quote and external payment evidence workflow. Never calls a payment provider.
import {currentSuperAdminMfa,requireMembership,mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
import {razorpayCheckoutAvailable,razorpayView} from './razorpay-topups.mjs';
import {listCreditPackages} from './credit-packages.mjs';
const BASE='/v1/human/credits/topups';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const token=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const seconds=x=>Number.isSafeInteger(x)&&x>=60&&x<=6000000&&x%60===0;
const paise=x=>Number.isSafeInteger(x)&&x>=1&&x<=1000000000;
const receipt=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:/-]{3,119}$/.test(x);
const reason=x=>typeof x==='string'&&x.trim().length>=10&&x.trim().length<=200&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(x);
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const err=(error,status=400)=>json({error},status);
const view=r=>({id:r.id,requestedSeconds:r.requested_seconds,requestedAt:r.requested_at,state:r.state,quotedPaise:r.quoted_paise,quotedAt:r.quoted_at,quoteExpiresAt:r.quote_expires_at,receiptRef:r.receipt_ref,submittedAt:r.submitted_at,closedAt:r.closed_at,closeReason:r.close_reason,transactionId:r.state==='credited'?'purchase:'+r.id:null});
const tenantGuard="EXISTS(SELECT 1 FROM tenants WHERE id=? AND status IN('trial','active'))";
const sessionGuard="EXISTS(SELECT 1 FROM human_users u JOIN human_sessions s ON s.user_id=u.id WHERE u.id=? AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?";
function authority(user,tid,now,admin){
 const sql=tenantGuard+' AND '+sessionGuard+(admin?" AND u.global_role='super_admin' AND EXISTS(SELECT 1 FROM human_mfa_settings m WHERE m.user_id=u.id AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at))":" AND EXISTS(SELECT 1 FROM tenant_memberships m WHERE m.tenant_id=? AND m.user_id=u.id AND m.role='client_admin' AND m.status='active'))");
 return {sql,args:[tid,user.id,user.token_hash,now,...(admin?[]:[tid])]};
}
export async function handleCreditTopups(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url);if(url.pathname!==BASE)return null;
 if(!['GET','POST'].includes(req.method))return err('method not allowed',405);
 const db=env.CONTROL_DB,admin=user?.globalRole==='super_admin';
 if(!db||!Number.isSafeInteger(now))return err('top-up service unavailable',503);
 if(!user?.id||!token(user.token_hash))return err('forbidden',403);
 let d;
 try{
  if(req.method==='GET'){
   d=Object.fromEntries(url.searchParams);
   if(!exact(d,['tenantId','offset'])||[...url.searchParams].length!==2||!/^\d{1,5}$/.test(d.offset))return err('invalid top-up query');
  }else{
   if(url.search||!mutationOriginAllowed(req))return err('same origin required',403);
   if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid request');
   try{d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)))}catch{return err('invalid request')}
  }
  const tid=d?.tenantId;if(!uuid(tid))return err('invalid company');
  if(admin? !await currentSuperAdminMfa(db,user,now): !await requireMembership(db,user,tid,true))return err('forbidden',403);
  const auth=authority(user,tid,now,admin),allowed=await db.prepare('SELECT 1 AS ok WHERE '+auth.sql).bind(...auth.args).first();
  if(!allowed)return err('forbidden',403);
  if(req.method==='GET'){
   const rows=(await db.prepare("SELECT q.*,p.state AS razorpay_state,p.checkout_url AS razorpay_url,p.payment_id AS razorpay_payment_id FROM tenant_credit_topups q LEFT JOIN razorpay_topup_links p ON p.topup_id=q.id AND p.tenant_id=q.tenant_id WHERE q.tenant_id=? ORDER BY CASE WHEN q.state IN('requested','quoted','submitted') THEN 0 ELSE 1 END,q.requested_at DESC,q.id LIMIT 51 OFFSET ?").bind(tid,Number(d.offset)).all()).results;
   return json({requests:rows.slice(0,50).map(r=>({...view(r),razorpay:razorpayView(r,env),closeReason:r.razorpay_state==='credited'?'Razorpay captured payment verified by API':r.close_reason})),hasMore:rows.length>50,onlinePayments:razorpayCheckoutAvailable(env),packages:admin?[]:await listCreditPackages(db)});
  }
  if(!uuid(d.id))return err('invalid top-up request ID');
  const get=()=>db.prepare('SELECT * FROM tenant_credit_topups WHERE tenant_id=? AND id=?').bind(tid,d.id).first();
  const stamp=new Date(now).toISOString(),conflict=()=>err('Top-up changed, receipt already used, or action no longer available. Refresh requests.',409);
  const done=async(status=200)=>{const row=await get();return row?json({request:view(row),onlinePayments:false},status):conflict()};
  let row=await get(),result;
  if(row&&['submit','cancel'].includes(d.action)){
   const link=await db.prepare('SELECT state FROM razorpay_topup_links WHERE topup_id=? AND tenant_id=?').bind(d.id,tid).first();
   if(link&&(d.action==='submit'||link.state!=='closed'))return err('Razorpay checkout owns this quote. Refresh payment status before any further action.',409);
  }
  if(d.action==='request'){
   if(admin)return err('client admin required',403);
   if(!exact(d,['tenantId','id','action','requestedSeconds'])||!seconds(d.requestedSeconds))return err('invalid calling minutes');
   if(row)return row.requested_by===user.id&&row.requested_seconds===d.requestedSeconds?done():conflict();
   result=await db.prepare("INSERT INTO tenant_credit_topups(id,tenant_id,requested_seconds,requested_by,requested_at) SELECT ?,?,?,?,? WHERE "+auth.sql+" AND NOT EXISTS(SELECT 1 FROM tenant_credit_topups WHERE id=? OR (tenant_id=? AND state IN('requested','quoted','submitted'))) AND NOT EXISTS(SELECT 1 FROM tenant_credit_purchases WHERE id=?) ON CONFLICT DO NOTHING RETURNING id").bind(d.id,tid,d.requestedSeconds,user.id,stamp,...auth.args,d.id,tid,d.id).first();
   if(result)return done(201);
   row=await get();return row&&row.requested_by===user.id&&row.requested_seconds===d.requestedSeconds?done():conflict();
  }
  if(!row)return err('top-up not found',404);
  const scope="tenant_id=? AND id=? AND "+auth.sql;
  const args=[tid,d.id,...auth.args];
  if(d.action==='quote'){
   if(!admin)return err('super admin required',403);
   if(!exact(d,['tenantId','id','action','quotedPaise'])||!paise(d.quotedPaise))return err('invalid quote');
   if(row.state==='quoted'&&row.quoted_paise===d.quotedPaise)return done();
   result=await db.prepare("UPDATE tenant_credit_topups SET state='quoted',quoted_paise=?,quoted_by=?,quoted_at=?,quote_expires_at=? WHERE state='requested' AND "+scope+" RETURNING id").bind(d.quotedPaise,user.id,stamp,new Date(now+7*86400000).toISOString(),...args).first();
  }else if(d.action==='submit'){
   if(admin)return err('client admin required',403);
   if(!exact(d,['tenantId','id','action','quotedPaise','receiptRef'])||!paise(d.quotedPaise)||!receipt(d.receiptRef))return err('invalid payment reference');
   const ref=d.receiptRef.toUpperCase();
   if(['submitted','credited'].includes(row.state)&&row.quoted_paise===d.quotedPaise&&row.receipt_ref===ref)return done();
   result=await db.prepare("UPDATE tenant_credit_topups SET state='submitted',receipt_ref=?,submitted_by=?,submitted_at=? WHERE state='quoted' AND quoted_paise=? AND quote_expires_at>? AND quoted_at<=? AND "+scope+" AND NOT EXISTS(SELECT 1 FROM tenant_credit_purchases WHERE id=?) RETURNING id").bind(ref,user.id,stamp,d.quotedPaise,stamp,stamp,...args,d.id).first();
  }else if(d.action==='approve'){
   if(!admin)return err('super admin required',403);
   if(!exact(d,['tenantId','id','action','quotedPaise','receiptRef','confirmReceived'])||!paise(d.quotedPaise)||!receipt(d.receiptRef)||d.confirmReceived!==true)return err('confirm the exact externally received payment');
   const ref=d.receiptRef.toUpperCase();
   if(row.state==='credited'&&row.quoted_paise===d.quotedPaise&&row.receipt_ref===ref)return done();
   // One insert invokes BOTH purchase allocation and top-up closure triggers.
   // No earlier read of the wallet balance is trusted for the write.
   result=await db.prepare("INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) SELECT q.id,q.tenant_id,q.receipt_ref,q.quoted_paise,q.requested_seconds,COALESCE((SELECT balance_seconds FROM tenant_minute_ledger WHERE tenant_id=q.tenant_id ORDER BY sequence DESC LIMIT 1),0),?,? FROM tenant_credit_topups q WHERE q.state='submitted' AND q.quoted_paise=? AND q.receipt_ref=? AND q.submitted_at<=? AND q.tenant_id=? AND q.id=? AND "+auth.sql+" AND NOT EXISTS(SELECT 1 FROM tenant_credit_purchases p WHERE p.id=q.id OR p.receipt_ref=q.receipt_ref) AND COALESCE((SELECT balance_seconds FROM tenant_minute_ledger WHERE tenant_id=q.tenant_id ORDER BY sequence DESC LIMIT 1),0)+q.requested_seconds<=1000000000 RETURNING id").bind(user.id,stamp,d.quotedPaise,ref,stamp,...args).first();
   if(!result){row=await get();if(row?.state==='credited'&&row.quoted_paise===d.quotedPaise&&row.receipt_ref===ref)return done()}
  }else if(d.action==='cancel'||d.action==='reject'){
   const reject=d.action==='reject';
   if(reject&&!admin)return err('super admin required',403);
   if(!exact(d,['tenantId','id','action','reason'])||!reason(d.reason))return err('enter an audit reason');
   const state=reject?'rejected':'cancelled',note=d.reason.trim();
   if(row.state===state&&row.close_reason===note)return done();
   result=await db.prepare("UPDATE tenant_credit_topups SET state=?,closed_by=?,closed_at=?,close_reason=? WHERE "+(reject?"state='submitted'":"state IN('requested','quoted')")+" AND "+scope+" RETURNING id").bind(state,user.id,stamp,note,...args).first();
  }else return err('invalid action');
  return result?done():conflict();
 }catch(e){
  // Constraint collisions are safe conflicts, never an indication of payment.
  if(/constraint|unique|top-up transition|receipt reserved|Razorpay checkout owns/i.test(String(e?.message||'')))return err('Top-up conflicts with an existing request, receipt or balance. Refresh.',409);
  console.error('Credit top-up unavailable',String(e?.name||'error'));return err('top-up service unavailable',503);
 }
}
