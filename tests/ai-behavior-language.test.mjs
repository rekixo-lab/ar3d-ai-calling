import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBehaviorAnswer,matchBehaviorKnowledge,matchBehaviorKnowledgeTurn,behaviorStopRequested,safeBehaviorKnowledgeAlias,behaviorDirectHumanRequest} from '../src/ai-behavior-language.mjs';
import {transcribeSarvamRecordedAnswer} from '../src/scripted-speech.mjs';
const q=type=>({type,choices:[]});
test('the advertised standalone STOP command is distinct from a question about a stop',()=>{
 for(const phrase of ['STOP!', ' स्टॉप। ', 'स्टाप'])assert.equal(behaviorStopRequested(phrase),true,phrase);
 for(const phrase of ['where is the bus stop?', 'बस स्टॉप कहाँ है?', 'do not stop'])assert.equal(behaviorStopRequested(phrase),false,phrase);
});
test('natural Indian spoken quantities are canonical only when unambiguous',()=>{
 for(const [speech,expected] of [
  ['पंद्रह लाख रुपये','1500000'],['१५ लाख','1500000'],['two lakh fifty thousand','250000'],['डेढ़ लाख','150000'],
  ['ढाई लाख रुपए','250000'],['₹ 15,00,000','1500000'],['twenty-five thousand','25000'],['दो सौ पचास','250'],
  ['2.5 million','2500000'],['पचास हजार','50000'],['निन्यानवे','99'],['पच्चीस','25'],['चालीस','40']
 ])assert.equal(normalizeBehaviorAnswer(q('number'),speech),expected,speech);
 for(const speech of ['15 to 20 lakh','दो या तीन लाख','around fifteen lakh','2 lakh 5 lakh','one crore and','1.5 lakh 25 thousand','2 thousand 3 million','saath','one hundred hundred','15 lakh maybe','1,00,00','two plus two'])
  assert.equal(normalizeBehaviorAnswer(q('number'),speech),null,speech);
});
test('yes/no and absolute spoken dates accept clear variants and do not guess contradictory answers',()=>{
 for(const speech of ['हाँ जी।','हाँ जी, बिल्कुल','जी बिल्कुल','haan ji','yes sure'])assert.equal(normalizeBehaviorAnswer(q('yes_no'),speech),'yes',speech);
 for(const speech of ['नहीं जी।','nahi ji','no thank you'])assert.equal(normalizeBehaviorAnswer(q('yes_no'),speech),'no',speech);
 for(const speech of ['yes but no','हाँ नहीं','maybe','perhaps'])assert.equal(normalizeBehaviorAnswer(q('yes_no'),speech),null,speech);
 for(const speech of ['15 दिसंबर 2026','१५ Dec २०२६','15th December 2026','2026-12-15','पंद्रह दिसंबर 2026'])assert.equal(normalizeBehaviorAnswer(q('date'),speech),'2026-12-15',speech);
 for(const speech of ['30 फरवरी 2027','tomorrow','next Friday','12/11/2027','15 December','31 April 2027'])assert.equal(normalizeBehaviorAnswer(q('date'),speech),null,speech);
});
test('approved aliases select one fixed FAQ; collisions, private or control phrases never select an answer',()=>{
 const faq=[{question:'What are your hours?',answer:'Ten to six.',aliases:['कितने बजे खुलते हैं?','showroom kab khulta hai?']},{question:'Where is the showroom?',answer:'City center.'}];
 assert.equal(matchBehaviorKnowledge(faq,'Showroom kab khulta hai?'),0);
 assert.equal(matchBehaviorKnowledge(faq,'कितने बजे खुलते हैं।'),0);
 assert.equal(matchBehaviorKnowledge(faq,'Do you give a discount?'),-1);
 assert.equal(matchBehaviorKnowledge([...faq,{question:'showroom kab khulta hai',answer:'Other.'}],'showroom kab khulta hai'),-1);
 for(const phrase of ['call mat karna','मुझे कॉल नहीं चाहिए','do not contact me','stop calling','हाँ जी','skip','my password is abc'])assert.equal(safeBehaviorKnowledgeAlias(phrase),false,phrase);
 for(const phrase of ['मुझे कॉल नहीं आया','what time is the call','क्या कॉल आएगा'])assert.equal(behaviorStopRequested(phrase),false,phrase);
 for(const phrase of ['अब दोबारा कॉल मत करना','mujhe phone nahi chahiye','मत कॉल करना','Please do not contact me'])assert.equal(behaviorStopRequested(phrase),true,phrase);
});
test('only mixed-language custom calls use Saaras v4 auto language and codemix; existing Hindi/English requests stay unchanged',async()=>{
 for(const [lang,code,mode] of [['hi','hi-IN','transcribe'],['en','en-IN','transcribe'],['hi-en','unknown','codemix']]){
  let requests=0;
  const result=await transcribeSarvamRecordedAnswer('synthetic-key',new Uint8Array([1,2,3]),lang,'audio/mpeg',async(url,options)=>{
   requests++;assert.equal(url,'https://api.sarvam.ai/speech-to-text');assert.equal(options.body.get('model'),'saaras:v4');
   assert.equal(options.body.get('language_code'),code);assert.equal(options.body.get('mode'),mode);
   return Response.json({transcript:'Synthetic response'});
  });
  assert.equal(requests,1);assert.equal(result.text,'Synthetic response');
 }
});

