// Bounded, deterministic Indian speech interpretation. No provider request,
// inferred private fact, fuzzy intent match or invented value. Approved FAQ
// variants are input aliases only; the response always uses the pinned answer.
const bad=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
export const behaviorSpokenKey=s=>typeof s==='string'?s.normalize('NFKC').trim().replace(/[।.!?,;:]+$/u,'').trim().replace(/\s+/g,' ').toLowerCase():'';
const stop=/(?:\bstop calling\b|\bdo not (?:call|contact)\b|\bdon['’]?t (?:call|contact)\b|\bno more calls\b|\bremove my number\b|\bunsubscribe\b|(?:कॉल|फोन|फ़ोन)\s*(?:मत\s*(?:कर|कीजिए|लग)|(?:नहीं|नही)\s*(?:कर|चाहिए|चाहिये)|बंद\s*(?:कर|कीजिए))|(?:मत|नहीं|नही)\s*(?:कॉल|फोन|फ़ोन)\s*(?:कर|कीजिए|लग)|नंबर हटा|नम्बर हटा|(?:call|phone)\s+(?:mat|nahi|nahin)\s+(?:kar|karo|karna|kariye|chahiye)|(?:call|phone)\s+band\s+kar)/iu;
const end=/^(?:hang up|end call|not interested|no more questions|done|bye|thank you|thanks|बात नहीं करनी|अभी बात नहीं करनी|रुचि नहीं है|अलविदा|बस|धन्यवाद|और कुछ नहीं|abhi baat nahi karni|abhi nahi baat karni|bas dhanyavad)$/iu;
const repeat=/^(?:repeat|again|say again|pardon|hello|hi|दोबारा बोलिए|फिर से पूछिए|सुनाई नहीं दिया|हेलो|नमस्ते|हम्म|phir se boliye|dobara boliye|sunai nahi diya)$/iu;
const skip=/^(?:skip|skip question|छोड़िए|छोड़ दो|नहीं बताना|chhodiye|chhod do|nahi batana)$/iu;
export const behaviorStopRequested=s=>typeof s==='string'&&s.length<=2000&&!bad.test(s)&&stop.test(behaviorSpokenKey(s));
export const behaviorEndRequested=s=>end.test(behaviorSpokenKey(s));
export const behaviorRepeatRequested=s=>repeat.test(behaviorSpokenKey(s));
export const behaviorSkipRequested=s=>skip.test(behaviorSpokenKey(s));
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
export function normalizeBehaviorAnswer(q,s){
 if(!valid(s)||behaviorStopRequested(s)||behaviorEndRequested(s)||behaviorRepeatRequested(s)||behaviorSkipRequested(s))return null;
 const n=behaviorSpokenKey(s);
 if(q.type==='yes_no')return yes.has(n)?'yes':no.has(n)?'no':null;
 if(q.type==='choice'){
  const matches=q.choices.filter(x=>behaviorSpokenKey(x)===n);
  return matches.length===1?matches[0]:null;
 }
 if(q.type==='number')return numberValue(n);
 if(q.type==='date')return dateValue(n);
 if(q.type!=='text'||privateValue.test(s)||/[?？]/u.test(s)||/^(?:what|when|where|why|how|can you|could you|क्या|क्यों|कब|कहाँ|कहां|कैसे)\s/iu.test(s.trim()))return null;
 return s.normalize('NFC').trim();
}
// This is exact approved-intent matching, not open-ended semantic search.
// Colliding historical keys are ambiguous and never arbitrarily choose a reply.
export function matchBehaviorKnowledge(faq,s){
 if(!valid(s)||behaviorReservedPhrase(s)||privateValue.test(s))return -1;
 const n=behaviorSpokenKey(s),matches=[];
 for(const [i,f] of faq.entries())if([f.question,...(f.aliases||[])].some(v=>behaviorSpokenKey(v)===n))matches.push(i);
 return matches.length===1?matches[0]:-1;
}
export const safeBehaviorKnowledgeAlias=s=>valid(s)&&!privateValue.test(s)&&!behaviorReservedPhrase(s)&&!!behaviorSpokenKey(s);
