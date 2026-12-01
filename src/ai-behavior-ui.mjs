export const aiBehaviorJs=String.raw`// Custom AI behavior editor and immutable-version rehearsal.
function customBehaviorPanel(tenantId,content,companyName='',{admin=true}={}){
 const endpoint='/v1/human/ai-behaviors',query='?tenantId='+encodeURIComponent(tenantId);
 const card=div('card custom-behavior-panel',title('Custom AI behavior','h3'),
  node('p',{class:'note',text:admin?'Create an AI for any business category. Configure information, questions, answer rules and voice preferences. Custom versions require independent script and audio review before calling.':'Create and rehearse your company’s own draft AI. Approved agents cannot be changed from this workspace. Copy an approved agent into a separate draft to request an update. The central team still independently reviews the script, audio and recipient eligibility before calls.'}));
 content.append(card);
 const status=node('p',{class:'note',role:'status',text:'Loading custom agents…'}),list=node('select',{class:'field','aria-label':'Saved custom agents'});
 const history=node('select',{class:'field','aria-label':'Custom behavior version'});
 const editor=div('stack'),form=div('stack'),result=div('card'),preview=div('stack'),voiceBox=div('stack');
 let savedVersion=null;
 const modeHelp=node('p',{class:'muted'}),historyNote=node('p',{class:'muted'});
 const options=(label,entries)=>node('select',{class:'field','aria-label':label},entries.map(([value,label])=>node('option',{value,text:label})));
 const field=(label,max,placeholder='')=>node('input',{class:'field',type:'text','aria-label':label,maxlength:String(max),placeholder});
 const area=(label,max,rows=3)=>node('textarea',{class:'field','aria-label':label,maxlength:String(max),rows:String(rows)});
 const name=field('Custom AI name',120),category=field('Custom business category',100,'e.g. Automobile, Hotel, Hospital'),purpose=field('Calling purpose',300);
 const mode=options('Behavior mode',[['announcement','Announcement — information only'],['interactive','Interactive — questions'],['hybrid','Hybrid — information and questions'],['conditional','Conditional — answer-dependent questions'],['conversational','Conversational — approved FAQ and questions']]);
 const language=options('Custom AI language',[['hi','Hindi'],['en','English'],['hi-en','Hindi / English']]);
 const greeting=area('Custom AI greeting',650),information=area('Information to speak',900),closing=area('Custom AI closing',450,2);
 const questions=div('stack'),faqs=div('stack');
 const propertySelect=options('CRM property for knowledge draft',[['','Load CRM properties first']]);
 const propertyInfo=node('p',{class:'muted',role:'status'});
 let propertyCatalog=[];
 const followupSelect=options('Property WhatsApp campaign and property',[['','Load available campaign properties']]),followupField=field('Existing property-interest yes/no field',40,'interest'),followupInfo=node('p',{class:'muted',role:'status'});
 let followupOptions=[],followupChoice=null;
 const delivery=options('Voice delivery preference',[['mp3','Existing recorded MP3'],['generated','Generate audio from text'],['live','Real-time stream — prepare reviewed 8 kHz audio'],['hybrid','Cached and live voice']]);
 const style=options('Voice speaking style',[['friendly','Friendly'],['professional','Professional'],['calm','Calm']]);
 const speaker=field('Requested voice identifier',64,'default');
 const recognition=area('Public speech recognition terms',980,4);
 const pace=node('input',{class:'field',type:'number',min:'0.8',max:'1.2',step:'0.05','aria-label':'Voice speaking speed'});
 const pause=node('input',{class:'field',type:'number',min:'200',max:'900',step:'50','aria-label':'Natural pause milliseconds'});
 const barge=node('input',{type:'checkbox','aria-label':'Allow customer interruptions'});
 const semanticInfo=node('p',{class:'muted',text:'Eligible live conversational agents can answer natural public questions with short spoken replies grounded in one approved FAQ. They cannot invent facts, access private records or take actions. This is automatic when the separate Sarvam conversation key, written funding reference, daily cap and expiry are configured; otherwise exact approved FAQ audio remains active.'});
 const controlReply=node('input',{type:'checkbox','aria-label':'Use approved acknowledgement for staff and callback requests'});
 const consentVoice=node('input',{type:'checkbox','aria-label':'Use the selected AI voice for opening consent'});
 let streamAudio=false;
 const replies=area('Fictional custom conversation answers',10000,5);
 let agents=[],activeId='',selectedRevision=0,latestRevision=0,copyMode=false,dirty=false,busy=false,hasEditor=false,questionRows=[],faqRows=[];
 const connected=()=>card.isConnected&&content.isConnected;
 const readOnly=()=>!!activeId&&(!admin&&savedVersion?.draftEditable!==true||selectedRevision>0&&selectedRevision!==latestRevision&&!copyMode);
 function dirtyEdit(){dirty=true;result.replaceChildren();voiceBox.replaceChildren();syncControls()}
 function canDiscard(){return !dirty||confirm('Discard unsaved custom AI behavior changes?')}
 function work(task){
  if(busy||!connected())return;
  busy=true;syncControls();
  return Promise.resolve().then(task).catch(e=>{if(connected())status.textContent='Could not complete action: '+e.message}).finally(()=>{busy=false;if(connected())syncControls()});
 }
 const create=btn('Create custom behavior',()=>{if(busy||!canDiscard())return;activeId='';selectedRevision=0;latestRevision=0;copyMode=false;savedVersion=null;list.value='';history.replaceChildren();show(defaultConfig());dirty=true;status.textContent='Enter your business category and purpose, then save the new draft.';syncControls()},true);
 const refresh=btn('Refresh custom agents',()=>{if(!canDiscard())return;return work(async()=>{await loadAgents();if(!connected())return;if(activeId&&agents.some(x=>x.id===activeId))await loadVersion(activeId);else clearEditor()})},true);
 const industryDrafts=options('Import safe industry draft',[['','Load Real Estate / School drafts']]),industryImportStatus=node('p',{class:'muted',role:'status'});
 const loadIndustryDrafts=btn('Load industry drafts',()=>work(async()=>{
  const r=await api('/v1/human/ai-flows'+query);if(!connected())return;
  const safe=(r.drafts||[]).filter(x=>['property_enquiry_v1','school_admission_v1'].includes(x.templateId)&&x.status==='draft');
  industryDrafts.replaceChildren(node('option',{value:'',text:'Choose a Real Estate / School draft'}),...safe.map(x=>node('option',{value:x.id,text:x.config.name+' · '+x.industry+' · r'+x.revision})));
  industryImportStatus.textContent=safe.length+' safe interactive draft(s). Finance, Banking, Insurance and appointment notices stay in their verified-notice workflow.';
 }),true);
 const importIndustryDraft=btn('Import as Custom AI draft',()=>work(async()=>{
  if(!industryDrafts.value)throw Error('Choose an industry draft first.');
  const r=await api(endpoint+'/import-industry','POST',{tenantId,industryDraftId:industryDrafts.value,confirmImport:true});
  if(!connected())return;
  status.textContent='Industry draft imported as Custom AI version 1. Independent script and audio approval are still required; no calls enabled.';
  await loadAgents();if(!connected())return;await loadVersion(r.version.id,1);
 }),true);
 const save=btn('Save custom behavior version' const save=btn('Save custom behavior version',()=>work(async()=>{
  if(!hasEditor||readOnly())return;
  const config=collect(),id=activeId,baseRevision=latestRevision;
  const response=id?await api(endpoint+'/'+encodeURIComponent(id),'PATCH',{tenantId,baseRevision,config}):await api(endpoint,'POST',{tenantId,config});
  if(!connected())return;
  activeId=response.version.id;dirty=false;copyMode=false;
  await loadAgents();if(!connected())return;
  await loadVersion(activeId,response.version.revision);
  if(connected())status.textContent='Custom behavior version '+response.version.revision+' saved. No live calls enabled.';
 }));
 const copy=btn(admin?'Use this historical draft as a new version':'Copy into a separate new draft',()=>{
  if(busy||!readOnly())return;
  if(!admin){
   const old=selectedRevision;activeId='';selectedRevision=0;latestRevision=0;savedVersion=null;copyMode=false;list.value='';history.replaceChildren();
   dirty=true;historyNote.textContent='Separate draft copied from version '+old+'. The approved agent and its calls remain unchanged.';voiceBox.replaceChildren();syncControls();return;
  }
  copyMode=true;dirty=true;historyNote.textContent='Editing a copy of version '+selectedRevision+'. Saving creates a new revision, not a live rollback.';syncControls();
 },true);
 const addQuestion=btn('Add custom question',()=>{
  if(busy||readOnly()||questionRows.length>=20)return;
  let index=1;const names=new Set(questionRows.map(r=>r.field.value));
  while(names.has('answer_'+index))index++;
  appendQuestion(blankQuestion('answer_'+index));renderQuestions();dirtyEdit();
 },true);
 const addFaq=btn('Add approved FAQ',()=>{
  if(busy||readOnly()||faqRows.length>=20)return;
  appendFaq({question:'',answer:''});renderFaqs();dirtyEdit();
 },true);
 const loadProperties=btn('Load CRM properties',()=>work(async()=>{
  if(!hasEditor||readOnly()||mode.value!=='conversational')return;
  const data=await api(endpoint+'/property-faq'+query);
  if(!connected())return;
  propertyCatalog=data.properties||[];
  propertySelect.replaceChildren(node('option',{value:'',text:'Select an available CRM property'}),...propertyCatalog.map(p=>node('option',{value:p.id,text:p.name+' · revision '+p.revision})));
  propertyInfo.textContent=propertyCatalog.length?propertyCatalog.length+' eligible properties loaded. Choose one to prepare a draft.':'No eligible properties found.';
 }),true);
 const importProperty=btn('Import property FAQ draft',()=>work(async()=>{
  if(!hasEditor||readOnly()||mode.value!=='conversational'||!propertySelect.value)return;
  const selected=propertyCatalog.find(p=>p.id===propertySelect.value);if(!selected)throw Error('Refresh CRM properties.');
  const data=await api(endpoint+'/property-faq'+query+'&propertyId='+encodeURIComponent(selected.id)+'&language='+encodeURIComponent(language.value));
  if(!connected())return;
  if(data.propertyId!==selected.id||data.revision!==selected.revision)throw Error('Property changed. Reload CRM properties before importing.');
  const oldRows=faqRows.filter(r=>r.propertySource?.propertyId===selected.id);
  const otherRows=faqRows.filter(r=>!oldRows.includes(r));
  const used=new Set(otherRows.flatMap(r=>[r.question.value,...r.aliases.value.split(/\r?\n/)]).map(s=>s.normalize('NFKC').trim().replace(/[।.!?,;:]+$/u,'').trim().toLowerCase()));
  const fresh=(data.faq||[]).filter(f=>![f.question,...(f.aliases||[])].some(s=>used.has(s.normalize('NFKC').trim().replace(/[।.!?,;:]+$/u,'').trim().toLowerCase())));
  if(!fresh.length||fresh.length!==(data.faq||[]).length)throw Error('Property FAQ conflicts with other questions in this draft. Remove conflicting rows before importing.');
  if(otherRows.length+fresh.length>20)throw Error('Not enough FAQ slots (maximum 20).');
  if(oldRows.length&&!confirm('Replace the imported property FAQ entries with the current CRM revision? Review and approve the new audio before calling.'))return;
  for(const r of oldRows)faqRows.splice(faqRows.indexOf(r),1);
  fresh.forEach(appendFaq);renderFaqs();dirtyEdit();
  propertyInfo.textContent=fresh.length+' FAQ entries imported from CRM revision '+data.revision+'. Review the text, save a new version, and approve its audio. Not a live inventory feed.';
 }),true);
 const loadFollowup=btn('Load campaign properties',()=>work(async()=>{
  const data=await api(endpoint+'/property-followup-options'+query);if(!connected())return;
  followupOptions=data.options||[];followupSelect.replaceChildren(node('option',{value:'',text:'Choose a campaign property'}),...followupOptions.map((m,i)=>node('option',{value:String(i),text:m.campaignName+' — '+m.propertyName+' · revision '+m.propertyRevision})));
  followupInfo.textContent=followupOptions.length+' available options. Apply a selection explicitly to update the draft.';
 }),true);
 const applyFollowup=btn('Apply property follow-up',()=>{
  if(busy||readOnly()||!followupSelect.value)return;
  const m=followupOptions[Number(followupSelect.value)];if(!m)return;
  followupChoice={campaignId:m.campaignId,propertyId:m.propertyId,propertyRevision:m.propertyRevision,propertyName:m.propertyName};
  if(!followupField.value)followupField.value='interest';
  followupInfo.textContent='Selected '+m.propertyName+' · revision '+m.propertyRevision+'.';dirtyEdit();
 },true);
 const removeFollowup=btn('Disable property follow-up',()=>{if(busy||readOnly())return;followupChoice=null;followupField.value='';followupSelect.value='';followupInfo.textContent='No automatic property message.';dirtyEdit()},true);
 const openVoice=btn('Open saved voice and review',()=>{
  if(!admin||!savedVersion||dirty||busy)return;
  voiceBox.replaceChildren();customBehaviorVoicePanel(tenantId,savedVersion,voiceBox);
 },true);
 const rehearse=btn('Rehearse saved custom version',()=>work(async()=>{
  if(!activeId||!selectedRevision||dirty)return;
  const id=activeId,revision=selectedRevision;
  const answers=replies.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(answers.length>60||answers.some(x=>x.length>160))throw Error('Enter up to 60 fictional answers of 160 characters each.');
  const r=await api(endpoint+'/'+encodeURIComponent(id)+'/rehearse','POST',{tenantId,revision,answers});
  if(!connected()||activeId!==id||selectedRevision!==revision)return;
  result.replaceChildren(title('Custom behavior rehearsal','h4'),
   node('p',{class:'note',text:'Rehearsal · '+r.status+' · '+r.providerRequests+' provider requests'}),
   node('p',{class:'muted',text:'Saved version '+r.version.revision+' · '+r.answersUsed+' replies used · '+r.unusedAnswers+' unused'}),
   ...r.transcript.map(t=>node('p',{text:(t.speaker==='draft_ai'?'AI: ':'Fictional customer: ')+t.text})),
   title('Recognized fields (fictional only)','h4'),
   ...Object.entries(r.fields).map(([k,v])=>node('p',{class:'muted',text:k+': '+v})),
   ...r.skipped.map(k=>node('p',{class:'muted',text:'Skipped: '+k})),
   ...r.effects.map(e=>node('p',{class:'muted',text:'Would do (not executed): '+e})),
   node('p',{class:'muted',text:'No phone call, actual CRM update, audio generation or wallet charge.'}));
 }));
 function blankQuestion(id){return {field:id,text:'',type:'text',choices:[],when:null,rules:[],retries:1,optional:false}}
 function defaultConfig(){
  return {schemaVersion:1,category:'',purpose:'',name:'AI Assistant',mode:'interactive',language:'hi-en',
   greeting:'नमस्ते, मैं आपकी कंपनी की AI सहायक हूँ।',information:'',questions:[{...blankQuestion('interest'),text:'क्या आप जानकारी लेना चाहेंगे?',type:'yes_no'}],
   faq:[],closing:'धन्यवाद।',voice:{delivery:'hybrid',speaker:'default',style:'friendly',pace:0.95,pauseMs:450,bargeIn:true,prosodyVersion:1,controlReplyVersion:1,...(companyName?{consentCompany:companyName}:{})}};
 }
 function appendQuestion(q){
  const box=div('card'),heading=title('Question','h4'),id=field('Question field',40),prompt=area('Question text',250,2);
  const type=options('Answer type',[['text','Free text'],['yes_no','Yes / No'],['choice','Choices'],['number','Number'],['date','Date (YYYY-MM-DD)']]);
  const choices=field('Choice options',500,'Separate choices with commas'),when=options('Ask only when earlier field',[['','Always ask']]),equals=field('Earlier answer equals',160);
  const aliases=area('Reviewed answer aliases',4800,4);
  aliases.value=(q.answerAliases||[]).map(a=>a.phrase+' => '+a.value).join('\n');
  const retries=options('Maximum retries',[['0','0'],['1','1'],['2','2']]),optional=node('input',{type:'checkbox','aria-label':'Allow skip'});
  const rulesBox=div('stack'),rules=[];
  id.value=q.field;prompt.value=q.text;type.value=q.type;choices.value=q.choices.join(', ');equals.value=q.when?.equals||'';
  retries.value=String(q.retries);optional.checked=q.optional;
  if(q.when)when.append(node('option',{value:q.when.field,text:q.when.field}));when.value=q.when?.field||'';
  const r={box,heading,field:id,prompt,type,choices,aliases,when,equals,retries,optional,rules,renderRules:null,up:null,down:null,addRule:null};
  function makeRule(rule){
   const ruleBox=div('card'),match=field('Answer matches',160),reply=area('AI reply for this answer',450,2);
   const action=options('Action after answer',[['continue','Continue'],['repeat','Repeat question'],['end','End conversation'],['callback','Request callback'],['transfer','Request human transfer'],['not_interested','Not interested'],['needs_review','Human review']]);
   match.value=rule.equals;reply.value=rule.reply;action.value=rule.action;
   const row={box:ruleBox,match,reply,action};
   const remove=btn('Remove answer rule',()=>{rules.splice(rules.indexOf(row),1);r.renderRules();dirtyEdit()},true);
   ruleBox.append(div('formrow',lab('Answer matches',match),lab('Action after answer',action)),lab('AI reply for this answer',reply),remove);
   rules.push(row);
  }
  q.rules.forEach(makeRule);
  r.renderRules=()=>{rulesBox.replaceChildren(...rules.map(x=>x.box));};
  r.addRule=btn('Add answer rule',()=>{if(rules.length>=12)return;makeRule({equals:'',reply:'',action:'continue'});r.renderRules();dirtyEdit()},true);
  const move=(step)=>{const i=questionRows.indexOf(r),next=i+step;if(next<0||next>=questionRows.length)return;questionRows.splice(i,1);questionRows.splice(next,0,r);renderQuestions();dirtyEdit()};
  r.up=btn('Move question up',()=>move(-1),true);r.down=btn('Move question down',()=>move(1),true);
  const remove=btn('Remove question',()=>{questionRows.splice(questionRows.indexOf(r),1);renderQuestions();dirtyEdit()},true);
  r.choicesLabel=lab('Choice options (comma separated)',choices);r.equalsLabel=lab('Earlier answer equals',equals);
  r.aliasLabel=div('stack',lab('Reviewed answer aliases',aliases),node('p',{class:'muted',text:'Optional for Yes / No or Choices. One approved phrase => exact stored value per line, e.g. haan mujhe chahiye => yes. Up to 24 variants. Never enter personal data or ambiguous replies.'}));
  box.append(div('row between',heading,div('formrow',r.up,r.down,remove)),
   lab('Question text',prompt),div('formrow',lab('Question field',id),lab('Answer type',type)),
   r.choicesLabel,r.aliasLabel,div('formrow',lab('Ask only when earlier field',when),r.equalsLabel),
   div('formrow',lab('Maximum retries',retries),node('label',{class:'row'},[optional,'Allow skip'])),
   title('Answer-specific replies and actions','h4'),rulesBox,r.addRule);
  r.renderRules();questionRows.push(r);
 }
 function appendFaq(f){
  const box=div('card'),question=area('FAQ question',250,2),answer=area('Approved FAQ answer',450,2),aliases=area('Alternative customer questions',1931,4);question.value=f.question;answer.value=f.answer;aliases.value=(f.aliases||[]).join('\n');
  const retrieval=options('FAQ recognition mode',[['0','Exact approved phrases'],['1','Conservative paraphrases'],['2','Bilingual business vocabulary'],['3','Structured multilingual question matching']]);retrieval.value=String(f.retrievalVersion||0);
  const topic=field('FAQ context topic',40,'e.g. metro_city'),followUps=area('Context-only follow-up questions',1287,3);
  topic.value=f.context?.topic||'';followUps.value=(f.context?.followUps||[]).join('\n');
  const row={box,question,answer,aliases,retrieval,topic,followUps,propertySource:f.propertySource||null};
  box.append(lab('FAQ question',question),lab('Alternative customer questions',aliases),node('p',{class:'muted',text:'Add up to 12 equivalent Hindi, English or Hinglish phrases, one per line. Every phrase plays this same approved answer; duplicate or conflicting aliases are rejected.'}),lab('FAQ recognition mode',retrieval),node('p',{class:'muted',text:'Bilingual business vocabulary adds reviewed Hindi, Hinglish and English equivalents for common business nouns. Ambiguous questions are rejected; never generates a new answer.'}),lab('FAQ context topic',topic),lab('Context-only follow-up questions',followUps),node('p',{class:'muted',text:'Optional. Use the same lowercase topic ID for FAQs about the same public project or service. Up to 8 exact follow-up questions per FAQ, one per line. These phrases can only match immediately after an approved answer with that topic, never from another project.'}),lab('Approved FAQ answer',answer),btn('Remove FAQ',()=>{faqRows.splice(faqRows.indexOf(row),1);renderFaqs();dirtyEdit()},true));
  if(row.propertySource)box.append(node('p',{class:'note',text:'CRM property revision '+row.propertySource.revision+' · calling requires this exact current catalog revision. Re-import to refresh.'}));
  faqRows.push(row);
 }
 function renderQuestions(){questions.replaceChildren(...questionRows.map((r,i)=>{r.heading.textContent='Question '+(i+1);return r.box}));refreshConditions()}
 function renderFaqs(){faqs.replaceChildren(...faqRows.map(r=>r.box))}
 function refreshConditions(){
  for(let i=0;i<questionRows.length;i++){
   const r=questionRows[i],prior=r.when.value,available=[...new Set(questionRows.slice(0,i).map(x=>x.field.value.trim()).filter(Boolean))];
   // Preserve invalid selections so an edited or reordered dependency cannot silently disappear.
   if(prior&&!available.includes(prior))r.when.replaceChildren(node('option',{value:'',text:'Always ask'}),node('option',{value:prior,text:'Invalid earlier field: '+prior}),...available.map(v=>node('option',{value:v,text:v})));
   else r.when.replaceChildren(node('option',{value:'',text:'Always ask'}),...available.map(v=>node('option',{value:v,text:v})));
   r.when.value=prior;r.equalsLabel.hidden=!prior;r.choicesLabel.hidden=r.type.value!=='choice';r.aliasLabel.hidden=!['choice','yes_no'].includes(r.type.value)&&!r.aliases.value.trim();
  }
 }
 function collectAnswerAliases(r){
  const lines=r.aliases.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!lines.length)return {};
  if(!['choice','yes_no'].includes(r.type.value))throw Error('Remove reviewed answer aliases or choose Yes / No or Choices.');
  const answerAliases=lines.map(line=>{const parts=line.split('=>').map(v=>v.trim());if(parts.length!==2||!parts[0]||!parts[1])throw Error('Use phrase => exact stored value for each answer alias.');return {phrase:parts[0],value:parts[1]}});
  return {answerAliases};
 }
 function collectFaqContext(r){
  const topic=r.topic.value.trim(),followUps=r.followUps.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!topic&&!followUps.length)return {};
  if(!topic)throw Error('Set a topic ID for context-only follow-up questions.');
  return {context:{topic,followUps}};
 }
 function collect(){
  const recognitionKeyterms=recognition.value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
  const semanticEnabled=mode.value==='conversational'&&delivery.value==='live'&&streamAudio&&consentVoice.checked&&faqRows.some(r=>r.retrieval.value==='3');
  if(recognitionKeyterms.length&&!(delivery.value==='live'&&streamAudio&&consentVoice.checked))throw Error('Public speech recognition terms require real-time voice and approved consent.');
  return {schemaVersion:1,category:category.value.trim(),purpose:purpose.value.trim(),name:name.value.trim(),mode:mode.value,language:language.value,
   greeting:greeting.value.trim(),information:information.value.trim(),questions:questionRows.map(r=>({
    field:r.field.value.trim(),text:r.prompt.value.trim(),type:r.type.value,choices:r.type.value==='choice'?r.choices.value.split(',').map(v=>v.trim()).filter(Boolean):[],
    when:r.when.value?{field:r.when.value,equals:r.equals.value.trim()}:null,
    rules:r.rules.map(v=>({equals:v.match.value.trim(),reply:v.reply.value.trim(),action:v.action.value})),retries:Number(r.retries.value),optional:r.optional.checked,...collectAnswerAliases(r)
   })),faq:faqRows.map(r=>{const aliases=r.aliases.value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);return {question:r.question.value.trim(),answer:r.answer.value.trim(),...(aliases.length?{aliases}:{}),...(r.retrieval.value!=='0'?{retrievalVersion:Number(r.retrieval.value)}:{}),...collectFaqContext(r),...(r.propertySource?{propertySource:r.propertySource}:{})}}),closing:closing.value.trim(),
   voice:{delivery:delivery.value,speaker:speaker.value.trim(),style:style.value,pace:Number(pace.value),pauseMs:Number(pause.value),bargeIn:barge.checked,prosodyVersion:1,...(consentVoice.checked?{consentCompany:companyName}:{}),...(delivery.value==='live'&&streamAudio?{streamAudio:'mulaw8k',...(consentVoice.checked?{streamConsentVersion:1}:{})}:{}),...(recognitionKeyterms.length?{recognitionKeyterms}:{}),...(controlReply.checked?{controlReplyVersion:1}:{}),...(semanticEnabled?{semanticVersion:1,groundedRepliesVersion:1}:{})},...(followupChoice?{propertyFollowup:{...followupChoice,interestField:followupField.value.trim()}}:{})};
 }
 function syncControls(){
  const locked=busy||readOnly();
  list.disabled=busy;history.disabled=busy||!activeId;create.disabled=busy;refresh.disabled=busy;
  editor.hidden=!hasEditor;
  for(const c of form.querySelectorAll('input,select,textarea,button'))c.disabled=locked;
  save.disabled=locked||!hasEditor;copy.hidden=!readOnly();copy.disabled=busy;
  addQuestion.disabled=locked||questionRows.length>=20||mode.value==='announcement';
  addFaq.disabled=locked||faqRows.length>=20||mode.value!=='conversational';
  loadProperties.disabled=locked||!hasEditor||mode.value!=='conversational';propertySelect.disabled=loadProperties.disabled;importProperty.disabled=loadProperties.disabled||!propertySelect.value;
  questionRows.forEach((r,i)=>{r.up.disabled=locked||i===0;r.down.disabled=locked||i===questionRows.length-1;r.addRule.disabled=locked||r.rules.length>=12});
  rehearse.disabled=busy||!activeId||!selectedRevision||dirty;replies.disabled=busy||!selectedRevision||dirty;
  openVoice.hidden=!admin;openVoice.disabled=!admin||busy||dirty||!savedVersion;voiceBox.hidden=!admin||dirty||!savedVersion;consentVoice.disabled=locked||!companyName;recognition.disabled=locked||!(delivery.value==='live'&&streamAudio&&consentVoice.checked);
  modeHelp.textContent=mode.value==='announcement'?'Information is required. Remove all questions and FAQs.':
   mode.value==='conditional'?'Add at least one condition or answer-specific reply/action.':
   mode.value==='conversational'?'Add questions and approved FAQs. Live voice can naturally rephrase one approved public answer; every factual word must be grounded in that FAQ. Unsupported or private questions use the safe fallback.':
   mode.value==='hybrid'?'Add information followed by at least one question.':'Add at least one question.';
 }
 function show(c){
  hasEditor=true;questionRows=[];faqRows=[];propertyCatalog=[];propertySelect.replaceChildren(node('option',{value:'',text:'Load CRM properties first'}));propertyInfo.textContent='';
  followupOptions=[];followupSelect.replaceChildren(node('option',{value:'',text:'Load available campaign properties'}));followupChoice=c.propertyFollowup?{campaignId:c.propertyFollowup.campaignId,propertyId:c.propertyFollowup.propertyId,propertyRevision:c.propertyFollowup.propertyRevision,propertyName:c.propertyFollowup.propertyName}:null;followupField.value=c.propertyFollowup?.interestField||'';followupInfo.textContent=followupChoice?'Saved: '+followupChoice.propertyName+' · revision '+followupChoice.propertyRevision:'No automatic property message.';
  name.value=c.name;category.value=c.category;purpose.value=c.purpose;mode.value=c.mode;language.value=c.language;
  greeting.value=c.greeting;information.value=c.information;closing.value=c.closing;
  delivery.value=c.voice.delivery;style.value=c.voice.style;speaker.value=c.voice.speaker;pace.value=String(c.voice.pace);pause.value=String(c.voice.pauseMs);barge.checked=c.voice.bargeIn;controlReply.checked=c.voice.controlReplyVersion===1;consentVoice.checked=c.voice.consentCompany!==undefined;streamAudio=c.voice.streamAudio==='mulaw8k';recognition.value=(c.voice.recognitionKeyterms||[]).join('\n');
  c.questions.forEach(appendQuestion);c.faq.forEach(appendFaq);renderQuestions();renderFaqs();
  replies.value='';result.replaceChildren();voiceBox.replaceChildren();dirty=false;syncControls();
 }
 function clearEditor(){savedVersion=null;voiceBox.replaceChildren();activeId='';selectedRevision=0;latestRevision=0;copyMode=false;dirty=false;hasEditor=false;history.replaceChildren();list.value='';syncControls()}
 async function loadAgents(){
  const r=await api(endpoint+query);if(!connected())return;
  agents=r.agents;list.replaceChildren(node('option',{value:'',text:'Select a saved custom agent'}),...agents.map(a=>node('option',{value:a.id,text:a.name+' · '+a.category+' · r'+a.revision})));
  list.value=agents.some(a=>a.id===activeId)?activeId:'';
  status.textContent=agents.length+' saved custom agent(s). All are drafts; no calls enabled.';
 }
 async function loadVersion(id,revision=null){
  const r=await api(endpoint+'/'+encodeURIComponent(id)+query+(revision?'&revision='+revision:''));
  if(!connected())return;
  activeId=id;selectedRevision=r.version.revision;latestRevision=r.latestRevision;copyMode=false;
  list.value=id;history.replaceChildren(...r.history.map(v=>node('option',{value:String(v.revision),text:'Version '+v.revision+' · '+v.digest.slice(0,10)})));
  history.value=String(selectedRevision);
  historyNote.textContent=!admin&&!r.version.draftEditable?'Reviewed or centrally managed version '+selectedRevision+' (read only). Copy into a separate draft to propose changes.':selectedRevision===latestRevision?'Latest saved draft version '+selectedRevision+'. Changes create a new immutable version.':'Historical version '+selectedRevision+' (read only).';
  savedVersion=r.version;show(r.version.config);
 }
 list.addEventListener('change',()=>{
  const id=list.value;
  if(!canDiscard()){list.value=activeId;return}
  if(!id){clearEditor();return}
  work(()=>loadVersion(id));
 });
 history.addEventListener('change',()=>{
  const revision=Number(history.value);if(!canDiscard()){history.value=String(selectedRevision);return}
  work(()=>loadVersion(activeId,revision));
 });
 propertySelect.addEventListener('change',()=>syncControls());
 delivery.addEventListener('change',()=>{streamAudio=delivery.value==='live';if(!streamAudio)recognition.value='';});
 consentVoice.addEventListener('change',()=>{if(!consentVoice.checked)recognition.value='';});
 form.addEventListener('input',()=>dirtyEdit());
 form.addEventListener('change',()=>{refreshConditions();dirtyEdit()});
 // Update dependencies as field names are changed, without replacing text controls.
 form.addEventListener('focusout',()=>refreshConditions());
 form.append(title('Purpose and call flow','h4'),div('formrow',lab('Custom AI name',name),lab('Custom business category',category)),
  lab('Calling purpose',purpose),div('formrow',lab('Behavior mode',mode),lab('Custom AI language',language)),modeHelp,
  lab('Custom AI greeting',greeting),lab('Information to speak',information),
  title('Questions — up to 20','h4'),node('p',{class:'muted',text:'Give each answer a unique field name. Conditions may refer only to an earlier question. Never request PINs, OTPs, passwords or private account details.'}),
  questions,addQuestion,title('Client knowledge base — approved questions and answers','h4'),faqs,addFaq,div('card',title('CRM property knowledge draft','h4'),node('p',{class:'muted',text:'Import location and available size fields from your own CRM catalog into editable FAQs. No contact details, prices or live availability claims are imported.'}),loadProperties,lab('CRM property for knowledge draft',propertySelect),importProperty,propertyInfo),div('card',title('Optional WhatsApp property follow-up','h4'),node('p',{class:'muted',text:'Choose an existing yes/no question specifically about interest in this exact property. A positive reviewed answer after a completed call can schedule one brochure and location message only with separate current WhatsApp permission. No extra spoken prompt is added.'}),loadFollowup,lab('Campaign and property',followupSelect),lab('Existing yes/no answer field',followupField),applyFollowup,removeFollowup,followupInfo),lab('Custom AI closing',closing),
  title('Voice preferences','h4'),node('p',{class:'note',text:'These preferences are versioned. Open saved voice and review to upload or generate static MP3 clips with the selected speaker. Reviewed static calls use recorded answers. Select real-time stream to prepare version-reviewed 8 kHz telephony audio; select the approved package in Custom AI calling campaigns for the bounded real-time path.'}),semanticInfo,
  div('formrow',lab('Voice delivery preference',delivery),lab('Voice speaking style',style)),lab('Requested voice identifier',speaker),lab('Public speech recognition terms',recognition),node('p',{class:'muted',text:'Optional: add up to 20 public brand, project, product or place names (one per line, 48 characters each). Only for consented real-time calls. Terms are sent to the speech recognition provider, not used as new answers. Never enter customer names, account details or private data. New saved versions require independent review.'}),
  div('formrow',lab('Voice speaking speed',pace),lab('Natural pause milliseconds',pause)),node('label',{class:'row'},[barge,'Allow customer interruptions']),node('label',{class:'row'},[controlReply,'Use reviewed acknowledgement for staff and callback requests']),node('label',{class:'row'},[consentVoice,'Use the selected AI voice for opening consent']),node('p',{class:'muted',text:'The required AI identity, selected company name, recording notice, consent and opt-out wording are fixed by the system. When enabled, approve the opening consent clip with the rest of this version’s audio before calling. Older versions retain their original carrier consent voice.'}));
 preview.append(title('Rehearse an exact saved version','h4'),node('p',{class:'muted',text:'Use fictional answers only, one per line. Use natural Hindi, English or Hinglish yes/no replies, exact numeric amounts, dates with a year, approved alternative FAQ phrases, skip for optional questions, and done after conversational FAQs.'}),lab('Fictional custom conversation answers',replies),rehearse,result);
 editor.append(div('formrow',lab('Custom behavior version',history),copy),historyNote,form,save,preview,openVoice,voiceBox);
 card.append(div('formrow',lab('Saved custom agents',list),create,refresh),
  div('card',title('Import Multi-Industry AI draft','h4'),node('p',{class:'muted',text:'Bring safe Real Estate or School drafts into the independently reviewed Custom AI lifecycle. Regulated notices remain on their dedicated verified-notice path.'}),
   div('formrow',loadIndustryDrafts,lab('Industry draft',industryDrafts),importIndustryDraft),industryImportStatus),status,editor); card.append(div('formrow',lab('Saved custom agents',list),create,refresh),status,editor);
 syncControls();work(loadAgents);
}
`;