test('opt-in bounded knowledge retrieval accepts reordered equivalent interrogatives, never guesses missing entities or ambiguous intent',()=>{
 const faq=[
 {question:'Where is your showroom?',answer:'City center.',retrievalVersion:1},
 {question:'When is the showroom open?',answer:'Ten to six.',aliases:['showroom kab khulta hai'],retrievalVersion:1},
 {question:'How much is the service price?',answer:'See rate card.',retrievalVersion:1}
 ];
 for(const [speech,i] of [['Please tell me where is your showroom',-1],['please showroom where is it',-1],['please showroom where',0],['showroom कहाँ है',0],['शोरूम कहाँ है',-1],['showroom कब खुलता है',1],['showroom kab open hai',1],['service cost कितना है',2]])
  assert.equal(matchBehaviorKnowledge(faq,speech),i,speech);
 for(const s of ['where is the warehouse','where is your showroom or warehouse','where is your showroom not','where is showroom 2','where is showroom A','where is showroom after 6','when is showroom closed','where is showroom; what price','where is my password','stop calling','showroom'])assert.equal(matchBehaviorKnowledge(faq,s),-1,s);
 assert.equal(matchBehaviorKnowledge([{question:'Where is your showroom?',answer:'Old.'}],'please showroom where'),-1);
 assert.equal(matchBehaviorKnowledge([...faq,{question:'showroom where',answer:'Other.'}],'please showroom where'),-1);
 assert.equal(matchBehaviorKnowledge(faq,'Where is your showroom?'),0);
});

 test('unmatched questions without punctuation are never treated as new free-text lead answers',()=>{
 for(const speech of ['showroom kab khulta hai','आपका शोरूम कहाँ है','plot kitna bada hai','क्या','showroom का पता बताइए','which plots are available','do you have parking','please tell me your location','price kya hai','fees कितनी है','parking hai?'])assert.equal(normalizeBehaviorAnswer(q('text'),speech),null,speech);
 for(const speech of ['Bhilai','Durg city','Metro City','Sector 6','Three bedroom flat','मुझे भिलाई में प्लॉट चाहिए','कल आ सकता हूँ','Kanha Nagar'])assert.equal(normalizeBehaviorAnswer(q('text'),speech),speech,speech);
 assert.equal(normalizeBehaviorAnswer(q('number'),'पंद्रह लाख रुपये'),'1500000');
 assert.equal(normalizeBehaviorAnswer(q('yes_no'),'हाँ जी'),'yes');
 });

