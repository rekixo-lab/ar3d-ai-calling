// One bounded reconciliation per queue invocation; no provider create/cancel POST.
const MINUTE=60000,HOUR=60*MINUTE;
export async function enqueueRefundReconciliation(db,p,now){
 await db.prepare("INSERT INTO razorpay_reconcile_jobs(kind,object_id,tenant_id,account_id,due_ms) VALUES('refund',?,?,?,?) ON CONFLICT(kind,object_id) DO UPDATE SET due_ms=MIN(COALESCE(due_ms,excluded.due_ms),excluded.due_ms),generation=generation+1,attempts=0").bind(p.id,p.tenant_id,p.account_id,now).run();
}
export async function runReconcileJob(db,account,refundEnabled,run,{now=Date.now()}={}){
 if(!Number.isSafeInteger(now)||now<0)throw Error('invalid reconciliation clock');
 const lease=crypto.randomUUID();
 const job=await db.prepare("UPDATE razorpay_reconcile_jobs SET lease_id=?,lease_until=? WHERE (kind,object_id)=(SELECT kind,object_id FROM razorpay_reconcile_jobs WHERE account_id=? AND due_ms<=? AND (lease_until IS NULL OR lease_until<=?) AND (?=1 OR kind<>'refund') ORDER BY due_ms,kind,object_id LIMIT 1) AND (lease_until IS NULL OR lease_until<=?) RETURNING *").bind(lease,now+5*MINUTE,account,now,now,refundEnabled?1:0,now).first();
 if(!job)return {processed:0};
 let result;
 try{
  result=await run(job);
  if(!result||!['waiting','recovered','pending_credits','review_required','retry'].includes(result.outcome)||!(result.delay===null||Number.isSafeInteger(result.delay)&&result.delay>=MINUTE&&result.delay<=24*HOUR))throw Error('invalid reconciliation result');
 }catch{result={outcome:'retry',delay:Math.min(6*HOUR,15*MINUTE*2**Math.min(job.attempts,5))}}
 const due=result.delay===null?null:now+result.delay;
 // A newer signed event may enqueue work while the provider read is in flight.
 // Do not overwrite that newer due date or reset its retry count.
 const done=await db.prepare("UPDATE razorpay_reconcile_jobs SET due_ms=CASE WHEN generation=? THEN ? ELSE due_ms END,attempts=CASE WHEN generation<>? THEN attempts WHEN ?='retry' THEN attempts+1 ELSE 0 END,checked_ms=?,last_outcome=?,lease_id=NULL,lease_until=NULL WHERE kind=? AND object_id=? AND account_id=? AND tenant_id=? AND lease_id=?").bind(job.generation,due,job.generation,result.outcome,now,result.outcome,job.kind,job.object_id,account,job.tenant_id,lease).run();
 return {processed:Number(done.meta.changes)===1?1:0,outcome:result.outcome,kind:job.kind};
}
