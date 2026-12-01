import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBehaviorConfig,runBehaviorRehearsal,behaviorControlReply} from '../src/ai-behavior-core.mjs';
import {behaviorVoicePlan} from '../src/ai-behavior-voice-plan.mjs';
import {beginBehaviorCall,advanceBehaviorCall,inspectBehaviorCall} from '../src/ai-behavior-call-runtime.mjs';
import {sha256hex} from '../src/core.mjs';
const tenantId='11111111-1111-4111-8111-111111111111',agentId='22222222-2222-4222-8222-222222222222';
const q=(field,text,type='text',extra={})=>({field,text,type,choices:[],when:null,rules:[],retries:1,optional:false,...extra});
const config=(extra={})=>({schemaVersion:1,category:'Automobile',purpose:'Test drive',name:'Fictional AI',mode:'interactive',language:'hi-en',
 greeting:'नमस्ते, मैं AI सहायक हूँ।',information:'',questions:[q('interest','Interested?','yes_no')],faq:[],closing:'धन्यवाद।',
 voice:{delivery:'hybrid',speaker:'default',style:'friendly',pace:0.95,pauseMs:450,bargeIn:true},...extra});
async function pack(raw,revision=1){
 const c=validateBehaviorConfig(raw),plan=await behaviorVoicePlan(c);
 const configDigest=await sha256hex('ar3d:behavior:v1:'+JSON.stringify([tenantId,agentId,revision,JSON.stringify(c)]));
 const manifest={schemaVersion:1,tenantId,agentId,revision,configDigest,
  entries:plan.prompts.map(p=>({promptId:p.id,speechSha256:p.speechSha256,audioSha256:'a'.repeat(64),bytes:4}))};
 return {config:c,manifest,manifestSha256:await sha256hex('ar3d:behavior-pack:v1:'+JSON.stringify(manifest))};
}
const input=(turn,text,recording='a',technicalFailure=false)=>({expectedTurn:turn,transcript:text,recordingSha256:recording.repeat(64),technicalFailure});
test('announcement emits the exact approved clip sequence without an answer or an outbound call',async()=>{
 const p=await pack(config({mode:'announcement',information:'Open on Monday.',questions:[]}));
 const start=await beginBehaviorCall(p);
 assert.deepEqual(start.play,['greeting','information','closing']);assert.equal(start.status,'completed');
 assert.equal(start.expectedField,null);assert.equal(start.dispatchAuthorized,false);
 await assert.rejects(advanceBehaviorCall(p,start.state,input(0,'Yes')),/behavior_call_progress_invalid/);
});
test('conditional calls use exact pinned clips, normalized Hindi answers and callback intent',async()=>{
 const p=await pack(config({mode:'conditional',questions:[
  q('interest','Interested?','yes_no',{rules:[{equals:'no',reply:'Understood.',action:'not_interested'}]}),
  q('budget','Budget?','number',{when:{field:'interest',equals:'yes'}}),
  q('visit','Visit?','yes_no',{rules:[{equals:'yes',reply:'Thank you for your interest.',action:'callback'}]})
 ]}));
 let r=await beginBehaviorCall(p);assert.deepEqual(r.play,['greeting','question_1']);
 r=await advanceBehaviorCall(p,r.state,input(0,'हाँ।'));assert.deepEqual(r.play,['question_2']);
 r=await advanceBehaviorCall(p,r.state,input(1,'₹१५,००,०००','b'));assert.equal(r.fields.budget,'1500000');
 r=await advanceBehaviorCall(p,r.state,input(2,'yes please','c'));
 assert.equal(r.status,'callback_requested');assert.deepEqual(r.play,['question_3_reply_1','closing']);assert.deepEqual(r.effects,['request_callback']);
 assert.deepEqual(r.fields,{interest:'yes',budget:'1500000',visit:'yes'});
 const again=await advanceBehaviorCall(p,r.state,input(2,'yes please','c'));assert.equal(again.replayed,true);assert.equal(again.turn,3);
 await assert.rejects(advanceBehaviorCall(p,r.state,input(2,'no','b')),/behavior_call_progress_invalid/);
 const declined=await advanceBehaviorCall(p,(await beginBehaviorCall(p)).state,input(0,'नहीं'));
 assert.equal(declined.status,'declined');assert.deepEqual(declined.play,['question_1_reply_1','closing']);
 assert.equal(Object.hasOwn(declined.fields,'budget'),false);
});
test('FAQ answers remain approved, clarification is bounded, rejected sensitive speech is not retained',async()=>{
 const p=await pack(config({mode:'conversational',questions:[q('model','Which model?')],faq:[{question:'What are your hours?',answer:'Ten to six.'}]}));
 let r=await beginBehaviorCall(p);
 r=await advanceBehaviorCall(p,r.state,input(0,'what are your hours?'));assert.deepEqual(r.play,['faq_1','question_1']);
 r=await advanceBehaviorCall(p,r.state,input(1,'my password is abc','b'));assert.deepEqual(r.play,['system_retry','question_1']);
 assert.equal(JSON.stringify(r.state).includes('password'),false);
 r=await advanceBehaviorCall(p,r.state,input(2,'Fictional model','c'));assert.deepEqual(r.play,['system_more']);
 r=await advanceBehaviorCall(p,r.state,input(3,'Unapproved question','d'));assert.deepEqual(r.play,['system_unknown','system_more']);
 r=await advanceBehaviorCall(p,r.state,input(4,'Another unknown question','e'));assert.deepEqual(r.play,['system_unknown','closing']);assert.equal(r.status,'needs_review');
 assert.equal(Object.values(r.fields).includes('Another unknown question'),false);
});
test('STOP takes precedence even after technical failure; no new question or raw speech retained',async()=>{
 const p=await pack(config());
 const r=await advanceBehaviorCall(p,(await beginBehaviorCall(p)).state,input(0,'Please do not call me again.','a',true));
 assert.equal(r.status,'opted_out');assert.deepEqual(r.play,['system_optout']);assert.deepEqual(r.effects,['record_opt_out']);assert.equal(r.state.events[0].value,null);
});
test('forged cursor, changed config or manifest, private questions and replayed recordings are refused',async()=>{
 const p=await pack(config()),start=await beginBehaviorCall(p);
 await assert.rejects(inspectBehaviorCall(p,{...start.state,index:1}),/behavior_call_progress_invalid/);
 await assert.rejects(beginBehaviorCall({...p,manifestSha256:'0'.repeat(64)}),/behavior_call_progress_invalid/);
 await assert.rejects(beginBehaviorCall({...p,config:{...p.config,greeting:'Changed'}}),/behavior_call_progress_invalid/);
 await assert.rejects(beginBehaviorCall(await pack(config({questions:[q('account_number','Account?','number')]}))),/behavior_call_private_question_not_supported/);
 await assert.rejects(advanceBehaviorCall(p,start.state,input(1,'yes')),/behavior_call_progress_invalid/);
 const next=await advanceBehaviorCall(p,start.state,input(0,'yes'));
 assert.equal(next.status,'completed');
 await assert.rejects(inspectBehaviorCall(await pack(config(),2),next.state),/behavior_call_progress_invalid/);
});

