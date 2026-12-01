// Shared CRM is the serialization point for BOTH commercial job types.
// Count uncertain and pre-submission funded claims conservatively. No new
// D1 round trip is required in the legacy atomic claim or capacity query.
// A terminal closure is append-only and can only reference a matching
// verified receipt. Funding claims and uncertain submissions are never
// dropped merely because their deadline passed.
export const industryOccupiedFor=alias=>{
 if(!['a','industry_funded_admissions'].includes(alias))throw Error('invalid capacity alias');
 return alias+".state IN('claiming','funded','unknown') AND NOT EXISTS(SELECT 1 FROM industry_terminal_closures terminal WHERE terminal.tenant_id="+alias+".tenant_id AND terminal.job_id="+alias+".job_id) AND NOT EXISTS(SELECT 1 FROM industry_dispatch_releases d WHERE d.tenant_id="+alias+".tenant_id AND d.job_id="+alias+".job_id AND d.state='not_submitted')";
};
export const industryOccupied=industryOccupiedFor('industry_funded_admissions');
export const industryCapacityState="CASE WHEN state='unknown' OR EXISTS(SELECT 1 FROM industry_dispatch_releases d WHERE d.tenant_id=industry_funded_admissions.tenant_id AND d.job_id=industry_funded_admissions.job_id AND d.state='unknown') THEN 'unknown' ELSE 'reserved' END";
export const noticeOccupied="state IN('claiming','funded','claimed','posting','submitted','unknown','no_post','receipt')";
export const noticeCapacityState="CASE WHEN state='unknown' THEN 'unknown' ELSE 'reserved' END";
export const behaviorCallOccupied=noticeOccupied;
export const behaviorCallCapacityState=noticeCapacityState;
export const commercialCapacityRows="SELECT tenant_id,lead_id,state FROM calling_jobs WHERE state IN('reserved','submitted','unknown') UNION ALL SELECT tenant_id,lead_id,"+industryCapacityState+" AS state FROM industry_funded_admissions WHERE "+industryOccupied+" UNION ALL SELECT tenant_id,lead_id,"+noticeCapacityState+" AS state FROM industry_notice_jobs WHERE "+noticeOccupied+" UNION ALL SELECT tenant_id,lead_id,"+behaviorCallCapacityState+" AS state FROM ai_behavior_call_jobs WHERE "+behaviorCallOccupied+" UNION ALL SELECT a.tenant_id,j.lead_id,CASE WHEN a.state=\'unused\' THEN \'unknown\' ELSE \'reserved\' END AS state FROM ai_handoff_attempts a JOIN ai_behavior_call_jobs j ON j.tenant_id=a.tenant_id AND j.id=a.job_id WHERE a.state IN(\'claiming\',\'offered\',\'unused\',\'receipt\')";
export const sharedCapacityCount="(SELECT COUNT(*) FROM ("+commercialCapacityRows+"))";
export const sharedTenantCapacityCount="(SELECT COUNT(*) FROM ("+commercialCapacityRows+") WHERE tenant_id=?)";
export const sharedTenantUnknown="NOT EXISTS(SELECT 1 FROM ("+commercialCapacityRows+") WHERE tenant_id=? AND state='unknown')";
