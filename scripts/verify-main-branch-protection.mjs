// Read-only release gate for the exact classic main branch protection.
import {readBoundedBytes} from '../src/scripted-speech.mjs';
const API='https://api.github.com';
const requiredChecks=['foundation-tests','browser-e2e'];
const jsonType=r=>/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||'');
export function validateMainProtection(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const checks=value.required_status_checks;
 const contexts=new Set([
  ...(Array.isArray(checks?.contexts)?checks.contexts:[]),
  ...(Array.isArray(checks?.checks)?checks.checks.map(x=>x?.context).filter(x=>typeof x==='string'):[])
 ]);
 const reviews=value.required_pull_request_reviews;
 return checks?.strict===true&&requiredChecks.every(x=>contexts.has(x))&&
  Number.isSafeInteger(reviews?.required_approving_review_count)&&reviews.required_approving_review_count>=1&&
  reviews.dismiss_stale_reviews===true&&value.enforce_admins?.enabled===true&&
  value.allow_force_pushes?.enabled===false&&value.allow_deletions?.enabled===false&&
  value.required_linear_history?.enabled===true;
}
export async function verifyMainBranchProtection({repository,token,fetcher=fetch}={}){
 if(typeof repository!=='string'||!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)||typeof token!=='string'||token.length<20)
  throw Error('main_protection_credentials_missing');
 let response;
 try{response=await fetcher(API+'/repos/'+repository+'/branches/main/protection',{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(5000)})}
 catch{throw Error('main_protection_inspection_unavailable')}
 if(response.status===404){try{await response.body?.cancel()}catch{}throw Error('main_branch_protection_missing')}
 if(!response.ok||response.redirected||!jsonType(response)){try{await response.body?.cancel()}catch{}throw Error('main_protection_inspection_unavailable')}
 let value;
 try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(response,65536)))}catch{throw Error('main_protection_inspection_unavailable')}
 if(!validateMainProtection(value))throw Error('main_branch_protection_incomplete');
 return {protected:true,requiredChecks:[...requiredChecks],reviewRequired:true,adminsEnforced:true};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 try{await verifyMainBranchProtection({repository:process.env.GITHUB_REPOSITORY,token:process.env.GITHUB_TOKEN});console.log('Protected main verified: required CI, review, admin enforcement, linear history and no force-push/delete.')}
 catch(e){const code=String(e?.message||'');console.error(['main_protection_credentials_missing','main_protection_inspection_unavailable','main_branch_protection_missing','main_branch_protection_incomplete'].includes(code)?code:'main_protection_inspection_unavailable');process.exitCode=1}
}
