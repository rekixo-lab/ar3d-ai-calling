import {siteHeader,siteFooter} from './landing-page.mjs';
// Public product notices. Keep provider and billing descriptions aligned with the Calling service.
const sections=[
 ['privacy','Privacy and data use',[
  'When you apply, we record your name, company, city, mobile number, email, intended use and permission to contact you. We use these details to review your application, contact you and prepare an invitation if approved. Applying does not give consent to marketing or call recording.',
  'Campaign records may include customer phone numbers, consent records, call status, available answers, follow-ups and usage. Authorised members of the client company can view records according to their role. Super Admins must use multi-factor authentication to view applications.',
  'AR3D uses Cloudflare for hosting and storage, Plivo for phone connections, Sarvam for speech recognition and Meta for WhatsApp messaging when enabled. The feature you use determines which data goes to each provider.']],
 ['terms','Terms of service',[
  'The sample conversations on this website illustrate how the service works. Access to accounts, campaigns and provider features depends on company review, availability and approved use.',
  'Clients are responsible for their contact lists, authorised users, scripts, reasons for contacting customers and accuracy of consent records. Keep invitations and login details private. The applicable client agreement sets pricing, service duration and scope.']],
 ['calling','Calls, recording and consent',[
  'Before calling, identify your company and the reason for contact. Disclose any use of AI, recording or speech recognition as applicable. Record the customer’s permission for the specific purpose and channel. Check the timing, contact preferences and provider terms.',
  'Customers may decline to answer survey questions. Use the opt-out option announced during the call, when available, or ask the company to stop calling. Importing a phone number does not establish consent.']],
 ['messaging','WhatsApp and other messages',[
  'WhatsApp follow-ups, property details and visit reminders require a verified business setup, permission to use the channel and approved templates where required. WhatsApp messaging and voice calling require separate permissions.',
  'To stop messages, reply STOP in the same chat or contact the sender. Sent, delivered and read are distinct statuses. A draft reminder does not confirm delivery.']],
 ['acceptable-use','Acceptable use and AI',[
  'Impersonation, fraud, threats, misleading promotions, unauthorised contact lists and ignoring opt-out requests are prohibited. Never ask for a one-time passcode, PIN, password or full card number in a call or message.',
  'AI can misunderstand speech and short answers. Have a person review incomplete results, dates, payments and important decisions. Contact a parent or guardian for admissions enquiries. For finance, banking and insurance, verify the recipient and the record before sharing private details.']],
 ['billing','Payments, cancellations and refunds',[
  'The public application form does not collect payments. The agreed commercial offer or client agreement sets the terms for purchases, rates, cancellations and refund eligibility.',
  'The service may reserve minutes before a call. It records final usage deductions and provider costs separately. If you see a discrepancy, request a review and include the company and transaction reference. Pausing a campaign does not automatically reverse usage already incurred.']],
 ['retention','Data retention, correction and deletion',[
  'Contacts, recordings, results, security logs, billing records and backups serve different purposes. There is no single published deletion period for all records. Provider copies and client exports may also need review.',
  'Use the form below to ask about your data, request a correction or deletion, or withdraw consent. The review considers identity, company, applicable obligations, outstanding transactions and records needed to prevent further contact. Submitting a request does not automatically delete records.']],
 ['cookies','Cookies and browser settings',[
  'The client panel uses the ar3d_calling_session cookie for secure sign-in. The public landing page has no advertising tracking scripts.',
  'You may need to sign in again after clearing site data in your browser.']],
 ['security','Security and complaints',[
  'Use the form below to report account misuse, contact with the wrong recipient, unwanted calls or a data issue. Include your email for a reply and enough detail to identify the issue.',
  'If a company contacted you, include its name. Keep passwords, one-time passcodes, identity documents, bank details and customer lists out of this form.']],
 ['copyright','Copyright and content',[
  'Rights in the website content, design and AR3D AI Calling brand belong to their respective rights holders. Uploading a client list or other material does not transfer ownership.',
  'Use the form below to request commercial republication or logo permission, or to raise a content complaint. Rights of use under applicable law remain in effect.']]
];
export const requestKinds=['Privacy or data','Withdraw consent','Unwanted calls or messages','Billing or refunds','Security','Content and copyright','Other complaint'];

