const encoder=new TextEncoder();

// Plivo's GET V3 SDK canonicalizes decoded query parameters in case-sensitive order.
export async function verifiedPlivoGet(req,config,url){
 const nonce=req.headers.get('X-Plivo-Signature-V3-Nonce')||'';
 const signature=req.headers.get('X-Plivo-Signature-V3')||'';
 const pairs=[...url.searchParams];
 if(!/^[\x21-\x7e]{1,128}$/.test(nonce)||signature.length>512||pairs.length>45||
    new Set(pairs.map(([name])=>name)).size!==pairs.length||
    pairs.some(([name,value])=>!/^[A-Za-z][A-Za-z0-9_.-]{0,127}$/.test(name)||/[&\u0000-\u001f\u007f]/u.test(value)))return false;
 pairs.sort(([a],[b])=>a<b?-1:a>b?1:0);
 const query=pairs.map(([name,value])=>name+'='+value).join('&');
 const payload=url.origin+url.pathname+(query?'?'+query:'')+'.'+nonce;
 const key=await crypto.subtle.importKey('raw',encoder.encode(config.token),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 for(const value of signature.split(',').map(s=>s.trim())){
  if(!/^[A-Za-z0-9+/]{43}=$/.test(value))continue;
  if(await crypto.subtle.verify('HMAC',key,Uint8Array.from(atob(value),c=>c.charCodeAt(0)),encoder.encode(payload)))return true;
 }
 return false;
}
