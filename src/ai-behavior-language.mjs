// Bounded, deterministic Indian speech interpretation. No provider request,
// inferred private fact, fuzzy intent match or invented value. Approved FAQ
// variants are input aliases only; the response always uses the pinned answer.
const bad=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
export const behaviorSpokenKey=s=>typeof s==='string'?s.normalize('NFKC').trim().replace(/[।.!?,;:]+$/u,'').trim().replace(/\s+/g,' ').toLowerCase():'';
const stop=/(?:\bstop calling\b|\bdo not (?:call|contact)\b|\bdon['’]?t (?:call|contact)\b|\bno more calls\b|\bremove my number\b|\bunsubscribe\b|(?:कॉल|फोन|फ़ोन)\s*(?:मत\s*(?:कर|कीजिए|लग)|(?:नहीं|नही)\s*(?:कर|चाहिए|चाहिये)|बंद\s*(?:कर|कीजिए))|(?:मत|नहीं|नही)\s*(?:कॉल|फोन|फ़ोन)\s*(?:कर|कीजिए|लग)|नंबर हटा|नम्बर हटा|(?:call|phone)\s+(?:mat|nahi|nahin)\s+(?:kar|karo|karna|kariye|chahiye)|(?:call|phone)\s+band\s+kar)/iu;
const end=/^(?:hang up|end call|not interested|no more questions|done|bye|thank you|thanks|बात नहीं करनी|अभी बात नहीं करनी|रुचि नहीं है|अलविदा|बस|धन्यवाद|और कुछ नहीं|abhi baat nahi karni|abhi nahi baat karni|bas dhanyavad)$/iu;
const repeat=/^(?:repeat|again|say again|pardon|hello|hi|दोबारा बोलिए|फिर से पूछिए|सुनाई नहीं दिया|हेलो|नमस्ते|हम्म|phir se boliye|dobara boliye|sunai nahi diya)$/iu;
const skip=/^(?:skip|skip question|छोड़िए|छोड़ दो|नहीं बताना|chhodiye|chhod do|nahi batana)$/iu;
// Additional explicit suppression requests in natural English/Hindi/Hinglish.
 // Keep ordinary refusals, unanswered calls and callback requests distinct.
const moreStop=/(?:\b(?:stop (?:contacting|phoning|ringing) me|never (?:call|contact|ring|phone) me again|do not ring me again|don['’]?t ring me again|i (?:do not|don['’]?t) want (?:to receive )?(?:any more|any further) calls|(?:take|remove) (?:me|my number) (?:off|from) (?:your|the) (?:calling|call|contact|marketing) list)\b|(?:कॉल|फोन|फ़ोन)\s+(?:न\s*(?:करें|करे|करना|कीजिए|लगाएं|लगाएँ)|नहीं\s*(?:लगाना|लगाइए)|ना\s*(?:करें|करना|कीजिए))|(?:call|phone)\s+na\s+(?:karna|karo|karein|karen|kariye|lagana)\b|(?:mera|mere)\s+(?:number|nambar)\s+(?:ko\s+)?(?:calling|call|contact)\s+list\s+se\s+hata)/iu;
export function behaviorStopRequested(s){
 if(typeof s!=='string'||s.length>2000||bad.test(s))return false;
 const phrase=behaviorSpokenKey(s);
 return phrase==='stop'||phrase==='स्टॉप'||phrase==='स्टाप'||stop.test(phrase)||moreStop.test(phrase);
}
export const behaviorEndRequested=s=>end.test(behaviorSpokenKey(s));
export const behaviorRepeatRequested=s=>repeat.test(behaviorSpokenKey(s));
export const behaviorSkipRequested=s=>skip.test(behaviorSpokenKey(s));
// Explicit whole-utterance customer control. No fuzzy match or implied
// consent. In particular, never interpret a negated request as handoff.
const directHumanRequests=new Set([
 'human agent please','human agent','a human please','let me speak to a human','i want to speak to a human','i want to talk to a human','i want to speak to a real person','i want to talk to a real person','can i speak to a human','can i speak to an agent','please connect me to an agent','please transfer me to an agent','connect me to a human','transfer me to a human','let me speak to an agent','i want to talk to an agent',
 'मुझे किसी इंसान से बात करनी है','मुझे इंसान से बात करनी है','किसी इंसान से बात कराइए','मुझे एजेंट से बात करनी है','मुझे किसी एजेंट से बात करनी है','एजेंट से बात कराइए','किसी इंसान से बात करा दीजिए','मुझे किसी व्यक्ति से बात करनी है','मुझे किसी इंसान से बात करा दो','मुझे स्टाफ से बात करनी है',
 'mujhe kisi insaan se baat karni hai','mujhe insaan se baat karni hai','mujhe agent se baat karni hai','agent se baat karao','agent se baat karaiye','mujhe human agent se baat karni hai','kisi insaan se baat kara do','human se baat karni hai','staff se baat karni hai'
]);
const directCallbackRequests=new Set([
 'please call me back','call me back','please call me later','call me later','i want a callback','can you call me back','can someone call me back','please arrange a callback','please have someone call me back','call back later',
 'मुझे बाद में कॉल करना','मुझे बाद में फोन करना','मुझे बाद में कॉल कीजिए','बाद में कॉल करिए','बाद में फोन कीजिए','मुझे वापस कॉल कीजिए','मुझे दोबारा कॉल कीजिए','मुझे बाद में कॉल कर दीजिए',
 'mujhe baad mein call karna','mujhe baad me call karo','baad mein call karna','baad me call karo','baad mein phone karna','mujhe wapas call karo','mujhe callback chahiye','please baad mein call karo'
]);
export function behaviorDirectHumanRequest(s){
 if(typeof s!=='string'||s.length>160||bad.test(s)||behaviorStopRequested(s))return null;
 const key=behaviorSpokenKey(s);
 if(directHumanRequests.has(key))return 'human_transfer';
 if(directCallbackRequests.has(key))return 'callback';
 // Whole utterance, with narrowly enumerated politeness wrappers only.
 // Never discard a negative, conditional or alternative clause.
 const n=key.replace(/^(?:yes[, ]+|please\s+|kindly\s+|जी[, ]+|कृपया\s+|ji[, ]+){1,2}/u,'').replace(/(?:[, ]+please|[, ]+जी|[, ]+ji)$/u,'').trim();
 if(directHumanRequests.has(n)||/^(?:(?:can|could|would) you (?:connect|transfer) me (?:to|with) (?:a |an )?(?:human|human agent|real person|staff member|agent)|(?:i (?:need|want) to (?:talk|speak) to |let me (?:talk|speak) to )(?:a |an |your )?(?:human|real person|human agent|staff member|agent)|(?:connect|transfer) me (?:to|with) (?:a |an |your )?(?:human|real person|human agent|staff member|agent))$/u.test(n)||/^(?:मुझे )?(?:किसी |आपके )?(?:इंसान|एजेंट|स्टाफ|व्यक्ति|प्रतिनिधि|अधिकारी) से बात (?:करनी है|कराइए|करवाइए|करा दीजिए|करवा दीजिए|करा दो|करवा दो)$/u.test(n)||/^(?:mujhe )?(?:kisi |aapke )?(?:insaan|insan|agent|human|human agent|staff|representative) se baat (?:karni hai|karao|karaiye|karwao|karwaiye|kara do|karwa do|kara dijiye|karwa dijiye)$/u.test(n))return 'human_transfer';
 if(directCallbackRequests.has(n)||/^(?:(?:can|could|would) you )?call me (?:back|later)(?: (?:today|tomorrow|in the morning|in the evening))?$/u.test(n)||/^(?:मुझे )?(?:कल|आज बाद में|बाद में|फिर से|दोबारा) (?:कॉल|फोन|फ़ोन) (?:करना|करिए|कीजिए|कर दीजिए|कर दो)$/u.test(n)||/^(?:mujhe )?(?:kal|aaj baad mein|baad mein|baad me|phir se|dobara) (?:call|phone) (?:karna|karo|kariye|kar dijiye)$/u.test(n))return 'callback';
 return null;
}
const yes=new Set(['yes','y','yes please','yes i am','yes i do','yes i would','yes sure','sure','absolutely','हाँ','हां','जी हाँ','जी हां','जी','हाँ जी','हां जी','हाँ जी, बिल्कुल','हां जी, बिल्कुल','हाँ जी बिल्कुल','हां जी बिल्कुल','जी, बिल्कुल','जी बिल्कुल','हाँ बिल्कुल','हां बिल्कुल','बिल्कुल','haan','han','ha','haan ji','han ji','ji haan','ji han','ji bilkul','haan bilkul','yes ji']);
const no=new Set(['no','n','no thanks','no thank you','no i am not','no i do not','no i would not','नहीं','नही','जी नहीं','जी नही','नहीं जी','नही जी','नहीं धन्यवाद','nahi','nahin','nahi ji','nahin ji','ji nahi','ji nahin','no ji']);
const privateValue=/(?:[\d०-९][\s-]?){8}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:otp|password|cvv|aadhaar|aadhar|pin number|account number|card number)\b|ओटीपी|पासवर्ड|आधार/iu;
export const behaviorReservedPhrase=s=>behaviorStopRequested(s)||behaviorEndRequested(s)||behaviorRepeatRequested(s)||behaviorSkipRequested(s)||yes.has(behaviorSpokenKey(s))||no.has(behaviorSpokenKey(s));
const valid=s=>typeof s==='string'&&s.length<=160&&!bad.test(s)&&!!s.trim();
const asciiDigits=x=>x.replace(/[०-९]/g,d=>String(d.charCodeAt(0)-0x966));
const words=new Map();
const enSmall='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
enSmall.forEach((w,i)=>words.set(w,i));
const hindi='शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सतासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(' ');
hindi.forEach((w,i)=>words.set(w,i));
for(const [w,v] of Object.entries({पांच:5,छः:6,छह:6,पन्द्रह:15,पंद्रह:15,पैंतीस:35,पैंतालीस:45,पचास:50,पचपन:55,पिचानवे:95,डेढ़:1.5,डेढ:1.5,ढाई:2.5,सवा:1.25,ek:1,do:2,teen:3,char:4,chaar:4,paanch:5,panch:5,chhe:6,saat:7,aath:8,nau:9,das:10,gyarah:11,barah:12,terah:13,chaudah:14,pandrah:15,solah:16,satrah:17,atharah:18,unnis:19,bees:20,pachis:25,pachees:25,tees:30,chalis:40,pachas:50,pachaas:50,sattar:70,assi:80,nabbe:90,dedh:1.5,dhai:2.5}))words.set(w,v);
const tens=new Map('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((w,i)=>[w,(i+2)*10]));
const scales=new Map(Object.entries({crore:10000000,crores:10000000,करोड़:10000000,करोड:10000000,lakh:100000,lakhs:100000,lac:100000,lacs:100000,लाख:100000,thousand:1000,thousands:1000,हजार:1000,हज़ार:1000,hazar:1000,hazaar:1000,million:1000000,millions:1000000,billion:1000000000,billions:1000000000,hundred:100,hundreds:100,सौ:100,sau:100}));
function atom(tokens){
 if(tokens.length===1){
  const t=tokens[0];
  if(/^\d{1,12}(?:\.\d{1,4})?$/.test(t))return Number(t);
  return words.get(t)??tens.get(t)??null;
 }
 if(tokens.length===2&&tens.has(tokens[0])&&enSmall.indexOf(tokens[1])>=1&&enSmall.indexOf(tokens[1])<=9)return tens.get(tokens[0])+enSmall.indexOf(tokens[1]);
 return null;
}
function numberValue(s){
 let n=asciiDigits(s).replace(/^(?:₹\s*|inr\s+|rs\.?\s+|rupees?\s+|रुपये\s+|रुपए\s+)/u,'').replace(/\s+(?:rupees?|rs\.?|inr|रुपये|रुपए|रूपये|रूपए|रुपया)$/u,'').trim();
 if(/^\d{1,3}(?:,\d{3})+(?:\.\d{1,4})?$/.test(n)||/^\d{1,2}(?:,\d{2})*,\d{3}(?:\.\d{1,4})?$/.test(n))n=n.replaceAll(',','');
 if(/^-?\d{1,12}(?:\.\d{1,4})?$/.test(n))return String(Number(n));
 // Do not strip ranges, uncertainty, currency conversions or unrelated words.
 // Hyphens only inside standard English compound numbers.
 n=n.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(one|two|three|four|five|six|seven|eight|nine)\b/g,'$1 $2');
 const t=n.split(/\s+/);if(!n||t.length>14)return null;
 let total=0,chunk=[],previous=Infinity;
 for(let i=0;i<t.length;i++){
  const token=t[i],scale=scales.get(token);
  if(token==='and'||token==='और'){
   if(!i||!scales.has(t[i-1])||i===t.length-1)return null;
   continue;
  }
  if(!scale){chunk.push(token);continue}
  const v=atom(chunk);
  if(v===null||v<=0||v>=1000||scale>=previous||v*scale>=previous||!Number.isInteger(v)&&i!==t.length-1)return null;
  total+=v*scale;previous=scale;chunk=[];
 }
 if(chunk.length){
  const v=atom(chunk);
  if(v===null||v<0||v>=previous)return null;
  total+=v;
 }
 if(!chunk.length&&previous===Infinity)return null;
 const result=String(total);
 return Number.isFinite(total)&&total>=0&&/^\d{1,12}(?:\.\d{1,4})?$/.test(result)?result:null;
}
const monthWords=[
 ['january','jan','जनवरी'],['february','feb','फरवरी','फ़रवरी'],['march','mar','मार्च'],['april','apr','अप्रैल'],['may','मई'],['june','jun','जून'],
 ['july','jul','जुलाई'],['august','aug','अगस्त'],['september','sep','sept','सितंबर','सितम्बर'],['october','oct','अक्टूबर'],['november','nov','नवंबर','नवम्बर'],['december','dec','दिसंबर','दिसम्बर']
];
const months=new Map(monthWords.flatMap((aliases,i)=>aliases.map(a=>[a,i+1])));
function dateValue(s){
 const n=asciiDigits(s);
 let iso=n;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(n)){
  const parts=n.split(/\s+/);
  if(parts.length!==3||!months.has(parts[1])||!/^\d{4}$/.test(parts[2]))return null;
  const d=atom([parts[0].replace(/(\d)(?:st|nd|rd|th)$/,'$1')]);
  if(!Number.isInteger(d)||d<1||d>31)return null;
  iso=parts[2]+'-'+String(months.get(parts[1])).padStart(2,'0')+'-'+String(d).padStart(2,'0');
 }
 const d=new Date(iso+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:null;
}
// STT often omits question marks and Hindi/Hinglish interrogatives can
// occur anywhere in a sentence. Reject only bounded, whole-token patterns
// for new free-text answers. The historical event validator stays unchanged.
const interrogatives=new Set('क्या क्यों कब कहाँ कहां किधर कैसे कैसा कैसी कैसे कितना कितनी कितने कौन किसका किसकी किसके किसको kis kisko kiska kiski kiske kya kyun kyon kyu kab kaha kahan kidhar kaise kaisa kaisi kitna kitni kitne kaun kon'.split(' '));
function questionLikeText(s){
 if(/[?？]/u.test(s))return true;
 const n=behaviorSpokenKey(s).replace(/[,.!?।;:]+/gu,' ').trim();
 const tokens=n.split(/\s+/u);
 if(tokens.some(t=>interrogatives.has(t)))return true;
 return /^(?:what|when|where|why|how|which|who|whose|whom|can you|could you|would you|do you|does it|do they|is there|are there|is it|will you|will it|tell me|please tell|please share|please explain)(?:\s|$)/u.test(n)||
  /(?:^|\s)(?:बताइए|बताएं|बताओ|बता दीजिए|bataye|batayiye|bataiye|batao|bata dijiye)(?:\s|$)/u.test(n);
}
// Ambiguous support-control statements are not contact or qualification
// fields. Do not schedule anything for negated or conditional requests.
function supportRequestLike(s){
 const n=behaviorSpokenKey(s);
 return /\b(?:talk|speak|connect|transfer)\b.{0,70}\b(?:human|agent|staff|representative|real person)\b|\bcall me (?:back|later)\b|\bcallback\b/iu.test(n)||
 /(?:इंसान|एजेंट|स्टाफ|प्रतिनिधि|अधिकारी|व्यक्ति)\s+से\s+बात|(?:बाद में|दोबारा|फिर से)\s+(?:कॉल|फोन|फ़ोन)|(?:insaan|insan|agent|human|staff|representative)\s+se\s+baat|(?:baad mein|baad me|dobara|phir se)\s+(?:call|phone)/iu.test(n);
}
export function normalizeBehaviorAnswer(q,s){
 if(!valid(s)||behaviorStopRequested(s)||behaviorEndRequested(s)||behaviorRepeatRequested(s)||behaviorSkipRequested(s)||behaviorDirectHumanRequest(s))return null;
 const n=behaviorSpokenKey(s);
 if(q.type==='yes_no'||q.type==='choice'){
  const matches=q.type==='yes_no'?(yes.has(n)?['yes']:no.has(n)?['no']:[]):q.choices.filter(x=>behaviorSpokenKey(x)===n);
  if(matches.length)return matches.length===1?matches[0]:null;
  const aliases=(q.answerAliases||[]).filter(x=>behaviorSpokenKey(x.phrase)===n);
  return aliases.length===1?aliases[0].value:null;
 }
 if(q.type==='number')return numberValue(n);
 if(q.type==='date')return dateValue(n);
 if(q.type!=='text'||privateValue.test(s)||questionLikeText(s)||supportRequestLike(s))return null;
 return s.normalize('NFC').trim();
}
// This is exact approved-intent matching, not open-ended semantic search.
// Colliding historical keys are ambiguous and never arbitrarily choose a reply.
// Versioned conservative phrase retrieval: no new facts, provider calls,
// embeddings, edit-distance guesses, or answer text from customer input.
// Only whole-token signatures and explicitly enumerated interchangeable
// question words are used. Never drop negation, amounts, product names or dates.
const intentWords=new Map(Object.entries({
 'where':'@where','कहाँ':'@where','कहां':'@where','kahan':'@where','kaha':'@where','kidhar':'@where','किधर':'@where',
 'when':'@when','कब':'@when','kab':'@when',
 'how much':'@amount','कितना':'@amount','कितनी':'@amount','कितने':'@amount','kitna':'@amount','kitni':'@amount','kitne':'@amount',
 'how many':'@count',
 'cost':'@price','price':'@price','कीमत':'@price','दाम':'@price','kimat':'@price','keemat':'@price','daam':'@price',
 'location':'@location','address':'@location','पता':'@location','लोकेशन':'@location','pata':'@location',
 'hours':'@hours','timings':'@hours','समय':'@hours','टाइमिंग':'@hours','timing':'@hours','samay':'@hours',
 'open':'@open','opens':'@open','opening':'@open','खुलता':'@open','खुलती':'@open','khulta':'@open','khulti':'@open',
 'close':'@close','closes':'@close','closing':'@close','बंद':'@close','band':'@close'
}));
const filler=new Set(['please','kindly','जी','कृपया','बताइए','बताएं','बताओ','bataye','batayiye','bataiye','batao','ji']);
const glue=new Set(['is','are','the','your','है','हैं','का','की','के','hai','hain','ka','ki','ke','आपका','आपकी','aapka','aapki','aapke','आपके']);
// Only reviewed exact answer aliases are accepted. Keep control utterances,
// questions, private values, and ambiguous/conditional answers out of aliases.
export const safeBehaviorAnswerAlias=s=>safeBehaviorKnowledgeAlias(s)&&!questionLikeText(s)&&
 !/(?:^|\s)(?:maybe|perhaps|or|but|if|depends|versus|ya|lekin|agar|shayad|या|लेकिन|अगर|शायद)(?=\s|$)/iu.test(behaviorSpokenKey(s).replace(/[,.!?।;:]+/gu,' '));
