import {guideIntros,productNotes} from './guides.mjs';
import { answers } from './answers.mjs';
import { glossary } from './glossary.mjs';
import { industryBriefs, useCases } from './briefs.mjs';

const terms = Object.fromEntries('AI CRM IVR DLT DND RBI DPDP COD RTO NDR EMI NRI NRIs API KYC SMS BPO SDR TTS ASR NPS CSAT RAG SIP PSTN VoIP LLM NLU B2B D2C SaaS BFSI NBFC HR FMCG BANT AHT DID TRAI GST OTP OTPs Aadhaar PAN UCC RERA AR3D WhatsApp WordPress WooCommerce Shopify HubSpot Salesforce LeadSquared Kylas Justdial IndiaMART Facebook Google GoHighLevel WhatsApp Pabbly Zapier Zoho Telugu Hindi Tamil Kannada Malayalam Marathi English Gujarati Punjabi Odia Urdu Assamese Bengali Hinglish Telugu Telangana India Delhi Mumbai Pune Hyderabad Tamil Nadu Bengaluru Kerala Chennai Kochi Karnataka Kolkata Maharashtra Andhra Pradesh Gujarat'.split(' ').map(t=>[t.toLowerCase(),t]));
export function label(slug){
 const words=slug.replaceAll('-',' ').split(' ').map(w=>terms[w]||w).join(' ');
 return words.charAt(0).toUpperCase()+words.slice(1);
}
const titleCase=s=>s.split('-').map(w=>terms[w]||w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
export const renamed = {
 '/questions/what-is-outpero':'/questions/what-is-ar3d-ai-calling',
 '/questions/what-is-swara-ai':'/questions/how-to-evaluate-an-ar3d-voice',
 '/questions/is-outpero-an-indian-company':'/questions/who-provides-my-ar3d-calling-service',
 '/questions/how-do-i-sign-up-for-outpero':'/questions/how-do-i-sign-up-for-ar3d'
};
export const sections={
 questions:'Questions',blog:'Field guides',glossary:'Glossary',compare:'Comparisons',alternatives:'Switching guides',
 'ai-voice-agents':'Calling workflows','fastest-employee':'Regional pilots',general:'Product and service guides'
};
const list=(...items)=>items;
const themes=[
 ['policy',/legal|compliance|regulat|trai|dlt|dnd|dpdp|privacy|rbi|aadhaar|consent|unsolicited|telemarketer|opt-out|rera|liab|recordings-in-india|140-series|1600-series|purchased-database/,
  'Prepare the campaign for review','Give the reviewer the proposed script, contact source, consent wording, sender details and suppression process. Recheck the applicable requirements with the telecom provider before dispatch.',
  list('/policies#calling','/questions/how-should-a-business-record-consent-to-be-called','/glossary/call-consent')],
 ['cost',/cost|pric|cheap|budget|free|credits|expir|billed|billing|fee|roi|subscription|charges|volume-discount|lock-in|premium|worth-the-extra/,
  'Work through a pilot estimate','For example, 100 connected calls averaging two billable minutes use 200 minutes before any rounding. Multiply by the contracted rate, add fixed fees and staff review time, then divide by completed outcomes. Keep tax and failed-attempt assumptions visible.',
  list('/pricing','/glossary/cost-per-call','/questions/how-are-ai-call-minutes-billed')],
 ['handoff',/handoff|hand-off|transfer|reception|human|replace|telecallers|after-hours|angry|complain|unknown|doesnt-know|does-not-know/,
  'Test the handoff','Have a test caller ask a question outside the script. Check whether the staff member receives the original question, requested callback time and lead ID. Try again with no staff available and inspect the fallback.',
  list('/glossary/human-handoff','/questions/how-do-i-split-work-between-ai-and-human-telecallers','/product/follow-ups')],
 ['language',/hindi|telugu|tamil|kannada|malayalam|marathi|language|accent|dialect|hinglish|tenglish|tanglish|kanglish|manglish|gujarati|punjabi|assamese|bengali|odia|urdu|pronounc/,
  'Review what the agent heard','Ask a native speaker to give a name, a date and a locality, then change one answer. Listen on an ordinary handset and compare the saved values with the corrected answer. Score comprehension separately from how pleasant the voice sounds.',
  list('/voices','/glossary/code-switching','/questions/how-do-i-check-whether-an-ai-voice-agent-really-supports-my-language')],
 ['integration',/webhook|crm|api|connect-|integrat|sheets|spreadsheet|lead-ads|facebook|google-ads|website-form|portal|zapier|make-com|pabbly|zoho|hubspot|salesforce|kylas|leadsquared|justdial|indiamart|shopify|woocommerce|whatsapp/,
  'Trace one record','Use a synthetic customer with a stable source ID. Map purpose and contact permission first, then send the same sample twice. Expect one contact and one assigned follow-up. Check export or approved file import when a direct connector is unavailable.',
  list('/glossary/webhook','/glossary/crm-integration','/questions/how-to-upload-a-contact-list-for-ai-bulk-calling')],
 ['speech',/latency|speech|recognition|model|voice-bot|voice-ai|interrupt|silence|noise|audio|sounds|turn-|voicemail|voice-agent-work/,
  'Listen on a real phone','Try a short answer, a long pause and a correction mid-sentence. Note time to first audio, missing words and whether the saved outcome reflects the correction. Repeat on speakerphone with background noise.',
  list('/glossary/latency','/glossary/turn-taking','/questions/how-do-i-compare-ai-voice-agent-latency-between-vendors')],
 ['schedule',/booking|appointment|no-show|reminder|visit|calendar|test-drive|interview|schedule/,
  'Separate a request from confirmation','Ask for a slot, then ask for a different time before the call ends. The team should see a single current request. Confirm the appointment only after the booking owner accepts it.',
  list('/ai-voice-agents/use-case/appointment-booking','/product/follow-ups','/glossary/no-show-rate')],
 ['queue',/bulk|dialer|dialler|retries|retry|broadcast|list|cold-call|outbound|concurren|campaign/,
  'Check the queue before launch','Preview a list containing a duplicate, an opted-out contact and a requested callback. Check which records the queue admits and when. Review answered, busy and unanswered results independently.',
  list('/product/bulk-campaigns','/glossary/call-concurrency','/questions/how-do-i-clean-a-calling-list-before-a-bulk-campaign')],
 ['lead',/lead|sales|qualif|enquir|sdr|follow-up|speed|callback/,
  'Check the result with the lead owner','Give a test contact one clear request and one correction. Verify that the next staff member sees the corrected value, the source enquiry and the agreed next action. Compare completed actions across equivalent lead cohorts.',
  list('/product/new-enquiries','/glossary/lead-qualification','/questions/what-should-happen-after-an-ai-call-ends')]
];
const defaultTheme=['pilot',null,'Run a controlled pilot','Use one approved purpose, a small eligible contact group and a person responsible for follow-up. Review a successful call, a refusal and an exception. Compare completed outcomes and staff time before expanding.',
 ['/questions/how-do-i-run-a-pilot-before-buying-ai-calling-software','/voices','/pricing']];
const voiceLang=s=>s.match(/malayalam|kannada|telugu|tamil|marathi|hindi|bengali|gujarati|punjabi|assamese|odia|urdu|english/i)?.[0];
const directLanguage=/^(hindi|tamil|telugu|kannada|marathi|malayalam|english)$/;
const citySlug=s=>s.replace(/^who-is-/,'').replace(/s-fastest-employee$/,'').replace(/-fastest-employee$/,'');
function questionAnswer(s,theme){
 if(answers[s])return answers[s];
 const language=voiceLang(s);
 if(s.includes('fastest-employee')||s==='who-is-the-fastest-ai-employee'){
  const place=titleCase(citySlug(s));
  return 'A response-time ranking needs comparable measurements. '+(s.startsWith('who-is-the-')?'For an AR3D pilot,':'For a pilot in '+place+',')+' time from enquiry to first attempt and to first human answer. Publish the median, slowest tenth and number of eligible enquiries together.';
 }
 if(/cheapest|cheaper|lowest-per-minute|cost-more|cost-in-india|cost-for|cost-to-call|how-much-do-ai|cost-vs/.test(s))return 'AR3D pricing comes from the client agreement. Request an itemised quote for the same language, call route and expected volume. Compare spend per completed outcome as well as the rate per minute.';
 if(/free|trial/.test(s))return 'The public '+(language?titleCase(language)+' ':'')+'calling examples can be explored without placing a campaign call. Confirm trial eligibility, number charges and any included minutes in the written offer before budgeting for live calls.';
 if(/integration|connect|integrate|sheets|facebook|google-ads|justdial|indiamart|shopify|website-form|property-portal|make-com/.test(s))return 'Start with a permitted source record and carry its ID, enquiry and consent into AR3D. Use a reviewed file import or a connector confirmed for your account. Match the returned outcome to the same record and test that a repeated delivery does not trigger a second call.';
 if(s.includes('rbi-rules'))return 'Have the lender’s compliance team approve the recovery purpose, permitted hours, contact wording and escalation procedure against current RBI directions. Stop the automated flow on a dispute or request for assistance and refer it to authorised lender staff.';
 if(theme[0]==='policy'||/recovery|dnd|collection-calls|robocall-under/.test(s))return 'Classify the actual call and confirm the permitted sender, recipient and purpose with the responsible compliance team and provider. For AR3D, document that approval, the script version, consent and the suppression check before a live campaign.';
 if(/replace/.test(s))return 'Use the '+titleCase(language||'local-language')+' agent for a bounded task first. Compare fields captured, human escalations and completed follow-ups with the current team before changing staffing.';
 if(/fastest|accurate/.test(s))return 'Benchmark '+titleCase(language||'the target language')+' on the same phone route with local speakers. Time complete turns and score corrected names, amounts and dates against the reference answers; compare both normal and slow or noisy calls.';
 if(/receptionist/.test(s))return 'An inbound receptionist needs an enabled number and verified routing as well as a voice in the intended language. Test after-hours requests and the human fallback before advertising the service.';
 if(s.includes('regional-language')&&s.includes('cost'))return 'Ask for a quote for the same call in each target language. A different voice configuration, longer conversation or extra human review can change the total even when the minute rate stays the same.';
 if(language&&(/can-ai-voice-agents-speak|is-there-a-|does-ai-calling-work-in|can-ai-calling-agents-speak|can-ai-make-sales/.test(s)))return directLanguage.test(language)?'Choose '+titleCase(language)+' in the AR3D brief and listen to a demo. Confirm that the production configuration supports the required voice and recognition before starting a live campaign.':'Describe the '+titleCase(language)+' requirement in the application. This language is outside the seven public demo choices; production support requires confirmation and a native-speaker pilot.';
 if(/mix|hinglish|tenglish|tanglish|kanglish|manglish|three-languages|accent|dakhni|dialect|bhojpuri|north-east|same-call/.test(s))return 'Test the actual speech pattern with consenting speakers. Include a mid-sentence switch, a local place name and a corrected number. Verify that both the next response and the saved fields reflect the speaker’s intended meaning.';
 if(/cheaper|charges|tier|hidden|price|premium|cost|outsourcing/.test(s))return theme[3];
 if(/names/.test(s))return 'Ask a native speaker to review the approved pronunciation and test a correction. Keep the confirmed spelling on the lead record.';
 return theme[3];
}
const industryMatch=[
 [/real-estate|property|site-visit|builders/,'real-estate'],[/clinic|hospital|patient/,'hospitals-and-clinics'],[/insurance/,'insurance'],[/bank|loans?|nbfc|collections/,'banking-and-loans'],
 [/coaching|education|admission/,'education-and-coaching'],[/dealership|test-drive/,'automobile-dealerships'],[/cod|ecommerce/,'ecommerce-and-d2c'],[/candidate|recruitment/,'recruitment-and-hr'],[/solar/,'solar'],[/travel/,'hotels-and-travel']
];
const featureNotes={
 'caller-memory':'Store confirmed preferences on a stable contact record with a clear retention policy. Reconfirm details that can change before reusing them on a later call.',
 'whatsapp-messages-during-and-after-calls':'Define the triggering event, approved template, permission and recipient. A successful call does not prove message delivery.',
 'custom-api-actions':'Allow only named actions with bounded inputs. Validate permission and treat a timeout as an unknown outcome until reconciled.',
 'post-call-webhooks':'Agree on an attempt ID and final outcome schema. The receiver must tolerate repeated delivery without creating extra follow-ups.',
 'google-calendar-booking':'A calendar pilot should test time zones, unavailable slots, duplicate requests and cancelled bookings. Confirm connector availability before relying on it.',
 'knowledge-base-training':'Give each approved fact an owner and effective date. Test an expired offer and an unknown question before publishing a script.',
 'lead-intake-api-and-integrations':'Map source ID, contact permission and purpose before routing a lead. Verify the result of a duplicate submission and a missing consent field.',
 'call-retries-and-calling-windows':'Use different decisions for busy, unanswered, callback requested and opted out. Recheck the window and permission immediately before an attempt.',
 'call-data-capture-and-summaries':'Define the fields a staff member needs for the next action. Preserve the caller’s final correction and keep inferred details distinct.',
 'do-not-call-and-consent-controls':'Record opt-outs at the contact level and apply them to future imports as well as pending retries. Test suppression before launching another batch.'
};
const channelNotes={
 'voice-broadcasting':'A recorded announcement can communicate a uniform notice. Test audibility and reach; it cannot collect open-ended answers.',
 'ivr':'A fixed menu works for a small set of routes. Test a wrong selection, no input and a request for a person.',
 'inbound':'Inbound calling needs an enabled business number, a destination and an after-hours fallback. AR3D access and routing depend on the approved account configuration.',
 'chatbot':'Text can preserve written instructions and links, while phone conversations help customers answer aloud. Compare resolution for the same question.',
 'human':'A staffed team can negotiate and exercise judgement. Score agent referrals by how much context reaches the person taking over.',
 'dialer':'A dialler controls attempts and connections. Test the conversation and post-call record separately from connection throughput.',
 'cloud-telephony':'Telephony provides the call connection. A separate dialogue layer may be needed to ask questions, interpret answers and update records.',
 'crm':'CRM software organises leads and next actions. Check whether the calling system actually creates or updates the intended record.',
 'sms':'A text message leaves written details for later. A voice call can confirm understanding and capture questions. Compare successful follow-ups.',
 'missed-call':'A missed-call service records interest without a full conversation. Define when a callback is permitted and who owns it.',
 'voice-assistant':'Test whether the assistant can complete the business task on an ordinary telephone connection and carry the outcome into your workflow.'
};
const channelNote=s=>Object.entries(channelNotes).find(([k])=>s.includes(k))?.[1];
const namedPlatforms=/^(compare|alternatives)$/;
const sourceLabel=s=>label(s).replace(/\bvs\b/g,'versus');
export function topic(path){
 const chunks=path.split('/').filter(Boolean),family=chunks[0],s=chunks.at(-1)||'';
 const section=sections[family]?family:'general';
 const theme=themes.find(t=>t[1].test(s))||defaultTheme;
 const item={section,title:sourceLabel(s),lead:'',subhead:theme[2],body:theme[3],links:theme[4]};
 if(family==='questions'){
  item.title=label((renamed[path]||path).split('/').pop())+'?';item.lead=questionAnswer(s,theme);
 }else if(family==='glossary'){
  item.title=label(s);item.lead=glossary[s];item.subhead='Use in a calling pilot';
 }else if(family==='fastest-employee'){
  const place=titleCase(s);item.title='Calling response times in '+place;
  item.lead='For a '+place+' pilot, compare how quickly new enquiries get a first attempt, a conversation and a useful next action. Keep missed contacts in the sample.';
  item.subhead='Build the local baseline';item.body='Start with one branch or team serving '+place+'. Keep enquiry time, permission, requested language, attempted call time and outcome on each record. Separate overnight enquiries from those received during the approved calling window. A fast dial earns little if the customer’s callback goes unassigned.';
  item.links=['/glossary/speed-to-lead','/questions/how-fast-should-you-call-a-new-lead','/product/new-enquiries'];
 }else if(chunks[1]==='for'&&industryBriefs[chunks[2]]){
  const sector=label(chunks[2]),place=chunks[3]?' in '+titleCase(chunks[3]):'';
  item.title=sector+' calling'+place;item.lead='Build a '+sector.toLowerCase()+' brief'+place+' around a question the customer can answer on the phone: “'+industryBriefs[chunks[2]][0]+'”';
  item.subhead='What the team should receive';item.body=industryBriefs[chunks[2]][1]+' Record the contact’s preferred language and next-contact time. '+(place?'Route the request to the team serving '+titleCase(chunks[3])+', then check the actual service area before confirming a visit.':'Test a correction and a refusal before rolling the brief out to the contact list.');
 }else if(chunks[1]==='use-case'||chunks[1]==='features'&&featureNotes[s]){
  item.lead=useCases[s]||featureNotes[s];item.title=label(s);
 }else if(['native','language'].includes(chunks[1])||/^(kannada|tamil|telugu|malayalam)-ai-voice-agents$/.test(s)){
  const l=titleCase(s.split('-')[0]);item.title=l+' calling '+(chunks[1]==='native'?'voice review':'guide');
  item.lead='Prepare a '+l+' brief using the terms customers actually use. '+(directLanguage.test(l.toLowerCase())?'Try a conversation in the public demo, then confirm production settings for the account.':'Ask the AR3D team to confirm language availability and arrange a review with native speakers.');
  item.links=['/voices','/questions/how-do-i-check-whether-an-ai-voice-agent-really-supports-my-language','/glossary/code-switching'];
 }else if(namedPlatforms.test(family)){
  if(family==='alternatives'){
   item.title='Moving from '+titleCase(s)+' to AR3D';
   item.lead='Before moving a calling workflow from '+titleCase(s)+', inventory the phone numbers, scripts, suppression lists, authorised contacts and outstanding callbacks. Confirm export and number-transfer terms in the current agreement.';
   item.subhead='Rehearse the cutover';item.body='Import one permitted test contact and place a controlled test using the approved configuration. Reconcile its transcript, outcome and owner against the old workflow. Pause the previous schedule before enabling the replacement so the same customer never gets both calls.';
  }else{
   item.title=s.includes('-vs-')?sourceLabel(s):'AR3D and '+titleCase(s)+' evaluation';
   item.lead=channelNote(s)||'Evaluate AR3D and '+titleCase(s)+' with the same authorised call list, phone route, target language and business outcome. Use current proposals for pricing and supported integrations.';
   item.subhead='Compare results side by side';item.body='For each option, record connection rate, correctly captured fields, successful handoffs and total spend. Have the same reviewer check a refusal, a correction and a callback. Document any account configuration needed to reproduce each result.';
  }
  item.links=['/questions/how-do-i-score-and-shortlist-ai-voice-agent-vendors','/questions/how-do-i-switch-from-one-ai-calling-vendor-to-another','/pricing'];
 }else{
  const sector=industryMatch.find(([r])=>r.test(s))?.[1];
  item.title=sourceLabel(s).replace(/^(Best|Top|Cheapest|Lowest) /,'Evaluating ').replace(/^Free /,'Trial options for ');
  item.lead=featureNotes[s]||channelNote(s)||'For '+item.title.charAt(0).toLowerCase()+item.title.slice(1)+', start with a written acceptance test. Specify who may be contacted, what the caller should learn and what follow-up the team must complete.';
  if(sector){item.subhead='A question to try';item.body='“'+industryBriefs[sector][0]+'” '+industryBriefs[sector][1];item.links=['/ai-voice-agents/for/'+sector,...theme[4].slice(0,2)]}
 }
 if(family==='blog'){
  const loc=s.match(/(?:agents|companies)-(?:in-)?(hyderabad|vijayawada|visakhapatnam|mumbai|delhi-ncr|bengaluru|chennai|pune|kolkata|noida|gurugram|kochi|coimbatore|telangana|andhra-pradesh|tamil-nadu|karnataka|kerala|bangalore)$/);
  const lang=voiceLang(s),sector=industryMatch.find(([r])=>r.test(s))?.[1];
  if(guideIntros[s])item.lead=guideIntros[s];
  else if(loc){item.title='Evaluating AI calling in '+titleCase(loc[1]);item.lead='Use enquiries from the branch serving '+titleCase(loc[1])+' for a local evaluation. Ask customers for their language preference. Compare correct names, serviceable localities and completed callbacks on equivalent phone routes.'}
  else if(sector){item.lead='For '+label(sector).toLowerCase()+' calls'+(lang?' in '+titleCase(lang):'')+', give the agent one job it can finish in a short conversation. Verify the handoff against the original enquiry and the staff member’s final record.'}
  else if(lang){const name=titleCase(lang);item.lead=/free|cheap|cost/.test(s)?'Estimate the full cost of a '+name+' conversation, including repetitions and staff follow-up. Test the same script on each voice and divide the final spend by correctly completed calls.':'Review '+name+' on a handset with local speakers. A polished greeting is only the first turn: ask for a correction, a local place name and a callback, then inspect the saved answers.'}
 }
 if(productNotes[s]&&(section==='general'||family==='blog'))item.lead=productNotes[s];
 if(s==='inbound'&&family==='product'){item.title='Inbound calling';item.lead=channelNotes.inbound;item.subhead='When a caller needs a person';item.body='Agree on a staffed destination, a fallback queue and a callback window. Inbound call handling must be enabled for the account before you publish a number.'}
 if(family==='questions'&&s==='what-rbi-rules-apply-to-ai-calls-for-loan-recovery'){item.subhead='Review the campaign with the lender';item.body='Record who approved the script and contact window, how disputes reach a person, and who can stop further calls. A generic telecom registration does not establish approval for the lending workflow.'}
 if(item.lead===item.body){item.subhead='Check the result';item.body='Use one synthetic contact before calling customers. Check the expected outcome against the saved record and assign any unresolved question to a named team member.'}
 return item;
}
