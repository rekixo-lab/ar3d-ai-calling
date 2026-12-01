import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBehaviorConfig,runBehaviorRehearsal} from '../src/ai-behavior-core.mjs';
const q=(field,text,type='text',extra={})=>({field,text,type,choices:[],when:null,rules:[],retries:1,optional:false,...extra});
const config=(extra={})=>({schemaVersion:1,category:'Custom automobile business',purpose:'Test drive enquiry',name:'AI Assistant',mode:'interactive',language:'hi-en',
 greeting:'नमस्ते, मैं आपकी AI सहायक हूँ।',information:'',questions:[q('model','Which model?')],faq:[],closing:'धन्यवाद।',
 voice:{delivery:'hybrid',speaker:'default',style:'friendly',pace:0.95,pauseMs:450,bargeIn:true},...extra});
test('announcement has no business questions and hybrid gives information before asking',()=>{
 const notice=config({mode:'announcement',information:'Service is scheduled for Monday.',questions:[]});
 const r=runBehaviorRehearsal(notice);
 assert.equal(r.status,'completed');assert.equal(r.answersUsed,0);assert.deepEqual(r.fields,{});
 assert.equal(r.transcript[1].text,notice.information);
 assert.equal(r.providerRequests,0);assert.equal(r.crmMutations,0);assert.equal(r.walletCharges,0);
 assert.throws(()=>validateBehaviorConfig({...notice,questions:[q('x','Question?')]}),/announcement_requires_information_only/);
 const hybrid=config({mode:'hybrid',information:'Our showroom opens at ten.'});
 const h=runBehaviorRehearsal(hybrid);
 assert.equal(h.expectedField,'model');assert.deepEqual(h.transcript.map(t=>t.text),[hybrid.greeting,hybrid.information,hybrid.questions[0].text]);
});
test('conditional mode routes answers, skips irrelevant fields and emits only hypothetical actions',()=>{
 const c=config({mode:'conditional',questions:[
  q('interest','Interested?','yes_no',{rules:[{equals:'no',reply:'Okay.',action:'not_interested'}]}),
  q('budget','Budget?','number',{when:{field:'interest',equals:'yes'}}),
  q('visit','Visit?','yes_no',{rules:[{equals:'yes',reply:'Thank you.',action:'callback'}]})
 ]});
 const positive=runBehaviorRehearsal(c,{answers:['हाँ','1500000','yes']});
 assert.deepEqual(positive.fields,{interest:'yes',budget:'1500000',visit:'yes'});
 assert.deepEqual(positive.effects,['would_create_callback_task']);assert.equal(positive.status,'callback');
 const negative=runBehaviorRehearsal(c,{answers:['नहीं']});
 assert.equal(negative.status,'not_interested');assert.equal(negative.answersUsed,1);assert.ok(!negative.transcript.some(t=>t.text==='Budget?'));
 const s=runBehaviorRehearsal(config({mode:'conditional',questions:[
  q('interest','Interested?','yes_no'),q('budget','Budget?','number',{when:{field:'interest',equals:'yes'}}),q('model','Model?')
 ]}),{answers:['no','Fictional model']});
 assert.deepEqual(s.skipped,['budget']);assert.deepEqual(s.fields,{interest:'no',model:'Fictional model'});
 assert.equal(s.status,'completed');
});
test('typed answers, retries and explicit opt out never invent or store a real outcome',()=>{
 const c=config({questions:[q('date','Date?','date'),q('model','Model?','choice',{choices:['A','B'],optional:true})]});
 const r=runBehaviorRehearsal(c,{answers:['2027-02-30','2027-02-28','skip']});
 assert.deepEqual(r.fields,{date:'2027-02-28'});assert.deepEqual(r.skipped,['model']);
 const failure=runBehaviorRehearsal(c,{answers:['bad','bad']});
 assert.equal(failure.status,'needs_review');assert.deepEqual(failure.fields,{});assert.equal(failure.answersUsed,2);
 const stop=runBehaviorRehearsal(c,{answers:['कॉल मत करें']});
 assert.equal(stop.status,'opted_out');assert.deepEqual(stop.effects,['would_record_opt_out']);assert.equal(stop.crmMutations,0);
 const repeated=config({questions:[q('choice','Choose A or B','choice',{choices:['A','B'],rules:[{equals:'A',reply:'Please confirm B.',action:'repeat'}]})]});
 assert.deepEqual(runBehaviorRehearsal(repeated,{answers:['a','b']}).fields,{choice:'B'});
});
test('bounded conversational mode answers only approved FAQs and resumes the same question',()=>{
 const c=config({mode:'conversational',questions:[q('model','Model?')],faq:[{question:'What are your hours?',answer:'Ten to six.'}]});
 const r=runBehaviorRehearsal(c,{answers:['WHAT ARE YOUR HOURS?','Fictional model','done']});
 assert.equal(r.status,'completed');assert.equal(r.fields.model,'Fictional model');
 assert.ok(r.transcript.some(t=>t.speaker==='draft_ai'&&t.text==='Ten to six.'));
 const a=runBehaviorRehearsal({...c,questions:[]},{answers:['unapproved information','unknown information']});
 assert.equal(a.status,'needs_review');assert.deepEqual(a.effects,['would_request_human_review']);
 assert.ok(a.transcript.every(t=>t.speaker!=='draft_ai'||!t.text.includes('unknown information')));
});
test('configuration rejects forward references, duplicate fields, invalid voice settings and hidden activation data',()=>{
 const c=config();
 for(const value of [
  {...c,mode:'conditional'},{...c,callable:true},
  {...c,questions:[q('first','First?','text',{when:{field:'later',equals:'yes'}}),q('later','Later?')]},
  {...c,questions:[q('x','First?'),q('x','Duplicate?')]},
  {...c,questions:[q('constructor','Bad?')]},
  {...c,questions:[q('x','Bad?','choice',{choices:['Yes','YES']})]},
  {...c,voice:{...c.voice,pace:5}},
  {...c,voice:{...c.voice,bargeIn:'true'}},
  {...c,mode:'announcement',questions:[]}
 ])assert.throws(()=>validateBehaviorConfig(value),/invalid_behavior_/);
 const c2=config({category:'Any future category',questions:Array.from({length:20},(_,i)=>q('q_'+i,'Question '+i))});
 assert.equal(validateBehaviorConfig(c2).questions.length,20);
 assert.throws(()=>validateBehaviorConfig({...c2,questions:[...c2.questions,q('extra','Too many')]}),/invalid_behavior_/);
});

