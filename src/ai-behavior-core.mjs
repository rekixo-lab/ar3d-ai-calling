import {validatePropertyFollowup} from './ai-behavior-property-followup.mjs';
// Universal behavior contract and deterministic fictional conversation runner.
// No provider, CRM, wallet or publication side effects.
import {behaviorSpokenKey,behaviorStopRequested,behaviorEndRequested,behaviorSkipRequested,behaviorRepeatRequested,normalizeBehaviorAnswer,matchBehaviorKnowledgeTurn,behaviorFaqContinue,safeBehaviorKnowledgeAlias,safeBehaviorAnswerAlias,safeBehaviorContextAlias,behaviorContextOnlyQuestion,behaviorDirectHumanRequest} from './ai-behavior-language.mjs';
export const BEHAVIOR_SCHEMA_VERSION=1;
export const BEHAVIOR_MODES=Object.freeze(['announcement','interactive','hybrid','conditional','conversational']);
export const ANSWER_TYPES=Object.freeze(['text','yes_no','choice','number','date']);
export const RESPONSE_ACTIONS=Object.freeze(['continue','repeat','end','callback','transfer','not_interested','needs_review']);
const bad=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const fieldPattern=/^[a-z][a-z0-9_]{0,39}$/;
const forbiddenField=new Set(['constructor','prototype','__proto__']);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const fail=x=>{throw Error('invalid_behavior_'+x)};
function text(v,max,label,{empty=false}={}){
 if(typeof v!=='string'||v.length>max||bad.test(v)||(!empty&&!v.trim()))fail(label);
 return v.normalize('NFC').trim();
}
function field(v){
 if(typeof v!=='string'||!fieldPattern.test(v)||forbiddenField.has(v))fail('field');
 return v;
}
const key=v=>v.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const yes=new Set(['yes','y','हाँ','हां','जी हाँ','जी हां','yes please']);
const no=new Set(['no','n','नहीं','नही','जी नहीं','जी नही','no thanks']);
const stop=new Set(['stop calling','do not call','do not call me','don’t call me',"don't call me",'unsubscribe','कॉल मत करना','कॉल मत करें','फोन मत करना','दोबारा कॉल मत करना','मुझे कॉल मत करें','कॉल बंद करो']);
const done=new Set(['done','thank you','no more questions','bye','बस','धन्यवाद','और कुछ नहीं','अलविदा']);
const skip=new Set(['skip','skip question','छोड़िए','छोड़ दो','नहीं बताना']);
function replyValue(q,v){
 if(typeof v!=='string'||v.length>160||bad.test(v)||!v.trim())return null;
 v=v.normalize('NFC').trim();
 const k=key(v);
 if(q.type==='text')return v;
 if(q.type==='yes_no')return yes.has(k)?'yes':no.has(k)?'no':null;
 if(q.type==='choice')return q.choices.find(c=>key(c)===k)??null;
 if(q.type==='number')return /^-?\d{1,12}(?:\.\d{1,4})?$/.test(k)?String(Number(k)):null;
 if(q.type==='date'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(k))return null;
  const date=new Date(k+'T00:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===k?k:null;
 }
 return null;
}
// Recognition-only hints are public business vocabulary, not customer data.
// Bound the encoded URL as well as the provider's individual term limits.
export function validateBehaviorRecognitionKeyterms(raw){
 if(!Array.isArray(raw)||raw.length<1||raw.length>20)fail('recognition_keyterms');
 const terms=raw.map(t=>text(t,48,'recognition_keyterm'));
 const seen=new Set();
 for(const term of terms){
  const k=key(term);
  if(!/^[\p{L}\p{M}\p{N} .&()-]+$/u.test(term)||!/\p{L}/u.test(term)||
   /(?:[\d०-९][ .()-]*){5}|\b(?:otp|password|cvv|pin|aadhaar|aadhar|account|card|diagnosis|patient|mobile|phone|email)\b|ओटीपी|पासवर्ड|आधार|खाता|मोबाइल|मरीज|रोगी|फोन/iu.test(k)||
   !safeBehaviorKnowledgeAlias(term)||seen.has(k))fail('recognition_keyterm');
  seen.add(k);
 }
 if(encodeURIComponent(JSON.stringify(terms)).length>3000)fail('recognition_keyterms');
 return terms;
}
function validateVoice(v){
 const consentAudio=Object.hasOwn(v||{},'consentCompany'),stream=Object.hasOwn(v||{},'streamAudio'),streamConsent=Object.hasOwn(v||{},'streamConsentVersion'),prosody=Object.hasOwn(v||{},'prosodyVersion'),recognition=Object.hasOwn(v||{},'recognitionKeyterms'),controlReply=Object.hasOwn(v||{},'controlReplyVersion'),semantic=Object.hasOwn(v||{},'semanticVersion'),grounded=Object.hasOwn(v||{},'groundedRepliesVersion');
 const keys=['delivery','speaker','style','pace','pauseMs','bargeIn',...(consentAudio?['consentCompany']:[]),...(stream?['streamAudio']:[]),...(streamConsent?['streamConsentVersion']:[]),...(prosody?['prosodyVersion']:[]),...(recognition?['recognitionKeyterms']:[]),...(controlReply?['controlReplyVersion']:[]),...(semantic?['semanticVersion']:[]),...(grounded?['groundedRepliesVersion']:[])];
 if(!exact(v,keys)||semantic&&(!streamConsent||!stream||v.delivery!=='live'||v.semanticVersion!==1)||grounded&&(!semantic||!streamConsent||!stream||!consentAudio||v.delivery!=='live'||v.groundedRepliesVersion!==1)||controlReply&&v.controlReplyVersion!==1||stream&&(v.streamAudio!=='mulaw8k'||v.delivery!=='live')||streamConsent&&(!stream||!consentAudio||v.streamConsentVersion!==1)||prosody&&v.prosodyVersion!==1||recognition&&(!streamConsent||!stream||v.delivery!=='live')||
  !['mp3','generated','live','hybrid'].includes(v.delivery)||
  !['friendly','professional','calm'].includes(v.style)||
  typeof v.pace!=='number'||!Number.isFinite(v.pace)||v.pace<0.8||v.pace>1.2||
  !Number.isInteger(v.pauseMs)||v.pauseMs<200||v.pauseMs>900||typeof v.bargeIn!=='boolean')fail('voice');
 return {delivery:v.delivery,speaker:text(v.speaker,64,'speaker'),style:v.style,pace:v.pace,pauseMs:v.pauseMs,bargeIn:v.bargeIn,...(consentAudio?{consentCompany:text(v.consentCompany,160,'consent_company')}:{}),...(stream?{streamAudio:v.streamAudio}:{}),...(streamConsent?{streamConsentVersion:1}:{}),...(prosody?{prosodyVersion:1}:{}),...(recognition?{recognitionKeyterms:validateBehaviorRecognitionKeyterms(v.recognitionKeyterms)}:{}),...(controlReply?{controlReplyVersion:1}:{}),...(semantic?{semanticVersion:1}:{}),...(grounded?{groundedRepliesVersion:1}:{})};
}
function validateQuestion(v,previous){
 const aliases=Object.hasOwn(v||{},'answerAliases');
 if(!exact(v,['field','text','type','choices','when','rules','retries','optional',...(aliases?['answerAliases']:[])])||
  !ANSWER_TYPES.includes(v.type)||!Array.isArray(v.choices)||v.choices.length>12||!Array.isArray(v.rules)||
  v.rules.length>12||!Number.isInteger(v.retries)||v.retries<0||v.retries>2||
  typeof v.optional!=='boolean')fail('question');
 const name=field(v.field);
 if(previous.has(name))fail('duplicate_field');
 const choices=v.choices.map(c=>text(c,36,'choice'));
 if(v.type==='choice'?(choices.length<2||new Set(choices.map(key)).size!==choices.length):choices.length!==0)fail('choices');
 const q={field:name,text:text(v.text,250,'question_text'),type:v.type,choices,when:null,rules:[],retries:v.retries,optional:v.optional};
 if(v.when!==null){
  if(!exact(v.when,['field','equals']))fail('condition');
  const source=previous.get(field(v.when.field));
  if(!source)fail('condition_must_reference_earlier_question');
  const value=replyValue(source,v.when.equals);
  if(value===null)fail('condition_value');
  q.when={field:source.field,equals:value};
 }
 const seen=new Set();
 for(const rule of v.rules){
  if(!exact(rule,['equals','reply','action'])||!RESPONSE_ACTIONS.includes(rule.action))fail('answer_rule');
  const value=replyValue(q,rule.equals);
  if(value===null||seen.has(key(value)))fail('answer_rule_value');
  seen.add(key(value));
  q.rules.push({equals:value,reply:text(rule.reply,450,'answer_rule_reply',{empty:true}),action:rule.action});
 }
 if(aliases){
  if(!['yes_no','choice'].includes(q.type)||!Array.isArray(v.answerAliases)||v.answerAliases.length<1||v.answerAliases.length>24)fail('answer_aliases');
  const values=q.type==='choice'?q.choices:['yes','no'],seenPhrases=new Set(values.map(behaviorSpokenKey));
  if(seenPhrases.size!==values.length)fail('answer_alias_collision');
  q.answerAliases=v.answerAliases.map(item=>{
   if(!exact(item,['phrase','value'])||!values.includes(item.value))fail('answer_alias');
   const phrase=text(item.phrase,160,'answer_alias'),spoken=behaviorSpokenKey(phrase);
   if(!safeBehaviorAnswerAlias(phrase)||seenPhrases.has(spoken))fail('answer_alias_collision');
   seenPhrases.add(spoken);return {phrase,value:item.value};
  });
 }
 previous.set(name,q);
 return q;
}
/** Complete, bounded, independently versionable draft. */
export function validateBehaviorConfig(v){
 const hasFollowup=!!v&&Object.hasOwn(v,'propertyFollowup');
 if(!exact(v,['schemaVersion','category','purpose','name','mode','language','greeting','information','questions','faq','closing','voice',...(hasFollowup?['propertyFollowup']:[])])||
  v.schemaVersion!==BEHAVIOR_SCHEMA_VERSION||!BEHAVIOR_MODES.includes(v.mode)||!['hi','en','hi-en'].includes(v.language)||
  !Array.isArray(v.questions)||v.questions.length>20||!Array.isArray(v.faq)||v.faq.length>20)fail('config');
 const previous=new Map(),questions=v.questions.map(q=>validateQuestion(q,previous)),faqKeys=new Set();
 const faq=v.faq.map(f=>{
  const hasAliases=Object.hasOwn(f||{},'aliases'),retrieval=Object.hasOwn(f||{},'retrievalVersion'),hasContext=Object.hasOwn(f||{},'context'),hasSource=Object.hasOwn(f||{},'propertySource');
  if(!exact(f,['question','answer',...(hasAliases?['aliases']:[]),...(retrieval?['retrievalVersion']:[]),...(hasContext?['context']:[]),...(hasSource?['propertySource']:[])])||retrieval&&![1,2,3].includes(f.retrievalVersion))fail('faq');
  const question=text(f.question,250,'faq_question'),answer=text(f.answer,450,'faq_answer');
  if(faqKeys.has(key(question))||stop.has(key(question))||done.has(key(question))||skip.has(key(question)))fail('faq_question');
  faqKeys.add(key(question));
  // Preserve byte-for-byte canonical JSON for old pinned versions.
  const out={question,answer};
  if(hasAliases){
   if(!Array.isArray(f.aliases)||f.aliases.length<1||f.aliases.length>12)fail('faq_aliases');
   const aliases=f.aliases.map(a=>text(a,160,'faq_alias'));
   if(aliases.some(a=>!safeBehaviorKnowledgeAlias(a)))fail('faq_alias');
   out.aliases=aliases;
  }
  if(retrieval)out.retrievalVersion=f.retrievalVersion;
  if(hasContext){
   const c=f.context;
   if(!exact(c,['topic','followUps'])||typeof c.topic!=='string'||!fieldPattern.test(c.topic)||forbiddenField.has(c.topic)||!Array.isArray(c.followUps)||c.followUps.length>8)fail('faq_context');
   const followUps=c.followUps.map(s=>text(s,160,'faq_context_alias'));
   if(followUps.some(s=>!safeBehaviorContextAlias(s)))fail('faq_context_alias');
   out.context={topic:c.topic,followUps};
  }
  if(hasSource){
   const s=f.propertySource;
   if(!exact(s,['propertyId','revision'])||typeof s.propertyId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s.propertyId)||!Number.isSafeInteger(s.revision)||s.revision<1)fail('faq_property_source');
   out.propertySource={propertyId:s.propertyId,revision:s.revision};
  }
  return out;
 });
 const sourceRevisions=new Map();
 for(const f of faq)if(f.propertySource){
  const {propertyId,revision}=f.propertySource;
  if(sourceRevisions.has(propertyId)&&sourceRevisions.get(propertyId)!==revision)fail('faq_property_source_conflict');
  sourceRevisions.set(propertyId,revision);
 }
 if(faq.some(f=>f.aliases)){
  const spoken=new Set();
  for(const f of faq)for(const phrase of [f.question,...(f.aliases||[])]){
   const k=behaviorSpokenKey(phrase);
   if(!k||spoken.has(k))fail('faq_alias_collision');
   spoken.add(k);
  }
 }
 // A context-only phrase cannot also be a global FAQ, nor point to
 // different answers within one topic. It can be reused across topics.
 if(faq.some(f=>f.context)){
  const global=new Set(faq.flatMap(f=>[f.question,...(f.aliases||[])]).map(behaviorSpokenKey)),scoped=new Set();
  for(const f of faq)for(const phrase of f.context?.followUps||[]){
   const k=behaviorSpokenKey(phrase),scopedKey=f.context.topic+':'+k;
   if(global.has(k)||scoped.has(scopedKey))fail('faq_context_collision');
   scoped.add(scopedKey);
  }
 }
 const information=text(v.information,900,'information',{empty:true});
 if(v.mode==='announcement'&&(!information||questions.length||faq.length))fail('announcement_requires_information_only');
 if(['interactive','conditional','hybrid'].includes(v.mode)&&!questions.length)fail('questions_required');
 if(v.mode==='hybrid'&&!information)fail('hybrid_information_required');
 if(v.mode==='conditional'&&!questions.some(q=>q.when||q.rules.some(r=>r.action!=='continue'||r.reply)))fail('conditional_rule_required');
 if(v.mode==='conversational'&&!questions.length&&!faq.length)fail('conversation_requires_questions_or_faq');
 if(v.mode!=='conversational'&&faq.length)fail('faq_requires_conversational_mode');
 const result={schemaVersion:BEHAVIOR_SCHEMA_VERSION,category:text(v.category,100,'category'),purpose:text(v.purpose,300,'purpose'),
  name:text(v.name,120,'name'),mode:v.mode,language:v.language,greeting:text(v.greeting,650,'greeting'),
  information,questions,faq,closing:text(v.closing,450,'closing'),voice:validateVoice(v.voice)};
 if(result.voice.semanticVersion===1&&(result.mode!=='conversational'||!faq.some(f=>f.retrievalVersion===3)))fail('semantic_requires_public_reviewed_faq');
 if(hasFollowup)result.propertyFollowup=validatePropertyFollowup(v.propertyFollowup,questions);
 const encoded=JSON.stringify(result);
 if(encoded.length>24000||new TextEncoder().encode(encoded).length>48000)fail('configuration_too_large');
 return result;
}
export function behaviorControlReply(language,kind){
 if(kind==='callback')return language==='en'?'I have noted your callback request.':'मैंने बाद में कॉल करने का आपका अनुरोध नोट कर लिया है।';
 if(kind==='human_transfer')return language==='en'?'I have noted your request to speak with a team member.':'मैंने टीम के किसी सदस्य से बात करने का आपका अनुरोध नोट कर लिया है।';
 throw Error('invalid_behavior_control_reply');
}
function localized(c,hi,en){return c.language==='en'?en:hi}
/** Replay fictional inputs only. Actual calls require an independently authorized adapter. */
export function runBehaviorRehearsal(raw,{answers=[]}={}){
 const c=validateBehaviorConfig(raw);
 if(!Array.isArray(answers)||answers.length>60||answers.some(a=>typeof a!=='string'||!a.trim()||a.length>160||bad.test(a)))fail('fictional_answers');
 let used=0;
 const fields=Object.create(null),transcript=[],effects=[],skipped=[];
 let lastFaq=[];
 const faqAnswer=s=>{
  const indices=matchBehaviorKnowledgeTurn(c.faq,s,lastFaq);
  lastFaq=indices;
  return indices.length?indices.map(i=>c.faq[i].answer):null;
 };
 const say=(text)=>{if(text)transcript.push({speaker:'draft_ai',text})};
 const hear=()=>{const a=answers[used++].normalize('NFC').trim();transcript.push({speaker:'fictional_customer',text:a});return a};
 const result=(status,expectedField=null)=>({status,mode:c.mode,callable:false,liveCall:false,providerRequests:0,crmMutations:0,walletCharges:0,
  answersUsed:used,unusedAnswers:answers.length-used,expectedField,fields:{...fields},skipped:[...skipped],transcript,effects});
 const finish=(status,{closing=true}={})=>{if(closing)say(c.closing);return result(status)};
 const optedOut=()=>{effects.push('would_record_opt_out');say(localized(c,'ठीक है, आगे कॉल नहीं करेंगे।','Understood. We will not call again.'));return finish('opted_out',{closing:false})};
 const direct=answer=>{const kind=behaviorDirectHumanRequest(answer);if(!kind)return null;effects.push(kind==='callback'?'would_create_callback_task':'would_request_human_transfer');if(c.voice.controlReplyVersion===1)say(behaviorControlReply(c.language,kind));return finish(kind==='callback'?'callback_requested':'transfer_requested')};
 const retryText=()=>localized(c,'माफ कीजिए, कृपया फिर से बताइए।','Sorry, please say that again.');
 const unknown=()=>localized(c,'माफ कीजिए, इस बारे में स्वीकृत जानकारी उपलब्ध नहीं है।','Sorry, I do not have approved information about that.');
 say(c.greeting);say(c.information);
 if(c.mode==='announcement')return finish('completed');
 for(const q of c.questions){
  if(q.when&&(!Object.hasOwn(fields,q.when.field)||key(fields[q.when.field])!==key(q.when.equals))){skipped.push(q.field);continue}
  let attempts=0;
  say(q.text);
  while(true){
   if(used===answers.length)return result('awaiting_fictional_reply',q.field);
   const response=hear(),faq= c.mode==='conversational'?faqAnswer(response):null;
   if(behaviorStopRequested(response))return optedOut();
   const request=direct(response);if(request)return request;
   if(behaviorEndRequested(response))return finish('declined');
   if(faq!==null){faq.forEach(say);say(q.text);continue}
   if(q.optional&&behaviorSkipRequested(response)){skipped.push(q.field);break}
   const parsed=behaviorRepeatRequested(response)||behaviorSkipRequested(response)||behaviorContextOnlyQuestion(c.faq,response)?null:normalizeBehaviorAnswer(q,response),rule=parsed===null?null:q.rules.find(r=>key(r.equals)===key(parsed));
   if(parsed===null||rule?.action==='repeat'){
    if(rule?.reply)say(rule.reply);
    if(attempts>=q.retries){effects.push('would_request_human_review');return finish('needs_review')}
    attempts++;say(retryText());say(q.text);continue;
   }
   fields[q.field]=parsed;
   if(rule){
    say(rule.reply);
    if(rule.action!=='continue'){
     if(rule.action==='callback'){effects.push('would_create_callback_task');if(c.voice.controlReplyVersion===1)say(behaviorControlReply(c.language,'callback'))}
     if(rule.action==='transfer'){effects.push('would_request_human_transfer');if(c.voice.controlReplyVersion===1)say(behaviorControlReply(c.language,'human_transfer'))}
     if(rule.action==='not_interested')effects.push('would_save_not_interested');
     if(rule.action==='needs_review')effects.push('would_request_human_review');
     return finish(rule.action==='end'?'completed':rule.action);
    }
   }
   break;
  }
 }
 if(c.mode==='conversational'&&c.faq.length){
  say(localized(c,'क्या आप और कुछ जानना चाहेंगे?','Is there anything else you would like to know?'));
  let unknownCount=0;
  while(used<answers.length){
   const answer=hear(),faq=faqAnswer(answer);
   if(behaviorStopRequested(answer))return optedOut();
   const request=direct(answer);if(request)return request;
   if(behaviorEndRequested(answer)||normalizeBehaviorAnswer({type:'yes_no'},answer)==='no')return finish('completed');
   if(faq!==null){faq.forEach(say);unknownCount=0}
   else if(behaviorFaqContinue(answer)){/* The customer is ready to ask another question. */}
   else {say(unknown());unknownCount++;if(unknownCount>=2){effects.push('would_request_human_review');return finish('needs_review')}}
   say(localized(c,'क्या आप और कुछ जानना चाहेंगे?','Is there anything else you would like to know?'));
  }
  return result('awaiting_fictional_reply');
 }
 return finish('completed');
}
