import {languageChooser,voiceGallery} from './public-demos.mjs';
import {industries,applicationPurposes} from './landing-industries.mjs';
const fields=[
 ['name','Your name','text','name',100],['company','Company name','text','organization',140],
 ['mobile','Mobile number','tel','tel',16],['city','City','text','address-level2',100],
 ['email','Email for your invitation','email','email',180]
];

export {homepageCss} from './homepage-styles.mjs';
const icon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
const channels=[
 ['New enquiries','Follow up with interested leads','M13 2 4 14h7l-1 8 10-13h-8z','Qualify a new enquiry','Ask about the customer’s requirements and capture the next step for your team.','Property enquiry','Buyer preferences','Site visit follow-up'],
 ['Bulk campaigns','Work through your contact list','M3 9v6h4l12 4V5L7 9H3zm3 6 2 6h3l-2-5','Call a prepared list','Import contacts, choose an approved script and review outcomes as calls are completed.','Contact list imported','Script selected','Outcomes recorded'],
 ['Follow-ups','Keep the next conversation on track','M4 4h4l2 5-3 2q2 4 6 6l2-3 5 2v4q-6 2-12-4T4 4z','Follow up at the right time','Use the previous conversation and its outcome to plan a reminder or a callback.','Callback requested','Visit time recorded','Team notified']
];
const prompts=[['Policy renewals',5],['Call property leads',2],['Appointment reminders',1],['Admissions enquiries',0],['Branch updates',4]];
const productPaths=['/product/new-enquiries','/product/bulk-campaigns','/product/follow-ups'];
const channelLinks=channels.map(([name,description,path],i)=>'<a href="'+productPaths[i]+'">'+icon(path)+'<span><b>'+name+'</b><small>'+description+'</small></span></a>').join('');
const channelButtons=channels.map(([name,sub,path],i)=>'<button type="button" data-channel="'+i+'">'+icon(path)+'<span><b>'+name+'</b><small>'+sub+'</small></span></button>').join('');
const languages=['Hindi','English','Tamil','Telugu','Kannada','Malayalam','Marathi'];
const options=languages.map(l=>'<option>'+l+'</option>').join('');
const productNav='<details class="product-menu"><summary>Product</summary><div><a href="/product/new-enquiries">New enquiries</a><a href="/product/bulk-campaigns">Bulk campaigns</a><a href="/product/inbound">Inbound</a></div></details>';
const navLinks=productNav+'<a href="/voices">Voices</a><a href="/pricing">Pricing</a><a href="/policies#contact">Contact</a><a href="/partners/apply">Partners</a><a href="/docs">Docs</a><a href="/api">API</a>';
const brand='<a class="wordmark" href="/" aria-label="AR3D AI Calling home">AR3D<span> Calling</span></a>';
export const siteHeader=`<header><div class="topbar">${brand}<nav>${navLinks}</nav><a class="signin" href="/app">Sign in</a><a class="primary" href="/#apply">Get started →</a><details class="mobilemenu"><summary aria-label="Navigation menu">☰</summary><nav>${navLinks}<a href="/app">Sign in</a></nav></details></div></header>`;
const industryPath=sector=>'/industries/'+sector.id;
const languagePath=language=>'/languages/'+language.toLowerCase();
const listLinks=items=>items.map(([href,label])=>'<a href="'+href+'">'+label+'</a>').join('');
export const siteFooter=`<footer class="directory"><div class="wrap foot-grid"><div>${brand}<p>Business calls, campaigns and follow-ups with AI voice agents.</p></div>
<div><b>Product</b>${listLinks(channels.map((c,i)=>[productPaths[i],c[0]]))}<a href="/voices">Voices</a><a href="/pricing">Pricing</a></div>
<div><b>Industries</b>${listLinks(industries.map(s=>[industryPath(s),s.label]))}</div>
<div><b>By language</b>${listLinks(languages.map(l=>[languagePath(l),l]))}</div>
<div><b>Resources</b><a href="/docs">Docs</a><a href="/resources">Browse all topics</a><a href="/questions">Questions</a><a href="/blog">Field guides</a><a href="/glossary">Glossary</a><a href="/compare">Comparisons</a><a href="/alternatives">Switching guides</a></div><div><b>Company</b><a href="/agency">Agency services</a><a href="/partners/apply">Partner enquiries</a><a href="/#apply">Apply for access</a><a href="/app">Client login</a><a href="/policies#contact">Contact</a><a href="/policies">All policies</a></div></div>
<div class="wrap legal"><small>© 2026 AR3D AI Calling</small><a href="/policies#terms">Terms</a><a href="/policies#privacy">Privacy</a><a href="/policies#billing">Billing and refunds</a></div></footer>`;
export const landingHtml=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fcfcfe"><title>AR3D AI Calling | AI telecalling software</title><meta name="description" content="Explore AI telecalling for your business, hear example conversations and design a calling brief."><link rel="canonical" href="https://aicalling.ar3dstudio.in/"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/homepage.css"><script defer src="/demos.js"></script><script defer src="/landing.js"></script></head><body>
${siteHeader}
<main><section class="hero"><div class="hero-inner"><div class="language-badge"><span class="sound">${icon(channels[2][2])}</span><span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><b lang="hi">&#2344;&#2350;&#2360;&#2381;&#2340;&#2375;</b><span>7 demo languages</span><a href="#industries">▶ Hear a call</a></div>
<h1>AI telecalling software.</h1><p class="subtitle"><em>Natural-sounding</em> voice agents for India.</p>
<div class="channel-strip">${channelLinks}</div>
<form id="builder"><div class="prompt-head"><label for="brief">What should your AI telecaller do?</label><label class="language">in <select aria-label="Calling brief language" id="language">${options}</select></label></div>
<textarea id="brief" maxlength="500" required placeholder="e.g. Call new property leads, ask about their budget and arrange a site visit."></textarea>
<div class="suggest"><small>Try</small>${prompts.map(([title,i])=>'<button type="button" data-prompt="'+i+'">'+icon(industries[i].icon)+title+'</button>').join('')}</div>
<div class="builder-actions"><button type="button" id="dictate" aria-label="How to dictate your brief">${icon('M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zm-3 6a6 6 0 0 0 12 0m-6 6v5')}<span>Use voice typing<small>Dictate with your device keyboard.</small></span></button><button class="build" aria-label="Build my calling brief"><b>Build my calling brief</b> →</button></div><p id="voice-status" role="status"></p></form>
<strong class="hero-note">✧ &nbsp; Built for Indian businesses</strong><small>Enquiries · Campaigns · Follow-ups</small></div></section>
<section class="tint" id="demo"><div class="wrap center"><h2>How it works</h2>${languageChooser('conversation-lang','Conversation language')}
<div class="journey"><article class="phone"><small>9:41</small><div class="avatar">AR</div><h3>Property enquiry</h3><small>Example call · Raipur</small><div id="messages"></div></article>
<article class="card crm"><small>AR3D / Conversations</small><h3>Property enquiry</h3><span class="tag">Lead qualified</span><dl><dt>Looking for</dt><dd>2-bedroom home</dd><dt>Location</dt><dd>Raipur</dd><dt>Budget</dt><dd>Up to ₹40 lakh</dd><dt>Next step</dt><dd>Arrange a site visit</dd></dl><p>Buyer preferences and a follow-up in one record.</p><div class="outcome-strip"><span>✓ &nbsp; Preferences saved</span><span>✓ &nbsp; Visit requested</span></div></article></div><div class="data-flow"><span><small>Leads from</small>Contact lists · Enquiry forms</span><span aria-hidden="true">→</span><span><small>Outcomes to</small>CRM · Staff follow-ups</span></div></div></section>
<section id="industries" class="wrap"><h2>Hear our voices</h2><p>Play a recorded synthetic voice example or read its transcript.</p>${voiceGallery()}<a class="browse-link" href="/voices">Browse all voices →</a></section>
<section id="channels" class="wrap"><small class="eyebrow">Calling workflows</small><h2>From the first enquiry to the next call.</h2><div class="channel-tabs">${channelButtons}</div><div class="split"><div><h3 id="channel-title"></h3><p id="channel-copy"></p><a id="channel-explore">Explore workflow →</a></div><article class="card"><small>AR3D / Workflow example</small><ol id="channel-steps"></ol></article></div></section>
<section class="tint"><div class="wrap"><small class="eyebrow">During the call</small><h2>Turn conversations into next steps.</h2><div class="action-map"><div class="action-core"><span class="call-orb">${icon(channels[2][2])}</span><b>AI voice agent</b><small>Example property call</small></div>
<div class="action-node">${icon(industries[2].icon)}<span><b>Property</b><small>Project selected</small></span></div>
<div class="action-node">${icon(industries[1].icon)}<span><b>Site visit</b><small>Time requested</small></span></div>
<div class="action-node">${icon('M4 4h16v12H9l-5 4z')}<span><b>WhatsApp</b><small>Follow-up message</small></span></div>
<div class="action-node">${icon('M4 5h16v15H4zm3 4h10M7 13h6')}<span><b>CRM</b><small>Preferences saved</small></span></div>
<div class="action-node">${icon('M12 3a9 9 0 1 0 9 9h-9z')}<span><b>Campaign</b><small>Outcome recorded</small></span></div>
<div class="action-node">${icon('M3 20v-2a5 5 0 0 1 10 0v2M8 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6m8 9h6m-3-3 3 3-3 3')}<span><b>Team callback</b><small>Staff follow-up</small></span></div></div></div></section>
<section class="wrap"><small class="eyebrow">Built in</small><h2>Campaign controls for your team.</h2><div class="tiles"><article><h3>Contact lists</h3><p>Import campaign contacts from a spreadsheet.</p></article><article><h3>Call schedules</h3><p>Choose when to contact customers.</p></article><article><h3>Consent checks</h3><p>Review calling permissions before launch.</p></article></div></section>
<section class="wrap"><div class="split"><div><small class="eyebrow">For developers</small><h2>Access your calling records.</h2><p>The client dashboard reads lead records through a signed-in session, scoped to your team.</p></div><article class="code-example"><small>CRM request</small><pre>GET /v1/human/leads</pre><p>Client authentication required</p></article></div></section>
<section id="pricing" class="tint"><div class="wrap center"><small class="eyebrow">Pricing</small><h2>Plan your calling minutes.</h2><p>Your client agreement sets the rate and scope of service.</p><div class="tiles"><article><h3>Calling credits</h3><p>View your available minutes in the client dashboard.</p><a href="/app">Client sign in →</a></article><article><h3>Campaign usage</h3><p>Review calling usage and account records.</p><a href="/policies#billing">Billing policy →</a></article><article><h3>Business plans</h3><p>Share your calling requirements with our team.</p><a href="#apply">Apply for access →</a></article></div></div></section>
<section class="wrap center" id="apply"><h2>Set up calling for your business.</h2><p>Apply for access. After approval, our team shares a private sign-in link with your account contact.</p>
<form id="application"><div class="fields">${fields.map(([name,label,type,autocomplete,max])=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" autocomplete="'+autocomplete+'" maxlength="'+max+'"></label>').join('')}<label>Purpose of your calls<select required name="purpose"><option value="">Select a purpose</option>${applicationPurposes.map(p=>'<option>'+p+'</option>').join('')}</select></label></div><details class="brief-details"><summary>Calling brief (optional)</summary><label>Instructions<textarea name="brief" maxlength="500"></textarea></label><label>Preferred language<select name="language"><option value="">Select language</option>${options}</select></label></details><a href="/policies#privacy">Read the application privacy policy</a><label class="check"><input type="checkbox" name="consent" required>I agree that AR3D may contact me to review this application.</label><button class="button" type="submit">Submit application</button><p id="result" role="status" aria-live="polite"></p><noscript>Enable JavaScript in your browser to submit your application.</noscript></form></section></main>${siteFooter}</body></html>`;
function detailPage(path,label,heading,intro,content){
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${label} | AR3D AI Calling</title><meta name="description" content="${intro}"><link rel="canonical" href="https://aicalling.ar3dstudio.in${path}"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/homepage.css">${path==='/voices'?'<script defer src="/demos.js"></script>':''}</head><body>${siteHeader}<main><section class="hero detail"><div class="hero-inner"><small class="eyebrow">${label}</small><h1>${heading}</h1><p>${intro}</p><a class="primary" href="/#apply">Apply for access →</a></div></section><section class="wrap">${content}</section></main>${siteFooter}</body></html>`;
}
const detailEntries=[];
function addPage(path,...details){detailEntries.push([path,['text/html',detailPage(path,...details)]])}
for(const [i,c] of channels.entries()){
 addPage(productPaths[i],c[0],c[3],c[4],'<h2>How it works</h2><div class="tiles">'+c.slice(5).map((step,i)=>'<article><small>Step '+(i+1)+'</small><h3>'+step+'</h3></article>').join('')+'</div>');
}
for(const sector of industries){
 addPage(industryPath(sector),sector.label,sector.heading,sector.line,'<div class="split"><article><small>Example call</small><h3>'+sector.speech+'</h3>'+(sector.reply?'<p>'+sector.reply+'</p>':'')+'</article><article class="card"><small>Call outcome</small><h3>'+sector.result+'</h3><a href="/#industries">Hear the examples →</a></article></div>');
}
for(const lang of languages){
 addPage(languagePath(lang),lang+' calling brief','Plan your calls in '+lang+'.','Choose the language and describe what your team wants to learn from each conversation.','<div class="split"><div><h2>Prepare your calling brief.</h2><p>Include the purpose, the questions to ask and the follow-up your team needs.</p></div><a class="card" href="/?language='+lang+'#builder">Write a brief in '+lang+' →</a></div>');
}
addPage('/voices','Voices','Explore the sound of a call.','Play recorded synthetic examples in seven languages. Live calling languages depend on your approved calling setup.','<h2>Voice examples by industry</h2>'+voiceGallery());
addPage('/pricing','Pricing','Plan your business calling.','Your client agreement sets the scope of service and pricing.','<div class="tiles"><article><h3>Calling credits</h3><p>Check your available minutes in your account.</p><a href="/app">View account →</a></article><article><h3>Billing terms</h3><p>Review our billing and refund information.</p><a href="/policies#billing">Read the policy →</a></article><article><h3>Discuss your requirements</h3><p>Tell us who you call and how often.</p><a href="/#apply">Apply for access →</a></article></div>');
addPage('/docs','Documentation','Get started with AR3D calling.','Follow the path from a calling brief to an outcome your team can act on.','<div class="tiles"><article><h3>Prepare a brief</h3><p>Choose the language, write the questions and describe the expected outcome.</p><a href="/#builder">Open the builder →</a></article><article><h3>Plan a campaign</h3><p>Review contacts, permission and the approved calling window.</p><a href="/product/bulk-campaigns">Campaign workflow →</a></article><article><h3>Look up a topic</h3><p>Find answers about voices, billing, routing and follow-ups.</p><a href="/resources">Search resources →</a></article></div>');
addPage('/api','API','Calling records and integrations.','Access depends on a signed-in company account and the enabled routes.','<div class="split"><article><h2>Read lead records</h2><p>The client dashboard uses its authenticated session to retrieve records within the company scope. An integration needs its own approved access arrangement.</p><a href="/glossary/crm-integration">CRM integration guide →</a></article><article class="code-example"><small>Client session required</small><pre>GET /v1/human/leads</pre><p>Signed-out requests return 401.</p></article></div>');
addPage('/agency','Agency services','Plan calling for a client.','Document the client, calling purpose, permitted audience and the team that will own each follow-up.','<div class="split"><article><h2>Prepare the client brief</h2><p>List the brand used on calls, data owner, contact permissions, requested languages and staff handoff. Keep each client’s records and approvals separate.</p></article><article class="card"><h3>Discuss an agency workflow</h3><p>Include the company you represent and the calling work you want to manage.</p><a href="/?enquiry=agency#apply">Send an agency enquiry →</a></article></div>');
addPage('/partners/apply','Partnerships','Discuss a calling partnership.','Tell AR3D which businesses you serve and how you plan to support their calling operations.','<div class="split"><article><h2>What to include</h2><p>Explain who will handle onboarding, account access, script approval and customer support. Commercial terms can be discussed during review.</p></article><article class="card"><h3>Partner enquiry</h3><p>Share your organisation details and proposed scope with the review team.</p><a href="/?enquiry=partner#apply">Start your enquiry →</a></article></div>');
export const detailPages=detailEntries;
export const landingJs=`const industries=${JSON.stringify(industries)};
const channels=${JSON.stringify(channels)};
const get=id=>document.getElementById(id);
const brief=get('brief'), language=get('language');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const badge=document.querySelector('.language-badge b');
const greetings=[['hi','नमस्ते'],['te','నమస్కారం'],['ta','வணக்கம்'],['kn','ನಮಸ್ಕಾರ'],['ml','നമസ്കാരം'],['mr','नमस्कार'],['en','Hello']];
let greeting=0;
setInterval(()=>{
 if(document.hidden||reducedMotion.matches||window.scrollY>innerHeight)return;
 greeting=(greeting+1)%greetings.length;
 const next=badge.cloneNode(false);
 next.lang=greetings[greeting][0];next.textContent=greetings[greeting][1];next.className='word-entry';
 document.querySelector('.language-badge b').replaceWith(next);
},2600);
const journey=document.querySelector('.journey');
if('IntersectionObserver' in window){
 const observer=new IntersectionObserver(entries=>{if(entries[0].isIntersecting){journey.classList.add('in-view');observer.disconnect()}},{threshold:.15});
 observer.observe(journey);
}
const params=new URLSearchParams(location.search);
const enquiry=params.get('enquiry');
if(enquiry==='partner'||enquiry==='agency'){
 const application=get('application');
 application.elements.purpose.value='Other business use';
 application.elements.brief.value=enquiry==='partner'?'Partnership enquiry: ':'Agency enquiry: ';
 document.querySelector('.brief-details').open=true;
}
const requestedLanguage=params.get('language');
if([...language.options].some(option=>option.value===requestedLanguage))language.value=requestedLanguage;
for(const button of document.querySelectorAll('[data-prompt]'))button.onclick=()=>{
 const sector=industries[Number(button.dataset.prompt)];brief.value=sector.line;
 get('application').elements.purpose.value=sector.purpose;brief.focus();
};
get('builder').onsubmit=e=>{
 e.preventDefault();get('application').elements.brief.value=brief.value.trim();
 get('application').elements.language.value=language.value;
 if(!get('application').elements.purpose.value)get('application').elements.purpose.value='Other business use';
 document.querySelector('.brief-details').open=true;location.hash='apply';get('application').elements.name.focus({preventScroll:true});
};
get('dictate').onclick=()=>{
 brief.focus();get('voice-status').textContent='Use the microphone on your keyboard or your device’s dictation shortcut to enter your brief.';
};
function showChannel(index){
 const channel=channels[index];get('channel-explore').href=${JSON.stringify(productPaths)}[index];get('channel-title').textContent=channel[3];get('channel-copy').textContent=channel[4];
 get('channel-steps').replaceChildren(...channel.slice(5).map(step=>{const li=document.createElement('li');li.textContent=step;return li}));
 for(const button of document.querySelectorAll('.channel-tabs button'))button.setAttribute('aria-pressed',String(Number(button.dataset.channel)===index));
}
for(const button of document.querySelectorAll('[data-channel]'))button.onclick=()=>{showChannel(Number(button.dataset.channel));};
showChannel(1);

const form=document.getElementById('application'),result=document.getElementById('result');
let requestId;
form.addEventListener('input',()=>{requestId=null});
form.addEventListener('submit',async event=>{
 event.preventDefault();const button=form.querySelector('button');if(button.disabled)return;
 const data=Object.fromEntries(new FormData(form));data.consent=form.elements.consent.checked;
 requestId??=Date.now()+'-'+crypto.randomUUID();data.requestId=requestId;
 button.disabled=true;result.textContent='Submitting your application…';
 try{const response=await fetch('/v1/public/client-applications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!response.ok)throw new Error(response.status===400?'Check your mobile number, email address and all required fields.':response.status===429?'Too many attempts. Please try again later.':'We could not confirm your application. Please try again.');
 const receipt=await response.json();result.textContent='Application received. Save your reference number: '+receipt.reference+'.';form.reset();requestId=null;
 }catch(error){result.textContent=error instanceof TypeError?'Check your internet connection and try again.':error.message}finally{button.disabled=false}
});`;
