// Cloudflare limits each text/secret binding to 5 KiB. Shards are optional;
// old single-secret deployments remain compatible. Validate all shards as
// one registry, including duplicate tenants and signer-key reuse upstream.
const enc=new TextEncoder();
export const registryNames=base=>[base,...Array.from({length:16},(_,i)=>base+'_'+String(i+1).padStart(2,'0'))];
export function readRegistryRows(env,base){
 const rows=[];
 try{
  for(const name of registryNames(base)){
   const raw=env?.[name];
   if(raw===undefined||raw===null||raw==='')continue;
   if(typeof raw!=='string'||enc.encode(raw).length>5120)return null;
   const part=JSON.parse(raw);
   if(!Array.isArray(part)||!part.length||rows.length+part.length>200)return null;
   rows.push(...part);
  }
  return rows.length?rows:null;
 }catch{return null}
}
