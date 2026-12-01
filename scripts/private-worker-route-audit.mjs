// Cloudflare route inventory is token-scoped, not account-wide proof.
// GET only: never expose zone IDs, domains, routes, credentials or bodies.
// APIs: /zones?account.id=... and /zones/{zone_id}/workers/routes.
import {readBoundedBytes} from '../src/scripted-speech.mjs';
const API='https://api.cloudflare.com/client/v4';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{32}$/i.test(x);
const services=new Set(['consent','dnd','notice-record','notice-identity','gst-irp'].map(x=>'ar3d-calling-'+x));
const PAGE=50,MAX_ZONES=200,MAX_ROUTES=10000;
async function read(url,token,fetcher){
 const r=await fetcher(url,{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(5000)});
 if(!r.ok||r.redirected||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||'')){
  try{await r.body?.cancel()}catch{}
  throw Error('route metadata unavailable');
 }
 const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(r,2*1024*1024)));
 if(data?.success!==true||!Array.isArray(data.result))throw Error('route metadata unavailable');
 return data;
}
export async function auditPrivateWorkerRoutes({accountId,token,fetcher=fetch}={}){
 const exposed=new Set();let checkedZones=0;
 try{
  if(!uuid(accountId)||typeof token!=='string'||token.length<20)throw Error('invalid credentials');
  const zones=new Set();
  let total=null,pages=null;
  for(let page=1;page<=MAX_ZONES/PAGE;page++){
   const query=new URLSearchParams({'account.id':accountId,match:'all',page:String(page),per_page:String(PAGE),order:'name',direction:'asc'});
   const data=await read(API+'/zones?'+query,token,fetcher),info=data.result_info;
   if(!info||info.page!==page||info.count!==data.result.length||info.per_page!==PAGE||
      !Number.isSafeInteger(info.total_count)||info.total_count<1||info.total_count>MAX_ZONES||
      !Number.isSafeInteger(info.total_pages)||info.total_pages!==Math.ceil(info.total_count/PAGE)||
      data.result.length>PAGE||data.result.length!==Math.min(PAGE,info.total_count-(page-1)*PAGE)||
      total!==null&&(total!==info.total_count||pages!==info.total_pages))throw Error('zone inventory incomplete');
   total=info.total_count;pages=info.total_pages;
   for(const zone of data.result){
    if(!uuid(zone?.id)||!uuid(zone?.account?.id)||zone.account.id.toLowerCase()!==accountId.toLowerCase()||zones.has(zone.id.toLowerCase()))throw Error('zone inventory scope mismatch');
    zones.add(zone.id.toLowerCase());
   }
   if(page===pages)break;
  }
  if(zones.size!==total||!zones.size)throw Error('zone inventory incomplete');
  const ids=[...zones];
  for(let start=0;start<ids.length;start+=5){
   // Preserve any positive exposure evidence even when another zone is
   // unreadable. Never turn a partial inventory into a clean audit.
   const group=await Promise.allSettled(ids.slice(start,start+5).map(async id=>{
    const data=await read(API+'/zones/'+id+'/workers/routes',token,fetcher);
    if(data.result.length>MAX_ROUTES||data.result_info?.total_pages>1||data.result_info?.count!==undefined&&data.result_info.count!==data.result.length)throw Error('route inventory incomplete');
    for(const route of data.result){
     if(!uuid(route?.id)||typeof route.pattern!=='string'||!route.pattern.length||route.script!=null&&typeof route.script!=='string')throw Error('route inventory malformed');
     if(services.has(route.script))exposed.add(route.script);
    }
    checkedZones++;
   }));
   if(group.some(x=>x.status==='rejected'))return {complete:false,checkedZones,exposed:[...exposed].sort()};
  }
  return {complete:true,checkedZones,exposed:[...exposed].sort()};
 }catch{return {complete:false,checkedZones,exposed:[...exposed].sort()}}
}
