export const aiBehaviorVoiceJs=String.raw`// Saved-version private voice preparation. All API operations use the selected tenant and immutable version.
function customBehaviorVoicePanel(tenantId,version,container,ownerTest=false){
 const base='/v1/human/ai-behavior-voice/'+encodeURIComponent(version.id)+'/'+version.revision;
 const query='?tenantId='+encodeURIComponent(tenantId)+(ownerTest?'&ownerTest=1':''),card=div('card');
 const status=node('p',{class:'note',role:'status',text:'Loading saved voice plan…'}),panel=div('stack');
 const rupees=v=>'₹'+(v/1000000).toFixed(4);
 let state=null,busy=false,promptId='';
 const connected=()=>card.isConnected&&container.isConnected;
 function work(task){
  if(busy||!connected())return;
  busy=true;for(const c of card.querySelectorAll('button,input,select,textarea'))c.disabled=true;
  return Promise.resolve().then(task).catch(e=>{if(connected())status.textContent='Voice action not confirmed: '+e.message+'. Refresh to check saved state.'})
   .finally(()=>{busy=false;if(connected())render()});
 }
 const refresh=btn('Refresh voice plan',()=>work(load),true);
 async function load(){state=await api(base+query);if(connected())status.textContent='Saved voice plan loaded.'}
 function reviewFields(label,ackText,submit){
  const note=node('textarea',{class:'field',rows:'2',maxlength:'300','aria-label':label}),ack=node('input',{type:'checkbox','aria-label':ackText});
  const decide=decision=>{
   if(!ack.checked||note.value.trim().length<10){status.textContent='Enter a review reason and check the acknowledgement.';return}
   return work(async()=>{state=await submit(decision,note.value.trim());if(connected())status.textContent=ownerTest?'आपकी समीक्षा दर्ज हो गई।':'Independent review recorded.'});
  };
  return div('stack',lab(label,note),node('label',{class:'row'},[ack,ackText]),
   div('formrow',btn('Approve '+label.replace(' reason',''),()=>decide('approved')),btn('Reject '+label.replace(' reason',''),()=>decide('rejected'),true)));
 }
 function renderOwner(){
  panel.append(title('मेरे नंबर ••••'+state.numberLast4+' की टेस्ट स्क्रिप्ट','h4'),
   node('p',{text:'संस्करण '+version.revision+' · '+state.approvedPrompts+'/'+state.prompts.length+' क्लिप मंज़ूर'}));
  const pending=state.prompts.filter(p=>!p.asset);
  if(state.canPrepare&&pending.length&&pending.every(p=>Number.isSafeInteger(p.estimatedMicros))){
   const estimate=pending.reduce((n,p)=>n+p.estimatedMicros,0);
   const generate=btn('बाकी '+pending.length+' क्लिप बनाएँ · '+rupees(estimate),()=>{
    if(!confirm('Sarvam से '+pending.length+' क्लिप बनाने का अनुमान '+rupees(estimate)+' है। आगे बढ़ें?'))return;
    return work(async()=>{
     for(const p of pending){
      if(!connected())break;
      status.textContent=p.label+' की आवाज़ बन रही है…';
      state=await api(base+'/prompts/'+encodeURIComponent(p.id)+'/generate'+query,'POST',{digest:version.digest,speechSha256:p.speechSha256,expectedMicros:p.estimatedMicros,confirm:'GENERATE_REVIEWED_STATIC_PROMPT_NO_CALLS'});
     }
     if(connected())status.textContent='क्लिप की स्थिति नीचे देखें।';
    });
   });
   generate.disabled=!state.generationConfigured||state.availableSarvamMicros<estimate;panel.append(generate);
  }
  for(const p of state.prompts){
   const row=div('card',title(p.label,'h4'),node('p',{text:p.text})),a=p.asset;
   if(a)row.append(node('p',{text:a.state}));
   if(a&&['ready','approved','rejected'].includes(a.state)){
    const endpoint=base+'/prompts/'+encodeURIComponent(p.id);
    const player=node('audio',{controls:'controls',preload:'none',src:endpoint+'/audio'+query,'aria-label':p.label});
    row.append(player);
    if(state.isLatest&&a.canReview){
     const controls=div('formrow');
     player.addEventListener('ended',()=>row.append(controls),{once:true});
     for(const [decision,label] of [['approved','आवाज़ सही है'],['rejected','बदलाव चाहिए']]){
      controls.append(btn(label,()=>work(async()=>{
       state=await api(endpoint+'/review'+query,'POST',{audioSha256:a.sha256,decision,reason:decision==='approved'?'Owner listened and accepted this exact test clip.':'Owner listened and rejected this exact test clip.',acknowledgeListened:true});
      })));
     }
     row.append(node('p',{text:'पूरी क्लिप सुनकर अपना फ़ैसला चुनें।'}));
    }
   }
   if(a&&['failed','rejected'].includes(a.state))row.append(node('p',{text:'इस क्लिप को बदलने के लिए नया संस्करण सेव करें।'}));
   panel.append(row);
  }
  if(state.canReview)panel.append(btn('इस स्क्रिप्ट को मेरे नंबर के टेस्ट के लिए मंज़ूर करें',()=>{
   if(!confirm('क्या आपने इस संस्करण की सभी पंक्तियाँ पढ़ ली हैं और अपने नंबर के टेस्ट के लिए इन्हें मंज़ूर करते हैं?'))return;
   return work(async()=>{state=await api(base+'/review'+query,'POST',{digest:version.digest,decision:'approved',reason:'Owner reviewed the exact script for the verified internal test number.',acknowledge:true})});
  }));
 }
 function render(){
  if(!connected()||busy)return;
  refresh.disabled=false;panel.replaceChildren();
  if(!state)return;
  if(state.digest!==version.digest||state.revision!==version.revision){
   panel.append(node('p',{class:'note',text:'Saved version changed. Reopen the exact version.'}));return;
  }
  if(ownerTest){renderOwner();return}
  if(state.ownerTestAvailable)panel.append(btn('मेरे नंबर पर टेस्ट के लिए समीक्षा करें',()=>{
   container.replaceChildren();customBehaviorVoicePanel(tenantId,version,container,true);
  },true));
  const v=state.voice,stream=v.streamAudio==='mulaw8k',liveConsent=v.streamConsentVersion===1,grounded=v.groundedRepliesVersion===1,fileLabel=stream?'WAV':'MP3',maxUpload=stream?1114112:524288;
  panel.append(node('p',{class:'muted',text:'Version '+state.revision+' · '+state.digest.slice(0,12)+' · '+(state.isLatest?'latest':'historical')}),
   node('p',{text:'Script review: '+(state.review?.decision||'awaiting independent review')}),
   node('p',{class:'muted',text:'Voice: '+(v.model||'unsupported speaker for synthesis')+' · '+v.speaker+' · '+v.languageCode+' · speed '+v.pace}),
   node('p',{class:'muted',text:stream?'Stream-ready G.711 mu-law, 8 kHz mono. Listen to the exact converted telephony audio before approval. '+(liveConsent?'Reviewed packages can be selected in the bounded real-time calling path.':'This older preparation lacks the explicit live-audio consent wording; save a new reviewed version before calling.')+(grounded?' Natural-language replies may be generated only from one approved public FAQ and spoken in this same voice; unsupported questions use the approved fallback.':'')+'':'Recorded MP3 package.'}),
   node('p',{class:'muted',text:'Style '+v.style+' · expressive voice variation '+(v.temperature===undefined?'legacy default':Math.round(v.temperature*100)+'%')+' · pause '+v.pauseMs+' ms · interruptions '+(v.bargeIn?'requested':'off')+(stream?'. Real-time pause and interruption settings apply on a streaming call.':'. These controls do not change recorded calls.')}));
  if(version.config?.propertyFollowup){const m=version.config.propertyFollowup,q=version.config.questions.find(q=>q.field===m.interestField);panel.append(node('p',{class:'note',text:'Review property follow-up: '+m.propertyName+' (revision '+m.propertyRevision+'). A YES to “'+(q?.text||'Missing question')+'” must establish interest in this exact property. Separate current WhatsApp permission is required.'}));}
  if(state.review?.reason)panel.append(node('p',{class:'muted',text:state.review.reason}));
  if(state.canReview){
   panel.append(reviewFields('script review reason','I checked the script, answer rules, AI disclosure and privacy. This is not approval to call.',
    (decision,reason)=>api(base+'/review'+query,'POST',{digest:version.digest,decision,reason,acknowledge:true})));
  }else if(!state.review&&state.isLatest){
   panel.append(node('p',{class:'note',text:'A different MFA-enabled Super Admin must review this saved script before audio preparation.'}));
  }
  const balance=state.availableSarvamMicros===null?'Unavailable':rupees(state.availableSarvamMicros);
  panel.append(node('p',{class:'muted',text:'Shared estimated Sarvam balance: '+balance+'. A generated clip uses this balance, not client calling minutes. Prices include an estimated tax allowance.'}),
   node('p',{class:'note',text:state.approvedPrompts+' of '+state.prompts.length+' clips independently approved. '+(state.allAudioReviewed?'Audio preparation complete. ':'')+'This panel never starts calls. '+(stream?(liveConsent?'Complete approved telephony audio can be selected in Custom AI calling campaigns (initial 90-second limit; telephone acceptance not yet verified).'+(grounded?' Grounded public FAQ replies use the same reviewed voice; dynamic audio is not saved as a reusable prompt asset.':''):'Save a new version with the explicit live-audio consent before a real-time call.'):'Complete approved static packages can be selected in Custom AI calling campaigns.')}));
  if(!state.generationConfigured)panel.append(node('p',{class:'muted',text:'Paid generation needs the existing approved Sarvam account and synced provider balances. File upload remains available after script review.'}));
  const pick=node('select',{class:'field','aria-label':'Saved voice prompt'},state.prompts.map(p=>node('option',{value:p.id,text:p.label+' · '+(p.asset?.state||'not prepared')})));
  if(!state.prompts.some(p=>p.id===promptId))promptId=state.prompts[0]?.id||'';
  pick.value=promptId;pick.addEventListener('change',()=>{promptId=pick.value;render()});
  const p=state.prompts.find(x=>x.id===promptId);
  panel.append(lab('Saved voice prompt',pick));if(!p)return;
  panel.append(node('p',{class:'note',text:p.text}),node('p',{class:'muted',text:'Speech digest '+p.speechSha256.slice(0,12)}));
  const endpoint=base+'/prompts/'+encodeURIComponent(p.id);
  if(p.asset){
   const a=p.asset;
   panel.append(node('p',{text:'Audio: '+a.state+' · '+a.source+(a.estimatedMicros?' · reserved '+rupees(a.estimatedMicros):'')}));
   if(['ready','approved','rejected'].includes(a.state)){
    const audio=node('audio',{controls:'controls',preload:'none',src:endpoint+'/audio'+query,'aria-label':'Listen to saved prompt audio'});audio.style.maxWidth='100%';panel.append(audio);
   }
   if(a.state==='ready'&&a.canReview&&state.isLatest){
    panel.append(reviewFields('audio review reason','I listened to this exact clip and checked the words, voice clarity and privacy.',
     (decision,reason)=>api(endpoint+'/review'+query,'POST',{audioSha256:a.sha256,decision,reason,acknowledgeListened:true})));
   }else if(a.state==='ready')panel.append(node('p',{class:'muted',text:'A different Super Admin must listen and review this clip.'}));
   if(a.state==='failed'||a.state==='rejected')panel.append(node('p',{class:'note',text:'Create a new script version to prepare a replacement. Failed paid reservations remain reserved pending accounting review.'}));
   if(a.state==='claimed')panel.append(node('p',{class:'note',text:'The clip has a recorded claim. Refresh; duplicate generation is blocked.'}));
   if(a.reviewReason)panel.append(node('p',{class:'muted',text:a.reviewReason}));
  }else if(state.canPrepare){
   const file=node('input',{class:'field',type:'file',accept:stream?'.wav,audio/wav,audio/x-wav':'.mp3,audio/mpeg','aria-label':'Upload voice '+fileLabel});
   const upload=btn('Save uploaded '+fileLabel,()=>{
    const f=file.files?.[0];if(!f||f.size<4||f.size>maxUpload){status.textContent=stream?'Choose an 8 kHz mono PCM16 WAV up to 1088 KB.':'Choose an MP3 up to 512 KB.';return}
    if(!confirm('Save this '+fileLabel+' against the exact script version and prompt? '+(stream?'The WAV is converted to G.711 and must be listened to. ':'')+'A replacement requires a new version.'))return;
    return work(async()=>{
     const r=await fetch(endpoint+'/upload'+query,{method:'POST',credentials:'same-origin',
      headers:{'Content-Type':stream?'audio/wav':'audio/mpeg','X-Behavior-Digest':version.digest},body:f,cache:'no-store'});
     const d=await r.json();if(!r.ok)throw Error(d.error||'Upload failed');state=d;
     if(connected())status.textContent=fileLabel+' saved. Independent listening review required.';
    });
   },true);
   panel.append(lab(stream?'Upload voice WAV (8 kHz mono PCM16)':'Upload voice MP3 (max 512 KB)',file),upload);
   if(Number.isSafeInteger(p.estimatedMicros)){
    const generate=btn('Generate Sarvam '+(stream?'telephony audio':'MP3')+' — '+rupees(p.estimatedMicros),()=>{
     if(!confirm('Generate this reviewed static prompt using Sarvam? Estimated reservation '+rupees(p.estimatedMicros)+'. No customer call.'))return;
     return work(async()=>{
      state=await api(endpoint+'/generate'+query,'POST',{digest:version.digest,speechSha256:p.speechSha256,expectedMicros:p.estimatedMicros,confirm:'GENERATE_REVIEWED_STATIC_PROMPT_NO_CALLS'});
      if(connected())status.textContent='Generated '+(stream?'telephony audio':'MP3')+' saved. Independent listening review required.';
     });
    });
    generate.disabled=!state.generationConfigured||state.availableSarvamMicros<p.estimatedMicros;
    panel.append(generate);
   }else panel.append(node('p',{class:'muted',text:'Synthesis is unavailable for this prompt: MP3-only delivery, unsupported speaker, or private/dynamic-looking text.'}));
  }
 }
 card.append(title(ownerTest?'अपने नंबर की टेस्ट समीक्षा':'Saved-version voice preparation','h4'),node('p',{class:'note',text:ownerTest?'यह मंज़ूरी सिर्फ आपके टेस्ट नंबर के लिए है। कॉल अलग से शुरू होती है।':'Upload or generate each exact script prompt, listen and review it independently. Grounded live replies may paraphrase one approved public FAQ only; private account data and unsupported facts use the safe fallback. For sensitive customer-specific data use the verified notice path, not static prompts.'}),refresh,status,panel);
 container.append(card);work(load);
}
`;
