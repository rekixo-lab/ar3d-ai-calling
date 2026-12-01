import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyMainProtected} from '../scripts/verify-main-protection.mjs';
const repository='rekixo-lab/ar3d-ai-calling',token='synthetic-github-read-token-123456';
test('read-only main branch API accepts only protected main',async()=>{
 let call;
 const result=await verifyMainProtected({repository,token,fetcher:async(url,init)=>{
  call={url,init};return Response.json({name:'main',protected:true});
 }});
 assert.deepEqual(result,{protected:true,branch:'main'});
 assert.equal(call.url,'https://api.github.com/repos/'+repository+'/branches/main');
 assert.equal(call.init.method,'GET');assert.equal(call.init.redirect,'manual');
 assert.equal(call.init.headers.Authorization,'Bearer '+token);
});
test('missing, unprotected and inaccessible main fail closed without logging response bodies',async()=>{
 await assert.rejects(verifyMainProtected({repository,token,fetcher:async()=>new Response('secret body',{status:404})}),/main_branch_missing/);
 await assert.rejects(verifyMainProtected({repository,token,fetcher:async()=>Response.json({name:'main',protected:false})}),/main_branch_unprotected/);
 await assert.rejects(verifyMainProtected({repository,token,fetcher:async()=>new Response('secret body',{status:403})}),/main_protection_inspection_unavailable/);
 await assert.rejects(verifyMainProtected({repository:'bad/path/extra',token}),/main_protection_credentials_missing/);
});