test('versioned FAQ aliases play only the saved answer, preserve the next field and support natural number and date replies',async()=>{
 const c=config({mode:'conversational',questions:[q('budget','Budget?','number'),q('visit_date','Which date?','date')],
  faq:[{question:'What are the opening hours?',answer:'Ten to six.',aliases:['कितने बजे खुलते हैं?','showroom kab khulta hai?']}]});
 const p=await pack(c);
 let r=await beginBehaviorCall(p);
 r=await advanceBehaviorCall(p,r.state,input(0,'showroom kab khulta hai?'));assert.deepEqual(r.play,['faq_1','question_1']);
 assert.equal(r.expectedField,'budget');
 r=await advanceBehaviorCall(p,r.state,input(1,'पंद्रह लाख रुपये','b'));assert.equal(r.fields.budget,'1500000');
 r=await advanceBehaviorCall(p,r.state,input(2,'15 दिसंबर 2026','c'));assert.equal(r.fields.visit_date,'2026-12-15');
 assert.deepEqual(r.play,['system_more']);
 r=await advanceBehaviorCall(p,r.state,input(3,'मुझे अब कॉल नहीं चाहिए','d'));assert.equal(r.status,'opted_out');
 assert.deepEqual(r.play,['system_optout']);
 assert.equal(JSON.stringify(r.state).includes('showroom kab'),false);
});
test('already approved legacy package JSON and audio hashes remain identical when aliases are absent',async()=>{
 const raw=config({mode:'conversational',questions:[],faq:[{question:'What are your hours?',answer:'Ten to six.'}]});
 const p=await pack(raw),checked=validateBehaviorConfig(raw);
 assert.deepEqual(Object.keys(checked.faq[0]),['question','answer']);
 assert.equal(JSON.stringify(checked),JSON.stringify(raw));
 const next=await pack({...raw,faq:[{...raw.faq[0],aliases:['आपके खुलने का समय क्या है?']}]});
 assert.notEqual(p.manifest.configDigest,next.manifest.configDigest);
 assert.deepEqual(p.manifest.entries,next.manifest.entries);
 assert.notEqual(p.manifestSha256,next.manifestSha256);
 const r=await beginBehaviorCall(p);
 await assert.rejects(inspectBehaviorCall(next,r.state),/behavior_call_progress_invalid/);
});

