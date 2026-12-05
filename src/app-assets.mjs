import {propertyWhatsAppJs} from './property-whatsapp-ui.mjs';
import {industryAgentJs} from './industry-agent-ui.mjs';
import {aiBehaviorJs} from './ai-behavior-ui.mjs';
import {aiBehaviorVoiceJs} from './ai-behavior-voice-ui.mjs';
import {behaviorCallJobsJs} from './ai-behavior-jobs-ui.mjs';
import {industryCampaignJs} from './industry-campaign-ui.mjs';
import {externalCrmJs} from './external-crm-ui.mjs';
export const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#171717"><title>AR3D AI Calling</title><link rel="stylesheet" href="/app/assets/style.css"></head><body><div id="app" role="main"><p>Loading AR3D AI Calling…</p></div><script src="/app/assets/app.js" defer></script></body></html>`;
export {css} from './dashboard-styles.mjs';
export const js=String.raw`'use strict';
const root=document.getElementById('app');
const state={me:null,tenant:null,notice:'',clientTab:'home',clientSetTab:null};
const node=(tag,props={},children=[])=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')n.className=v;else if(k==='value')n.value=v;else if(k==='type')n.type=v;else if(k==='onclick')n.addEventListener('click',v);else if(k==='onsubmit')n.addEventListener('submit',v);else if(k==='text')n.textContent=v;else n.setAttribute(k,String(v))}for(const ch of (Array.isArray(children)?children:[children])){if(ch!==null&&ch!==undefined)n.append(ch instanceof Node?ch:document.createTextNode(String(ch)))}return n};
const div=(className,...ch)=>node('div',{class:className},ch);
const iconPaths={wallet:'M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h15v-4 M3 8h17a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-5a4 4 0 0 1 0-8h5 M16 12h.01',clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2',receipt:'M4 3l3 2 3-2 3 2 3-2 4 2v16l-4-2-3 2-3-2-3 2-3-2z M8 9h8 M8 13h8 M8 17h4',chart:'M3 3v18h18 M7 16v-4 M12 16V7 M17 16V4',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',phone:'M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 3.09 5.18 2 2 0 0 1 5.08 3h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.69 2.79a2 2 0 0 1-.45 2.11L9.05 10.9a16 16 0 0 0 4.05 4.05l1.27-1.27a2 2 0 0 1 2.11-.45c.89.33 1.83.56 2.79.69A2 2 0 0 1 22 16.92',shield:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11 M9 12l2 2 4-4',mail:'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2 M22 6l-10 7L2 6',settings:'M4 7h16 M4 17h16 M8 4v6 M16 14v6',upload:'M12 16V3 M7 8l5-5 5 5 M3 16v4a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-4',plus:'M12 5v14 M5 12h14',arrow:'M5 12h14 M13 6l6 6-6 6',logout:'M9 21H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5 M16 17l5-5-5-5 M21 12H9',spark:'m12 3 2.7 6.3L21 12l-6.3 2.7L12 21l-2.7-6.3L3 12l6.3-2.7L12 3',calendar:'M4 5h16v16H4z M16 3v4 M8 3v4 M4 11h16',play:'m8 5 11 7-11 7V5',pause:'M8 5v14 M16 5v14',refresh:'M20 7v5h-5 M4 17v-5h5 M6.1 7a7 7 0 0 1 11.6-2L20 8 M4 16l2.3 3a7 7 0 0 0 11.6-2',search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h5'};
function icon(name){const n=document.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('class','icon');n.setAttribute('aria-hidden','true');const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',iconPaths[name]||iconPaths.grid);n.append(p);return n}
Object.assign(iconPaths,{
 building:'M3 21h18 M5 21V5l8-2v18 M13 9h6v12 M8 8v1 M8 12v1 M8 16v1 M16 13v1 M16 17v1',
 check:'m5 12 4 4L19 6',close:'m6 6 12 12 M18 6 6 18',
 edit:'m15 5 4 4 M4 20l4-1L20 7l-4-4L4 15z',eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12 M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
 eyeOff:'M3 3l18 18 M10.6 10.6a2 2 0 0 0 2.8 2.8 M9.5 5.3A12.9 12.9 0 0 1 12 5c6.5 0 10 7 10 7a15.2 15.2 0 0 1-2.1 2.9 M6.2 6.2C3.5 8.2 2 12 2 12s3.5 7 10 7a10 10 0 0 0 5.1-1.3',
 download:'M12 3v13 M7 11l5 5 5-5 M4 17v4h16v-4',chevronLeft:'m15 6-6 6 6 6',chevronRight:'m9 6 6 6-6 6',
 alert:'M12 8v4 M12 16h.01 M10.3 3.9 2.5 18a1.4 1.4 0 0 0 1.3 2h16.4a1.4 1.4 0 0 0 1.3-2L13.7 3.9a2 2 0 0 0-3.4 0',
 history:'M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5 M12 7v5l3 2'
});
const sectionIcon=s=>/wallet|credit|minute/i.test(s)?'wallet':/transaction|billing/i.test(s)?'receipt':/usage|report/i.test(s)?'chart':/security|auth|access|verification/i.test(s)?'shield':/invite/i.test(s)?'mail':/call|voice/i.test(s)?'phone':/client|customer|lead/i.test(s)?'users':/import|excel|export/i.test(s)?'file':/visit/i.test(s)?'calendar':/agent|AI/i.test(s)?'spark':'settings';
const title=(s,tag='h2')=>node(tag,{},[icon(sectionIcon(s)),node('span',{text:s})]);
function buttonIcon(label){
 const s=label.toLowerCase();
 if(/sign out/.test(s))return 'logout';
 if(/^(?:close|cancel|dismiss)/.test(s))return 'close';
 if(/^previous|^back\b/.test(s))return 'chevronLeft';
 if(/^next\b/.test(s))return 'chevronRight';
 if(/refresh|^load|retry/.test(s))return 'refresh';
 if(/export|download/.test(s))return 'download';
 if(/upload|import/.test(s))return 'upload';
 if(/search|find/.test(s))return 'search';
 if(/pause/.test(s))return 'pause';
 if(/^start|^resume|^run|^test/.test(s))return 'play';
 if(/^save|^confirm|^approve|^validate/.test(s))return 'check';
 if(/^edit|^update/.test(s))return 'edit';
 if(/^view|^show|^preview/.test(s))return 'eye';
 if(/^create|^add|^invite/.test(s))return 'plus';
 return 'arrow';
}
const btn=(label,fn,secondary=false)=>node('button',{class:'btn'+(secondary?' secondary':''),type:'button',onclick:fn},[icon(buttonIcon(label)),node('span',{text:label})]);
const input=(name,type='text',placeholder='')=>node('input',{class:'field',name,type,placeholder,required:'required'});
const lab=(text,control)=>node('label',{},[node('span',{class:'label',text}),control]);
let passwordFieldId=0;
function passwordLab(text,control,description='password'){
 const id='auth-password-'+(++passwordFieldId);
 control.id=id;
 const toggle=node('button',{class:'password-visibility',type:'button','aria-controls':id,
  'aria-label':'Show '+description,title:'Show '+description},icon('eye'));
 toggle.addEventListener('click',()=>{
  const reveal=control.type==='password';
  control.type=reveal?'text':'password';
  const action=(reveal?'Hide ':'Show ')+description;
  toggle.setAttribute('aria-label',action);toggle.title=action;
  toggle.replaceChildren(icon(reveal?'eyeOff':'eye'));
 });
 return div('password-label',node('label',{class:'label',for:id,text}),
  div('password-control',control,toggle));
}
function notice(msg,isError=false){state.notice=msg;const old=document.getElementById('notice');if(old)old.remove();const area=document.getElementById('notice-anchor')||root;area.prepend(node('div',{id:'notice',class:'banner '+(isError?'err':'success'),text:msg}))}
async function api(path,method='GET',payload){const r=await fetch(path,{method,credentials:'same-origin',headers:payload?{'Content-Type':'application/json'}:{},body:payload?JSON.stringify(payload):undefined,cache:'no-store'});const data=await r.json();if(!r.ok){const error=Error(data.error||data.code||data.notice||'Request failed');error.status=r.status;error.code=data.code;throw error}return data}
function asError(e){notice(e instanceof Error?e.message:'Unexpected error',true)}
function table(headers,rows){const t=node('table',{class:'table'});const h=node('tr');headers.forEach(v=>h.append(node('th',{text:v})));t.append(node('thead',{},h));const b=node('tbody');rows.forEach(row=>{const tr=node('tr');row.forEach(v=>{const text=String(v??'—');const cell=node('td');if(v instanceof Node){cell.append(v);tr.append(cell);return}if(['active','completed','submitted','running','trial','paused','queued','draft','suspended','failed','unknown','blocked'].includes(text))cell.append(node('span',{class:'badge '+(['active','completed','running'].includes(text)?'positive':['trial','paused','queued','draft','submitted'].includes(text)?'pending':'negative'),text}));else cell.textContent=text;tr.append(cell)});b.append(tr)});if(!rows.length)b.append(node('tr',{},node('td',{class:'empty-state',colspan:headers.length,text:'No records yet'})));t.append(b);return div('tablewrap',t)}
async function load(){
 const teamInvite=location.hash.match(/^#team-invite=([a-f0-9]{64})$/);
 if(teamInvite){
  try{state.me=await api('/v1/human/me')}
  catch{state.me=null}
  if(state.me)root.replaceChildren(div('auth',div('card',title('Team invitation'),node('p',{text:'Open this invitation in a private window to use the invited account.'}),btn('Back to dashboard',()=>openSignIn()))));
  else teamEnrollView(teamInvite[1]);
  return;
 }
 const invite=location.hash.match(/^#invite=([a-f0-9]{64})$/);
 if(invite){
  // Opening an invitation must never replace an existing session.
  try{state.me=await api('/v1/human/me');inviteSessionNotice()}
  catch{state.me=null;inviteView(invite[1])}
  return;
 }
 const malformedInvitation=location.hash.startsWith('#invite=');
 if(malformedInvitation)history.replaceState(null,'','/app');
 try{state.me=await api('/v1/human/me');dashboard()}
 catch{state.me=null;login('',malformedInvitation?unavailableInvitationMessage:'')}

}
const unavailableInvitationMessage='This invitation has already been used, expired, or does not match the invited email. If you have activated your account, sign in with your existing password. For first-time access, ask your administrator to check the invited email and share a new link if needed.';
function openSignIn(email='',message=''){
 history.replaceState(null,'','/app');
 if(state.me){dashboard();return}
 login(email,message);
}
function login(emailValue='',message=''){
 root.replaceChildren();
 const email=input('email','email','you@company.com'),pass=input('password','password','Enter your password');
 email.value=emailValue;email.autocomplete='username';pass.autocomplete='current-password';
 const submit=node('button',{class:'btn',type:'submit',text:'Sign in'});
 const form=node('form',{class:'stack'},[lab('Email address',email),passwordLab('Password',pass),submit]);
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(submit.disabled)return;submit.disabled=true;
  try{
   const res=await api('/v1/human/login','POST',{email:email.value,password:pass.value});
   if(res.passwordResetRequired){teamPasswordView(email.value,pass.value);pass.value='';return}
   if(res.mfaRequired){mfaChallengeView(res.challenge);return}
   await load();
  }catch(err){asError(err)}
  finally{submit.disabled=false}
 });
 root.append(div('auth',div('card',title('AR3D AI Calling','h1'),
  node('p',{class:'muted',text:'Sign in to your dashboard with your email and password.'}),
  message?node('p',{class:'note',role:'status',text:message}):null,div('stack',form))));
}
function teamPasswordView(email,temporaryPassword){
 const password=input('newPassword','password'),again=input('confirmPassword','password'),code=teamCode();
 for(const field of [password,again]){field.autocomplete='new-password';field.minLength=12;field.maxLength=128}
 const form=teamForm('Save new password',[passwordLab('New password (12 or more characters)',password,'new password'),
  passwordLab('Confirm new password',again,'confirmation password'),lab('Your authenticator code',code)],async()=>{
  if(password.value!==again.value)throw Error('The two passwords must match.');
  await api('/v1/human/team/finish-password-reset','POST',{email,temporaryPassword,password:password.value,code:code.value});
  openSignIn(email,'Password changed. Sign in with your new password and the next code from your authenticator.');
 });
 root.replaceChildren(div('auth',div('card',title('Choose your password','h1'),node('p',{text:email}),form,
  btn('Back to sign in',()=>openSignIn(email),true))));
 password.focus();
}
function mfaChallengeView(challenge){
  root.replaceChildren();
  const mode=node('select',{class:'field'},[
    node('option',{value:'totp',text:'Authenticator 6-digit code'}),
    node('option',{value:'recovery',text:'One-time recovery code'})
  ]);
  const code=input('otp','text','6-digit code');
  code.autocomplete='one-time-code';code.inputMode='numeric';code.maxLength=6;
  mode.addEventListener('change',()=>{
    code.value='';
    if(mode.value==='totp'){code.placeholder='6-digit code';code.maxLength=6;code.inputMode='numeric'}
    else{code.placeholder='AR3D-XXXX-... backup code';code.maxLength=45;code.inputMode='text'}
  });
  const f=node('form',{class:'stack'},[
    lab('Verification method',mode),lab('Verification code',code),
    node('button',{class:'btn',type:'submit',text:'Verify and sign in'})
  ]);
  f.addEventListener('submit',async e=>{
    e.preventDefault();
    try{
      const payload={challenge};
      if(mode.value==='totp')payload.code=code.value;
      else payload.recoveryCode=code.value;
      await api('/v1/human/login/mfa','POST',payload);
      await load();
    }catch(err){asError(err)}
  });
  root.append(div('auth',div('card',title('Two-factor verification','h1'),
    node('p',{class:'muted',text:'Use your authenticator or an unused recovery code. The challenge expires after 5 minutes.'}),
    f,btn('Back to login',()=>openSignIn(),true))));
}
function inviteSessionNotice(){
 root.replaceChildren();
 const account=state.me?.email||'your existing account';
 const message=state.me?.superAdmin?'Super Admin':'another account';
 const openLogin=btn('Back to my dashboard',()=>{
  history.replaceState(null,'','/app');dashboard()
 },true);
 root.append(div('auth',div('card',title('Client invitation — separate login','h1'),
  node('p',{class:'note',text:'You are already signed in as '+account+' ('+message+'). Opening a client invitation does not replace this login.'}),
  node('p',{class:'muted',text:'To keep both accounts separate, open the invitation in an Incognito window or a different Chrome profile. If it was already activated on mobile, open /app there and sign in with the client email and existing password; the invitation is one-time.'}),
  openLogin)));
}
function inviteView(token){
 root.replaceChildren();
 const email=input('email','email','invited@company.com'),pass=input('password','password','Minimum 8 characters');
 email.autocomplete='username';pass.minLength=8;pass.maxLength=128;pass.autocomplete='new-password';
 const submit=node('button',{class:'btn',type:'submit',text:'Activate client account'});
 const form=node('form',{class:'stack'},[lab('Invited email',email),passwordLab('Create password',pass),submit]);
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(submit.disabled)return;submit.disabled=true;
  try{
   const result=await api('/v1/human/accept-invite','POST',{token,email:email.value,password:pass.value});
   history.replaceState(null,'','/app');
   if(result.mfaRequired)mfaChallengeView(result.challenge);
   else await load();
  }catch(err){
   if(['invalid or expired invitation','invitation has already been used'].includes(err.message))
    openSignIn(email.value,unavailableInvitationMessage);
   else asError(err);
  }finally{submit.disabled=false}
 });
 root.append(div('auth',div('card',title('Accept client invitation','h1'),
  node('p',{class:'muted',text:'Use this one-time link to activate your client account.'}),
  div('stack',form,btn('Sign in with email and password',()=>openSignIn(email.value),true)))));
}
async function logout(){
 try{await api('/v1/human/logout','POST',{})}
 finally{state.me=null;state.clientTab='home';state.adminTab='overview';state.importCampaign=null;openSignIn()}
}
function scriptedPhonePilotPanel(){
  const card=div('card',title('Legacy fixed-question internal test (uploaded MP3)'));
  const language=node('select',{class:'field'},[
    node('option',{value:'hi',text:'Hindi'}),
    node('option',{value:'en',text:'English'})
  ]);
  language.value=state.internalPilotLanguage||'hi';
  language.addEventListener('change',()=>{state.internalPilotLanguage=language.value});
  const timing=node('select',{class:'field','aria-label':'Internal answer timing'},[node('option',{value:'standard',text:'Standard (3 sec silence)'}),node('option',{value:'fast',text:'Fast internal test (2 sec on short answers)'})]);
  const status=node('p',{class:'note',role:'status',text:'Checking pilot configuration…'});
  const results=div('stack'),prepared=div('stack');
  const sarvamReport=div('stack');
  const sarvamProbe=btn('Test Sarvam Hindi STT (no call)',async()=>{
   if(!window.confirm('Confirm the internal recipient agrees to send the latest saved answer to Sarvam AI for transcription and, only if needed, contextual interpretation; display the results privately. Up to two AI requests may incur charges. No new call or CRM update.'))return;
   sarvamProbe.disabled=true;sarvamReport.replaceChildren();
   try{
    const d=await api('/v1/human/scripted-phone-pilot/recording-probe','POST',{confirm:'REPLAY_ONE_CONSENTED_INTERNAL_LAST_SARVAM'});
    sarvamReport.replaceChildren(table(['Saaras v4 diagnostic','Result'],[['Outcome',d.state],['Question',d.question??'—'],['STT',d.stt],['Recognized words',d.transcript??'—'],['Parser',d.parserAction??'—'],['Normalized answer',d.normalizedAnswer??'—'],['Recognition latency (ms)',d.recognitionMs??'—'],['Interpreter',d.interpretation?.interpreter??'—'],['Proposed action',d.interpretation?.action??'—'],['Proposed answer (not saved)',d.interpretation?.normalizedAnswer??'—'],['LLM requests',d.interpretation?.llmRequests??'—'],['LLM input tokens',d.interpretation?.usage?.inputTokens??'—'],['LLM output tokens',d.interpretation?.usage?.outputTokens??'—'],['Interpretation latency (ms)',d.interpretation?.latencyMs??'—'],['Safe error code',d.failureCode??'—']]),node('p',{class:'muted',text:d.state==='sarvam_not_configured'?'Server secret SARVAM_API_KEY is required. Do not paste it into this dashboard or chat.':'Latest existing internal recording only. Verify the recognized words against actual speech; not a live-call test.'}),btn('Clear transcript',()=>sarvamReport.replaceChildren(),true));
   }catch(e){asError(e)}finally{sarvamProbe.disabled=false}
  },true);
  const verifiedReport=div('stack');
  const verifyResult=btn('Verify last Sarvam call & CRM (no call)',async()=>{
   verifyResult.disabled=true;verifiedReport.replaceChildren();
   try{
    const d=await api('/v1/human/scripted-phone-pilot/verify-result');
    if(d.state!=='verified_read_only'){verifiedReport.append(node('p',{class:'note',text:d.state}));return}
    verifiedReport.replaceChildren(table(['Call verification','Result'],[['Started',formatIst(d.startedAt)],['Test device','••••'+d.destinationLast4],['Status',d.phase],['Signed hangup',d.signedHangup?'Received':'Missing'],['CRM save verified',d.crmVerified?'Yes':'No'],['Same call saved in CRM',d.crmSameSession?'Yes':'No'],['Answers match',d.answersMatch?'Yes':'No'],['CRM columns match',d.crmColumnsMatch?'Yes':'No'],['Connected seconds',d.connectedSeconds],['Attempts',d.attempts],['Questions accepted',d.questionsAccepted],['Internal timing mode',d.fastTiming?'Fast test':'Standard']]),
     table(['Field','Call answer','Saved CRM answer'],Object.entries(d.answers).map(([k,v])=>[k,v??'—',d.storedAnswers?.[k]??'—'])),
     table(['Recorded usage (not invoice)','Value'],Object.entries(d.usage).map(([k,v])=>[k,v??'Unknown'])),
     ...(d.voiceTiming?[table(['Answer processing (ms; not end-to-end)','Samples / timing'],[['Samples',d.voiceTiming.samples],['Media download p95',d.voiceTiming.mediaP95Ms??'Unknown'],['Recognition p95',d.voiceTiming.recognitionP95Ms??'Unknown'],['Interpretation p95',d.voiceTiming.interpretationP95Ms??'Unknown'],['Total processing p50',d.voiceTiming.totalP50Ms??'Unknown'],['Total processing p95',d.voiceTiming.totalP95Ms??'Unknown']])]:[]),
     node('p',{class:'muted',text:'Read-only check of the latest signed-ended internal Sarvam call and its exact test lead. Does not compare to what the recipient actually said; check the displayed values yourself. No new call, AI request, or CRM write.'}),btn('Clear result',()=>verifiedReport.replaceChildren(),true));
   }catch(e){asError(e)}finally{verifyResult.disabled=false}
  },true);
  const listenReport=div('stack');
  let revokeListening=null;
  const listen=btn('Listen to last saved answer (no call, no AI)',async()=>{
   if(!window.confirm('Confirm the internal recipient consents to you listening privately to this saved answer. No new call or AI recognition. Do not share or download the audio.'))return;
   revokeListening?.();listenReport.replaceChildren();listen.disabled=true;
   try{
    const r=await fetch('/v1/human/scripted-phone-pilot/recording-probe',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'PLAY_ONE_CONSENTED_INTERNAL_LAST_ANSWER'})});
    if(!r.ok||!['audio/mpeg','audio/wav','audio/x-wav'].includes(r.headers.get('Content-Type'))){
     const d=await r.json();throw Error(d.error||d.state||'Playback unavailable');
    }
    const blob=await r.blob();if(blob.size<1||blob.size>524288)throw Error('Invalid audio size');
    const url=URL.createObjectURL(blob),audio=node('audio',{controls:'controls',preload:'none',src:url,controlslist:'nodownload', 'aria-label':'Latest consented internal answer'});
    const clear=()=>{audio.pause();audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);listenReport.replaceChildren();revokeListening=null};
    const timeout=setTimeout(clear,60000);
    revokeListening=()=>{clearTimeout(timeout);clear()};
    listenReport.append(node('p',{class:'muted',text:'Latest short recording by provider time, not necessarily the last callback. Listen privately. Audio player clears after 60 seconds.'}),audio,btn('Clear audio',()=>revokeListening?.(),true));
   }catch(e){asError(e)}finally{listen.disabled=false}
  },true);
  const device=node('select',{class:'field','aria-label':'Internal test number'});
  const engine=node('span',{text:'Sarvam Saaras v4'});
  const mobile=input('internalTestMobile','tel','10-digit Indian mobile');mobile.maxLength=13;
  const enroll=btn('Add test number',async()=>{
    const raw=mobile.value.trim().replace(/\s/g,'');
    const number=/^[6-9][0-9]{9}$/.test(raw)?'+91'+raw:raw;
    if(!/^[+]91[6-9][0-9]{9}$/.test(number)){notice('Enter a valid Indian mobile number.',true);return}
    if(!confirm('Confirm this is an owned or authorized internal test device, the recipient explicitly agrees to the test and recording notice, and your provider permits the test. Adding it will not place a call.'))return;
    enroll.disabled=true;
    try{const d=await api('/v1/human/scripted-phone-pilot/devices','POST',{mobile:number,confirm:'VERIFIED_CONSENTED_INTERNAL_DEVICE_NO_CALL'});mobile.value='';await refresh();device.value=d.leadId;updateAvailability();notice('Internal test number added. No call placed.')}catch(e){asError(e)}finally{updateAvailability()}
  },true);
  const enrollment=node('details',{class:'card'},[node('summary',{text:'Manage internal test numbers (up to 5)'}),node('p',{class:'muted',text:'Only authorized, consenting internal recipients. The primary number counts toward the five-device limit. No call is made when adding a device.'}),div('formrow',lab('Additional mobile',mobile),enroll)]);
  const prepare=btn('Prepare internal test customer (no call)',async()=>{
    if(!window.confirm('Create or reuse the AR3D Internal test customer for the mobile configured in Worker Secrets? Confirm you own and have verified that number. No call, consent clearance or payment is made.'))return;
    prepare.disabled=true;
    try{
      const d=await api('/v1/human/scripted-phone-pilot/prepare-lead','POST',{confirm:'PREPARE_INTERNAL_TEST_LEAD_NO_CALL'});
      const copy=node('input',{class:'field',value:d.leadId,readonly:'readonly','aria-label':'Internal test lead ID'});
      prepared.replaceChildren(node('p',{class:'success',text:(d.created?'Internal test customer created':'Existing internal test customer reused')+' · mobile ending '+d.destinationLast4+'. No call placed.'}),
        node('p',{class:'note',text:'Set this ID as the Worker Secret AR3D_SCRIPTED_PILOT_LEAD_ID, deploy, then refresh go-live checks. Do not enable calling yet.'}),
        copy,btn('Copy internal lead ID',async()=>{try{await navigator.clipboard.writeText(d.leadId);notice('Lead ID copied.')}catch{copy.select()}},true));
    }catch(err){asError(err)}finally{prepare.disabled=false}
  },true);
  let config,busy=false,refreshing=false,deadline=0,timer=null;
  const cooldown=node('p',{class:'muted',role:'status'});
  function updateAvailability(){
    const available=config?.availability;
    const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    call.disabled=busy||refreshing||!config?.configured||available?.ready!==true||!device.value||!config?.sarvamConfigured;
    whatsappCall.disabled=call.disabled||!config?.whatsappPilotConfigured||!config.devices?.find(d=>d.leadId===device.value)?.primary;
    enroll.disabled=busy||refreshing||!config?.enrollmentEnabled||(config?.devices?.length||0)>=5;
    cooldown.textContent=!config?.configured?'':available?.reason==='awaiting_signed_hangup'?
      'Waiting for signed hangup from Plivo. Do not redial an unconfirmed call.':
      available?.reason==='cooldown'?'Next internal test in '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):
      available?.ready===true?'Ready for one internal test call.':'Refresh status to verify call availability.';
  }
  function scheduleCheck(){
    if(timer!==null){clearInterval(timer);timer=null}
    if(!config?.configured||config?.availability?.ready===true)return;
    let ticks=0;
    timer=setInterval(()=>{
      if(!card.isConnected){clearInterval(timer);timer=null;return}
      if(card.closest('[hidden]'))return;
      updateAvailability();ticks++;
      if(!busy&&!refreshing&&(ticks%5===0||(config.availability?.reason==='cooldown'&&Date.now()>=deadline)))
        refresh().catch(()=>{});
    },1000);
  }
  const call=btn('Call legacy fixed-question test number once',async()=>{
    const selected=config?.devices?.find(x=>x.leadId===device.value);
    if(busy||refreshing||!selected||config?.availability?.ready!==true||!window.confirm('Place one internal pilot call to the selected test number ending '+selected.destinationLast4+'? Confirm the actual recipient has been informed BEFORE this call about AI processing, text retention and their right to decline, and has explicitly agreed to the selected provider processing their speech and text. Sarvam uses recorded answers and Sarvam AI speech recognition and optional contextual interpretation. Explicitly confirm the recipient has already received and accepted the recording notice before placing this call; it will not be repeated in the greeting. No keypad required. Telephony and AI usage may be charged.'))return;
    busy=true;updateAvailability();
    try{
      await api('/v1/human/scripted-phone-pilot','POST',{language:language.value,leadId:selected.leadId,engine:'sarvam',confirm:'CALL_ONE_INTERNAL_SARVAM_WITH_PRIOR_RECORDING_NOTICE',fastTiming:timing.value==='fast'});
      notice('Pilot submitted. Waiting for signed hangup.');
    }catch(err){asError(err)}
    finally{try{await refresh()}catch(err){asError(err)}busy=false;updateAvailability()}
  });
  const whatsappCall=btn('Test WhatsApp voice call',async()=>{
    if(whatsappCall.disabled||!window.confirm('Call your verified primary internal device on WhatsApp? Confirm the recipient has granted current WhatsApp calling permission for this business number and agreed to this recorded AI survey. Provider charges may apply.'))return;
    busy=true;updateAvailability();
    try{
      await api('/v1/human/scripted-phone-pilot','POST',{language:language.value,leadId:device.value,confirm:'CALL_ONE_INTERNAL_WHATSAPP_WITH_CURRENT_PERMISSION'});
      notice('WhatsApp voice test submitted. Waiting for signed hangup.');
    }catch(err){asError(err)}
    finally{try{await refresh()}catch(err){asError(err)}busy=false;updateAvailability()}
  },true);
  whatsappCall.disabled=true;
  call.disabled=true;
  async function refresh(){
    if(refreshing)return;
    refreshing=true;updateAvailability();
    try{
    config=await api('/v1/human/scripted-phone-pilot');
    deadline=Date.now()+1000*(config.availability?.retryAfterSeconds||0);
    status.textContent=config.configured&&!config.sarvamConfigured?'Sarvam API key missing. Configure the Worker secret.':config.configured?'Choose one pre-consented internal device. No keypad required. Complete answers update only its test lead.':'Waiting for Plivo: approve a caller number and configure the internal test.';
    const previous=device.value;
    device.replaceChildren(...(config.devices||[]).map(x=>node('option',{value:x.leadId,text:(x.primary?'Primary':'Test device')+' · ••••'+x.destinationLast4})));
    if(config.devices?.some(x=>x.leadId===previous))device.value=previous;
    enrollment.hidden=!config.configured;
    prepare.hidden=!!config.configured;

    results.replaceChildren(...(config.recent?.length?[table(['Started','Test number','Language','Speech engine','Status','Provider call reference','Attempts processed','Questions accepted','Audio result','Audio received (ms)','Audio bytes','Media host','STT connected','Answer interpreter','STT ms','Interpret ms','LLM requests','STT audio ms','Safe error','Signed hangup','Seconds'],
      config.recent.map(x=>[formatIst(x.created_at),x.destinationLast4?'••••'+x.destinationLast4:'—',x.language,x.engine==='sarvam'?'Sarvam Saaras v4':'Historical call',x.phase,x.provider_call_reference?'Received':'Not received',x.turn??'—',x.question_index??'—',x.last_audio_outcome?x.last_audio_outcome.replaceAll('_',' '):'—',x.audio_ms??'—',x.audio_bytes??'—',x.media_host??'—',x.stt_connected==null?'—':x.stt_connected?'Yes':'No',x.interpreter??'—',x.recognition_ms??'—',x.interpretation_ms??'—',x.llm_requests??'—',x.stt_audio_ms??'—',x.failure_code??'—',x.signed_hangup?'Received':'Not received',x.duration_seconds??'—']))]:[]));
    }catch(err){config=null;status.textContent='Could not verify internal call availability. Refresh status to retry.';throw err}
    finally{refreshing=false;updateAvailability();scheduleCheck()}
  }
  enrollment.hidden=true;device.addEventListener('change',updateAvailability);
  card.append(status,prepare,prepared,enrollment,div('formrow',lab('Internal test number',device),lab('Recorded prompt language',language),lab('Speech recognition engine',engine),lab('Internal answer timing',timing),call,whatsappCall,
    btn('Refresh fixed-question pilot status',()=>refresh().catch(asError),true)),cooldown,results,
    node('details',{class:'card tools'},[node('summary',{text:'Test tools · verify last call, Sarvam check, listen to answer'}),
     div('row',verifyResult,sarvamProbe,listen),verifiedReport,sarvamReport,listenReport]));
  refresh().catch(()=>{status.textContent='Pilot status requires a current MFA Super Admin session.'});
  return div('stack',behaviorInternalTestPanel(),card);
}
function dashboard(){
 root.replaceChildren();
 const admin=state.me.superAdmin;
 state.clientSetTab=null;
 if(admin&&state.me.securitySetupRequired){
  const area=div('auth',div('card security-card',title('Secure your Super Admin account','h1'),
   node('p',{class:'note',text:'Authenticator MFA is mandatory. Administrative features remain locked until setup is completed and recovery codes are saved.'})));
  root.replaceChildren(area);
  mfaPanel(area).catch(()=>area.append(node('p',{class:'err',text:'Authenticator setup unavailable. Refresh after checking Worker secrets.'})));
  return;
 }
 const items=admin?[
  ['overview','Dashboard','grid','Client portfolio and calling credit position.'],
  ['clients','Clients','users','Client companies and sign-in invitations.'],
  ['calling','Calling Setup','phone','Internal testing and client calling approval.'],
  ['behavior','AI Behavior','spark','Configure and review each client’s AI scripts, question flow and purpose.'],
  ['wallet','Minutes & Wallet','wallet','Review exact call seconds, reconciliation and credit transactions.'],
  ['properties','My Properties','building','Manage each client’s property catalogue and campaign selections.'],
  ['whatsapp','WhatsApp','mail','Connect client WhatsApp accounts and review follow-ups.'],
  ['company','Company details','building','Manage company information and client requests.'],
  ['team','Team','users','Manage Super Admin access and invitations.'],
  ['security','Security','shield','Manage two-factor authentication and recovery codes.']
 ]:[
  ['home','Home','grid','Your minutes, customers and what needs attention today.'],
  ['customers','Customers / Excel','users','Import customers and prepare a calling campaign.'],
  ['calling','Calling','phone','Review your campaign and start or pause approved calls.'],
  ['results','Results / CRM','chart','See call outcomes and answers saved to your CRM.'],
  ['agents','My AI Agents','spark','Configure industry-specific, non-calling AI drafts.'],
  ['properties','My Properties','building','Add prices, availability, brochures and locations for your customers.'],
  ['whatsapp','WhatsApp','mail','Schedule relevant follow-ups and see customer replies.'],
  ['wallet','Minutes & Wallet','wallet','View verified call usage and credit history.'],
  ['company','Company details','building','Review your company information and request changes.']
 ];
 const heading=title(items[0][1],'h1');
 heading.tabIndex=-1;
 const subtitle=node('p',{class:'page-description'});
 const nav=node('nav',{'aria-label':admin?'Admin sections':'Client workspace sections',class:'workspace-nav'});
 const links=new Map(),areas=new Map(),loaded=new Set();
 const main=div('main',div('topbar',div('page-heading',node('p',{class:'workspace-role',text:admin?'Super Admin':state.me.tenants.some(t=>t.role==='client_admin')?'Client Admin':'Client viewer'}),heading,subtitle)),
  node('div',{id:'notice-anchor','aria-live':'polite'}));
 const account=div('sidebar-footer',div('account',div('avatar',node('span',{text:state.me.email.slice(0,2).toUpperCase()})),
  div('account-copy',node('strong',{text:state.me.email}))),
  btn('Sign out',logout,true));
 const sidebarWallet=node('section',{class:'sidebar-wallet',id:'client-sidebar-wallet','aria-label':'Remaining calling minutes',hidden:true});
 if(!admin)account.prepend(sidebarWallet);
 const brand=div('brand',div('brand-mark',icon('phone')),div('',node('strong',{text:'AR3D'}),node('small',{text:'AI Calling'})));
 root.append(div('layout',node('aside',{class:'sidebar'},[brand,nav,account]),main));
 let selectedCompany=null;
 const companyTabs=['calling','behavior','wallet','company','properties','whatsapp'];
 function chooseCompany(company,key){
  selectedCompany=company;
  for(const tab of companyTabs){
   const old=areas.get(tab),fresh=node('section',{class:'workspace-section',id:tab,hidden:true});
   old.replaceWith(fresh);areas.set(tab,fresh);loaded.delete(tab);
  }
  openView(key,{focus:true,resetScroll:true});
 }
 function openView(key,{focus=false,resetScroll=false}={}){
  const item=items.find(x=>x[0]===key);
  if(!item)return;
  if(admin)state.adminTab=key;else state.clientTab=key;
  if(focus&&location.hash!=='#'+key&&!location.hash.startsWith('#invite='))history.replaceState(null,'','#'+key);
  for(const [id,link] of links){
   if(id===key)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  heading.querySelector('span').textContent=item[1];
  subtitle.textContent=item[3];
  if(admin){
   for(const [id,area] of areas)area.hidden=id!==key;
   if(loaded.has(key))areas.get(key)?.dispatchEvent(new Event('workspace-tab-shown'));
   if(!loaded.has(key)){
    loaded.add(key);
    const area=areas.get(key);
    const client=companyTabs.includes(key)?selectedCompany:null;
    if(client)area.append(div('card row between',title(client.display_name),
     btn('Change client',()=>chooseCompany(null,'clients'),true)));
    const renderers={
     overview:()=>adminDashboard(area,(tab,options)=>selectedCompany&&companyTabs.includes(tab)?chooseCompany(null,tab):openView(tab,options)),
     clients:()=>superAdmin(area,chooseCompany),
     calling:()=>callingAdminPanel(area,client),
     behavior:()=>adminBehaviorPanel(area,client),
     wallet:()=>adminMinuteWallet(area,client),
     company:()=>companyAdminPanel(area,client),
     properties:()=>propertyWhatsAppAdminPanel(area,client,'properties'),
     whatsapp:()=>propertyWhatsAppAdminPanel(area,client,'whatsapp'),
     team:()=>teamPanel(area),
     security:()=>mfaPanel(area)
    };
    Promise.resolve(renderers[key]()).catch(err=>{
     if(areas.get(key)!==area)return;
     loaded.delete(key);
     area.replaceChildren(node('p',{class:'banner err',role:'alert',text:'Could not load this section.'}),
      btn('Retry',()=>{area.replaceChildren();openView(key)},true));
    });
   }
  }else state.clientSetTab?.(key);
  if(resetScroll)window.scrollTo(0,0);
  if(focus)document.getElementById('notice')?.remove();
  if(focus)heading.focus({preventScroll:true});
 }
 for(const [key,label,symbol] of items){
  const link=node('a',{href:'#'+key,class:'navitem',onclick:e=>{e.preventDefault();openView(key,{focus:true,resetScroll:true})}},
   [icon(symbol),node('span',{text:label})]);
  if(key===(admin?'team':'agents'))nav.append(node('p',{class:'nav-group-label',text:admin?'Administration':'Tools & settings'}));
  links.set(key,link);nav.append(link);
  if(admin){
   const area=node('section',{class:'workspace-section',id:key,hidden:true});
   areas.set(key,area);main.append(area);
  }
 }
 const hashTab=location.hash==='#ai-test'?'calling':location.hash.slice(1);
 if(admin)openView(items.some(x=>x[0]===hashTab)?hashTab:state.adminTab||'overview');
 else{
  if(items.some(x=>x[0]===hashTab))state.clientTab=hashTab;
  openView(state.clientTab||'home');
  if(state.me.tenants.length)clientPanel(main,openView);
  else main.append(div('card',title('No company assigned'),node('p',{class:'muted',text:'Ask your administrator to invite this email address.'})));
 }
}
function overviewMetric(label,value,symbol){
 return div('card metric',div('metric-heading',div('metric-symbol',icon(symbol)),node('span',{class:'muted',text:label})),node('strong',{text:value}));
}
function safeCount(value){return Number.isSafeInteger(value)&&value>=0?String(value):'Unavailable'}
// Accessible charts of verified counts. Missing values are not shown as zero.
function countChart(label,rows,format=safeCount){
 const valid=v=>Number.isSafeInteger(v)&&v>=0;
 const max=Math.max(1,...rows.map(r=>valid(r[1])?r[1]:0));
 return node('section',{class:'chart-panel','aria-label':label},[
  title(label,'h3'),
  ...rows.map(([name,value])=>div('chart-row',
   div('chart-label',node('span',{text:name}),node('strong',{text:valid(value)?format(value):'Unavailable'})),
   valid(value)?node('meter',{min:'0',max:String(max),value:String(value),'aria-label':name}):node('span',{class:'muted',text:'No verified value'})))
 ]);
}
function actionNotice(label,count){
 if(!Number.isSafeInteger(count)||count<0)return node('p',{class:'note',text:label+': unavailable'});
 return node('p',{class:count?'banner err':'note',role:'status',text:label+': '+count});
}
// Foreground-only UI refresh. No scheduler, background API polling or writes.
// Each view owns one timer, released on detach/tenant switch.
function foregroundRefresh(element,ms,task,active=()=>true){
 let timer=null,stopped=false,running=false;
 function stop(){stopped=true;clearTimeout(timer);document.removeEventListener('visibilitychange',wake);}
 function schedule(){if(stopped)return;clearTimeout(timer);timer=setTimeout(tick,ms);}
 async function tick(){
  if(stopped||running)return;
  if(!element.isConnected){stop();return;}
  running=true;
  try{if(!document.hidden&&active())await task()}catch{}
  finally{running=false;schedule();}
 }
 function wake(){if(!document.hidden){clearTimeout(timer);tick();}}
 document.addEventListener('visibilitychange',wake);
 schedule();
 return stop;
}
const inr=n=>'₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function validPlivoUsd(d){
 return d?.available===true&&d.cashCreditsCurrency==='USD'&&typeof d.cashCredits==='string'&&/^\d{1,10}(?:\.\d{1,8})?$/.test(d.cashCredits);
}
function plivoAccountStatus(accountType){
 if(accountType==='developer')return 'Plivo account: Free Trial — only sandbox destinations allowed by provider.';
 if(accountType==='standard')return 'Plivo account: paid (standard); provider route restrictions still apply.';
 return 'Plivo account: unknown — account type could not be verified.';
}
function parseProviderBalanceMicros(raw){
 const text=String(raw).trim().replace(/^₹\s*/,'');
 // Accept copied Indian or western comma groups without accepting malformed amounts.
 if(!/^(?:\d{1,12}|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,6})?$/.test(text))throw Error('Enter the full current INR balance, for example ₹1,000.50. Use up to six decimal places.');
 const [whole,fraction='']=text.replace(/,/g,'').split('.');
 const micros=Number(whole)*1000000+Number(fraction.padEnd(6,'0'));
 if(!Number.isSafeInteger(micros)||micros<0||micros>999999999999)throw Error('Enter a balance from ₹0 to ₹9,99,999.999999.');
 return micros;
}
function providerBalanceMoney(micros){
 return '₹'+(micros/1000000).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:6});
}
// The pasted provider balance and the client minute ledger stay independent.
function providerBalancePanel(openView){
 const endpoint='/v1/human/credits/provider-balance-sync',states=new Map();
 let loadSequence=0;
 function makeProvider(provider,name,symbol,url,source){
  const card=overviewMetric(name+' balance','Loading…',symbol),value=card.querySelector('strong');
  const synced=node('p',{class:'muted',text:'Loading last synced balance…'});
  const lastSync=node('p',{class:'muted',text:''});
  const held=node('p',{class:'muted',text:''});
  const status=node('p',{class:'muted',role:'status',text:provider==='plivo'?'Plivo shows USD. Convert its full balance to INR using your actual settlement rate before syncing.':'Paste the full current INR balance from '+source+'.'});
  const sync=node('button',{class:'btn secondary',type:'button',disabled:'disabled',text:'Sync '+name+' balance',onclick:()=>syncProvider(provider)});
  const state={provider,name,source,card,value,synced,lastSync,held,status,sync,revision:null,row:null,pending:null,busy:false,needsRefresh:false};
  states.set(provider,state);
  card.append(node('p',{class:'muted',text:'Estimated available'}),synced,lastSync,held,status,sync,
   node('a',{class:'provider-link',href:url,target:'_blank',rel:'noopener noreferrer',text:'Open '+name+(provider==='plivo'?' console':' dashboard')}));
  return card;
 }
 const plivo=makeProvider('plivo','Plivo','phone','https://cx.plivo.com/home','the Plivo console');
 const sarvam=makeProvider('sarvam','Sarvam','spark','https://indus.sarvam.ai/','Sarvam Settings → Billing → Credits Left');
 function updateButton(state){
  state.sync.disabled=state.busy||state.revision===null||state.needsRefresh;
  state.sync.textContent=state.busy?'Syncing '+state.name+'…':state.pending?'Retry '+state.name+' sync':'Sync '+state.name+' balance';
 }
 function showSnapshot(snapshot){
  if(!Array.isArray(snapshot?.providers))throw Error('Provider balance response unavailable. Refresh balances to retry.');
  for(const state of states.values()){
   const row=snapshot.providers.find(p=>p.provider===state.provider);
   if(!row||row.currency!=='INR'||typeof row.available!=='boolean'||!Number.isSafeInteger(row.revision)||row.revision<0)throw Error('Provider balance response incomplete. Refresh balances to retry.');
   if(state.revision!==null&&row.revision<state.revision)continue;
   const remaining=row.availableBalanceMicros??row.remainingMicros;
   const remainingKnown=Number.isSafeInteger(remaining)&&remaining>=0;
   if(row.available===true&&(!Number.isSafeInteger(row.syncedBalanceMicros)||row.syncedBalanceMicros<0||(remaining!==null&&remaining!==undefined&&!remainingKnown)))throw Error('Provider balance amount unavailable. Refresh balances to retry.');
   state.row=row;state.revision=row.revision;state.needsRefresh=false;
   state.value.textContent=row.available===true?(remainingKnown?providerBalanceMoney(remaining):'Unavailable'):'Not synced';
   state.synced.textContent=row.available===true?'Last synced balance: '+providerBalanceMoney(row.syncedBalanceMicros):'No current balance has been pasted yet.';
   state.lastSync.textContent=row.lastSyncAt?'Last sync: '+formatIst(row.lastSyncAt):'';
   state.held.textContent=row.available===true?(Number.isSafeInteger(row.heldMicros)&&row.heldMicros>=0?(row.heldMicros>0?'Reserved for calls: '+providerBalanceMoney(row.heldMicros):''):'Call reservations need balance review.'):'';
   if(!state.pending)state.status.textContent=row.available===true?(remainingKnown?'After recharging, paste the provider’s new full balance.':'Balance review required. You can still sync the current balance from the provider console.'):'Paste the full current INR balance from '+state.source+'.';
   updateButton(state);
  }
 }
 async function syncProvider(provider){
  const state=states.get(provider);
  if(state.busy||state.revision===null||state.needsRefresh)return;
  if(!state.pending){
   const raw=prompt('Paste the full current available balance in INR from '+state.source+'. For Plivo, convert its USD cash credit using your actual settlement conversion rate before syncing; Sarvam is already INR. Enter the total balance, not only the recharge amount:');
   if(raw===null)return;
   try{state.pending=Object.freeze({id:crypto.randomUUID(),provider,balanceMicros:parseProviderBalanceMicros(raw),expectedRevision:state.revision});}
   catch(error){asError(error);return;}
  }
  // Retain this exact id and payload until an uncertain request is resolved.
  const pending=state.pending;
  state.busy=true;state.status.textContent='Saving '+providerBalanceMoney(pending.balanceMicros)+'…';updateButton(state);
  try{
   const snapshot=await api(endpoint,'POST',pending);
   showSnapshot(snapshot);
   state.pending=null;state.status.textContent='Balance synced. Estimated call costs update automatically.'+(Number.isSafeInteger(state.row?.availableBalanceMicros??state.row?.remainingMicros)?'':' Available amount still needs balance review.');
   notice(state.name+' balance synced to '+providerBalanceMoney(pending.balanceMicros)+'.');
  }catch(error){
   if(error?.status===409){
    state.pending=null;state.needsRefresh=true;
    state.status.textContent='The saved balance changed. Refreshing before another sync…';
    await load();
    state.status.textContent=state.needsRefresh?'Refresh balances before pasting again.':'The saved balance changed. Check the provider console and paste its current balance again.';
    notice(state.name+' balance changed in another request. Check its current balance before syncing again.',true);
   }else if(error?.status>=400&&error.status<500){
    state.pending=null;state.status.textContent='Sync was not saved. '+error.message;asError(error);
   }else{
    state.status.textContent='Sync result is uncertain. Retry to confirm the same '+providerBalanceMoney(pending.balanceMicros)+' balance.';
    notice(state.name+' sync could not be confirmed. Retry confirms the same amount without creating another sync.',true);
   }
  }finally{state.busy=false;updateButton(state);}
 }
 const clients=overviewMetric('Client allocated minutes','Loading…','users');
 const clientRemaining=node('p',{class:'muted',text:'Left with clients: Loading…'});
 clients.append(clientRemaining,btn('Manage client credits',()=>openView('wallet',{focus:true,resetScroll:true}),true));
 function setClients(position){
  const fmt=v=>Number.isSafeInteger(v)&&v>=0?formatSeconds(v):'Unavailable';
  clients.querySelector('strong').textContent=fmt(position?.allocatedSeconds);
  clientRemaining.textContent='Left with clients: '+fmt(position?.uncommittedSeconds);
 }
 const refresh=btn('Refresh balances',load,true);
 async function load(){
  const sequence=++loadSequence;refresh.disabled=true;
  try{
   const snapshot=await api(endpoint);
   if(sequence!==loadSequence||!panel.isConnected)return;
   showSnapshot(snapshot);
  }catch(error){
   if(sequence!==loadSequence)return;
   for(const state of states.values()){
    if(state.revision===null){state.value.textContent='Unavailable';state.synced.textContent='Balance has not been loaded.';}
    if(!state.pending)state.status.textContent='Could not refresh balances. Check your sign-in and try again.';
    updateButton(state);
   }
  }finally{if(sequence===loadSequence)refresh.disabled=false;}
 }
 const panel=node('section',{class:'card provider-balances','aria-label':'Provider balances'},[
  div('row between',title('Provider balances','h3'),refresh),div('provider-grid',plivo,sarvam,clients),
  node('p',{class:'muted',text:'Sarvam: paste the INR balance shown in its dashboard. Plivo: its account API reports USD; convert the current USD cash credit to INR using your actual bank/card settlement rate before syncing. Do not guess an exchange rate. Sync replaces the previous observation; it does not buy credits. Costs are estimates until reconciled against provider records. Client minutes are managed separately.'})
 ]);
 return {panel,load,setClients};
}
function clientCallingActivationPanel(main,onEnabled){
 const result=div('stack');let busy=false;
 const enable=btn('Enable client calling',async()=>{
  if(busy)return;
  busy=true;enable.disabled=true;result.replaceChildren(node('p',{class:'muted',role:'status',text:'Enabling client calling…'}));
  try{
   const data=await api('/v1/human/calling/enable-clients','POST',{reference:'owner-dashboard-activation'});
   if(!Number.isSafeInteger(data.enabled)||data.enabled<0||!Array.isArray(data.companies))throw Error('Activation result could not be confirmed. Refresh the dashboard and check client calling settings.');
   const details=node('details',{},node('summary',{text:'Client activation results'}));
   details.append(...data.companies.map(company=>node('p',{class:'note',text:company.name+': '+company.status+(company.reason?' · '+company.reason:'')})));
   result.replaceChildren(node('p',{class:'success',role:'status',text:'Calling enabled for '+data.enabled+' client '+(data.enabled===1?'company':'companies')+'. '+(data.enabled?'Clients can start calls from their own panel.':'Check client activation results below.')}),details);
   notice('Calling enabled for '+data.enabled+' client '+(data.enabled===1?'company':'companies')+'.');
   if(onEnabled)try{await onEnabled();}catch{notice('Client activation completed. Refresh the dashboard to update its totals.',true);}
  }catch(error){result.replaceChildren(node('p',{class:'err',role:'status',text:error.message}));asError(error);}
  finally{busy=false;enable.disabled=false;}
 },true);
 const panel=node('section',{class:'card','aria-label':'Client calling activation'},[
  title('Client calling','h3'),node('p',{class:'muted',text:'Enable calling access for your client companies. Clients choose when to start a campaign using available provider balances, client minutes and customer consent.'}),enable,result]);
 main.append(panel);
 return panel;
}
async function adminDashboard(main,openView){
 const panel=div('card',title('Business overview')),body=div('stack');
 const refresh=btn('Refresh dashboard',()=>{providers.load();load()},true);
 const freshness=node('p',{class:'muted',role:'status',text:'Updating…'});
 panel.append(div('row between',freshness,refresh),body);
 const providers=providerBalancePanel(openView);
 const alerts=div('stack');main.append(alerts,providers.panel);
 clientCallingActivationPanel(main,async()=>{await providers.load();await load();});main.append(panel);
 async function load(){
  if(refresh.disabled)return;
  refresh.disabled=true;
  if(!body.childNodes.length)body.replaceChildren(node('p',{class:'muted',text:'Loading verified records…'}));
  try{
   const d=await api('/v1/human/credits/admin-dashboard');
   const p=d.position;
   providers.setClients(p);
   freshness.textContent='Updated '+formatIst(new Date().toISOString());
   const blocked=(d.providerSafety||[]).filter(x=>x.blocked);
   const q=d.settlementQueue||{};
   const attention=[
    ...blocked.map(x=>(x.provider==='plivo'?'Plivo':'Sarvam')+' is blocked ('+x.code+'). New client calls are stopped.'),
    ...(q.missingSession>0?[q.missingSession+' call(s) need settlement review.']:[]),
    ...(q.endedAwaitingReview>0?[q.endedAwaitingReview+' ended call(s) waiting for charge check.']:[]),
    ...(!d.providerBudget?.configured?['Sync the current Plivo and Sarvam balances above to make provider funds available for client calls.']:[])
   ];
   const advanced=node('details',{class:'card advanced-review'},node('summary',{text:'Advanced · provider safety, settlement and funding review'}));
   if(blocked.length||q.missingSession>0)advanced.open=true;
   alerts.replaceChildren();
   if(attention.length)alerts.append(node('section',{class:'chart-panel','aria-label':'Needs attention'},[
    title('Needs attention','h3'),...attention.map(t=>node('p',{class:'banner err',role:'status',text:t})),
    btn('Review calling and funding status',()=>{advanced.open=true;advanced.scrollIntoView({block:'start'});advanced.querySelector('summary').focus()},true)]));
   const activity=node('details',{class:'card'},[
    node('summary',{text:'Company and call activity'}),
    div('overview-grid',overviewMetric('Active companies',safeCount(d.clients.active),'users'),
     overviewMetric('On hold (live calls)',formatSeconds(p.heldSeconds),'clock'),
     overviewMetric('Ended internal tests',safeCount(d.internal.ended),'phone'),
     overviewMetric('Ended campaign calls',safeCount(d.campaign.ended),'phone'))
   ]);
   body.replaceChildren(
    div('overview-grid',
    overviewMetric('Client companies',safeCount(d.clients.total),'users'),
    overviewMetric('Minutes given to clients',formatSeconds(p.allocatedSeconds),'wallet'),
    overviewMetric('Minutes used',formatSeconds(p.usedSeconds),'receipt'),
    overviewMetric('Minutes left with clients',formatSeconds(p.uncommittedSeconds),'wallet')),
    title('Client payments','h3'),
    div('overview-grid',overviewMetric('Payments recorded',Number.isSafeInteger(d.purchases?.collectedPaise)?'₹'+(d.purchases.collectedPaise/100).toFixed(2):'Unavailable','wallet'),overviewMetric('Minutes sold',formatSeconds(d.purchases?.purchasedSeconds),'receipt'),overviewMetric('Minutes still owed to clients',formatSeconds(p.outstandingSeconds),'wallet')),
    activity,
    node('details',{class:'card'},[node('summary',{text:'Recent credit adjustments'}),
    table(['Date (IST)','Company','Adjustment','Minutes','Balance'],d.transactions.map(t=>[formatIst(t.createdAt),t.company,t.kind,String(t.deltaSeconds/60),formatSeconds(t.balanceSeconds)]))]),
    advanced);
   advanced.append(
    title('Provider safety review','h3'),
    div('overview-grid',...(d.providerSafety||[]).map(p=>overviewMetric(p.provider==='plivo'?'Plivo safety':'Sarvam safety',p.blocked?'Blocked · '+p.code:'No recorded block','shield'))),
    node('p',{class:'note',text:'A provider fault blocks new commercial calls across clients, not existing credit settlement. No recorded fault is not evidence of available funds.'}),
    ...(d.providerSafety||[]).filter(p=>p.blocked).map(p=>btn('Review '+p.provider+' fault',async()=>{
     const evidenceRef=prompt('After verifying provider funding and access, enter a unique receipt or support reference (10+ characters). This only clears this fault; all other gates remain.');
     if(!evidenceRef||!confirm('Confirm provider access and funding have been independently checked?'))return;
     try{await api('/v1/human/credits/provider-safety','POST',{provider:p.provider,expectedSequence:p.sequence,evidenceRef:evidenceRef.trim()});await load();}catch(e){asError(e);}
    },true)),
    title('Settlement review','h3'),
    div('overview-grid',overviewMetric('Held calls',safeCount(d.settlementQueue?.heldCalls),'clock'),
     overviewMetric('Awaiting signed hangup',safeCount(d.settlementQueue?.awaitingHangup),'phone'),
     overviewMetric('Ended · settlement pending',safeCount(d.settlementQueue?.endedAwaitingReview),'receipt'),
     overviewMetric('Missing session · review',safeCount(d.settlementQueue?.missingSession),'alert')),
    node('p',{class:'note',text:'Oldest hold: '+formatIst(d.settlementQueue?.oldestHeldAt)+' · Automatic CDR settlement: '+(d.settlementQueue?.automaticApproved?'operator approved':'not approved')+'. Uncertain calls retain reserved credits until verified; never release by age alone.'}),
    title('Provider monetary reservations','h3'),
    ...(d.providerBudget?.configured?[table(['Provider','Currency','Reviewed budget','Committed / actual','Remaining','Status'],d.providerBudget.accounts.map(a=>{
      const fmt=n=>Number.isSafeInteger(n)?(n/1000000).toFixed(6):'Unavailable';
      return [a.provider,a.currency,fmt(a.capMicros),fmt(a.committedMicros),fmt(a.remainingMicros),a.low===null?'Review required':a.low?'Low budget':'Available budget'];
    })),node('p',{class:'note',text:d.providerBudget.ready?'Reviewed budget available · capacity '+formatSeconds(d.providerBudget.remainingSeconds):'New calls blocked by monetary budget: '+d.providerBudget.reason})]:[node('p',{class:'note',text:'Reviewed provider monetary budgets not configured. Commercial calls blocked.'})]),
    node('p',{class:'muted',text:'Conservative commitments plus attributed per-call expenses, not live provider balances. Settled calls keep their maximum until evidence is reconciled. An overrun blocks new commercial calls.'}),
    title('Funding review','h3'),
    div('overview-grid',overviewMetric('Reviewed cumulative capacity',formatSeconds(d.funding?.capSeconds),'wallet'),overviewMetric('Remaining funded capacity',formatSeconds(d.funding?.remainingFundedSeconds),'wallet'),overviewMetric('Unbacked allocations',formatSeconds(d.funding?.unbackedAllocationSeconds),'receipt')),
    div('overview-grid',overviewMetric('Plivo reviewed ceiling',formatSeconds(d.funding?.reviewedProviderCeilings?.plivo),'phone'),overviewMetric('Sarvam reviewed ceiling',formatSeconds(d.funding?.reviewedProviderCeilings?.sarvam),'spark')),
    node('p',{class:'note',text:d.funding?.source==='manual_balance'?'Calling funds come from the current provider balances pasted on this dashboard. Reservations and recorded call costs reduce those balances automatically. Paste each provider’s full updated balance after a recharge; Worker variables and redeployment are not needed.':d.funding?.source==='recorded_provider_ledger'?'Funding limits are calculated from recorded provider transactions and saved call costs. Record each provider recharge in Credit transactions; Worker variables and redeployment are not needed. These are recorded funds, not a live wallet sync.':'Sync the current INR balances for Plivo and Sarvam on this dashboard to fund calls without Worker variable changes.'}));
  }catch(e){alerts.replaceChildren();providers.setClients(null);freshness.textContent='Update unavailable';body.replaceChildren(node('p',{class:'err',text:'Dashboard unavailable. Refresh after signing in with current MFA.'}));}
  finally{refresh.disabled=false}
 }
 providers.load();
 await load();
 foregroundRefresh(panel,15000,load,()=>!main.hidden);
 foregroundRefresh(providers.panel,60000,providers.load,()=>!main.hidden);
 main.addEventListener('workspace-tab-shown',()=>{providers.load();load();});
}
function showRecoveryCodes(target,codes){
  target.replaceChildren(node('p',{class:'success',text:'Save these one-time recovery codes now. Each works only once. They will not be displayed again.'}));
  const box=node('textarea',{class:'field',rows:'8',readonly:'readonly'});
  box.value=codes.join('\n');
  target.append(lab('Recovery codes — keep offline and private',box),
    node('p',{class:'note',text:'Do not send these codes in messages or screenshots. Store them in a trusted password manager or secure offline record.'}));
}
function teamCode(){
 const field=input('otp','text','6-digit code');
 field.inputMode='numeric';field.pattern='[0-9]{6}';field.maxLength=6;field.autocomplete='one-time-code';
 return field;
}
function teamForm(label,fields,action){
 const button=node('button',{class:'btn',type:'submit',text:label});
 return node('form',{class:'stack',onsubmit:async event=>{
  event.preventDefault();if(button.disabled)return;button.disabled=true;
  try{await action()}catch(error){asError(error)}finally{button.disabled=false}
 }},[...fields,button]);
}
async function teamPanel(main){
 const data=await api('/v1/human/team');
 const email=input('email','email','member@company.com'),otp=teamCode();
 const output=div('stack'),confirmation=div('stack');
 const invite=teamForm('Add Super Admin',[lab('Member email',email),lab('Your current authenticator code',otp)],async()=>{
  const result=await api('/v1/human/team/invite','POST',{email:email.value,code:otp.value});
  await teamPanel(main);
  const link=node('input',{class:'field',readonly:'readonly',value:result.inviteUrl});
  main.prepend(div('card',title('Share invitation'),lab('Private link · expires in 24 hours',link),
   node('a',{class:'btn',href:'mailto:'+encodeURIComponent(email.value)+'?subject=AR3D%20Super%20Admin%20invitation&body='+encodeURIComponent('Use this private link to join the AR3D AI Calling team:\n'+result.inviteUrl),text:'Open email draft'})));
 });
 function manage(row,action,label){
  return btn(label,()=>{
   const code=teamCode();
   confirmation.replaceChildren(div('card',title(label+' · '+row.email),teamForm('Confirm '+label.toLowerCase(),
    [action==='reset-password'?node('p',{text:'This signs the member out and replaces their password with a single-use temporary password valid for 30 minutes.'}):null,lab('Your current authenticator code',code)],async()=>{
     const res=await api('/v1/human/team/'+action,'POST',{id:row.id,code:code.value});
     if(action!=='reset-password'){await teamPanel(main);return}
     const field=input('temporaryPassword','text');field.readOnly=true;field.autocomplete='off';field.value=res.temporaryPassword;
     confirmation.replaceChildren(div('card',title('Temporary password for '+row.email),lab('Temporary password',field),
      node('p',{text:'Valid until '+formatIst(res.expiresAt)+'. Share privately. Sign in at '+location.origin+'/app with this password to choose a personal password using the member’s authenticator.'}),
      btn('Copy password',async()=>{try{await navigator.clipboard.writeText(field.value);notice('Temporary password copied.')}catch{field.focus();field.select();notice('Password selected. Use Copy on your device.')}}),
      btn('Done',()=>confirmation.replaceChildren(),true)));
    }),btn('Cancel',()=>confirmation.replaceChildren(),true)));
   code.focus();
  },true);
 }
 output.append(table(['Email','Status','Invited by','Last sign-in','Action'],[
  ...data.members.map(m=>[m.email,'active',m.invitedBy||'—',formatIst(m.lastSignIn),m.id===state.me.id?'You':div('actions',manage(m,'reset-password','Reset password'),manage(m,'remove','Remove access'))]),
  ...data.pending.map(i=>[i.email,'Pending',i.invitedBy,'—',manage(i,'cancel','Cancel invitation')])
 ]));
 main.replaceChildren(div('card',title('Add a team member'),node('p',{text:'Super Admins can manage all clients, calling, credits and team access. Share the private invitation only with the member.'}),invite),
  confirmation,div('card',title('Team members'),output,btn('Refresh team',()=>teamPanel(main).catch(asError),true)));
}
function teamEnrollView(token){
 const email=input('email','email','Invited email'),password=input('password','password');
 password.autocomplete='off';password.maxLength=128;
 const card=div('card',title('Join the Super Admin team','h1'));
 root.replaceChildren(div('auth',card));
 card.append(teamForm('Set up authenticator',[lab('Invited email',email),passwordLab('Password (existing password or 12+ characters for a new account)',password)],async()=>{
  const details={email:email.value,password:password.value,token};
  const setup=await api('/v1/human/team/setup','POST',details);
  const code=teamCode();
  card.replaceChildren(title('Connect your authenticator','h1'));
  if(setup.key){
   const scale=4,size=(setup.matrix.length+8)*scale;
   const canvas=node('canvas',{width:size,height:size,'aria-label':'Authenticator setup QR code'});
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,size,size);ctx.fillStyle='black';
   setup.matrix.forEach((row,y)=>[...row].forEach((pixel,x)=>{if(pixel==='1')ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale)}));
   card.append(node('p',{text:'Scan with your authenticator app, or enter the setup key manually.'}),canvas,lab('Setup key',node('input',{class:'field',readonly:'readonly',value:setup.key})));
  }
  card.append(teamForm('Activate Super Admin access',[lab('Your authenticator code',code)],async()=>{
   const result=await api('/v1/human/team/accept','POST',{...details,code:code.value});
   history.replaceState(null,'','/app');card.replaceChildren(title('Account activated','h1'));
   const output=div('stack');card.append(output);
   if(result.recoveryCodes.length)showRecoveryCodes(output,result.recoveryCodes);
   card.append(btn('Continue to sign in',()=>openSignIn(details.email)));
  }));
 }));
}

async function mfaPanel(main){
  const card=div('card security-card',title('Two-factor authentication'));
  card.id='security-panel';main.append(card);
  try{
    const status=await api('/v1/human/mfa');
    const section=div('stack');card.append(section);
    if(status.enabled){
      section.append(node('p',{class:'success',text:'Authenticator MFA enabled. Each new login needs an authenticator or an unused recovery code.'}),
        node('p',{class:'note',text:'Generate a new set of backup codes using your password and current authenticator. All previous backup codes will stop working.'}));
      const pass=input('password','password','Current password');
      const otp=input('otp','text','6-digit authenticator code');
      otp.inputMode='numeric';otp.maxLength=6;otp.pattern='[0-9]{6}';otp.autocomplete='one-time-code';
      const output=div('stack');
      const form=node('form',{class:'stack'},[lab('Current password',pass),lab('Current authenticator code',otp),
        node('button',{class:'btn',type:'submit',text:'Replace recovery codes'})]);
      form.addEventListener('submit',async e=>{
        e.preventDefault();
        if(!confirm('Replace all existing recovery codes? Old recovery codes will stop working.'))return;
        try{
          const data=await api('/v1/human/mfa/recovery/regenerate','POST',{password:pass.value,code:otp.value});
          pass.value='';otp.value='';
          showRecoveryCodes(output,data.recoveryCodes);
        }catch(err){asError(err)}
      });
      section.append(node('details',{},[node('summary',{text:'Manage recovery codes'}),form,output]));
      return;
    }
    section.append(node('p',{class:'note',text:'Set up an authenticator, confirm its code, then save the one-time recovery codes shown after activation.'}));
    if(!status.configured){
      section.append(node('p',{class:'err',text:'MFA_ENCRYPTION_KEY must be configured as a Cloudflare Worker secret before setup.'}));
      return;
    }
    const start=btn('Set up Authenticator',async()=>{
      try{
        const data=await api('/v1/human/mfa/setup','POST',{});
        section.replaceChildren(node('p',{class:'note',text:'Add this secret manually to your authenticator (TOTP SHA1, 6 digits, 30 seconds). Never share it.'}));
        const seed=node('input',{class:'field',value:data.secret,readonly:'readonly'});
        section.append(lab('One-time setup secret',seed));
        const otp=input('otp','text','6-digit code');
        otp.inputMode='numeric';otp.maxLength=6;otp.pattern='[0-9]{6}';otp.autocomplete='one-time-code';
        const form=node('form',{class:'formrow'},[
          lab('Confirm authenticator code',otp),
          node('button',{class:'btn',type:'submit',text:'Enable MFA'})
        ]);
        form.addEventListener('submit',async e=>{
          e.preventDefault();
          try{
            const result=await api('/v1/human/mfa/enable','POST',{code:otp.value});
            const codes=result.recoveryCodes;
            if(!Array.isArray(codes)||codes.length!==8)throw Error('Recovery codes missing — contact administrator before relying on MFA');
            showRecoveryCodes(section,codes);
            section.append(btn('I have saved my recovery codes — continue',async()=>{
              try{state.me=await api('/v1/human/me');dashboard()}
              catch(err){asError(err)}
            }));
          }catch(err){asError(err)}
        });
        section.append(form);
      }catch(err){asError(err)}
    });
    section.append(start);
  }catch(err){asError(err)}
}
// Operator credit controls are optional; no client-facing setup friction.
function formatIst(value){
 const date=new Date(value);return value&&Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'medium'}).format(date)+' IST':'—';
}
function formatSeconds(value){
 if(!Number.isSafeInteger(value)||value<0)return '—';
 return Math.floor(value/60)+'m '+String(value%60).padStart(2,'0')+'s';
}
function minuteUsagePanel(main,tenantId,admin){
 const card=div('card minute-wallet',title('Minute usage & transactions')),
  body=div('stack'),actions=div('formrow');
 let offset=0,version=0;
 const previous=btn('Previous',()=>{offset=Math.max(0,offset-50);load().catch(asError)},true),
  next=btn('Next',()=>{offset+=50;load().catch(asError)},true),
  refresh=btn('Refresh usage',()=>load().catch(asError),true);
 previous.disabled=true;next.disabled=true;actions.append(previous,next,refresh);
 card.append(body,actions);main.append(card);
 const metric=(label,value,description)=>div('card metric',div('metric-symbol',icon(/time|seconds|minutes/i.test(label)?'clock':/calls|CDR/i.test(label)?'phone':'wallet')),node('span',{class:'muted',text:label}),
  node('strong',{text:value}),node('p',{class:'muted',text:description}));
 async function load(){
  const seq=++version;refresh.disabled=true;
  body.replaceChildren(node('p',{class:'muted',text:'Loading verified usage…'}));
  try{
   const d=await api('/v1/human/credits/minute-usage?'+new URLSearchParams({tenantId,offset:String(offset)}));
   if(seq!==version||!card.isConnected)return;
   const headers=['Updated (IST)','Customer (CRM)','Call reference','Status','Connected','Provider billed','Wallet reserved','Wallet deducted','Returned','Net deducted','Settlement'];
   const dataRow=r=>[formatIst(r.updatedAt),r.customerName||'Unavailable',r.jobId,r.state,formatSeconds(r.connectedSeconds),formatSeconds(r.billedSeconds),formatSeconds(r.reservedSeconds),formatSeconds(r.chargedSeconds),formatSeconds(r.returnedSeconds),formatSeconds(r.netDebitedSeconds)];
   const settlementLabel=r=>r.walletState==='held'?'Held · pending settlement':r.walletState==='settled'?'Settled':r.walletState==='released'?'Released':'No ledger entry';
   const rows=d.records.map(r=>{
    const observed=r.verifiedAt!==null;
    const action=admin&&r.hasProviderCall&&(!observed||r.settlementPending)?btn(observed?'Retry settlement':'Verify CDR',async()=>{
     if(!confirm('Verify the final Plivo CDR and settle its held billed minutes if eligible? No new call.'))return;
     try{const result=await api('/v1/human/plivo-cost-reconcile','POST',{tenantId,jobId:r.jobId});notice(result.notice||'Provider CDR checked.');await load()}catch(e){asError(e)}
    },true):settlementLabel(r);
    return [...dataRow(r),div('stack',node('span',{text:settlementLabel(r)}),...(typeof action==='string'?[]:[action]))];
   });
   body.replaceChildren(div('cards wallet-metrics',
    metric('Connected time',formatSeconds(d.connectedSeconds),d.connectedSeconds+' exact seconds · verified calls'),
    metric('Provider billed time',formatSeconds(d.billedSeconds),d.billedSeconds+' exact billed seconds'),
    ...(admin?[metric('Historical planned budget','₹'+(d.plannedPaise/100).toFixed(2),'Not a spendable wallet')]:[]),
    metric('Net wallet deductions',formatSeconds(d.debitedSeconds),'Settled charges less returned credits'),
    metric('Returned credits',formatSeconds(d.returnedSeconds),'Recorded charge reversals'),
    metric('Verified calls',String(d.verifiedCalls),'Final provider records'),
    metric('Awaiting CDR',String(d.pendingCalls),'Not included in verified totals')),
    node('p',{class:'muted',text:'Provider billed time can be higher than connected time because calls are billed in steps.'}),
    ...(admin&&d.internal?[node('p',{class:'muted',text:'Internal tests (not client charges): '+d.internal.calls+' calls · '+formatSeconds(d.internal.connectedSeconds)+' signed hangup time.'})]:[]),
    title('Call usage records','h3'),table(headers,rows),
    btn('Export call statement (CSV)',()=>downloadReportCsv('ar3d-call-statement-'+offset+'.csv',headers,d.records.map(r=>[...dataRow(r),settlementLabel(r)])),true),
    ...(admin?[title('Historical budget transaction history','h3'),table(['Date (IST)','Reference','Type','Change (₹)','Before (₹)','After (₹)','Actor','Reason'],
     d.transactions.map(t=>[formatIst(t.createdAt),t.transactionId,t.type==='allocation'?'Planned allocation':t.type==='recovery'?'Planned recovery':'Unchanged',
      (t.deltaPaise>0?'+':'')+(t.deltaPaise/100).toFixed(2),(t.previousPaise/100).toFixed(2),(t.newPaise/100).toFixed(2),...(admin?[t.actor,t.reason]:[])])),
    node('p',{class:'muted',text:'Budget adjustments are historical planning transactions, not purchases or charges.'})]:[]));
   previous.disabled=offset===0;next.disabled=!d.hasMore;
  }catch(e){if(seq===version){body.replaceChildren(node('p',{class:'err',text:'Usage unavailable. Refresh to retry.'}));throw e}}
  finally{if(seq===version)refresh.disabled=false}
 }
 return load();
}
// Spreadsheet-safe CSV: escape all fields and neutralize formula prefixes,
// including whitespace-prefixed formulas in customer/company names.
function downloadReportCsv(filename,headers,rows){
 const cell=value=>{let text=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/u.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"'};
 const csv=[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n');
 const href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
 const anchor=node('a',{href,download:filename});document.body.append(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(href);
}
function adminTransactionExplorer(main){
 const card=div('card',title('All credit transactions')),body=div('stack');
 const kind=node('select',{class:'field','aria-label':'Transaction type'},[['all','All transactions'],['allocation','Allocations'],['purchase','Paid purchases'],['recovery','Recoveries'],['call_reversal','Returned minutes'],['reserved','Pending holds'],['settled','Settled calls'],['released','Released holds']].map(([value,text])=>node('option',{value,text})));
 let offset=0,version=0,rows=[];
 const headers=['Created (IST)','Company','Reference','Type','Adjustment seconds','Allocated balance seconds','Reserved seconds','Charged seconds','Closed (IST)','Recorded payment INR','External receipt','Recorded by'];
 const values=x=>[formatIst(x.createdAt),x.company,x.reference,x.kind,x.deltaSeconds,x.allocatedBalanceSeconds,x.reservedSeconds,x.chargedSeconds,x.closedAt?formatIst(x.closedAt):null,Number.isSafeInteger(x.paidPaise)?(x.paidPaise/100).toFixed(2):null,x.receiptRef??null,x.recordedBy??null];
 const prev=btn('Previous',()=>{offset=Math.max(0,offset-50);load()},true),next=btn('Next',()=>{offset+=50;load()},true),refresh=btn('Refresh transactions',()=>load(),true);
 const exportBtn=btn('Export this page (CSV)',()=>downloadReportCsv('ar3d-credit-transactions-'+offset+'.csv',headers,rows.map(values)),true);
 async function load(){
  const seq=++version;prev.disabled=next.disabled=refresh.disabled=exportBtn.disabled=true;rows=[];
  body.replaceChildren(node('p',{class:'muted',text:'Loading credit history…'}));
  try{const d=await api('/v1/human/credits/admin-transactions?'+new URLSearchParams({kind:kind.value,offset:String(offset)}));if(seq!==version||!card.isConnected)return;rows=d.transactions;
   body.replaceChildren(table(headers,rows.map(x=>values(x).map(v=>v??'—'))));prev.disabled=offset===0;next.disabled=!d.hasMore;exportBtn.disabled=!rows.length;
  }catch(e){if(seq===version){body.replaceChildren(node('p',{class:'err',text:'Transaction history unavailable.'}));asError(e)}}
  finally{if(seq===version)refresh.disabled=false}
 }
 kind.addEventListener('change',()=>{offset=0;load()});
 card.append(node('p',{class:'note',text:'Cross-company minute ledger and reservation history. Paid purchases show recorded external payment, receipt reference and recording operator; the date is entry time. Bank receipt, payment channel and earned revenue are not independently verified. Original charges and returned minutes remain separate.'}),div('formrow',lab('Transaction type',kind),refresh,exportBtn),body,div('formrow',prev,next));main.append(card);load();
}
function recordedCollectionsPanel(main){
 const card=div('card',title('Recorded collections by date')),body=div('stack');
 const today=new Date(Date.now()+330*60000).toISOString().slice(0,10);
 const from=input('collectionFrom','date','From'),to=input('collectionTo','date','To');
 from.value=today.slice(0,8)+'01';to.value=today;
 let offset=0,seq=0,rows=[],loadedWindow=null;
 const headers=['Recorded (IST)','Company','Amount INR','Purchased minutes','External receipt','Recorded by'];
 const values=r=>[formatIst(r.recordedAt),r.company,(r.paidPaise/100).toFixed(2),r.purchasedSeconds/60,r.receiptRef,r.recordedBy];
 const refresh=btn('Load collections',()=>{offset=0;load()},true),prev=btn('Previous receipts',()=>{offset=Math.max(0,offset-50);load()},true),next=btn('Next receipts',()=>{offset+=50;load()},true);
 const csv=btn('Export receipt page (CSV)',()=>{if(loadedWindow)downloadReportCsv('ar3d-collections-'+loadedWindow.from+'-'+loadedWindow.to+'-'+offset+'.csv',headers,rows.map(values))},true);
 function invalidate(){seq++;offset=0;rows=[];loadedWindow=null;prev.disabled=next.disabled=csv.disabled=true;refresh.disabled=false;body.replaceChildren(node('p',{class:'muted',text:'Date range changed. Load collections to refresh.'}))}
 async function load(){
  const version=++seq;prev.disabled=next.disabled=refresh.disabled=csv.disabled=true;rows=[];loadedWindow=null;
  body.replaceChildren(node('p',{class:'muted',text:'Loading recorded collections…'}));
  try{
   const d=await api('/v1/human/credits/recorded-collections?'+new URLSearchParams({from:from.value,to:to.value,offset:String(offset)}));
   if(version!==seq||!card.isConnected)return;
   rows=d.rows;loadedWindow={from:d.from,to:d.to};
   body.replaceChildren(div('overview-grid',overviewMetric('Recorded collections (INR)','₹'+(d.totalPaise/100).toFixed(2),'wallet'),overviewMetric('Receipts',String(d.receipts),'receipt'),overviewMetric('Purchased minutes',formatSeconds(d.totalSeconds),'clock')),node('p',{class:'muted',text:d.from+' to '+d.to+' inclusive (IST entry dates) · updated '+formatIst(d.asOf)}),table(headers,rows.map(values)));
   prev.disabled=offset===0;next.disabled=!d.hasMore;csv.disabled=!rows.length;
  }catch{if(version===seq)body.replaceChildren(node('p',{class:'err',text:'Collections unavailable. Use a valid date range of up to 366 days.'}))}
  finally{if(version===seq)refresh.disabled=false}
 }
 from.addEventListener('change',invalidate);to.addEventListener('change',invalidate);
 card.append(node('p',{class:'note',text:'Recorded external receipts only; includes inactive companies. Date means when the operator recorded the receipt, not a verified bank payment date. No earned revenue or estimated costs.'}),div('formrow',lab('From (IST)',from),lab('To (IST)',to),refresh,csv),body,div('formrow',prev,next));main.append(card);invalidate();
}
function providerUsageOverview(main){
 const card=div('card',title('Plivo account spend')),body=div('stack',node('p',{class:'muted',text:'Not checked. Select a completed UTC date window and read the provider summary.'}));
 const period=node('select',{class:'field','aria-label':'Spend reporting window'},[['7','Last 7 completed UTC days'],['30','Last 30 completed UTC days']].map(([value,text])=>node('option',{value,text})));
 let version=0;
 const refresh=btn('Check Plivo spend',async()=>{
  const seq=++version;refresh.disabled=period.disabled=true;
  try{
   const d=await api('/v1/human/credits/provider-usage-summary?days='+period.value);
   if(seq!==version||!card.isConnected)return;
   if(!d.available){body.replaceChildren(node('p',{class:'err',text:'Provider usage unavailable. No expense or balance has been inferred.'}));return;}
   body.replaceChildren(div('overview-grid',overviewMetric('Provider reported account spend',d.currency+' '+String(d.totalSpend),'receipt')),
    node('p',{class:'muted',text:d.fromDate+' inclusive → '+d.toDate+' exclusive (UTC) · checked '+formatIst(d.checkedAt)}),
    node('p',{class:'note',text:'Entire Plivo account, including other services, subaccounts and applicable charges. Not live balance, a client-specific cost or an automatically posted journal expense.'}));
  }catch{if(card.isConnected)body.replaceChildren(node('p',{class:'err',text:'Provider usage unavailable.'}));}
  finally{refresh.disabled=period.disabled=false;}
 },true);
 period.addEventListener('change',()=>body.replaceChildren(node('p',{class:'muted',text:'Window changed. Check Plivo spend to load the selected period.'})));
 card.append(div('formrow',lab('Spend reporting window',period),refresh),body);main.append(card);
}
function fundingSettingsPanel(main,openJournal){
 const card=div('card',title('Provider funding setup')),status=node('p',{class:'muted',role:'status',text:'Loading funding settings…'});
 const currency=node('select',{class:'field',required:'required'},[
  node('option',{value:'',text:'Select confirmed Plivo currency'}),
  ...['INR','USD'].map(value=>node('option',{value,text:value}))]);
 const plivo=input('fundingPlivoPulse','text','Maximum cost for 30 seconds');
 const sarvam=input('fundingSarvamPulse','text','Maximum INR cost for 30 seconds');
 const reference=input('fundingEvidence','text','Paid funding and cost review reference');
 plivo.inputMode=sarvam.inputMode='decimal';plivo.maxLength=sarvam.maxLength=12;
 reference.minLength=10;reference.maxLength=160;
 const reviewed=node('input',{type:'checkbox',required:'required'});
 let revision=null,saved=null,busy=false,manualBalance=false;
 const save=node('button',{class:'btn',type:'submit',text:'Save funding settings',disabled:'disabled'});
 const disable=btn('Disable journal funding',()=>persist('disabled'),true);
 disable.disabled=true;
 const refresh=btn('Refresh funding settings',()=>load().catch(asError),true);
 function pulse(raw){
  const value=raw.trim();
  if(!/^\d{1,4}(?:\.\d{1,6})?$/.test(value))return null;
  const [whole,fraction='']=value.split('.');
  const micros=Number(whole)*1000000+Number(fraction.padEnd(6,'0'));
  return Number.isSafeInteger(micros)&&micros>=1&&micros<=1000000000?micros:null;
 }
 function amount(micros){return Number.isSafeInteger(micros)?(micros/1000000).toFixed(6):''}
 function show(data){
  saved=data.settings||null;revision=saved?.revision??0;
  currency.value=saved?.plivoCurrency||'';plivo.value=amount(saved?.plivoPulseMicros);sarvam.value=amount(saved?.sarvamPulseMicros);
  reference.value=saved?.evidenceRef||'';reviewed.checked=false;
  const source=data.funding?.source;
  manualBalance=saved?.mode==='manual_balance'||source==='manual_balance';
  form.hidden=manualBalance;if(journalLink)journalLink.hidden=manualBalance;
  status.textContent=manualBalance?
   'Manual balance sync is active. Update Plivo and Sarvam balances on Dashboard. Calling estimates use published rates; actual provider balances apply.':source==='recorded_provider_ledger'?
   'Recorded provider funding is enabled. Limits are recalculated from the journal. Status: '+String(data.funding.status||'review required').replaceAll('_',' ')+'.':
   source==='disabled'?'Recorded provider funding is disabled. New calls are blocked.':
   'Recorded provider funding is not configured. Existing Worker limits remain in use until you save these settings.';
  if(saved?.updatedAt)status.textContent+=' Saved '+formatIst(saved.updatedAt)+'.';
 }
 function buttons(){
  for(const control of [currency,plivo,sarvam,reference,reviewed])control.disabled=manualBalance||busy||revision===null;
  save.disabled=manualBalance||busy||revision===null;disable.disabled=manualBalance||busy||revision===null||!saved||saved.mode==='disabled';refresh.disabled=busy;
 }
 async function load(){
  if(busy)return;busy=true;buttons();
  try{show(await api('/v1/human/credits/funding-settings'))}
  catch(error){revision=null;status.textContent='Funding settings unavailable. Refresh after signing in with current two-factor authentication.';throw error}
  finally{busy=false;buttons()}
 }
 async function persist(mode){
  if(busy||revision===null||manualBalance)return;
  const plivoPulseMicros=mode==='disabled'?saved?.plivoPulseMicros:pulse(plivo.value);
  const sarvamPulseMicros=mode==='disabled'?saved?.sarvamPulseMicros:pulse(sarvam.value);
  const plivoCurrency=mode==='disabled'?saved?.plivoCurrency:currency.value,evidenceRef=reference.value.trim();
  if(!['INR','USD'].includes(plivoCurrency)||plivoPulseMicros===null||sarvamPulseMicros===null||
    !Number.isSafeInteger(plivoPulseMicros)||!Number.isSafeInteger(sarvamPulseMicros)||evidenceRef.length<10||evidenceRef.length>160||/[\u0000-\u001f]/.test(evidenceRef)){
   notice('Enter the confirmed currency, both positive 30-second cost ceilings (up to 1,000), and a review reference of 10–160 characters.',true);return;
  }
  if(mode==='journal'&&!reviewed.checked){notice('Review the paid funding records and costs before enabling recorded provider funding.',true);return;}
  busy=true;buttons();
  try{
   show(await api('/v1/human/credits/funding-settings','POST',{mode,plivoCurrency,plivoPulseMicros,sarvamPulseMicros,evidenceRef,expectedRevision:revision}));
   notice(mode==='journal'?'Funding settings saved. Recorded recharges update calling limits without Worker variable edits or redeployment.':'Recorded provider funding disabled. New calls are blocked.');
  }catch(error){asError(error);status.textContent='Save not confirmed. Refresh settings before trying again; another admin may have changed them.';revision=null;}
  finally{busy=false;buttons()}
 }
 const form=node('form',{class:'stack',hidden:'hidden'},[
  node('p',{class:'note',text:'Set reviewed calling costs once. AR3D calculates funding limits from your recorded opening balances, recharges, expenses and call reservations. Record each recharge in the provider journal or use Sarvam balance sync; no Cloudflare variable update or redeployment is needed.'}),
  node('p',{class:'muted',text:'Automatic provider recharge detection is not connected. This does not top up either provider. Client credits, provider access and company calling approval must also be ready.'}),
  div('formrow',lab('Confirmed Plivo billing currency',currency),lab('Plivo maximum total cost per 30 seconds',plivo),lab('Sarvam maximum total cost per 30 seconds (INR)',sarvam)),
  node('p',{class:'muted',text:'Use conservative costs from your provider plan, including applicable taxes and fees. Sarvam must include speech recognition and any AI clarification cost. Change these values when tariffs change.'}),
  lab('Funding and cost review reference',reference),
  lab('I reviewed the paid provider funding records, currency and maximum call costs. Trial credits are excluded.',reviewed),
  div('formrow',save,disable)]);
 form.addEventListener('submit',event=>{event.preventDefault();persist('journal')});
 const journalLink=openJournal?btn('Record or review provider funds',openJournal,true):null;
 if(journalLink)journalLink.hidden=true;
 card.append(status,form,refresh);
 if(journalLink)card.append(journalLink);
 main.append(card);load().catch(()=>{});
}
function providerFinancialJournal(main){
 const card=div('card',title('Provider financial journal')),body=div('stack');
 card.id='provider-financial-journal';
 const provider=node('select',{class:'field'},['plivo','sarvam'].map(v=>node('option',{value:v,text:v==='plivo'?'Plivo':'Sarvam'})));
 const currency=node('select',{class:'field'},['INR','USD'].map(v=>node('option',{value:v,text:v})));
 const kind=node('select',{class:'field'},[['topup','Recharge / top-up'],['expense','Verified expense'],['refund','Provider refund'],['opening','Opening balance']].map(([value,text])=>node('option',{value,text})));
 const amount=input('providerJournalAmount','text','Amount'),reference=input('providerJournalReference','text','Invoice / payment reference'),reason=input('providerJournalReason','text','Evidence and reason');
 amount.inputMode='decimal';reference.maxLength=120;reason.maxLength=200;
 let offset=0,pending=null,busy=false,seq=0;
 const fmt=(n,c)=>Number.isSafeInteger(n)?(n/1000000).toLocaleString('en-IN',{style:'currency',currency:c,minimumFractionDigits:2,maximumFractionDigits:6}):'Unavailable';
 const refresh=btn('Refresh journal',load,true),prev=btn('Previous',()=>{offset=Math.max(0,offset-50);load()},true),next=btn('Next',()=>{offset+=50;load()},true);
 const save=btn('Record provider transaction',async()=>{
  if(busy)return;
  if(!pending){
   const raw=amount.value.trim();
   if(!/^\d{1,7}(?:\.\d{1,6})?$/.test(raw)){notice('Enter a valid amount with up to six decimals.');return;}
   const [whole,fraction='']=raw.split('.'),micros=Number(whole)*1000000+Number(fraction.padEnd(6,'0'));
   if(!Number.isSafeInteger(micros)||micros<1||micros>1000000000000){notice('Amount out of range.');return;}
   if(!confirm('Record this evidence-based transaction? If recorded provider funding is enabled, it updates calling limits. No provider payment is made; other calling approvals still apply.'))return;
   pending={id:crypto.randomUUID(),provider:provider.value,currency:currency.value,kind:kind.value,amountMicros:micros,evidenceRef:reference.value.trim(),reason:reason.value.trim()};
  }
  busy=true;save.disabled=true;
  try{await api('/v1/human/credits/provider-journal','POST',pending);pending=null;amount.value=reference.value=reason.value='';offset=0;await load();}
  catch(e){asError(e);if(e.status===400||e.status===409)pending=null;}
  finally{busy=false;save.disabled=false;}
 });
 async function load(){
  if(refresh.disabled)return;
  const v=++seq;refresh.disabled=true;prev.disabled=next.disabled=true;
  try{
   const d=await api('/v1/human/credits/provider-journal?offset='+offset);
   if(v!==seq||!card.isConnected)return;
   body.replaceChildren(
    d.accounts.length?table(['Provider','Currency','Opening','Recharges','Expenses','Refunds','Recorded net'],d.accounts.map(x=>[x.provider,x.currency,fmt(x.openingMicros,x.currency),fmt(x.topupMicros,x.currency),fmt(x.expenseMicros,x.currency),fmt(x.refundMicros,x.currency),fmt(x.recordedNetMicros,x.currency)])):node('p',{class:'muted',text:'No provider transactions recorded. Actual balance unknown.'}),
    table(['Date (IST)','Provider','Type','Amount','Reference','Reason'],d.entries.map(x=>[formatIst(x.createdAt),x.provider,x.kind,fmt(x.amountMicros,x.currency),x.evidenceRef,x.reason])));
   prev.disabled=offset===0;next.disabled=!d.hasMore;
  }catch(e){body.replaceChildren(node('p',{class:'err',text:'Provider journal unavailable.'}));}
  finally{refresh.disabled=false}
 }
 card.append(node('p',{class:'note',text:'Record real external receipts and invoices only. Recorded net is not the live provider balance; never enter the same funds in two currencies. With recorded provider funding enabled, new entries update calling limits automatically. No provider payment is made.'}),
  div('formrow',lab('Provider',provider),lab('Currency',currency),lab('Provider transaction type',kind),lab('Amount',amount)),
  div('formrow',lab('Evidence reference',reference),lab('Reason',reason)),div('formrow',save,refresh),body,div('formrow',prev,next));main.append(card);load();
 foregroundRefresh(card,15000,load,()=>!card.closest('[hidden]')&&!busy);
}
function providerCostReconciliation(main,tenantId){
 const card=div('card',title('Provider expense reconciliation')),body=div('stack');let offset=0,seq=0,busy=false;
 const fmt=(c,n)=>Number.isSafeInteger(n)?c+' '+(n/1000000).toFixed(6):'Not reconciled';
 const refresh=btn('Refresh expense attribution',load,true),prev=btn('Previous expense records',()=>{offset=Math.max(0,offset-50);load()},true),next=btn('Next expense records',()=>{offset+=50;load()},true);
 async function attribute(row,provider,zeroCost){
  if(busy)return;
  const evidenceRef=prompt(zeroCost?'Enter unique provider evidence of zero charge (not an estimate).':'Enter the exact evidence reference of a per-call expense already recorded in the provider journal.');
  if(!evidenceRef||!confirm('Confirm this provider evidence belongs to this exact call. Do not use an aggregate invoice. Client credits will not change.'))return;
  busy=true;
  try{await api('/v1/human/credits/provider-cost-reconciliation','POST',{tenantId,jobId:row.jobId,provider,evidenceRef:evidenceRef.trim(),zeroCost});await load();}catch(e){asError(e)}finally{busy=false;}
 }
 async function load(){
  const id=++seq;refresh.disabled=prev.disabled=next.disabled=true;
  try{
   const d=await api('/v1/human/credits/provider-cost-reconciliation?'+new URLSearchParams({tenantId,offset:String(offset)}));
   if(id!==seq||!card.isConnected)return;
   const cell=(r,p)=>div('stack',node('span',{text:'Reserved '+fmt(r[p+'Currency'],r[p+'Reserved'])}),node('span',{text:'Actual '+fmt(r[p+'Currency'],r[p+'Actual'])}),
    ...(r[p+'Evidence']?[node('span',{class:'muted',text:r[p+'Evidence']})]:r.state==='settled'?[btn('Link '+p+' expense',()=>attribute(r,p,false),true),btn('Record '+p+' zero charge',()=>attribute(r,p,true),true)]:[]));
   body.replaceChildren(node('p',{class:'muted',text:'Attributed totals: '+(d.totals.map(t=>t.provider+' '+fmt(t.currency,t.actualMicros)).join(' · ')||'None recorded')}),
    table(['Date (IST)','Call reference','State','Plivo','Sarvam'],d.rows.map(r=>[formatIst(r.createdAt),r.jobId,r.state,cell(r,'plivo'),cell(r,'sarvam')])));
   prev.disabled=offset===0;next.disabled=!d.hasMore;
  }catch(e){if(id===seq)body.replaceChildren(node('p',{class:'err',text:'Provider attribution unavailable.'}));}
  finally{if(id===seq)refresh.disabled=false;}
 }
 card.append(node('p',{class:'note',text:'Super Admin only. Link exact verified per-call expense evidence; aggregate invoices cannot be allocated here. Zero cost requires explicit evidence. Provider overruns stop future calls. This does not change client credits.'}),div('formrow',refresh,prev,next),body);main.append(card);load();
}
function clientFinancialOverview(main){
 const card=div('card',title('Client financial position')),body=div('stack');let offset=0,seq=0;
 const fmtPaise=n=>Number.isSafeInteger(n)?'INR '+(n/100).toFixed(2):'Review required';
 const fmtMicros=n=>Number.isSafeInteger(n)?(n/1000000).toFixed(6):'Unavailable';
 const headers=['Company','Status','Collections','Purchased','Net charged','Outstanding','Reserved','Uncommitted','Remaining prepaid value','Plivo INR','Plivo USD','Sarvam INR','Sarvam USD','Calls missing cost evidence','Indicative contribution INR','Review status'];
 const dataRow=r=>[r.company,r.status,fmtPaise(r.paidPaise),formatSeconds(r.purchasedSeconds),formatSeconds(r.netUsedSeconds),formatSeconds(r.outstandingSeconds),formatSeconds(r.heldSeconds),formatSeconds(r.uncommittedSeconds),fmtPaise(r.remainingPrepaidValuePaise),fmtMicros(r.plivoInrMicros),fmtMicros(r.plivoUsdMicros),fmtMicros(r.sarvamInrMicros),fmtMicros(r.sarvamUsdMicros),String(r.incompleteCostCalls),fmtMicros(r.contributionMicros),r.contributionStatus];
 const refresh=btn('Refresh financial report',load,true),prev=btn('Previous companies',()=>{offset=Math.max(0,offset-50);load()},true),next=btn('Next companies',()=>{offset+=50;load()},true);
 async function load(){
  if(refresh.disabled)return;
  const id=++seq;refresh.disabled=prev.disabled=next.disabled=true;
  try{
   const d=await api('/v1/human/credits/client-financial-report?offset='+offset);
   if(id!==seq||!card.isConnected)return;
   const reportTable=table(headers,d.rows.map(dataRow));reportTable.querySelector('table').setAttribute('aria-label','Client financial position records');
   body.replaceChildren(node('p',{class:'muted',text:'Cumulative position · updated '+formatIst(d.asOf)}),
    reportTable,btn('Export financial page (CSV)',()=>downloadReportCsv('ar3d-client-financial-'+offset+'.csv',headers,d.rows.map(dataRow)),true));
   prev.disabled=offset===0;next.disabled=!d.hasMore;
  }catch(e){if(id===seq)body.replaceChildren(node('p',{class:'err',text:'Financial report unavailable; no values inferred.'}));}
  finally{if(id===seq)refresh.disabled=false;}
 }
 card.append(node('p',{class:'note',text:'Super Admin only. Outstanding credits include holds. Remaining prepaid value uses FIFO only for purchase-only ledgers; manual adjustments require review. Provider amounts are exact attributed entries in native currency and may be incomplete. Indicative contribution is consumed paid value less complete INR provider expenses, before taxes, refunds and overhead—not verified profit or recognized revenue. No assumed FX.'}),div('formrow',refresh,prev,next),body);
 // This is a cumulative, potentially expensive financial report. Fetch on open
 // and explicit refresh/page changes instead of polling every 15 seconds.
 main.append(card);load();
}
async function adminMinuteWallet(main,client=null){
 const card=div('card',title('Client minute management')),company=node('select',{class:'field','aria-label':'Minute wallet company'}),
  search=input('walletSearch','search','Find company by name or email'),detail=div('stack');
 search.required=false;search.maxLength=80;
 let generation=0;
 const find=async()=>{
  const seq=++generation;
  const d=client?{tenants:[client]}:await api('/v1/human/tenants?'+new URLSearchParams({limit:'100',q:search.value.trim()}));
  if(seq!==generation)return;
  const previous=company.value;
  company.replaceChildren(node('option',{value:'',text:'Select client company'}),
   ...d.tenants.map(t=>node('option',{value:t.id,text:t.display_name+' — '+t.status})));
  if(client)company.value=client.id;else if(d.tenants.some(t=>t.id===previous))company.value=previous;
  await select();
 };
 async function select(){detail.replaceChildren();if(company.value){const selected=company.value;const credits=div('stack'),costs=div('stack'),minutes=div('stack');detail.append(credits,costs,minutes);manualMinuteLedger(credits,selected,true);creditTopupPanel(credits,selected,true);recurringSubscriptionsPanel(credits,selected,true);gstDocumentsPanel(credits,selected,true);billingRecoveryStatusPanel(credits,selected);callCostIntelligence(costs,selected);providerCostReconciliation(costs,selected);await minuteUsagePanel(minutes,selected,true)}}
 company.addEventListener('change',()=>select().catch(asError));
 if(!client)card.append(div('formrow',lab('Search clients',search),btn('Find company',()=>find().catch(asError),true)),
  lab('Client company',company));card.append(detail);main.append(card);
 if(client){await find();return}
 creditPackagesPanel(main);
 adminTransactionExplorer(main);
 recordedCollectionsPanel(main);
 // Provider-side money and planning tools are used rarely; keep them folded.
 const providerReports=node('details',{class:'card provider-reports'},node('summary',{text:'Provider costs & reports · Plivo spend, provider journal, financial position, cost planner'}));
 fundingSettingsPanel(main,()=>{providerReports.open=true;const journal=providerReports.querySelector('#provider-financial-journal');journal?.scrollIntoView({block:'start'});journal?.querySelector('input')?.focus()});
 main.append(providerReports);
 clientFinancialOverview(providerReports);
 providerUsageOverview(providerReports);
 providerFinancialJournal(providerReports);
 productionCostPlanner(providerReports);
 creditWalletOperator(main);
 await find();
}
function manualMinuteLedger(main,tenantId,admin,onBalance=()=>{},registerRefresh=()=>{}){
 const panel=div('card minute-wallet',title('Calling credit ledger')),balanceSummary=div('stack'),body=div('stack'),form=div('stack');
 const minutes=input('manualMinutes','number','Minutes'),reason=input('manualReason','text','Reason / external reference');
 minutes.min='1';minutes.max='16666666';minutes.step='1';reason.maxLength=200;
 const mode=node('select',{class:'field'},[node('option',{value:'1',text:'Allocate minutes'}),node('option',{value:'-1',text:'Recover unused allocation'})]);
 let balance=null,uncommitted=null,offset=0,seq=0,pending=null,busy=false;
 const refresh=btn('Refresh credits',()=>load().catch(asError),true),prev=btn('Previous',()=>{offset=Math.max(0,offset-50);load().catch(asError)},true),next=btn('Next',()=>{offset+=50;load().catch(asError)},true);
 const submit=btn('Save credit adjustment',async()=>{
  if(busy||balance===null||purchasePending)return;
  if(!pending){
   if(!minutes.checkValidity()||!reason.checkValidity()||reason.value.trim().length<10){notice('Enter whole minutes and a reason of at least 10 characters.',true);return}
   const delta=Number(minutes.value)*60*Number(mode.value);
   if(delta<0&&(uncommitted===null||-delta>uncommitted)){notice('Cannot recover minutes already reserved or used.',true);return}
   if(!confirm('Confirm '+(delta>0?'allocation':'recovery')+' of '+Math.abs(delta/60)+' minutes for this client? No payment collected and no calls enabled.'))return;
   pending={tenantId,transactionId:crypto.randomUUID(),deltaSeconds:delta,expectedBalanceSeconds:balance,reason:reason.value.trim()};
  }
  busy=true;submit.disabled=true;
  try{await api('/v1/human/credits/minute-ledger','POST',pending);pending=null;minutes.value='';reason.value='';offset=0;await load();notice('Credit adjustment recorded. This adjustment does not authorize calling.')}
  catch(e){asError(e);notice('Adjustment not confirmed. Retry the same transaction or refresh after checking history.',true)}
  finally{busy=false;submit.disabled=balance===null}
 });
 const paid=input('purchasePaid','text','Amount received (INR)'),purchased=input('purchaseMinutes','number','Calling minutes'),receipt=input('purchaseReceipt','text','Unique external receipt reference');
 paid.inputMode='decimal';purchased.min='1';purchased.max='16666666';purchased.step='1';receipt.maxLength=120;
 let purchasePending=null;
 const purchase=btn('Record payment & allocate credits',async()=>{
  if(busy||balance===null||pending)return;
  if(!purchasePending){
   const raw=paid.value.trim(),ref=receipt.value.trim();
   if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)||!purchased.checkValidity()||!/^[A-Za-z0-9][A-Za-z0-9._:/-]{3,119}$/.test(ref)){notice('Enter the received INR amount, whole minutes and unique receipt reference.',true);return;}
   const [whole,frac='']=raw.split('.'),paise=Number(whole)*100+Number(frac.padEnd(2,'0'));
   const seconds=Number(purchased.value)*60;
   if(paise<1||paise>1000000000||seconds<60||balance+seconds>1000000000){notice('Purchase amount or minutes out of range.',true);return;}
   if(!confirm('Confirm externally received payment of ₹'+(paise/100).toFixed(2)+' for '+seconds/60+' calling minutes? No online payment will occur.'))return;
   purchasePending={tenantId,id:crypto.randomUUID(),paidPaise:paise,purchasedSeconds:seconds,expectedBalanceSeconds:balance,receiptRef:ref};
  }
  busy=true;purchase.disabled=submit.disabled=true;
  try{await api('/v1/human/credits/client-purchase','POST',purchasePending);purchasePending=null;paid.value=purchased.value=receipt.value='';offset=0;await load();notice('Payment recorded and credits allocated.');}
  catch(e){asError(e);notice('Purchase not confirmed. Retry the same receipt or check history before clearing.',true);}
  finally{busy=false;purchase.disabled=submit.disabled=balance===null;}
 });
 const clearPurchase=btn('Clear pending purchase & refresh',()=>{if(busy)return;if(purchasePending&&!confirm('Check credit history before clearing the pending receipt. Continue?'))return;purchasePending=null;offset=0;load().catch(asError)},true);
 if(admin)form.append(title('Record client purchase','h3'),node('p',{class:'muted',text:'Confirm payment outside AR3D first. One receipt grants minutes once. No expiry or automatic payment.'}),div('formrow',lab('Received INR',paid),lab('Purchased calling minutes',purchased),lab('Payment receipt reference',receipt)),div('formrow',purchase,clearPurchase));
 const reset=btn('Clear pending adjustment & refresh',()=>{if(busy)return;if(pending&&!confirm('Check transaction history before creating another adjustment. Clear this pending request?'))return;pending=null;offset=0;load().catch(asError)},true);
 if(admin)form.append(div('formrow',lab('Adjustment',mode),lab('Whole calling minutes',minutes),lab('Audit reason',reason)),div('formrow',submit,reset));
 async function reverseCall(h){
  if(!admin||busy||balance===null||pending||purchasePending)return;
  const auditReason=prompt('Reason / evidence reference for returning '+formatSeconds(h.chargedSeconds)+' to this client (at least 10 characters).');
  if(auditReason===null)return;
  if(auditReason.trim().length<10||auditReason.trim().length>200){notice('Enter a valid audit reason.',true);return}
  if(!confirm('Return the full settled charge once? The original provider cost and call record remain unchanged.'))return;
  busy=true;submit.disabled=true;
  try{await api('/v1/human/credits/reverse-call-charge','POST',{tenantId,jobId:h.jobId,expectedBalanceSeconds:balance,reason:auditReason.trim()});offset=0;await load();notice('Calling credit reversal recorded.')}
  catch(e){asError(e);await load().catch(asError)}
  finally{busy=false;submit.disabled=balance===null}
 }
 async function load(){
  const id=++seq;refresh.disabled=prev.disabled=next.disabled=submit.disabled=purchase.disabled=true;
  try{const d=await api('/v1/human/credits/minute-ledger?'+new URLSearchParams({tenantId,offset:String(offset)}));if(id!==seq)return;balance=d.allocatedSeconds;uncommitted=d.uncommittedSeconds;onBalance(d);
   const metric=(name,value)=>div('card metric',node('span',{class:'muted',text:name}),node('strong',{text:formatSeconds(value)}));
   balanceSummary.replaceChildren(div('metrics',metric('Available minutes',d.uncommittedSeconds),metric('Used minutes',d.usedSeconds),metric('On hold (live calls)',d.heldSeconds),metric('Total minutes received',balance),...(admin?[metric('Callable now',d.spendableSeconds)]:[])),
    ...(admin?[node('p',{class:'note',text:'Callable now is a current snapshot after provider funding checks, not a reservation for a specific customer. Telecom clearance and dispatch limits still apply.'})]:[]));
   body.replaceChildren(title('Credit adjustments','h3'),table(['Date (IST)','Transaction ID','Type','Change (min)','Before','After','Payment (INR)','Receipt',...(admin?['Actor','Reason']:[])],d.transactions.map(t=>[formatIst(t.createdAt),t.transactionId,t.kind,(t.deltaSeconds>0?'+':'')+String(t.deltaSeconds/60),formatSeconds(t.previousSeconds),formatSeconds(t.balanceSeconds),Number.isSafeInteger(t.paidPaise)?'₹'+(t.paidPaise/100).toFixed(2):'—',t.kind==='purchase'&&t.receiptRef&&t.transactionId.startsWith('purchase:')?div('stack',node('span',{text:t.receiptRef}),creditReceiptLink(tenantId,t.transactionId,'View receipt')):t.receiptRef||'—',...(admin?[t.actor,t.reason]:[])])),
    title('Call credit history','h3'),table(['Created (IST)','Call reference','Status','Reserved','Charged','Returned','Closed (IST)',...(admin?['Action']:[])],(d.callTransactions||[]).map(h=>[formatIst(h.createdAt),h.jobId,h.state,formatSeconds(h.reservedSeconds),formatSeconds(h.chargedSeconds),formatSeconds(h.reversedSeconds),h.closedAt?formatIst(h.closedAt):'—',...(admin?[h.state==='settled'&&h.chargedSeconds>0&&!h.reversedSeconds?btn('Reverse charge',()=>reverseCall(h),true):'—']:[])])));
   prev.disabled=offset===0;next.disabled=!d.hasMore;
  }catch(e){if(id===seq){balance=null;uncommitted=null;onBalance(null);balanceSummary.replaceChildren();body.replaceChildren(node('p',{class:'err',text:'Credit ledger unavailable. Refresh to retry.'}))}throw e}
  finally{if(id===seq){refresh.disabled=false;submit.disabled=busy||balance===null||Boolean(purchasePending);purchase.disabled=busy||balance===null||Boolean(pending)}}
 }
 panel.append(balanceSummary,form,body,div('formrow',refresh,prev,next));main.append(panel);
 const refreshVisible=()=>{if(!refresh.disabled&&!busy&&!pending&&!purchasePending)return load().catch(asError)};
 registerRefresh(refreshVisible);
 if(admin)foregroundRefresh(panel,15000,refreshVisible,()=>!panel.closest('[hidden]'));
 return load().catch(asError);
}
function creditReceiptLink(tenantId,transactionId,text='View payment receipt'){
 return node('a',{href:'/v1/human/credits/receipt?'+new URLSearchParams({tenantId,id:transactionId.slice('purchase:'.length)}),target:'_blank',rel:'noopener noreferrer',text});
}
function monthlyRazorpayPlansPanel(main){
 const card=div('card',title('Razorpay monthly plan preparation','h3')),body=div('stack'),status=node('p',{class:'muted',role:'status'});
 const field=(label,maxlength)=>node('input',{class:'field',type:'text',maxlength,'aria-label':label});
 const provider=field('Razorpay plan ID',80),name=field('Monthly plan name',80),amount=field('Monthly total INR',12),minutes=field('Calling minutes per month',6),cycles=field('Number of monthly cycles (1–12)',2);
 const endpoint='/v1/human/credits/razorpay-monthly-plans';let busy=false,offset=0,hasMore=false,pending=null;
 const money=p=>'₹'+(p/100).toFixed(2);
 function lock(){for(const el of card.querySelectorAll('button,input'))el.disabled=busy;prev.disabled=busy||offset===0;next.disabled=busy||!hasMore}
 function work(fn){if(busy||!card.isConnected)return;busy=true;lock();return Promise.resolve().then(fn).catch(e=>{if(card.isConnected)status.textContent=e.message+'. Refresh before retrying.'}).finally(()=>{busy=false;if(card.isConnected)lock()})}
 const prev=btn('Previous monthly plans',()=>work(async()=>{offset=Math.max(0,offset-50);await load()}),true),next=btn('More monthly plans',()=>work(async()=>{offset+=50;await load()}),true);
 const save=btn('Verify and prepare monthly plan',()=>work(async()=>{
  if(!pending){
   const n=Number(minutes.value),k=Number(cycles.value),raw=amount.value.trim();
   if(!/^plan_[A-Za-z0-9]+$/.test(provider.value.trim())||!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)||!Number.isSafeInteger(n)||n<1||n>100000||!Number.isSafeInteger(k)||k<1||k>12||name.value.trim().length<2)throw Error('Enter a valid Razorpay plan ID, name, monthly INR, minutes and 1–12 cycles');
   const [w,f='']=raw.split('.'),p=Number(w)*100+Number(f.padEnd(2,'0'));
   if(p<100||p>1000000000)throw Error('Monthly amount out of range');
   if(!confirm('Prepare '+name.value.trim()+': '+money(p)+' per month for '+n+' calling minutes, '+k+' cycles? This does not create a subscription or charge any customer.'))return;
   pending={id:crypto.randomUUID(),action:'prepare',providerPlanId:provider.value.trim(),name:name.value.trim(),amountPaise:p,purchasedSeconds:n*60,totalCount:k};
  }
  await api(endpoint,'POST',pending);pending=null;provider.value=name.value=amount.value=minutes.value=cycles.value='';offset=0;await load();
 }));
 async function load(){
  const d=await api(endpoint+'?offset='+offset);if(!card.isConnected)return;
  hasMore=d.hasMore;if(pending&&d.plans.some(p=>p.id===pending.id))pending=null;
  body.replaceChildren(...d.plans.map(p=>div('card',title(p.name,'h4'),node('p',{text:money(p.amountPaise)+' / month · '+p.purchasedSeconds/60+' minutes · '+p.totalCount+' cycles · '+p.state}),node('p',{class:'muted',text:p.providerPlanId+' · verified '+formatIst(p.verifiedAt)}),...(p.state==='prepared'?[btn('Retire monthly plan',()=>{if(confirm('Retire this local plan preparation? No provider subscription will be modified.'))return work(async()=>{await api(endpoint,'POST',{id:p.id,action:'retire'});offset=0;await load()})},true)]:[]))));
  status.textContent=(d.providerConfigured?'Live gateway credentials configured.':'Live gateway credentials not configured.')+' '+d.plans.length+' plans on this page. Customer mandate creation is not enabled by this screen.';
 }
 card.append(node('p',{class:'note',text:'Verify the amount and billing interval against an existing Razorpay monthly plan. This prepares local terms only; does not activate recurring payments.'}),div('formrow',lab('Razorpay plan ID',provider),lab('Name',name),lab('Monthly total INR',amount),lab('Minutes per month',minutes),lab('Monthly cycles',cycles)),save,status,body,div('formrow',btn('Refresh monthly plans',()=>work(load),true),prev,next));main.append(card);work(load);
}
function creditPackagesPanel(main){
 const card=div('card credit-packages-admin',title('Published calling credit packages','h3')),body=div('stack'),status=node('p',{class:'muted',role:'status'});
 const titleInput=node('input',{class:'field',type:'text',maxlength:'80','aria-label':'Package name'}),minutes=node('input',{class:'field',type:'number',min:'1',max:'100000',step:'1','aria-label':'Package calling minutes'}),price=node('input',{class:'field',type:'text',inputmode:'decimal',maxlength:'12','aria-label':'Package total INR'});
 const endpoint='/v1/human/credits/packages';let busy=false,offset=0,hasMore=false,pending=null;
 const fmt=p=>'₹'+(p/100).toFixed(2);
 function lock(){for(const el of card.querySelectorAll('button,input'))el.disabled=busy;prev.disabled=busy||offset===0;next.disabled=busy||!hasMore}
 function work(fn){if(busy||!card.isConnected)return;busy=true;lock();return Promise.resolve().then(fn).catch(e=>{if(card.isConnected)status.textContent=e.message+'. Refresh before retrying.'}).finally(()=>{busy=false;if(card.isConnected)lock()})}
 const prev=btn('Previous packages',()=>work(async()=>{offset=Math.max(0,offset-50);await load()}),true),next=btn('More packages',()=>work(async()=>{offset+=50;await load()}),true),refresh=btn('Refresh packages',()=>work(load),true);
 const publish=btn('Publish credit package',()=>work(async()=>{
  if(!pending){
   const n=Number(minutes.value),raw=price.value.trim(),name=titleInput.value.trim();
   if(!Number.isSafeInteger(n)||n<1||n>100000||name.length<2||name.length>80||!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw))throw Error('Enter package name, whole minutes and total INR');
   const [w,f='']=raw.split('.'),p=Number(w)*100+Number(f.padEnd(2,'0'));
   if(!Number.isSafeInteger(p)||p<100||p>1000000000)throw Error('Package total out of range');
   if(!confirm('Publish '+name+': '+n+' calling minutes for '+fmt(p)+'? Clients can choose this exact total. No payment will be collected now.'))return;
   pending={id:crypto.randomUUID(),action:'publish',name,amountPaise:p,purchasedSeconds:n*60};
  }
  await api(endpoint,'POST',pending);pending=null;titleInput.value=minutes.value=price.value='';offset=0;await load();
 }));
 async function load(){
  const d=await api(endpoint+'?offset='+offset);if(!card.isConnected)return;
  hasMore=d.hasMore;
  if(pending&&d.packages.some(p=>p.id===pending.id))pending=null;
  body.replaceChildren(...d.packages.map(p=>div('card',title(p.name,'h4'),node('p',{text:p.purchasedSeconds/60+' calling minutes · '+fmt(p.amountPaise)+' · '+p.state}),node('p',{class:'muted',text:'Published '+formatIst(p.publishedAt)}),...(p.state==='active'?[btn('Retire package',()=>{if(confirm('Remove this package from future purchases? Already issued quotes remain unchanged.'))return work(async()=>{await api(endpoint,'POST',{id:p.id,action:'retire'});offset=0;await load()})},true)]:[]))));
  status.textContent=d.packages.length?d.packages.length+' package(s) on this page.':'No packages published. Set your own selling prices.';
 }
 card.append(node('p',{class:'note',text:'Clients receive automatic seven-day quotes for published packages. Prices are fixed and immutable. Retire and publish a replacement to change prices. No subscription or tax invoice is issued here.'}),div('formrow',lab('Package name',titleInput),lab('Calling minutes',minutes),lab('Total customer price INR',price)),publish,status,body,div('formrow',refresh,prev,next));main.append(card);work(load);monthlyRazorpayPlansPanel(main);
}
function gstNumberingPanel(tenantId,draft){
 const box=div('stack'),status=node('p',{class:'note',role:'status'}),description=node('input',{class:'field',type:'text',maxlength:'200',value:'Prepaid AI calling services','aria-label':'Reviewed service description'}),supply=node('input',{class:'field',type:'date','aria-label':'Completed supply date'}),review=node('input',{class:'field',type:'text',maxlength:'160','aria-label':'Accountant review reference'}),linked=node('select',{class:'field','aria-label':'Previously issued receipt voucher'},node('option',{value:'',text:'No previous advance voucher'})),confirmReview=node('input',{type:'checkbox','aria-label':'Confirm legal issuance review'});
 let pending=null,busy=false;
 const endpoint='/v1/human/credits/gst-documents';
 const irp=node('input',{type:'checkbox','aria-label':'IRP registration required'}),sellerCity=node('input',{class:'field',type:'text',maxlength:'50','aria-label':'Supplier city'}),sellerPin=node('input',{class:'field',type:'text',maxlength:'6','aria-label':'Supplier PIN'}),buyerCity=node('input',{class:'field',type:'text',maxlength:'50','aria-label':'Buyer city'}),buyerPin=node('input',{class:'field',type:'text',maxlength:'6','aria-label':'Buyer PIN'}),irpFields=div('stack',lab('Supplier city',sellerCity),lab('Supplier PIN',sellerPin),lab('Buyer city',buyerCity),lab('Buyer PIN',buyerPin));
 irp.disabled=true;irpFields.hidden=true;irp.addEventListener('change',()=>{irpFields.hidden=!irp.checked});
 const number=btn('Reserve next GST document number',async()=>{
  if(busy)return;
  if(!confirmReview.checked){status.textContent='Confirm the complete accountant review before reserving a number.';return}
  if(draft.documentKind==='tax_invoice'&&!supply.value){status.textContent='Enter the actual completed supply date.';return}
  if(review.value.trim().length<8){status.textContent='Enter the accountant review reference.';return}
  if(!confirm('Reserve an immutable GST document number? This is not issuance. Do not create another number for an uncertain request.'))return;
  busy=true;number.disabled=true;
  try{
   if(!pending)pending={id:crypto.randomUUID(),tenantId,action:'number',draft,description:description.value.trim(),supplyDate:draft.documentKind==='tax_invoice'?supply.value:null,linkedVoucherId:draft.documentKind==='tax_invoice'&&linked.value?linked.value:null,reviewReference:review.value.trim(),legalReviewConfirmed:true,...(irp.checked?{irpAddress:{sellerCity:sellerCity.value.trim(),sellerPin:sellerPin.value.trim(),buyerCity:buyerCity.value.trim(),buyerPin:buyerPin.value.trim()}}:{})};
   const d=await api(endpoint,'POST',pending);
   status.replaceChildren(node('span',{text:'Reserved '+d.document.documentNo+'. Open the working copy, prepare the legally signed final PDF, then issue from the GST register. '}),node('a',{href:endpoint+'/working-copy?'+new URLSearchParams({tenantId,id:d.document.id}),target:'_blank',rel:'noopener noreferrer',text:'Open working copy'}));
   pending=null;number.hidden=true;for(const el of box.querySelectorAll('input,select'))el.disabled=true;
  }catch(e){status.textContent=e.message+'. Check the register before retrying.'}finally{busy=false;number.disabled=false}
 },true);
 box.append(node('p',{class:'note',text:'Numbering requires an approved GST profile and a dedicated unused financial-year series. The accountant must confirm the actual IRP applicability, tax and advance treatment and absence of a conflicting document. For approved registered B2B services choose IRP registration when required.'}),lab('Service description',description),...(draft.documentKind==='tax_invoice'?[lab('Completed supply date',supply),lab('Prior issued advance voucher',linked),node('label',{},irp,node('span',{text:' IRP registration and signed QR required (registered B2B service; no linked advance voucher)'})),irpFields]:[]),lab('Accountant review reference',review),node('label',{},confirmReview,node('span',{text:' I confirm the authorized legal/tax review and that the final signed original will match this immutable document.'})),number,status);
 number.disabled=true;
 api(endpoint+'?'+new URLSearchParams({tenantId})).then(d=>{
  if(!box.isConnected)return;
  if(!d.numberingEnabled){status.textContent='GST numbering is not activated. The draft remains available.';return}
  if(d.supplier.name!==draft.supplierName||d.supplier.gstin!==draft.supplierGstin||d.supplier.address!==draft.supplierAddress){status.textContent='Draft supplier details do not match the approved GST profile.';return}
  for(const v of d.documents.filter(x=>x.purchaseId===draft.id&&x.kind==='receipt_voucher'&&x.state==='issued'))linked.append(node('option',{value:v.id,text:v.documentNo}));
  number.disabled=false;irp.disabled=!d.irpConfigured||draft.documentKind!=='tax_invoice'||!draft.recipientGstin;
 }).catch(e=>{status.textContent=e.message});
 return box;
}
function gstDocumentsPanel(main,tenantId,admin){
 const endpoint='/v1/human/credits/gst-documents',card=div('card',title('GST document register','h3')),body=div('stack'),status=node('p',{class:'note',role:'status'});let busy=false,offset=0,hasMore=false;
 function lock(){for(const b of card.querySelectorAll('button,input'))b.disabled=busy;prev.disabled=busy||offset===0;next.disabled=busy||!hasMore}
 async function work(fn){if(busy||!card.isConnected)return;busy=true;lock();try{await fn()}catch(e){status.textContent=e.message+'. Refresh before retrying.'}finally{busy=false;if(card.isConnected)lock()}}
 const prev=btn('Previous documents',()=>work(async()=>{offset=Math.max(0,offset-50);await load()}),true),next=btn('More documents',()=>work(async()=>{offset+=50;await load()}),true);
 async function load(){
  const d=await api(endpoint+'?'+new URLSearchParams({tenantId,offset:String(offset)}));if(!card.isConnected)return;
  hasMore=d.hasMore;
  body.replaceChildren(...d.documents.map(x=>{
   const link=(part,text)=>node('a',{href:endpoint+'/'+part+'?'+new URLSearchParams({tenantId,id:x.id}),target:'_blank',rel:'noopener noreferrer',text});
   const r=div('card',title(x.documentNo+' · '+x.state,'h4'),node('p',{text:(x.kind==='tax_invoice'?'Tax invoice':'Advance receipt voucher')+' · '+x.issueDate+' · ₹'+(x.grossPaise/100).toFixed(2)}));
   if(x.state==='issued')r.append(link('pdf','Download issued signed original'));
   else if(admin&&x.state==='numbered'){
    const file=node('input',{class:'field',type:'file',accept:'application/pdf,.pdf','aria-label':'Signed final PDF'}),reference=node('input',{class:'field',type:'text',maxlength:'160','aria-label':'Issuance approval or void reference'});
    if(x.irpRequired)r.append(node('p',{class:'note',text:'IRP required: submit once through the approved connector or recover the existing IRN. Never create another invoice after an uncertain submission.'}),btn('Register or refresh verified IRN',()=>work(async()=>{if(!confirm('Confirm statutory registration of this reviewed immutable invoice through the approved IRP. An uncertain earlier submission will be looked up, not repeated.'))return;const z=await api(endpoint,'POST',{tenantId,id:x.id,action:'register-irp',confirmed:true});await load();status.textContent='Verified IRN '+z.irp.irn+' · acknowledgement '+z.irp.ackNo+'. Open the working copy for the signed QR.'}),true));
    r.append(link('working-copy','Open unissued working copy'),node('p',{class:'note',text:'The authorized supplier must prepare and sign a final original matching the reserved number and all reviewed fields. Upload its PDF (maximum 512 KiB). For an IRP-required invoice, include the exact verified signed QR in the final PDF. AR3D does not authenticate the supplier PDF signature. An active IRP registration is checked before release.'}),lab('Final signed PDF',file),lab('Approval / void reference',reference),btn('Issue and release signed PDF to client',()=>work(async()=>{
     const f=file.files?.[0];if(!f||f.size<24||f.size>524288)throw Error('Select a signed PDF of at most 512 KiB');
     if(reference.value.trim().length<8)throw Error('Enter a reviewed issuance reference');
     if(!confirm('Confirm that this is the legally signed original, matches the stored document exactly, all applicable statutory requirements are satisfied, and may be released to this client. The issued file cannot be replaced.'))return;
     const bytes=new Uint8Array(await f.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
     await api(endpoint,'POST',{tenantId,id:x.id,action:'issue',reference:reference.value.trim(),signedPdfBase64:btoa(raw),confirmed:true});await load();
    }),true),btn('Void unused numbered copy',()=>work(async()=>{if(reference.value.trim().length<8)throw Error('Enter the accountant-approved void reason');if(!confirm('Void this unissued number? It remains permanently recorded and will not be reused.'))return;await api(endpoint,'POST',{tenantId,id:x.id,action:'void',reference:reference.value.trim(),confirmed:true});await load()}),true));
   }
   return r;
  }));
  status.textContent=admin?(d.numberingEnabled?'Approved GST numbering profile: '+d.supplier.gstin+' · series '+d.supplier.series+'. Reserve a number from an eligible purchase draft.':'New GST numbering not activated. Existing documents remain accessible.'):(d.documents.length?'Download your issued documents.':'No issued GST documents.');
 }
 card.append(status,body,div('formrow',btn('Refresh GST documents',()=>work(load),true),prev,next));main.append(card);work(load);
}
function creditGstDraftPanel(tenantId,id){
 const box=div('stack'),result=div('stack'),field=(name,maxlength)=>node('input',{class:'field',type:'text',maxlength,'aria-label':name});
 const supplierName=field('Supplier registered name',120),supplierGstin=field('Supplier GSTIN',15),supplierAddress=field('Supplier registered address',300),recipientName=field('Recipient billing name',120),recipientGstin=field('Recipient GSTIN (if registered)',15),recipientAddress=field('Recipient billing address',300),pos=field('Place of supply state code',2),sac=field('Service accounting code',6),rate=field('Reviewed GST percentage',6);
 const kind=node('select',{class:'field','aria-label':'GST document type'},node('option',{value:'',text:'Choose reviewed document type'}),node('option',{value:'receipt_voucher',text:'Advance receipt voucher draft'}),node('option',{value:'tax_invoice',text:'Tax invoice draft'}));
 const confirmed=node('input',{type:'checkbox','aria-label':'Tax treatment reviewed'});
 const money=p=>'₹'+(p/100).toFixed(2);
 let busy=false;
 const preview=btn('Calculate GST draft',async()=>{
  if(busy)return;busy=true;preview.disabled=true;
  try{
   const raw=rate.value.trim();if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(raw))throw Error('Enter the reviewed GST percentage');
   const [w,f='']=raw.split('.'),rateBps=Number(w)*100+Number(f.padEnd(2,'0'));
   if(!confirmed.checked)throw Error('Confirm accountant-reviewed tax treatment first');
   const draft={tenantId,id,documentKind:kind.value,supplierName:supplierName.value.trim(),supplierGstin:supplierGstin.value.trim().toUpperCase(),supplierAddress:supplierAddress.value.trim(),recipientName:recipientName.value.trim(),recipientGstin:recipientGstin.value.trim().toUpperCase(),recipientAddress:recipientAddress.value.trim(),placeOfSupplyCode:pos.value.trim(),sac:sac.value.trim(),rateBps,reviewConfirmed:true};
   const d=await api('/v1/human/credits/gst-draft','POST',draft);
   const c=d.calculation;
   result.replaceChildren(title('DRAFT ONLY — no tax document issued','h4'),node('p',{class:'muted',text:'Recorded purchase '+d.purchase.receiptRef+' · '+d.purchase.purchasedSeconds/60+' calling minutes'}),node('p',{text:'Taxable amount '+money(c.taxablePaise)+' · total GST '+money(c.taxPaise)+' · recorded gross '+money(c.grossPaise)}),...c.components.map(x=>node('p',{text:x.kind+' '+money(x.paise)})),node('p',{class:'note',text:d.notice}),gstNumberingPanel(tenantId,draft));
  }catch(e){result.replaceChildren(node('p',{class:'note',text:e.message}))}finally{busy=false;preview.disabled=false}
 });
 box.append(node('p',{class:'note',text:'Domestic regular forward-charge services only. Enter accountant-reviewed details. The draft does not assign an invoice number, save billing information, or issue a tax document.'}),div('formrow',lab('Document type',kind),lab('Supplier name',supplierName),lab('Supplier GSTIN',supplierGstin),lab('Supplier address',supplierAddress),lab('Recipient name',recipientName),lab('Recipient GSTIN',recipientGstin),lab('Recipient address',recipientAddress),lab('Place of supply state code',pos),lab('SAC',sac),lab('GST %',rate)),node('label',{},confirmed,node('span',{text:' I confirm the supplied amount includes GST and the document type, tax rate and place of supply have been reviewed for domestic regular forward-charge services.'})),preview,result);
 return box;
}
function chargebackRecoveryPanel(tenantId,purchaseId){
 const box=div('stack'),ids=node('input',{class:'field',type:'text',maxlength:'410','aria-label':'All known Razorpay dispute IDs separated by commas'}),loss=node('input',{class:'field',type:'text',maxlength:'12','aria-label':'Accountant-reviewed combined net loss INR'}),reference=node('input',{class:'field',type:'text',maxlength:'160','aria-label':'Unique bank settlement reconciliation review reference'}),status=node('p',{class:'note',role:'status'}),details=div('stack');
 const endpoint='/v1/human/credits/chargeback-recovery',fmt=p=>'₹'+(p/100).toFixed(2);let evidence=null,busy=false,pending=null;
 const disputeIds=()=>ids.value.split(',').map(x=>x.trim()).filter(Boolean);
 async function work(action){
  if(busy)return;busy=true;for(const button of box.querySelectorAll('button'))button.disabled=true;
  try{
   if(action==='verify'){
    if(pending&&!confirm('Discard the pending request? First check the current wallet position and settlement records; an uncertain request may already have been applied.'))return;
    evidence=null;pending=null;details.replaceChildren();
    evidence=await api(endpoint,'POST',{tenantId,purchaseId,action,disputeIds:disputeIds()});
    details.replaceChildren(node('p',{text:'Processed refunds '+fmt(evidence.processedRefundPaise)+' · current reported chargeback deductions '+fmt(evidence.providerDeductedPaise)}),node('p',{text:'Reviewed cumulative net loss must be '+fmt(evidence.minimumNetLossPaise)+' to '+fmt(evidence.maximumNetLossPaise)+'. Net recovered '+evidence.recoveredSeconds+' sec.'}),node('p',{text:'Maximum potentially restorable '+evidence.maximumRestorableSeconds+' sec · previously lost disputes now won: '+(evidence.reversedDisputeIds.join(', ')||'none')}),...evidence.disputes.map(x=>node('p',{class:'muted',text:x.id+' · '+x.status+' · '+fmt(x.deductedPaise)})));
    status.textContent='Review actual bank settlement, all prior adjustments and any refund overlap before applying.';
   }else{
    if(!evidence)throw Error('Verify all known matching final disputes first');
    if(pending&&pending.action!==action)throw Error('An earlier request is unresolved; retry it or verify current position first');
    const raw=loss.value.trim();if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw))throw Error('Enter reviewed cumulative net loss in INR');
    const [a,b='']=raw.split('.'),netLossPaise=Number(a)*100+Number(b.padEnd(2,'0'));
    if(!pending){
     if(action==='restore'&&!evidence.maximumRestorableSeconds)throw Error('No confirmed previously recovered chargeback reversal is eligible');
     if(!confirm(action==='restore'?'Confirm the actual returned settlement and reviewed cumulative remaining loss. Only earlier recovered credits can be restored; processed refunds remain excluded. Confirm no previous manual restoration was made.':'Confirm actual cumulative bank/merchant settlement loss, net of overlapping refunds and chargebacks. Confirm that any previous manual deductions have been reconciled. Only uncommitted credits may be recovered.'))return;
     pending={tenantId,purchaseId,action,disputeIds:evidence.disputes.map(x=>x.id),recoveryId:crypto.randomUUID(),netLossPaise,expectedEvidenceDigest:evidence.evidenceDigest,expectedRefundedPaise:evidence.processedRefundPaise,expectedRecoveredSeconds:evidence.recoveredSeconds,expectedRecoveryRevision:evidence.recoveryRevision,settlementReference:reference.value.trim(),confirmed:true};
    }
    const r=await api(endpoint,'POST',pending);pending=null;evidence=null;details.replaceChildren();status.textContent='Recorded reviewed adjustment: recovered '+r.appliedDeltaSeconds+' sec; restored '+r.restoredSeconds+' sec. Net recovered '+r.recoveredSeconds+' sec. No provider mutation was initiated.';
   }
  }catch(e){status.textContent=e.message+'. Verify current position before another adjustment.'}finally{busy=false;for(const button of box.querySelectorAll('button'))button.disabled=false}
 }
 box.append(node('p',{class:'note',text:'Verify every known final dispute for this purchase. A provider won status is not proof of returned bank funds. An authorized reviewer must reconcile the actual settlement and refund overlap. Pending or ambiguous disputes cannot change the wallet. Original purchases and adjustments remain immutable.'}),lab('All known dispute IDs',ids),btn('Verify current dispute and refund evidence',()=>work('verify'),true),details,lab('Reviewed cumulative net loss (INR)',loss),lab('Unique settlement review reference',reference),btn('Apply reviewed net credit recovery',()=>work('recover'),true),btn('Restore verified reversed chargeback credits',()=>work('restore'),true),status);
 return box;
}
function billingRecoveryStatusPanel(main,tenantId){
 const card=div('card',title('Automatic billing recovery','h3')),body=div('stack'),status=node('p',{class:'note',role:'status'});let busy=false,offset=0,more=false;
 async function load(){
  if(busy)return;busy=true;try{
   const d=await api('/v1/human/credits/billing-recovery?'+new URLSearchParams({tenantId,offset:String(offset)}));more=d.hasMore;
   body.replaceChildren(...d.jobs.map(x=>div('card',node('p',{text:x.kind+' · '+(x.outcome||'not checked')+' · '+x.id}),node('p',{class:'muted',text:'Next: '+(x.dueMs===null?'No automatic retry':formatIst(x.dueMs))+' · failures '+x.attempts+(x.leased?' · checking':'')+(x.eligible?'':' · configuration or policy required')}))));
   status.textContent=(d.gatewayConfigured&&d.queueConfigured?'Recovery queue configured. ':'Recovery configuration unavailable. ')+(d.refundRecoveryEnabled?'Automatic refund policy enabled.':'Automatic refund policy not activated.')+' No new provider checkout is created by recovery.';
  }catch(e){status.textContent=e.message}finally{busy=false;prev.disabled=offset===0;next.disabled=!more}
 }
 const prev=btn('Previous recovery records',()=>{if(!busy){offset=Math.max(0,offset-50);return load()}},true),next=btn('More recovery records',()=>{if(!busy&&more){offset+=50;return load()}},true);
 card.append(status,body,div('formrow',btn('Refresh recovery records',load,true),prev,next));main.append(card);load();
}
function purchaseAdjustmentReviewPanel(tenantId,purchaseId){
 const box=div('stack'),history=div('stack'),status=node('p',{class:'note',role:'status'}),dispute=node('input',{class:'field',type:'text',maxlength:'80','aria-label':'Razorpay dispute ID'}),result=div('stack');
 let busy=false,cursor=null,rows=[];
 const endpoint='/v1/human/credits/payment-adjustments',money=p=>'₹'+(p/100).toFixed(2);
 async function work(fn){if(busy)return;busy=true;try{await fn()}catch(e){status.textContent=e.message}finally{busy=false}}
 async function load(reset){
  const r=await api(endpoint,'POST',{tenantId,purchaseId,action:'history',...(!reset&&cursor?{cursor}:{})}),h=r.adjustmentHistory;
  rows=reset?h.events:[...rows,...h.events];cursor=h.nextCursor;
  history.replaceChildren(node('p',{class:'muted',text:rows.length+' signed historical events. Missing events before webhook configuration or verified capture remain possible.'}),...rows.map(x=>div('formrow',node('span',{text:formatIst(x.providerCreatedAt*1000)+' · '+x.kind+' · '+x.objectId+' · '+money(x.amountPaise)}),...(x.kind.startsWith('payment.dispute.')?[btn('Verify this dispute',()=>work(async()=>{dispute.value=x.objectId;await verify()}),true)]:[]))),...(h.hasMore?[btn('Load older events',()=>work(()=>load(false)),true)]:[]));
 }
 async function verify(){
  const d=await api(endpoint,'POST',{tenantId,purchaseId,action:'dispute',disputeId:dispute.value.trim()}),x=d.dispute;
  result.replaceChildren(node('p',{text:x.id+' · '+x.status+' · '+x.phase}),node('p',{text:'Disputed '+money(x.amountPaise)+' · provider-reported deduction '+money(x.amountDeductedPaise)}),node('p',{class:'note',text:'Provider dispute verified at '+formatIst(d.checkedAt)+'. Bank settlement and any overlap with processed refunds require separate reconciliation. Wallet unchanged.'}));
 }
 box.append(node('p',{class:'muted',text:'Razorpay payment adjustments — signed history and exact dispute verification for this purchase.'}),btn('Load signed payment adjustment history',()=>work(()=>load(true)),true),history,div('formrow',lab('Exact dispute ID',dispute),btn('Verify current dispute',()=>work(verify),true)),result,status,chargebackRecoveryPanel(tenantId,purchaseId));
 return box;
}

function razorpaySettlementPanel(tenantId,purchaseId){
 const box=div('stack'),date=node('input',{class:'field',type:'date','aria-label':'Razorpay settlement date'}),result=div('stack'),status=node('p',{class:'note',role:'status'});
 date.value=new Date(Date.now()+19800000).toISOString().slice(0,10);
 const cash=p=>'₹'+(p/100).toFixed(2);
 let busy=false;
 async function check(offset=0){
  if(busy||!box.isConnected)return;
  busy=true;date.disabled=verify.disabled=true;
  for(const b of result.querySelectorAll('button'))b.disabled=true;
  status.textContent='Checking Razorpay settlement report…';
  try{
   const d=await api('/v1/human/credits/settlement-recon','POST',{tenantId,purchaseId,settlementDate:date.value,offset});
   if(!box.isConnected)return;
   result.replaceChildren(node('p',{text:'Payment '+d.paymentId+' · '+cash(d.amountPaise)+' · '+(d.amountMatches&&d.orderMatches?'payment and order matched':'payment or order not matched on this page')}),
    node('p',{class:'note',text:d.settlementVerified?'Razorpay reports settled with UTR; the settlement ID API also confirms processed status and matching UTR. Bank credit is not independently confirmed.':({detail_unavailable:'Settlement report found; independent settlement ID lookup unavailable.',detail_mismatch:'Settlement ID, UTR or detail evidence does not match.',detail_not_processed:'Settlement detail status is not processed.',report_incomplete:'Payment matched, but the report does not yet contain complete current settlement evidence.'}[d.settlementEvidence?.state]||'Matching complete settlement evidence not found on this page.')}),
    ...(Number.isSafeInteger(d.settlementEvidence?.settlementAmountPaise)?[node('p',{class:'muted',text:'Merchant-wide settlement batch (may include other purchases): gross '+cash(d.settlementEvidence.settlementAmountPaise)+' · fees '+cash(d.settlementEvidence.settlementFeePaise)+' · GST on fees '+cash(d.settlementEvidence.settlementTaxPaise)+'. Compare the actual bank credit separately; these are not this purchase amount.'})]:[]),
    ...d.transactions.map(x=>div('stack',node('p',{text:x.type+' '+x.id+' · gross '+cash(x.amountPaise)+' · fee '+cash(x.feePaise)+' (reported tax '+cash(x.taxPaise)+')'}),
     node('p',{class:'muted',text:'Credit '+cash(x.creditPaise)+' · debit '+cash(x.debitPaise)+' · '+(x.settlementId||'No settlement ID')+' · UTR '+(x.settlementUtr||'not supplied')+' · '+(x.onHold?'on hold':x.settled?'settled':'not settled')}))),
    div('formrow',...(offset>0?[btn('Previous settlement page',()=>check(offset-50),true)]:[]),...(d.providerPage.hasMore&&offset<10000?[btn('Next settlement page',()=>check(offset+50),true)]:[])));
   status.textContent='Read-only provider page '+(offset/50+1)+' · '+formatIst(d.checkedAt)+' · Wallet unchanged. Match UTR and batch total to the bank statement separately.';
  }catch(e){status.textContent='Settlement evidence not confirmed: '+e.message}
  finally{busy=false;date.disabled=verify.disabled=false;for(const b of result.querySelectorAll('button'))b.disabled=false}
 }
 const verify=btn('Verify settlement, fees, tax and UTR',()=>check(),true);
 date.addEventListener('change',()=>{result.replaceChildren();status.textContent='Select Verify to read the new date.'});
 box.append(node('p',{class:'muted',text:'Razorpay settlement report (read-only)'}),lab('Settlement date',date),verify,result,status);
 return box;
}
function refundRecoveryPanel(tenantId,purchaseId){
 const box=div('stack'),output=div('stack'),button=btn('Verify processed refund and wallet recovery',()=>work(false),true);
 let busy=false,review=null;
 const fmt=p=>'₹'+(p/100).toFixed(2);
 async function work(recover){
  if(busy)return;busy=true;button.disabled=true;
  try{
   if(recover&&(!review||!confirm('Recover '+review.pendingSeconds+' uncommitted seconds from this client wallet based on the verified cumulative refund? Confirm no previous manual refund adjustment was made.')))return;
   const d=await api('/v1/human/credits/refund-recovery','POST',{tenantId,purchaseId,action:recover?'recover':'verify',...(recover?{expectedRefundedPaise:review.refundedPaise,expectedTargetSeconds:review.targetSeconds,confirmed:true}:{})});
   review=d;
   output.replaceChildren(node('p',{text:'Processed refund '+fmt(d.refundedPaise)+' · target '+d.targetSeconds+' sec · recovered '+d.recoveredSeconds+' sec'}),node('p',{class:'note',text:d.pendingSeconds?'Pending '+d.pendingSeconds+' sec. Uncommitted wallet: '+d.uncommittedSeconds+' sec. '+(d.canRecover?'Review previous manual recoveries before applying.':'Insufficient uncommitted minutes; review required.'):'No recovery outstanding for this verified refund.'}),...(d.pendingSeconds&&d.canRecover?[btn('Confirm credit recovery',()=>work(true),true)]:[]));
  }catch(e){output.replaceChildren(node('p',{class:'note',text:e.message+'. Verify again before retrying.'}))}finally{busy=false;button.disabled=false}
 }
 box.append(button,output,purchaseAdjustmentReviewPanel(tenantId,purchaseId));return box;
}
function recurringSubscriptionsPanel(main,tenantId,admin){
 const card=div('card',title('Monthly calling subscriptions','h3')),body=div('stack'),status=node('p',{class:'note',role:'status'}),endpoint='/v1/human/credits/subscriptions';
 let busy=false,offset=0,hasMore=false,pending=null;
 const cash=p=>'₹'+(p/100).toFixed(2);
 function lock(){for(const el of card.querySelectorAll('button,input'))el.disabled=busy;prev.disabled=busy||offset===0;next.disabled=busy||!hasMore}
 function work(fn){if(busy||!card.isConnected)return;busy=true;lock();return Promise.resolve().then(fn).catch(e=>{if(card.isConnected)status.textContent=e.message+'. Refresh before retrying; do not create or pay twice.'}).finally(()=>{busy=false;if(card.isConnected)lock()})}
 const prev=btn('Previous subscriptions',()=>work(async()=>{offset=Math.max(0,offset-20);await load()}),true),next=btn('More subscriptions',()=>work(async()=>{offset+=20;await load()}),true);
 async function load(){
  const d=await api(endpoint+'?'+new URLSearchParams({tenantId,offset:String(offset)}));if(!card.isConnected)return;
  hasMore=d.hasMore;if(pending&&d.subscriptions.some(s=>s.id===pending.id))pending=null;
  const open=d.subscriptions.some(s=>!['cancelled','completed','expired'].includes(s.status));
  const items=[];
  if(!admin&&offset===0&&d.enabled&&!open)for(const p of d.plans){
   items.push(div('card',title(p.name,'h4'),node('p',{text:cash(p.amountPaise)+' each month · '+p.purchasedSeconds/60+' minutes · '+p.totalCount+' payments maximum'}),btn('Choose recurring plan',()=>work(async()=>{
    if(!pending){if(!confirm('Authorize '+cash(p.amountPaise)+' monthly for '+p.totalCount+' cycles maximum? Razorpay requires your separate mandate approval. Purchased credits do not expire when the cycle ends; you can cancel future charges.'))return;pending={tenantId,id:crypto.randomUUID(),action:'create',planId:p.id,amountPaise:p.amountPaise,purchasedSeconds:p.purchasedSeconds,totalCount:p.totalCount,mandateConfirmed:true}}
    if(pending.planId!==p.id)throw Error('Refresh the earlier subscription request');
    await api(endpoint,'POST',pending);pending=null;offset=0;await load();
   }),true)));
  }
  for(const s of d.subscriptions){
   const row=div('card',title('Subscription · '+s.status,'h4'),node('p',{text:cash(s.amountPaise)+' per month · '+s.purchasedSeconds/60+' calling minutes · '+s.totalCount+' cycles'}),node('p',{class:'muted',text:(s.providerId||s.id)+' · '+formatIst(s.createdAt)}));
   if(s.cancelRequestedAt)row.append(node('p',{class:'note',text:'Cancellation requested. Refresh to confirm Razorpay status; do not assume future debits have stopped until confirmed.'}));
   if(!admin&&s.checkoutUrl&&s.checkoutUrl.startsWith('https://rzp.io/'))row.append(node('a',{class:'button',href:s.checkoutUrl,target:'_blank',rel:'noopener noreferrer',text:'Authorize on Razorpay'}));
   if(s.providerId){
    row.append(btn('Refresh subscription and paid invoices',()=>work(async()=>{const r=await api(endpoint,'POST',{tenantId,id:s.id,action:'refresh'});await load();const x=r.reconciliation;status.textContent=x.failed||x.pending?'Some paid invoices require review or wallet allocation.':'Verified invoice records: '+x.checked+'; provider-reported paid cycles '+(x.reportedPaidCycles??0)+'.'+(x.coverageComplete===false?' Invoice list incomplete.':'')}),true));
    if(!admin&&!s.cancelRequestedAt&&!['cancelled','completed','expired'].includes(s.status))row.append(btn('Cancel future subscription charges',()=>{if(confirm('Cancel the recurring mandate now? Previously purchased credits remain; refresh to confirm cancellation.'))return work(async()=>{await api(endpoint,'POST',{tenantId,id:s.id,action:'cancel',confirmed:true});await load()})},true));
   }else if(admin){
    const pid=node('input',{class:'field',type:'text',maxlength:'80','aria-label':'Verified Razorpay subscription ID'});
    row.append(div('formrow',lab('Razorpay subscription ID',pid),btn('Recover existing subscription',()=>work(async()=>{await api(endpoint,'POST',{tenantId,id:s.id,action:'recover',providerId:pid.value.trim()});await load()}),true)));
   }else row.append(node('p',{class:'note',text:'Creation not yet confirmed. Contact billing support instead of creating another mandate.'}));
   items.push(row);
  }
  if(d.charges.length)items.push(title('Recorded monthly payments','h4'),...d.charges.map(c=>div('card',node('p',{text:cash(c.amountPaise)+' · '+c.purchasedSeconds/60+' minutes · '+c.state}),node('p',{class:'muted',text:c.invoiceId+' · '+formatIst(c.paidAt)}),...(c.state==='credited'?[creditReceiptLink(tenantId,'purchase:'+c.id),...(admin?[refundRecoveryPanel(tenantId,c.id),razorpaySettlementPanel(tenantId,c.id),node('details',{},node('summary',{text:'Prepare GST document for renewal'}),creditGstDraftPanel(tenantId,c.id))]:[])]:[]))));
  if(d.hasMoreCharges)items.push(node('p',{class:'note',text:'Latest 50 payment records shown. Older recorded purchases remain in the ledger.'}));
  body.replaceChildren(...items);status.textContent=d.enabled?'Razorpay recurring checkout available. Authorization alone never grants credits.':'New recurring checkout not activated. Existing subscription records remain visible.';
 }
 card.append(node('p',{class:'muted',text:'Each verified monthly payment allocates prepaid, non-expiring calling minutes. No separate card or UPI credentials are stored by AR3D.'}),status,body,div('formrow',btn('Refresh subscriptions',()=>work(load),true),prev,next));main.append(card);work(load);
}
function creditTopupPanel(main,tenantId,admin){
 const card=div('card credit-topup-panel',title('Credit purchase requests','h3')),status=node('p',{class:'note',role:'status'}),body=div('stack');
 const endpoint='/v1/human/credits/topups';
 const labels={requested:'Awaiting quote',quoted:'Quote available',submitted:'Awaiting payment verification',credited:'Payment recorded · credits allocated',cancelled:'Cancelled',rejected:'Rejected · contact billing support'};
 let busy=false,offset=0,hasMore=false,pendingRequest=null,pendingPackage=null,onlinePayments=false;
 const refresh=btn('Refresh purchase requests',()=>work(load),true),prev=btn('Previous requests',()=>work(async()=>{offset=Math.max(0,offset-50);await load()}),true),next=btn('More requests',()=>work(async()=>{offset+=50;await load()}),true);
 function lock(){for(const el of card.querySelectorAll('button,input,textarea'))el.disabled=busy;prev.disabled=busy||offset===0;next.disabled=busy||!hasMore}
 function work(fn){
  if(busy||!card.isConnected)return;
  busy=true;lock();
  return Promise.resolve().then(fn).catch(e=>{if(card.isConnected)status.textContent='Not confirmed: '+e.message+'. Refresh to check the saved request before retrying.'}).finally(()=>{busy=false;if(card.isConnected)lock()});
 }
 const requestMinutes=node('input',{class:'field',type:'number',min:'1',max:'100000',step:'1','aria-label':'Requested calling minutes'});
 requestMinutes.value='100';
 const create=btn('Request calling credit quote',()=>work(async()=>{
  if(!pendingRequest){
   const n=Number(requestMinutes.value);if(!Number.isSafeInteger(n)||n<1||n>100000)throw Error('Enter 1 to 100000 whole calling minutes');
   pendingRequest={tenantId,id:crypto.randomUUID(),action:'request',requestedSeconds:n*60};
  }
  await api(endpoint,'POST',pendingRequest);pendingRequest=null;offset=0;await load();
 }),true);
 const form=div('formrow',lab('Requested calling minutes',requestMinutes),create),packagesBox=div('stack');
 const money=p=>p===null?'Not quoted':'₹'+(p/100).toFixed(2);
 function readAmount(el){
  const v=el.value.trim();if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(v))throw Error('Enter the exact INR amount');
  const [w,f='']=v.split('.'),p=Number(w)*100+Number(f.padEnd(2,'0'));
  if(!Number.isSafeInteger(p)||p<1||p>1000000000)throw Error('Amount out of range');return p;
 }
 function item(r){
  const details=div('card',title(labels[r.state]||r.state,'h4'),node('p',{text:r.requestedSeconds/60+' calling minutes · '+money(r.quotedPaise)}),
   node('p',{class:'muted',text:'Request '+r.id+' · '+formatIst(r.requestedAt)}));
  if(r.quoteExpiresAt)details.append(node('p',{class:'muted',text:'Quote valid until '+formatIst(r.quoteExpiresAt)}));
  if(r.receiptRef)details.append(node('p',{class:'muted',text:'External payment reference: '+r.receiptRef}));
  if(r.closeReason)details.append(node('p',{class:'muted',text:r.closeReason}));
  if(r.transactionId)details.append(node('p',{class:'muted',text:'Ledger transaction: '+r.transactionId+' · payment recorded by AR3D, not a GST invoice.'}),creditReceiptLink(tenantId,r.transactionId));
  if(admin&&r.state==='credited'&&r.transactionId&&r.razorpay?.state==='credited')details.append(refundRecoveryPanel(tenantId,r.id));
  if(admin&&r.state==='credited'&&r.transactionId){
   const gst=div('stack');let opened=false;
   details.append(btn('Prepare GST review draft',()=>{if(!opened){gst.append(creditGstDraftPanel(tenantId,r.id));opened=true}else gst.hidden=!gst.hidden},true),gst);
  }
  const send=async(action,data={})=>{await api(endpoint,'POST',{tenantId,id:r.id,action,...data});offset=0;await load();if(action==='approve')status.textContent='Payment recorded and credits allocated. Refresh the credit ledger to see the balance.'};
  if(admin&&r.state==='requested'){
   const amount=node('input',{class:'field',type:'text',inputmode:'decimal','aria-label':'Quote amount INR',maxlength:'12'});
   details.append(div('formrow',lab('Total agreed INR (including any applicable charges)',amount),btn('Issue 7-day quote',()=>work(()=>send('quote',{quotedPaise:readAmount(amount)})))));
  }
  if(r.razorpay){
   const rp=r.razorpay,states={creating:'Razorpay checkout creation unconfirmed. Refresh status; do not pay twice.',ready:'Razorpay checkout ready',captured:'Payment captured by Razorpay; wallet allocation pending. Do not pay again.',credited:'Razorpay payment verified and credits allocated',closed:'Razorpay confirms the link is no longer payable'};
   details.append(node('p',{class:'note',text:states[rp.state]||'Razorpay payment status'}));
   if(rp.checkoutUrl&&!admin&&rp.state==='ready'&&rp.checkoutUrl.startsWith('https://rzp.io/')&&Date.parse(r.quoteExpiresAt)>Date.now())details.append(node('a',{class:'button',href:rp.checkoutUrl,target:'_blank',rel:'noopener noreferrer',text:'Pay with Razorpay'}));
   if(admin&&['captured','credited'].includes(rp.state)){
    const history=div('stack');let cursor=null,historyRows=[];
    const loadHistory=async(reset=false)=>{
     const d=await api('/v1/human/credits/razorpay','POST',{tenantId,id:r.id,action:'adjustments',...(!reset&&cursor?{cursor}:{})});
     const h=d.adjustmentHistory;historyRows=reset?h.events:[...historyRows,...h.events];cursor=h.nextCursor;
     history.replaceChildren(node('p',{class:'note',text:'Signed historical events only; not current refund or settlement status. Events before capture or webhook activation may be missing. Wallet unchanged.'}),
      node('p',{class:'muted',text:historyRows.length+' historical events loaded'+(h.hasMore?' · older records exist':'')}),
      ...historyRows.map(x=>node('p',{text:formatIst(x.providerCreatedAt*1000)+' · '+x.kind+' · '+x.objectId+' · ₹'+(x.amountPaise/100).toFixed(2)})),
      ...(h.hasMore?[btn('Load older payment events',()=>work(()=>loadHistory(false)),true)]:[]));
    };
    details.append(btn('View signed payment event history',()=>work(()=>loadHistory(true)),true),history);
    const review=div('stack');
    const reviewPage=async(offset=0)=>{
     review.replaceChildren(node('p',{class:'muted',text:'Checking provider evidence…'}));
     const d=await api('/v1/human/credits/razorpay','POST',{tenantId,id:r.id,action:'reconcile',offset});
     const cash=p=>'₹'+(p/100).toFixed(2),page=d.providerPage;
     review.replaceChildren(node('p',{text:'Payment '+d.paymentId+' · '+d.paymentStatus+' · '+cash(d.amountPaise)}),
      node('p',{text:'Provider-reported refunded amount: '+cash(d.refundedPaise)}),
      node('p',{class:'note',text:'Read-only snapshot '+formatIst(d.checkedAt)+'. Wallet unchanged. Merchant settlement not verified.'}),
      node('p',{class:'muted',text:'Refund records: '+(d.refunds===null?'Unavailable':'Page '+(offset/page.limit+1)+' ('+d.refunds.length+')')}),
      ...(d.refunds||[]).map(x=>node('p',{text:x.id+' · '+cash(x.amountPaise)+' · '+x.status})),
      node('p',{class:'note',text:'Disputes: '+(d.disputes===null?'Unavailable':'Matches in account page '+(offset/page.limit+1)+' ('+d.disputes.length+'). No match does not rule out a dispute.')}),
      ...(d.disputes||[]).map(x=>node('p',{text:x.id+' · '+x.phase+' · '+x.status+' · '+cash(x.amountPaise)+' · deducted '+cash(x.amountDeductedPaise)})),
      div('formrow',...(offset>0?[btn('Previous provider page',()=>work(()=>reviewPage(offset-page.limit)),true)]:[]),...(offset<10000&&(page.refundHasMore||page.disputeHasMore)?[btn('Next provider page',()=>work(()=>reviewPage(offset+page.limit)),true)]:[])));
    };
    details.append(btn('Review Razorpay refunds and disputes',()=>work(()=>reviewPage(0)),true),review);
    details.append(razorpaySettlementPanel(tenantId,r.id));

   }
   if(!['credited','closed'].includes(rp.state))details.append(btn('Refresh Razorpay payment status',()=>work(async()=>{await api('/v1/human/credits/razorpay','POST',{tenantId,id:r.id,action:'refresh'});await load()}),true));
  }
  if(!admin&&r.state==='quoted'&&!r.razorpay&&onlinePayments&&Date.parse(r.quoteExpiresAt)>Date.now()){
   details.append(node('p',{class:'note',text:'Pay the quoted amount through Razorpay secure hosted checkout. Credits are allocated only after captured payment verification.'}),btn('Create Razorpay checkout',()=>work(async()=>{await api('/v1/human/credits/razorpay','POST',{tenantId,id:r.id,action:'create'});await load()})));
  }
  if(!admin&&r.state==='quoted'&&!r.razorpay&&!onlinePayments){
   if(Date.parse(r.quoteExpiresAt)<=Date.now())details.append(node('p',{class:'note',text:'Quote expired. Cancel only if no payment was made. Contact billing support if payment was made.'}));
   else{
    const ref=node('input',{class:'field',type:'text','aria-label':'External payment reference',maxlength:'120'});
    details.append(node('p',{class:'note',text:'Pay only using payment instructions independently agreed with AR3D billing. No online checkout is connected. Enter the payment reference after payment; this does not grant credits.'}),div('formrow',lab('External payment reference',ref),btn('Submit payment reference',()=>work(async()=>{if(!/^[A-Za-z0-9][A-Za-z0-9._:/-]{3,119}$/.test(ref.value.trim()))throw Error('Enter a valid payment reference');await send('submit',{quotedPaise:r.quotedPaise,receiptRef:ref.value.trim()})}))));
   }
  }
  if(admin&&r.state==='submitted'){
   details.append(node('p',{class:'note',text:'Independently match the actual received INR amount and receipt before approving. A client-entered reference alone is not payment evidence.'}),
    btn('Confirm received payment & allocate',()=>{if(confirm('Independently verified receipt '+r.receiptRef+' for '+money(r.quotedPaise)+'? Allocate '+r.requestedSeconds/60+' minutes once?'))return work(()=>send('approve',{quotedPaise:r.quotedPaise,receiptRef:r.receiptRef,confirmReceived:true}))}),
    btn('Reject unverified reference',()=>{const reason=prompt('Reason (minimum 10 characters). Do not reject a received payment without reconciliation.');if(reason!==null&&confirm('Reject this reference? No credit will be granted.'))return work(()=>send('reject',{reason:reason.trim()}))},true));
  }
  if(['requested','quoted'].includes(r.state)&&(!r.razorpay||r.razorpay.state==='closed'))details.append(btn('Cancel unpaid request',()=>{const reason=prompt('Reason for cancellation (minimum 10 characters). Only cancel if no payment was made.');if(reason!==null&&confirm('Confirm no payment was made against this request?'))return work(()=>send('cancel',{reason:reason.trim()}))},true));
  return details;
 }
 async function load(){
  const d=await api(endpoint+'?'+new URLSearchParams({tenantId,offset:String(offset)}));
  if(!card.isConnected)return;
  onlinePayments=d.onlinePayments===true;
  hasMore=d.hasMore;if(pendingRequest&&d.requests.some(r=>r.id===pendingRequest.id))pendingRequest=null;
  if(pendingPackage&&d.requests.some(r=>r.id===pendingPackage.id))pendingPackage=null;
  const active=d.requests.some(r=>['requested','quoted','submitted'].includes(r.state));
  form.hidden=admin||offset!==0||active;packagesBox.hidden=admin||offset!==0||active||!d.packages?.length;
  packagesBox.replaceChildren(...(!packagesBox.hidden?[title('Instant quote packages','h4'),node('p',{class:'muted',text:'Choose an agreed prepaid package. Payment is a separate confirmation; no automatic charge.'}),...d.packages.map(p=>div('card',title(p.name,'h4'),node('p',{text:p.purchasedSeconds/60+' minutes · '+money(p.amountPaise)}),btn('Choose package',()=>work(async()=>{
   if(pendingPackage&&pendingPackage.packageId!==p.id)throw Error('Refresh the previous request before selecting another package');
   if(!pendingPackage){
    if(!confirm('Choose '+p.name+' for '+money(p.amountPaise)+' and '+p.purchasedSeconds/60+' calling minutes? No payment yet.'))return;
    pendingPackage={tenantId,id:crypto.randomUUID(),action:'select',packageId:p.id,amountPaise:p.amountPaise,purchasedSeconds:p.purchasedSeconds};
   }
   await api('/v1/human/credits/packages','POST',pendingPackage);pendingPackage=null;offset=0;await load();
  }),true)))]:[]));
  body.replaceChildren(...d.requests.map(item));
  status.textContent=d.requests.length?d.requests.length+' purchase request(s) on this page.':'No purchase requests yet.';
 }
 card.append(node('p',{class:'muted',text:admin?'Issue an agreed quote, verify externally received payment, and allocate the exact calling minutes. Existing provider funding and calling permissions are unchanged.':'Request a quote and track payment verification from your own wallet. Credits are added only after AR3D confirms the actual payment.'}),status,packagesBox,form,body,div('formrow',refresh,prev,next));main.append(card);work(load);
}
function callCostIntelligence(main,tenantId){
 const panel=div('card',title('Call Cost Intelligence')),result=div('stack');let offset=0,seq=0,records=[];
 const cash=n=>n===null||n===undefined?'Unavailable':'₹'+(n/1000000).toFixed(4);
 const prev=btn('Previous',()=>{offset=Math.max(0,offset-50);load().catch(asError)},true),next=btn('Next',()=>{offset+=50;load().catch(asError)},true),refresh=btn('Refresh costs',()=>load().catch(asError),true);
 function row(x){
  const observed=div('stack');
  function show(y){observed.replaceChildren(node('span',{text:y.providerCdr?y.providerCdr.reportedAmount+' · '+y.providerCdr.billedSeconds+' billed sec · currency unverified':'Not checked'}))}
  show(x);
  if(x.scope==='internal'&&!x.providerCdr)observed.append(btn('Check Plivo CDR',async()=>{
   const b=observed.querySelector('button');if(b)b.disabled=true;
   try{const d=await api('/v1/human/credits/internal-call-cdr?'+new URLSearchParams({tenantId,sessionId:x.id}));Object.assign(x,d.record);render()}
   catch(e){asError(e);if(b)b.disabled=false}
  },true));
  return [formatIst(x.startedAt),x.scope,x.engine,x.status,x.connectedSeconds,x.plannedBilledSeconds,observed,
   cash(x.estimatedMicroInr.plivo),x.sttAudioMs===null?'Unknown':(x.sttAudioMs/1000).toFixed(2),x.sttEstimatedRoundedSeconds??'Unknown',
   cash(x.estimatedMicroInr.stt),x.llmRequests??'Unknown',x.llmInputTokens??'Unknown',x.llmOutputTokens??'Unknown',cash(x.estimatedMicroInr.llmBudget),cash(x.estimatedMicroInr.total)];
 }
 function render(){result.replaceChildren(table(['Started (IST)','Scope','Engine','Status','Connected sec','Planned billed sec','Provider CDR','Plivo estimate','STT audio sec','Rounded STT sec (model)','STT estimate','LLM requests','Input tokens','Output tokens','LLM allowance','Total estimate'],records.map(row)))}
 async function load(){const id=++seq;refresh.disabled=prev.disabled=next.disabled=true;
  try{const d=await api('/v1/human/credits/call-costs?'+new URLSearchParams({tenantId,offset:String(offset)}));if(id!==seq)return;
   records=d.records;render();
   prev.disabled=offset===0;next.disabled=!d.hasMore;
  }catch(e){if(id===seq)result.replaceChildren(node('p',{class:'err',text:'Call costs unavailable. Refresh to retry.'}));throw e}
  finally{if(id===seq)refresh.disabled=false}
 }
 panel.append(node('p',{class:'note',text:'Super Admin only. Internal tests are not customer charges. Estimates use the approved tariff model; older audio lacks per-request rounding, LLM allowance is not an invoice, and missing data is not zero. Raw CDR currency is unverified. No revenue, margin, payment or client debit is inferred.'}),div('formrow',refresh,prev,next),result);
 main.append(panel);load().catch(asError);
}
function productionCostPlanner(main){
 const panel=div('card',title('Production cost planner'));
 const minutes=input('estimateMinutes','number'),audio=input('estimateAudio','number'),numbers=input('estimateNumbers','number'),result=div('stack');
 for(const [el,min,max,val] of [[minutes,1,1000000,1000],[audio,0,100,50],[numbers,1,1000,1]]){
  el.min=String(min);el.max=String(max);el.step='1';el.value=String(val);
 }
 let seq=0;
 const refresh=btn('Calculate production cost',()=>calculate().catch(asError),true);
 async function calculate(){
  const id=++seq;refresh.disabled=true;
  try{
   if(![minutes,audio,numbers].every(x=>x.checkValidity()))throw Error('Enter valid whole-number cost assumptions');
   const d=await api('/v1/human/credits/production-cost-plan?'+new URLSearchParams({minutes:minutes.value,audioPercent:audio.value,numbers:numbers.value}));
   if(id!==seq)return;
   const money=n=>'₹'+(n/d.plan.scale).toFixed(3);
   result.replaceChildren(table(['Variable component','Estimated per minute'],[['Plivo',money(d.perMinute.plivo)],['Sarvam STT',money(d.perMinute.stt)],['Contextual LLM budget',money(d.perMinute.llm)],['Variable total',money(d.variablePerMinute)],['Full-minute STT budget',money(d.conservativePerMinute)]]),
    table(['Monthly cost','Estimated INR'],[['Calling numbers',money(d.fixed.numbers)],['Cloudflare Workers Paid',money(d.fixed.cloudflare)],['Fixed subtotal',money(d.fixedTotal)],['Variable subtotal',money(d.variableTotal)],['Total before tax',money(d.total)]]),
    node('p',{class:'note',text:'Planning only · not verified provider charges or a client credit balance. Assumes billed phone minutes equal entered minutes and the entered percentage is billable STT audio. Excludes taxes, FX changes, rounding, retries and Cloudflare overages. No call limits or wallet changes.'}));
  }catch(e){if(id===seq)result.replaceChildren();throw e}
  finally{if(id===seq)refresh.disabled=false}
 }
 panel.append(node('p',{class:'muted',text:'Approved architecture: Plivo + Saaras v4 + direct-first AR3D interpreter / Sarvam contextual LLM. Internal cost assumptions only.'}),div('formrow',lab('Monthly calling minutes (estimate)',minutes),lab('Billable STT audio %',audio),lab('Rented numbers',numbers),refresh),result);
 main.append(panel);calculate().catch(asError);
}
function creditWalletOperator(main){
 const panel=node('details',{class:'card'},node('summary',{text:'Advanced provider diagnostics & legacy plan history'}));
 const area=div('stack'),provider=div(''),connection=div(''),usage=div(''),total=div(''),clientStatus=div('');
 const company=node('select',{class:'field','aria-label':'Client credit company'});
 const packages=[0,100,200,300,400,500];
 const budget=node('select',{class:'field','aria-label':'Historical planned client credit package',disabled:'disabled'},
  packages.map(n=>node('option',{value:String(n),text:n?String(n)+' credits · ₹'+n+' planned':'No credits · ₹0'})));
 let current=0,opened=false;
 const loadProvider=async()=>{
  const d=await api('/v1/human/credits/provider');
  provider.replaceChildren(node('p',{class:'note',text:validPlivoUsd(d)?
   'Plivo API cash_credits: $'+d.cashCredits+' USD. This API value is a connection diagnostic; the INR balance for calling is pasted separately on the dashboard. '+
   plivoAccountStatus(d.accountType)+' '+(d.checkedAt?'Checked '+formatIst(d.checkedAt):''):
   'Plivo balance unavailable. Check MFA and carrier access, then refresh.'}));
 };
 const loadConnection=async()=>{
  const d=await api('/v1/human/credits/provider-check');
  const messages={
   plivo_auth_id_missing:'Cloudflare Secret PLIVO_AUTH_ID is missing from the running Worker.',
   plivo_auth_token_missing:'Cloudflare Secret PLIVO_AUTH_TOKEN is missing from the running Worker.',
   plivo_auth_id_format_invalid:'PLIVO_AUTH_ID has an invalid format. Re-enter the exact Plivo Auth ID without spaces.',
   plivo_auth_token_format_invalid:'PLIVO_AUTH_TOKEN has an invalid format. Re-enter the Auth Token as a Worker Secret without spaces.',
   plivo_account_unauthorized:'Plivo rejected the account login (401). Check the Auth ID and Auth Token belong to the same Plivo account, then save the Secrets again.',
   plivo_account_forbidden:'Plivo refused this account API request (403). Check API access/account restrictions in Plivo.',
   plivo_account_not_found:'Plivo account not found (404). Confirm the Auth ID belongs to the selected Plivo organization.',
   plivo_account_rate_limited:'Plivo is rate-limiting account access (429). Retry later; do not rotate tokens without a reason.',
   plivo_account_http_error:'Plivo Account API returned an unsuccessful HTTP status. Check Plivo status and Worker logs.',
   plivo_account_timeout:'Plivo Account API timed out. Check network connectivity and retry.',
   plivo_account_network_error:'Cloudflare Worker could not reach the Plivo Account API. Check Worker logs and network.',
   plivo_account_invalid_response:'Plivo Account API returned a response we could not validate. Check the provider status and JSON response shape.',
   plivo_account_identity_mismatch:'Plivo returned a different Auth ID than this Worker. Check the connected organization and Secret pair.'
  };
  const reason=d.reason||'unknown';
  const authStatus=d.credentialsVerified?
   'Plivo API authenticated':
   'Plivo API connection NOT verified · '+(messages[reason]||'Unknown connection issue.');
  const http=d.credentialsVerified?'':d.httpStatus?' · HTTP '+d.httpStatus:'';
  const numberStatus=d.credentialsVerified?
   d.configuredCallerPresent===true?
    'Configured caller ••••1333 found in your Plivo account'+
      (d.callerVerifiedBy==='account_number_detail'?' (individual-number lookup)':' (number list)'):
   d.numberListAvailable?
    'Rented-number list available, but configured caller ownership not confirmed':
    'Rented-number list not available':
   'Number check cannot run until Plivo account authentication succeeds';
  const details=d.credentialsVerified&&d.numberListReason?
   ' · Number-list check: '+d.numberListReason+
    (d.numberListHttpStatus?' (HTTP '+d.numberListHttpStatus+')':''):
   '';
  const safety=' This diagnostic never enables campaigns or overrides calling permissions.';
  connection.replaceChildren(
   node('p',{class:'note',role:'status',text:plivoAccountStatus(d.credentialsVerified?d.accountType:null)}),
   node('p',{class:'note',role:'status',text:authStatus+http+' · '+numberStatus+details+'.'+safety}),
   ...(d.credentialsVerified&&Array.isArray(d.listedNumbers)?d.listedNumbers.map(n=>
    node('p',{class:'muted',text:n.maskedNumber+(n.inIndia?' · India':'')+
     (n.voiceEnabled?' · Voice enabled':' · Voice not independently verified')})):[]
   )
  );
 };
 const loadUsage=async()=>{
  const d=await api('/v1/human/credits/usage-summary');
  const result=d.available?
   'Plivo India outbound voice · '+d.fromDate+' to '+d.toDateExclusive+
   ' (exclusive) · '+d.listedCalls+' calls · '+d.listedBilledSeconds+
   ' billed seconds · '+d.listedAmount+' '+d.currency+
   (d.hasMorePages?' · Partial rows; more provider pages available':'')+
   '. This is the provider account total, not client wallet deductions.':
   'Plivo usage not available. Check credentials and UsageSummary API permission.';
  usage.replaceChildren(node('p',{class:'note',role:'status',text:result}));
 };
 async function reload(){
  if(!company.value)return;
  const [d,sum]=await Promise.all([
   api('/v1/human/credits/tenant?tenantId='+encodeURIComponent(company.value)),
   api('/v1/human/credits/overview')
  ]);
  current=d.plannedInr;
  // Preserve any previously configured legacy plan in the read-only display.
  if(!packages.includes(current))budget.append(node('option',{value:String(current),text:'Existing legacy plan · ₹'+current}));
  budget.value=String(current);
  clientStatus.replaceChildren(node('p',{class:'note',
   text:'This company: ₹'+current+' planned, ₹ balance not spendable. No billing or calling activated.'}));
  total.replaceChildren(node('p',{class:'muted',
   text:'Total planned across '+sum.clientsWithPlan+' clients: ₹'+sum.plannedTotalInr+
    '. Not deducted from Plivo cash_credits.'}));
 }
 async function open(){
  if(opened)return;
  opened=true;
  const d=await api('/v1/human/tenants?limit=100');
  company.replaceChildren(node('option',{value:'',text:'Select a client company'}),
   ...d.tenants.map(t=>node('option',{value:t.id,text:t.display_name+' — '+t.status})));
  await Promise.all([loadProvider(),api('/v1/human/credits/overview').then(x=>
   total.replaceChildren(node('p',{class:'note',text:'Total planned: ₹'+x.plannedTotalInr+
    ' across '+x.clientsWithPlan+' clients (not yet spendable).'})))]);
 }
 company.addEventListener('change',()=>reload().catch(asError));
 area.append(node('p',{class:'muted',
  text:'Legacy plans are read-only history, not calling credits. Use the minute ledger for allocations and recoveries. Provider funding and telecom approval remain separate.'}),
  btn('Refresh Plivo API balance',()=>loadProvider().catch(asError),true),provider,
  btn('Check Plivo API & rented numbers',()=>loadConnection().catch(asError),true),connection,
  btn('View last 7 days Plivo voice usage',()=>loadUsage().catch(asError),true),usage,total,
  div('formrow',lab('Client company',company),lab('Total planned credit (₹)',budget)),
  clientStatus);
 panel.append(area);main.append(panel);
 panel.addEventListener('toggle',()=>{if(panel.open)open().catch(err=>{opened=false;asError(err)})});
 document.addEventListener('client-created',()=>{opened=false;if(panel.open)open().catch(asError)});
}

async function superAdmin(main,chooseCompany){
 const panel=div('card client-directory',title('Client directory'));panel.id='clients-panel';main.append(panel);
 const list=div(''),directorySearch=input('clientDirectorySearch','search','Search company name, slug or email');
 const prev=btn('← Previous companies',async()=>{pageOffset=Math.max(0,pageOffset-100);await refresh();await refreshAccess();populateMemberCompanies()},true);
 const next=btn('Next companies →',async()=>{pageOffset+=100;await refresh();await refreshAccess();populateMemberCompanies()},true);
 const searchButton=btn('Search clients',async()=>{pageOffset=0;await refresh();await refreshAccess();populateMemberCompanies()},true);
 const pagination=div('formrow',prev,next);
 directorySearch.maxLength=80;
 directorySearch.setAttribute('aria-label','Search all clients');
 directorySearch.addEventListener('keydown',e=>{
  if(e.key==='Enter'){e.preventDefault();pageOffset=0;refresh().then(refreshAccess).then(populateMemberCompanies).catch(asError)}
 });
 panel.append(div('formrow',lab('Find any company',directorySearch),searchButton),list,pagination);
 const clientActions=div('card');clientActions.hidden=true;
 panel.insertBefore(clientActions,list);
 function showClient(client){
  const jump=(key,label)=>btn(label,()=>chooseCompany(client,key),true);
  clientActions.replaceChildren(title(client.display_name,'h3'),div('formrow',jump('calling','Calling Setup'),jump('wallet','Minutes & Wallet'),
   ...(['active','trial'].includes(client.status)?[jump('behavior','AI Behavior'),jump('properties','My Properties'),jump('whatsapp','WhatsApp'),jump('company','Company details')]:[])));
  clientActions.hidden=false;clientActions.scrollIntoView({block:'nearest'});
  clientActions.querySelector('button').focus();
 }
 let existing=null,tenantRowsAll=[],pageOffset=0;
 async function refresh(){
  try{
   const query=new URLSearchParams({limit:'100',offset:String(pageOffset),q:directorySearch.value.trim()});
   const d=await api('/v1/human/tenants?'+query);tenantRowsAll=d.tenants;
   const total=Number.isSafeInteger(d.total)?d.total:d.tenants.length;
   const matched=Number.isSafeInteger(d.matched)?d.matched:d.tenants.length;
   prev.disabled=pageOffset===0;next.disabled=pageOffset+d.tenants.length>=matched;pagination.hidden=prev.disabled&&next.disabled;
   list.replaceChildren(
    div('cards',...[
      ['Total clients',total,'users'],
      ['Active clients',Number.isSafeInteger(d.active)?d.active:d.tenants.filter(t=>t.status==='active').length,'phone'],
      ['Client users',Number.isSafeInteger(d.members)?d.members:d.tenants.reduce((n,t)=>n+Number(t.member_count||0),0),'shield']
    ].map(([label,value,symbol])=>div('card metric',div('metric-symbol',icon(symbol)),node('span',{class:'muted',text:label}),node('strong',{text:String(value)})))),
    node('p',{class:'muted',text:'Showing '+d.tenants.length+' of '+matched+
      ' matching companies · page '+(Math.floor(pageOffset/100)+1)}),
    table(['Company','Contact email','Mobile','Status','Client users'],d.tenants.map(t=>[btn(t.display_name,()=>showClient(t),true),t.contact_email||'—',t.contact_mobile||'—',t.status,t.member_count]))
   );
   clientActions.hidden=true;
   if(existing){
    const old=existing.value;
    existing.replaceChildren(node('option',{value:'',text:'New company or automatically match by name'}),
      ...d.tenants.filter(t=>t.status==='trial'||t.status==='active').map(t=>node('option',{value:t.id,text:t.display_name})));
    if(d.tenants.some(t=>t.id===old))existing.value=old;
   }
  }catch(e){asError(e)}
 }
 await refresh();
 const name=input('company','text','Builder company name');
 const email=input('contactEmail','email','client@builder.com');
 const mobile=input('mobile','tel','10-digit Indian mobile');
 const initialCredit=input('initialMinutes','number','0');
 initialCredit.value='0';initialCredit.defaultValue='0';initialCredit.min='0';initialCredit.max='16666666';initialCredit.step='1';
 existing=node('select',{class:'field'},[node('option',{value:'',text:'New company or automatically match by name'}),
  ...tenantRowsAll.filter(t=>t.status==='trial'||t.status==='active').map(t=>node('option',{value:t.id,text:t.display_name}))]);
 existing.addEventListener('change',()=>{const t=tenantRowsAll.find(t=>t.id===existing.value);if(t)name.value=t.display_name});
 const advanced=node('details',{},[node('summary',{text:'Link to an existing company instead'}),lab('Existing company',existing)]);
 const f=node('form',{class:'stack'},[
  div('formrow',lab('Company name',name),lab('Client email',email),lab('Client mobile',mobile)),
  lab('Starting calling minutes (new companies only)',initialCredit),
  advanced,
  node('button',{class:'btn',type:'submit',text:'Create client invitation'})
 ]);
 const inviteResult=div('');
 f.addEventListener('submit',async e=>{
  e.preventDefault();
  const matched=tenantRowsAll.find(t=>t.id===existing.value)||
   tenantRowsAll.find(t=>t.display_name.toLowerCase()===name.value.trim().toLowerCase());
  const action=matched?'Link to existing '+matched.display_name:'Create or link company';
  if(!confirm(action+' and generate a private invitation for '+email.value+'? Initial minutes: '+initialCredit.value+'. Allocation only; no payment or calls enabled. No email or password will be sent automatically.'))return;
  const submit=f.querySelector('button[type=submit]');submit.disabled=true;
  try{
   const body={displayName:name.value,email:email.value,mobile:mobile.value,
    initialMinutes:Number(initialCredit.value||0)};
   if(existing.value)body.tenantId=existing.value;
   const d=await api('/v1/human/client-accounts','POST',body);
   inviteResult.replaceChildren(div('banner',
    node('strong',{text:d.existingTenant?'Existing company linked':'New company created'}),
    node('p',{text:'Initial allocated credits: '+formatSeconds(d.initialAllocatedSeconds)+' (not yet spendable).'}),
    node('p',{text:'Invitation is not sent automatically. Copy this private one-time link and share it only with the intended client. The client chooses their own password.'}),
    node('input',{class:'field',value:d.inviteUrl,readonly:'readonly','aria-label':'Private client invitation link'}),
    btn('Copy private link',async()=>{try{await navigator.clipboard.writeText(d.inviteUrl);notice('Private link copied.')}catch{notice('Select and copy the invitation link above.',true)}},true),
    node('p',{text:'After activation, use the permanent sign-in link with the existing email and password.'}),
    node('input',{class:'field',value:location.origin+'/app',readonly:'readonly','aria-label':'Permanent client sign-in link'})
   ));
   notice('Invitation prepared; client account activates after invitation acceptance.');
   f.reset();await refresh();await refreshAccess();populateMemberCompanies();document.dispatchEvent(new CustomEvent('client-created',{detail:d.id}));
  }catch(err){asError(err)}
  finally{submit.disabled=false}
 });
 panel.insertBefore(node('details',{class:'card'},[node('summary',{text:'Add client'}),f,inviteResult]),panel.children[1]);
 const privacyTenant=input('privacyTenant','text','Company ID');
 const privacyLead=input('privacyLead','text','Customer ID');
 const privacyCase=input('privacyCase','text','Private case UUID');
 const privacyOutput=div('stack');
 const previewErase=btn('Review CRM deletion',async()=>{
  privacyOutput.replaceChildren();
  const companyId=privacyTenant.value.trim(),customerId=privacyLead.value.trim();
  const path='/v1/human/leads/'+encodeURIComponent(customerId);
  const scope='?tenantId='+encodeURIComponent(companyId);
  try{
   const review=await api(path+'/deletion-readiness'+scope);
   const records=Object.entries(review.dependentRecords).filter(([,count])=>count>0);
   privacyOutput.append(node('p',{text:records.map(([name,count])=>name+' '+count).join(' · ')||'No linked records found.'}));
   if(!privacyCase.value)privacyCase.value=crypto.randomUUID();
   const erase=btn('Erase reviewed CRM profile',async()=>{
    if(privacyTenant.value.trim()!==companyId||privacyLead.value.trim()!==customerId){notice('Review the selected customer again.',true);return}
    if(!confirm('I verified the requester and released retention holds for this CRM profile. Permanently erase the reviewed profile and preserve its contact suppression?'))return;
    erase.disabled=true;
    try{
     const receipt=await api(path+'/erase-profile'+scope,'POST',{caseRef:privacyCase.value.trim(),expectedUpdatedAt:review.leadUpdatedAt,
      identityVerified:true,retentionReleased:true,confirm:'ERASE_THIS_CRM_PROFILE'});
     privacyOutput.replaceChildren(node('p',{role:'status',text:'CRM profile erased and re-import blocked. Case '+receipt.caseRef+'. Review external copies separately.'}));
    }catch(e){asError(e);erase.disabled=false}
   },true);
   privacyOutput.append(erase);
  }catch(e){asError(e)}
 },true);
 const recoverErase=btn('Check or resume existing case',async()=>{
  privacyOutput.replaceChildren();
  const path='/v1/human/leads/'+encodeURIComponent(privacyLead.value.trim())+'/erase-profile?tenantId='+encodeURIComponent(privacyTenant.value.trim());
  try{
   const entry=await api(path);
   privacyCase.value=entry.caseRef;
   if(entry.completedAt){privacyOutput.append(node('p',{role:'status',text:'CRM erasure completed '+entry.completedAt+'. Case '+entry.caseRef}));return}
   if(!confirm('Resume this previously approved erasure for case '+entry.caseRef+'?'))return;
   const receipt=await api(path,'POST',{caseRef:entry.caseRef,expectedUpdatedAt:entry.expectedUpdatedAt,identityVerified:true,retentionReleased:true,confirm:'ERASE_THIS_CRM_PROFILE'});
   privacyOutput.append(node('p',{role:'status',text:'CRM erasure completed. Case '+receipt.caseRef}));
  }catch(e){asError(e)}
 },true);
 panel.append(node('details',{class:'card'},[node('summary',{text:'Customer privacy requests'}),
  lab('Company ID',privacyTenant),lab('Customer ID',privacyLead),lab('Private case reference',privacyCase),previewErase,recoverErase,privacyOutput]));
 const inboxRows=div('stack');
 const inbox=node('details',{class:'card'},[node('summary',{text:'नए आवेदन · Client applications / Policy requests'}),inboxRows]);
 panel.append(inbox);
 let cursor=null,loading=false;
 async function loadApplications(append=false){
  if(loading)return;loading=true;
  if(!append)inboxRows.replaceChildren();
  const feedback=node('p',{role:'status',text:'Loading applications…'});inboxRows.append(feedback);
  try{
   const page=await api('/v1/human/client-applications'+(append&&cursor?'?cursor='+encodeURIComponent(cursor):''));
   for(const a of page.applications){
    if(a.kind==='policy'){
     inboxRows.append(div('card',node('strong',{text:'नीति अनुरोध · '+a.purpose}),node('p',{text:a.message}),node('p',{text:a.email}),node('small',{text:a.reference+' · '+formatIst(a.submittedAt)})));
     continue;
    }
    const invite=btn('Prepare invitation',()=>{
     existing.value='';name.value=a.company;email.value=a.email;mobile.value=a.mobile;
     f.closest('details').open=true;name.focus();
    },true);
    inboxRows.append(div('card',node('strong',{text:a.company}),node('p',{text:[a.name,a.city,a.mobile,a.email].join(' · ')}),
     node('p',{text:[a.purpose,a.language,a.brief,formatIst(a.submittedAt)].filter(Boolean).join(' · ')}),node('small',{text:a.reference}),invite));
   }
   cursor=page.cursor;
   feedback.textContent=!append&&!page.applications.length?'No applications yet.':'';
   if(cursor){const more=btn('More applications',()=>{more.remove();loadApplications(true)},true);inboxRows.append(more)}
  }catch{feedback.textContent='Could not load applications.';inboxRows.append(btn('Retry',()=>loadApplications(),true))}
  finally{loading=false}
 }
 inbox.addEventListener('toggle',()=>{if(inbox.open)loadApplications()});
const accessCard=div('card access-card',title('Tenant Access: Suspend / Resume','h3'),
  node('p',{class:'note',text:'Suspending access blocks the company CRM and API keys.'}));
const management=node('details',{class:'card client-directory',id:'client-access'},node('summary',{text:'Manage existing access'}));main.append(management);management.append(accessCard);
const accessSelect=node('select',{class:'field'});
const reason=input('tenantActionReason','text','Required reason, at least 10 characters');
reason.maxLength=240;
const actionForm=node('form',{class:'stack'},[lab('Company',accessSelect),lab('Reason (audited)',reason),
  node('button',{class:'btn secondary',type:'submit',text:'Suspend / Resume Selected Client'})]);
accessCard.append(actionForm);
let tenantRows=[];
async function refreshAccess(){
  const q=new URLSearchParams({q:directorySearch.value.trim(),limit:'100',offset:String(pageOffset)});
  const result=await api('/v1/human/tenants?'+q);
  tenantRows=result.tenants.filter(t=>['trial','active','suspended'].includes(t.status));
  const oldValue=accessSelect.value;
  accessSelect.replaceChildren(...tenantRows.map(t=>node('option',{value:t.id,text:t.display_name+' — '+t.status})));
  if(tenantRows.some(t=>t.id===oldValue))accessSelect.value=oldValue;
}
await refreshAccess();
actionForm.addEventListener('submit',async e=>{e.preventDefault();try{
  const t=tenantRows.find(v=>v.id===accessSelect.value);
  if(!t)throw Error('Select a company first');
  if(reason.value.trim().length<10)throw Error('Provide an audited reason of at least 10 characters');
  const verb=t.status==='suspended'?'resume':'suspend';
  if(!confirm((verb==='suspend'?'Suspend':'Resume')+' access for '+t.display_name+'?'))return;
  const result=await api('/v1/human/tenants/'+t.id+'/'+verb,'POST',{reason:reason.value});
  notice('Client access updated: '+result.status+'.');
  reason.value='';await refresh();await refreshAccess();populateMemberCompanies();
}catch(err){asError(err)}});
await inviteSection(management);
// Super Admin can review and revoke individual access without suspending a whole builder.
const membersPanel=node('details',{class:'card'},node('summary',{text:'Members & unused invitation links'}));
management.append(membersPanel);
const memberCompany=node('select',{class:'field'});
const revokeReason=input('revokeReason','text','Required audit reason (at least 10 characters)');
revokeReason.maxLength=240;
const memberResults=div('');
const memberControls=div('stack',lab('Company',memberCompany),
  lab('Reason for disabling or revoking access',revokeReason),
  btn('Refresh members and invitations',async()=>{try{await loadMembers()}catch(err){asError(err)}},true),
  memberResults);
membersPanel.append(memberControls);
function populateMemberCompanies(){
 const previous=memberCompany.value;
 memberCompany.replaceChildren(node('option',{value:'',text:'Select a company'}),
  ...tenantRows.map(t=>node('option',{value:t.id,text:t.display_name+' — '+t.status})));
 if(tenantRows.some(t=>t.id===previous))memberCompany.value=previous;
}
populateMemberCompanies();
memberCompany.addEventListener('change',()=>{loadMembers().catch(asError)});
async function revokeAccess(path,description){
 if(revokeReason.value.trim().length<10)throw Error('Enter an audit reason of at least 10 characters');
 if(!confirm(description+'? This change is recorded in the audit log.'))return;
 await api(path,'POST',{reason:revokeReason.value.trim()});
 revokeReason.value='';
 notice('Access updated. Existing company data and other client accounts are unchanged.');
 await refresh();await refreshAccess();populateMemberCompanies();await loadMembers();
}
async function loadMembers(){
 const tenantId=memberCompany.value;
 memberResults.replaceChildren();
 if(!tenantId)return;
 const data=await api('/v1/human/tenants/'+tenantId+'/access');
 const members=data.members.map(m=>[m.email,m.role,m.status,m.status==='active'?
   btn('Disable member',async()=>{try{
    await revokeAccess('/v1/human/tenants/'+tenantId+'/members/'+encodeURIComponent(m.id)+'/disable',
      'Disable '+m.email+' for '+data.client.name);
   }catch(err){asError(err)}},true):'—']);
 const invites=data.pendingInvitations.map(i=>[i.email,i.role,new Date(i.expiresAt).toLocaleString(),
   btn('Revoke link',async()=>{try{
    await revokeAccess('/v1/human/tenants/'+tenantId+'/invitations/'+i.id+'/revoke',
      'Revoke pending invitation for '+i.email);
   }catch(err){asError(err)}},true)]);
 memberResults.append(title('Member accounts','h3'),
   node('p',{class:'muted',text:'Disabled members immediately lose access to this company. Re-invite them to restore access. Other company memberships are unaffected.'}),
   table(['Email','Role','Status','Action'],members),
   title('Pending invitations','h3'),
   node('p',{class:'muted',text:'Only unused, unexpired links are shown. Private invitation tokens are never listed.'}),
   table(['Email','Role','Expires','Action'],invites));
}
}
async function inviteSection(main){
 const previous=document.getElementById('invite-card');if(previous)previous.remove();
 const card=div('card invite-card');card.id='invite-card';
 card.append(title('Invite an existing client user','h3'),
  node('p',{class:'muted',text:'Create a private invitation for a company. Search across all companies.'}));
 const select=node('select',{class:'field','aria-label':'Company to invite'}),
  search=input('inviteCompanySearch','search','Find any company by name or email');
 search.maxLength=80;
 async function find(){
  const q=new URLSearchParams({q:search.value.trim(),limit:'100'});
  const result=await api('/v1/human/tenants?'+q);
  const old=select.value;
  select.replaceChildren(node('option',{value:'',text:'Choose company'}),
   ...result.tenants.map(t=>node('option',{value:t.id,text:t.display_name})));
  if(result.tenants.some(t=>t.id===old))select.value=old;
 }
 const email=input('email','email','client@builder.com');
 const role=node('select',{class:'field'},['client_admin','viewer'].map(x=>node('option',{value:x,text:x})));
 const f=node('form',{class:'formrow'},[lab('Company',select),lab('Client email',email),lab('Role',role),
  node('button',{type:'submit',class:'btn',text:'Create invitation'})]);
 f.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!select.value){asError(Error('Choose a company before inviting'));return}
  try{
   const d=await api('/v1/human/invitations','POST',{tenantId:select.value,email:email.value,role:role.value});
   const share=node('input',{class:'field',value:d.inviteUrl,readonly:'readonly',style:'width:100%'});
   card.append(div('banner',node('p',{text:'Share this one-time link securely:'}),share));
   notice('Invitation generated for '+email.value);
  }catch(err){asError(err)}
 });
 const findBtn=btn('Find company',()=>find().catch(asError),true);
 search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();find().catch(asError)}});
 card.append(div('formrow',lab('Search client directory',search),findBtn),f);
 main.append(card);await find().catch(asError);
}
async function adminCompanyChangesPanel(main,tenantId){
 const card=div('card client-directory',title('Client Change Requests','h3'),
  node('p',{class:'note',text:'Clients request corrections here. Update the company profile before marking a change request handled.'}));
 card.id='company-change-inbox';main.append(card);
 const items=div('stack');
 const refreshList=async()=>{
  items.replaceChildren();
  try{
   const d=await api('/v1/human/company-change-requests?tenantId='+encodeURIComponent(tenantId));
   if(!d.requests.length){items.append(node('p',{class:'muted',text:'No company change requests yet.'}));return}
   for(const item of d.requests){
    const host=div('card stack',node('p',{text:item.message}),
      node('p',{class:'muted',text:item.status+' · '+new Date(item.createdAt).toLocaleString()+
        (item.resolutionNote?' · '+item.resolutionNote:'')}));
    if(item.status==='pending'){
     const actions=div('formrow');
     for(const [action,label] of [['handled','Mark handled (after AI update)'],['dismissed','Dismiss request']]){
      const button=btn(label,async()=>{
       if(!confirm(action==='handled'?'Confirm: the approved company information or AI was reviewed and updated separately?':'Dismiss this client request without changing the company AI?'))return;
       button.disabled=true;
       try{
        await api('/v1/human/company-change-requests/'+encodeURIComponent(item.id)+'/resolve','POST',
         {tenantId,status:action});
        notice('Client request '+action+'. Current published AI changes only after a separate Admin publish.');
        await refreshList();
       }catch(e){asError(e);button.disabled=false}
      },action==='dismissed');
      actions.append(button);
     }
     host.append(actions);
    }
    items.append(host);
   }
  }catch(e){items.append(node('p',{class:'err',text:e.message}))}
 };
 card.append(items,btn('Refresh client requests',()=>refreshList().catch(asError),true));
 await refreshList();
}
async function clientCompanySummary(tenantId,content,role,companyName=''){
 const card=div('card',title('Company information'),
  node('p',{class:'note',text:'These company details are view-only. To correct a price, project or location, use Request Changes below.'}));
 content.append(card);
 try{
  const company=await api('/v1/human/company-profile?tenantId='+encodeURIComponent(tenantId));
  const labels=[['companyName','Company name'],['locations','Location'],['projects','Projects and plots'],
   ['propertyTypes','Property types'],['pricing','Approved prices'],['amenities','Amenities'],
   ['contact','Sales contact'],['officeHours','Office hours'],['website','Website'],
   ['about','About the company'],['additionalFacts','Additional details']];
  const rows=labels.map(([key,label])=>[label,company.profile[key]||((key==='companyName')?companyName:'—')])
   .filter(([key,val])=>val&&val!=='—');
  card.append(rows.length?table(['Company information','Provided details'],rows):
   node('p',{class:'muted',text:'Company details have not yet been saved by AR3D.'}));
 }catch(e){card.append(node('p',{class:'err',text:'Company information unavailable. Please contact AR3D.'}))}
 const requestCard=div('card',title('Request Changes','h3'),
  node('p',{class:'muted',text:'Tell AR3D what needs correcting, for example: project, location, plot size or price. AR3D reviews each request before updating the profile.'}));
 content.append(requestCard);
 const history=div('stack');
 async function refresh(){
  const d=await api('/v1/human/company-change-requests?tenantId='+encodeURIComponent(tenantId));
  history.replaceChildren(d.requests.length?
   table(['Requested change','Status','Submitted'],d.requests.map(x=>[x.message,x.status,new Date(x.createdAt).toLocaleDateString()])):
   node('p',{class:'muted',text:'No change requests yet.'}));
 }
 if(role==='client_admin'){
  const message=node('textarea',{class:'field',rows:3,placeholder:'Example: Update our Raipur plot price from 12 lakh to 14 lakh.'});
  message.maxLength=1200;message.minLength=15;
  const form=node('form',{class:'stack'},[
   lab('What should AR3D update?',message),
   node('button',{class:'btn',type:'submit',text:'Send change request'})
  ]);
  form.addEventListener('submit',async e=>{
   e.preventDefault();
   const send=form.querySelector('button[type=submit]');send.disabled=true;
   try{await api('/v1/human/company-change-requests','POST',{tenantId,message:message.value});
    message.value='';notice('Request sent to AR3D.');await refresh()}
   catch(err){asError(err)}finally{send.disabled=false}
  });
  requestCard.append(form);
 }
 requestCard.append(history);try{await refresh()}catch(e){history.append(node('p',{class:'err',text:'Change request history unavailable.'}))}
}
async function clientPanel(main,openView){
 const tenants=state.me.tenants;
 const panel=div('client-workspace'),content=div('client-content');
 const choice=node('select',{class:'field'},tenants.map(t=>
  node('option',{value:t.id,text:t.name+' · '+(t.role==='client_admin'?'Admin':'Viewer')})));
 if(tenants.length>1){
  panel.append(div('company-switch',lab('Company',choice)));
  choice.addEventListener('change',()=>renderClient(choice.value,content));
 }else panel.append(node('p',{class:'company-context',text:tenants[0].name}));
 panel.append(content);main.append(panel);
 content.openView=openView;
 await renderClient(choice.value,content);
}

// Verified tenant overview: only the selected company's server-authorized counts.
function clientDashboardOverview(data,onRefresh){
 const owner=data.role==='client_admin',metrics=data.metrics||{};
 const count=key=>safeCount(metrics[key]);
 const summary=div('card client-summary',
  div('row between',
   div('',title('Company overview'),node('strong',{class:'client-company-name',text:data.tenant.name})),
   div('row',node('span',{class:'badge '+(owner?'positive':'pending'),
     text:owner?'Client Admin · Can manage customers':'Viewer · Read-only'}),
    btn('Refresh overview',onRefresh,true))),
  div('cards client-metrics',
   ...[['Customers',count('leads'),'users'],
       ['Call records',count('calls'),'phone'],
       ['Visit requests',count('siteVisits'),'calendar']].map(([label,value,symbol])=>
      div('card metric',div('metric-heading',div('metric-symbol',icon(symbol)),
       node('span',{class:'muted',text:label})),node('strong',{text:value})))),
  );
 summary.setAttribute('aria-label','Selected company overview');
 return summary;
}
async function renderClient(id,content){
 const version=(content.renderVersion||0)+1;
 content.renderVersion=version;
 content.stopLiveRefresh?.();
 const sidebarWallet=root.querySelector('#client-sidebar-wallet');
 if(sidebarWallet){sidebarWallet.hidden=true;sidebarWallet.replaceChildren();}
 state.clientSetTab=null;
 const roleLabel=root.querySelector('.workspace-role');
 if(roleLabel)roleLabel.textContent='Client workspace';
 // Clear the previous company's visible data before requesting this company.
 content.replaceChildren(node('p',{class:'muted',text:'Loading workspace…'}));
 let d;
 try{d=await api('/v1/human/overview?tenantId='+encodeURIComponent(id))}
 catch(e){
  if(content.isConnected&&content.renderVersion===version)content.replaceChildren(
   node('p',{class:'banner err',role:'alert',text:'Could not load this company.'}),
   btn('Retry',()=>renderClient(id,content),true));
  return;
 }
 if(!content.isConnected||content.renderVersion!==version)return;
 if(roleLabel)roleLabel.textContent=d.role==='client_admin'?'Client Admin':'Client viewer';
 const overview=clientDashboardOverview(d,()=>renderClient(id,content));
 const grid=overview.querySelector('.client-metrics');
 const current=()=>content.isConnected&&content.renderVersion===version;
 const campaignMetric=overviewMetric('Closed call records','Loading…','phone');
 const interestedMetric=overviewMetric('Interested customers','Loading…','spark');
 grid.append(campaignMetric,interestedMetric);
 const reportRefresh=()=>api('/v1/human/operations/report?tenantId='+encodeURIComponent(id)).then(report=>{
  if(!current())return;
  campaignMetric.querySelector('strong').textContent=safeCount(report.allCalling?.totals.closedRecords??report.jobs?.completed);
  interestedMetric.querySelector('strong').textContent=safeCount(report.leadPipeline?.interested);
 }).catch(()=>{if(current()){campaignMetric.querySelector('strong').textContent='Unavailable';interestedMetric.querySelector('strong').textContent='Unavailable'}});
 reportRefresh();
 let creditSnapshot=null,syncCredit=()=>{},refreshCredit=()=>{};
 const snapshotStatus=node('p',{class:'muted',role:'status',text:'Updates automatically'});
 overview.append(snapshotStatus);
 if(d.role==='client_admin'){
  const remaining=node('strong',{class:'sidebar-credit-value',text:'Loading…'});
  const refresh=btn('Refresh balance',()=>refreshCredit(),true);
  let balanceVersion=0;
  const checked=node('p',{class:'muted',text:'Checking balance…'});
  syncCredit=w=>{
   if(!current())return;
   balanceVersion++;creditSnapshot=w;
   content.querySelector('#calling')?.dispatchEvent(new Event('credit-updated'));
   const fmt=v=>Number.isSafeInteger(v)&&v>=0?formatSeconds(v):'Unavailable';
   remaining.textContent=fmt(w?.uncommittedSeconds);
   checked.textContent=w?'Updated '+formatIst(new Date().toISOString()):'Update unavailable';
  };
  async function refreshBalance(){
   if(refresh.disabled)return;
   const seq=++balanceVersion;
   refresh.disabled=true;
   try{
    const w=await api('/v1/human/credits/minute-ledger?tenantId='+encodeURIComponent(id));
    if(current()&&seq===balanceVersion)syncCredit(w);
   }catch{if(current()&&seq===balanceVersion)syncCredit(null);}
   finally{refresh.disabled=false}
  }
  if(sidebarWallet){
   sidebarWallet.replaceChildren(div('sidebar-credit-label',icon('wallet'),node('span',{text:'Available minutes'})),
    remaining,checked,div('sidebar-credit-actions',btn('Wallet',()=>content.openView('wallet',{focus:true,resetScroll:true}),true),refresh));
   sidebarWallet.hidden=false;
  }
  refreshCredit=refreshBalance;
  refreshBalance();
 }
 const sections=Object.fromEntries(['home','customers','agents','calling','results','properties','whatsapp','wallet','company'].map(key=>[
  key,node('section',{class:'workspace-section',id:key,hidden:true})
 ]));
 const loaded=new Set();
 let walletRefresh=null;
 const go=key=>()=>content.openView(key,{focus:true,resetScroll:true});
 const nextStep=div('card',title('Next step'));
 async function homeAction(){
  const action=div('formrow');nextStep.replaceChildren(title('Next step'),action);
  const show=(label,key)=>action.replaceChildren(btn(label,go(key)));
  show(d.role==='client_admin'?'Upload customer file':'View customers','customers');
  try{
   const [list,summary]=await Promise.all([api('/v1/human/campaigns?tenantId='+encodeURIComponent(id)),api('/v1/human/calling/state?tenantId='+encodeURIComponent(id))]);
   const campaign=list.campaigns[0];
   if(!current()||!campaign)return;
   const run=summary.runs.find(r=>r.campaignId===campaign.id);
   if(run?.state==='completed'){
    action.replaceChildren(btn('View call results',()=>openResults(campaign.id)));
   }else action.replaceChildren(btn('Open campaign',()=>{
    state.importCampaign={tenantId:id,id:campaign.id};sections.calling.requestedCampaign=campaign.id;go('calling')();
   }));
   action.append(node('span',{class:'muted',text:campaign.name}));
  }catch{if(current())show('Open calling','calling')}
 }
 function openResults(campaignId){
  sections.results.requestedCampaign=campaignId||'';
  go('results')();
 }
 const renderers={
  home:section=>{section.prepend(nextStep);homeAction();section.addEventListener('workspace-tab-shown',homeAction);nextActionsPanel(id,section)},
  customers:async section=>{
   if(d.role==='client_admin')section.append(manualCustomerPanel(id,content));
   await crmWorkflow(id,section,d.role,content);
  },
  agents:section=>{
   industryAgentPanel(id,section,d.role);
   if(d.role==='client_admin')customBehaviorPanel(id,section,String(d.tenant.name||'').normalize('NFC').trim(),{admin:false});
  },
  calling:section=>{
   const controls=customerCallingPanel(id,section,d.role,content.openView,openResults,()=>creditSnapshot);
   const practice=node('details',{class:'card'},node('summary',{text:'Practice with AI'}));
   section.append(practice);
   practice.addEventListener('toggle',()=>{if(practice.open&&!practice.dataset.loaded){practice.dataset.loaded='true';aiTestingPanel(practice,id,d.role)}});
   if(location.hash==='#ai-test')practice.open=true;
   return controls;
  },
  results:async section=>{
   unifiedCallResultsPanel(id,section,d.role);
   campaignResultsPanel(id,section,d.role);
   const diagnostics=node('details',{class:'card'},node('summary',{text:'Call activity and diagnostics'}));
   section.append(diagnostics);
   diagnostics.addEventListener('toggle',()=>{
    if(!diagnostics.open||diagnostics.dataset.loaded)return;
    diagnostics.dataset.loaded='true';operationsReportPanel(id,diagnostics);
   });
   if(d.role==='client_admin'){
    const reports=node('details',{class:'card'},node('summary',{text:'Export and audit history'}));
    section.append(reports);
    reports.addEventListener('toggle',()=>{
     if(!reports.open||reports.dataset.loaded)return;
     reports.dataset.loaded='true';
     Promise.all([usageAndExport(id,reports,d.role),auditPanel(id,reports)]).catch(asError);
    });
   }
  },
  wallet:section=>{if(d.role==='client_admin'){manualMinuteLedger(section,id,false,syncCredit,fn=>{walletRefresh=fn});creditTopupPanel(section,id,false);recurringSubscriptionsPanel(section,id,false);gstDocumentsPanel(section,id,false);return minuteUsagePanel(section,id,false)}section.append(node('p',{class:'note',text:'Wallet and transaction details require Client Admin access.'}))},
  properties:section=>propertyCatalogPanel(id,section,d.role),
  whatsapp:section=>whatsappFollowupPanel(id,section,d.role),
  company:section=>clientCompanySummary(id,section,d.role,d.tenant.name)
 };
 sections.home.append(overview);
 content.replaceChildren(...Object.values(sections));
 function selectSection(key){
  if(!Object.hasOwn(sections,key))return;
  for(const [name,section] of Object.entries(sections))section.hidden=name!==key;
  const section=sections[key];
  if(loaded.has(key)){section.dispatchEvent(new Event('workspace-tab-shown'));if(key==='wallet')walletRefresh?.();return}
  loaded.add(key);
  Promise.resolve(renderers[key](section)).catch(()=>{
   loaded.delete(key);
   section.replaceChildren(node('p',{class:'banner err',role:'alert',text:'Could not load this section.'}),
    btn('Retry',()=>{section.replaceChildren();selectSection(key)},true));
  });
 }
 state.clientSetTab=selectSection;
 content.openView(state.clientTab||'home');
 const initialRefresh=refreshCredit;
 refreshCredit=()=>walletRefresh&&!sections.wallet.hidden?walletRefresh():initialRefresh();
 content.stopLiveRefresh=foregroundRefresh(overview,15000,async()=>{
  if(!current())return;
  await Promise.all([refreshCredit(),reportRefresh(),api('/v1/human/overview?tenantId='+encodeURIComponent(id)).then(fresh=>{
   if(!current())return;
   if(fresh.role!==d.role){renderClient(id,content);return;}
   const cards=grid.querySelectorAll('.metric strong');
   ['leads','calls','siteVisits'].forEach((key,i)=>{cards[i].textContent=safeCount(fresh.metrics?.[key]);});
   snapshotStatus.textContent='Overview updated '+formatIst(new Date().toISOString());
  }).catch(()=>{if(current()){const cards=grid.querySelectorAll('.metric strong');for(let i=0;i<3;i++)cards[i].textContent='Unavailable';snapshotStatus.textContent='Overview update unavailable';}})]);
 },current);
}

// Browser-only AI preview, with optional explicit auto-save to one CRM customer.
// No calls, telecom records, or consent/DND changes in either mode.
function aiTestingPanel(content,tenantId,role){
 const box=div('card ai-testing',title('7-question AI test (no calls)'),
  node('p',{class:'note',text:'Practice with fictional answers. This is not a live phone call. By default results are not saved. A Client Admin may explicitly enable auto-save for one selected CRM customer; nothing changes consent, DND or call records.'}));
 const language=node('select',{class:'field','aria-label':'AI test language'},
  [['hi','हिंदी'],['en','English']].map(([value,label])=>node('option',{value,text:label})));
 const status=node('p',{class:'banner',role:'status',text:'Choose a language and start the test.'});
 const question=node('p',{class:'ai-test-question',text:'No question started.'});
 const answer=input('aiTestAnswer','text','Enter a fictional answer');
 answer.required=false;answer.maxLength=220;answer.disabled=true;
 answer.setAttribute('aria-label','AI test answer');
 const canSave=role==='client_admin';
 const search=input('aiTestCustomerSearch','search','Search customer by name or mobile');
 search.required=false;search.maxLength=80;
 search.setAttribute('aria-label','Search CRM customer');
 const customer=node('select',{class:'field','aria-label':'Select CRM customer'},
  node('option',{value:'',text:'Select a customer to enable auto-save'}));
 const autoSave=node('input',{type:'checkbox'});
 autoSave.checked=false;
 autoSave.setAttribute('aria-label','Auto-save AI test answers to selected customer CRM');
 const customerNote=node('p',{class:'muted',text:'No customer selected. AI test answers stay in preview.'});
 const lookup=btn('Find CRM customer',async()=>{
  lookup.disabled=true;
  try{
   const args=new URLSearchParams({tenantId,q:search.value.trim(),limit:'50'});
   const data=await api('/v1/human/leads?'+args);
   customer.replaceChildren(node('option',{value:'',text:'Select a customer to enable auto-save'}),
    ...data.leads.map(lead=>node('option',{value:lead.id,
     text:lead.name+' · mobile ending '+String(lead.mobile||'').slice(-4)})));
   autoSave.checked=false;
   customerNote.textContent=data.leads.length+' matching customers shown. Choose one, then explicitly enable auto-save.';
  }catch(err){asError(err)}finally{lookup.disabled=false}
 },true);
 if(canSave){
  customer.addEventListener('change',()=>{autoSave.checked=false;
   customerNote.textContent=customer.value?'Enable auto-save only if these fictional answers should update this customer.':'No customer selected. AI test answers stay in preview.'});
  box.append(div('stack',
   title('Optional CRM auto-save','h3'),
   node('p',{class:'muted',text:'Only the selected customer will be updated after the final answer. Existing notes are retained. No visit is booked; no calls are placed.'}),
   div('formrow',lab('Search customer',search),lookup),
   lab('Customer for this test',customer),
   lab('Automatically save completed test answers to this CRM customer',autoSave),
   customerNote));
 }else box.append(node('p',{class:'note',text:'Viewer access: practice only. CRM auto-save requires a Client Admin account.'}));
 let linked=false,secureContext=null,secureProof=null,selectedName='';
 const preview=div('stack');preview.hidden=true;
 const start=btn('Start AI test',async()=>{
  start.disabled=true;
  try{
   const wantSave=canSave&&autoSave.checked;
   if(wantSave&&!customer.value)throw Error('Select a CRM customer before enabling auto-save');
   const result=wantSave?
    await api('/v1/human/ai-test-crm','POST',{
     action:'start',tenantId,leadId:customer.value,language:language.value
    }):
    await api('/v1/human/voice-preview','POST',{action:'start',language:language.value});
   linked=wantSave;secureContext=result.context||null;secureProof=result.proof||null;
   selectedName=wantSave?result.selectedCustomer:'';
   render(result);
  }catch(err){asError(err)}finally{start.disabled=false}
 });
 const next=btn('Submit test answer',async()=>{
  if(!session||session.status!=='active')return;
  next.disabled=true;
  try{
   const payload={action:'turn',state:session,transcript:answer.value,confidence:1};
   if(linked){payload.context=secureContext;payload.proof=secureProof}
   const result=await api(linked?'/v1/human/ai-test-crm':'/v1/human/voice-preview','POST',payload);
   if(linked){secureContext=result.context||secureContext;secureProof=result.proof||null}
   render(result);
  }catch(err){asError(err)}
  finally{next.disabled=!session||session.status!=='active'}
 });
 next.disabled=true;
 const speak=btn('Speak current question',()=>{
  if(!session||session.status!=='active')return;
  if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))
    return notice('Question audio is unavailable in this browser.',true);
  window.speechSynthesis.cancel();
  const msg=new SpeechSynthesisUtterance(promptText);
  msg.lang=session.language==='hi'?'hi-IN':'en-IN';
  window.speechSynthesis.speak(msg);
 },true);
 speak.disabled=true;
 let session=null,promptText='';
 function render(result){
  session=result.state;promptText=result.prompt||'';
  const active=session.status==='active';
  answer.disabled=!active;next.disabled=!active;speak.disabled=!active;
  language.disabled=active;
  if(canSave){search.disabled=active;customer.disabled=active;autoSave.disabled=active;lookup.disabled=active}
  if(active){
   question.textContent='Question '+(session.index+1)+' of 7 — '+promptText;
   status.textContent=result.action==='repeat'?
    'Please clarify: '+(result.warning||'Answer not recognized'):
    'Demo only · Question '+(session.index+1)+' of 7';
   if(result.action!=='repeat')answer.value='';
   if(result.action!=='repeat')answer.focus();
   preview.hidden=true;
   return;
  }
  question.textContent=session.status==='completed'?'AI test completed — review the recognized answers below.':
   session.status==='opted_out'?'Stop-calling request detected. In a real CRM, staff must verify and record the opt-out.':
    'Response unclear after three attempts. Human review required.';
  status.textContent=session.status==='completed'?
    (result.savedToCrm?
     'Auto-saved to '+selectedName+' in this company CRM. No calls, consent or site visits changed.':
     'Completed: preview only. No CRM saves, calls or site visits.'):
    'Stopped safely: no CRM record, opt-out or consent was modified.';
  if(session.status==='completed'){
   const a=session.answers;
   preview.replaceChildren(title('Test result','h3'),
     table(['Question','Interpreted answer'],[
      ['Property type',a.propertyType],['Location',a.location],['Area',a.area],
      ['Size',a.size],['Budget (INR)',a.budgetMinInr!=null?a.budgetMinInr+' – '+a.budgetInr:a.budgetInr??'—'],
      ['Interest',a.interest],['Visit date',a.visitDate||'Not requested'],['Preferred visit time (IST)',a.visitAt?formatIst(a.visitAt):'Not stated']
     ]),node('p',{class:'muted',text:result.savedToCrm?
       'Auto-save completed for '+selectedName+'. This is simulated qualification, not a verified customer phone call or a confirmed visit.':
       'Preview only. To save these answers, use a new test with explicit CRM auto-save or open Customers / Excel → Details → 7 Fixed Questions.'}));
   preview.hidden=false;
  }else preview.hidden=true;
 }
 answer.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!next.disabled){event.preventDefault();next.click()}
 });
 box.append(div('formrow',lab('Question language',language),start),
  status,question,lab('Test answer',answer),div('formrow',next,speak),preview);
 content.append(box);
}

function manualCustomerPanel(tenantId,content){
 const details=node('details',{class:'card'},node('summary',{text:'Add one customer manually'}));
 const name=input('customerName','text','Full name'),mobile=input('customerMobile','tel','Indian mobile number');
 // Optional: put the typed number straight into a calling campaign.
 const campaign=node('select',{class:'field',name:'customerCampaign','aria-label':'Add to calling campaign'},[
  node('option',{value:'',text:'Only save to CRM'}),node('option',{value:'new',text:'New campaign: Manual numbers'})]);
 const language=node('select',{class:'field',name:'customerCampaignLanguage','aria-label':'Call language for new campaign'},[
  node('option',{value:'hi',text:'Hindi'}),node('option',{value:'en',text:'English'})]);
 const languageField=lab('Call language',language);languageField.hidden=true;
 campaign.addEventListener('change',()=>{languageField.hidden=campaign.value!=='new'});
 let listed=false;
 details.addEventListener('toggle',async()=>{
  if(!details.open||listed)return;listed=true;
  try{
   const {campaigns}=await api('/v1/human/campaigns?tenantId='+encodeURIComponent(tenantId));
   campaign.append(...campaigns.filter(c=>c.status==='draft').map(c=>node('option',{value:c.id,text:'Campaign: '+c.name})));
  }catch{listed=false}
 });
 const submit=node('button',{class:'btn',type:'submit',text:'Add customer'});
 const form=node('form',{class:'formrow'},[lab('Name',name),lab('Mobile',mobile),lab('Add to calling campaign',campaign),languageField,submit]);
 form.addEventListener('submit',async e=>{
  e.preventDefault();submit.disabled=true;
  try{
   const saved=await api('/v1/human/leads','POST',{tenantId,name:name.value,mobile:mobile.value});
   let message='Customer added. Calling clearance still requires review.';
   if(campaign.value){
    let target=campaign.value,label=campaign.selectedOptions[0].text.replace(/^Campaign: /,'');
    if(target==='new'){
     label='Manual numbers '+new Date().toLocaleDateString('en-IN',{day:'2-digit',month:'short',timeZone:'Asia/Kolkata'});
     target=(await api('/v1/human/campaigns','POST',{tenantId,name:label,languageMode:language.value,purpose:'property_information'})).id;
    }
    const added=await api('/v1/human/campaigns/'+encodeURIComponent(target)+'/candidates','POST',{tenantId,leadIds:[saved.id]});
    message=added.inserted?'Customer added to campaign “'+label+'”. AR3D approval is needed before the call.':'Customer saved to CRM, but could not join the campaign (blocked or opted out).';
    if(added.inserted){state.importCampaign={tenantId,id:target};state.clientTab='calling'}
   }
   notice(message);await renderClient(tenantId,content);
  }catch(e){asError(e)}finally{submit.disabled=false}
 });
 details.append(form);return details;
}

// Read-only operational reporting for the selected company only.
// Counts exclude customer PII and cannot trigger any provider/CRM mutation.
// Read-only in-app follow-up/reminder preview; no external message or phone call.
function nextActionsPanel(tenantId,content){
 const card=div('card',title('Next Actions · Follow-ups & Visits','h3'),
  node('p',{class:'muted',text:'Your upcoming follow-ups and site visits in one place. No call or WhatsApp message is sent automatically.'}));
 card.id='client-next-actions';
 const days=node('select',{class:'field','aria-label':'Next actions time window'},[
  ['1','Next 24 hours'],['7','Next 7 days'],['14','Next 14 days'],['30','Next 30 days']
 ].map(([value,text])=>node('option',{value,text})));
 days.value='7';
 const area=div('stack'),reminderDraft=div('stack');
 const reminderChannel=node('select',{class:'field','aria-label':'Reminder channel'},
   [['whatsapp','WhatsApp draft'],['sms','SMS draft']].map(([value,text])=>
    node('option',{value,text})));
 const reminderLanguage=node('select',{class:'field','aria-label':'Reminder language'},
   [['hi','Hindi'],['en','English']].map(([value,text])=>node('option',{value,text})));
 const previewReminder=visit=>btn('Prepare reminder',async()=>{
  try{
   const query=new URLSearchParams({
    tenantId,visitId:visit.visitId,channel:reminderChannel.value,language:reminderLanguage.value
   });
   const d=await api('/v1/human/visit-reminder-preview?'+query);
   if(!card.isConnected)return;
   reminderDraft.replaceChildren(
    node('p',{class:'note',text:'Draft only — not sent. Check customer permission and approved template before using.'}),
    node('pre',{class:'note',text:d.message}),
    btn('Copy draft',async()=>{
     try{await navigator.clipboard.writeText(d.message);notice('Reminder text copied. Nothing was sent.')}
     catch{notice('Select and copy the text above manually.',true)}
    },true)
   );
  }catch(err){
   reminderDraft.replaceChildren(node('p',{class:'banner err',
    text:'Reminder cannot be prepared. Check visit status and Do Not Call.'}));
   asError(err);
  }
 },true);
 const refresh=btn('Refresh next actions',()=>load().catch(asError),true);
 card.append(div('formrow',lab('Show tasks',days),refresh),
  div('formrow',lab('Reminder language',reminderLanguage),lab('Channel',reminderChannel)),
  area,reminderDraft);
 content.append(card);
 let inflight=false;
 async function load(){
  if(inflight||!card.isConnected)return;
  inflight=true;refresh.disabled=true;
  try{
   const query=new URLSearchParams({tenantId,days:days.value});
   const result=await api('/v1/human/next-actions?'+query);
   if(!card.isConnected)return;
   const next=(date)=>new Date(date).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
   const followups=result.followups.map(f=>[f.customer,next(f.dueAt),
     f.status==='do_not_call'?'Do Not Call':'Staff follow-up',f.interestStatus]);
   const visits=result.visits.map(v=>[v.customer,next(v.scheduledAt),
    v.status==='confirmed'?'Confirmed':'Needs confirmation',
    v.status==='confirmed'?previewReminder(v):'Confirm visit first']);
   area.replaceChildren(
    div('row between',title('Follow-ups · '+String(followups.length),'h3'),
     node('span',{class:'muted',text:result.hasMoreFollowups?'First 20 shown':'All due within window'})),
    followups.length?table(['Customer','Due','Action','Interest'],followups):
     node('p',{class:'muted',text:'No follow-ups due in this window.'}),
    div('row between',title('Site visits · '+String(visits.length),'h3'),
     node('span',{class:'muted',text:result.hasMoreVisits?'First 20 shown':'Upcoming visits'})),
    visits.length?table(['Customer','Visit time','Status','Reminder'],visits):
     node('p',{class:'muted',text:'No site visits in this window.'}),
    node('p',{class:'note',text:'Review contact permission before calling or messaging. Automatic callbacks and external reminders are not active.'})
   );
  }catch(err){
   if(card.isConnected)area.replaceChildren(node('p',{class:'banner err',role:'alert',
    text:'Next actions unavailable. No messages or calls were sent.'}));
   throw err;
  }finally{inflight=false;refresh.disabled=false}
 }
 days.addEventListener('change',()=>load().catch(asError));
 content.addEventListener('workspace-tab-shown',()=>load().catch(asError));
 if(!content.hidden)load().catch(asError);
}

function operationsReportPanel(tenantId,content){
 const card=div('card',title('Operations & Security Report'),
  node('p',{class:'muted',text:'Read-only company summary. Failed and unknown calls must be reviewed manually; this page cannot retry a call.'}));
 const view=div('stack'),refresh=btn('Refresh operations report',()=>load().catch(asError),true);
 card.append(refresh,view);
 content.append(card);
 async function load(){
  refresh.disabled=true;
  try{
   const data=await api('/v1/human/operations/report?tenantId='+encodeURIComponent(tenantId));
   if(!card.isConnected)return;
   const jobs=data.jobs,all=data.allCalling,totals=all?.totals;
   const engineLabels={property:'Property survey',school:'School admission',custom:'Custom AI',appointment:'Appointment notices',finance:'Finance notices',banking:'Banking notices',insurance:'Insurance notices'};
   view.replaceChildren(
    node('p',{class:'muted',text:'Updated '+formatIst(data.asOf)}),
    div('chart-grid',
     countChart('Lead pipeline · CRM counts',[['Interested',data.leadPipeline.interested],['Follow-up',data.leadPipeline.followup],['Not interested',data.leadPipeline.not_interested]]),
     countChart('Property survey · legacy job counts',[['Completed',jobs.completed],['Failed',jobs.failed],['Unknown',jobs.unknown],['Queued',jobs.queued],['In flight',jobs.reserved+jobs.submitted]])),
    ...(all?[div('card',title('All calling engines','h3'),
     node('p',{class:'muted',text:all.coverage==='shared_all_engines'?'All supported calling paths in this company. Settled records include unanswered calls; they do not prove successful conversations.':'Dedicated storage: only legacy property records are covered.'}),
     countChart('All calling · recorded workflow states',[['Awaiting review',totals.awaitingApproval],['Queued',totals.queued],['In flight',totals.inFlight],['Unknown',totals.unknown],['Settlement pending',totals.receiptPending+totals.releasePending],['Settled',totals.settled],['Legacy completed',totals.legacyCompleted],['Blocked / closed without call / failed',totals.blocked+totals.closedWithoutCall+totals.failed]]),
     ...Object.entries(all.byEngine).map(([key,v])=>node('p',{class:'muted',text:engineLabels[key]+': '+v.total+' records · '+v.closedRecords+' closed call records · '+v.unknown+' unknown · '+(v.receiptPending+v.releasePending)+' settlement / release pending'})),
     node('p',{class:'muted',text:'Open Custom AI staff follow-ups: '+(all.openCustomFollowups??'not covered')}),
     ...(all.staffHandoffs?[node('p',{class:'muted',text:'Separate staff legs: '+all.staffHandoffs.total+' attempts · '+all.staffHandoffs.settled+' wallet settled · '+all.staffHandoffs.released+' unused released · '+all.staffHandoffs.reviewDue+' awaiting recovery or review. These are not additional customer calls.'})]:[]))]:[]),
    node('section',{class:'chart-panel','aria-label':'Action required'},[
     title('Action required','h3'),
     actionNotice('Follow-ups already due',data.leadPipeline.dueFollowups),
     actionNotice('Unknown provider outcomes requiring manual review',totals?.unknown??jobs.unknown),
     ...(totals?[actionNotice('Receipt or unused reservation awaiting closure',totals.receiptPending+totals.releasePending)]:[]),
     ...(all?.staffHandoffs?[actionNotice('Staff leg recovery or review due',all.staffHandoffs.reviewDue),actionNotice('Staff leg opt-out persistence pending',all.staffHandoffs.optOutPending)]:[])
    ]),
    ...(data.deliveryHealth?[node('p',{role:'status',text:'WhatsApp due: '+data.deliveryHealth.overdueWhatsApp+
      (data.deliveryHealth.oldestDueAt?' · oldest due '+formatIst(data.deliveryHealth.oldestDueAt):'')+
      ' · Open minute holds: '+data.deliveryHealth.openMinuteHolds+
      (data.deliveryHealth.oldestHeldAt?' · oldest hold '+formatIst(data.deliveryHealth.oldestHeldAt):'')})]:[]),
    ...(data.providerReview.needsManualReconciliation?[node('p',{class:'banner err',role:'status',text:data.providerReview.notice})]:[])
   );
  }catch(error){
   if(card.isConnected)view.replaceChildren(node('p',{class:'banner err',role:'alert',
    text:'Operational report unavailable. No calling or CRM action was performed.'}));
   throw error;
  }finally{refresh.disabled=false}
 }
 load().catch(asError);
 content.addEventListener('workspace-tab-shown',()=>{
  if(!card.isConnected)return;
  load().catch(asError);
 });
}

function callAttemptLabel(result){
 const e=result.callEvidence;
 if(result.state==='failed'&&result.errorCode==='credit_reservation_unavailable'&&e?.sessionPresent===false)
  return 'Not dialed · credit reservation failed';
 if(result.state==='queued')return 'Queued · no call sent';
 if(result.state==='blocked')return 'Blocked before dialing';
 if(result.state==='unknown')return 'Outcome uncertain · verification required';
 if(result.state==='completed'||result.outcome==='completed')return 'Questionnaire completed';
 if(e?.signedHangup)return result.outcome==='declined'?'Call ended · consent declined':'Call ended · questionnaire incomplete';
 if(e?.requestAccepted||result.state==='submitted')return 'Accepted by provider · awaiting outcome';
 if(result.outcome==='rejected')return 'Stopped before connection';
 if(result.state==='reserved')return 'Preparing call · outcome not confirmed';
 return result.state==='failed'?'Attempt failed':result.state;
}
function campaignRunProgress(run,jobs){
 const rows=(jobs||[]).filter(j=>j.runId===run?.id);
 if(rows.some(j=>j.state==='unknown'))return 'An attempt needs verification. Open customer answers to see call status.';
 if(rows.some(j=>j.state==='submitted'))return 'Provider accepted a call request. Ringing or answer is not yet confirmed here.';
 if(rows.some(j=>j.state==='reserved'))return 'Preparing a call. Open customer answers for the latest attempt status.';
 if(rows.some(j=>j.state==='queued'))return 'Campaign queued. Calls start in the calling window when eligible.';
 if(rows.some(j=>j.state==='failed'||j.state==='blocked'))return 'Attempts have finished with issues. Open customer answers for the reason.';
 return 'Campaign started. Refresh status to see individual attempts.';
}
function unifiedCallResultsPanel(tenantId,content,role){
 const card=div('card',title('All categories · Calling results','h3'),
  node('p',{class:'muted',text:'One read-only view of verified and recorded call outcomes across Real Estate, School, Appointment, Finance, Banking, Insurance and Custom AI. Full phone numbers, recordings and transcripts are not shown.'}));
 const categoryOptions=[
  ['all','All categories'],['real_estate','Real Estate'],['school','School'],
  ['appointment','Appointment'],['finance','Finance'],['banking','Banking'],
  ['insurance','Insurance'],['custom','Custom AI']
 ];
 const category=node('select',{class:'field','aria-label':'Filter results by category'},
  categoryOptions.map(([value,text])=>node('option',{value,text})));
 const outcome=node('select',{class:'field','aria-label':'Filter results by outcome'},[
  ['all','All outcomes'],['completed','Completed'],['declined','Declined'],
  ['needs_review','Needs review'],['ended','Ended'],['opted_out','Opted out'],
  ['callback_requested','Callback requested'],['transfer_requested','Staff assistance requested'],
  ['announcement_issued','Announcement issued'],['failed','Failed'],['blocked','Blocked'],
  ['unknown','Unknown'],['submitted','Submitted'],['queued','Queued']
 ].map(([value,text])=>node('option',{value,text})));
 const from=input('allResultsFrom','date');from.required=false;
 const to=input('allResultsTo','date');to.required=false;
 const search=input('allResultsSearch','search','Customer name');search.required=false;
 const output=div('stack'),status=node('p',{class:'muted',role:'status',text:'Loading all-category results…'});
 let offset=0,fetching=false,hasMore=false,total=0,loadedRows=[];
 const refreshBtn=btn('Apply filters / Refresh',()=>{offset=0;load().catch(asError)},true);
 const exportBtn=btn('Export filtered results (Excel CSV)',()=>downloadFiltered(),true);
 const previous=btn('Previous results',()=>{offset=Math.max(0,offset-50);load().catch(asError)},true);
 const next=btn('Next results',()=>{offset+=50;load().catch(asError)},true);
 previous.disabled=true;next.disabled=true;exportBtn.disabled=true;
 const query=({format}={})=>{
  const params=new URLSearchParams({tenantId,category:category.value,outcome:outcome.value,offset:String(offset),limit:'50'});
  if(from.value)params.set('from',from.value);
  if(to.value)params.set('to',to.value);
  if(search.value.trim())params.set('q',search.value.trim());
  if(format)params.set('format',format);
  return params;
 };
 function answerCell(result){
  const answers=result.answers||[];
  if(!answers.length&&!result.effects?.length)return '—';
  const details=node('details',{},[node('summary',{text:answers.length?'View '+answers.length+' answers':'View outcome'})]);
  details.addEventListener('toggle',()=>{
   if(!details.open||details.dataset.loaded)return;
   details.dataset.loaded='true';
   if(answers.length)details.append(table(['AI question','Customer answer'],answers.map(a=>[a.question,a.answer])));
   if(result.effects?.length)details.append(node('p',{class:'muted',text:'Outcome: '+result.effects.join(' · ')}));
   if(result.partial)details.append(node('p',{class:'note',text:result.partialReviewed?'Partial answers reviewed':'Partial answers — review required'}));
  });
  return details;
 }
 async function load(){
  if(fetching||!card.isConnected)return;
  fetching=true;refreshBtn.disabled=true;exportBtn.disabled=true;previous.disabled=true;next.disabled=true;
  try{
   const data=await api('/v1/human/calling/all-results?'+query());
   if(!card.isConnected)return;
   total=data.total||0;hasMore=!!data.hasMore;loadedRows=data.results||[];
   const selectedCategory=category.value;
   category.replaceChildren(...categoryOptions.map(([value,text])=>node('option',{value,text})),
    ...(data.categories||[]).map(item=>node('option',{value:item.key,text:item.label})));
   category.value=[...category.options].some(option=>option.value===selectedCategory)?selectedCategory:'all';
   const label=(value)=>String(value||'—').replaceAll('_',' ');
   status.textContent=(total?'Showing '+(offset+1)+'–'+(offset+loadedRows.length)+' of '+total+' results':'No calls match these filters')+
    (data.capped?' · Latest bounded result window; narrow the date/category filter for older records':'');
   output.replaceChildren(
    node('p',{class:'muted',text:data.notice||'Verified call results. No call was started or changed.'}),
    table(['Customer','Number','Category','AI agent','Outcome','Connected','Billed','Call date (IST)','Answers'],loadedRows.map(r=>[
     r.name,r.destinationLast4?'••••'+r.destinationLast4:'Unavailable',r.category,r.agentName,
     label(r.outcome||r.state),Number.isSafeInteger(r.connectedSeconds)?r.connectedSeconds+' sec':'—',
     Number.isSafeInteger(r.chargedSeconds)?r.chargedSeconds+' sec':'—',r.createdAt?formatIst(r.createdAt):'—',answerCell(r)
    ]))
   );
   previous.disabled=offset===0;next.disabled=!hasMore;
   exportBtn.disabled=!total;
  }catch(error){
   if(card.isConnected){status.textContent='All-category results are unavailable. No calling or CRM data was changed.';output.replaceChildren(node('p',{class:'banner err',role:'alert',text:'Refresh to retry.'}))}
   throw error;
  }finally{fetching=false;refreshBtn.disabled=false}
 }
 async function downloadFiltered(){
  if(exportBtn.disabled)return;
  exportBtn.disabled=true;
  try{
   const response=await fetch('/v1/human/calling/all-results?'+query({format:'csv'}),{credentials:'same-origin',headers:{Accept:'text/csv'}});
   if(!response.ok){let message='Export unavailable';try{message=(await response.json()).error||message}catch{}throw Error(message)}
   const blob=await response.blob(),href=URL.createObjectURL(blob);
   const anchor=node('a',{href,download:'ar3d-all-category-call-results.csv'});document.body.append(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(href);
   const count=response.headers.get('X-AR3D-Export-Count')||'0';
   const capped=response.headers.get('X-AR3D-Export-Truncated')==='true';
   notice('Exported '+count+' matching call results to an Excel-compatible CSV file.'+(capped?' Narrow the filters to export older records.':''));
  }catch(error){asError(error)}finally{exportBtn.disabled=!total}
 }
 card.append(div('formrow',lab('Category',category),lab('Outcome',outcome)),
  div('formrow',lab('From date',from),lab('To date',to),lab('Customer name',search),refreshBtn));
 if(role==='client_admin'||role==='super_admin')card.append(div('formrow',exportBtn));
 card.append(status,output,div('formrow',previous,next));
 content.append(card);
 content.addEventListener('workspace-tab-shown',()=>load().catch(asError));
 if(!content.hidden)load().catch(asError);
}

function campaignResultsPanel(tenantId,content,role){
 const card=div('card',title('Campaign results & customer answers')),output=div('stack');
 const answer=div('answer-sheet');answer.hidden=true;
 const chargeInfo=div('');
 card.id='client-reports';
 content.append(card);
 const campaign=node('select',{class:'field','aria-label':'Filter results by campaign'});
 let offset=0,fetching=false,loaded=false,page=[];
 const exportBtn=btn('Export this page (CSV)',()=>downloadReportCsv('ar3d-campaign-results-'+offset+'.csv',['Customer','Target last 4','Campaign','State','Outcome','Reason','Call status','Connected seconds','Updated IST','Partial','Reviewed','Saved to CRM','Property type','Location','Area','Size','Budget minimum INR','Budget maximum INR','Interest','Visit date','Visit time (IST)'],page.map(r=>[r.name,r.destinationLast4,r.campaign,r.state,r.outcome,r.errorCode,callAttemptLabel(r),r.durationSeconds,formatIst(r.updatedAt),r.partial,r.partialReviewed,r.savedToLead,r.answers?.propertyType,r.answers?.location,r.answers?.area,r.answers?.size,r.answers?.budgetMinInr,r.answers?.budgetInr,r.answers?.interest,r.answers?.visitDate,r.answers?.visitAt?formatIst(r.answers.visitAt):null])),true);
 exportBtn.disabled=true;
 const back=btn('Previous results',()=>{offset=Math.max(0,offset-50);refresh().catch(asError)},true);
 const next=btn('Next results',()=>{offset+=50;refresh().catch(asError)},true);
 const refreshBtn=btn('Refresh customer answers',()=>refresh().catch(asError),true);
 back.disabled=true;next.disabled=true;
 function answerBudget(amount){return amount==null?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(amount)}
 function attemptDetails(r){
  const e=r.callEvidence,parts=[];
  const duration=e?.durationSeconds??r.durationSeconds;
  if(r.reservedAt)parts.push('Attempt: '+formatIst(r.reservedAt));
  else if(r.createdAt)parts.push('Queued: '+formatIst(r.createdAt));
  if(e){
   parts.push(e.requestAccepted?'Plivo accepted the request':'No accepted Plivo request recorded');
   parts.push(e.signedHangup?'Call-end confirmation received':'No signed call-end confirmation');
   parts.push(e.audioReceived?'Answer audio received by the app':'No answer audio recorded in the app');
  }
  if(Number.isSafeInteger(duration)&&duration>=0)parts.push('Reported duration: '+duration+' seconds');
  if(r.cdrVerifiedAt){
   parts.push('Verified provider bill: '+r.providerBilledSeconds+' seconds · '+formatIst(r.cdrVerifiedAt));
   if(e?.reservationState==='settled'){
    parts.push(e.chargedSeconds===r.providerBilledSeconds?'Wallet matches the provider bill':'Wallet mismatch — review before billing');
   }else parts.push('Wallet settlement pending review');
  }
  if(r.errorCode)parts.push('Reason: '+r.errorCode);
  parts.push('Call reference: '+r.id);
  const details=node('details',{},[node('summary',{text:'View call details'}),...parts.map(text=>node('p',{class:'muted',text}))]);
  if(e)details.append(node('p',{class:'muted',text:'This flow does not save an audio playback file in the client panel.'}));
  if(role==='super_admin'&&r.state==='failed'&&r.errorCode==='credit_reservation_unavailable'&&e?.sessionPresent===false&&e?.reservationState==='held'){
   const release=btn('Return unused held minutes',async()=>{
    if(release.disabled)return;
    release.disabled=true;
    try{
     await api('/v1/human/calling/release-unused-reservation','POST',{tenantId,jobId:r.id});
     notice('Unused held minutes returned. The call was not retried.');
     await refresh();
    }catch(error){asError(error);release.disabled=false}
   },true);
   details.append(node('p',{class:'note',text:'This failed before a calling session was created. Return its unused reservation after the server verifies the attempt.'}),release);
  }
  return details;
 }
 function creditStatus(r){
  const e=r.callEvidence;
  if(e?.reservationState==='released')return 'Unused reservation returned';
  if(e?.reservationState==='held')return 'On hold: '+formatSeconds(e.reservedSeconds);
  if(e?.reservationState==='settled')return 'Charged: '+formatSeconds(e.chargedSeconds);
  return '—';
 }
 async function refresh(){
  if(fetching)return;
  fetching=true;refreshBtn.disabled=true;campaign.disabled=true;back.disabled=true;next.disabled=true;exportBtn.disabled=true;page=[];
  try{
   if(!loaded||content.requestedCampaign!==undefined){
    const prior=campaign.value;
    const {campaigns}=role==='super_admin'?{campaigns:[]}:await api('/v1/human/campaigns?tenantId='+encodeURIComponent(tenantId));
    if(!card.isConnected)return;
    campaign.replaceChildren(node('option',{value:'',text:'All campaigns'}),...campaigns.map(c=>node('option',{value:c.id,text:c.name})));
    campaign.value=content.requestedCampaign??prior;
    if(campaign.selectedIndex<0)campaign.value='';
    if(content.requestedCampaign!==undefined)offset=0;
    delete content.requestedCampaign;
    loaded=true;
   }
   const query=new URLSearchParams({tenantId,offset:String(offset)});
   if(campaign.value)query.set('campaignId',campaign.value);
   const {results,total}=await api('/v1/human/calling/results?'+query);
   if(!card.isConnected)return;
   page=results;exportBtn.disabled=!page.length;
   answer.hidden=true;
   output.replaceChildren(
    node('p',{class:'muted',text:total?(offset+1)+'–'+(offset+results.length)+' of '+total+' customers':'Campaign call attempts will appear here.'}),
    table(['Customer','Number','Campaign','Call status','Details','CRM','Answers','Calling credits'],results.map(r=>[
     r.name,r.destinationLast4?'••••'+r.destinationLast4+(r.destinationSource==='queued_lead'?' (queued)':''):'Unavailable',r.campaign,callAttemptLabel(r),attemptDetails(r),
     r.answers?(r.partial?(r.partialReviewed?'Partial · reviewed':'Partial · review needed'):r.savedToLead?'Saved to lead':'Lead needs review'):'—',
     r.answers?btn(r.partial?'View partial answers':'View answers',()=>showAnswers(r),true):'—',
     role==='client_admin'&&['completed','failed'].includes(r.state)?
      div('stack',node('span',{text:creditStatus(r)}),btn('Check credits',()=>checkCharge(r),true)):creditStatus(r)
    ]))
   );
   back.disabled=offset===0;next.disabled=offset+results.length>=total;
  }finally{fetching=false;refreshBtn.disabled=false;campaign.disabled=role==='super_admin'}
  if(content.requestedCampaign!==undefined)await refresh();
 }
 async function checkCharge(result){
  try{
   const query=new URLSearchParams({tenantId,jobId:result.id});
   const bill=await api('/v1/human/plivo-cdr?'+query);
   const nodeText=bill.settlementStatus==='settled'?'Charged: '+formatSeconds(bill.chargedSeconds)+(bill.reversedSeconds?' · returned '+formatSeconds(bill.reversedSeconds):''):
    bill.settlementStatus==='released'?'Reservation released; no minutes charged.':
    bill.settlementStatus==='held'?'Reserved: '+formatSeconds(bill.reservedSeconds)+' · awaiting settlement.':
    'No calling credit transaction recorded for this attempt.';
   chargeInfo.replaceChildren(node('p',{class:'note',text:nodeText}));
  }catch(err){chargeInfo.replaceChildren(node('p',{class:'note',
   text:'Call credit history is unavailable. Refresh to retry.'}));asError(err)}
 }
 function showAnswers(result){
  const trigger=document.activeElement,q=result.answers;
  const fields=[
   ['Property type',q.propertyType],['City or location',q.location],['Area',q.area],['Property size',q.size],
   ['Budget',q.budgetMinInr!=null?answerBudget(q.budgetMinInr)+' – '+answerBudget(q.budgetInr):answerBudget(q.budgetInr)],['Interest',({interested:'Interested',later:'Follow up later',not_interested:'Not interested'})[q.interest]],
   ['Preferred visit date',q.visitDate],['Preferred visit time (IST)',q.visitAt?formatIst(q.visitAt):null]
  ];
  answer.replaceChildren(div('row between',title(result.name+(result.partial?' — partial call answers':' — call answers'),'h3'),
   btn('Close answers',()=>{answer.hidden=true;trigger?.focus()},true)),
   ...(result.partial?[node('p',{class:'note',text:result.partialReviewed?'Partial answers reviewed. Existing customer data was preserved.':'Incomplete conversation. Review accepted answers before filling blank CRM fields.'}),...(role==='client_admin'&&!result.partialReviewed? [btn('Review & fill blank CRM fields',async()=>{if(!confirm('Save this partial result to the customer notes and fill only blank location, size and budget fields? Existing values, consent and visits will not change.'))return;try{await api('/v1/human/calling/review-partial','POST',{tenantId,jobId:result.id,expectedUpdatedAt:result.leadUpdatedAt});notice('Partial result reviewed.');await refresh()}catch(e){asError(e)}},true)]:[])]:[]),
   node('dl',{class:'answer-fields'},
   fields.map(([label,value])=>div('',node('dt',{text:label}),node('dd',{text:value||'—'})))));
  answer.hidden=false;
  answer.tabIndex=-1;
  answer.focus();
 }
 campaign.addEventListener('change',()=>{offset=0;refresh().catch(asError)});
 card.append(div('formrow',lab('Campaign',campaign),refreshBtn,...(role==='client_admin'?[exportBtn]:[])),chargeInfo,answer,output,div('formrow',back,next));
 content.addEventListener('workspace-tab-shown',()=>refresh().catch(asError));
 if(!content.hidden)refresh().catch(asError);
}

async function customerCallingPanel(tenantId,content,role,openView,openResults,readCredit){
 const card=div('card',title('Campaign controls'));
 const pick=node('select',{class:'field','aria-label':'Calling campaign'});
 const status=node('p',{class:'note',role:'status',text:'Loading calling status…'});
 const summary=div('campaign-info');
 let snapshot=null,busy=false;
 const start=btn('Start calling',()=>changeRun('start'));
 const pause=btn('Pause campaign',()=>changeRun('pause'),true);
 const refreshBtn=btn('Refresh status',()=>refresh().catch(asError),true);
 const options=div('formrow',lab('Campaign',pick),refreshBtn);
 const actions=div('formrow',btn('Import customers',()=>openView('customers',{resetScroll:true}),true),
  btn('View customer answers',()=>openResults(pick.value),true),
  btn('Choose campaign properties',()=>openView('properties',{resetScroll:true}),true));
 if(role==='client_admin')actions.prepend(start,pause);
 card.append(status,options,summary,actions);content.append(card);
 async function changeRun(action){
  if(busy||!pick.value)return;
  if(action==='start'&&!confirm('Call the approved customers in this campaign? This uses calling credits.'))return;
  const campaignId=pick.value;
  busy=true;render();
  try{
   const res=await api('/v1/human/calling/runs','POST',{tenantId,campaignId,action});
   notice(action==='pause'?'Campaign paused. A call already with Plivo may finish.':'Campaign '+res.state+'.');
   await refresh();
  }catch(e){asError(e)}finally{busy=false;render()}
 }
 function render(){
  const campaign=snapshot?.campaigns.find(c=>c.id===pick.value);
  const run=snapshot?.data.runs.find(r=>r.campaignId===campaign?.id);
  const policy=snapshot?.data.policy;
  const policyReady=policy?.enabled&&Date.parse(policy.expiresAt)>Date.now();
  const consentBlocked=snapshot?.data.consentMode==='client_declared';
  const ready=snapshot?.data.configuration.ready&&policyReady&&snapshot?.data.credits?.ready===true;
  const languageOK=campaign&&['hi','en'].includes(campaign.languageMode);
  pick.disabled=busy||!snapshot?.campaigns.length;
  refreshBtn.disabled=busy;
  start.disabled=busy||!ready||!languageOK||consentBlocked||['running','completed'].includes(run?.state);
  pause.disabled=busy||run?.state!=='running';
  start.querySelector('span').textContent=run?.state==='paused'?'Resume calling':'Start calling';
  if(!snapshot)return;
  // Keep provider onboarding and consent paperwork in the AR3D operator view.
  // Ordinary clients only need to prepare a list, start when enabled and see results.
  const creditMessage={
   insufficient_credits:'Not enough calling credits. Ask AR3D to allocate more minutes.',
   provider_balance_required:'Ask the Super Admin to sync both provider balances on Dashboard.',
   provider_balance_exhausted:'Provider balance cannot cover another billing pulse. Recharge the provider and sync its current balance.',
   funding_disabled:'Calling is paused by the Super Admin.'
  }[snapshot.data.credits?.reason];
  status.textContent=consentBlocked?'This company uses a retired client-declared consent mode. Ask AR3D to switch it to reviewed consent and verify each recipient before calling.':creditMessage||(!snapshot.data.configuration.ready?
   'AI calling is being prepared by AR3D. You can import your customer list now.':
   !policyReady?'AI calling for this company is waiting for AR3D activation.':
   !snapshot.data.credits?.ready?'Company calling setup is incomplete. Ask the Super Admin to check Calling Setup.':
   !campaign?'Import customers and prepare a campaign.':!languageOK?'Prepare a Hindi or English campaign.':run?.state==='completed'?'Campaign finished. View customer answers.':run?.state==='running'?campaignRunProgress(run,snapshot.data.jobs):'Calls run while you have calling minutes · 09:00–20:00 India time');
  if(run?.state==='completed'&&Number.isInteger(run.totalAttempts)){
   status.textContent='Campaign finished · '+run.totalAttempts+' attempts · '+run.completedAttempts+' completed · '+run.stoppedBeforeDial+' stopped before dialing. View call results for each customer.';
  }
  status.className='note '+(ready&&!consentBlocked?'ready-note':'');
  summary.replaceChildren(campaign?div('between row',
   node('strong',{text:campaign.name}),
   node('span',{class:'badge '+(run?.state==='completed'||run?.state==='running'?'positive':'pending'),text:run?.state||'draft'}),
   node('span',{class:'muted',text:languageOK?(campaign.languageMode==='hi'?'Hindi':'English'):'Use a Hindi or English campaign for the phone flow.'})
  ):node('p',{class:'muted',text:'Import a customer file to prepare your first campaign.'}));
  if(snapshot.data.credits){
   const wallet=readCredit(),left=wallet?.uncommittedSeconds??snapshot.data.credits.availableSeconds;
   const callable=wallet?.spendableSeconds;
   const balance='Minutes left: '+formatSeconds(left);
   const reserve=snapshot.data.credits.requiredSeconds;
   summary.append(node('p',{class:'muted',text:balance+
    (Number.isSafeInteger(callable)&&callable!==left?' · Available for calling now: '+formatSeconds(callable):'')+
    (Number.isSafeInteger(reserve)?' · Minimum for one call: '+formatSeconds(reserve):'')}));
  }
 }
 async function refresh(){
  refreshBtn.disabled=true;
  try{
   const [data,list]=await Promise.all([api('/v1/human/calling/state?tenantId='+tenantId),api('/v1/human/campaigns?tenantId='+tenantId)]);
   const prior=content.requestedCampaign||pick.value||(state.importCampaign?.tenantId===tenantId?state.importCampaign.id:'');
   delete content.requestedCampaign;
   snapshot={data,campaigns:list.campaigns};
   pick.replaceChildren(...snapshot.campaigns.map(c=>node('option',{value:c.id,text:c.name})));
   if(prior&&snapshot.campaigns.some(c=>c.id===prior))pick.value=prior;
  }finally{render()}
 }
 pick.addEventListener('change',render);
 content.addEventListener('credit-updated',render);
 content.addEventListener('workspace-tab-shown',()=>refresh().catch(asError));
 render();await refresh();
}

// Go-live truth is separate from the successful deployment of a CRM/phone
// prototype. This view never sends credentials and cannot activate calling.
function launchReadinessPanel(main){
 const card=div('card',title('Plivo Go-Live Readiness')),
  status=node('p',{class:'note',role:'status',
   text:'Checking the Plivo setup and independent production requirements…'}),
  details=div('stack'),refreshButton=btn('Refresh go-live checks',()=>refresh().catch(asError),true);
 card.append(node('p',{class:'muted',text:'Read-only. Does not contact Plivo, place any call, authorize customers or change configuration.'}),
  status,refreshButton,details);
 main.append(card);
 async function refresh(){
  refreshButton.disabled=true;
  try{
   const data=await api('/v1/human/launch-readiness');
   if(!card.isConnected)return;
   status.textContent=data.canClaimProductionReady?
    'Production go-live verified.':'Not yet production-ready. Plivo KYC alone is not the remaining step.';
   const engineering=table(['Required engineering / privacy gate','Readiness'],
    data.engineering.map(x=>
     [x.label,x.ready?'Verified':'Not implemented / signed off']));
   const packs=Array.isArray(data.audioPacks)?data.audioPacks:[];
   const audio=table(['Private R2 internal test voice pack','Object metadata check'],
    packs.map(p=>[
     (p.language==='hi'?'Hindi':'English')+' — internal pilot',
     String(p.requiredReady)+'/'+String(p.requiredTotal)+' required MP3 ready; repeat.mp3: '+
      String(p.optionalRepeat)+'; '+(p.ready?'All required objects ready':'Incomplete or unverified')+
      (p.missing?.length?'; missing: '+p.missing.join(', '):'')+
      (p.invalid?.length?'; invalid size: '+p.invalid.join(', '):'')+
      (p.unavailable?.length?'; metadata unavailable: '+p.unavailable.join(', '):'')
    ]));
   const external=table(['Provider / operator gate','Verification'],data.external.map(x=>[x.label,x.verified?'Verified':'Independent verification required']));
   const setup=table(['Plivo and Worker configuration','Configuration only'],data.environment.map(x=>[x.label,x.configured?'Present':'Missing / disabled']));
   const steps=Array.isArray(data.setupActions)?data.setupActions:[];
   const nextSteps=table(['Who','One-time Production setup','Status'],
    steps.map(x=>[
     x.owner,x.label+' — '+x.note,
     x.ready?'Configured / verify independently':(x.owner==='Plivo/provider'||x.owner==='Provider/operator'?'Provider confirmation needed':'Manual step pending')
    ]));
   details.replaceChildren(
    title('Next steps before the first authorized Production call','h3'),nextSteps,
    node('p',{class:'muted',text:'Current build: fixed-question Smart Voice Q&A plus bounded Custom AI streaming with reviewed knowledge, separately funded semantic FAQ selection and deterministic consent/opt-out controls. Unrestricted free-form answer generation and live staff transfer are not implemented. A configured binding or passing CI does not prove carrier approval, live audio quality, merchant settlement or statutory GST issuance.'}),
    title('Internal pilot audio (R2, read-only)','h3'),audio,
    node('p',{class:'muted',text:'Checks private R2 object presence and size, not pronunciation, sound quality or phone readiness. Customer campaign voice packs use separate tenant folders.'}),
    title('Engineering and operator sign-off still required','h3'),engineering,
    node('details',{class:'card'},[
     node('summary',{text:'Provider approvals and internal pilot'}),
     external,
     node('p',{class:'muted',text:'Only the provider/operator can verify Indian KYC, traffic category, consent, caller ID and completed pilot.'})
    ]),
    node('details',{class:'card'},[
     node('summary',{text:'Configured environment (names only, no credential values)'}),
     setup
    ])
   );
  }catch(error){
   if(card.isConnected)status.textContent='Readiness unavailable. No calling action occurred. A current MFA Super Admin session is required.';
   throw error;
  }finally{refreshButton.disabled=false}
 }
 refresh().catch(()=>{});
}

// Platform-wide calling capacity: match it to the Plivo concurrency and Sarvam plan.
function callingCapacityPanel(main){
 const card=div('card',title('Calling capacity'));
 const maxAll=input('capacityMax','number');maxAll.min='1';maxAll.max='2000';
 const maxCompany=input('capacityPerCompany','number');maxCompany.min='1';maxCompany.max='500';
 const info=node('p',{class:'muted',role:'status',text:'Loading…'});
 const save=node('button',{class:'btn',type:'submit',text:'Save capacity'});
 const form=node('form',{class:'stack'},[
  node('p',{class:'muted',text:'Calls at once across all companies. Keep it at or below your Plivo concurrency and about one call per 6 Sarvam requests/minute (Pay-as-you-go ≈ 8, Pro ≈ 15, Growth ≈ 600). Companies share it fairly.'}),
  div('formrow',lab('Calls at once, all companies (1–2000)',maxAll),lab('Calls at once, one company (1–500)',maxCompany),save),info]);
 card.append(form);main.append(card);
 const show=d=>{maxAll.value=String(d.maxConcurrent);maxCompany.value=String(d.maxPerCompany);
  info.textContent='Occupied calling slots: '+(d.occupiedSlots??d.liveCalls??'—')+' / '+d.maxConcurrent+' · Reserved/submitted: '+(d.liveCalls??'—')+' · Uncertain: '+(d.unknownCalls??'—')+(d.sarvamPausedUntil?' · New calls paused until '+formatIst(d.sarvamPausedUntil)+' (Sarvam rate limit)':'')+(d.saved?' · Saved '+formatIst(d.updatedAt):' · Default, not saved yet')};
 form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;
  try{show(await api('/v1/human/calling/capacity','POST',{maxConcurrent:Number(maxAll.value),maxPerCompany:Number(maxCompany.value)}));notice('Calling capacity saved.')}
  catch(err){asError(err)}finally{save.disabled=false}});
 api('/v1/human/calling/capacity').then(show).catch(()=>{info.textContent='Capacity unavailable. Sign in again with current two-factor authentication.'});
}
function callingEmergencyPausePanel(main){
 const card=div('card',title('Emergency calling pause'));
 const status=node('p',{class:'muted',role:'status',text:'Loading dispatch interlock…'});
 const reason=input('dispatchPauseReason','text','Incident or review reference (no personal data)');
 reason.minLength=10;reason.maxLength=160;reason.required=true;
 const toggle=node('button',{class:'btn',type:'submit',text:'Pause new campaign calls'});toggle.disabled=true;
 const form=node('form',{class:'stack'},[lab('Reason for dispatch pause or resume',reason),toggle]);
 card.append(node('p',{class:'note',text:'Stops NEW customer campaign calls across all companies. Already accepted calls may finish; hangup, opt-out and billing reconciliation continue. Resume does not grant credits or consent.'}),status,form);main.append(card);
 let current=null,busy=false;
 const show=d=>{current=d;status.textContent=d.paused?'New campaign calls paused globally · '+d.reason:'No operator pause. All funding, provider and consent checks still apply.';
  toggle.textContent=d.paused?'Resume new campaign calls':'Pause new campaign calls';toggle.disabled=busy;};
 async function refresh(){try{show(await api('/v1/human/calling/emergency-pause'))}catch{current=null;status.textContent='Dispatch pause status unavailable. Current Super Admin MFA required.';toggle.disabled=true}}
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!current||reason.value.trim().length<10)return;
  const pause=!current.paused;
  if(!confirm(pause?'Pause all NEW customer campaign calls? Existing accepted calls may finish.':'Remove the operator pause? Eligible funded, approved campaigns may resume.'))return;
  busy=true;toggle.disabled=true;
  try{show(await api('/v1/human/calling/emergency-pause','POST',{paused:pause,expectedRevision:current.revision,reason:reason.value.trim()}));reason.value='';notice(pause?'New campaign calls paused.':'Operator pause removed.')}
  catch(err){asError(err);await refresh()}finally{busy=false;toggle.disabled=!current}
 });
 refresh();
}
async function callingAdminPanel(main,client=null){
 callingEmergencyPausePanel(main);
 const tools=node('details',{class:'card'},node('summary',{text:'Internal test and platform settings'}));
 tools.append(scriptedPhonePilotPanel());
 callingCapacityPanel(tools);
 const diagnostics=node('details',{class:'card'},node('summary',{text:'Advanced diagnostics · Plivo go-live readiness'}));
 const details=div('stack');diagnostics.append(details);tools.append(diagnostics);
 diagnostics.addEventListener('toggle',()=>{if(diagnostics.open&&!diagnostics.dataset.loaded){diagnostics.dataset.loaded='true';launchReadinessPanel(details)}});
 const card=div('card calling-settings',title('Client calling activation')),area=div('approval-grid');card.id='calling-setup';main.append(card);
 const attemptHistory=div('stack');main.append(attemptHistory);let historyTenant=null;
 const company=node('select',{class:'field','aria-label':'Calling setup company'});
 const companySearch=input('callingSetupCompanySearch','search','Search company name or email');
 companySearch.maxLength=80;
 async function findCompany(){
  const prev=company.value;
  const query=new URLSearchParams({limit:'100',q:companySearch.value.trim()});
  const d=client?{tenants:[client]}:await api('/v1/human/tenants?'+query);
  company.replaceChildren(...d.tenants.map(t=>node('option',{value:t.id,text:t.display_name+' — '+t.status})));
  if(d.tenants.some(t=>t.id===prev))company.value=prev;
 }
 try{await findCompany()}catch(e){asError(e);return}
 const approval=input('approval','text','Owner or operator calling activation reference');
 const days=input('days','number');days.value='365';days.min='1';days.max='365';
 const seconds=input('maxSeconds','number');seconds.value='180';seconds.min='180';seconds.max='300';
 const enabled=node('input',{type:'checkbox','aria-label':'Enable company calling'});
 const consentModeSel=node('select',{class:'field','aria-label':'Customer consent mode'},[
  node('option',{value:'reviewed',text:'Independently reviewed consent (Customer clearance below)'})]);
 const policyForm=node('form',{class:'stack'},[title('Company calling','h3'),lab('Calling activation reference',approval),div('formrow',lab('Activation days (1–365)',days),lab('Maximum call seconds (180–300)',seconds)),lab('Customer consent',consentModeSel),lab('Enable company calling',enabled),node('button',{class:'btn',type:'submit',text:'Save company calling settings'})]);
 const dnd=input('dnd','text','Provider DND check reference');
 const choices=div('stack approval-list');
 const draft=node('select',{class:'field','aria-label':'Uploaded campaign'});
 let clearanceOffset=0,requestGeneration=0;
 const older=btn('Next customers',()=>{clearanceOffset+=200;refresh().catch(asError)},true);
 const newer=btn('Previous customers',()=>{clearanceOffset=Math.max(0,clearanceOffset-200);refresh().catch(asError)},true);
 older.disabled=true;newer.disabled=true;
 const purpose=node('select',{class:'field'},['property_information','site_visit'].map(x=>node('option',{value:x,text:x})));
 const clearanceForm=node('form',{class:'stack'},[title('Customer clearance','h3'),node('p',{class:'note',text:'Consent references are taken automatically from each customer’s individually approved first-party claim for this purpose. Enter only the current official provider DND verification reference. Property enquiry and site-visit clearances last at most 7 days from the written/digital enquiry and explicit consent. Opted-out customers cannot be approved.'}),lab('Uploaded campaign',draft),lab('Purpose',purpose),lab('Provider DND verification reference',dnd),choices,div('formrow',newer,older),node('button',{class:'btn',type:'submit',text:'Approve selected customers'})]);
 const status=div(''),clearanceHistory=div('stack'),recovery=div('stack');
 const expires=()=>{const n=Number(days.value);if(!Number.isInteger(n)||n<1||n>365)throw Error('Approval days must be 1–365');return new Date(Date.now()+n*86400000).toISOString()};
 const customerClearanceExpires=()=>new Date(Date.now()+7*86400000).toISOString();
 policyForm.addEventListener('submit',async e=>{e.preventDefault();try{await api('/v1/human/calling/policy','POST',{tenantId:company.value,enabled:enabled.checked,approvalReference:approval.value,expiresAt:expires(),maxSeconds:Number(seconds.value),consentMode:'reviewed'});notice('Company calling settings saved.');await refresh()}catch(e){asError(e)}});
 clearanceForm.addEventListener('submit',async e=>{e.preventDefault();try{const leadIds=[...choices.querySelectorAll('input:checked')].map(x=>x.value);const r=await api('/v1/human/calling/clearances','POST',{tenantId:company.value,leadIds,purpose:purpose.value,dndReference:dnd.value,expiresAt:customerClearanceExpires()});notice(r.reviewed+' customer approvals saved.');await refresh()}catch(e){asError(e)}});
 async function refresh(){
  const generation=++requestGeneration,tenantId=company.value;
  choices.replaceChildren();status.replaceChildren();recovery.replaceChildren();clearanceHistory.replaceChildren();
  if(historyTenant!==tenantId){
   historyTenant=tenantId;attemptHistory.replaceChildren();
   if(tenantId)campaignResultsPanel(tenantId,attemptHistory,'super_admin');
  }else attemptHistory.dispatchEvent(new Event('workspace-tab-shown'));
  if(!tenantId)return;
  try{
   const selected=draft.value;
   const query=new URLSearchParams({tenantId,offset:String(clearanceOffset)});
   if(selected)query.set('campaignId',selected);
   const [p,c,{locked}]=await Promise.all([api('/v1/human/calling/policy?tenantId='+tenantId),api('/v1/human/calling/clearances?'+query),api('/v1/human/calling/reconcile?tenantId='+tenantId)]);
   if(generation!==requestGeneration)return;
   draft.replaceChildren(node('option',{value:'',text:'All customers'}),...c.campaigns.map(x=>node('option',{value:x.id,text:x.name})));
   draft.value=selected;newer.disabled=clearanceOffset===0;older.disabled=!c.hasMore;
   approval.value=p.policy?.approvalReference||'';enabled.checked=!!p.policy?.enabled;
   seconds.value=String(p.policy?.maxSeconds||180);consentModeSel.value='reviewed';
   status.append(node('strong',{text:!p.configuration.ready?'Platform setup required':!p.policy?.enabled?'Next step: enable company calling':Date.parse(p.policy.expiresAt)<=Date.now()?'Next step: renew calling activation':'Company calling enabled'}));
   status.append(node('p',{class:'note',text:p.configuration.ready?'Fixed-question customer calling configured.':p.configuration.missing.join(', ')}));
   if(p.consentMode==='client_declared'){
    const switchMode=btn('Switch to independently reviewed consent',async()=>{
     if(company.value!==tenantId||switchMode.disabled)return;
     switchMode.disabled=true;
     try{
      await api('/v1/human/calling/reviewed-consent','POST',{tenantId});
      notice('Consent mode updated. Each recipient requires independent consent evidence.');
      await refresh();
     }catch(error){asError(error);switchMode.disabled=false}
    },true);
    status.append(node('p',{class:'note',text:'The retired consent mode blocks campaign starts. Switch this company to independent review to keep its current activation dates and call limits.'}),switchMode);
   }
   for(const l of c.leads){const checkbox=node('input',{type:'checkbox',value:l.id});if(l.consentStatus==='denied'||l.dndStatus==='blocked')checkbox.disabled=true;choices.append(lab(l.name+' — '+l.id.slice(0,8),checkbox))}
   clearanceHistory.append(table(['Customer','Purpose','Approval expires'],c.clearances.map(x=>[x.name,x.purpose,x.expiresAt])));
   if(locked){
    const evidence=input('carrierEvidence','text','Carrier verification reference');
    evidence.maxLength=160;
    const close=btn('Close verified attempt',async()=>{
     if(!window.confirm('Confirm that Plivo shows this attempt has ended. Closing will not dial this customer again.'))return;
     close.disabled=true;
     try{
      await api('/v1/human/calling/reconcile','POST',{tenantId,jobId:locked.id,evidenceReference:evidence.value});
      notice('Reviewed attempt closed. The client can resume the paused campaign.');
      await refresh();
     }catch(e){asError(e);close.disabled=false}
    },true);
    close.disabled=locked.runState!=='paused'||!locked.canClose;
    recovery.append(title('Attempt awaiting carrier verification','h3'),
      node('p',{class:'note',text:locked.customer+' | '+locked.campaign+' | '+locked.reservedAt+
       '. Pause the campaign and verify the final status in Plivo. Review can close the attempt after 30 minutes.'}),
      lab('Carrier verification reference',evidence),close);
   }
  }catch(e){if(generation===requestGeneration)status.append(node('p',{class:'err',text:e.message+' — use a current Super Admin MFA login.'}))}
 }
 // Central operator review queue for first-party consent claims. Approval
 // is purpose-specific and does not replace carrier DND scrubbing.
 const queuePanel=node('details',{class:'card'},
  node('summary',{text:'Customer consent evidence review (Super Admin)'}));
 const queueContent=div('stack',
  node('p',{class:'muted',text:'Client-uploaded consent is a claim, not automatic permission. Review the evidence reference and customer relationship before approving. Official telecom DND remains a separate final gate.'}));
 const queueData=div('stack'),queueControls=div('formrow');
 let queueOffset=0,queueRequest=0;
 const prevQueue=btn('Previous',()=>{queueOffset=Math.max(0,queueOffset-25);loadQueue().catch(asError)},true);
 const nextQueue=btn('Next',()=>{queueOffset+=25;loadQueue().catch(asError)},true);
 const refreshQueue=btn('Refresh pending references',()=>loadQueue().catch(asError),true);
 prevQueue.disabled=true;nextQueue.disabled=true;
 queueControls.append(prevQueue,nextQueue);
 queueContent.append(refreshQueue,queueData,queueControls);
 queuePanel.append(queueContent);main.append(queuePanel);
 async function loadQueue(){
  if(!queuePanel.open)return;
  const generation=++queueRequest,tenantId=company.value;
  queueData.replaceChildren();
  if(!tenantId)return;
  refreshQueue.disabled=true;
  try{
   const params=new URLSearchParams({tenantId,offset:String(queueOffset),limit:'25'});
   const data=await api('/v1/human/consent-review-queue?'+params);
   if(generation!==queueRequest||tenantId!==company.value)return;
   queueData.append(node('p',{class:'note',
    text:String(data.claimsTotal||0)+' consent claim(s) pending review; '+String(data.total||0)+' legacy evidence reference(s) pending. No claim is approved by upload.'}));
   if(data.claims?.length){
    queueData.append(title('Imported consent claims','h3'));
    for(const claim of data.claims){
     const item=div('card stack');
     item.append(node('strong',{text:(claim.leadName||claim.leadId.slice(0,8))+' · ending '+claim.destinationLast4}),
      node('p',{class:'muted',text:'Declared: '+claim.declaredStatus+' · Type: '+(claim.consentType||'—')+' · Purpose: '+claim.purpose+' · Channel: '+(claim.channel||'—')}),
      node('p',{class:'muted',text:'Enquiry: '+(claim.enquiryAt||'Missing')+' · Evidence: '+(claim.evidenceReference||'—')+' · Captured: '+(claim.capturedAt||'—')+' · Expires: '+(claim.expiresAt||'No recorded expiry')}),
      node('p',{class:'muted',text:'Source: '+(claim.sourceName||'—')+' · Source reference: '+(claim.sourceReference||'—')}));
     const actions=div('formrow');
     const approve=btn('Approve consent evidence',async()=>{
      if(claim.optedOut)return notice('Opted-out customer cannot be approved.',true);
      if(!window.confirm('Approve this purpose-specific consent claim after checking the real evidence? This does not clear telecom DND or start calls.'))return;
      approve.disabled=true;reject.disabled=true;
      try{await api('/v1/human/consent-claims/'+claim.id+'/review','POST',{tenantId,decision:'approve'});
       notice('Consent evidence approved. Telecom DND and campaign checks remain required.');await loadQueue();await refresh();
      }catch(err){asError(err)}finally{approve.disabled=false;reject.disabled=false}
     },true);
     const reject=btn('Reject claim',async()=>{
      const reason=window.prompt('Reason for rejecting this consent evidence (4-500 characters):');
      if(reason===null)return;
      if(reason.trim().length<4||reason.length>500)return notice('Enter a rejection reason between 4 and 500 characters.',true);
      approve.disabled=true;reject.disabled=true;
      try{await api('/v1/human/consent-claims/'+claim.id+'/review','POST',{tenantId,decision:'reject',reason});
       notice('Consent claim rejected.');await loadQueue();
      }catch(err){asError(err)}finally{approve.disabled=false;reject.disabled=false}
     },true);
     if(claim.declaredStatus!=='yes'){
      approve.disabled=true;
      item.append(node('p',{class:'err',text:'Customer declared no consent. This claim cannot be approved; reject it or leave it pending. Calling remains blocked.'}));
     }
     if(claim.optedOut){approve.disabled=true;item.append(node('p',{class:'err',text:'Customer has opted out; this claim cannot be approved.'}))}
     actions.append(approve,reject);item.append(actions);queueData.append(item);
    }
   }
   if(data.items.length){
    queueData.append(title('Legacy evidence references (not approval-ready)','h3'),
     node('p',{class:'note',text:'These older records are retained for audit only. They do not bind the evidence to the current mobile number or contain all required purpose, consent type and channel details. They cannot be auto-converted or approved. Ask the client to submit a new consent claim for the current number with its evidence reference and capture date/time. Legacy records never authorize calls.'}),
     table(['Customer','Purpose','Reference','Captured','Lead status'],
      data.items.map(row=>[row.leadName||row.leadId.slice(0,8),row.purpose,
       row.reference,row.capturedAt,
       row.optedOut?'Do Not Call':row.consentStatus+' / '+row.dndStatus])));
   }
   prevQueue.disabled=queueOffset===0;
   nextQueue.disabled=queueOffset+Math.max(data.items.length,(data.claims||[]).length)>=Math.max(data.total||0,data.claimsTotal||0);
  }catch(err){
   if(generation===queueRequest)queueData.append(node('p',{class:'err',
    text:'Pending references unavailable. Current Super Admin MFA is required.'}));
   throw err;
  }finally{if(generation===queueRequest)refreshQueue.disabled=false}
 }
 queuePanel.addEventListener('toggle',()=>{if(queuePanel.open)loadQueue().catch(asError)});
 const globalDndMobile=input('globalDndMobile','tel','Customer mobile, e.g. +919876543210');
 const globalDndReason=input('globalDndReason','text','Reason (optional)');
 const globalDndStatus=node('p',{class:'muted',role:'status',text:'Global suppression status has not been checked.'});
 const checkGlobalDnd=btn('Check global DND',async()=>{
  try{if(!/^\+91[6-9]\d{9}$/.test(globalDndMobile.value.trim()))throw Error('Enter a valid +91 mobile number');
   const result=await api('/v1/human/global-dnd?mobile='+encodeURIComponent(globalDndMobile.value.trim()));
   globalDndStatus.textContent=result.blocked?'Blocked across all AR3D clients since '+result.createdAt:'No platform-wide block record found. Client-level and telecom DND checks still apply.';
  }catch(err){asError(err)}
 },true);
 const addGlobalDnd=btn('Block across all AR3D clients',async()=>{
  try{if(!/^\+91[6-9]\d{9}$/.test(globalDndMobile.value.trim()))throw Error('Enter a valid +91 mobile number');
   if(!window.confirm('Permanently block this number from all AR3D client calling campaigns? This cannot be undone here.'))return;
   const result=await api('/v1/human/global-dnd','POST',{mobile:globalDndMobile.value.trim(),reason:globalDndReason.value});
   globalDndStatus.textContent=result.created?'Number added to global Do Not Call.':'Number was already globally blocked.';
   notice('Global Do Not Call suppression saved.');
  }catch(err){asError(err)}
 },true);
 const globalDndCard=div('card stack',title('Platform-wide Do Not Call','h3'),
  node('p',{class:'muted',text:'Use only when the customer asks AR3D to stop calls from every client. A client-only opt-out stays in that client CRM.'}),
  lab('Customer mobile',globalDndMobile),lab('Reason',globalDndReason),div('formrow',checkGlobalDnd,addGlobalDnd),globalDndStatus);
 queueContent.append(globalDndCard);
 company.addEventListener('change',()=>{
  queueOffset=0;
  if(queuePanel.open)loadQueue().catch(asError);
  draft.value='';clearanceOffset=0;approval.value='';enabled.checked=false;dnd.value='';refresh().catch(asError);
 });
 draft.addEventListener('change',()=>{clearanceOffset=0;refresh().catch(asError)});
 const find=btn('Find company',async()=>{try{await findCompany();await refresh()}catch(e){asError(e)}},true);
 companySearch.addEventListener('keydown',e=>{
  if(e.key==='Enter'){e.preventDefault();findCompany().then(refresh).catch(asError)}
 });
 if(!client)card.append(div('formrow',lab('Search all clients',companySearch),find),
  lab('Client company',company),btn('Load calling setup',()=>refresh().catch(asError),true));card.append(area);main.append(tools);
 area.append(status,policyForm,clearanceForm,recovery,clearanceHistory);await refresh();
}

async function companyAdminPanel(main,client=null){
 const card=div('card',title('Company profile'));
 const company=node('select',{class:'field','aria-label':'Company profile'});
 const search=input('profileCompanySearch','search','Find any company by name or email');
 search.maxLength=80;
 const area=div('stack');
 async function findCompany(){
  const prev=company.value;
  const result=client?{tenants:[client]}:await api('/v1/human/tenants?'+new URLSearchParams({limit:'100',q:search.value.trim()}));
  company.replaceChildren(...result.tenants.filter(t=>['active','trial'].includes(t.status))
   .map(t=>node('option',{value:t.id,text:t.display_name})));
  if([...company.options].some(option=>option.value===prev))company.value=prev;
  load();
 }
 const button=btn('Find company',()=>findCompany().catch(asError),true);
 search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();findCompany().catch(asError)}});
 if(!client)card.append(div('formrow',lab('Search all companies',search),button),
  div('formrow',lab('Choose company',company)));card.append(area);main.append(card);
 function load(){
  if(!company.value){area.replaceChildren(node('p',{class:'muted',text:'Create a client before editing a company profile.'}));return}
  const requests=div('stack'),profile=div('stack'),industryLaunch=div('stack');
  area.replaceChildren(requests,profile,industryLaunch);
  adminIndustryLaunchPanel(industryLaunch,company.value).catch(asError);
  industryCampaignPanel(company.value,industryLaunch,{admin:true});
  adminCompanyChangesPanel(requests,company.value).catch(asError);
  companyProfileEditor(company.value,profile,true,company.selectedOptions[0]?.textContent||'').catch(asError);
 }
 company.addEventListener('change',load);
 await findCompany();
}
function schoolAudioPreparationPanel(tenantId,r,item){
 const box=div('card',title('School audio preparation','h3')),status=node('p',{class:'muted',role:'status',text:'Audio status not loaded.'}),controls=div('stack');
 const base='/v1/human/school-audio/'+encodeURIComponent(r.id),query='?tenantId='+encodeURIComponent(tenantId);
 let busy=false;
 async function load(){
  if(busy||!box.isConnected)return;
  busy=true;controls.replaceChildren();
  try{
   const d=await api(base+query);if(!box.isConnected)return;
   status.textContent='Audio: '+d.state.replaceAll('_',' ')+(d.expired?' (interrupted; no automatic retry)':'')+' · '+d.characters+' characters · '+d.nodeCount+' prompts · No calling approval';
   if(d.reservedMicros!==null)status.textContent+=' · Reserved ₹'+(d.reservedMicros/1000000).toFixed(2)+' (conservative; not invoice)';
   if(d.state==='not_prepared'){
    if(!d.configured){controls.append(node('p',{class:'muted',text:'Paid generation disabled until separately funded TTS configuration is reviewed.'}));return}
    const run=btn('Generate one reviewed School audio pack',async()=>{
     if(busy||!confirm('Authorize one static-script audio preparation, reserving up to ₹'+(d.quoteMicros/1000000).toFixed(2)+' from the dedicated TTS budget? Confirm no customer or private data, and independently funded TTS. This is NOT a call. No automatic retries.'))return;
     busy=true;run.disabled=true;
     try{await api(base+'/prepare','POST',{tenantId,expectedGraphSha256:r.digest,expectedCostMicros:d.quoteMicros,confirm:'SEPARATELY_FUNDED_STATIC_SCRIPT_ONLY_NO_CALLS'})}
     catch(e){asError(e)}finally{busy=false;await load()}
    },true);
    controls.append(node('p',{class:'muted',text:'Maximum reserved amount ₹'+(d.quoteMicros/1000000).toFixed(2)}),run);
   }
   for(const n of d.nodes||[]){
    const audio=node('audio',{controls:'controls',preload:'none',controlslist:'nodownload',src:base+'/audio/'+encodeURIComponent(n.id)+query,'aria-label':'Reviewed script prompt '+n.id});
    controls.append(node('p',{text:n.text}),audio);
   }
   if(d.state==='ready'){
    const reference=input('schoolAudioReview-'+r.id,'text','Independent audio review reference');reference.maxLength=160;
    const ack=node('input',{type:'checkbox'});
    const decide=async decision=>{
     if(busy||!ack.checked||reference.value.trim().length<10)return asError(Error('Listen to every prompt and enter a review reference.'));
     busy=true;try{await api(base+'/review','POST',{tenantId,manifestSha256:d.manifestSha256,decision,reference:reference.value.trim(),acknowledgeListened:true})}
     catch(e){asError(e)}finally{busy=false;await load()}
    };
    controls.append(node('p',{class:'note',text:'A different current-MFA Super Admin must approve the generated audio. Approval is not permission to dial.'}),lab('Audio review reference',reference),node('label',{class:'row'},[ack,'I listened to every prompt and compared it with the exact frozen script.']),div('formrow',btn('Approve School audio',()=>decide('approved'),true),btn('Reject School audio',()=>decide('rejected'),true)));
   }
  }catch{status.textContent='School audio preparation unavailable.'}finally{busy=false}
 }
 box.append(status,btn('Load School audio preparation',()=>load(),true),controls);item.append(box);
}
async function adminIndustryLaunchPanel(content,tenantId){
 const card=div('card',title('Industry production configuration review','h3'),
  node('p',{class:'note',text:'Review the exact frozen School script for production preparation. This does not authorize calls, provider requests or credit spending.'}));
 content.append(card);
 const area=div('stack'),status=node('p',{class:'muted',role:'status'});card.append(status,area);
 async function load(){
  status.textContent='Loading School launch requests…';
  const out=await api('/v1/human/industry-launch-requests?tenantId='+encodeURIComponent(tenantId));
  if(!card.isConnected)return;
  status.textContent=out.requests.length+' request(s). Configuration review alone does not authorize calling.';
  area.replaceChildren(...out.requests.map(r=>{
   const c=r.config||{},reference=node('textarea',{class:'field',rows:'2',maxlength:'300','aria-label':'Production review reference'}),ack=node('input',{type:'checkbox'});
   const item=div('card',title(c.name||'School Admission','h3'),node('p',{class:'muted',text:r.state.replaceAll('_',' ')+' · '+r.digest.slice(0,12)}),
    node('p',{text:c.greeting||''}),...(c.questions||[]).map(q=>node('p',{text:q})),node('p',{text:c.closing||''}));
   if(r.reviewReference)item.append(node('p',{class:'muted',text:r.reviewReference}));
   if(r.state==='configuration_reviewed')schoolAudioPreparationPanel(tenantId,r,item);
   if(r.state==='requested'){
    const decide=async decision=>{
     if(!ack.checked||reference.value.trim().length<3){asError(Error('Enter a review reference and acknowledge that calling remains disabled.'));return}
     await api('/v1/human/industry-launch-requests/'+encodeURIComponent(r.id)+'/review','POST',{tenantId,decision,reference:reference.value.trim(),acknowledgeNoCalling:true});await load();
    };
    item.append(lab('Review reference / reason',reference),node('label',{class:'row'},[ack,'I reviewed the script and understand this does not enable live calls.']),
     div('formrow',btn('Mark configuration reviewed',()=>decide('configuration_reviewed').catch(asError),true),btn('Reject configuration',()=>decide('rejected').catch(asError),true)));
   }
   return item;
  }));
 }
 card.append(btn('Refresh production review requests',()=>load().catch(asError),true));
 await load();
}
async function companyProfileEditor(tenantId,content,admin=false,companyLabel=''){
 const card=div(admin?'stack':'card',title('Company Knowledge','h3'));content.append(card);
 let data;try{data=await api('/v1/human/company-profile?tenantId='+tenantId)}catch(e){card.append(node('p',{class:'err',text:e.message}));return}
 const specs=[['companyName','Company name',1],['website','Website',1],['about','About your company',3],['locations','Cities / locations served',2],['propertyTypes','Property types',2],['projects','Projects and property details',4],['pricing','Approved prices / budget ranges',3],['amenities','Amenities and facilities',2],['officeHours','Office hours',1],['contact','Sales contact / office address',2],['additionalFacts','Other approved information',3]];
 const controls={},form=node('form',{class:'stack'}),summary=node('p',{class:'note',text:'These details appear in the client workspace. Phone calls use the fixed property questionnaire.'});card.append(summary,form);
 let row;
 for(const [key,label,rows] of specs){const field=rows===1?input('company-'+key,'text',label):node('textarea',{class:'field',rows});field.required=key==='companyName';field.value=data.profile[key]||(admin&&key==='companyName'?companyLabel:'');field.disabled=!data.canEdit;controls[key]=field;if(rows===1){if(!row){row=div('formrow');form.append(row)}row.append(lab(label,field))}else{row=null;form.append(lab(label,field))}}
 const status=node('p',{class:'muted',text:data.revision?'Company information v'+data.revision+' saved':'Add your company information to get started'});form.append(status);
 if(data.canEdit)form.append(node('button',{class:'btn',type:'submit',text:'Save company information'}));
 form.addEventListener('submit',async e=>{e.preventDefault();const submit=form.querySelector('button[type=submit]');submit.disabled=true;try{const result=await api('/v1/human/company-profile','POST',{tenantId,baseRevision:data.revision,profile:Object.fromEntries(Object.entries(controls).map(([key,field])=>[key,field.value]))});data.revision=result.revision;status.textContent='Company information v'+data.revision+' saved. The fixed phone questionnaire is managed separately.';document.dispatchEvent(new CustomEvent('company-profile-saved',{detail:tenantId}));notice('Company information saved')}catch(e){asError(e)}finally{submit.disabled=false}});
}
async function auditPanel(tenantId,content){
  const card=div('card',title('CRM Audit History','h3'),
    node('p',{class:'note',text:'Read-only company actions; no customer transcripts.'}));
  content.append(card);
  const area=div('');card.append(area);let offset=0;
  async function loadHistory(){
    const q=new URLSearchParams({tenantId,limit:'25',offset:String(offset)});
    const result=await api('/v1/human/audit?'+q);
    const prev=btn('← Previous',()=>{offset=Math.max(0,offset-25);loadHistory().catch(asError)},true);
    const next=btn('Next →',()=>{offset+=25;loadHistory().catch(asError)},true);
    prev.disabled=offset===0;next.disabled=offset+result.events.length>=result.total;
    area.replaceChildren(table(['Action','Actor','Date'],result.events.map(a=>
      [a.action,a.actor,new Date(a.createdAt).toLocaleString()])),
      div('formrow',prev,node('span',{class:'muted',text:result.total+' events · page '+(Math.floor(offset/25)+1)}),next));
  }
  await loadHistory();
}

async function usageAndExport(tenantId,content,role){
  const card=div('card',title('Export customers','h3'),
    node('p',{class:'note',text:'Download your customer records securely.'}));
  content.append(card);
  if(role!=='client_admin')return;
  const info=node('p',{class:'note',text:'Export leads privately in JSON pages (up to 200 per file). Lead notes and recordings are not included.'});
  const exportBtn=btn('Export next 200 leads (private JSON)',async()=>{
    if(exportBtn.disabled)return;
    exportBtn.disabled=true;
    try{
      const result=await api('/v1/human/exports/leads?tenantId='+encodeURIComponent(tenantId)+
        '&limit=200&cursor='+encodeURIComponent(cursor));
      const file=new Blob([JSON.stringify(result,null,2)],{type:'application/json'});
      const href=URL.createObjectURL(file),anchor=document.createElement('a');
      anchor.href=href;anchor.download='ar3d-leads-'+tenantId.slice(0,8)+'-offset-'+offset+'.json';
      document.body.append(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(href);
      cursor=result.nextCursor;
      offset+=result.leads.length;
      exportBtn.disabled=!cursor;
      info.textContent='Exported '+result.leads.length+' lead records. '+Math.max(0,result.total-offset)+' left. Keep files private.';
    }catch(e){exportBtn.disabled=false;asError(e)}
  },true);
  let offset=0,cursor='start';
  card.append(info,exportBtn);
}
// CRM workflows: CSV/XLSX Preview/Import, statuses, notes and requested site visits.
async function crmWorkflow(tenantId,content,role,refreshContent=content){
  const editable=role==='client_admin';
  externalCrmConnectorPanel(tenantId,content,role);
  const workflow=div('card',title('Customer list'));workflow.id='customer-workflow';
  if(editable){
    const upload=div('card import-card',title('Upload customer file'),
      node('p',{class:'muted',text:'CSV or Excel (.xlsx) · up to 1,000 contacts per file. Required: Name, Mobile, Lead Source and Consent Declared. The AI asks about the customer’s needs and interests during the conversation; do not fill location, budget, property type, class, product, size or appointment preference unless the customer has already provided it. For property_information, site_visit or school_admission consent purposes, include the original Enquiry Date; the purpose-specific follow-up window is at most 7 days. Use Unknown when consent is not known.'}));
    content.prepend(upload);
    const template=btn('Download Universal CSV template',()=>{const header='Name,Mobile,Lead Source,Source Reference,Enquiry Date,Consent Declared,Consent Type,Consent Purpose,Consent Channel,Consent Evidence Reference,Consent Captured At,Consent Expires At,Do Not Call';const href=URL.createObjectURL(new Blob([header+'\r\n'],{type:'text/csv;charset=utf-8'}));const a=node('a',{href,download:'ar3d-universal-customer-template.csv'});document.body.append(a);a.click();a.remove();URL.revokeObjectURL(href)},true);upload.append(template);
    const picker=node('input',{class:'field',type:'file',accept:'.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),previewBox=div(''),csvBox=div('formrow',lab('Excel .xlsx or CSV file',picker));
    let importData=null,requestId=null,columnSelects=null;
    const mapBox=div('stack');
    const importName=input('importCampaignName','text','Campaign name');
    importName.maxLength=80;
    const importLanguage=node('select',{class:'field'},[node('option',{value:'hi',text:'Hindi'}),node('option',{value:'en',text:'English'})]);
    async function makeImportPayload(file){
      const lower=file.name.toLowerCase();
      if(lower.endsWith('.csv')){
        if(file.size>512000)throw Error('Choose a CSV file under 512 KB');
        return {tenantId,csv:await file.text(),format:'csv'};
      }
      if(!lower.endsWith('.xlsx')||file.size>1048576)throw Error('Choose an .xlsx under 1 MB or .csv under 512 KB');
      const bytes=new Uint8Array(await file.arrayBuffer());
      let raw='';for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
      return {tenantId,format:'xlsx',xlsxBase64:btoa(raw)};
    }
    function invalidateImport(){
      importData=null;requestId=null;importActions.hidden=true;commitBtn.disabled=true;campaignBtn.disabled=true;previewBox.replaceChildren();
    }
    const inspectBtn=btn('Inspect & map columns',async()=>{
      if(inspectBtn.disabled)return;
      inspectBtn.disabled=true;previewBtn.disabled=true;picker.disabled=true;invalidateImport();mapBox.replaceChildren();columnSelects=null;
      try{
        const file=picker.files?.[0];if(!file)throw Error('Choose an Excel or CSV file');
        const result=await api('/v1/human/import/columns','POST',await makeImportPayload(file));
        columnSelects=new Map();
        const labels={name:'Customer name (required)',mobile:'Mobile number (required)',location:'Optional existing location (AI can ask during the call)',budgetMin:'Optional existing minimum budget',budgetMax:'Optional existing maximum budget',requirement:'Optional information already supplied by customer',customerSegment:'Optional existing customer type',plotSize:'Optional existing size preference',visitDate:'Optional existing visit preference',leadSource:'Lead source (required)',sourceReference:'Source reference',enquiryDate:'Original enquiry date (conditional for selected purposes)',consentDeclared:'Consent declared (required: Yes / No / Unknown)',consentType:'Consent type',consentPurpose:'Consent purpose code',consentChannel:'Consent channel',consentEvidenceReference:'Consent evidence reference',consentCapturedAt:'Consent captured date/time',consentExpiresAt:'Consent expiry',doNotCall:'Customer Do Not Call (Yes / No)'};
        for(const field of result.fields){
          const select=node('select',{class:'field','aria-label':labels[field]||field},[node('option',{value:'',text:'Not mapped'}),...result.columns.map(c=>node('option',{value:String(c.index),text:(c.index+1)+'. '+c.label}))]);
          columnSelects.set(field,select);select.addEventListener('change',invalidateImport);mapBox.append(lab(labels[field]||field,select));
        }
        mapBox.prepend(node('p',{class:'note',text:'Map Name, Mobile, Lead Source and Consent Declared for every contact. The AI Agent’s configured questions are intended to discover the customer’s needs during the conversation; optional location, budget, product, class, size and visit fields are only for information the customer has already supplied. For property_information, site_visit or school_admission consent purposes, map the original Enquiry Date because those purpose-specific follow-ups have a maximum 7-day window. Enter Yes, No or Unknown; choose Unknown when consent is not known. Consent=Yes is only the client declaration and remains pending AR3D evidence review; Do Not Call=Yes blocks the number. Unmapped columns are ignored. Never import private bank, account, identity or medical details.'}));
      }catch(e){columnSelects=null;mapBox.replaceChildren();asError(e)}
      finally{inspectBtn.disabled=false;previewBtn.disabled=false;picker.disabled=false}
    },true);
    const previewBtn=btn('Validate & Preview',async()=>{
      if(previewBtn.disabled)return;
      previewBtn.disabled=true;inspectBtn.disabled=true;picker.disabled=true;commitBtn.disabled=true;campaignBtn.disabled=true;importActions.hidden=true;
      try{
        const file=picker.files?.[0];if(!file)throw Error('Choose an Excel or CSV file');
        importData=await makeImportPayload(file);
        if(columnSelects){const mapping=Object.fromEntries([...columnSelects].filter(([,select])=>select.value!=='').map(([field,select])=>[field,Number(select.value)]));importData.columnMap=mapping;}
        const result=await api('/v1/human/import/preview','POST',importData);
        previewBox.replaceChildren(node('p',{class:'success',text:result.rows+' valid rows; '+result.existingCount+' existing; '+(result.suppressedCount||0)+' erased/suppressed; '+result.wouldInsert+' potentially new.'}),
          node('p',{class:'note',text:'Consent declarations: '+(result.consentYes||0)+' Yes (pending review), '+(result.consentNo||0)+' No, '+(result.consentUnknown||0)+' Unknown. Do Not Call: '+(result.doNotCall||0)+' will be blocked.'}),
          table(['Name','Mobile','Source','Consent','Purpose','Do Not Call'],result.preview.map(r=>
            [r.name,r.mobile,r.leadSource||'—',r.consentDeclared,r.consentPurpose||'—',r.doNotCall?'Yes':'No'])));
        requestId=crypto.randomUUID();importActions.hidden=false;commitBtn.disabled=false;campaignBtn.disabled=false;
      }catch(e){importData=null;importActions.hidden=true;commitBtn.disabled=true;campaignBtn.disabled=true;previewBox.replaceChildren();asError(e)}
      finally{previewBtn.disabled=false;inspectBtn.disabled=false;picker.disabled=false}
    });
    async function commit(makeCampaign){
      if(importData===null)return;
      const name=importName.value.trim();
      if(makeCampaign&&!name)return notice('Enter a campaign name.',true);
      commitBtn.disabled=true;campaignBtn.disabled=true;previewBtn.disabled=true;inspectBtn.disabled=true;picker.disabled=true;
      try{
        const data=makeCampaign?{...importData,campaign:{name,language:importLanguage.value,requestId}}:importData;
        const result=await api('/v1/human/import/commit','POST',data);
        if(result.campaignId){
          state.importCampaign={tenantId,id:result.campaignId};state.clientTab='calling';
          notice('Campaign prepared with '+result.campaignCustomers+' customers from this file. Review calling approvals before Start.');
        }else notice('Import finished: '+result.inserted+' new, '+result.skipped+' duplicates, '+(result.claimsAdded||0)+' consent claims pending review, '+(result.optOutsRecorded||0)+' Do Not Call entries blocked. No calls placed.');
        await renderClient(tenantId,refreshContent);
      }catch(e){asError(e);commitBtn.disabled=false;campaignBtn.disabled=false}
      finally{previewBtn.disabled=false;inspectBtn.disabled=false;picker.disabled=false}
    }
    const commitBtn=btn('Save customers only',()=>commit(false),true);
    const campaignBtn=btn('Import & prepare campaign',()=>commit(true));
    commitBtn.disabled=true;campaignBtn.disabled=true;
    const prepare=node('details',{},[node('summary',{text:'Prepare the existing Real Estate property-information campaign'}),node('p',{class:'muted',text:'This campaign action uses the existing Real Estate property-information workflow only. It creates a draft and does not place calls. Other industry contact uploads remain universal; their live calling workflows must be enabled separately.'}),div('formrow',lab('Campaign name for this file',importName),lab('Call language',importLanguage),campaignBtn)]);
    const importActions=div('stack',commitBtn,prepare);
    importActions.hidden=true;
    picker.addEventListener('change',()=>{
      importData=null;requestId=null;columnSelects=null;mapBox.replaceChildren();prepare.open=false;importActions.hidden=true;commitBtn.disabled=true;campaignBtn.disabled=true;previewBox.replaceChildren();
    });
    csvBox.append(inspectBtn,previewBtn);upload.append(csvBox,mapBox,previewBox,importActions);
    upload.append(node('p',{class:'muted',text:'A CSV/Excel upload never grants call permission by itself. Consent evidence must be reviewed, customer opt-outs are blocked, and the official telecom DND check remains a separate final gate.'}),node('p',{class:'note',text:'For other business categories, configure the category, questions and answer fields in My AI Agents → Custom AI. The imported contacts then appear in Custom AI Calling for the separate recipient review and funded release. The campaign shortcut above is only the existing Real Estate property-information draft.'}));
  }
  content.append(workflow);
  const search=input('search','search','Name, number or location');search.required=false;
  const filter=node('select',{class:'field'},['','new','contacted','interested','followup','not_interested','converted']
    .map(s=>node('option',{value:s,text:s||'All statuses'})));
  const segmentFilter=node('select',{class:'field'},[
    ['','All customer types'],['prior_inquiry','Previous enquiry'],
    ['unknown_contact','Unknown/new contact'],['unclassified','Unclassified']
  ].map(([value,text])=>node('option',{value,text})));
  let offset=0;
  const searchBtn=btn('Search',()=>{offset=0;refresh().catch(asError)},true);
  const hotLeadsBtn=btn('Interested leads',()=>{filter.value='interested';offset=0;refresh().catch(asError)},true);
  const tableArea=div(''),details=div(''),visitArea=div('');
  workflow.append(div('formrow',lab('Search leads',search),lab('Interest status',filter),lab('Customer type',segmentFilter),searchBtn,hotLeadsBtn),tableArea,details);
  const schedule=node('details',{class:'card'},[node('summary',{text:'Site visits'}),visitArea]);
  content.append(schedule);
  async function visitList(){
    const result=await api('/v1/human/visits?tenantId='+encodeURIComponent(tenantId));
    visitArea.replaceChildren(table(['Lead','Scheduled','Status','Note'],result.visits.map(v=>[
      v.leadName,new Date(v.scheduledAt).toLocaleString(),v.status,v.note
    ])));
    if(editable){
      const pending=result.visits.filter(v=>['requested','confirmed'].includes(v.status));
      if(pending.length){
        const selected=node('select',{class:'field'},pending.map(v=>
          node('option',{value:v.id,text:v.leadName+' — '+new Date(v.scheduledAt).toLocaleString()})));
        const statusSelect=node('select',{class:'field'});
        function statusOptions(){
          const v=pending.find(x=>x.id===selected.value);
          const allowed=v?.status==='requested'?['confirmed','cancelled']:['completed','cancelled'];
          statusSelect.replaceChildren(...allowed.map(s=>node('option',{value:s,text:s})));
        }
        const newVisitTime=input('newVisitTime','datetime-local');
        function currentVisitTime(){
          const v=pending.find(x=>x.id===selected.value);
          if(!v)return;
          const time=new Date(v.scheduledAt);
          newVisitTime.value=new Date(time.getTime()-time.getTimezoneOffset()*60000).toISOString().slice(0,16);
        }
        selected.addEventListener('change',()=>{statusOptions();currentVisitTime()});statusOptions();currentVisitTime();
        const form=node('form',{class:'formrow'},[lab('Visit',selected),lab('Status update',statusSelect),
          node('button',{class:'btn secondary',type:'submit',text:'Save visit status'})]);
        form.addEventListener('submit',async e=>{e.preventDefault();try{
          await api('/v1/human/visits/'+selected.value,'PATCH',{tenantId,status:statusSelect.value});
          notice('Visit status saved; no notifications were sent.');await visitList();
        }catch(err){asError(err)}});
        const rescheduleForm=node('form',{class:'formrow'},[
          lab('New visit date/time',newVisitTime),
          node('button',{class:'btn secondary',type:'submit',text:'Reschedule visit'})
        ]);
        rescheduleForm.addEventListener('submit',async e=>{
          e.preventDefault();
          try{
            const v=pending.find(x=>x.id===selected.value);
            if(!v||!newVisitTime.value)throw Error('Select a visit and a new date/time');
            await api('/v1/human/visits/'+v.id,'PATCH',{
              tenantId,action:'reschedule',expectedScheduledAt:v.scheduledAt,
              scheduledAt:new Date(newVisitTime.value).toISOString()
            });
            notice('Visit date updated in CRM. Inform the customer separately.');await visitList();
          }catch(err){asError(err)}
        });
        visitArea.append(form,rescheduleForm,
         node('p',{class:'muted',text:'Rescheduling updates CRM only. Automatic SMS/WhatsApp reminders are not connected yet.'}));
      }
    }
  }
  function selectLead(lead){
    details.replaceChildren(title('Lead: '+(lead.name||lead.mobile),'h3'),node('p',{class:'muted',text:'Consent: '+lead.consentStatus+' · DND: '+lead.dndStatus}));
    const editStatus=node('select',{class:'field'},['new','contacted','interested','followup','not_interested','converted']
      .map(s=>node('option',{value:s,text:s})));
    editStatus.value=lead.interestStatus;
    const loc=input('location','text','Preferred location');loc.required=false;loc.value=lead.preferredLocation||'';
    const customerType=node('select',{class:'field'},[
      ['unclassified','Unclassified'],['prior_inquiry','Previous enquiry'],
      ['unknown_contact','Unknown/new contact']
    ].map(([value,text])=>node('option',{value,text})));
    customerType.value=lead.customerSegment||'unclassified';
    const plotSize=input('plotSize','text','e.g. 30x40 ft');plotSize.required=false;plotSize.maxLength=120;
    plotSize.value=lead.plotSizePreference||'';
    const visitPreference=input('visitPreference','date');visitPreference.required=false;
    visitPreference.value=lead.visitDatePreference||'';
    const min=input('min','number','Budget minimum INR'),max=input('max','number','Budget maximum INR');
    min.required=false;max.required=false;
    min.min='0';max.min='0';min.value=lead.budgetMinInr??'';max.value=lead.budgetMaxInr??'';
    const follow=input('follow','datetime-local');follow.required=false;
    if(lead.followupAt){const d=new Date(lead.followupAt); const localDate=new Date(d.getTime()-d.getTimezoneOffset()*60000);follow.value=localDate.toISOString().slice(0,16)}
    const form=node('form',{class:'formrow'},[lab('Status',editStatus),lab('Location',loc),lab('Min budget',min),lab('Max budget',max),lab('Follow-up',follow),lab('Customer type',customerType),
      lab('Plot size',plotSize),lab('Preferred visit date (not booked)',visitPreference)]);
    if(editable){form.append(node('button',{class:'btn',type:'submit',text:'Update lead'}));
      form.addEventListener('submit',async e=>{e.preventDefault();try{
        await api('/v1/human/leads/'+lead.id,'PATCH',{tenantId,interestStatus:editStatus.value,preferredLocation:loc.value,
          budgetMinInr:min.value===''?null:Number(min.value),budgetMaxInr:max.value===''?null:Number(max.value),
          followupAt:follow.value?new Date(follow.value).toISOString():null,
          customerSegment:customerType.value,plotSizePreference:plotSize.value||null,
          visitDatePreference:visitPreference.value||null});
        notice('Lead updated');await refresh();
      }catch(err){asError(err)}})}else{form.querySelectorAll('input,select').forEach(el=>el.disabled=true)}
    details.append(form);
    const aiAnswersCard=div('card',title('Custom AI call answers','h3'),
      node('p',{class:'muted',text:'Verified answers captured by this customer’s approved custom AI agents. Each category keeps its own questions and answers; call recordings and transcripts are not displayed here.'}));
    const aiAnswersBody=div('stack');aiAnswersCard.append(aiAnswersBody);details.append(aiAnswersCard);
    api('/v1/human/leads/'+encodeURIComponent(lead.id)+'/ai-results?tenantId='+encodeURIComponent(tenantId)).then(out=>{
      if(!aiAnswersCard.isConnected)return;
      if(!out.results?.length){
        aiAnswersBody.replaceChildren(node('p',{class:'muted',text:'No verified custom AI answers recorded for this customer yet.'}));
        return;
      }
      aiAnswersBody.replaceChildren(...out.results.map(result=>{
        const block=div('card',
          node('p',{class:'note',text:result.category+' · '+result.agentName+' · '+result.purposeCode}),
          node('p',{class:'muted',text:result.result+' · '+(result.capturedAt?new Date(result.capturedAt).toLocaleString():'Time unavailable')+
            ' · '+result.connectedSeconds+' seconds connected · '+result.chargedSeconds+' seconds billed'}));
        if(result.answers?.length)block.append(table(['AI question','Customer answer'],result.answers.map(a=>[a.question,a.answer])));
        else block.append(node('p',{class:'muted',text:'No structured answers were recorded in this call.'}));
        if(result.effects?.length)block.append(node('p',{class:'muted',text:'Outcome: '+result.effects.map(x=>x.replaceAll('_',' ')).join(', ')}));
        return block;
      }));
    }).catch(()=>{
      if(aiAnswersCard.isConnected)aiAnswersBody.replaceChildren(node('p',{class:'muted',text:'Custom AI call answers are currently unavailable.'}));
    });
    if(editable){
      const team=div('card',title('Assign customer to sales staff','h3'),
       node('p',{class:'muted',text:'Assign an interested customer to someone on your team. This only updates the CRM; it does not place a call.'}));
      const assignee=node('select',{class:'field','aria-label':'Assigned sales staff'});
      const status=node('p',{class:'muted',role:'status',text:'Loading company staff…'});
      const saveStaff=btn('Save staff assignment',async()=>{
        saveStaff.disabled=true;
        try{
          const chosen=assignee.value||null;
          const data=await api('/v1/human/lead-staff','POST',{
           tenantId,leadId:lead.id,userId:chosen,expectedUserId:currentAssignee
          });
          currentAssignee=data.assignedUserId;
          status.textContent='Sales staff saved. No calls or messages were sent.';
        }catch(err){asError(err)}finally{saveStaff.disabled=false}
      },true);
      saveStaff.disabled=true;
      let currentAssignee=null;
      team.append(div('formrow',lab('Team member',assignee),saveStaff),status);
      details.append(team);
      api('/v1/human/lead-staff?'+new URLSearchParams({tenantId,leadId:lead.id})).then(data=>{
        if(!team.isConnected)return;
        currentAssignee=data.assignedUserId;
        assignee.replaceChildren(
         node('option',{value:'',text:'Unassigned'}),
         ...data.members.map(m=>node('option',{value:m.id,text:m.email+' · '+m.role}))
        );
        if(currentAssignee&&!data.members.some(m=>m.id===currentAssignee))
         assignee.append(node('option',{value:currentAssignee,text:'Former team member · reassignment needed'}));
        assignee.value=currentAssignee||'';
        saveStaff.disabled=false;
        status.textContent=currentAssignee?'Staff assigned. You can change it here.':'No staff member assigned yet.';
      }).catch(()=>{
       if(team.isConnected)status.textContent='Team list unavailable. No changes were made.';
      });
    }
    if(editable)details.append(fixedSurveyPanel(tenantId,lead,async()=>{
      await refresh();await visitList();
    }));

    const blocked=lead.consentStatus==='denied'||lead.dndStatus==='blocked';
    const callPrefs=div('card',title('Calling Preferences / कॉलिंग अनुमति','h3'),
      node('p',{class:'note',text:blocked?'DO NOT CALL — this lead is blocked. No client-side reactivation is available.':
        'Calling eligibility is reviewed for each campaign. Record any request to stop calls here.'}));
    if(editable&&!blocked){
      const origin=node('select',{class:'field'},
        [['customer_request','Customer asked not to call'],['admin_action','Manual/internal block'],['other','Other']].map(([value,text])=>node('option',{value,text})));
      const why=input('optOutReason','text','Optional reason (max 500 characters)');why.maxLength=500;why.required=false;
      const stopForm=node('form',{class:'formrow'},[lab('Opt-out source',origin),lab('Reason (optional)',why),
        node('button',{class:'btn secondary',type:'submit',text:'Do Not Call / Block number'})]);
      stopForm.addEventListener('submit',async e=>{
        e.preventDefault();
        if(!confirm('Block this lead from calling? This cannot be undone from the CRM.'))return;
        try{
          await api('/v1/human/leads/'+lead.id+'/opt-out','POST',
            {tenantId,source:origin.value,reason:why.value});
          notice('Calling blocked; audit event saved.');await refresh();
        }catch(err){asError(err)}
      });
      callPrefs.append(stopForm);
    }
    const history=div('');callPrefs.append(history);details.append(callPrefs);
    api('/v1/human/leads/'+lead.id+'/opt-out?tenantId='+encodeURIComponent(tenantId))
      .then(result=>history.replaceChildren(...(result.events.length?
        [title('Opt-out history','h3'),table(['Source','Reason','At'],result.events.map(ev=>
          [ev.source,ev.reason||'—',new Date(ev.createdAt).toLocaleString()]))]:[])))
      .catch(asError);

    const evidenceCard=div('card',title('Consent evidence / अनुमति का रिकॉर्ड','h3'),
      node('p',{class:'note',text:'Consent evidence is saved as a PENDING first-party claim. It is not calling permission until Super Admin review and official telecom DND checks.'}));
    const evidenceHistory=div('');evidenceCard.append(evidenceHistory);details.append(evidenceCard);
    const evidenceUrl='/v1/human/leads/'+lead.id+'/consent-claims';
    const reloadEvidence=async()=>{const out=await api(evidenceUrl+'?tenantId='+encodeURIComponent(tenantId));
      evidenceHistory.replaceChildren(table(['Source','Purpose','Reference','Review'],
        out.items.map(item=>[item.source,item.purpose,item.reference,item.reviewStatus])))};
    reloadEvidence().catch(asError);
    if(editable&&!blocked){
      const evidenceSource=node('select',{class:'field'},
        ['website_form','signed_form','in_person','other'].map(value=>node('option',{value,text:value})));
      const evidencePurpose=node('select',{class:'field'},
        ['property_information','site_visit'].map(value=>node('option',{value,text:value})));
      const evidenceRef=input('reference','text','Internal evidence reference (no personal details)');
      evidenceRef.maxLength=160;
      const evidenceAt=input('capturedAt','datetime-local');evidenceAt.required=true;
      const f=node('form',{class:'stack'},[lab('Evidence origin',evidenceSource),lab('Purpose',evidencePurpose),
        lab('Reference ID (4-160 chars)',evidenceRef),lab('Evidence captured date/time',evidenceAt),
        node('button',{class:'btn',type:'submit',text:'Save pending evidence'})]);
      f.addEventListener('submit',async e=>{e.preventDefault();try{
        if(!evidenceAt.value)throw Error('Choose capture date/time');
        await api(evidenceUrl,'POST',{tenantId,source:evidenceSource.value,purpose:evidencePurpose.value,
          reference:evidenceRef.value,capturedAt:new Date(evidenceAt.value).toISOString()});
        notice('Consent claim saved as pending review; calling remains blocked.');
        evidenceRef.value='';await reloadEvidence();
      }catch(err){asError(err)}});
      evidenceCard.insertBefore(f,evidenceHistory);
    }
    const notesArea=div('');details.append(title('Private Notes','h3'),notesArea);
    const fetchNotes=async()=>{const notes=await api('/v1/human/notes?tenantId='+encodeURIComponent(tenantId)+'&leadId='+lead.id);
      notesArea.replaceChildren(table(['Note','Added'],notes.notes.map(n=>[n.text,new Date(n.createdAt).toLocaleString()])))};
    fetchNotes().catch(asError);
    if(editable){
      const note=input('note','text','Short private note');note.required=true;
      const f=node('form',{class:'formrow'},[lab('New Note',note),node('button',{class:'btn',type:'submit',text:'Save note'})]);
      f.addEventListener('submit',async e=>{e.preventDefault();try{
        await api('/v1/human/notes','POST',{tenantId,leadId:lead.id,text:note.value});note.value='';await fetchNotes();notice('Note saved')
      }catch(err){asError(err)}});details.append(f);
      const at=input('visit','datetime-local');const visitNote=input('note','text','Location / meeting point');visitNote.required=false;
      const vf=node('form',{class:'formrow'},[lab('Site visit date/time',at),lab('Visit note',visitNote),node('button',{type:'submit',class:'btn',text:'Request visit'})]);
      vf.addEventListener('submit',async e=>{e.preventDefault();try{
        if(!at.value)throw Error('Choose a visit date/time');
        await api('/v1/human/visits','POST',{tenantId,leadId:lead.id,scheduledAt:new Date(at.value).toISOString(),note:visitNote.value});
        notice('Site visit request saved');await visitList();
      }catch(err){asError(err)}});details.append(vf)
    }
  }
  async function refresh(){
    const params=new URLSearchParams({tenantId,limit:'50',offset:String(offset),status:filter.value,
      segment:segmentFilter.value,q:search.value.trim()});
    const result=await api('/v1/human/leads?'+params.toString());
    const tbl=node('table',{class:'table'});const head=node('tr');
    ['Name','Mobile','Type','Plot size','Location','Budget','Status','Action'].forEach(t=>head.append(node('th',{text:t})));
    tbl.append(node('thead',{},head));const body=node('tbody');
    for(const lead of result.leads){const row=node('tr');
      [lead.name,lead.mobile,lead.customerSegment,lead.plotSizePreference,
        lead.preferredLocation,lead.budgetMaxInr,lead.interestStatus].forEach(t=>row.append(node('td',{text:String(t??'—')})));
      row.append(node('td',{},btn('Details',()=>selectLead(lead),true)));body.append(row)}
    if(!result.leads.length)body.append(node('tr',{},node('td',{class:'empty-state',colspan:'8',text:'No customers match these filters.'})));
    tbl.append(body);
    const prev=btn('← Previous',()=>{offset=Math.max(0,offset-50);refresh().catch(asError)},true);
    const next=btn('Next →',()=>{offset+=50;refresh().catch(asError)},true);
    prev.disabled=offset===0;next.disabled=offset+result.leads.length>=result.total;
    tableArea.replaceChildren(node('p',{class:'muted',text:result.total+' matching leads · showing '+
      (result.total?offset+1:0)+'–'+(offset+result.leads.length)}),div('tablewrap',tbl),
      div('formrow',prev,node('span',{class:'muted',text:'Page '+(Math.floor(offset/50)+1)}),next));
    details.replaceChildren();
  }
  await Promise.all([refresh(),visitList()]);
}


// Boss-approved 7-question property qualification: staff/browser preview only.
// Name/mobile are read from the CRM Excel import, never asked or overwritten.
function fixedSurveyPanel(tenantId,lead,onSave){
  const card=div('card',title('7 Fixed Questions — Property Qualification','h3'),
    node('p',{class:'note',text:'Excel Name: '+lead.name+' | Mobile: '+lead.mobile+
      '. These are already known; do not ask again. Browser preview only — no phone call.'}));
  const open=btn('Open Fixed Questionnaire',async()=>{
    open.disabled=true;
    try{
      const url='/v1/human/leads/'+lead.id+'/qualification?tenantId='+encodeURIComponent(tenantId);
      const record=await api(url),previous=record.survey||{};
      const form=node('form',{class:'stack'});
      const language=node('select',{class:'field'},[
        ['hi','हिंदी'],['en','English']
      ].map(([value,label])=>node('option',{value,text:label})));
      const propertyType=node('select',{class:'field'},[
        ['plot','Plot / प्लॉट'],['flat','Flat / फ्लैट'],['house','House / घर']
      ].map(([value,label])=>node('option',{value,text:label})));
      propertyType.name='surveyPropertyType';propertyType.value=previous.propertyType||'plot';
      const city=input('surveyCity','text','City / Location');
      city.maxLength=120;city.value=previous.location||'';
      const area=input('surveyArea','text','Neighborhood / Area');
      area.required=false;area.maxLength=120;area.value=previous.area||'';
      const sizeHost=div('');let sizeInput=null;
      const budget=input('surveyBudget','number','Rupees, e.g. 3500000');
      budget.required=false;budget.min='1';budget.step='1';
      budget.value=previous.budgetInr===null||previous.budgetInr===undefined?
        '':String(previous.budgetInr);
      const minBudget=input('surveyMinBudget','number','Optional minimum in rupees');minBudget.required=false;minBudget.min='1';minBudget.step='1';minBudget.value=previous.budgetMinInr??'';
      const interest=node('select',{class:'field'},[
        ['interested','Interested / इंटरेस्टेड'],
        ['later','Follow up later / बाद में'],
        ['not_interested','Not interested / रुचि नहीं']
      ].map(([value,label])=>node('option',{value,text:label})));
      interest.name='surveyInterest';interest.value=previous.interest||'interested';
      const visitDate=input('surveyVisit','date');
      visitDate.required=false;visitDate.value=previous.visitDate||'';
      const visitTime=input('surveyVisitTime','time');visitTime.required=false;
      const visitTimeLabel=lab('Optional exact time for a visit REQUEST (India local; sales must confirm)',visitTime);
      const visitDateField=div('stack',lab('Preferred visit date (not confirmed)',visitDate),visitTimeLabel);
      const labels={};
      const question=(field,control)=>{
        const item=lab(field,control);
        labels[field]=item.querySelector('.label');
        return item;
      };
      form.append(
        lab('Question language',language),
        question('propertyType',propertyType),
        question('location',city),
        question('area',area),
        question('size',sizeHost),
        question('budgetInr',div('stack',lab('Maximum / single budget',budget),lab('Minimum (only if range stated)',minBudget))),
        question('interest',interest),
        question('visitDate',visitDateField)
      );
      const bhkChoices=['1BHK','2BHK','3BHK','4BHK','5BHK+',...Array.from({length:15},(_,i)=>(i+6)+'BHK')];
      function buildSize(){
        const old=sizeInput?.value||previous.size||'';
        sizeInput=propertyType.value==='plot'?
          input('surveyPlotSize','text','e.g. 1200 sqft / 30x40 ft'):
          node('select',{class:'field'},bhkChoices.map(value=>node('option',{value,text:value})));
        if(propertyType.value==='plot'){
          sizeInput.maxLength=80;
          sizeInput.value=old&&old.includes('BHK')?'':old;
        }else sizeInput.value=bhkChoices.includes(old)?old:'2BHK';
        sizeHost.replaceChildren(sizeInput);
      }
      function refreshQuestions(){
        const set=record.questionSets[propertyType.value][language.value];
        for(const q of set)labels[q.field].textContent=q.text;
        const interested=interest.value==='interested';
        visitDateField.hidden=!interested;
        visitDate.disabled=!interested;visitTime.disabled=!interested;
      }
      propertyType.addEventListener('change',()=>{buildSize();refreshQuestions()});
      language.addEventListener('change',refreshQuestions);
      interest.addEventListener('change',()=>{
        if(interest.value!=='interested'){visitDate.value='';visitTime.value=''}
        refreshQuestions();
      });
      buildSize();refreshQuestions();

      // Browser speech is opt-in, may depend on browser speech services and
      // is never a verified telecom recording or a trusted speech transcript.
      const speechArea=div('stack',
        node('p',{class:'note',text:'Optional question playback. Browser speech synthesis is for listening only. Do not use sensitive real-customer audio without an approved notice and permission. Always review the recognized text before Save.'}));
      const promptPick=node('select',{class:'field'},[
        'propertyType','location','area','size','budgetInr','interest','visitDate'
      ].map((value,i)=>node('option',{value:String(i),text:'Question '+(i+1)})));
      const speak=btn('Speak selected question',()=>{
        if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))
          return notice('Browser speech playback is unavailable',true);
        window.speechSynthesis.cancel();
        const q=record.questionSets[propertyType.value][language.value][Number(promptPick.value)];
        const utterance=new SpeechSynthesisUtterance(q.text);
        utterance.lang=language.value==='hi'?'hi-IN':'en-IN';
        window.speechSynthesis.speak(utterance);
      },true);
      speechArea.append(div('formrow',lab('Listen to',promptPick),speak));
      form.append(speechArea);
      const voiceDemo=div('card',title('Question-by-question Voice Preview (no calls)','h3'),
        node('p',{class:'note',text:'Use fictional answers in this preview. Sarvam transcribes each short microphone clip after explicit consent. AI usage may be charged. Review the answers before saving them. No phone call is placed.'}));
      const questionText=node('p',{class:'banner',text:'Start to hear the first fixed question.'});
      const voiceHint=node('p',{class:'muted',text:'Review each answer. Unsupported or low-confidence speech will repeat the question.'});
      const voiceAnswer=input('demoVoiceAnswer','text','Type or dictate the answer');
      voiceAnswer.required=false;voiceAnswer.maxLength=220;
      const voiceStart=btn('Start 7-question voice preview',async()=>{
        try{
          const out=await api('/v1/human/voice-preview','POST',
            {action:'start',language:language.value});
          displayTurn(out);
        }catch(err){asError(err)}
      },true);
      const localPrompt=node('input',{class:'field',type:'file',accept:'audio/*'});
      const playVoice=btn('Speak current question',()=>{
        if(!demoState||demoState.status!=='active')return notice('Start the preview first',true);
        if(localPrompt.files[0]){
          const url=URL.createObjectURL(localPrompt.files[0]),audio=new Audio(url);
          const release=()=>URL.revokeObjectURL(url);
          audio.addEventListener('ended',release,{once:true});
          audio.addEventListener('error',release,{once:true});
          audio.play().catch(()=>{release();notice('Could not play the selected recording.',true)});
          return;
        }
        if(!('speechSynthesis' in window)||
           !('SpeechSynthesisUtterance' in window))
          return notice('Browser question audio is unavailable',true);
        window.speechSynthesis.cancel();
        const utterance=new SpeechSynthesisUtterance(questionText.textContent);
        utterance.lang=language.value==='en'?'en-IN':'hi-IN';
        window.speechSynthesis.speak(utterance);
      },true);
      async function encodePreviewWav(blob){
        if(blob.size>1048576)throw Error('Recording too large. Use a shorter answer.');
        const Context=window.AudioContext||window.webkitAudioContext;
        if(!Context||!window.OfflineAudioContext)throw Error('Audio conversion unavailable. Type the answer.');
        const ctx=new Context();let decoded;
        try{decoded=await ctx.decodeAudioData(await blob.arrayBuffer())}finally{await ctx.close()}
        if(!Number.isFinite(decoded.duration)||decoded.duration<=0||decoded.duration>13)throw Error('Use an answer up to 12 seconds.');
        const length=Math.ceil(decoded.duration*16000),offline=new OfflineAudioContext(1,length,16000),source=offline.createBufferSource();
        source.buffer=decoded;source.connect(offline.destination);source.start();
        const rendered=await offline.startRendering(),samples=rendered.getChannelData(0);
        const buffer=new ArrayBuffer(44+samples.length*2),view=new DataView(buffer);
        const label=(offset,text)=>{for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i))};
        label(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);label(8,'WAVE');label(12,'fmt ');view.setUint32(16,16,true);
        view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);label(36,'data');view.setUint32(40,samples.length*2,true);
        for(let i=0;i<samples.length;i++){const n=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,n<0?n*32768:n*32767,true)}
        return new Blob([buffer],{type:'audio/wav'});
      }
      let answerRecorder=null;
      const voiceDictate=btn('Record answer with Sarvam',async()=>{
        if(answerRecorder?.state==='recording'){answerRecorder.stop();return}
        if(!demoState||demoState.status!=='active')return notice('Start the preview first',true);
        if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)
          return notice('Audio recording unavailable. Type the answer.',true);
        if(!confirm('Send a short fictional microphone answer to Sarvam AI for transcription? AI usage may be charged. Do not use real customer audio without consent.'))return;
        const turn=demoState;
        const label=voiceDictate.querySelector('span');
        voiceDictate.disabled=true;
        let stream;
        try{
          stream=await navigator.mediaDevices.getUserMedia({audio:true});
          if(demoState!==turn||!voiceDictate.isConnected){stream.getTracks().forEach(t=>t.stop());return}
          const recorder=new MediaRecorder(stream),chunks=[];
          answerRecorder=recorder;
          recorder.addEventListener('dataavailable',event=>{if(event.data.size)chunks.push(event.data)});
          const limit=setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},12000);
          recorder.addEventListener('stop',async()=>{
            clearTimeout(limit);stream.getTracks().forEach(t=>t.stop());
            answerRecorder=null;
            voiceDictate.disabled=true;label.textContent='Transcribing…';
            try{
              if(demoState!==turn||!voiceDictate.isConnected||!chunks.length)return;
              const type=recorder.mimeType||chunks[0].type;
              const wav=await encodePreviewWav(new Blob(chunks,{type}));
              if(demoState!==turn||!voiceDictate.isConnected)return;
              const params=new URLSearchParams({tenantId,language:turn.language});
              const response=await fetch('/v1/human/voice-preview/transcribe?'+params,{
                method:'POST',headers:{'Content-Type':'audio/wav','X-AR3D-Speech-Consent':'sarvam'},body:wav,cache:'no-store'
              });
              const result=await response.json();
              if(!response.ok)throw Error(result.error||'Transcription failed');
              if(demoState!==turn||!voiceDictate.isConnected)return;
              if(result.text)voiceAnswer.value=result.text;
              voiceHint.textContent=result.text?'Review the transcription, then click Next.':'No clear speech detected. Record again or type the answer.';
            }catch(err){asError(err)}
            finally{label.textContent='Record answer with Sarvam';voiceDictate.disabled=false}
          },{once:true});
          recorder.start();
          label.textContent='Stop recording';voiceDictate.disabled=false;
        }catch{
          stream?.getTracks().forEach(t=>t.stop());answerRecorder=null;
          voiceDictate.disabled=false;notice('Microphone unavailable. Type the answer instead.',true);
        }
      },true);
      const nextVoice=btn('Next fixed question',async()=>{
        if(!demoState||demoState.status!=='active')return;
        nextVoice.disabled=true;
        try{
          const out=await api('/v1/human/voice-preview','POST',{
            action:'turn',state:demoState,transcript:voiceAnswer.value,confidence:1
          });
          displayTurn(out);
        }catch(err){asError(err)}
        finally{nextVoice.disabled=demoState?.status!=='active'}
      });
      let demoState=null;
      function displayTurn(result){
        demoState=result.state;
        const current=result.state;
        if(current.status==='active'){
          questionText.textContent='Question '+(current.index+1)+' of 7 — '+result.prompt;
          localPrompt.value='';voiceAnswer.value='';
          voiceHint.textContent=result.warning||'Answer this question, then click Next.';
          nextVoice.disabled=false;
        }else if(current.status==='completed'){
          const a=current.answers;
          propertyType.value=a.propertyType;buildSize();
          city.value=a.location||'';area.value=a.area||'';
          sizeInput.value=a.size||'';
          budget.value=a.budgetInr===null||a.budgetInr===undefined?'':String(a.budgetInr);minBudget.value=a.budgetMinInr??'';
          interest.value=a.interest;visitDate.value=a.visitDate||'';
          visitTime.value='';refreshQuestions();
          questionText.textContent='Seven questions completed — answers filled into the CRM form for your review.';
          voiceHint.textContent='Inspect every field and click Save Reviewed Answers to CRM separately. No live call or booking was made.';
          nextVoice.disabled=true;
        }else{
          questionText.textContent=current.status==='opted_out'?
            'Customer said stop calling — stop this preview. Verify and use the Do Not Call action in CRM.':
            'Three unclear attempts — staff review required. No CRM changes made.';
          voiceHint.textContent=result.warning||'Restart the preview when ready.';
          nextVoice.disabled=true;
        }
      }
      nextVoice.disabled=true;
      voiceDemo.append(questionText,voiceHint,
        div('formrow',voiceStart,lab('Optional recording for this question',localPrompt),playVoice),
        div('formrow',lab('Customer answer for preview',voiceAnswer),voiceDictate,nextVoice));
      form.append(voiceDemo);

      const save=node('button',{class:'btn',type:'submit',text:'Save Reviewed Answers to CRM'});
      form.append(save);
      form.addEventListener('submit',async e=>{
        e.preventDefault();save.disabled=true;
        try{
          let amount=null;
          if(budget.value!==''){
            if(!/^\d+$/.test(budget.value))throw Error('Enter budget as full rupees');
            amount=Number(budget.value);
            if(!Number.isSafeInteger(amount)||amount<1)throw Error('Invalid budget');
          }
          const minimum=minBudget.value===''?null:Number(minBudget.value);
          if(minimum!==null&&(!/^\d+$/.test(minBudget.value)||!Number.isSafeInteger(minimum)||minimum<1||amount===null||minimum>amount))throw Error('Invalid budget range');
          const desired=interest.value==='interested'?visitDate.value||null:null;
          if(visitTime.value&&!desired)throw Error('Choose a visit date before an exact time');
          const at=desired&&visitTime.value?
            new Date(desired+'T'+visitTime.value+':00+05:30').toISOString():null;
          const payload={
            tenantId,expectedUpdatedAt:record.updatedAt,
            propertyType:propertyType.value,location:city.value,
            area:area.value||null,size:sizeInput.value,
            budgetInr:amount,budgetMinInr:minimum,interest:interest.value,
            visitDate:desired,visitAt:at
          };
          if(!window.confirm('Save the reviewed property answers for '+lead.name+'? No phone call will be made.'))
            return;
          const result=await api('/v1/human/leads/'+lead.id+'/qualification','POST',payload);
          notice(result.visitRequested?
            'CRM updated. Site visit REQUEST created; sales must confirm. No call placed.':
            'CRM updated. Visit preference is not a confirmed booking. No call placed.');
          await onSave();
        }catch(error){asError(error)}
        finally{save.disabled=false}
      });
      card.replaceChildren(title('7 Fixed Questions — Property Qualification','h3'),
        node('p',{class:'note',text:'Name: '+lead.name+' | Mobile: '+lead.mobile+
          ' (from Excel). No questions about these.'}),form);
    }catch(err){asError(err);open.disabled=false}
  });
  card.append(open);
  return card;
}

// Following a second invitation in the same tab can change only the hash.
window.addEventListener('hashchange',event=>{
 if([location.hash,new URL(event.oldURL).hash].some(hash=>/^#(?:team-)?invite=/.test(hash)))load();
 else if(state.me)dashboard();
});
${propertyWhatsAppJs}
${industryCampaignJs}
${industryAgentJs}
${aiBehaviorJs}
${aiBehaviorVoiceJs}
${behaviorCallJobsJs}
${externalCrmJs}
load();`;