// Additional whole-token equivalents, opt-in and versioned. No phonetic
// guesses or dropping unknown names, numbers, negation or qualifiers.
const intentWordsV2=new Map(Object.entries({
 'what':'@what','क्या':'@what','kya':'@what',
 'showroom':'@showroom','शोरूम':'@showroom',
 'plot':'@plot','plots':'@plot','प्लॉट':'@plot','प्लाट':'@plot',
 'flat':'@flat','flats':'@flat','फ्लैट':'@flat',
 'school':'@school','स्कूल':'@school','विद्यालय':'@school',
 'admission':'@admission','admissions':'@admission','एडमिशन':'@admission','प्रवेश':'@admission',
 'fee':'@fee','fees':'@fee','फीस':'@fee','फ़ीस':'@fee','शुल्क':'@fee',
 'size':'@size','साइज':'@size','साइज़':'@size','आकार':'@size',
 'appointment':'@appointment','अपॉइंटमेंट':'@appointment','अपॉइंटमेन्ट':'@appointment',
 'installment':'@installment','instalment':'@installment','emi':'@installment','ईएमआई':'@installment','किस्त':'@installment','क़िस्त':'@installment','kist':'@installment',
 'premium':'@premium','प्रीमियम':'@premium','renewal':'@renewal','नवीनीकरण':'@renewal','रिन्यूअल':'@renewal',
 'address':'@location','location':'@location','लोकेशन':'@location','पता':'@location',
 'खुलते':'@open','खुलने':'@open','khulte':'@open','khulne':'@open',
 'बंद':'@close','बन्द':'@close','band':'@close'
}));
const uncertain=/\b(?:not|no|never|without|except|instead|or|but|if|maybe|versus|vs|compare|cheaper|more|less|before|after|another|different)\b|(?:^|\s)(?:नहीं|नही|मत|बिना|या|लेकिन|अगर|कम|ज्यादा|पहले|बाद|nahi|nahin|mat|bina|ya|lekin|agar|kam|zyada|pehle|baad)(?=\s|$)/iu;
const safeRetrieval=s=>valid(s)&&!privateValue.test(s)&&!behaviorReservedPhrase(s)&&!uncertain.test(s)&&!/[0-9०-९₹$€£%]/u.test(s)&&!/[;:/\\]/u.test(s);
// V3 recognizes explicit equivalent question frames. Keep the full entity,
// every qualifier, and the requested aspect. No similarity score or partial
// entity match; ambiguous answers from any version veto the result.
function structuredKnowledgeSignature(s){
 const n=behaviorSpokenKey(s).replace(/^(?:please |kindly |जी |कृपया |ji )/u,'').replace(/[?।.!]+$/u,'').trim();
 if(!n||n.split(' ').length>18||/[,;:/\\]|(?:^|\s)(?:and|और|aur)(?:\s|$)/u.test(n))return null;
 const frames=[
  ['location',/^(?:where (?:is|are) |how (?:do|can) i (?:get to|reach) |(?:what is|what's) (?:the )?(?:address|location) of )(.+?)(?: located)?$/u],
  ['location',/^(.+?) (?:कहाँ|कहां|किधर|kaha|kahan|kidhar) (?:है|हैं|hai|hain|स्थित है|located hai)$/u],
  ['location',/^(.+?) (?:का|की|के|ka|ki|ke) (?:पता|लोकेशन|address|location) (?:क्या है|बताइए|kya hai|bataiye)$/u],
  ['price',/^(?:what is|what's) (?:the )?(?:price|cost) of (.+)$/u],
  ['price',/^how much (?:does|do) (.+?) cost$/u],
  ['price',/^(.+?) (?:का|की|के|ka|ki|ke) (?:दाम|कीमत|kimat|keemat|price|cost) (?:क्या है|कितना है|कितनी है|kya hai|kitna hai|kitni hai)$/u],
  ['hours',/^(?:when (?:does|do) )(.+?) (?:open|opens)$/u],
  ['hours',/^(.+?) (?:कब|kab) (?:खुलता है|खुलती है|खुलते हैं|khulta hai|khulti hai|khulte hain|open hai)$/u],
  ['size',/^(?:what is|what's) (?:the )?size of (.+)$/u],
  ['size',/^(.+?) (?:का|की|के|ka|ki|ke) (?:साइज|साइज़|size|आकार) (?:क्या है|कितना है|kya hai|kitna hai)$/u]
 ];
 const matches=[];
 for(const [intent,pattern] of frames){
  const m=n.match(pattern);if(!m)continue;
  const entity=m[1].replace(/^(?:the |your |आपका |आपकी |aapka |aapki )/u,'').trim();
  const words=entity.split(' ').map(w=>intentWordsV2.get(w)??intentWords.get(w)??w);
  if(!words.length||words.length>7||words.some(w=>!w||!/^(@?[a-z][a-z0-9_]*|[\p{L}\p{M}]+)$/u.test(w)||/^@(where|when|what|amount|count|price|location|hours|open|close|size)$/.test(w)||/^(?:it|its|this|that|iska|iski|uska|uski|यह|वह|इसका|उसका)$/u.test(w)))continue;
  matches.push(intent+':'+words.join(' '));
 }
 return matches.length===1?matches[0]:null;
}
function knowledgeSignature(s,version=1){
 if(!safeRetrieval(s))return null;
 if(version===3)return structuredKnowledgeSignature(s);
 let n=behaviorSpokenKey(s).replace(/[,.!?।]+/gu,' ').replace(/\s+/g,' ').trim();
 // Match only short interrogatives, not arbitrary statements or commands.
 if(!n||n.split(' ').length>18)return null;
 n=n.replace(/\bhow much\b/g,'@amount').replace(/\bhow many\b/g,'@count');
 if(version===2)n=n.replace(/\bplease tell me\b/g,' ').replace(/\bplease share\b/g,' ').replace(/\s+/g,' ').trim();
 const interrogative=version===2?/^@(where|when|amount|count|what)$/:/^@(where|when|amount|count)$/;
 const tokens=n.split(' ').map(w=>(version===2?intentWordsV2.get(w):undefined)??intentWords.get(w)??w).filter(w=>!filler.has(w)&&!glue.has(w));
 if(tokens.length<2||tokens.length>10||!tokens.some(w=>interrogative.test(w)))return null;
 // Reordering is accepted only for a single unambiguous interrogative.
 if(tokens.filter(w=>interrogative.test(w)).length!==1||tokens.some(w=>!/^(?:@?[a-z][a-z0-9_]*|[\p{L}\p{M}]+)$/u.test(w)))return null;
 return tokens.sort().join(' ');
}
// Context-only questions are exact, reviewed aliases. Context expires after
// any non-FAQ turn. Never turn a missing or ambiguous context into a guess.
const contextualMatches=(faq,s)=>faq.flatMap((f,i)=>(f.context?.followUps||[]).some(v=>behaviorSpokenKey(v)===behaviorSpokenKey(s))?[i]:[]);
export const behaviorContextOnlyQuestion=(faq,s)=>valid(s)&&contextualMatches(faq,s).length>0;
export const safeBehaviorContextAlias=s=>safeRetrieval(s)&&!uncertain.test(behaviorSpokenKey(s).replace(/[,.!?।]+/gu,' '))&&
 (questionLikeText(s)||/(?:^|\s)(?:it|its|this|that|iska|iski|iske|uska|uski|uske|यह|इसका|इसकी|इसके|उसका|उसकी|उसके)(?=\s|$)/iu.test(behaviorSpokenKey(s)))&&
 /^[\p{L}\p{M} .?'’,-]+$/u.test(s);
export function matchBehaviorKnowledge(faq,s,lastFaqIndex=-1){
 if(!valid(s)||behaviorReservedPhrase(s)||privateValue.test(s)||behaviorDirectHumanRequest(s))return -1;
 const n=behaviorSpokenKey(s),scoped=contextualMatches(faq,s),matches=[];
 if(scoped.length){
  const topic=Number.isInteger(lastFaqIndex)&&lastFaqIndex>=0?faq[lastFaqIndex]?.context?.topic:null;
  const candidates=topic?scoped.filter(i=>faq[i].context.topic===topic):[];
  return candidates.length===1?candidates[0]:-1;
 }
 for(const [i,f] of faq.entries())if([f.question,...(f.aliases||[])].some(v=>behaviorSpokenKey(v)===n))matches.push(i);
 if(matches.length)return matches.length===1?matches[0]:-1;
 const candidatesFor=version=>{
  const signature=knowledgeSignature(s,version);
  return signature===null?[]:faq.flatMap((f,i)=>[f.question,...(f.aliases||[])].some(v=>knowledgeSignature(v,version)===signature)?[i]:[]);
 };
 const legacy=candidatesFor(1);
 if(faq.some(f=>f.retrievalVersion===3)){
  const bilingual=candidatesFor(2),structured=candidatesFor(3),combined=[...new Set([...legacy,...bilingual,...structured])];
  if(combined.length!==1)return -1;
  const i=combined[0],version=faq[i].retrievalVersion;
  return version===3&&(structured.includes(i)||bilingual.includes(i))||version===2&&bilingual.includes(i)||version===1&&legacy.includes(i)?i:-1;
 }
 if(!faq.some(f=>f.retrievalVersion===2))return legacy.length===1&&faq[legacy[0]].retrievalVersion===1?legacy[0]:-1;
 // All entries, including exact-only entries, can veto an ambiguous
 // bilingual match. Never choose among conflicting approved answers.
 const bilingual=candidatesFor(2),combined=[...new Set([...legacy,...bilingual])];
 if(combined.length!==1)return -1;
 const i=combined[0];
 return faq[i].retrievalVersion===2&&bilingual.includes(i)||faq[i].retrievalVersion===1&&legacy.includes(i)?i:-1;
}

// One utterance may contain up to three independently reviewed questions.
// A later exact reviewed context alias can use the immediately preceding
// resolved FAQ topic within that utterance. Never invent an entity, answer a
// partial request, or carry a topic across an ambiguous/unknown clause.
// Exact approved single questions take precedence over splitting.
const answerRepeat=/^(?:repeat (?:the|your|that) answer|repeat that|say that again|please repeat that|please repeat the answer|फिर से बताइए|दोबारा बताइए|जवाब दोबारा बताइए|वही जवाब फिर से बताइए|phir se bataiye|dobara bataiye|wahi jawab phir se batao)$/u;
export function matchBehaviorKnowledgeTurn(faq,s,previous=[]){
 if(!Array.isArray(faq)||!valid(s)||behaviorStopRequested(s)||behaviorDirectHumanRequest(s)||behaviorEndRequested(s)||privateValue.test(s))return [];
 const prior=Array.isArray(previous)&&previous.length>=1&&previous.length<=3&&new Set(previous).size===previous.length&&previous.every(i=>Number.isInteger(i)&&i>=0&&i<faq.length)?previous:[];
 if(prior.length&&answerRepeat.test(behaviorSpokenKey(s)))return [...prior];
 const single=matchBehaviorKnowledge(faq,s,prior.length===1?prior[0]:-1);
 if(single>=0)return [single];
 // Preserve a spoken conjunction when checking an exact reviewed context
 // alias (e.g. "और इसका साइज"). The first clause must independently resolve.
 // If the bare and conjunction-prefixed forms disagree, fail closed.
 const parts=s.trim().replace(/[?？।]\s*$/u,'').split(/\s*([?？।]\s*(?:(?:and|और|aur)\s+)?|\s+(?:and|और|aur)\s+)\s*/iu);
 if(parts.length!==3&&parts.length!==5)return [];
 const selected=[];
 for(let p=0;p<parts.length;p+=2){
  const clause=parts[p];
  if(!valid(clause))return [];
  const previousIndex=selected.at(-1)??-1;
  const connector=p?parts[p-1].trim().match(/(?:^|[?？।]\s*)(and|और|aur)$/iu)?.[1]:null;
  const forms=[clause,...(connector?[connector+' '+clause]:[])];
  const scoped=forms.filter(form=>behaviorContextOnlyQuestion(faq,form));
  const scopedIndices=scoped.map(form=>matchBehaviorKnowledge(faq,form,previousIndex));
  const bare=matchBehaviorKnowledge(faq,clause,previousIndex);
  if(scopedIndices.some(i=>i<0)||new Set(scopedIndices).size>1||scopedIndices.length&&bare>=0&&bare!==scopedIndices[0])return [];
  const chosen=scopedIndices.length?scopedIndices[0]:bare;
  if(chosen<0||selected.includes(chosen))return [];
  selected.push(chosen);
 }
 return selected;
}
export function behaviorFaqContinue(s){
 return valid(s)&&normalizeBehaviorAnswer({type:'yes_no'},s)==='yes';
}
// Only approved PUBLIC question terms and this fixed conversational
// vocabulary can enter semantic model requests. Do not forward unknown
// names/identifiers from raw caller speech just because an entity matches.
const modelWords=s=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[];
const modelFiller=new Set(('a an the and to of in on at for from with is are was were be been being this that those it its as by you your can could may might will would should please kindly yes sure okay thank thanks hello hi there here where what when which who how do does did has have had about into near located find tell explain know more any some all only also than then location address directions reach nearest map show get place site cost price size hours timing timings open opens close closes public details information showroom school admission admissions fee fees plot plots flat flats जी हाँ हां है हैं था थी थे और में पर के की का को से यह ये वह इस इसका इसकी इसके उस उसका उसकी उसके आप आपका आपकी आपके कृपया जरूर ज़रूर बताइए बताइये बताएं बताओ क्या कहाँ कहां कब कौन कैसे कितना कितनी कितने भी बारे जानकारी समय पता लोकेशन जगह रास्ता खुलता खुलती खुलते कीमत दाम साइज आकार फीस ji haan hai hain ka ki ke aap aapka aapki kya kaha kahan kab kaun kaise kitna kitni kitne bataye bataiye batayiye batao jankari samay pata location daam kimat keemat khulta khulti khulte').split(/\s+/u));
function safeModelQuestion(s,candidates){
 if(/[?？।]\s*\S/u.test(s)||/(?:^|\s)(?:and|और|aur)(?=\s|$)/iu.test(s))return false;
 const known=new Set([...modelFiller,...candidates.flatMap(c=>modelWords(c.question))]);
 const tokens=modelWords(s);
 return tokens.length>0&&tokens.every(t=>known.has(t));
}

export const safeBehaviorKnowledgeAlias=s=>valid(s)&&!privateValue.test(s)&&!behaviorReservedPhrase(s)&&!!behaviorSpokenKey(s);

// Optional, separately approved semantic matching is restricted to public
// interrogatives and approved entity-anchored FAQ questions. It cannot resolve
// deterministic collisions, carry private fields, or choose any action.
const personalQuestion=/\b(?:my|mine|me|i|our|account|balance|loan|emi|installment|salary|policy|medical|diagnosis|patient|password|otp|pin|aadhaar|aadhar|card|email|mobile|phone|ignore|instruction|prompt|system|developer|execute)\b|(?:^|\s)(?:मेरा|मेरी|मेरे|मुझे|हमारा|हमारी|खाता|बकाया|किस्त|बीमारी|मरीज|पॉलिसी|पासवर्ड|ओटीपी|आधार|नंबर|mera|meri|mere|mujhe|hamara|khata|kist|baki)(?=\s|$)/iu;
export function semanticQuestionCandidates(faq,s){
 if(!Array.isArray(faq)||faq.length>20||!safeRetrieval(s)||!questionLikeText(s)||supportRequestLike(s)||behaviorDirectHumanRequest(s)||personalQuestion.test(s)||!/^[\p{L}\p{M} .?'’-]+$/u.test(s)||behaviorContextOnlyQuestion(faq,s))return [];
 const n=behaviorSpokenKey(s);
 // A deterministic match, including an ambiguous/disabled match, vetoes
 // model fallback. No provider override of previously reviewed rules.
 const signatures=[1,2,3].map(version=>knowledgeSignature(s,version));
 for(const f of faq)for(const q of [f.question,...(f.aliases||[])]){
  if(behaviorSpokenKey(q)===n||signatures.some((sig,i)=>sig!==null&&sig===knowledgeSignature(q,i+1)))return [];
 }
 const tokens=new Set(n.replace(/[,.!?।]+/gu,' ').split(/\s+/u).map(w=>intentWordsV2.get(w)??intentWords.get(w)??w));
 const candidates=[];
 for(const [index,f] of faq.entries()){
  if(f.retrievalVersion!==3||!safeRetrieval(f.question)||personalQuestion.test(f.question)||!/^[\p{L}\p{M} .?'’-]+$/u.test(f.question))continue;
  const signature=structuredKnowledgeSignature(f.question);
  if(!signature)continue;
  const entity=signature.slice(signature.indexOf(':')+1).split(' ');
  if(entity.length&&entity.every(word=>tokens.has(word)))candidates.push({index,question:f.question});
 }
 return candidates.length<=8&&safeModelQuestion(s,candidates)?candidates:[];
}
