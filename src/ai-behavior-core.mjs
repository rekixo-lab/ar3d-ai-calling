// Universal behavior contract and deterministic fictional conversation runner.
// No provider, CRM, wallet or publication side effects.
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
function validateVoice(v){
 if(!exact(v,['delivery','speaker','style','pace','pauseMs','bargeIn'])||
  !['mp3','generated','live','hybrid'].includes(v.delivery)||
  !['friendly','professional','calm'].includes(v.style)||
  typeof v.pace!=='number'||!Number.isFinite(v.pace)||v.pace<0.8||v.pace>1.2||
  !Number.isInteger(v.pauseMs)||v.pauseMs<200||v.pauseMs>900||typeof v.bargeIn!=='boolean')fail('voice');
 return {delivery:v.delivery,speaker:text(v.speaker,64,'speaker'),style:v.style,pace:v.pace,pauseMs:v.pauseMs,bargeIn:v.bargeIn};
}
function validateQuestion(v,previous){
 if(!exact(v,['field','text','type','choices','when','rules','retries','optional'])||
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
 previous.set(name,q);
 return q;
}
/** Complete, bounded, independently versionable draft. */
export function validateBehaviorConfig(v){
 if(!exact(v,['schemaVersion','category','purpose','name','mode','language','greeting','information','questions','faq','closing','voice'])||
  v.schemaVersion!==BEHAVIOR_SCHEMA_VERSION||!BEHAVIOR_MODES.includes(v.mode)||!['hi','en','hi-en'].includes(v.language)||
  !Array.isArray(v.questions)||v.questions.length>20||!Array.isArray(v.faq)||v.faq.length>20)fail('config');
 const previous=new Map(),questions=v.questions.map(q=>validateQuestion(q,previous)),faqKeys=new Set();
 const faq=v.faq.map(f=>{
  if(!exact(f,['question','answer']))fail('faq');
  const question=text(f.question,250,'faq_question'),answer=text(f.answer,450,'faq_answer');
  if(faqKeys.has(key(question))||stop.has(key(question))||done.has(key(question))||skip.has(key(question)))fail('faq_question');
  faqKeys.add(key(question));return {question,answer};
 });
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
 const encoded=JSON.stringify(result);
 if(encoded.length>24000||new TextEncoder().encode(encoded).length>48000)fail('configuration_too_large');
 return result;
}
function localized(c,hi,en){return c.language==='en'?en:hi}
/** Replay fictional inputs only. Actual calls require an independently authorized adapter. */
export function runBehaviorRehearsal(raw,{answers=[]}={}){
 const c=validateBehaviorConfig(raw);
 if(!Array.isArray(answers)||answers.length>60||answers.some(a=>typeof a!=='string'||!a.trim()||a.length>160||bad.test(a)))fail('fictional_answers');
 let used=0;
 const fields=Object.create(null),transcript=[],effects=[],skipped=[];
 const faqMap=new Map(c.faq.map(f=>[key(f.question),f.answer]));
 const say=(text)=>{if(text)transcript.push({speaker:'draft_ai',text})};
 const hear=()=>{const a=answers[used++].normalize('NFC').trim();transcript.push({speaker:'fictional_customer',text:a});return a};
 const result=(status,expectedField=null)=>({status,mode:c.mode,callable:false,liveCall:false,providerRequests:0,crmMutations:0,walletCharges:0,
  answersUsed:used,unusedAnswers:answers.length-used,expectedField,fields:{...fields},skipped:[...skipped],transcript,effects});
 const finish=(status,{closing=true}={})=>{if(closing)say(c.closing);return result(status)};
 const optedOut=()=>{effects.push('would_record_opt_out');say(localized(c,'ठीक है, आगे कॉल नहीं करेंगे।','Understood. We will not call again.'));return finish('opted_out',{closing:false})};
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
   const response=hear(),k=key(response);
   if(stop.has(k))return optedOut();
   if(c.mode==='conversational'&&faqMap.has(k)){say(faqMap.get(k));say(q.text);continue}
   if(q.optional&&skip.has(k)){skipped.push(q.field);break}
   const parsed=replyValue(q,response),rule=parsed===null?null:q.rules.find(r=>key(r.equals)===key(parsed));
   if(parsed===null||rule?.action==='repeat'){
    if(rule?.reply)say(rule.reply);
    if(attempts>=q.retries){effects.push('would_request_human_review');return finish('needs_review')}
    attempts++;say(retryText());say(q.text);continue;
   }
   fields[q.field]=parsed;
   if(rule){
    say(rule.reply);
    if(rule.action!=='continue'){
     if(rule.action==='callback')effects.push('would_create_callback_task');
     if(rule.action==='transfer')effects.push('would_request_human_transfer');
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
   const answer=hear(),k=key(answer);
   if(stop.has(k))return optedOut();
   if(done.has(k))return finish('completed');
   if(faqMap.has(k)){say(faqMap.get(k));unknownCount=0}
   else {say(unknown());unknownCount++;if(unknownCount>=2){effects.push('would_request_human_review');return finish('needs_review')}}
  }
  return result('awaiting_fictional_reply');
 }
 return finish('completed');
}
