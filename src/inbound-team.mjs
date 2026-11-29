import {verifiedPlivoGet} from './plivo-signature.mjs';

const xml=body=>new Response('<?xml version="1.0" encoding="UTF-8"?><Response>'+body+'</Response>',{
 headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store'}
});
const indianNumber=/^\+91[1-9]\d{9}$/;
const weekday=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const indianTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const hhmm=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const fallback='<Speak>The team is unavailable. Please contact us through the business website.</Speak><Hangup/>';
const digits=value=>String(value||'').replace(/^\+/,'');

export async function handleInboundTeamCall(req,env,now=new Date()){
 const url=new URL(req.url);
 if(req.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
 if(url.origin!=='https://aicalling.ar3dstudio.in'||!env.PLIVO_AUTH_TOKEN||
    !await verifiedPlivoGet(req,{token:env.PLIVO_AUTH_TOKEN},url))return new Response(null,{status:403});
 const to=env.AR3D_INBOUND_NUMBER,team=env.AR3D_INBOUND_TEAM_NUMBER;
 if(!indianNumber.test(to)||!indianNumber.test(team)||team===to||digits(url.searchParams.get('To'))!==digits(to)||
    url.searchParams.get('Direction')!=='inbound'||digits(url.searchParams.get('From'))===digits(team))return xml('<Hangup/>');
 const start=env.AR3D_INBOUND_OPEN_IST,end=env.AR3D_INBOUND_CLOSE_IST;
 const days=(env.AR3D_INBOUND_DAYS||'').split(',');
 if(!hhmm.test(start)||!hhmm.test(end)||start>=end||!days.every(day=>weekday.includes(day)))return xml(fallback);
 const parts=Object.fromEntries(indianTime.formatToParts(now).map(p=>[p.type,p.value]));
 const time=parts.hour+':'+parts.minute;
 if(!days.includes(parts.weekday)||time<start||time>=end)return xml(fallback);
 return xml('<Dial callerId="'+to+'" timeout="20" timeLimit="600"><Number>'+team+'</Number></Dial>'+fallback);
}
