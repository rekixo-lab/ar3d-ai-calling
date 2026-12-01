import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMainProtection,verifyMainBranchProtection} from '../scripts/verify-main-branch-protection.mjs';
const good={
 required_status_checks:{strict:true,contexts:['foundation-tests','browser-e2e']},
 required_pull_request_reviews:{required_approving_review_count:1,dismiss_stale_reviews:true},
 enforce_admins:{enabled:true},allow_force_pushes:{enabled:false},allow_deletions:{enabled:false},required_linear_history:{enabled:true}
};
const repository='rekixo-lab/ar3d-ai-calling',token='synthetic-github-read-token-123456';
test('requires PR review, both CI gates, stale review dismissal, enforced admins and linear protected main',()=>{
 assert.equal(validateMainProtection(good),true);
 for(const change of [
  {required_status_checks:{strict:false,contexts:['foundation-tests','browser-e2e']}},
  {required_status_checks:{strict:true,contexts:['foundation-tests']}},
  {required_pull_request_reviews:{required_approving_review_count:0,dismiss_stale_reviews:true}},
  {required_pull_request_reviews:{required_approving_review_count:1,dismiss_stale_reviews:false}},
  {enforce_admins:{enabled:false}},{allow_force_pushes:{enabled:true}},
  {allow_deletions:{enabled:true}},{required_linear_history:{enabled:false}}
 ])assert.equal(validateMainProtection({...good,...change}),false);
 assert.equal(validateMainProtection(null),false);
});
test('uses a read-only exact GitHub endpoint and never prints token or provider body',async()=>{
 let called;
 const result=await verifyMainBranchProtection({repository,token,fetcher:async(url,init)=>{called={url,init};return Response.json(good)}});
 assert.equal(result.protected,true);
 assert.equal(called.url,'https://api.github.com/repos/'+repository+'/branches/main/protection');
 assert.equal(called.init.method,'GET');assert.equal(called.init.redirect,'manual');
 assert.equal(called.init.headers.Authorization,'Bearer '+token);
});
test('missing, denied and incomplete protection fail closed without logging response body',async()=>{
 await assert.rejects(verifyMainBranchProtection({repository,token,fetcher:async()=>new Response('secret provider body',{status:404})}),/main_branch_protection_missing/);
 await assert.rejects(verifyMainBranchProtection({repository,token,fetcher:async()=>new Response('secret provider body',{status:403})}),/main_protection_inspection_unavailable/);
 await assert.rejects(verifyMainBranchProtection({repository,token,fetcher:async()=>Response.json({...good,enforce_admins:{enabled:false}})}),/main_branch_protection_incomplete/);
 await assert.rejects(verifyMainBranchProtection({repository:'../other',token}),/main_protection_credentials_missing/);
});
