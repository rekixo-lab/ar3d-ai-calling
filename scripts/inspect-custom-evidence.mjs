// Diagnostic only. This reports existing production records, not a synthetic
// acceptance result or a new phone call. Never log tenant, call or job IDs,
// contact data, transcripts, monetary amounts, credential values or raw errors.
const count=x=>{if(!Number.isSafeInteger(x)||x<0)throw Error('invalid evidence count');return x};
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
export async function inspectCustomEvidence(select,{tenantId=null}={}){
 if(typeof select!=='function'||tenantId!==null&&!uuid(tenantId))throw Error('invalid evidence scope');
 const scope=tenantId===null?'':' WHERE tenant_id=?',args=tenantId===null?[]:[tenantId];
 const [totals]=await select('crm',"SELECT COUNT(*) AS total,COALESCE(SUM(state='settled'),0) AS settled,COALESCE(SUM(state='receipt'),0) AS receipt FROM ai_behavior_call_jobs"+scope,args);
 const jobs=await select('crm',"SELECT tenant_id,id,session_id,call_uuid,request_id,hangup_at,max_seconds,billed_seconds FROM ai_behavior_call_jobs WHERE state='settled'"+(tenantId===null?'':' AND tenant_id=?')+" ORDER BY verified_at DESC,id LIMIT 100",args);
 const out={totalReviewedJobs:count(totals.total),settledCdrJobs:count(totals.settled),pendingWalletReceipts:count(totals.receipt),sampledSettledJobs:count(jobs.length),signedSessionMatched:0,streamFinished:0,streamWithPlaybackAck:0,streamWithMeasuredReply:0,streamUsageVerified:0,clientWalletMatched:0,plivoExpenseReconciled:0,sarvamExpenseReconciled:0,bothExpensesReconciled:0,handsetQualityVerified:false,providerAccountCapacityVerified:false};
 if(jobs.length>100||jobs.length>out.settledCdrJobs)throw Error('invalid scope');
 if(!jobs.length)return out;
 const [v]=await select('control',`WITH scoped AS (
 SELECT json_extract(value,'$.tenant_id') AS tenant_id,json_extract(value,'$.id') AS job_id,json_extract(value,'$.session_id') AS session_id,json_extract(value,'$.call_uuid') AS call_uuid,json_extract(value,'$.request_id') AS request_id,json_extract(value,'$.hangup_at') AS hangup_at,json_extract(value,'$.max_seconds') AS max_seconds,json_extract(value,'$.billed_seconds') AS billed_seconds FROM json_each(?)
 ), evidence AS (
 SELECT p.id AS signed_session,CASE WHEN json_valid(p.survey_json) THEN p.survey_json ELSE '{}' END AS doc,
 h.state='settled' AND h.charged_seconds=j.billed_seconds AND h.evidence_ref='plivo-cdr:'||j.call_uuid AND h.reserved_seconds=j.max_seconds AND r.reserved_seconds=j.max_seconds AS wallet,
 a.actual_micros IS NOT NULL AND a.currency=r.plivo_currency AS plivo,
 b.actual_micros IS NOT NULL AND b.currency=r.sarvam_currency AS sarvam
 FROM scoped j LEFT JOIN scripted_phone_pilots p ON p.tenant_id=j.tenant_id AND p.job_id=j.job_id AND p.id=j.session_id AND p.provider_call_id=j.call_uuid AND p.provider_request_id=j.request_id AND p.hangup_at=j.hangup_at AND p.phase IN('completed','declined','ended','needs_review') AND json_extract(CASE WHEN json_valid(p.survey_json) THEN p.survey_json ELSE '{}' END,'$.phoneMeta.mode')='ai_behavior_call_v1'
 LEFT JOIN tenant_minute_holds h ON h.tenant_id=j.tenant_id AND h.job_id=j.job_id
 LEFT JOIN provider_cost_reservations r ON r.tenant_id=j.tenant_id AND r.job_id=j.job_id
 LEFT JOIN provider_cost_reconciliations a ON a.tenant_id=j.tenant_id AND a.job_id=j.job_id AND a.provider='plivo'
 LEFT JOIN provider_cost_reconciliations b ON b.tenant_id=j.tenant_id AND b.job_id=j.job_id AND b.provider='sarvam'
 ), signals AS (
 SELECT signed_session IS NOT NULL AS matched,wallet,plivo,sarvam,
 json_extract(doc,'$.phoneMeta.streamState')='finished' AS finished,
 json_extract(doc,'$.phoneMeta.streamMetrics.version')=1 AS metrics,
 json_extract(doc,'$.phoneMeta.streamMetrics.playbackAcks')>0 AS playback,
 json_extract(doc,'$.phoneMeta.streamMetrics.responseCount')>0 AS response,
 json_extract(doc,'$.phoneMeta.sttDurationUnknown')=0 AND json_type(doc,'$.phoneMeta.sttAudioMs')='integer' AND json_extract(doc,'$.phoneMeta.sttAudioMs') BETWEEN 0 AND 600000 AS usage
 FROM evidence
 )
 SELECT COALESCE(SUM(matched),0) AS signedSessionMatched,COALESCE(SUM(matched AND finished),0) AS streamFinished,COALESCE(SUM(matched AND finished AND metrics AND playback),0) AS streamWithPlaybackAck,COALESCE(SUM(matched AND finished AND metrics AND response),0) AS streamWithMeasuredReply,COALESCE(SUM(matched AND finished AND usage),0) AS streamUsageVerified,COALESCE(SUM(matched AND wallet),0) AS clientWalletMatched,COALESCE(SUM(matched AND wallet AND plivo),0) AS plivoExpenseReconciled,COALESCE(SUM(matched AND wallet AND sarvam),0) AS sarvamExpenseReconciled,COALESCE(SUM(matched AND wallet AND plivo AND sarvam),0) AS bothExpensesReconciled FROM signals`,[JSON.stringify(jobs)]);
 for(const k of ['signedSessionMatched','streamFinished','streamWithPlaybackAck','streamWithMeasuredReply','streamUsageVerified','clientWalletMatched','plivoExpenseReconciled','sarvamExpenseReconciled','bothExpensesReconciled']){
  out[k]=count(v[k]);if(out[k]>jobs.length)throw Error('invalid aggregate');
 }
 return out;
}