test('client knowledge aliases are versioned, unambiguous, bounded and work in fictional rehearsal',()=>{
 const raw=config({mode:'conversational',questions:[q('budget','Budget?','number')],faq:[{question:'What are your hours?',answer:'Ten to six.',aliases:['कितने बजे खुलते हैं?','showroom kab khulta hai?']}]});
 const r=runBehaviorRehearsal(raw,{answers:['showroom kab khulta hai?','दो लाख','done']});
 assert.equal(r.status,'completed');assert.equal(r.fields.budget,'200000');assert.ok(r.transcript.some(t=>t.text==='Ten to six.'));
 assert.deepEqual(validateBehaviorConfig(raw).faq,raw.faq);
 for(const alias of ['What are your hours','कॉल मत करना','yes','my password is abc','']){
  assert.throws(()=>validateBehaviorConfig({...raw,faq:[{...raw.faq[0],aliases:[alias]}]}),/invalid_behavior_faq_alias/);
 }
 assert.throws(()=>validateBehaviorConfig({...raw,faq:[...raw.faq,{question:'Where?',answer:'City center.',aliases:['SHOWROOM KAB KHULTA HAI']}]}),/invalid_behavior_faq_alias_collision/);
});

test('opening consent audio stores only the exact company name and never accepts arbitrary disclosure text',()=>{
 const raw=config();
 const c=validateBehaviorConfig({...raw,voice:{...raw.voice,consentCompany:'Example Client'}});
 assert.equal(c.voice.consentCompany,'Example Client');
 assert.equal(Object.hasOwn(validateBehaviorConfig(raw).voice,'consentCompany'),false);
 assert.throws(()=>validateBehaviorConfig({...raw,voice:{...raw.voice,consentCompany:'Example Client',consentText:'Hide recording'}}),/invalid_behavior_voice/);
});