test('bounded FAQ retrieval is pinned to a specific config and reuses exactly the reviewed audio',async()=>{
 const old=config({mode:'conversational',questions:[],faq:[{question:'Where is your showroom?',answer:'City center.'}]});
 const next={...old,faq:[{...old.faq[0],retrievalVersion:1}]};
 const a=await pack(old),b=await pack(next,2);
 assert.notEqual(a.manifest.configDigest,b.manifest.configDigest);
 assert.deepEqual(a.manifest.entries,b.manifest.entries);
 let r=await beginBehaviorCall(a);r=await advanceBehaviorCall(a,r.state,input(0,'please showroom where'));
 assert.deepEqual(r.play,['system_unknown','system_more']);
 r=await beginBehaviorCall(b);r=await advanceBehaviorCall(b,r.state,input(0,'please showroom where'));
 assert.deepEqual(r.play,['faq_1','system_more']);assert.equal(r.state.events[0].kind,'faq');
 assert.equal(JSON.stringify(r.state).includes('please showroom'),false);
});

test('FAQ-only conversation reprompts with approved audio and accepts natural negative replies as a closing, not opt-out',async()=>{
 const p=await pack(config({mode:'conversational',questions:[q('interest','Interested?','yes_no')],faq:[{question:'What are your hours?',answer:'Ten to six.'}]}));
 let r=await beginBehaviorCall(p);
 r=await advanceBehaviorCall(p,r.state,input(0,'yes'));assert.deepEqual(r.play,['system_more']);
 r=await advanceBehaviorCall(p,r.state,input(1,'What are your hours?','b'));assert.deepEqual(r.play,['faq_1','system_more']);
 r=await advanceBehaviorCall(p,r.state,input(2,'Unknown detail','c'));assert.deepEqual(r.play,['system_unknown','system_more']);
 assert.equal(r.expectedField,'faq');assert.deepEqual(r.fields,{interest:'yes'});
 const saved=r.state;
 for(const phrase of ['no','no thank you','नहीं जी','nahi ji']){
  const ended=await advanceBehaviorCall(p,saved,input(3,phrase,'d'));
  assert.equal(ended.status,'completed');assert.deepEqual(ended.play,['closing']);assert.deepEqual(ended.effects,[]);assert.equal(ended.state.events.at(-1).kind,'end');
 }
 const stop=await advanceBehaviorCall(p,saved,input(3,'Please do not call me again','e'));
 assert.equal(stop.status,'opted_out');assert.deepEqual(stop.effects,['record_opt_out']);
});

 test('unapproved customer questions do not populate CRM fields and historical pinned answers remain readable',async()=>{
 const p=await pack(config({mode:'conversational',questions:[q('location','Which location?','text',{retries:2})],faq:[{question:'showroom kab khulta hai',answer:'Ten to six.'}]}));
 let r=await beginBehaviorCall(p);
 // Historical progress may contain a text answer accepted before the guard.
 const legacy={...r.state,events:[{recordingSha256:'f'.repeat(64),kind:'answer',value:'parking kaha hai'}]};
 assert.equal((await inspectBehaviorCall(p,legacy)).fields.location,'parking kaha hai');
 r=await advanceBehaviorCall(p,r.state,input(0,'plot kitna bada hai'));
 assert.deepEqual(r.fields,{});assert.deepEqual(r.play,['system_retry','question_1']);assert.equal(r.state.events[0].value,null);
 r=await advanceBehaviorCall(p,r.state,input(1,'showroom kab khulta hai','b'));assert.deepEqual(r.fields,{});assert.deepEqual(r.play,['faq_1','question_1']);
 r=await advanceBehaviorCall(p,r.state,input(2,'Bhilai','c'));assert.deepEqual(r.fields,{location:'Bhilai'});assert.equal(r.expectedField,'faq');
 });

