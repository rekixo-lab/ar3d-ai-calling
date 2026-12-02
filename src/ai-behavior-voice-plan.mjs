// Exact saved-version speech plan. No network, storage, funding or call side effects.
import {validateBehaviorConfig,behaviorControlReply} from './ai-behavior-core.mjs';
import {sha256hex} from './core.mjs';
const classic=new Set('shubh aditya ritu priya neha rahul pooja rohan simran kavya amit dev ishita shreya ratan varun manan sumit roopa kabir aayan ashutosh advait anand tanya tarun sunny mani gokul vijay shruti suhani mohit kavitha rehan soham rupali'.split(' '));
const privateText=/(?:[\d०-९][\s-]?){8}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\{\{|\b(?:otp|password|cvv|aadhaar|aadhar|pin number)\b|ओटीपी|पासवर्ड|आधार/iu;
export function behaviorVoiceSettings(c){
 const v=c.voice,lang=c.language==='en'?'en-IN':'hi-IN';
 const speaker=v.speaker==='default'?(c.language==='en'?'simran_en_customer':c.language==='hi'?'ritu_hi_customer':'simran_enhi_customer'):v.speaker;
 const model=classic.has(speaker)?'bulbul:v3':/^[a-z][a-z0-9]*_(?:hi|en|enhi)_[a-z][a-z0-9_]{1,40}$/.test(speaker)?'bulbul:v4-flash':null;
 const temperature=v.style==='friendly'?0.72:v.style==='professional'?0.48:0.36;
 return {model,speaker,languageCode:lang,pace:v.pace,style:v.style,...(v.prosodyVersion===1?{prosodyVersion:1,temperature}:{}),pauseMs:v.pauseMs,bargeIn:v.bargeIn,delivery:v.delivery,...(v.streamAudio?{streamAudio:v.streamAudio}:{}),...(v.streamConsentVersion?{streamConsentVersion:v.streamConsentVersion}:{})};
}
// Published pay-as-you-go input-character rates checked 2026-11-30, with 18% tax allowance: https://docs.sarvam.ai/api/getting-started/pricing
// An estimate only; not a provider invoice or account-specific tariff.
export function speechEstimateMicros(text,model){
 return model==='bulbul:v4-flash'?text.length*2360:model==='bulbul:v3'?text.length*3540:null;
}
// The pre-consent wording is system-owned; an editor can select the voice,
// but cannot remove AI disclosure, recording information or the opt-out choice.
export function behaviorConsentText(company,language,streamConsentVersion=null,semanticVersion=null,groundedRepliesVersion=null){
 if(typeof company!=='string'||!company.trim()||company.length>160||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(company))throw Error('invalid_behavior_consent_company');
 if(streamConsentVersion===1&&semanticVersion===1&&groundedRepliesVersion===1)return language==='en'?
  'Hello. I am the AR3D AI assistant calling on behalf of '+company+'. With your consent, Sarvam AI processes your live speech, including while the assistant speaks, and uses this company’s approved public information to prepare short spoken answers. Answers stay within that approved information; personal account details and private records are not accessed. Please do not share identity, payment, health or account details. Press 1 to consent, or press 2 to stop all future AR3D calls to this number on behalf of any company. You can ask us to stop at any time.':
  'नमस्ते। मैं '+company+' की ओर से ए आर थ्री डी की ए आई सहायक हूँ। आपकी सहमति पर सर्वम ए आई आपकी लाइव आवाज़ (ए आई के बोलते समय भी) समझेगा और इस कंपनी की स्वीकृत सार्वजनिक जानकारी से छोटे जवाब तैयार करके इसी आवाज़ में सुनाएगा। जवाब स्वीकृत जानकारी तक सीमित रहेंगे; निजी खाते या रिकॉर्ड नहीं खोले जाएँगे। कृपया पहचान, भुगतान, स्वास्थ्य या खाते की निजी जानकारी न दें। सहमति के लिए 1 दबाएँ। इस नंबर पर AR3D की ओर से किसी भी कंपनी के लिए सभी आगे की कॉल रोकने के लिए 2 दबाएँ। आप कभी भी कॉल रोकने को कह सकते हैं।';
 if(streamConsentVersion===1&&semanticVersion===1)return language==='en'?
  'Hello. I am the AR3D AI assistant calling on behalf of '+company+'. With your consent, Sarvam AI processes live speech, including while the assistant speaks, and selected public questions to find reviewed answers. Please do not share private identification, financial, medical or account details. Press 1 to consent, or press 2 to stop all future AR3D calls to this number on behalf of any company. You can ask us to stop at any time.':
  'नमस्ते। मैं '+company+' की ओर से ए आर थ्री डी की ए आई सहायक हूँ। आपकी सहमति पर सर्वम ए आई आपकी आवाज़ (सहायक के बोलने के दौरान भी) और चुनिंदा सार्वजनिक सवाल समझकर स्वीकृत जवाब खोजेगा। निजी पहचान, बैंक, स्वास्थ्य या खाते की जानकारी न दें। सहमति के लिए 1 दबाएँ। इस नंबर पर AR3D की ओर से किसी भी कंपनी के लिए सभी आगे की कॉल रोकने के लिए 2 दबाएँ। आप कभी भी कॉल रोकने को कह सकते हैं।';
 if(streamConsentVersion===1)return language==='en'?
  'Hello. I am the AR3D AI assistant calling on behalf of '+company+'. This is an automated call. If you consent, your call audio will be sent live to Sarvam AI to understand your speech, including while the assistant speaks. Please do not share private identification, account, health or payment details. Press 1 to consent and continue, or press 2 to stop all future AR3D calls to this number on behalf of any company. You can ask us to stop at any time.':
  'नमस्ते। मैं '+company+' की ओर से ए आर थ्री डी की ए आई सहायक हूँ। यह स्वचालित कॉल है। आपकी सहमति के बाद आपकी कॉल की आवाज़ लाइव सर्वम ए आई को भेजी जाएगी ताकि आपकी बात समझ सकें, तब भी जब ए आई बोल रही हो। कृपया निजी पहचान, बैंक, स्वास्थ्य या भुगतान की जानकारी न दें। सहमति देकर आगे बढ़ने के लिए 1 दबाएँ। इस नंबर पर AR3D की ओर से किसी भी कंपनी के लिए सभी आगे की कॉल रोकने के लिए 2 दबाएँ। आप कभी भी कॉल रोकने को कह सकते हैं।';
 return language==='en'?
  'Hello. I am the AR3D AI assistant calling on behalf of '+company+'. This is an automated call. Short answers may be recorded and processed by Sarvam AI. Please do not share private identification, account, health or payment details. Press 1 to consent and continue, or press 2 to stop all future AR3D calls to this number on behalf of any company.':
  'नमस्ते। मैं '+company+' की ओर से ए आर थ्री डी की ए आई सहायक हूँ। यह स्वचालित कॉल है। छोटे जवाब रिकॉर्ड होकर सर्वम ए आई से प्रोसेस हो सकते हैं। कृपया निजी पहचान, बैंक, स्वास्थ्य या भुगतान की जानकारी न दें। सहमति देकर आगे बढ़ने के लिए 1 दबाएँ। इस नंबर पर AR3D की ओर से किसी भी कंपनी के लिए सभी आगे की कॉल रोकने के लिए 2 दबाएँ।';
}
export async function behaviorVoicePlan(raw){
 const c=validateBehaviorConfig(raw),voice=behaviorVoiceSettings(c),p=[];
 const add=(id,label,text)=>{if(text)p.push({id,label,text})};
 const english=c.language==='en';
 if(c.voice.consentCompany!==undefined)add('system_consent','Opening AI disclosure and consent (system wording)',behaviorConsentText(c.voice.consentCompany,c.language,c.voice.streamConsentVersion,c.voice.semanticVersion,c.voice.groundedRepliesVersion));
 add('greeting','Opening greeting',c.greeting);
 add('information','Information',c.information);
 c.questions.forEach((q,i)=>{
  add('question_'+(i+1),'Question '+(i+1),q.text);
  q.rules.forEach((r,j)=>add('question_'+(i+1)+'_reply_'+(j+1),'Question '+(i+1)+' reply '+(j+1),r.reply));
 });
 c.faq.forEach((f,i)=>add('faq_'+(i+1),'FAQ '+(i+1)+' answer',f.answer));
 add('closing','Closing',c.closing);
 if(c.mode!=='announcement'){
  if(c.voice.controlReplyVersion===1){add('system_handoff','Human assistance request acknowledgement',behaviorControlReply(c.language,'human_transfer'));add('system_callback','Callback request acknowledgement',behaviorControlReply(c.language,'callback'))}
  add('system_optout','Opt-out acknowledgement',english?'Understood. AR3D will not call this number again on behalf of any company.':'ठीक है। AR3D की ओर से किसी भी कंपनी के लिए इस नंबर पर दोबारा कॉल नहीं की जाएगी।');
  if(c.questions.length)add('system_retry','Clarification',english?'Sorry, please say that again.':'माफ कीजिए, कृपया फिर से बताइए।');
  if(c.mode==='conversational'&&c.faq.length){
   add('system_unknown','Unknown question',english?'Sorry, I do not have approved information about that.':'माफ कीजिए, इस बारे में स्वीकृत जानकारी उपलब्ध नहीं है।');
   add('system_more','More questions',english?'Is there anything else you would like to know?':'क्या आप और कुछ जानना चाहेंगे?');
  }
 }
 const prompts=await Promise.all(p.map(async x=>({...x,speechSha256:await sha256hex('ar3d:behavior-speech:v1:'+JSON.stringify([x.id,x.text,voice])),
  estimatedMicros:voice.model&&voice.delivery!=='mp3'&&!privateText.test(x.text)?speechEstimateMicros(x.text,voice.model):null})));
 return {voice,prompts};
}
export function sarvamSpeechRequest(prompt,voice){
 if(!prompt||typeof prompt.text!=='string'||prompt.text.length>900||!prompt.text.trim()||privateText.test(prompt.text)||
  !['bulbul:v3','bulbul:v4-flash'].includes(voice?.model)||prompt.estimatedMicros!==speechEstimateMicros(prompt.text,voice.model)||voice.delivery==='mp3')
  throw Error('invalid_behavior_tts_prompt');
 return {text:prompt.text,language_code:voice.languageCode,model:voice.model,speaker:voice.speaker,pace:voice.pace,...(voice.prosodyVersion===1?{temperature:voice.temperature}:{}),
  ...(voice.streamAudio==='mulaw8k'?{output_audio_codec:'mulaw',speech_sample_rate:8000}:{output_audio_codec:'mp3',output_audio_bitrate:'64k',speech_sample_rate:22050}),enable_preprocessing:true};
}
