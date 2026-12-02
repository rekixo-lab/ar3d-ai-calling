// Shared URL and credential validation for the remaining optional notice/GST issuers.
// Consent and DND authorization no longer use this external adapter.
const reference=x=>typeof x==='string'&&x.length>=4&&x.length<=160&&x.trim()===x&&
 !/^client-declared:/i.test(x)&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(x);

export function authorityConfig(env){
 try{
  const token=env?.AUTHORITY_TOKEN,approval=env?.AUTHORITY_APPROVAL_REF,raw=env?.AUTHORITY_URL;
  if(typeof raw!=='string'||raw.length>2048||typeof token!=='string'||!/^[!-~]{24,2048}$/.test(token)||
   typeof approval!=='string'||!reference(approval))return null;
  const url=new URL(raw);
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||
   url.pathname==='/'||!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(url.hostname)||
   /\.(?:internal|local|localhost|invalid|test|example)$/i.test(url.hostname))return null;
  return {url:url.href,token};
 }catch{return null}
}