test('reviewed bilingual FAQ and typed answer variants preserve exact clips, pinned state and CRM values',async()=>{
 const raw=config({mode:'conversational',questions:[q('interest','Interested?','yes_no',{answerAliases:[{phrase:'mujhe chahiye',value:'yes'}]}),q('type','Which type?','choice',{choices:['Plot','Flat'],when:{field:'interest',equals:'yes'},answerAliases:[{phrase:'जमीन चाहिए',value:'Plot'}]})],faq:[{question:'Where is the showroom?',answer:'City center.',retrievalVersion:2}]});
 const p=await pack(raw),old=await pack({...raw,questions:raw.questions.map(({answerAliases,...q})=>q),faq:[{question:raw.faq[0].question,answer:raw.faq[0].answer}]});
 assert.notEqual(p.manifest.configDigest,old.manifest.configDigest);assert.deepEqual(p.manifest.entries,old.manifest.entries);
 let result=await beginBehaviorCall(p);
 result=await advanceBehaviorCall(p,result.state,input(0,'शोरूम कहाँ है'));assert.deepEqual(result.play,['faq_1','question_1']);
 result=await advanceBehaviorCall(p,result.state,input(1,'mujhe chahiye','b'));assert.deepEqual(result.fields,{interest:'yes'});
 result=await advanceBehaviorCall(p,result.state,input(2,'जमीन चाहिए','c'));assert.deepEqual(result.fields,{interest:'yes',type:'Plot'});
 assert.equal(JSON.stringify(result.state).includes('mujhe chahiye'),false);assert.equal(JSON.stringify(result.state).includes('जमीन चाहिए'),false);
 assert.deepEqual((await inspectBehaviorCall(p,result.state)).fields,result.fields);
});

