// Deterministic server-side call-turn interpreter for an approved, pinned audio package.
// No provider calls, dial authorization, CRM side effects or trust in caller-supplied cursor.
// A carrier adapter must authenticate callbacks, check consent/funding and persist CAS state.
import {validateBehaviorConfig} from './ai-behavior-core.mjs';
import {behaviorVoicePlan} from './ai-behavior-voice-plan.mjs';
import {sha256hex} from './core.mjs';
import {behaviorStopRequested,behaviorEndRequested,behaviorRepeatRequested,behaviorSkipRequested,normalizeBehaviorAnswer,matchBehaviorKnowledgeTurn,behaviorFaqContinue,behaviorContextOnlyQuestion,behaviorDirectHumanRequest,semanticQuestionCandidates} from './ai-behavior-language.mjs';
const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const invalid=()=>{throw Error('behavior_call_progress_invalid')};
const bad=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const privateValue=/(?:[\d०-९][\s-]?){8}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:otp|password|cvv|aadhaar|aadhar|pin number|account number)\b|ओटीपी|पासवर्ड|आधार/iu;
const privateField=/(?:^|_)(?:otp|password|passcode|pin|cvv|aadhaar|aadhar|ssn|account_number|card_number|phone_number|mobile|email|diagnosis)(?:_|$)/i;
const norm=x=>x.normalize('NFKC').trim().replace(/[।.!?,;:]+$/u,'').trim().replace(/\s+/g,' ').toLowerCase();
const stop=/(?:\bstop calling\b|\bdo not call\b|\bdon['’]?t call\b|\bremove my number\b|\bunsubscribe\b|कॉल मत|फोन मत|नंबर हटा|नम्बर हटा|(?:call|phone)\s+(?:mat|nahi|nahin)\s+kar|(?:कॉल|फोन)\s+बंद)/iu;
const end=/^(?:hang up|end call|not interested|no more questions|done|bye|बात नहीं करनी|अभी बात नहीं करनी|रुचि नहीं है|अलविदा|बस|और कुछ नहीं)$/iu;
const repeat=/^(?:repeat|again|say again|pardon|hello|hi|दोबारा बोलिए|फिर से पूछिए|सुनाई नहीं दिया|हेलो|नमस्ते|हम्म)$/iu;
const skip=/^(?:skip|skip question|छोड़िए|छोड़ दो|नहीं बताना)$/iu;
const yes=new Set(['yes','y','yes please','हाँ','हां','जी हाँ','जी हां','जी','haan','han','ha']);
const no=new Set(['no','n','no thanks','नहीं','नही','जी नहीं','जी नही','nahi','nahin']);
export const behaviorCallStopRequested=s=>typeof s==='string'&&(stop.test(s)||behaviorStopRequested(s));
const maxTurns=60;
const asciiDigits=x=>x.replace(/[०-९]/g,d=>String(d.charCodeAt(0)-0x966));
function normalized(q,s){
 if(typeof s!=='string'||s.length>160||bad.test(s)||!s.trim())return null;
 const n=norm(s);
 if(q.type==='yes_no')return yes.has(n)?'yes':no.has(n)?'no':null;
 if(q.type==='choice')return q.choices.find(x=>norm(x)===n)??null;
 if(q.type==='number'){
  let number=asciiDigits(n).replace(/^(?:₹|inr\s+|rs\.?\s+)/u,'').trim();
  if(/^\d{1,3}(?:,\d{3})+(?:\.\d{1,4})?$/.test(number)||/^\d{1,2}(?:,\d{2})*,\d{3}(?:\.\d{1,4})?$/.test(number))number=number.replaceAll(',','');
  return /^-?\d{1,12}(?:\.\d{1,4})?$/.test(number)?String(Number(number)):null;
 }
 if(q.type==='date'){
  const v=asciiDigits(n);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;
  const d=new Date(v+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v?v:null;
 }
 if(privateValue.test(s)||/[?？]/u.test(s)||/^(?:what|when|where|why|how|can you|could you|क्या|क्यों|कब|कहाँ|कैसे)\s/iu.test(s.trim()))return null;
 return s.normalize('NFC').trim();
}
function validateGeneralConfig(raw){
 const c=validateBehaviorConfig(raw);
 // General runtime only. Private financial/medical disclosures remain in
 // the independently verified data path, not a free-text script.
 if(c.questions.some(q=>privateField.test(q.field)||/\b(?:otp|password|cvv|aadhaar|aadhar|pin number|account number|card number)\b|ओटीपी|पासवर्ड|आधार/iu.test(q.text)))
  throw Error('behavior_call_private_question_not_supported');
 return c;
}
export async function validateCallPack(pack){
 const c=validateGeneralConfig(pack?.config),m=pack?.manifest;
 const keys=['schemaVersion','tenantId','agentId','revision','configDigest','entries'];
 if(digest(m?.ownerScopeHash))keys.push('ownerScopeHash');
 if(!exact(m,keys)||m.schemaVersion!==1||!uuid(m.tenantId)||!uuid(m.agentId)||
  !Number.isInteger(m.revision)||m.revision<1||m.revision>100||!digest(m.configDigest)||!digest(pack.manifestSha256)||!Array.isArray(m.entries))invalid();
 if(await sha256hex('ar3d:behavior:v1:'+JSON.stringify([m.tenantId,m.agentId,m.revision,JSON.stringify(c)]))!==m.configDigest||
  await sha256hex('ar3d:behavior-pack:v1:'+JSON.stringify(m))!==pack.manifestSha256)invalid();
 const plan=await behaviorVoicePlan(c);
 if(plan.prompts.length!==m.entries.length||m.entries.some((e,i)=>!exact(e,['promptId','speechSha256','audioSha256','bytes'])||e.promptId!==plan.prompts[i].id||
  e.speechSha256!==plan.prompts[i].speechSha256||!digest(e.audioSha256)||!Number.isInteger(e.bytes)||e.bytes<4||e.bytes>524288))invalid();
 return {config:c,pin:{tenantId:m.tenantId,agentId:m.agentId,revision:m.revision,configDigest:m.configDigest,manifestDigest:pack.manifestSha256},prompts:new Set(m.entries.map(e=>e.promptId))};
}
function render(c,events){
 let index=0,attempt=0,faqUnknown=0,phase='active',waiting=null;
 const fields=Object.create(null),skipped=[],effects=[];
 let speak=['greeting',...(c.information?['information']:[])];
 const questionId=()=> 'question_'+(index+1);
 const closing=status=>{phase=status;waiting=null;speak.push('closing')};
 const review=()=>{effects.push('request_human_review');closing('needs_review')};
 function seek(){
  while(index<c.questions.length){
   const q=c.questions[index];
   if(!q.when||Object.hasOwn(fields,q.when.field)&&norm(fields[q.when.field])===norm(q.when.equals)){
    waiting=q.field;speak.push(questionId());return;
   }
   skipped.push(q.field);index++;
  }
  if(c.mode==='conversational'&&c.faq.length){waiting='faq';speak.push('system_more');return}
  closing('completed');
 }
 if(c.mode==='announcement')closing('completed');else seek();
 for(const [i,event] of events.entries()){
  if(phase!=='active'||i>=maxTurns||!exact(event,['recordingSha256','kind','value'])||!digest(event.recordingSha256))invalid();
  speak=[];
  const q=index<c.questions.length?c.questions[index]:null;
  if(event.kind==='optout'&&event.value===null){phase='opted_out';waiting=null;effects.push('record_opt_out');speak=['system_optout'];continue}
  if(event.kind==='end'&&event.value===null){closing(q?'declined':'completed');continue}
  if(event.kind==='failure'&&event.value===null){review();continue}
  if(event.kind==='human_transfer'&&event.value===null){effects.push('request_human_transfer');if(c.voice.controlReplyVersion===1)speak.push('system_handoff');closing('transfer_requested');continue}
  if(event.kind==='callback'&&event.value===null){effects.push('request_callback');if(c.voice.controlReplyVersion===1)speak.push('system_callback');closing('callback_requested');continue}
  const faqIndices=event.kind==='faq'&&Number.isInteger(event.value)?[event.value]:event.kind==='faq_multi'&&Array.isArray(event.value)&&event.value.length>=2&&event.value.length<=3?event.value:null;
  if(faqIndices&&faqIndices.every(v=>Number.isInteger(v)&&v>=0&&v<c.faq.length)&&new Set(faqIndices).size===faqIndices.length&&c.mode==='conversational'){
   speak.push(...faqIndices.map(v=>'faq_'+(v+1)));faqUnknown=0;
   // Keep the approved follow-up cue audible in the FAQ-only phase.
   // The realtime bridge treats this cue as the current question.
   speak.push(q?questionId():'system_more');
  }else if(!q&&c.mode==='conversational'&&event.kind==='faq_continue'&&event.value===null){
   speak.push('system_more');
  }else if(q&&event.kind==='skip'&&event.value===null&&q.optional){
   skipped.push(q.field);index++;attempt=0;seek();
  }else if(q){
   if(!['answer','retry'].includes(event.kind)||event.kind==='retry'&&event.value!==null||event.kind==='answer'&&(normalized(q,event.value)!==event.value||typeof event.value!=='string'||stop.test(event.value)))invalid();
   const value=event.kind==='answer'?event.value:null;
   const ruleIndex=value===null?-1:q.rules.findIndex(r=>norm(r.equals)===norm(value)),rule=q.rules[ruleIndex];
   if(rule?.reply)speak.push(questionId()+'_reply_'+(ruleIndex+1));
   if(value===null||rule?.action==='repeat'){
    if(attempt>=q.retries)review();
    else{attempt++;speak.push('system_retry',questionId())}
   }else{
    fields[q.field]=value;
    if(rule&&rule.action!=='continue'){
     if(rule.action==='callback'){effects.push('request_callback');if(c.voice.controlReplyVersion===1)speak.push('system_callback');closing('callback_requested')}
     else if(rule.action==='transfer'){effects.push('request_human_transfer');if(c.voice.controlReplyVersion===1)speak.push('system_handoff');closing('transfer_requested')}
     else if(rule.action==='not_interested'){effects.push('mark_not_interested');closing('declined')}
     else if(rule.action==='needs_review')review();
     else closing('completed');
    }else{index++;attempt=0;seek()}
   }
  }else if(c.mode==='conversational'&&event.kind==='retry'&&event.value===null){
   speak.push('system_unknown');faqUnknown++;
   if(faqUnknown>=2)review();else speak.push('system_more');
  }else invalid();
  if(phase==='active'&&i+1===maxTurns)review();
 }
 return {status:phase==='active'?'awaiting_reply':phase,expectedField:waiting,turn:events.length,play:speak,fields:{...fields},skipped,effects,index,attempt};
}
function validateState(p,state){
 if(!exact(state,['schemaVersion','pin','events'])||state.schemaVersion!==1||JSON.stringify(state.pin)!==JSON.stringify(p.pin)||
  !Array.isArray(state.events)||state.events.length>maxTurns||new Set(state.events.map(e=>e?.recordingSha256)).size!==state.events.length)invalid();
 const view=render(p.config,state.events);
 if(view.play.some(id=>!p.prompts.has(id)))invalid();
 return view;
}
export async function beginBehaviorCall(pack){
 const p=await validateCallPack(pack);
 const state={schemaVersion:1,pin:p.pin,events:[]};
 return {state,...validateState(p,state),providerRequests:0,dispatchAuthorized:false};
}
// Persist the returned state in one compare-and-set transaction. A repeated
// recording cannot become a new turn. The caller adapter must claim before STT.
export async function advanceBehaviorCall(pack,state,input,{semanticIndex=null}={}){
 const p=await validateCallPack(pack),view=validateState(p,state);
 if(!exact(input,['expectedTurn','recordingSha256','transcript','technicalFailure'])||!Number.isInteger(input.expectedTurn)||!digest(input.recordingSha256)||typeof input.technicalFailure!=='boolean')invalid();
 if(state.events.some(e=>e.recordingSha256===input.recordingSha256)){
  if(state.events.at(-1)?.recordingSha256===input.recordingSha256&&input.expectedTurn===state.events.length-1)
   return {state,...view,replayed:true,providerRequests:0,dispatchAuthorized:false};
  invalid();
 }
 if(view.status!=='awaiting_reply'||input.expectedTurn!==view.turn)invalid();
 const c=p.config,q=c.questions[view.index],bounded=typeof input.transcript==='string'&&input.transcript.length<=2000&&!bad.test(input.transcript)?input.transcript.trim():'',speech=bounded.length<=160?bounded:'';
 const n=norm(speech);
 let kind='retry',value=null;
 if(bounded&&behaviorCallStopRequested(bounded))kind='optout';
 else if(input.technicalFailure)kind='failure';
 else if(behaviorDirectHumanRequest(speech))kind=behaviorDirectHumanRequest(speech);
 else if(end.test(n)||behaviorEndRequested(speech)||!q&&c.mode==='conversational'&&normalizeBehaviorAnswer({type:'yes_no'},speech)==='no')kind='end';
 else {
  // Derive the scoped topic from the immediately preceding persisted event.
  // Do not trust a client-supplied topic or keep context after an answer/retry.
  const previous=state.events.at(-1),previousFaq=previous?.kind==='faq'?[previous.value]:previous?.kind==='faq_multi'?previous.value:[];
  const faq=c.mode==='conversational'?matchBehaviorKnowledgeTurn(c.faq,speech,previousFaq):[];
  if(faq.length){kind=faq.length===1?'faq':'faq_multi';value=faq.length===1?faq[0]:faq}
  else if(!q&&c.mode==='conversational'&&behaviorFaqContinue(speech)){kind='faq_continue'}
  else if(q?.optional&&(skip.test(n)||behaviorSkipRequested(speech)))kind='skip';
  else if(q&&!behaviorContextOnlyQuestion(c.faq,speech)&&!repeat.test(n)&&!skip.test(n)&&!behaviorRepeatRequested(speech)&&!behaviorSkipRequested(speech)){
   const v=normalizeBehaviorAnswer(q,speech);
   // Validate canonical recorded values using the historical event contract.
   // Old pinned sessions and already stored progress remain readable.
   if(v!==null&&normalized(q,v)===v){kind='answer';value=v}
  }
 }
 if(kind==='retry'&&c.voice.semanticVersion===1&&c.mode==='conversational'&&Number.isInteger(semanticIndex)&&semanticQuestionCandidates(c.faq,speech).some(x=>x.index===semanticIndex)){kind='faq';value=semanticIndex}
 const next={...state,events:[...state.events,{recordingSha256:input.recordingSha256,kind,value}]};
 return {state:next,...validateState(p,next),replayed:false,providerRequests:0,dispatchAuthorized:false};
}
export async function inspectBehaviorCall(pack,state){
 const p=await validateCallPack(pack);
 return validateState(p,state);
}
