import {industries} from './landing-industries.mjs';
const locales={
 Hindi:['hi-IN','हिन्दी'],Telugu:['te-IN','తెలుగు'],Tamil:['ta-IN','தமிழ்'],Kannada:['kn-IN','ಕನ್ನಡ'],Malayalam:['ml-IN','മലയാളം'],Marathi:['mr-IN','मराठी'],English:['en-IN','English']
};
const conversations={
 Hindi:['नमस्ते! आपने दो बेडरूम वाले घर के बारे में पूछा था।','जी, रायपुर में घर देख रहे हैं।','आपका बजट कितना है?','चालीस लाख तक। क्या हम घर देखने आ सकते हैं?'],
 Telugu:['నమస్కారం! రెండు పడకగదుల ఇల్లు గురించి మీరు అడిగారు కదా?','అవును, రాయ్‌పూర్‌లో ఇల్లు చూస్తున్నాం.','మీ బడ్జెట్ ఎంత?','నలభై లక్షల వరకు. ఇల్లు చూడటానికి రావచ్చా?'],
 Tamil:['வணக்கம்! இரண்டு படுக்கையறைகள் உள்ள வீடு பற்றி கேட்டிருந்தீர்கள்.','ஆம், ராய்ப்பூரில் வீடு தேடுகிறோம்.','உங்கள் பட்ஜெட் எவ்வளவு?','நாற்பது லட்சம் வரை. வீட்டைப் பார்க்க வரலாமா?'],
 Kannada:['ನಮಸ್ಕಾರ! ಎರಡು ಮಲಗುವ ಕೋಣೆಗಳ ಮನೆಯ ಬಗ್ಗೆ ಕೇಳಿದ್ದಿರಿ.','ಹೌದು, ರಾಯಪುರದಲ್ಲಿ ಮನೆ ಹುಡುಕುತ್ತಿದ್ದೇವೆ.','ನಿಮ್ಮ ಬಜೆಟ್ ಎಷ್ಟು?','ನಲವತ್ತು ಲಕ್ಷದವರೆಗೆ. ಮನೆ ನೋಡಲು ಬರಬಹುದೇ?'],
 Malayalam:['നമസ്കാരം! രണ്ട് കിടപ്പുമുറികളുള്ള വീടിനെക്കുറിച്ച് ചോദിച്ചിരുന്നല്ലോ.','അതെ, റായ്പൂരിൽ വീട് അന്വേഷിക്കുകയാണ്.','നിങ്ങളുടെ ബജറ്റ് എത്രയാണ്?','നാൽപ്പത് ലക്ഷം വരെ. വീട് കാണാൻ വരാമോ?'],
 Marathi:['नमस्कार! तुम्ही दोन बेडरूमच्या घराबद्दल विचारलं होतं.','हो, आम्ही रायपूरमध्ये घर शोधत आहोत.','तुमचं बजेट किती आहे?','चाळीस लाखांपर्यंत. घर पाहायला येऊ शकतो का?'],
 English:['Hello! You asked about a two-bedroom home.','Yes, we are looking in Raipur.','What budget do you have in mind?','Up to forty lakh. Could we visit the property?']
};
const samples={
 Hindi:['आप किस कक्षा में प्रवेश के बारे में पूछ रहे हैं?','कल आपकी सर्विस अपॉइंटमेंट है। समय बदलना हो तो हमारी टीम से संपर्क करें।','आप किस इलाके में घर ढूँढ रहे हैं? आपका बजट कितना है?','आपके वित्तीय संस्थान की ओर से एक सूचना है। विवरण के लिए आधिकारिक पोर्टल खोलें।','हमारी शाखा का समय बदल गया है। नया समय बैंक की आधिकारिक वेबसाइट पर देखें।','आपकी पॉलिसी के नवीनीकरण की सूचना है। विवरण के लिए बीमा कंपनी का आधिकारिक ऐप खोलें।'],
 Telugu:['మీరు ఏ తరగతి ప్రవేశం గురించి అడుగుతున్నారు?','మీ సర్వీస్ అపాయింట్‌మెంట్ రేపు ఉంది. సమయం మార్చాలంటే మా బృందాన్ని సంప్రదించండి.','మీరు ఏ ప్రాంతంలో ఇల్లు చూస్తున్నారు? మీ బడ్జెట్ ఎంత?','మీ ఆర్థిక సంస్థ నుంచి ఒక సమాచారం ఉంది. వివరాలకు అధికారిక పోర్టల్ చూడండి.','మా శాఖ పని వేళలు మారాయి. కొత్త వేళలను బ్యాంకు అధికారిక వెబ్‌సైట్‌లో చూడండి.','మీ పాలసీ పునరుద్ధరణకు సంబంధించిన సమాచారం ఉంది. బీమా సంస్థ అధికారిక యాప్ చూడండి.'],
 Tamil:['எந்த வகுப்பில் சேர்வது பற்றி விசாரிக்கிறீர்கள்?','உங்கள் சேவை சந்திப்பு நாளை உள்ளது. நேரத்தை மாற்ற எங்கள் குழுவைத் தொடர்புகொள்ளுங்கள்.','எந்தப் பகுதியில் வீடு தேடுகிறீர்கள்? உங்கள் பட்ஜெட் எவ்வளவு?','உங்கள் நிதி நிறுவனத்திலிருந்து ஓர் அறிவிப்பு உள்ளது. விவரங்களுக்கு அதிகாரப்பூர்வ இணையதளத்தைப் பாருங்கள்.','எங்கள் கிளையின் வேலை நேரம் மாறியுள்ளது. புதிய நேரத்தை வங்கியின் அதிகாரப்பூர்வ இணையதளத்தில் பாருங்கள்.','உங்கள் காப்பீட்டைப் புதுப்பிப்பது குறித்த அறிவிப்பு உள்ளது. நிறுவனத்தின் அதிகாரப்பூர்வ செயலியைத் திறக்கவும்.'],
 Kannada:['ಯಾವ ತರಗತಿಯ ಪ್ರವೇಶದ ಬಗ್ಗೆ ಕೇಳುತ್ತಿದ್ದೀರಿ?','ನಿಮ್ಮ ಸೇವಾ ಭೇಟಿಯ ಸಮಯ ನಾಳೆ ಇದೆ. ಸಮಯ ಬದಲಾಯಿಸಲು ನಮ್ಮ ತಂಡವನ್ನು ಸಂಪರ್ಕಿಸಿ.','ನೀವು ಯಾವ ಪ್ರದೇಶದಲ್ಲಿ ಮನೆ ಹುಡುಕುತ್ತಿದ್ದೀರಿ? ನಿಮ್ಮ ಬಜೆಟ್ ಎಷ್ಟು?','ನಿಮ್ಮ ಹಣಕಾಸು ಸಂಸ್ಥೆಯಿಂದ ಸೂಚನೆ ಇದೆ. ವಿವರಗಳಿಗೆ ಅಧಿಕೃತ ಪೋರ್ಟಲ್ ನೋಡಿ.','ನಮ್ಮ ಶಾಖೆಯ ಸಮಯ ಬದಲಾಗಿದೆ. ಹೊಸ ಸಮಯವನ್ನು ಬ್ಯಾಂಕಿನ ಅಧಿಕೃತ ಜಾಲತಾಣದಲ್ಲಿ ನೋಡಿ.','ನಿಮ್ಮ ವಿಮಾ ಪಾಲಿಸಿಯ ನವೀಕರಣದ ಸೂಚನೆ ಇದೆ. ವಿವರಗಳಿಗೆ ವಿಮಾ ಸಂಸ್ಥೆಯ ಅಧಿಕೃತ ಆ್ಯಪ್ ತೆರೆಯಿರಿ.'],
 Malayalam:['ഏത് ക്ലാസിലെ പ്രവേശനത്തെക്കുറിച്ചാണ് അന്വേഷിക്കുന്നത്?','നിങ്ങളുടെ സർവീസ് അപ്പോയിന്റ്മെന്റ് നാളെയാണ്. സമയം മാറ്റാൻ ഞങ്ങളുടെ ടീമുമായി ബന്ധപ്പെടൂ.','ഏത് പ്രദേശത്താണ് വീട് അന്വേഷിക്കുന്നത്? നിങ്ങളുടെ ബജറ്റ് എത്രയാണ്?','നിങ്ങളുടെ ധനകാര്യ സ്ഥാപനത്തിൽനിന്ന് ഒരു അറിയിപ്പുണ്ട്. വിവരങ്ങൾക്ക് ഔദ്യോഗിക പോർട്ടൽ തുറക്കൂ.','ഞങ്ങളുടെ ശാഖയുടെ സമയം മാറിയിട്ടുണ്ട്. പുതിയ സമയം ബാങ്കിന്റെ ഔദ്യോഗിക വെബ്സൈറ്റിൽ നോക്കൂ.','പോളിസി പുതുക്കുന്നതിനെക്കുറിച്ച് ഒരു അറിയിപ്പുണ്ട്. ഇൻഷുറൻസ് കമ്പനിയുടെ ഔദ്യോഗിക ആപ്പ് തുറക്കൂ.'],
 Marathi:['कोणत्या इयत्तेच्या प्रवेशाबद्दल तुम्ही विचारत आहात?','तुमची सर्व्हिस अपॉइंटमेंट उद्या आहे. वेळ बदलण्यासाठी आमच्या टीमशी संपर्क साधा.','तुम्ही कोणत्या भागात घर शोधत आहात? तुमचं बजेट किती आहे?','तुमच्या वित्तीय संस्थेकडून एक सूचना आहे. तपशील अधिकृत पोर्टलवर पाहा.','आमच्या शाखेची वेळ बदलली आहे. नवीन वेळ बँकेच्या अधिकृत संकेतस्थळावर पाहा.','तुमच्या विमा पॉलिसीच्या नूतनीकरणाची सूचना आहे. तपशील विमा कंपनीच्या अधिकृत ॲपमध्ये पाहा.'],
 English:industries.map(s=>[s.speech,s.reply].filter(Boolean).join(' '))
};
const extraSamples={
 Hindi:['आप किस मॉडल की टेस्ट ड्राइव लेना चाहेंगे? किस दिन आना सुविधाजनक होगा?','क्या आप अपने कैश ऑन डिलीवरी ऑर्डर की पुष्टि करना चाहेंगे?'],
 Telugu:['ఏ మోడల్ టెస్ట్ డ్రైవ్ చేయాలనుకుంటున్నారు? ఏ రోజు మీకు అనుకూలం?','మీ క్యాష్ ఆన్ డెలివరీ ఆర్డర్‌ను నిర్ధారించాలనుకుంటున్నారా?'],
 Tamil:['எந்த மாடலை டெஸ்ட் டிரைவ் செய்ய விரும்புகிறீர்கள்? எந்த நாள் வசதியாக இருக்கும்?','உங்கள் கேஷ் ஆன் டெலிவரி ஆர்டரை உறுதிப்படுத்த விரும்புகிறீர்களா?'],
 Kannada:['ಯಾವ ಮಾದರಿಯ ಕಾರನ್ನು ಟೆಸ್ಟ್ ಡ್ರೈವ್ ಮಾಡಲು ಬಯಸುತ್ತೀರಿ? ಯಾವ ದಿನ ಅನುಕೂಲ?','ನಿಮ್ಮ ಕ್ಯಾಶ್ ಆನ್ ಡೆಲಿವರಿ ಆರ್ಡರ್ ಅನ್ನು ಖಚಿತಪಡಿಸಲು ಬಯಸುತ್ತೀರಾ?'],
 Malayalam:['ഏത് മോഡലാണ് ടെസ്റ്റ് ഡ്രൈവ് ചെയ്യാൻ ആഗ്രഹിക്കുന്നത്? ഏത് ദിവസമാണ് സൗകര്യം?','നിങ്ങളുടെ ക്യാഷ് ഓൺ ഡെലിവറി ഓർഡർ സ്ഥിരീകരിക്കാൻ ആഗ്രഹിക്കുന്നുണ്ടോ?'],
 Marathi:['कोणत्या मॉडेलची टेस्ट ड्राइव्ह घ्यायला आवडेल? कोणता दिवस सोयीचा आहे?','तुमची कॅश ऑन डिलिव्हरी ऑर्डर कायम करायची आहे का?'],
 English:['Which model would you like to test drive, and which day suits you?','Would you like to confirm your cash-on-delivery order?']
};
const gallery=[...industries,{id:'automotive',label:'Automotive',heading:'Arrange a test drive',line:'Capture a vehicle and a preferred showroom visit.'},{id:'ecommerce',label:'E-commerce',heading:'Confirm an order',line:'Check delivery intent before an order leaves the warehouse.'}];
const galleryScripts=Object.fromEntries(Object.entries(samples).map(([language,lines])=>[language,[...lines,...extraSamples[language]]]));
export function languageChooser(id,label){
 const native=s=>Array.from(s,c=>c.codePointAt(0)>127?'&#'+c.codePointAt(0)+';':c).join('');
 return '<div class="demo-language"><label class="pill" for="'+id+'">'+label+' <select id="'+id+'">'+Object.keys(locales).map(l=>'<option>'+l+'</option>').join('')+'</select></label><div class="language-pills" role="group" aria-label="'+label+'">'+Object.entries(locales).map(([l,[code,name]])=>'<button type="button" data-select="'+id+'" value="'+l+'" lang="'+code+'" aria-pressed="'+(l==='Hindi')+'">'+native(name)+'</button>').join('')+'</div></div>';
}
export function voiceGallery(){
 return languageChooser('sample-lang','Example language')+'<div class="voice-grid">'+gallery.map((s,i)=>'<article id="sample-'+s.id+'" class="card voice"><small>'+s.label+'</small><h3>'+s.heading+'</h3><p>'+s.line+'</p><button type="button" data-sample="'+i+'">▶ Play example</button><details><summary>Transcript</summary><p class="sample-script">'+galleryScripts.English[i]+'</p></details></article>').join('')+'</div><p id="sample-status" role="status"></p>';
}
export const demosJs=`
const locales=${JSON.stringify(locales)},conversations=${JSON.stringify(conversations)},samples=${JSON.stringify(galleryScripts)};
const conversation=document.querySelector('#conversation-lang'),sampleLang=document.querySelector('#sample-lang');
let active=null;
function stop(){
 if(!active)return;
 active.textContent='▶ Play example';active=null;window.speechSynthesis?.cancel();
}
function renderConversation(){
 const box=document.getElementById('messages');
 box.lang=locales[conversation.value][0];
 box.replaceChildren(...conversations[conversation.value].map(text=>{const line=document.createElement('p');line.textContent=text;return line}));
}
function renderSamples(){
 stop();document.getElementById('sample-status').textContent='';
 document.querySelectorAll('[data-sample]').forEach(button=>{
 const script=button.parentElement.querySelector('.sample-script');script.textContent=samples[sampleLang.value][Number(button.dataset.sample)];script.lang=locales[sampleLang.value][0];});
}
function sync(select){
 for(const choice of document.querySelectorAll('[data-select="'+select.id+'"]'))choice.setAttribute('aria-pressed',String(choice.value===select.value));
 if(select===conversation)renderConversation();else renderSamples();
}
for(const select of [conversation,sampleLang].filter(Boolean)){select.onchange=()=>sync(select);sync(select)}
for(const button of document.querySelectorAll('[data-select]'))button.onclick=()=>{const select=document.getElementById(button.dataset.select);select.value=button.value;sync(select)};
for(const button of document.querySelectorAll('[data-sample]'))button.onclick=()=>{
 const wasActive=active===button;stop();if(wasActive)return;
 const script=button.parentElement.querySelector('.sample-script'),status=document.getElementById('sample-status');
 const showText=()=>{script.parentElement.open=true;status.textContent='Audio is unavailable for this language on this device. The transcript is open.'};
 if(!window.speechSynthesis){showText();return}
 const voice=speechSynthesis.getVoices().find(v=>v.lang.split(/[-_]/)[0]===script.lang.split('-')[0]);
 if(!voice){showText();return}
 const utterance=new SpeechSynthesisUtterance(script.textContent);utterance.lang=script.lang;utterance.voice=voice;
 active=button;button.textContent='■ Stop example';status.textContent='';
 utterance.onend=utterance.onerror=e=>{if(active!==button)return;button.textContent='▶ Play example';active=null;if(e.type==='error')showText()};
 speechSynthesis.speak(utterance);
};
window.speechSynthesis?.getVoices();window.addEventListener('pagehide',stop);
`;