test('contextual follow-ups are derived only from persisted prior FAQ, never stored as CRM text without context',async()=>{
 const raw=config({mode:'conversational',questions:[q('location','Preferred location?','text',{retries:2})],faq:[
  {question:'Where is Alpha?',answer:'Durg',context:{topic:'alpha',followUps:[]}},
  {question:'What is the size of Alpha?',answer:'1000 square feet',context:{topic:'alpha',followUps:['और इसका साइज?']}},
  {question:'Where is Beta?',answer:'Bhilai',context:{topic:'beta',followUps:[]}},
  {question:'What is the size of Beta?',answer:'2000 square feet',context:{topic:'beta',followUps:['और इसका साइज?']}}
 ]});
 const p=await pack(raw),old=await pack({...raw,faq:raw.faq.map(({context,...f})=>f)});
 assert.notEqual(p.manifest.configDigest,old.manifest.configDigest);assert.deepEqual(p.manifest.entries,old.manifest.entries);
 let result=await beginBehaviorCall(p);
 result=await advanceBehaviorCall(p,result.state,input(0,'और इसका साइज'));assert.deepEqual(result.fields,{});assert.deepEqual(result.play,['system_retry','question_1']);
 result=await advanceBehaviorCall(p,result.state,input(1,'Where is Alpha?','b'));assert.deepEqual(result.play,['faq_1','question_1']);
 result=await advanceBehaviorCall(p,result.state,input(2,'और इसका साइज','c'));assert.deepEqual(result.play,['faq_2','question_1']);
 result=await advanceBehaviorCall(p,result.state,input(3,'Where is Beta?','d'));assert.deepEqual(result.play,['faq_3','question_1']);
 result=await advanceBehaviorCall(p,result.state,input(4,'और इसका साइज','e'));assert.deepEqual(result.play,['faq_4','question_1']);
 result=await advanceBehaviorCall(p,result.state,input(5,'Durg','f'));assert.deepEqual(result.fields,{location:'Durg'});assert.deepEqual(result.play,['system_more']);
 result=await advanceBehaviorCall(p,result.state,input(6,'और इसका साइज','1'));assert.deepEqual(result.play,['system_unknown','system_more']);
 assert.deepEqual((await inspectBehaviorCall(p,result.state)).fields,{location:'Durg'});
 assert.equal(JSON.stringify(result.state).includes('और इसका साइज'),false);
 const stop=await advanceBehaviorCall(p,result.state,input(7,'Stop calling','2'));assert.equal(stop.status,'opted_out');
});

test('direct human requests bypass generic answers and create only existing CRM followup outcomes',async()=>{
 const p=await pack(config({mode:'conversational',questions:[q('location','Which location?','text',{retries:2})],faq:[{question:'Where is the showroom?',answer:'City center.'}]}));
 const start=await beginBehaviorCall(p);
 for(const speech of ['I want to talk to a human.','मुझे किसी इंसान से बात करनी है।','mujhe agent se baat karni hai']){
  const r=await advanceBehaviorCall(p,start.state,input(0,speech));
  assert.equal(r.status,'transfer_requested');assert.deepEqual(r.effects,['request_human_transfer']);assert.deepEqual(r.fields,{});assert.deepEqual(r.play,['closing']);
  assert.equal(r.state.events[0].value,null);assert.equal(r.state.events[0].kind,'human_transfer');
  assert.deepEqual((await inspectBehaviorCall(p,r.state)).effects,r.effects);
  assert.equal(r.dispatchAuthorized,false);assert.equal(r.providerRequests,0);
 }
 for(const speech of ['Please call me back','मुझे बाद में कॉल करना','baad me call karo']){
  const r=await advanceBehaviorCall(p,start.state,input(0,speech));
  assert.equal(r.status,'callback_requested');assert.deepEqual(r.effects,['request_callback']);assert.deepEqual(r.fields,{});assert.deepEqual(r.play,['closing']);
  assert.equal(r.state.events[0].value,null);assert.equal(r.state.events[0].kind,'callback');
 }
 const stopped=await advanceBehaviorCall(p,start.state,input(0,'Stop calling. Please call me back.'));
 assert.equal(stopped.status,'opted_out');assert.deepEqual(stopped.effects,['record_opt_out']);
 for(const speech of ['I do not want to talk to a human','मुझे एजेंट से बात नहीं करनी है','agent se baat nahi karni hai','Can an agent provide a discount?']){
  const r=await advanceBehaviorCall(p,start.state,input(0,speech));
  assert.ok(!r.effects.includes('request_human_transfer'));assert.ok(!r.effects.includes('request_callback'));
 }
 const failed=await advanceBehaviorCall(p,start.state,input(0,'please call me back','a',true));
 assert.equal(failed.status,'needs_review');assert.deepEqual(failed.effects,['request_human_review']);
});