export const policyHtml=`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Policies and contact | AR3D AI Calling</title><link rel="canonical" href="https://aicalling.ar3dstudio.in/policies"><link rel="stylesheet" href="/landing.css"><link rel="stylesheet" href="/policies.css"><script defer src="/motion.js"></script><script defer src="/policy-request.js"></script></head><body>${siteHeader}
<main class="wrap policy-main"><a href="/">Home</a><h1>Policies and contact</h1><p>Last updated 28 November 2026</p><div class="policy-layout"><aside><h2>Select a topic</h2>${sections.map(([id,title])=>'<a href="#'+id+'">'+title+'</a>').join('')}<a href="#contact">Submit a request</a></aside><div>${sections.map(([id,title,paras])=>'<section id="'+id+'"><h2>'+title+'</h2>'+paras.map(p=>'<p>'+p+'</p>').join('')+'</section>').join('')}
<section id="contact"><h2>Submit a request</h2><p>AR3D will review your request. Save the reference number shown after submission.</p><form id="policy-request"><label>Email for a reply<input type="email" autocomplete="email" name="email" maxlength="180" required></label><label>Topic<select name="purpose" required><option value="">Select a topic</option>${requestKinds.map(k=>'<option>'+k+'</option>').join('')}</select></label><label>Briefly describe your request<textarea name="message" maxlength="500" minlength="8" rows="4" required></textarea></label><button type="submit" class="button">Send request</button><p role="status" aria-live="polite"></p><noscript>Enable JavaScript to submit your request.</noscript></form></section></div></div></main>${siteFooter}</body></html>`;
export const policyJs=`const form=document.querySelector('#policy-request'),status=form.querySelector('[role=status]');let requestId;form.addEventListener('input',()=>{requestId=null});
form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');if(button.disabled)return;button.disabled=true;status.textContent='Sending…';try{requestId??=Date.now()+'-'+crypto.randomUUID();const res=await fetch('/v1/public/policy-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...Object.fromEntries(new FormData(form)),requestId})});if(!res.ok){status.textContent=res.status===429?'Too many attempts. Please try again later.':res.status===400?'Check your email address and the request details.':'We could not confirm your request. Please try again.';return}const data=await res.json();status.textContent='Request received. Save your reference number: '+data.reference;form.reset();requestId=null}catch{status.textContent='Check your internet connection and try again.'}finally{button.disabled=false}});`;
export const motionJs=`const media=matchMedia('(prefers-reduced-motion: reduce)');
if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add('entered');observer.unobserve(entry.target)}}});document.querySelectorAll('.sector-demo,.application form,.policy-layout section').forEach(el=>observer.observe(el))}
document.querySelector('.chooser')?.addEventListener('click',e=>{if(!e.target.closest('button')||media.matches)return;document.querySelector('.scenario')?.animate?.([{opacity:.65,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:220})});`;
export const policyCss=`
.policy-main{padding-block:48px}.policy-main h1{font-size:clamp(40px,6vw,72px);letter-spacing:-.05em;margin:14px 0}
.policy-layout{display:grid;grid-template-columns:minmax(200px,1fr) 2.8fr;gap:48px;align-items:start;margin:36px 0}
.policy-layout aside{border:1px solid var(--line);border-radius:18px;padding:22px;background:white}.policy-layout aside a{display:block;padding:5px 0;color:#6041a0}
.policy-layout h2{font-size:26px;margin:0 0 16px}.policy-layout section{padding:14px 0 26px;border-bottom:1px solid var(--line);margin-bottom:18px}
.policy-layout p{margin-bottom:14px}.policy-layout form{display:grid;gap:14px}.policy-layout input,.policy-layout select,.policy-layout textarea{display:block;width:100%;background:white;border:1px solid var(--line);border-radius:8px;padding:10px}
@media(max-width:760px){.policy-layout{grid-template-columns:1fr;gap:20px}.policy-main{padding-block:24px}}
`;
