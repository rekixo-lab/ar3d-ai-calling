// Cloudflare limits each text/secret binding to 5 KiB. Shards are optional;
// old single-secret deployments remain compatible. Validate all shards as
// one registry, including duplicate tenants and signer-key reuse upstream.
const enc=new TextEncoder();
export const registryNames=base=>[base,...Array.from({length:16},(_,i)=>base+'_'+String(i+1).padStart(2,'0'))];
export function readRegistryRows(env,base){
 const rows=[];
 try{
  const names=registryNames(base),selector=base.replace(/_JSON$/,'_ACTIVE_SHARDS');
  const rawSelection=env?.[selector];
  let selected=names,explicit=false;
  if(rawSelection!==undefined&&rawSelection!==null){
   if(typeof rawSelection!=='string'||enc.encode(rawSelection).length>5120)return null;
   selected=JSON.parse(rawSelection);explicit=true;
   if(!Array.isArray(selected)||!selected.length||selected.length>names.length||
    new Set(selected).size!==selected.length||selected.some(x=>!names.includes(x)))return null;
  }
  // Wrangler preserves omitted secrets on deploy. An explicit active-shard
  // manifest prevents removed tenant credentials from remaining active.
  for(const name of selected){
   const raw=env?.[name];
   if(raw===undefined||raw===null||raw===''){if(explicit)return null;continue}
   if(typeof raw!=='string'||enc.encode(raw).length>5120)return null;
   const part=JSON.parse(raw);
   if(!Array.isArray(part)||!part.length||rows.length+part.length>200)return null;
   rows.push(...part);
  }
  return rows.length?rows:null;
 }catch{return null}
}