test('bilingual retrieval remains opt-in, resolves approved equivalents only, and refuses conflicting entries',()=>{
 const faq=[{question:'Where is the showroom?',answer:'City center.',retrievalVersion:2},{question:'How much is the school fee?',answer:'See the fee schedule.',retrievalVersion:2}];
 for(const s of ['शोरूम कहाँ है','showroom kaha hai','please tell me where is showroom'])assert.equal(matchBehaviorKnowledge(faq,s),0,s);
 for(const s of ['स्कूल फीस कितनी है','school शुल्क kitna hai'])assert.equal(matchBehaviorKnowledge(faq,s),1,s);
 for(const s of ['where is the showroom or school','शोरूम कहाँ नहीं है','स्कूल फीस कितनी है 5000','school admission fee kitna hai','school fee and showroom location','where is my password'])assert.equal(matchBehaviorKnowledge(faq,s),-1,s);
 assert.equal(matchBehaviorKnowledge([{...faq[0],retrievalVersion:1}],'शोरूम कहाँ है'),-1);
 assert.equal(matchBehaviorKnowledge([...faq,{question:'शोरूम कहाँ है जी',answer:'Other.'}],'शोरूम कहाँ है'),-1);
});
test('approved answer aliases store canonical values, never a guessed fuzzy answer',()=>{
 const choice={type:'choice',choices:['Plot','Flat'],answerAliases:[{phrase:'zameen ka tukda',value:'Plot'},{phrase:'फ्लैट चाहिए',value:'Flat'}]};
 assert.equal(normalizeBehaviorAnswer(choice,'फ्लैट चाहिए।'),'Flat');
 assert.equal(normalizeBehaviorAnswer(choice,'zameen ka tukda'),'Plot');
 assert.equal(normalizeBehaviorAnswer(choice,'plot ya flat'),null);
 assert.equal(normalizeBehaviorAnswer(choice,'zameen'),null);
 const yesNo={type:'yes_no',choices:[],answerAliases:[{phrase:'mujhe chahiye',value:'yes'}]};
 assert.equal(normalizeBehaviorAnswer(yesNo,'mujhe chahiye'),'yes');
 assert.equal(normalizeBehaviorAnswer(yesNo,'nahi'),'no');
 assert.equal(normalizeBehaviorAnswer(yesNo,'call mat karna'),null);
});

test('context-only questions select the immediately preceding reviewed topic and never guess globally',()=>{
 const faq=[
  {question:'Where is Alpha?',answer:'Durg',context:{topic:'alpha',followUps:[]}},
  {question:'What is the size of Alpha?',answer:'1000 square feet',context:{topic:'alpha',followUps:['और इसका साइज?','What is its size?']}},
  {question:'Where is Beta?',answer:'Bhilai',context:{topic:'beta',followUps:[]}},
  {question:'What is the size of Beta?',answer:'2000 square feet',context:{topic:'beta',followUps:['और इसका साइज?','What is its size?']}}
 ];
 assert.equal(matchBehaviorKnowledge(faq,'और इसका साइज'),-1);
 assert.equal(matchBehaviorKnowledge(faq,'और इसका साइज',0),1);
 assert.equal(matchBehaviorKnowledge(faq,'और इसका साइज',2),3);
 assert.equal(matchBehaviorKnowledge(faq,'What is its size?',1),1);
 assert.equal(matchBehaviorKnowledge(faq,'What is its price?',0),-1);
 assert.equal(matchBehaviorKnowledge(faq,'Where is Beta?',0),2);
 assert.equal(matchBehaviorKnowledge(faq,'What is its size?',-1),-1);
 assert.equal(matchBehaviorKnowledge(faq,'What is its size?',99),-1);
});