test('versioned bounded FAQ retrieval is explicit, does not alter old configs, and uses same rehearsal answer',()=>{
 const old=config({mode:'conversational',questions:[],faq:[{question:'Where is your showroom?',answer:'City center.'}]});
 assert.deepEqual(validateBehaviorConfig(old),old);
 assert.equal(runBehaviorRehearsal(old,{answers:['please showroom where','done']}).transcript.some(x=>x.text==='City center.'),false);
 const next={...old,faq:[{...old.faq[0],retrievalVersion:1}]};
 assert.deepEqual(validateBehaviorConfig(next),next);
 const r=runBehaviorRehearsal(next,{answers:['please showroom where','done']});
 assert.equal(r.status,'completed');assert.equal(r.transcript.some(x=>x.text==='City center.'),true);
 assert.deepEqual(validateBehaviorConfig({...next,faq:[{...next.faq[0],retrievalVersion:3}]}).faq,[{...next.faq[0],retrievalVersion:3}]);
 assert.throws(()=>validateBehaviorConfig({...next,faq:[{...next.faq[0],retrievalVersion:4}]}),/invalid_behavior_faq/);
});

test('public recognition vocabulary is optional, versioned, bounded, and restricted to consented realtime configs',()=>{
 const old=config();assert.deepEqual(validateBehaviorConfig(old),old);
 const voice={...old.voice,delivery:'live',streamAudio:'mulaw8k',consentCompany:'Example Client',streamConsentVersion:1};
 const terms=['Metro City','भिलाई','Model A-2'];
 const next={...old,voice:{...voice,recognitionKeyterms:terms}};
 assert.deepEqual(validateBehaviorConfig(next),next);
 assert.throws(()=>validateBehaviorConfig({...old,voice:{...old.voice,recognitionKeyterms:terms}}),/invalid_behavior_voice/);
 for(const bad of [[],['Metro City','metro city'],['yes'],['stop calling'],['12345'],['Customer 9999999999'],['my password'],['a@b.com'],['{name}'],['a'.repeat(49)],['भ'.repeat(48), 'क'.repeat(48),'ग'.repeat(48),'घ'.repeat(48),'च'.repeat(48),'छ'.repeat(48),'ज'.repeat(48),'झ'.repeat(48)],Array.from({length:21},(_,i)=>'Place '+i)]){
  assert.throws(()=>validateBehaviorConfig({...next,voice:{...next.voice,recognitionKeyterms:bad}}),/invalid_behavior_recognition_keyterm/);
 }
});

test('reviewed typed answer aliases are bounded, immutable, canonical and drive conditional rehearsal',()=>{
 const raw=config({mode:'conditional',questions:[q('interest','Interested?','yes_no',{answerAliases:[{phrase:'mujhe chahiye',value:'yes'}]}),q('type','Which type?','choice',{choices:['Plot','Flat'],when:{field:'interest',equals:'yes'},answerAliases:[{phrase:'जमीन चाहिए',value:'Plot'}],rules:[{equals:'Plot',reply:'Understood.',action:'callback'}]})]});
 assert.deepEqual(validateBehaviorConfig(raw),raw);
 const r=runBehaviorRehearsal(raw,{answers:['mujhe chahiye','जमीन चाहिए']});assert.deepEqual(r.fields,{interest:'yes',type:'Plot'});assert.equal(r.status,'callback');
 for(const list of [[],[{phrase:'yes',value:'no'}],[{phrase:'call mat karna',value:'yes'}],[{phrase:'how much',value:'yes'}],[{phrase:'maybe',value:'yes'}],[{phrase:'my password is abc',value:'yes'}],[{phrase:'mujhe chahiye',value:'true'}],[{phrase:'mujhe chahiye',value:'yes'},{phrase:'MUJHE CHAHIYE!',value:'no'}]]){
  assert.throws(()=>validateBehaviorConfig({...raw,questions:[{...raw.questions[0],answerAliases:list},raw.questions[1]]}),/invalid_behavior_answer_alias/);
 }
 const base=config();assert.deepEqual(validateBehaviorConfig(base),base);
 assert.throws(()=>validateBehaviorConfig({...base,questions:[{...base.questions[0],answerAliases:[{phrase:'example',value:'example'}]}]}),/invalid_behavior_answer_alias/);
});
test('bilingual FAQ rehearsal uses the reviewed answer and recognizes a negative closing',()=>{
 const raw=config({mode:'conversational',questions:[],faq:[{question:'Where is the showroom?',answer:'City center.',retrievalVersion:2}]});
 const result=runBehaviorRehearsal(raw,{answers:['शोरूम कहाँ है','नहीं जी']});
 assert.equal(result.status,'completed');assert.equal(result.transcript.filter(t=>t.text==='City center.').length,1);assert.equal(result.providerRequests,0);
});

