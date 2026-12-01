// Read-only guard: never publish production from an unprotected main branch.
import {readBoundedBytes} from '../src/scripted-speech.mjs';
const jsonType=r=>/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||'');
export async function verifyMainProtected({repository,token,fetcher=fetch}={}){
 if(typeof repository!=='string'||!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)||typeof token!=='string'||token.length<20)
  throw Error('main_protection_credentials_missing');
 let response;
 try{response=await fetcher('https://api.github.com/repos/'+repository+'/branches/main',{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(5000)})}
 catch{throw Error('main_protection_inspection_unavailable')}
 if(response.status===404){try{await response.body?.cancel()}catch{}throw Error('main_branch_missing')}
 if(!response.ok||response.redirected||!jsonType(response)){try{await response.body?.cancel()}catch{}throw Error('main_protection_inspection_unavailable')}
 let value;
 try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(response,65536)))}catch{throw Error('main_protection_inspection_unavailable')}
 if(value?.name!=='main'||value.protected!==true)throw Error('main_branch_unprotected');
 return {protected:true,branch:'main'};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 try{await verifyMainProtected({repository:process.env.GITHUB_REPOSITORY,token:process.env.GITHUB_TOKEN});console.log('GitHub confirms main is protected.')}
 catch(e){const code=String(e?.message||'');console.error(['main_protection_credentials_missing','main_protection_inspection_unavailable','main_branch_missing','main_branch_unprotected'].includes(code)?code:'main_protection_inspection_unavailable');process.exitCode=1}
}
