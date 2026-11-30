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
 const recovered=await recoveredSeconds(db,p.id);
 const pos=await minutePosition(db,p.tenant_id),due=Math.max(0,v.target-recovered);
 return {purchaseId:p.id,paymentId:p.payment_id,paidPaise:p.paid_paise,refundedPaise:v.total,targetSeconds:v.target,recoveredSeconds:recovered,pendingSeconds:due,uncommittedSeconds:pos.uncommittedSeconds,canRecover:pos.uncommittedSeconds>=due,automaticEnabled:autoEnabled(env),policy:'proportional_pooled_uncommitted_only',walletChanged:false};
}
async function apply(db,p,v,actor,env,now){
 const before=await position(db,p,v,env);
 if(!v.row||v.row.state==='applied'||!before.canRecover)return before;
 // The update and ledger insertion share one SQLite statement. A concurrent
 // hold or recovery can never create a negative or overcommitted balance.
 let changed=false;
 try{
  const q=await db.prepare("UPDATE razorpay_refund_recoveries SET state='applied',applied_delta_seconds=MAX(0,target_seconds-COALESCE((SELECT SUM(r.applied_delta_seconds) FROM razorpay_refund_recoveries r WHERE r.purchase_id=? AND r.state='applied'),0)-COALESCE((SELECT SUM(c.applied_delta_seconds) FROM razorpay_chargeback_recoveries c WHERE c.purchase_id=?),0)-COALESCE((SELECT SUM(a.delta_seconds) FROM razorpay_chargeback_adjustments a WHERE a.purchase_id=?),0)),applied_by=?,applied_at=? WHERE id=? AND state='verified' AND tenant_id=?").bind(p.id,p.id,p.id,actor,iso(now),v.row.id,p.tenant_id).run();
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

async function recoveryPosition(db,purchaseId){
 const r=await db.prepare("SELECT COALESCE((SELECT SUM(applied_delta_seconds) FROM razorpay_refund_recoveries WHERE purchase_id=? AND state='applied'),0)+COALESCE((SELECT SUM(applied_delta_seconds) FROM razorpay_chargeback_recoveries WHERE purchase_id=?),0)+COALESCE((SELECT SUM(delta_seconds) FROM razorpay_chargeback_adjustments WHERE purchase_id=?),0) AS n,(SELECT COUNT(*) FROM razorpay_refund_recoveries WHERE purchase_id=? AND state='applied')+(SELECT COUNT(*) FROM razorpay_chargeback_recoveries WHERE purchase_id=?)+(SELECT COUNT(*) FROM razorpay_chargeback_adjustments WHERE purchase_id=?) AS revision").bind(purchaseId,purchaseId,purchaseId,purchaseId,purchaseId,purchaseId).first();
 if(!Number.isSafeInteger(r?.n)||r.n<0||!Number.isSafeInteger(r?.revision)||r.revision<0)throw Error('invalid net recovery position');
 return r;
}
async function recoveredSeconds(db,purchaseId){return (await recoveryPosition(db,purchaseId)).n}
const safeReference=v=>typeof v==='string'&&v.length>=8&&v.length<=160&&v.trim()===v&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
const mfaSql="EXISTS(SELECT 1 FROM human_users u JOIN human_sessions s ON s.user_id=u.id JOIN human_mfa_settings m ON m.user_id=u.id WHERE u.id=? AND u.global_role='super_admin' AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at)";
// Known dispute IDs cannot be omitted to reduce a reviewed net loss. This
// includes signed event history and all prior immutable settlement decisions.
async function knownDisputes(db,p){
 const rows=(await db.prepare("SELECT DISTINCT dispute_id FROM (SELECT json_extract(e.value,'$.id') AS dispute_id FROM razorpay_chargeback_recoveries c,json_each(c.evidence_json) e WHERE c.purchase_id=? UNION SELECT json_extract(e.value,'$.id') FROM razorpay_chargeback_adjustments a,json_each(a.evidence_json) e WHERE a.purchase_id=? UNION SELECT object_id FROM razorpay_adjustment_events WHERE topup_id=? AND tenant_id=? AND account_id=? AND kind LIKE 'payment.dispute.%' UNION SELECT object_id FROM razorpay_subscription_adjustment_events WHERE charge_id=? AND tenant_id=? AND account_id=? AND kind LIKE 'payment.dispute.%') LIMIT 6").bind(p.id,p.id,p.id,p.tenant_id,p.account_id,p.id,p.tenant_id,p.account_id).all()).results;
 if(rows.length>5||rows.some(x=>!id(x.dispute_id,'disp_')))throw Error('complete dispute coverage requires specialist review');
 return rows.map(x=>x.dispute_id).sort();
}
async function priorLostDisputes(db,p){
 const rows=(await db.prepare("SELECT json_extract(ev,'$.id') AS id,json_extract(ev,'$.amountPaise') AS amount,MAX(json_extract(ev,'$.deductedPaise')) AS deducted FROM (SELECT e.value AS ev FROM razorpay_chargeback_recoveries c,json_each(c.evidence_json) e WHERE c.purchase_id=? AND c.applied_delta_seconds>0 UNION ALL SELECT e.value FROM razorpay_chargeback_adjustments a,json_each(a.evidence_json) e WHERE a.purchase_id=? AND a.delta_seconds>0) WHERE json_extract(ev,'$.status')='lost' GROUP BY id,amount LIMIT 21").bind(p.id,p.id).all()).results;
 if(rows.length>20)throw Error('prior loss history requires specialist review');
 return rows;
}
export async function handleChargebackRecovery(req,env,user,{now,fetcher,c,vendor}){
 const u=new URL(req.url);if(u.pathname!=='/v1/human/credits/chargeback-recovery')return null;
 if(req.method!=='POST')return fail('method not allowed',405);
 if(u.search||!mutationOriginAllowed(req))return fail('same origin required',403);
 const db=env.CONTROL_DB;if(!db||!c)return fail('gateway unavailable',503);
 if(user?.globalRole!=='super_admin'||!user.id||!await currentSuperAdminMfa(db,user,now))return fail('current Super Admin MFA required',403);
 try{
  let d;try{if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return fail('invalid request');d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,4096)))}catch{return fail('invalid request')}
  if(typeof d?.tenantId!=='string'||!UUID.test(d.tenantId)||typeof d.purchaseId!=='string'||!UUID.test(d.purchaseId)||!['verify','recover','restore'].includes(d.action)||!Array.isArray(d.disputeIds)||d.disputeIds.length<1||d.disputeIds.length>5||d.disputeIds.some(x=>!id(x,'disp_'))||new Set(d.disputeIds).size!==d.disputeIds.length)return fail('invalid chargeback review');
  const baseKeys=['tenantId','purchaseId','action','disputeIds'];
  if(d.action==='verify'?!exact(d,baseKeys):!exact(d,[...baseKeys,'recoveryId','netLossPaise','expectedEvidenceDigest','expectedRefundedPaise','expectedRecoveredSeconds','expectedRecoveryRevision','settlementReference','confirmed'])||typeof d.recoveryId!=='string'||!UUID.test(d.recoveryId)||!Number.isSafeInteger(d.netLossPaise)||!Number.isSafeInteger(d.expectedRefundedPaise)||!Number.isSafeInteger(d.expectedRecoveredSeconds)||d.expectedRecoveredSeconds<0||!Number.isSafeInteger(d.expectedRecoveryRevision)||d.expectedRecoveryRevision<0||typeof d.expectedEvidenceDigest!=='string'||!/^[a-f0-9]{64}$/.test(d.expectedEvidenceDigest)||!safeReference(d.settlementReference)||d.confirmed!==true)return fail('reviewed net settlement confirmation required');
  const p=await source(db,d.tenantId,d.purchaseId);
  if(!p||p.account_id!==c.account)return fail('verified gateway purchase not found',404);
  const known=await knownDisputes(db,p);
  if(known.some(x=>!d.disputeIds.includes(x)))return json({error:'Include all previously recorded dispute IDs for this payment',knownDisputeIds:known},409);
  const v=await verify(db,p,c,vendor,fetcher,now),evidence=[];
  for(const disputeId of [...d.disputeIds].sort()){
   const x=await vendor(c,'disputes/'+disputeId,{fetcher});
   if(x?.id!==disputeId||x.entity!=='dispute'||x.payment_id!==p.payment_id||x.currency!=='INR'||!['lost','won','closed'].includes(x.status)||!['fraud','retrieval','chargeback','pre_arbitration','arbitration'].includes(x.phase)||!Number.isSafeInteger(x.amount)||x.amount<1||x.amount>p.paid_paise||!Number.isSafeInteger(x.amount_deducted)||x.amount_deducted<0||x.amount_deducted>x.amount||(x.status==='lost'?x.amount_deducted===0||!['chargeback','pre_arbitration','arbitration'].includes(x.phase):x.amount_deducted!==0))return fail('Matching final dispute and deduction evidence required; pending or ambiguous dispute cannot change wallet',409);
   evidence.push({id:x.id,phase:x.phase,status:x.status,amountPaise:x.amount,deductedPaise:x.amount_deducted});
  }
  const encoded=JSON.stringify(evidence),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(encoded))),x=>x.toString(16).padStart(2,'0')).join('');
  const deducted=evidence.reduce((a,x)=>a+x.deductedPaise,0),maximum=Math.min(p.paid_paise,v.total+deducted),minimum=Math.max(v.total,Math.min(p.paid_paise,Math.max(...evidence.map(x=>x.deductedPaise))));
  const historical=await priorLostDisputes(db,p);
  const won=evidence.filter(x=>x.status==='won'&&historical.some(h=>h.id===x.id&&h.amount===x.amountPaise&&h.deducted>0)).map(x=>x.id);
  const recovery=await recoveryPosition(db,p.id),recovered=recovery.n,pos=await minutePosition(db,p.tenant_id);
  const proportional=amount=>Number(BigInt(p.purchased_seconds)*BigInt(amount)/BigInt(p.paid_paise));
  const details={purchaseId:p.id,paymentId:p.payment_id,paidPaise:p.paid_paise,processedRefundPaise:v.total,providerDeductedPaise:deducted,minimumNetLossPaise:minimum,maximumNetLossPaise:maximum,evidenceDigest:digest,disputes:evidence,knownDisputeIds:known,reversedDisputeIds:won,recoveredSeconds:recovered,recoveryRevision:recovery.revision,maximumRestorableSeconds:won.length?Math.max(0,recovered-proportional(minimum)):0,uncommittedSeconds:pos.uncommittedSeconds,bankSettlementAutomaticallyVerified:false,walletChanged:false};
  if(d.action==='verify')return json(details);
  if(d.expectedRefundedPaise!==v.total||d.expectedEvidenceDigest!==digest||d.netLossPaise<minimum||d.netLossPaise>maximum)return fail('provider evidence or reviewed cumulative net loss changed',409);
  const prior=await db.prepare('SELECT * FROM razorpay_chargeback_adjustments WHERE id=?').bind(d.recoveryId).first();
  if(prior){
   if(prior.purchase_id!==p.id||prior.tenant_id!==p.tenant_id||prior.actor!==user.id||prior.net_loss_paise!==d.netLossPaise||prior.evidence_digest!==digest||prior.settlement_ref!==d.settlementReference||prior.refunded_paise!==v.total||prior.previous_recovered_seconds!==d.expectedRecoveredSeconds||prior.previous_revision!==d.expectedRecoveryRevision||(prior.delta_seconds<0)!==(d.action==='restore'))return fail('adjustment request changed',409);
   return json({...details,recoveryId:prior.id,appliedDeltaSeconds:Math.max(0,prior.delta_seconds),restoredSeconds:Math.max(0,-prior.delta_seconds),replayed:true});
  }
  // Historical request IDs remain reserved and readable, not reusable.
  const legacy=await db.prepare('SELECT * FROM razorpay_chargeback_recoveries WHERE id=?').bind(d.recoveryId).first();
  if(legacy){
   if(d.action!=='recover'||legacy.purchase_id!==p.id||legacy.tenant_id!==p.tenant_id||legacy.actor!==user.id||legacy.net_loss_paise!==d.netLossPaise||legacy.evidence_digest!==digest||legacy.settlement_ref!==d.settlementReference||legacy.refunded_paise!==v.total||legacy.target_seconds-legacy.applied_delta_seconds!==d.expectedRecoveredSeconds)return fail('historical recovery request changed',409);
   return json({...details,recoveryId:legacy.id,appliedDeltaSeconds:legacy.applied_delta_seconds,restoredSeconds:0,replayed:true});
  }
  if(recovered!==d.expectedRecoveredSeconds||recovery.revision!==d.expectedRecoveryRevision)return fail('wallet recovery position changed; verify again',409);
  const target=proportional(d.netLossPaise),delta=target-recovered;
  if(d.action==='recover'&&(delta<=0||deducted===0))return fail('No additional verified chargeback recovery; use restoration only for a confirmed reversal',409);
  if(d.action==='restore'&&(delta>=0||!won.length))return fail('No eligible previously recovered chargeback is confirmed won; no restoration applied',409);
  if(delta>pos.uncommittedSeconds)return fail('Insufficient uncommitted minutes; no wallet recovery applied',409);
  // Exact reviewed recovery position, current refund floor, complete known
  // dispute set and ledger mutation are checked in one database statement.
  const saved=await db.prepare("INSERT INTO razorpay_chargeback_adjustments(id,purchase_id,tenant_id,account_id,payment_id,refunded_paise,deducted_paise,net_loss_paise,previous_revision,previous_recovered_seconds,target_seconds,delta_seconds,evidence_json,evidence_digest,settlement_ref,actor,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE "+mfaSql+" AND NOT EXISTS(SELECT 1 FROM razorpay_chargeback_recoveries WHERE purchase_id=? AND settlement_ref=?) ON CONFLICT DO NOTHING RETURNING id").bind(d.recoveryId,p.id,p.tenant_id,c.account,p.payment_id,v.total,deducted,d.netLossPaise,recovery.revision,recovered,target,delta,encoded,digest,d.settlementReference,user.id,iso(now),user.id,user.token_hash,now,p.id,d.settlementReference).first();
  if(!saved)return fail('settlement reference already recorded or authorization changed; refresh',409);
  return json({...details,recoveryId:saved.id,reviewedNetLossPaise:d.netLossPaise,appliedDeltaSeconds:Math.max(0,delta),restoredSeconds:Math.max(0,-delta),recoveredSeconds:target,recoveryRevision:recovery.revision+1,walletChanged:true},201);
 }catch{console.error('Reviewed chargeback adjustment pending');return fail('Chargeback settlement not confirmed; refresh and review before retrying',503)}
}
