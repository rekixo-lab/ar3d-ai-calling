import {demosJs} from './public-demos.mjs';
import {libraryAsset} from './public-library/routes.mjs';
import {geistFont} from './geist-font.mjs';
import {policyHtml,policyCss,policyJs,motionJs,requestKinds} from './public-policies.mjs';
import {landingImages} from './landing-images.mjs';
import {applicationPurposes} from './landing-industries.mjs';
import {landingHtml,landingJs,homepageCss,detailPages} from './landing-page.mjs';
import {currentSuperAdminMfa,mutationOriginAllowed,validEmail} from './human-auth.mjs';
import {reserveLoginAttempt} from './login-guard.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';

const prefix='private/client-applications/v1/';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(value,status=200)=>Response.json(value,{status,headers});
const favicon=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
 <defs><linearGradient id="brand" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#bb90ff"/><stop offset="1" stop-color="#7040d4"/></linearGradient></defs>
 <rect width="32" height="32" rx="9" fill="url(#brand)"/>
 <path d="M10 13v6m6-12v18m6-15v12" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round"/>
</svg>`;
const assets=new Map([...detailPages,['/demos.js',['text/javascript',demosJs]],['/favicon.svg',['image/svg+xml',favicon]],['/',['text/html',landingHtml]],['/policies',['text/html',policyHtml]],['/policies.css',['text/css',policyCss]],['/policy-request.js',['text/javascript',policyJs]],['/motion.js',['text/javascript',motionJs]],['/homepage.css',['text/css',homepageCss]],['/landing.css',['text/css',homepageCss]],['/landing.js',['text/javascript',landingJs]]]);
const purposes=new Set(applicationPurposes);
// Earlier forms and saved inbox entries used the displayed Hindi label as the value.
const previousPurposes=new Map([
 ['एडमिशन पूछताछ','Admissions enquiry'],['अपॉइंटमेंट रिमाइंडर','Appointment reminder'],
 ['प्रॉपर्टी पूछताछ','Property enquiry'],['वित्तीय सेवा सूचना','Financial service notice'],
 ['बैंकिंग सेवा सूचना','Banking service notice'],['पॉलिसी नवीनीकरण','Policy renewal'],
 ['साइट विज़िट फ़ॉलो-अप','Site visit follow-up'],['अन्य व्यावसायिक उपयोग','Other business use'],
 ['गोपनीयता या डेटा','Privacy or data'],['सहमति वापस लेना','Withdraw consent'],
 ['अनचाही कॉल या संदेश','Unwanted calls or messages'],['बिलिंग या रिफंड','Billing or refunds'],
 ['सुरक्षा','Security'],['सामग्री और कॉपीराइट','Content and copyright'],['अन्य शिकायत','Other complaint']
]);
const englishPurpose=value=>previousPurposes.get(value)??value;
const requestPattern=/^(\d{13})-([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/;
function field(value,max){
 return typeof value==='string'&&value.trim().length>0&&value.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(value)?value.trim():null;
}
export async function publicLanding(req,env){
 const url=new URL(req.url),path=url.pathname,asset=assets.get(path);
 const library=libraryAsset(req,url);
 if(library)return library;
 const isFont=path==='/fonts/geist-1.9.2.woff2';
 if(isFont||Object.hasOwn(landingImages,path)){
  if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
  const bytes=req.method==='HEAD'?null:Uint8Array.from(atob(isFont?geistFont:landingImages[path]),c=>c.charCodeAt(0));
  return new Response(bytes,{headers:{'Content-Type':isFont?'font/woff2':'image/webp','Cache-Control':'public,max-age=31536000,immutable','X-Content-Type-Options':'nosniff'}});
 }
 if(asset){
  if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
  return new Response(req.method==='HEAD'?null:asset[1],{headers:{...headers,'Content-Type':asset[0]+';charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src 'self'; font-src 'self'; media-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
 }
 const isPolicy=path==='/v1/public/policy-requests';
 if(!isPolicy&&path!=='/v1/public/client-applications')return null;
 if(req.method!=='POST')return json({error:'method not allowed'},405);
 if(!mutationOriginAllowed(req))return json({error:'same origin required'},403);
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return json({error:'JSON required'},415);
 let data;
 try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,4096)))}catch{return json({error:'invalid application'},400)}
 const match=requestPattern.exec(data?.requestId),now=Date.now();
 const mobile=field(data?.mobile,16)?.replace(/[ -]/g,'');
 let email;
 try{email=validEmail(field(data?.email,180))}catch{return json({error:'invalid email'},400)}
 const name=field(data?.name,100),company=field(data?.company,140),city=field(data?.city,100);
 if(!match||Math.abs(Number(match[1])-now)>86400000)return json({error:'invalid request'},400);
 const purpose=englishPurpose(data.purpose);
 let details;
 if(isPolicy){
  const message=typeof data.message==='string'?data.message.trim():null;
  if(!message||message.length<8||message.length>500||!requestKinds.includes(purpose))return json({error:'invalid request'},400);
  details={kind:'policy',message};
 }else{
  if(!name||!company||!city||!/^(?:\+91|91)?[6-9]\d{9}$/.test(mobile||'')||!purposes.has(purpose)||data.consent!==true)return json({error:'invalid application'},400);
  const brief=typeof data.brief==='string'?data.brief.trim():'';
  if(brief.length>500||data.language&&!['Hindi','English','Tamil','Telugu','Kannada','Malayalam','Marathi'].includes(data.language))return json({error:'invalid calling brief'},400);
  details={name,company,city,...(brief?{brief}:{}),...(data.language?{language:data.language}:{}),mobile:'+91'+mobile.slice(-10),consent:'application_contact_v1'};
 }
 try{
  if(typeof env.LOGIN_RATE_LIMIT_SECRET!=='string'||env.LOGIN_RATE_LIMIT_SECRET.length<32||!env.RECORDINGS?.put)throw Error('storage unavailable');
  const gate=await reserveLoginAttempt(req,{CONTROL_DB:env.CONTROL_DB,LOGIN_RATE_LIMIT_SECRET:env.LOGIN_RATE_LIMIT_SECRET+'/public-application-v1'},now);
  if(!gate.allowed)return json({error:gate.error},gate.status);
  const reference=(isPolicy?'REQ-':'AR-')+match[2].toUpperCase();
  const key=prefix+String(9999999999999-Number(match[1])).padStart(13,'0')+'-'+(isPolicy?'policy-':'')+match[2];
  const record={reference,...details,email,purpose,submittedAt:new Date(now).toISOString()};
  const saved=await env.RECORDINGS.put(key,JSON.stringify(record),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
  return json({reference},saved?201:200);
 }catch{return json({error:'application service unavailable'},503)}
}
export async function listClientApplications(req,env,user){
 if(req.method!=='GET')return json({error:'method not allowed'},405);
 if(!await currentSuperAdminMfa(env.CONTROL_DB,user))return json({error:'current MFA Super Admin required'},403);
 const cursor=new URL(req.url).searchParams.get('cursor');
 if(cursor&&cursor.length>2048)return json({error:'invalid cursor'},400);
 try{
  const page=await env.RECORDINGS.list({prefix,limit:15,...(cursor?{cursor}:{})});
  const records=await Promise.all(page.objects.map(async object=>{
   if(!object.key.startsWith(prefix))throw Error('invalid application key');
   const item=await env.RECORDINGS.get(object.key);
   if(!item)return null;
   const record=await item.json();
   return {...record,purpose:englishPurpose(record.purpose)};
  }));
  return json({applications:records.filter(Boolean),cursor:page.truncated?page.cursor:null});
 }catch{return json({error:'applications unavailable'},503)}
}
