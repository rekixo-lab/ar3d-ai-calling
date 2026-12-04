export const behaviorCallJobsJs=String.raw`
// Client/Super Admin workspace: explicit recipient review and funded release.
function behaviorCallJobsPanel(tenantId,content,{admin=false,editable=false}={}){
 const base='/v1/human/ai-behavior-jobs',query='?tenantId='+encodeURIComponent(tenantId),card=div('card'),body=div('stack');
 const status=node('p',{class:'note',role:'status',text:'Open to load reviewed custom call jobs.'}),readinessInfo=div('stack'),jobs=div('stack'),leads=div('stack'),packInfo=div('stack');
 const versions=node('select',{class:'field','aria-label':'Custom calling agent version'});
 const field=(label,max,placeholder='')=>node('input',{class:'field',type:'text','aria-label':label,maxlength:String(max),placeholder});
 const search=field('Find custom calling contacts',80,'Name or mobile'),purpose=field('Approved provider purpose code',64,'Exact carrier/DND purpose code');
 const dnd=field('Custom call DND reference',160),provider=field('Custom call carrier approval reference',160);
 const seconds=node('select',{class:'field','aria-label':'Custom call duration limit'},[90,120,180,240,300,420,600].map(v=>node('option',{value:String(v),text:v+' seconds'})));
 seconds.value='180';
 const expiry=node('input',{class:'field',type:'datetime-local','aria-label':'Custom calling review expiry'});
 const date=new Date(Date.now()+86400000);expiry.value=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
 const attest=node('input',{type:'checkbox','aria-label':'Confirm public script and purpose-specific permission'});
 let state=null,pack=null,offset=0,busy=false,selectedLeads=new Set(),selectedJobs=new Set();
 const connected=()=>card.isConnected&&content.isConnected;
 const clearPack=()=>{pack=null;packInfo.replaceChildren();review.disabled=true;attest.checked=false};
 function work(task){
  if(busy||!connected())return;
  busy=true;for(const c of body.querySelectorAll('button,input,select,textarea'))c.disabled=true;
  return Promise.resolve().then(task).catch(e=>{if(connected())status.textContent='Action not confirmed: '+e.message+'. Refresh and check the saved state.'})
   .finally(()=>{busy=false;if(connected())render()});
 }
 const open=btn('Open custom AI calling',()=>{body.hidden=false;return work(load)},true);
 const refresh=btn('Refresh custom call jobs',()=>work(load),true);
 const checkPack=btn('Verify selected voice package',()=>work(async()=>{
  const v=state?.versions.find(x=>x.id===versions.value);
  if(!v)throw Error('Choose a saved reviewed AI version first.');
  pack=null;packInfo.replaceChildren();
  const r=await api(base,'POST',{tenantId,action:'pack',agentId:v.id,revision:v.revision});
  if(!connected()||r.id!==v.id||r.revision!==v.revision||r.configDigest!==v.digest||r.reviewReady!==true)throw Error('Voice package changed.');
  pack=r;if(pack.deliveryMode==='realtime')seconds.value='90';status.textContent='Exact saved script and approved audio package verified. No calls started.';
 }),true);
 const review=btn('Review selected custom recipients',()=>work(async()=>{
  if(!pack||!selectedLeads.size||selectedLeads.size>50||!attest.checked||!purpose.value.trim()||dnd.value.trim().length<4||provider.value.trim().length<10)throw Error('Verify the package, select up to 50 contacts with approved first-party consent claims, and enter current DND and carrier approval references.');
  if(!confirm('Review these '+selectedLeads.size+' recipients for the exact purpose and caller route? This step does not start a call.'))return;
  const expiresAt=Date.parse(expiry.value);
  const r=await api(base,'POST',{tenantId,action:'review',agentId:pack.id,revision:pack.revision,configDigest:pack.configDigest,manifestDigest:pack.manifestDigest,purposeCode:purpose.value.trim(),
   maxSeconds:Number(seconds.value),leadIds:[...selectedLeads],dndReference:dnd.value.trim(),providerReference:provider.value.trim(),reviewExpiresAt:expiresAt,confirmReviewedPublicPurpose:true});
  if(!connected())return;
  offset=0;await load();status.textContent=r.reviewed+' reviewed custom recipient jobs saved. No calls started.';
 }));
 async function load(){
  const r=await api(base+query+'&offset='+offset+'&q='+encodeURIComponent(search.value.trim()));if(!connected())return;
  const prior=versions.value;state=r;selectedJobs=new Set();selectedLeads=new Set();
  versions.replaceChildren(node('option',{value:'',text:'Choose reviewed custom AI'}),...r.versions.map(v=>node('option',{value:v.id,text:v.name+' · '+v.category+' · r'+v.revision})));
  if(r.versions.some(v=>v.id===prior))versions.value=prior;
  if(pack&&!r.versions.some(v=>v.id===pack.id&&v.revision===pack.revision&&v.digest===pack.configDigest))clearPack();
  status.textContent=(r.carrierReady?'Calling provider and funding configured':'Calling provider or funding not ready')+' · '+(r.callingWindowOpen?'Calling hours open':'Calling hours closed');
 }
 function render(){
  if(!connected()||busy)return;
  for(const c of body.querySelectorAll('button,input,select,textarea'))c.disabled=false;
  if(!state){checkPack.disabled=true;review.disabled=true;return}
  readinessInfo.replaceChildren();
  if(admin&&state.readiness){
   const r=state.readiness,labels={configured:'Configuration gates satisfied',outside_calling_hours:'Outside permitted calling hours',custom_call_configuration_required:'Custom calling and speech provider configuration required',suppression_service_required:'Connect the authorized independent carrier DND / suppression service',carrier_approval_required:'Reviewed carrier setup or internal pilot required',funding_setup_required:'Sync provider balances and review funding setup',settlement_setup_required:'Automatic verified CDR settlement approval required',dispatch_paused:'Emergency dispatch pause is active',provider_review_required:'Provider billing or authentication fault requires review',provider_backoff:'Temporary provider capacity backoff is active',readiness_unavailable:'Readiness check unavailable — refresh or inspect configuration'};
   readinessInfo.append(title('Calling readiness and capacity','h4'),node('p',{class:'note',text:labels[r.reason]||'Readiness unavailable'}),node('p',{class:'muted',text:'Configured real-time limit: '+r.realtimeMaxSeconds+' seconds · '+r.configuredSharedSlots+' shared slots · '+(r.extendedCapacityConfigured?'Extended duration configured':'Default duration policy')}),node('p',{class:'muted',text:'These are local configuration checks, not a provider account probe, real call, measured concurrency limit or invoice verification.'}));
  }
  checkPack.disabled=!versions.value;
  review.disabled=!pack;
  const cap=pack?.deliveryMode==='realtime'?(Number.isInteger(pack.maxSeconds)&&pack.maxSeconds>=90&&pack.maxSeconds<=600?pack.maxSeconds:90):600;
  for(const option of seconds.options)option.disabled=Number(option.value)>cap;
  if(Number(seconds.value)>cap||!seconds.value)seconds.value='90';
  packInfo.replaceChildren();
  if(pack)packInfo.append(node('p',{class:'note',text:pack.category+' · '+pack.purpose+' · '+pack.mode+' · '+(pack.deliveryMode==='realtime'?'Real-time voice · '+cap+'-second configured limit · '+(Number.isInteger(pack.realtimeSharedSlots)?pack.realtimeSharedSlots:20)+' configured shared slots (also subject to global and company limits)':'Recorded voice')+' · '+pack.prompts+' approved audio prompts'}),node('p',{class:'muted',text:'Script r'+pack.revision+' · Audio '+pack.manifestDigest.slice(0,12)}));
  leads.replaceChildren();
  if(admin){
   for(const l of state.leads){
    const pick=node('input',{type:'checkbox','aria-label':'Select custom contact '+l.last4});pick.checked=selectedLeads.has(l.id);
    pick.addEventListener('change',()=>{if(pick.checked)selectedLeads.add(l.id);else selectedLeads.delete(l.id)});
    leads.append(node('label',{class:'row'},[pick,node('span',{text:(l.name||'CRM contact')+' · ••••'+l.last4})]));
   }
   if(!state.leads.length)leads.append(node('p',{class:'muted',text:'No eligible existing CRM contacts. Import CSV or add contacts in the usual CRM first.'}));
  }
  jobs.replaceChildren(title('Reviewed custom calls','h4'));
  const picks=[];
  for(const j of state.jobs){
   const row=div('card',node('p',{text:j.purposeCode+' · ••••'+j.destinationLast4+' · '+j.state.replaceAll('_',' ')}),
    node('p',{class:'muted',text:'AI revision '+j.revision+' · '+j.maxSeconds+' sec limit · '+(j.result||'No verified result')+(j.chargedSeconds==null?'':' · billed '+j.chargedSeconds+' sec')}));
   if(j.voiceEvidence){
    const e=j.voiceEvidence,t=e.timing,ms=n=>n===null?'not measured':n+' ms';
    row.append(title('Real-time voice evidence','h4'),node('p',{class:'muted',text:'Stream '+e.state+(e.reason?' · '+e.reason.replaceAll('_',' '):'')+(e.interruptions===null?'':' · '+e.interruptions+' interruptions')}),
     node('p',{class:'muted',text:e.providerBillingVerified?'Provider-reported STT usage: '+e.recognizedAudioMs+' ms (not a monetary invoice)':'No verified STT duration yet; cost is not assumed to be zero.'}));
    if(t)row.append(node('p',{class:'muted',text:'Carrier start → recognition ready: '+ms(t.recognitionReadyMs)+' · first audio queued: '+ms(t.firstAudioMs)}),
     node('p',{class:'muted',text:'Final transcript → response queued: '+ms(t.meanResponseQueueMs)+' average / '+ms(t.maxResponseQueueMs)+' max ('+t.responseCount+' measured)'}),
     node('p',{class:'muted',text:'Playback checkpoints confirmed: '+t.playbackAcks+' · interruption clear acknowledgment: '+ms(t.meanClearAckMs)}),
     node('p',{class:'note',text:'Server-side timing and carrier acknowledgments only. These do not measure handset audio quality or end-to-end perceived latency.'}));
   }
   if(admin&&j.providerEvidence){
    const e=j.providerEvidence,amount=(v,c)=>c+' '+(v/1000000).toFixed(6);
    row.append(title('Provider and wallet evidence','h4'),node('p',{class:'muted',text:e.cdrVerified?'Matched Plivo CDR; reported amount '+e.cdrReportedAmount+' (CDR currency not verified)':'Matched terminal Plivo CDR not available'}),
     node('p',{class:'muted',text:e.clientSettlementVerified?'Verified client wallet settlement: '+e.clientChargedSeconds+' seconds':'Client wallet settlement not verified'+(e.holdState?' · hold '+e.holdState:'')}),
     node('p',{class:'muted',text:e.speechUsageVerified?'Sarvam streaming usage received; monetary cost is separate.':'No verified streaming usage for this call.'}));
    for(const [name,p] of [['Plivo',e.plivo],['Sarvam',e.sarvam]])if(p)row.append(node('p',{class:'muted',text:name+' · reserved '+amount(p.reservedMicros,p.currency)+' · '+(p.actualMicros===null?'actual per-call expense not reconciled':'operator-reconciled '+amount(p.actualMicros,p.currency))}));
    if(e.plivo||e.sarvam)row.append(node('p',{class:'note',text:'Reconcile actual expenses using exact provider evidence in Super Admin → Credit transactions → Provider cost reconciliation. Usage, quoted CDR amount and reserved money alone are not invoice proof. No new charge is created here.'}));
   }
   if(j.resultDetails){
    const entries=Object.entries(j.resultDetails.fields||{});
    if(entries.length)row.append(title('Recognized business answers','h4'),...entries.map(([k,v])=>node('p',{class:'muted',text:k+': '+v})));
    for(const effect of j.resultDetails.effects||[])row.append(node('p',{class:'note',text:'Follow-up outcome: '+effect.replaceAll('_',' ')+'. Staff action may still be required.'}));
   }
   if(j.handoff)row.append(node('p',{class:'note',text:'Staff leg: '+j.handoff.state+(j.handoff.billedSeconds===null?' · charge not yet verified':' · '+j.handoff.billedSeconds+' billed seconds · '+j.handoff.connectedSeconds+' connected seconds')+'. A connected CDR alone does not prove a staff member answered.'}));
   if(admin&&j.staffProviderEvidence){
    const e=j.staffProviderEvidence,amount=(v,c)=>c+' '+(v/1000000).toFixed(6);
    row.append(title('Separate staff-leg provider and wallet evidence','h4'),
     node('p',{class:'muted',text:'Staff reservation ID: '+e.reservationId}),
     node('p',{class:'muted',text:e.cdrVerified?'Matched child Plivo CDR; reported amount '+e.cdrReportedAmount+' (currency not verified)':'Matched staff CDR unavailable'}),
     node('p',{class:'muted',text:e.clientSettlementVerified?'Verified separate wallet settlement: '+e.clientChargedSeconds+' seconds':e.unusedHoldReleased?'Verified unused staff reservation released':'Staff wallet closure not verified'+(e.holdState?' · hold '+e.holdState:'')}));
    for(const [name,p] of [['Plivo',e.plivo],['Sarvam',e.sarvam]])if(p)row.append(node('p',{class:'muted',text:name+' · reserved '+amount(p.reservedMicros,p.currency)+' · '+(p.actualMicros===null?'actual expense not reconciled':'operator-reconciled '+amount(p.actualMicros,p.currency))}));
    row.append(node('p',{class:'note',text:'Use the staff reservation ID in Provider cost reconciliation; do not attribute its expense to the original customer leg. No speech generation is performed on the staff leg; its minimal Sarvam reservation is not proof of actual charges. This report creates no charge.'}));
   }
   if(j.followup){
    const task=j.followup,labels={callback:'Customer callback requested',staff_handoff:'Staff handoff requested — check staff leg evidence',human_review:'Human review required',review_not_interested:'Review not-interested outcome'};
    row.append(title('CRM follow-up task','h4'),node('p',{class:'note',text:(labels[task.kind]||task.kind)+' · '+task.state+(task.resolution?' · '+task.resolution:'')}));
    if(task.state==='open'){
     row.append(node('p',{class:'muted',text:task.contactBlocked?'Customer contact is suppressed or the number changed. Do not contact; dismiss or review privately.':'Recheck permission and DND before any outreach. A task is not a new call or contact authorization.'}));
     if(admin||editable){
      const resolve=(resolution)=>work(async()=>{
       if(!confirm(resolution==='handled'?'Confirm that staff handled this task. This action does not place a call or send a message.':'Dismiss this follow-up without new contact?'))return;
       await api(base,'POST',{tenantId,action:'resolve_followup',jobId:j.id,resolution});await load();
      });
      const handled=btn('Mark follow-up handled',()=>resolve('handled'),true);handled.disabled=task.contactBlocked;
      row.append(div('formrow',handled,btn('Dismiss follow-up',()=>resolve('dismissed'),true)));
     }
    }
   }
   if((admin||editable)&&j.state==='reviewed'&&!j.revoked&&j.reviewExpiresAt>Date.now()+j.maxSeconds*1000+25000){
    const pick=node('input',{type:'checkbox','aria-label':'Select custom call '+j.destinationLast4});pick.checked=selectedJobs.has(j.id);
    pick.addEventListener('change',()=>{if(pick.checked)selectedJobs.add(j.id);else selectedJobs.delete(j.id)});picks.push(j);
    row.append(node('label',{class:'row'},[pick,'Select for calling']));
   }
   if((admin||editable)&&!j.revoked&&['reviewed','authorized','claiming','funded','claimed','posting','submitted','unknown'].includes(j.state)){
    row.append(btn('Revoke custom call authorization',()=>work(async()=>{
     if(!confirm('Revoke this call? A carrier request already placed can still be charged.'))return;
     await api(base,'POST',{tenantId,action:'revoke',jobId:j.id});await load();
    }),true));
   }
   jobs.append(row);
  }
  if(!state.jobs.length)jobs.append(node('p',{class:'muted',text:'No reviewed custom call jobs yet.'}));
  if(admin||editable){
   const start=btn('Start selected custom calls',()=>work(async()=>{
    const rows=picks.filter(j=>selectedJobs.has(j.id));if(!state.carrierReady||!rows.length)throw Error('Select reviewed jobs with ready provider setup.');
    const minutes=rows.reduce((n,j)=>n+j.maxSeconds,0)/60;
    if(!confirm('Authorize '+rows.length+' real outbound calls? Up to '+minutes+' client wallet minutes may be reserved, plus up to one additional minute for each separately approved and funded live staff leg. Consent and provider DND are checked again before dialing.'))return;
    const r=await api(base,'POST',{tenantId,action:'start',jobIds:rows.map(j=>j.id),confirmDialing:true});
    await load();if(connected())status.textContent=r.authorized+' custom calls authorized for funded dispatch.';
   }));
   start.disabled=!state.carrierReady||!picks.length;
   jobs.append(div('formrow',btn('Select eligible custom page',()=>{selectedJobs=new Set(picks.map(j=>j.id));render()},true),
    btn('Clear custom selection',()=>{selectedJobs.clear();render()},true),start));
  }
  const prev=btn('Previous custom jobs',()=>work(async()=>{offset=Math.max(0,offset-50);await load()}),true),next=btn('Next custom jobs',()=>work(async()=>{offset+=50;await load()}),true);
  prev.disabled=offset===0;next.disabled=!state.hasMore;jobs.append(div('formrow',prev,next));
 }
 versions.addEventListener('change',()=>{clearPack();checkPack.disabled=!versions.value});
 if(admin){
  body.append(lab('Custom calling agent version',versions),checkPack,packInfo,lab('Find custom calling contacts',search),btn('Search custom contacts',()=>work(load),true),leads,
   lab('Approved provider purpose code',purpose),node('p',{class:'muted',text:'Use the exact purpose code from the approved route. Consent references are selected from each recipient’s individually approved first-party claim; a business category name alone does not establish permission.'}),
   lab('Custom call DND reference',dnd),lab('Custom call carrier approval reference',provider),lab('Custom call duration limit',seconds),
   lab('Custom calling review expiry',expiry),node('label',{class:'row'},[attest,'I reviewed this exact public/static script and audio, and verified current purpose-specific consent, DND and provider route authorization for every selected recipient. No private customer data will be spoken.']),review);
 }
 if(admin||editable)body.append(behaviorHandoffRoutePanel(tenantId,{admin}));
 body.append(status,readinessInfo,jobs,refresh);body.hidden=true;
 card.append(title('Custom AI calling campaigns','h3'),node('p',{class:'note',text:'Use an independently reviewed custom AI with its complete approved audio package. Calls use consent and shared credits. Approved MP3 packages use recorded answers; reviewed G.711 packages use a bounded real-time connection. Extended duration is available only after operator review of actual Worker capacity and an adequate configured query ceiling. Actual provider telephone acceptance still needs verification. Private dynamic records remain separate. Live staff transfer requires an independently approved route, provider acceptance, fresh suppression checks and separate funding.'}),open,body);
 content.append(card);
}
// Independent setup form: no automatic dial, no provider secrets in the UI.
function behaviorHandoffRoutePanel(tenantId,{admin}){
 const base='/v1/human/ai-handoff-route',panel=div('card'),body=div('stack'),status=node('p',{class:'note',role:'status',text:'Open staff routing setup.'});
 let busy=false,state=null;
 const select=node('select',{class:'field','aria-label':'Handoff staff member'});
 const number=node('input',{class:'field',type:'tel',maxlength:'13',placeholder:'+91…','aria-label':'Staff business mobile'});
 const consent=node('input',{class:'field',maxlength:'160','aria-label':'Staff permission evidence'});
 const provider=node('input',{class:'field',maxlength:'160','aria-label':'Staff transfer carrier approval'});
 const confirmReview=node('input',{type:'checkbox','aria-label':'Reviewed staff route and billing authorization'});
 const details=div('stack'),actions=div('stack');
 async function work(fn){
  if(busy||!panel.isConnected)return;busy=true;
  for(const x of panel.querySelectorAll('input,select,button'))x.disabled=true;
  try{await fn()}catch(e){status.textContent='Staff routing not saved: '+e.message}
  finally{busy=false;for(const x of panel.querySelectorAll('input,select,button'))x.disabled=false;render()}
 }
 async function load(){
  const r=await api(base+'?tenantId='+encodeURIComponent(tenantId));if(!panel.isConnected)return;
  state=r;select.replaceChildren(node('option',{value:'',text:'Choose an active company member'}),...r.members.map(m=>node('option',{value:m.id,text:m.email})));
  select.value='';number.value='';consent.value='';provider.value='';confirmReview.checked=false;
  status.textContent='Route settings saved independently of live carrier and funding readiness.';
 }
 function render(){
  if(!state||!panel.isConnected)return;
  details.replaceChildren();actions.replaceChildren();const r=state.route;
  details.append(node('p',{class:'note',text:r?'Route r'+r.revision+' · '+r.state+' · staff ••••'+r.staffLast4+(r.active?' · current review valid':' · not active'):'No staff route configured.'}));
  if(admin&&r)details.append(node('p',{class:'muted',text:'Reviewed number: '+r.staffNumber+' · Staff permission: '+r.consentReference+(r.providerReference?' · Carrier approval: '+r.providerReference:'')}));
  actions.append(btn('Save staff routing proposal',()=>work(async()=>{
   if(!select.value||!number.value.trim()||!consent.value.trim())throw Error('Select staff and enter their business number and actual permission evidence.');
   await api(base,'POST',{tenantId,action:'propose',expectedRevision:r?.revision??0,staffUserId:select.value,staffNumber:number.value.trim(),consentReference:consent.value.trim()});
   await load();
  })));
  if(admin&&r?.state==='proposed')actions.append(lab('Carrier approval reference',provider),node('label',{class:'row'},[confirmReview,'I checked this exact staff number, permission, carrier transfer route and both call-leg charges.']),btn('Approve staff route for 30 days',()=>work(async()=>{
   if(!confirmReview.checked||!provider.value.trim())throw Error('Enter the real carrier approval and confirm the review.');
   await api(base,'POST',{tenantId,action:'approve',expectedRevision:r.revision,providerReference:provider.value.trim(),expiresAt:Date.now()+30*86400000-60000,confirmReviewed:true});
   await load();
  })));
  if(r&&['proposed','approved'].includes(r.state))actions.append(btn('Revoke staff route',()=>work(async()=>{
   if(!confirm('Revoke this staff route?'))return;
   await api(base,'POST',{tenantId,action:'revoke',expectedRevision:r.revision});await load();
  }),true));
 }
 body.append(status,details,lab('Staff member',select),lab('Business mobile (+91)',number),lab('Staff permission evidence',consent),actions);body.hidden=true;
 panel.append(title('Human handoff routing','h4'),node('p',{class:'muted',text:'Prepare an exact tenant staff destination and have it reviewed. This setup does not start calls. A live transfer separately requires carrier approval, live consent/DND and wallet funding. Staff must honor spoken STOP requests; the customer may press 2 to opt out during an active handoff.'}),btn('Open staff routing setup',()=>{body.hidden=false;return work(load)},true),body);
 return panel;
}

function behaviorInternalTestPanel(){
 const endpoint='/v1/human/ai-behavior-jobs/internal-test';
 const card=div('card',title('New Custom AI · real-time internal test','h3'));
 const status=node('p',{class:'note',role:'status',text:'Loading the AR3D Internal test device and approved real-time agents…'});
 const readiness=div('stack'),consentArea=div('stack'),versionArea=div('stack'),jobArea=div('stack');
 const version=node('select',{class:'field','aria-label':'Approved real-time conversational AI'});
 const consentCheck=node('input',{type:'checkbox','aria-label':'I own this test number and agree to one live AI test call'});
 let snapshot=null,busy=false;
 const refresh=btn('Refresh internal Custom AI test status',()=>work(load),true);
 const consentSubmit=btn('Submit one-time test consent',()=>work(async()=>{
  if(!snapshot?.tenantId||!consentCheck.checked)throw Error('Confirm that you own or control this test number and agree to this one-time live AI test.');
  if(!confirm('Submit your explicit one-time consent for a single live AI call to number ending '+snapshot.numberLast4+'? Your speech will be streamed to Sarvam AI; recognized answers and the call result will be stored in AR3D CRM. Raw call audio is not saved by this real-time test. This does not place a call.'))return;
  await api(endpoint,'POST',{tenantId:snapshot.tenantId,action:'consent',confirm:'I_OWN_THIS_INTERNAL_TEST_NUMBER_AND_CONSENT_TO_LIVE_AI_SPEECH_PROCESSING_AND_TRANSCRIPT_RETENTION'});
  consentCheck.checked=false;await load();
 }),true);
 const consentApprove=btn('Approve my one-time internal test consent',()=>work(async()=>{
  const id=snapshot?.consent?.claimId;if(!id)throw Error('Refresh the internal test consent status.');
  if(!confirm('Approve the one-time consent evidence you just submitted for your own internal test device? This allows preparation only; it does not place a call.'))return;
  await api('/v1/human/consent-claims/'+encodeURIComponent(id)+'/review','POST',{tenantId:snapshot.tenantId,decision:'approve',reason:''});
  await load();
 }),true);
 const prepare=btn('Prepare one real-time Custom AI test (no call)',()=>work(async()=>{
  const selected=snapshot?.versions?.find(v=>v.id===version.value);if(!selected)throw Error('Choose an approved real-time conversational AI.');
  if(!selected.naturalReady||!selected.fundingReady)throw Error(selected.reason||'The selected agent is not ready for natural real-time replies.');
  if(!confirm('Prepare one 90-second maximum test job for number ending '+snapshot.numberLast4+' using '+selected.name+'? This checks the approved Live voice package and funding. No phone call is placed yet.'))return;
  await api(endpoint,'POST',{tenantId:snapshot.tenantId,action:'prepare',agentId:selected.id,revision:selected.revision,
   configDigest:selected.digest,manifestDigest:selected.manifestDigest,confirm:'PREPARE_ONE_INTERNAL_CUSTOM_AI_TEST'});
  await load();
 }),true);
 const start=btn('Authorize and queue one real Custom AI call',()=>work(async()=>{
  const job=currentJob();if(!job||job.state!=='reviewed')throw Error('Prepare one test job first and refresh its status.');
  if(!confirm('Authorize exactly ONE real call to your configured internal number ending '+snapshot.numberLast4+' using the new real-time Custom AI? Maximum call time: 90 seconds. The existing funded dispatch queue will reserve the AR3D Internal wallet and submit it after final checks. Plivo and Sarvam charges may apply. Live speech is streamed to Sarvam AI; recognized answers and the consented call result are saved in CRM. Raw call audio is not saved by this real-time test. No bulk calls will run.'))return;
  await api(endpoint,'POST',{tenantId:snapshot.tenantId,action:'start',jobIds:[job.id],confirmDialing:true});
  await load();
 }),true);
 function currentJob(){
  return snapshot?.jobs?.find(j=>!['settled','revoked','not_submitted','blocked'].includes(j.state))||null;
 }
 function work(task){
  if(busy||!card.isConnected)return;
  busy=true;for(const x of card.querySelectorAll('button,input,select'))x.disabled=true;
  let failure=null;
  return Promise.resolve().then(task).catch(e=>{failure=e})
   .finally(()=>{
    busy=false;
    if(!card.isConnected)return;
    for(const x of card.querySelectorAll('button,input,select'))x.disabled=false;
    render();
    if(failure)status.textContent='Action not confirmed: '+String(failure?.message||failure)+'. Refresh and check the saved state.';
   });
 }
 function render(){
  if(!snapshot||!card.isConnected)return;
  readiness.replaceChildren();consentArea.replaceChildren();versionArea.replaceChildren();jobArea.replaceChildren();
  for(const saved of snapshot.ownerVersions||[]){
   const reviewBox=div('stack');
   versionArea.append(btn('मेरे नंबर की स्क्रिप्ट और आवाज़ जाँचें · '+saved.name,()=>{
    reviewBox.replaceChildren();customBehaviorVoicePanel(snapshot.tenantId,saved,reviewBox,true);
   },true),reviewBox);
  }
  if(snapshot.state!=='ready'){
   status.textContent='Internal test is not configured: '+snapshot.state.replaceAll('_',' ')+'. Check the existing AR3D_SCRIPTED_PILOT tenant, lead and verified number settings.';
   prepare.disabled=true;start.disabled=true;return;
  }
  const r=snapshot.readiness||{},c=snapshot.consent||{},job=currentJob();
  const reasons={
   custom_call_configuration_required:'Custom calling / Sarvam speech configuration is not ready',
   carrier_approval_required:'The approved service caller route or completed internal Plivo test is not ready',
   funding_setup_required:'Provider balances and funded-dispatch settings are not ready',
   settlement_setup_required:'Verified Plivo CDR settlement approval is not ready',
   dispatch_paused:'Emergency dispatch pause is active',
   provider_review_required:'A provider safety review is blocking new calls',
   provider_backoff:'Provider rate-limit backoff is active',
   readiness_unavailable:'Calling readiness could not be verified',
   outside_calling_hours:'The permitted calling window is closed'
  };
  status.textContent='AR3D Internal test device: ••••'+snapshot.numberLast4+' · one call only · maximum 90 seconds';
  readiness.append(node('p',{class:r.carrierReady&&r.callingWindowOpen?'success':'note',
   text:'Provider / funding readiness: '+(r.carrierReady?(r.callingWindowOpen?'Configured and calling window open':'Configured, but calling window closed'):(reasons[r.reason]||String(r.reason||'Not ready').replaceAll('_',' ')))}),
   node('p',{class:r.providerBudgetReady?'muted':'note',text:'Plivo + Sarvam budget estimate: '+(r.providerBudgetReady?'Ready · about '+r.providerRemainingSeconds+' seconds of shared provider budget remain.':'Not ready · '+String(r.providerBudgetReason||'provider balances or budget are unavailable').replaceAll('_',' '))+ ' This uses the last saved balances and reviewed cost estimates, not a live provider balance query.'}),
   node('p',{class:r.providerAccountLiveVerified?'muted':'note',text:r.providerAccountLiveVerified?'Provider account verification is current.':'Plivo account acceptance is not independently verified yet. The one-call test must prove actual submission, signed callback and CDR settlement.'}),
   node('p',{class:r.walletReady?'muted':'note',text:'AR3D Internal wallet: '+(Number.isSafeInteger(r.walletSeconds)?r.walletSeconds:0)+' seconds available · 90 seconds required for this test.'}),
   node('p',{class:r.semanticFundingConfigured?'muted':'note',
    text:r.semanticFundingConfigured?'Separate Sarvam conversation funding is configured · '+r.semanticRequestsRemaining+' daily requests remain.':'Natural replies require the separate Sarvam Conversation API key, approval reference, daily limit, future expiry and at least two daily requests remaining. Configure these Worker secrets before calling.'}),
   node('p',{class:'muted',text:'The approved consent / greeting / question audio remains a reviewed voice asset. Customer turns use the real-time 8 kHz stream; approved FAQ replies can be selected and spoken dynamically. This is not the legacy fixed-question MP3 engine.'}));
  if(r.testReserveMicros)readiness.append(node('p',{class:'muted',text:'Estimated 90-second reservation: Plivo ₹'+(r.testReserveMicros.plivo/1000000).toFixed(4)+' and Sarvam ₹'+(r.testReserveMicros.sarvam/1000000).toFixed(4)+'. Actual charges are reconciled after the call.'}));
  if(c.status==='pending'){
   consentArea.append(node('p',{class:'note',text:'One-time consent evidence is pending review. Approve it below before preparing a call.'}),consentApprove);
  }else if(c.status==='approved'){
   consentArea.append(node('p',{class:'success',text:'One-time internal test consent is approved. It is single-use and expires '+(c.expiresAt?formatIst(c.expiresAt):'according to its recorded expiry')+'.'}));
  }else if(c.status==='blocked'||c.status==='declined'){
   consentArea.append(node('p',{class:'banner err',text:'This number is suppressed, blocked or has declined consent. No test call can be prepared.'}));
  }else if(c.blocked){
   consentArea.append(node('p',{class:'banner err',text:'This internal number is suppressed or blocked. No new consent or call can be created.'}));
  }else if(job){
   consentArea.append(node('p',{class:'note',text:'The current test job already uses its one-time consent claim. Do not submit another claim while this job is unresolved.'}));
  }else{
   consentArea.append(node('label',{class:'row'},[consentCheck,node('span',{text:'I own or control this number and explicitly agree to one AI test call, live speech processing by Sarvam AI, and retention of recognized answers and the call result in AR3D CRM. Raw call audio is not saved by this real-time test. I can decline or end the call at any time.'})]),consentSubmit);
  }
  const priorVersion=version.value;
  const options=(snapshot.versions||[]).map(v=>node('option',{value:v.id,text:v.name+' · '+v.category+' · r'+v.revision+' · real-time'}));
  version.replaceChildren(node('option',{value:'',text:options.length?'Choose an approved live conversational agent':'No approved Live conversational agent available'}),...options);
  version.value=snapshot.versions.some(v=>v.id===priorVersion)?priorVersion:'';
  const selected=snapshot.versions.find(v=>v.id===version.value);
  versionArea.append(lab('Approved real-time Custom AI',version));
  if(selected)versionArea.append(node('p',{class:selected.naturalReady&&selected.fundingReady?'muted':'note',
   text:selected.naturalReady&&selected.fundingReady?'Approved live voice package ready · '+selected.prompts+' reviewed audio prompts · grounded conversational replies enabled.':
    (selected.reason||'This agent is not ready for a natural real-time test.')})); 
  if(!snapshot.versions.length&&!snapshot.ownerVersions?.length)versionArea.append(node('p',{class:'note',text:'Create a Custom AI in the AR3D Internal tenant with Conversational mode, Live voice, structured FAQ recognition, Semantic and Grounded Replies enabled. Obtain independent script review and approve every audio prompt.'}));
  prepare.disabled=busy||!!job||c.status!=='approved'||!r.carrierReady||!r.callingWindowOpen||!r.walletReady||!selected?.naturalReady||!selected?.fundingReady;
  if(job){
   jobArea.append(table(['Internal test job','State','Outcome','Connected','Billed','Verified'],[[job.id,job.state.replaceAll('_',' '),job.result||'—',job.connectedSeconds==null?'—':job.connectedSeconds+' sec',job.billedSeconds==null?'—':job.billedSeconds+' sec',job.verifiedAt?formatIst(job.verifiedAt):'—']]));
   if(job.state==='reviewed'){
    jobArea.append(node('p',{class:'note',text:'One test job is prepared. The next button will authorize exactly this one call.'}));
    start.disabled=busy||!r.carrierReady||!r.callingWindowOpen;
   }else if(job.state==='settled'){
    jobArea.append(node('p',{class:'success',text:'The internal Custom AI test call is settled. Review its answers in Results / CRM.'}));
    start.disabled=true;
   }else{
    const queueActive=['authorized','claiming','funded','claimed','posting','submitted'].includes(job.state);
    jobArea.append(node('p',{class:'note',text:queueActive?'The funded dispatch queue is processing this one internal call ('+job.state.replaceAll('_',' ')+'). Refresh shortly to verify Plivo submission, signed hangup and settlement. Do not click again.':'The test job is '+job.state.replaceAll('_',' ')+'. Refresh to verify provider submission, signed hangup and settlement. Do not redial while its outcome is unresolved.'}));
    start.disabled=true;
   }
  }else if(snapshot.jobs?.length){
   const last=snapshot.jobs[0];
   jobArea.append(table(['Latest internal test outcome','Value'],[
    ['Job',last.id],['State',last.state.replaceAll('_',' ')],['Result',last.result||'—'],
    ['Connected',last.connectedSeconds==null?'—':last.connectedSeconds+' sec'],
    ['Billed',last.billedSeconds==null?'—':last.billedSeconds+' sec'],
    ['Verified',last.verifiedAt?formatIst(last.verifiedAt):'—']
   ]));
   if(last.state==='settled')jobArea.append(node('p',{class:'success',text:'Latest internal test call is settled. Review the saved recognized answers in the AR3D Internal CRM lead record. A new test requires a fresh one-time consent.'}));
   else jobArea.append(node('p',{class:'note',text:'Latest internal test is '+last.state.replaceAll('_',' ')+'. Do not redial until its provider outcome is resolved.'}));
   start.disabled=true;
  }else start.disabled=true;
 }
 async function load(){
  snapshot=await api(endpoint);
  render();
 }
 version.addEventListener('change',()=>render());
 card.append(node('p',{class:'muted',text:'Dedicated test path for the new Custom AI engine. It uses the configured AR3D Internal test lead only, checks purpose-bound consent, the service caller, provider funding, verified settlement, an independently approved Live voice package and a single-use test claim.'}),
  status,readiness,consentArea,versionArea,prepare,jobArea,start,refresh);
 load().catch(e=>{status.textContent='Could not load internal Custom AI readiness: '+e.message});
 return card;
}

`;