test('new reviewed assistance acknowledgement clips match rehearsal and leave historical audio packages unchanged',async()=>{
 const raw=config({mode:'conversational',questions:[q('location','Which location?','text',{retries:2})],faq:[{question:'Where is the showroom located?',answer:'Central area.',retrievalVersion:3}]});
 const old=await pack(raw),updated={...raw,voice:{...raw.voice,controlReplyVersion:1}},p=await pack(updated,2);
 assert.notEqual(p.manifest.configDigest,old.manifest.configDigest);
 assert.ok(p.manifest.entries.some(x=>x.promptId==='system_callback'));assert.ok(p.manifest.entries.some(x=>x.promptId==='system_handoff'));
 assert.ok(!old.manifest.entries.some(x=>x.promptId==='system_callback'));
 for(const [phrase,kind,status,clip] of [['Could you connect me to a real person?','human_transfer','transfer_requested','system_handoff'],['Could you call me back tomorrow?','callback','callback_requested','system_callback']]){
  const start=await beginBehaviorCall(p),r=await advanceBehaviorCall(p,start.state,input(0,phrase));
  assert.equal(r.status,status);assert.deepEqual(r.play,[clip,'closing']);assert.deepEqual(r.fields,{});
  const rehearsal=runBehaviorRehearsal(updated,{answers:[phrase]});
  assert.equal(rehearsal.status,status);assert.deepEqual(rehearsal.fields,{});assert.ok(rehearsal.transcript.some(x=>x.text===behaviorControlReply(raw.language,kind)));
  assert.deepEqual((await inspectBehaviorCall(p,r.state)).play,r.play);
 }
 const start=await beginBehaviorCall(p),r=await advanceBehaviorCall(p,start.state,input(0,'How can I reach the showroom?'));
 assert.deepEqual(r.play,['faq_1','question_1']);
 const negative=await advanceBehaviorCall(p,start.state,input(0,'I do not want to talk to a human'));
 assert.deepEqual(negative.fields,{});
 assert.deepEqual((await advanceBehaviorCall(old,(await beginBehaviorCall(old)).state,input(0,'Please call me back'))).play,['closing']);
 const stop=await advanceBehaviorCall(p,start.state,input(0,'Stop calling. Please call me back.'));
 assert.deepEqual(stop.play,['system_optout']);
});