test('structured multilingual question frames keep complete entities and reject ambiguous or unapproved details',()=>{
 const faq=[
  {question:'Where is the showroom located?',answer:'Central area.',retrievalVersion:3},
  {question:'What is the price of Alpha plot?',answer:'See reviewed rate card.',retrievalVersion:3},
  {question:'When does the school open?',answer:'Ten.',retrievalVersion:3}
 ];
 for(const [phrase,index] of [
  ['How can I reach the showroom?',0],['शोरूम का पता बताइए',0],['showroom ka address kya hai',0],
  ['How much does Alpha plot cost?',1],['Alpha प्लॉट की कीमत कितनी है',1],['Alpha plot ka price kitna hai',1],
  ['स्कूल कब खुलता है',2],['school kab open hai',2]
 ])assert.equal(matchBehaviorKnowledge(faq,phrase),index,phrase);
 for(const phrase of ['How much does Alpha plot','Alpha plot or Beta plot ka price kitna hai','How much does Alpha cost?','How much does Alpha plot cost after discount?','Where is the showroom and school?','Where is it?','Beta plot ka price kitna hai','where is showroom 2'])assert.equal(matchBehaviorKnowledge(faq,phrase),-1,phrase);
 assert.equal(matchBehaviorKnowledge([...faq,{question:'What is the address of the showroom?',answer:'Other.'}],'How can I reach the showroom?'),-1);
 assert.equal(matchBehaviorKnowledge([{...faq[0],retrievalVersion:2}],'How can I reach the showroom?'),-1);
});
test('multilingual direct assistance is recognized only as unambiguous whole-utterance control',()=>{
 for(const s of ['Could you connect me to a real person?','जी, मुझे एजेंट से बात करवाइए।','mujhe kisi agent se baat karwa do'])assert.equal(behaviorDirectHumanRequest(s),'human_transfer',s);
 for(const s of ['Could you call me back tomorrow?','मुझे कल फोन कीजिए','mujhe baad mein phone karo'])assert.equal(behaviorDirectHumanRequest(s),'callback',s);
 for(const s of ['Do not connect me to a human','मुझे एजेंट से बात नहीं करनी है','agent se baat nahi karni hai','call me back or send a message','If available connect me to an agent']){assert.equal(behaviorDirectHumanRequest(s),null,s);assert.equal(normalizeBehaviorAnswer(q('text'),s),null,s)}
 assert.equal(behaviorDirectHumanRequest('Do not call me again. Could you call me back?'),null);
});

test('compound FAQ resolves exact reviewed context in speech order, never a guessed topic or partial reply',()=>{
 const faq=[
  {question:'Where is Alpha?',answer:'Durg',context:{topic:'alpha',followUps:[]}},
  {question:'What is the size of Alpha?',answer:'1000 square feet',context:{topic:'alpha',followUps:['What is its size?','और इसका साइज?']}},
  {question:'Where is Beta?',answer:'Bhilai',context:{topic:'beta',followUps:[]}},
  {question:'What is the size of Beta?',answer:'2000 square feet',context:{topic:'beta',followUps:['What is its size?','और इसका साइज?']}}
 ];
 for(const [phrase,want] of [
  ['Where is Alpha? And what is its size?',[0,1]],
  ['Where is Beta? और इसका साइज?',[2,3]],
  ['Where is Alpha? Where is Beta? What is its size?',[0,2,3]],
  ['Where is Alpha और इसका साइज?',[0,1]]
 ])assert.deepEqual(matchBehaviorKnowledgeTurn(faq,phrase),want,phrase);
 for(const phrase of ['What is its size? Where is Alpha?','Where is Alpha? What is its price?','Where is Alpha? What is its size? What is its size?','Where is Alpha? What is its size? Do not call me.'])
  assert.deepEqual(matchBehaviorKnowledgeTurn(faq,phrase),[],phrase);
 const ambiguous=[...faq,{question:'Alpha other size?',answer:'Conflicting',context:{topic:'alpha',followUps:['What is its size?']}}];
 assert.deepEqual(matchBehaviorKnowledgeTurn(ambiguous,'Where is Alpha? What is its size?'),[]);
 const conflict=[...faq,{question:'What is its size?',answer:'Other',context:{topic:'beta',followUps:['और इसका साइज?']}}];
 assert.deepEqual(matchBehaviorKnowledgeTurn(conflict,'Where is Beta? और इसका साइज?'),[]);
});
test('recognize explicit suppression in English, Hindi and Hinglish without treating an ordinary callback/refusal as opt-out',()=>{
 for(const s of ['Please take me off your calling list.','I don’t want any more calls.','Never contact me again.','आगे से मेरे नंबर पर फोन न करें।','मुझे दोबारा फ़ोन ना करें।','mujhe dobara call na karein','mera number calling list se hata do']){
  assert.equal(behaviorStopRequested(s),true,s);
  assert.equal(safeBehaviorKnowledgeAlias(s),false,s);
  assert.equal(normalizeBehaviorAnswer(q('text'),s),null,s);
 }
 for(const s of ['Please call me later','Not interested','मुझे अभी बात नहीं करनी','मुझे कॉल नहीं आया','mujhe call nahi aaya','क्या आप मुझे फोन करेंगे?'])assert.equal(behaviorStopRequested(s),false,s);
});