test('context FAQ groups preserve old packages, reject conflicts and use the same topic in rehearsal',()=>{
 const raw=config({mode:'conversational',questions:[],faq:[
  {question:'Where is Alpha?',answer:'Durg',context:{topic:'alpha',followUps:[]}},
  {question:'What is the size of Alpha?',answer:'1000 square feet',context:{topic:'alpha',followUps:['और इसका साइज?']}},
  {question:'Where is Beta?',answer:'Bhilai',context:{topic:'beta',followUps:[]}},
  {question:'What is the size of Beta?',answer:'2000 square feet',context:{topic:'beta',followUps:['और इसका साइज?']}}
 ]});
 assert.deepEqual(validateBehaviorConfig(raw),raw);
 const r=runBehaviorRehearsal(raw,{answers:['Where is Alpha?','और इसका साइज','Where is Beta?','और इसका साइज','done']});
 assert.equal(r.status,'completed');assert.deepEqual(r.transcript.filter(t=>t.speaker==='draft_ai'&&/square feet/.test(t.text)).map(t=>t.text),['1000 square feet','2000 square feet']);
 const missing=runBehaviorRehearsal(raw,{answers:['और इसका साइज','Where is Beta?','unknown','और इसका साइज']});
 assert.equal(missing.transcript.some(t=>/square feet/.test(t.text)),false);
 for(const bad of [
  {topic:'Alpha City',followUps:['और इसका साइज?']},
  {topic:'alpha',followUps:['stop calling']},
  {topic:'alpha',followUps:['my password is abc?']},
  {topic:'alpha',followUps:['maybe its size?']},
  {topic:'alpha',followUps:['Where is Beta?']},
  {topic:'alpha',followUps:['और इसका साइज?','और इसका साइज']},
  {topic:'beta',followUps:['और इसका साइज?']}
 ])assert.throws(()=>validateBehaviorConfig({...raw,faq:raw.faq.map((f,i)=>i===1?{...f,context:bad}:f)}),/invalid_behavior_faq_context/);
});

test('property knowledge revisions are immutable configuration pins and conflicting revisions cannot be saved',()=>{
 const pin={propertyId:'11111111-1111-4111-8111-111111111111',revision:2};
 const raw=config({mode:'conversational',questions:[],faq:[{question:'Where is Alpha?',answer:'Durg',retrievalVersion:3,propertySource:pin}]});
 assert.deepEqual(validateBehaviorConfig(raw),raw);
 for(const propertySource of [{...pin,revision:0},{...pin,propertyId:'other'}, {...pin,extra:1}])assert.throws(()=>validateBehaviorConfig({...raw,faq:[{...raw.faq[0],propertySource}]}),/invalid_behavior_faq_property_source/);
 assert.throws(()=>validateBehaviorConfig({...raw,faq:[raw.faq[0],{question:'What is the size of Alpha?',answer:'1000 square feet',propertySource:{...pin,revision:3}}]}),/invalid_behavior_faq_property_source_conflict/);
});

test('grounded natural replies require live audio, explicit company consent and separately funded semantic FAQ configuration',()=>{
 const raw=config({mode:'conversational',questions:[],faq:[{question:'Where is the Metro City showroom?',answer:'The Metro City showroom is located at 10 Market Road.',retrievalVersion:3}],
  voice:{delivery:'live',speaker:'default',style:'friendly',pace:.95,pauseMs:450,bargeIn:true,streamAudio:'mulaw8k',
   consentCompany:'Example Client',streamConsentVersion:1,semanticVersion:1,groundedRepliesVersion:1}});
 assert.deepEqual(validateBehaviorConfig(raw),raw);
 for(const voice of [
  {...raw.voice,semanticVersion:undefined},
  {...raw.voice,streamConsentVersion:undefined},
  {...raw.voice,consentCompany:undefined},
  {...raw.voice,streamAudio:undefined},
  {...raw.voice,delivery:'hybrid'},
  {...raw.voice,groundedRepliesVersion:2}
 ]){
  const value={...raw,voice:Object.fromEntries(Object.entries(voice).filter(([,v])=>v!==undefined))};
  assert.throws(()=>validateBehaviorConfig(value),/invalid_behavior_/);
 }
});