test('multiple approved questions and exact repeat preserve field position, audio order and frozen state',async()=>{
 const raw=config({mode:'conversational',questions:[q('interest','Interested?','yes_no')],faq:[
  {question:'Where is the showroom?',answer:'City center.'},
  {question:'What are your hours?',answer:'Ten to six.'},
  {question:'What is the parking policy?',answer:'Visitors may park outside.'}
 ]});
 const p=await pack(raw);let r=await beginBehaviorCall(p);
 const query='Where is the showroom? And what are your hours?';
 r=await advanceBehaviorCall(p,r.state,input(0,query));
 assert.deepEqual(r.play,['faq_1','faq_2','question_1']);assert.deepEqual(r.fields,{});
 assert.deepEqual(r.state.events[0].value,[0,1]);assert.equal(r.state.events[0].kind,'faq_multi');
 assert.deepEqual((await inspectBehaviorCall(p,r.state)).play,r.play);
 r=await advanceBehaviorCall(p,r.state,input(1,'Please repeat the answer','b'));
 assert.deepEqual(r.play,['faq_1','faq_2','question_1']);assert.equal(r.turn,2);
 r=await advanceBehaviorCall(p,r.state,input(2,'yes','c'));assert.deepEqual(r.fields,{interest:'yes'});
 r=await advanceBehaviorCall(p,r.state,input(3,'yes please','d'));assert.deepEqual(r.play,['system_more']);
 r=await advanceBehaviorCall(p,r.state,input(4,'What are your hours? और Where is the showroom?','e'));
 assert.deepEqual(r.play,['faq_2','faq_1','system_more']);
 assert.equal(JSON.stringify(r.state).includes(query),false);
 const rehearsal=runBehaviorRehearsal(raw,{answers:[query,'Please repeat the answer','yes','yes please']});
 assert.deepEqual(rehearsal.fields,{interest:'yes'});
 assert.equal(rehearsal.transcript.filter(x=>x.text==='City center.').length,2);
 assert.equal(rehearsal.transcript.filter(x=>x.text==='Ten to six.').length,2);
 assert.ok(!rehearsal.transcript.some(x=>x.text.includes('approved information')));
 for(const bad of [[0,0],[0,99],[0],[0,1,2,1],['0',1]]){
  const state={...r.state,events:r.state.events.map((e,i)=>i===0?{...e,value:bad}:e)};
  await assert.rejects(inspectBehaviorCall(p,state),/behavior_call_progress_invalid/);
 }
});
test('compound questions with unknown, repeated, ambiguous or opt-out clauses never speak a partial answer',async()=>{
 const p=await pack(config({mode:'conversational',questions:[q('interest','Interested?','yes_no')],faq:[{question:'Where is the showroom?',answer:'City center.'},{question:'What are your hours?',answer:'Ten to six.'}]}));
 const start=await beginBehaviorCall(p);
 for(const s of ['Where is the showroom? What is my account balance?','Where is the showroom? And where is the showroom?','Where is the showroom? Can I get a discount?','Where is the showroom? What are your hours? Where is the showroom? What are your hours?']){
  const r=await advanceBehaviorCall(p,start.state,input(0,s));
  assert.deepEqual(r.fields,{});assert.ok(!r.play.some(x=>x.startsWith('faq_')),s);
 }
 const stop=await advanceBehaviorCall(p,start.state,input(0,'Where is the showroom? Do not call again. Do not call me.'));
 assert.equal(stop.status,'opted_out');assert.deepEqual(stop.play,['system_optout']);
});

test('same-turn reviewed topic follow-up preserves audio order, frozen progress and opt-out priority',async()=>{
 const raw=config({mode:'conversational',questions:[q('location','Preferred location?','text',{retries:2})],faq:[
  {question:'Where is Alpha?',answer:'Durg',context:{topic:'alpha',followUps:[]}},
  {question:'What is the size of Alpha?',answer:'1000 square feet',context:{topic:'alpha',followUps:['और इसका साइज?','What is its size?']}},
  {question:'Where is Beta?',answer:'Bhilai',context:{topic:'beta',followUps:[]}},
  {question:'What is the size of Beta?',answer:'2000 square feet',context:{topic:'beta',followUps:['और इसका साइज?','What is its size?']}}
 ]});
 const p=await pack(raw),start=await beginBehaviorCall(p);
 const phrase='Where is Beta? और इसका साइज?';
 const r=await advanceBehaviorCall(p,start.state,input(0,phrase));
 assert.deepEqual(r.play,['faq_3','faq_4','question_1']);assert.deepEqual(r.fields,{});
 assert.deepEqual(r.state.events[0].value,[2,3]);assert.equal(JSON.stringify(r.state).includes(phrase),false);
 assert.deepEqual((await inspectBehaviorCall(p,r.state)).play,r.play);
 const rehearsal=runBehaviorRehearsal(raw,{answers:[phrase]});
 assert.ok(rehearsal.transcript.some(x=>x.text==='2000 square feet'));
 assert.ok(!rehearsal.transcript.some(x=>x.text==='1000 square feet'));
 const stop=await advanceBehaviorCall(p,start.state,input(0,'Where is Alpha? आगे से मेरे नंबर पर फोन न करें।','b',true));
 assert.equal(stop.status,'opted_out');assert.deepEqual(stop.effects,['record_opt_out']);assert.deepEqual(stop.play,['system_optout']);
});
