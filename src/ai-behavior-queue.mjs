// Dedicated custom calling queue. No recipient data travels through it.
// Each target gets its own bounded D1 invocation; durable job/hold/session
// claims, not queue delivery guarantees, own money and carrier submission.
import {CAMPAIGN_CRON,dispatchSettings,inCallingWindow} from './scripted-campaign-dispatch.mjs';
import {behaviorQueueSelection,runBehaviorCallTick} from './ai-behavior-dispatch.mjs';
import {behaviorCallsEnabled,uuid} from './ai-behavior-jobs-common.mjs';
import {sharedCapacityCount} from './commercial-capacity.mjs';
import {razorpayRecoveryConfigured,runRazorpayRecoveryTick} from './razorpay-topups.mjs';
import {handoffRecoveryDue,runHandoffRecoveryTick} from './ai-handoff-live.mjs';
export const BEHAVIOR_TICK_QUEUE='ar3d-calling-behavior';
const HANDOFF='ar3d.handoff.reconcile',BILLING='ar3d.billing.reconcile',TICK='ar3d.behavior.tick',JOB='ar3d.behavior.job',MINUTE=60000,MAX_AGE=180000,MAX_NEW=8,MAX_RECOVER=8,MAX_PLANNED=20;
const slotOf=n=>Math.floor(n/MINUTE)*MINUTE;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const timestamp=n=>Number.isSafeInteger(n)&&n>=0;
const lanes=['fund','dial','recover'];
const jobMessage=(slot,lane,row)=>({version:1,type:JOB,slotStartMs:slot,lane,tenantId:row.tenant_id,jobId:row.id});
const tickMessage=slot=>({version:1,type:TICK,slotStartMs:slot});
function valid(body,now){
 if(!body||body.version!==1||!timestamp(body.slotStartMs)||body.slotStartMs%MINUTE!==0||body.slotStartMs>now||now-body.slotStartMs>=MAX_AGE)return false;
 return [TICK,BILLING,HANDOFF].includes(body.type)?exact(body,['version','type','slotStartMs']):
  body.type===JOB&&exact(body,['version','type','slotStartMs','lane','tenantId','jobId'])&&lanes.includes(body.lane)&&uuid(body.tenantId)&&uuid(body.jobId);
}
const configured=env=>typeof env.BEHAVIOR_TICKS?.send==='function'&&typeof env.BEHAVIOR_TICKS?.sendBatch==='function';
function allowedLanes(env,now){return behaviorCallsEnabled(env)&&inCallingWindow(now)?['dial','fund','recover']:['recover']}
export async function enqueueBehaviorTick(controller,env,{now=controller?.scheduledTime,queryBudget=45}={}){
 if(controller?.cron!==CAMPAIGN_CRON||!timestamp(now)||!configured(env)||queryBudget<40)return {queued:false,queriesUsed:0};
 let queriesUsed=0;
 try{
  const picks=allowedLanes(env,now).map(l=>behaviorQueueSelection(l,now));
  queriesUsed++;
  const due=await env.CRM_DB.prepare('SELECT 1 AS ok FROM ai_behavior_call_jobs WHERE '+picks.map(p=>'('+p.predicate+')').join(' OR ')+' LIMIT 1').bind(...picks.flatMap(p=>p.args)).first();
  if(!due)return {queued:false,queriesUsed,reason:'empty'};
  await env.BEHAVIOR_TICKS.send(tickMessage(slotOf(now)),{contentType:'json'});
  return {queued:true,queriesUsed};
 }catch{return {queued:false,queriesUsed,reason:'unavailable'}}
}
async function pick(db,lane,now,limit,recoveryKind=null){
 if(limit<1)return [];
 let {predicate,args}=behaviorQueueSelection(lane,now);
 if(recoveryKind==='close') {predicate="state IN('receipt','no_post')";args=[]}
 if(recoveryKind==='other')predicate="("+predicate+") AND state NOT IN('receipt','no_post')";
 const n=(await db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_call_jobs WHERE '+predicate).bind(...args).first())?.n;
 if(!Number.isSafeInteger(n)||n<0)throw Error('behavior_queue_count_invalid');
 if(!n)return [];
 // Interleave tenants by their per-tenant age rank, then rotate the window.
 // A permanently blocked oldest job cannot starve the rest of the batch.
 const offset=(Math.floor(now/MINUTE)*limit)%n;
 const sql="WITH candidates AS (SELECT tenant_id,id,ROW_NUMBER() OVER(PARTITION BY tenant_id ORDER BY "+(lane==='recover'?'updated_at':'release_expires_at')+",id) AS tenant_rank FROM ai_behavior_call_jobs WHERE "+predicate+") SELECT tenant_id,id FROM candidates ORDER BY tenant_rank,tenant_id,id LIMIT ? OFFSET ?";
 const first=(await db.prepare(sql).bind(...args,limit,offset).all()).results;
 let rows=first;
 if(offset&&first.length<limit&&first.length<n){
  const tail=(await db.prepare(sql).bind(...args,Math.min(offset,limit-first.length),0).all()).results;
  rows=[...first,...tail];
 }
 if(rows.some(r=>!uuid(r.tenant_id)||!uuid(r.id))||new Set(rows.map(r=>r.tenant_id+':'+r.id)).size!==rows.length)throw Error('behavior_queue_scope_invalid');
 return rows;
}
// Reserve slots for independently verified receipts/no-post closures without
// starving active/revoked jobs or uncertain submissions that need recovery.
export function prioritizeBehaviorRecovery(close,other){
 const first=Math.min(close.length,Math.max(MAX_RECOVER/2,MAX_RECOVER-other.length));
 return [...close.slice(0,first),...other.slice(0,MAX_RECOVER-first)];
}
export async function planBehaviorTick(env,{now,slot}){
 if(!timestamp(now)||!timestamp(slot)||slot!==slotOf(slot)||slot>now||now-slot>=MAX_AGE||!configured(env))return {planned:0};
 const settings=await dispatchSettings(env);
 if(settings.queryBudget<40)return {planned:0};
 const db=env.CRM_DB,available=allowedLanes(env,now),messages=[];
 // Recover old receipts before admitting further jobs into shared capacity.
 const close=await pick(db,'recover',now,MAX_RECOVER,'close'),other=await pick(db,'recover',now,MAX_RECOVER,'other');
 for(const r of prioritizeBehaviorRecovery(close,other))messages.push(jobMessage(slot,'recover',r));
 if(available.includes('dial')){
  const occupied=(await db.prepare('SELECT '+sharedCapacityCount+' AS n').first())?.n;
  if(!Number.isSafeInteger(occupied)||occupied<0)throw Error('behavior_queue_capacity_invalid');
  // Fixed fan-out <=20 messages per minute; each actual claim still checks
  // the shared global and per-company capacity, balance, consent and DND.
  const limit=Math.min(MAX_NEW,settings.maxConcurrent,MAX_PLANNED-messages.length);
  for(const r of await pick(db,'dial',now,limit))messages.push(jobMessage(slot,'dial',r));
  for(const r of await pick(db,'fund',now,Math.max(0,Math.min(limit,settings.maxConcurrent-occupied,MAX_PLANNED-messages.length))))messages.push(jobMessage(slot,'fund',r));
 }
 if(messages.length)await env.BEHAVIOR_TICKS.sendBatch(messages.map(body=>({body,contentType:'json'})));
 return {planned:messages.length};
}
export async function enqueueRazorpayRecoveryTick(controller,env){
 const at=controller?.scheduledTime;
 if(controller?.cron!==CAMPAIGN_CRON||!timestamp(at)||Math.floor(at/MINUTE)%5!==0||!configured(env)||!razorpayRecoveryConfigured(env))return {queued:false};
 try{await env.BEHAVIOR_TICKS.send({version:1,type:BILLING,slotStartMs:slotOf(at)},{contentType:'json'});return {queued:true}}
 catch{return {queued:false}}
}
export async function enqueueHandoffRecoveryTick(controller,env){
 const at=controller?.scheduledTime;
 if(controller?.cron!==CAMPAIGN_CRON||!timestamp(at)||!configured(env))return {queued:false};
 try{
  const due=await env.CRM_DB.prepare('SELECT 1 AS ok FROM ai_handoff_attempts WHERE '+handoffRecoveryDue+' LIMIT 1').bind(at).first();
  if(!due)return {queued:false};
  await env.BEHAVIOR_TICKS.send({version:1,type:HANDOFF,slotStartMs:slotOf(at)},{contentType:'json'});
  return {queued:true};
 }catch{return {queued:false}}
}
export async function handleBehaviorQueue(batch,env,{now=Date.now(),apiFetch=fetch,cdrFetch=fetch,run=runBehaviorCallTick,plan=planBehaviorTick,billing=runRazorpayRecoveryTick,handoff=runHandoffRecoveryTick}={}){
 if(batch?.queue!==BEHAVIOR_TICK_QUEUE||!Array.isArray(batch.messages)||!timestamp(now))throw Error('unexpected behavior queue');
 let attempted=false,processed=0,discarded=0,retried=0,planned=0,failed=0;
 for(const message of batch.messages){
  const d=message.body;
  if(!valid(d,now)){message.ack();discarded++;continue}
  if(attempted){message.retry({delaySeconds:5});retried++;continue}
  attempted=true;
  try{
   if(d.type===BILLING){await billing(env,{now,fetcher:apiFetch})}
   else if(d.type===HANDOFF){await handoff(env,{now,fetcher:cdrFetch})}
   else if(d.type===TICK){planned=(await plan(env,{now,slot:d.slotStartMs})).planned||0}
   else{
    const settings=await dispatchSettings(env);
    if(settings.queryBudget>=40){
     const result=await run(env,{now,apiFetch,cdrFetch,lane:d.lane,maxQueries:Math.min(40,settings.queryBudget-1),jobScope:{tenantId:d.tenantId,jobId:d.jobId}});
     // A separate invocation dials the exact funded job; if enqueue fails,
     // the next planner observes the funded state. No replay after a POST.
     if(d.lane==='fund'&&result?.state==='funded'&&configured(env))
      await env.BEHAVIOR_TICKS.send(jobMessage(slotOf(now),'dial',{tenant_id:d.tenantId,id:d.jobId}),{contentType:'json'});
    }
   }
  }catch{failed++}
  // Never retry an ambiguous provider mutation. Durable state remains
  // authoritative; the next fresh planner selects recoverable work.
  message.ack();processed++;
 }
 return {behaviorQueue:{processed,discarded,retried,planned,failed}};
}
