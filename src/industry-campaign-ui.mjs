export const industryCampaignJs=String.raw`

// Separate announcement panel for all four notice templates.
function industryNoticePanel(tenantId,content,{admin=false,editable=false}={}){
 const base='/v1/human/industry-notice-jobs',query='?tenantId='+encodeURIComponent(tenantId);
 const card=div('card',title('Appointment, Finance, Banking & Insurance calls','h3'),
  node('p',{class:'note',text:'Start independently reviewed, consented notices. Private information requires a current authenticated recipient proof and approved data service. General notices never speak private data.'}));
 const body=div('stack'),status=node('p',{class:'muted',role:'status'}),setup=div('stack'),jobs=div('stack'),leads=div('stack'),snapshot=node('select',{class:'field','aria-label':'Reviewed announcement version'});
 const search=input('noticeLeadSearch','search','Find existing CRM contacts'),dnd=input('noticeDndRef','text','DND check reference'),provider=input('noticeProviderRef','text','Carrier authorization reference'),privateRef=input('noticePrivateRef','text','Private speech authorization reference');
 const delivery=node('select',{class:'field','aria-label':'Notice delivery mode'},[node('option',{value:'general',text:'General notice (no private fields)'}),node('option',{value:'verified',text:'Verified customer-specific notice'})]);
 const expiry=input('noticeExpiry','datetime-local','Review expiry');
 let offset=0,seq=0,busy=false,ready=false,privateReady=false,selectedLeads=new Set(),selectedJobs=new Set();
 const work=async fn=>{if(busy)return;busy=true;try{await fn()}catch(e){asError(e)}finally{busy=false}};
 const load=async()=>{
  const stamp=++seq;const data=await api(base+query+'&offset='+offset+'&q='+encodeURIComponent(search.value.trim()));if(stamp!==seq||!card.isConnected)return;
  ready=data.carrierReady;privateReady=data.privateSpeechConfigured;
  status.textContent=(ready?'Calling provider ready':'Calling setup required')+' · '+(data.carrierApprovalConfigured?'Carrier authorization configured':'Carrier authorization required')+' · '+(privateReady?'Private notice connectors configured (unverified)':'Private notice setup required')+' · '+(data.callingWindowOpen?'Calling hours open':'Calling hours closed');
  if(admin){
   const c=data.connectors||{},items=[
    ['Approved business record service',c.recordBindingPresent],
    ['Independent recipient identity service',c.identityBindingPresent],
    ['Distinct trusted service bindings',c.independentBindings],
    ['Tenant-scoped signing keys',c.tenantKeysConfigured],
    ['Carrier authorization',data.carrierApprovalConfigured],
    ['Private speech authorization',data.privateApprovalConfigured]
   ];
   setup.replaceChildren(title('Private customer data readiness','h4'),...items.map(([label,ok])=>node('p',{class:'muted',text:label+' — '+(ok?'configured (not live-verified)':'setup required')})),
    node('p',{class:'note',text:'Configuration alone does not prove current recipient identity, data accuracy or call authorization. These are verified independently on each consented notice. Do not enter private balances or identifiers in public AI scripts.'}));
  }
  const prior=snapshot.value;
  snapshot.replaceChildren(node('option',{value:'',text:'Choose reviewed announcement snapshot'}),...(data.snapshots||[]).map(x=>node('option',{value:x.id,text:x.templateId+' · '+x.digest.slice(0,10)})));
  if((data.snapshots||[]).some(x=>x.id===prior))snapshot.value=prior;
  selectedLeads=new Set();selectedJobs=new Set();leads.replaceChildren();jobs.replaceChildren(title('Reviewed announcement jobs','h4'));
  for(const l of data.leads||[]){const check=node('input',{type:'checkbox'});check.addEventListener('change',()=>check.checked?selectedLeads.add(l.id):selectedLeads.delete(l.id));leads.append(node('label',{class:'row'},[check,node('span',{text:(l.name||'CRM contact')+' · ••••'+l.last4})]));}
  const picks=[];
  for(const j of data.jobs||[]){
   const row=div('card',node('p',{text:j.templateId+' · ••••'+j.destinationLast4+' · '+j.state.replaceAll('_',' ')}),node('p',{class:'muted',text:j.deliveryMode+' · '+(j.result||'No final result')+(j.chargedSeconds==null?'':' · billed '+j.chargedSeconds+' sec')}));
   if((admin||editable)&&j.state==='reviewed'&&!j.revoked&&j.reviewExpiresAt>Date.now()+115000&&(j.deliveryMode==='general'||privateReady)){
    const pick=node('input',{type:'checkbox'});pick.addEventListener('change',()=>pick.checked?selectedJobs.add(j.id):selectedJobs.delete(j.id));picks.push({pick,id:j.id});row.append(node('label',{class:'row'},[pick,node('span',{text:'Select for calling'})]));
   }
   if((admin||editable)&&!j.revoked&&['reviewed','authorized','claiming','funded','claimed','posting','submitted','unknown'].includes(j.state))row.append(btn('Revoke future notice delivery',()=>work(async()=>{if(!confirm('Revoke this notice authorization? Already placed calls may still incur charges.'))return;await api(base,'POST',{tenantId,action:'revoke',jobId:j.id});await load()}),true));
   jobs.append(row);
  }
  if(admin||editable){
   const start=btn('Start selected announcements',()=>work(async()=>{
    if(!ready||!selectedJobs.size)throw Error('Select reviewed jobs with ready provider setup.');
    if(!confirm('Authorize '+selectedJobs.size+' real outbound notices? Up to '+(selectedJobs.size*data.maxSeconds/60)+' wallet minutes may be reserved. Completion depends on capacity and the review window.'))return;
    const result=await api(base,'POST',{tenantId,action:'start',jobIds:[...selectedJobs],confirmDialing:true});notice(result.authorized+' notices queued.');await load();
   }));
   start.disabled=!ready||!picks.length;
   jobs.append(div('formrow',btn('Select eligible page',()=>{for(const x of picks){x.pick.checked=true;selectedJobs.add(x.id)}},true),btn('Clear selection',()=>{for(const x of picks)x.pick.checked=false;selectedJobs.clear()},true),start));
  }
  const prev=btn('Previous',()=>work(async()=>{offset=Math.max(0,offset-50);await load()}),true),next=btn('Next',()=>work(async()=>{offset+=50;await load()}),true);prev.disabled=offset===0;next.disabled=!data.hasMore;jobs.append(div('formrow',prev,next));
 };
 if(admin){
  for(const field of [consent,dnd,provider,privateRef])field.maxLength=160;search.maxLength=80;
  const date=new Date(Date.now()+86400000);expiry.value=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
  const review=btn('Review selected recipients',()=>work(async()=>{
   if(!snapshot.value||!selectedLeads.size||!dnd.value.trim()||provider.value.trim().length<10)throw Error('Select a snapshot, recipients with approved first-party consent claims, and current DND/provider references.');
   if(delivery.value==='verified'&&!privateReady)throw Error('Private notice connectors and approval required.');
   const time=Date.parse(expiry.value);if(!Number.isFinite(time))throw Error('Enter review expiry.');
   if(!confirm('Confirm the exact recipients have current purpose-specific consent, DND clearance and provider authorization. This only reviews jobs, not starts calls.'))return;
   const r=await api(base,'POST',{tenantId,action:'review',snapshotId:snapshot.value,leadIds:[...selectedLeads],dndReference:dnd.value.trim(),providerReference:provider.value.trim(),privateSpeechReference:delivery.value==='verified'?privateRef.value.trim():null,deliveryMode:delivery.value,reviewExpiresAt:time,confirmReviewedRecipients:true});notice(r.reviewed+' recipients reviewed.');offset=0;await load();
  }));
  body.append(lab('Reviewed announcement version',snapshot),lab('Delivery mode',delivery),lab('Find eligible contacts',search),btn('Search contacts',()=>work(load),true),leads,node('p',{class:'muted',text:'Consent references are sourced from each recipient’s approved first-party claim for the notice purpose. Review the claims before selecting recipients.'}),lab('DND evidence',dnd),lab('Provider authorization',provider),lab('Private speech authorization (verified mode only)',privateRef),lab('Review expires',expiry),review);
 }
 body.append(status,setup,jobs,btn('Refresh announcements',()=>work(load),true));body.hidden=true;
 card.append(btn('Open announcement calling',()=>work(async()=>{body.hidden=false;await load()}),true),body);content.append(card);
}

// School preparation and separately authorized production dispatch.
function industryCampaignPanel(tenantId,content,{admin=false,editable=false}={}){
 behaviorCallJobsPanel(tenantId,content,{admin,editable});
 industryNoticePanel(tenantId,content,{admin,editable});
 const card=div('card',title('School production campaigns','h3'),
  node('p',{class:'note',text:'Select a reviewed frozen School agent, add existing CRM contacts, and review each guardian’s permission for School Admission. These records do not start calls or reserve credits.'}));
 content.append(card);
 const area=div('stack'),status=node('p',{class:'muted',role:'status'}),campaign=node('select',{class:'field','aria-label':'Industry campaign'});
 const launch=node('select',{class:'field','aria-label':'Reviewed frozen School agent'}),name=input('industryCampaignName','text','Campaign name');name.maxLength=80;
 const body=div('stack'),chooseBox=div('stack'),list=div('stack'),queueBox=div('stack'),search=input('industryLeadSearch','search','Search name or mobile');search.maxLength=80;
 let campaigns=[],offset=0,recipientOffset=0,leadOffset=0,seq=0,leadSeq=0,loading=false;
 const base='/v1/human/industry-campaigns',query='?tenantId='+encodeURIComponent(tenantId);
 const callPath=()=>base+'/'+encodeURIComponent(campaign.value);
 function active(id,stamp){return card.isConnected&&campaign.value===id&&stamp===seq}
 async function loadRecipients(){
  const id=campaign.value,stamp=++seq;
  list.replaceChildren();chooseBox.replaceChildren();queueBox.replaceChildren();
  if(!id)return;
  const r=await api(callPath()+'/recipients'+query+'&offset='+recipientOffset);
  if(!active(id,stamp))return;
  const archived=!!r.campaign.archivedAt;
  list.append(title('Campaign recipients','h3'),
   node('p',{class:'muted',text:archived?'Campaign archived.':'Recipient review is not live calling approval.'}));
  for(const x of r.recipients){
   const item=div('card',node('p',{text:(x.name||'CRM contact')+' · ••••'+x.destinationLast4}),
    node('p',{class:'muted',text:x.status.replaceAll('_',' ')+' · review v'+x.revision+(x.expiresAt?' · expires '+new Date(x.expiresAt).toLocaleString():'')}));
   if(!archived&&(admin||editable)){
    const reason=node('textarea',{class:'field',rows:2,maxlength:160,'aria-label':'Revocation reason'});
    if(x.revision>0&&x.status!=='revoked'){
     const revoke=btn('Revoke recipient permission',async()=>{
      if(!active(id,stamp)||reason.value.trim().length<4)return asError(Error('Enter a revocation reason.'));
      revoke.disabled=true;
      try{await api(base+'/'+encodeURIComponent(id)+'/review','POST',{tenantId,leadId:x.leadId,baseRevision:x.revision,decision:'revoked',reason:reason.value.trim()});if(active(id,stamp))await loadRecipients()}
      catch(e){asError(e)}finally{revoke.disabled=false}
     },true);
     item.append(lab('Reason for revocation',reason),revoke);
    }
    if(admin&&!['suppressed_or_missing','unsupported_destination'].includes(x.status)){
     const dnd=input('industryDnd-'+x.leadId,'text','DND clearance reference');dnd.maxLength=160;
     const expiry=input('industryExpiry-'+x.leadId,'datetime-local','Permission expires');
     const ack=node('input',{type:'checkbox'});
     const review=btn('Record School recipient clearance',async()=>{
      if(!active(id,stamp))return;
      const expiryMs=new Date(expiry.value).getTime();
      if(!ack.checked||dnd.value.trim().length<4||!Number.isFinite(expiryMs))
       return asError(Error('Approve the guardian’s first-party School Admission consent claim, review DND evidence, and enter expiry.'));
      review.disabled=true;
      try{
       await api(base+'/'+encodeURIComponent(id)+'/review','POST',{tenantId,leadId:x.leadId,baseRevision:x.revision,decision:'cleared',
        dndReference:dnd.value.trim(),expiresAt:new Date(expiryMs).toISOString(),
        reviewTarget:x.reviewTarget,acknowledgeGuardianAndPurpose:true});
       if(active(id,stamp))await loadRecipients();
      }catch(e){asError(e)}finally{review.disabled=false}
     });
     item.append(node('p',{class:'muted',text:'Consent is taken automatically from the approved School Admission claim for this guardian.'}),lab('DND evidence reference',dnd),lab('Expires at',expiry),
      node('label',{class:'row'},[ack,'I verified guardian permission for this School purpose, exact recipient, and DND clearance.']),review);
    }
   }
   list.append(item);
  }
  let jobOffset=0,queueLoading=false;
  const loadJobs=async()=>{
   if(!active(id,stamp)||queueLoading)return;
   queueLoading=true;showQueue.disabled=true;
   try{
    const baseQueue='/v1/human/industry-queue/'+encodeURIComponent(id),out=await api(baseQueue+query+'&offset='+jobOffset);
    if(!active(id,stamp))return;
    const controls=div('stack'),eligible=r.recipients.filter(x=>x.status==='review_current'&&!x.preparationBlocked&&!out.jobs.some(j=>j.leadId===x.leadId&&(j.state==='prepared'||j.reviewRevision===x.revision)));
    const readiness=out.dispatchReadiness;
    const blockerText={school_dispatch_operator_disabled:'School dispatch was explicitly switched off by an operator.',school_funding_approval_required:'School funding approval is required.',school_voice_approval_required:'School voice approval is required.',campaign_approval_required:'Existing campaign calling approval is required.',sarvam_disclosure_approval_required:'Approved Sarvam disclosure is required.',plivo_sarvam_acceptance_required:'Existing Plivo/Sarvam acceptance evidence or configuration is missing.',shared_provider_funding_required:'Sync provider balances or check shared funding settings.',automatic_cdr_settlement_required:'Automatic CDR settlement approval is required.',emergency_pause_active:'The shared emergency calling pause is active.',provider_fault_review_required:'Review the provider fault in Super Admin.',readiness_check_unavailable:'Readiness check is temporarily unavailable.',active_company_required:'The company must be active.',campaign_archived:'This campaign is archived.',approved_audio_required:'Approve the School audio pack first.'};
    const readinessText=readiness?.ready?'Calling controls available. Only explicitly authorized reviewed jobs can enter the funded scheduler.':'Calling controls require the following setup: '+(readiness?.blockers||[]).map(x=>blockerText[x]||x.replaceAll('_',' ')).join(' ');
    queueBox.replaceChildren(title('Prepared calling jobs','h3'),node('p',{class:'note',text:readinessText}),
     node('p',{class:'muted',text:readiness?.callingWindowOpen?'Calling window open.':'Calling window closed; no calls are placed outside approved hours.'}),
     node('p',{class:'muted',text:out.manifestSha256?'Approved audio manifest recorded · '+out.manifestSha256.slice(0,12):'Approved audio pack is required before preparing jobs.'}),controls);
    const releaseSelection=new Set(),releasePicks=[];
    const canRelease=(admin||editable)&&out.dispatchEnabled&&out.tenantActive&&!archived;
    for(const j of out.jobs){
     const x=r.recipients.find(x=>x.leadId===j.leadId);
     const line=div('card',node('p',{text:(x?.name||'CRM contact '+j.leadId.slice(0,8))+' · '+j.state+(j.terminalState==='settled'?' · settled / capacity released':j.terminalState==='not_submitted'?' · not submitted / unused reserve released':j.state==='prepared'&&!j.current?' · stale / not eligible':'')+' · review v'+j.reviewRevision+' · funding admission '+j.admissionState.replaceAll('_',' ')+' · dispatch '+(j.dispatchState||'not_authorized').replaceAll('_',' ')}));
     if(canRelease&&j.current&&j.dispatchState==='not_authorized'&&['not_released','released','funded'].includes(j.admissionState)){
      const pick=node('input',{type:'checkbox','aria-label':'Select reviewed job for explicit dispatch authorization'});
      pick.addEventListener('change',()=>{if(pick.checked)releaseSelection.add(j.id);else releaseSelection.delete(j.id)});
      releasePicks.push({id:j.id,pick,job:j});
      line.append(lab('Select for dispatch authorization',pick));
     }
     if(j.terminalState==='settled'){
      line.append(node('p',{text:'Connected '+(j.connectedSeconds??0)+'s · charged '+(j.chargedSeconds??0)+'s'}));
      const resultBox=div('stack'),showResult=btn('View School call result',async()=>{
       showResult.disabled=true;try{const x=await api('/v1/human/industry-results/'+encodeURIComponent(j.id)+query);if(!active(id,stamp))return;
        resultBox.replaceChildren(node('p',{text:'Result: '+x.status.replaceAll('_',' ')}),...x.answers.map(a=>node('p',{text:a.question+' — '+a.answer})));}catch(e){asError(e)}finally{showResult.disabled=false}
      },true);line.append(showResult,resultBox);
     }
     if(admin&&j.state==='prepared'&&j.current&&j.admissionState==='not_released'&&(!j.dispatchState||j.dispatchState==='not_authorized')){
      const reference=input('industryAdmission-'+j.id,'text','Reviewed funding authorization reference');reference.maxLength=160;
      const duration=node('select',{class:'field','aria-label':'Maximum call duration'},[90,120,150,180].map(n=>node('option',{value:String(n),text:String(n)+' seconds'})));duration.value='180';
      const expiry=input('industryAdmissionExpiry-'+j.id,'datetime-local','Funding admission expires');
      const authorize=btn('Authorize funding admission (no calls)',async()=>{
       if(!active(id,stamp)||reference.value.trim().length<10||!expiry.value)return asError(Error('Enter reviewed funding reference and expiry.'));
       if(!confirm('Authorize only a future bounded funding reservation for this exact reviewed job. This does not start a call or grant permission to dial.'))return;
       authorize.disabled=true;try{await api('/v1/human/industry-admission/'+encodeURIComponent(j.id),'POST',{tenantId,jobId:j.id,manifestSha256:out.manifestSha256,maxSeconds:Number(duration.value),expiresAt:new Date(expiry.value).toISOString(),approvalReference:reference.value.trim(),acknowledgeFundingOnly:true});if(active(id,stamp))await loadRecipients()}catch(e){asError(e)}finally{authorize.disabled=false}
      },true);
      line.append(lab('Funding review reference',reference),lab('Maximum call duration',duration),lab('Admission expiry (within one hour)',expiry),authorize);
     }
     if((admin||editable)&&j.state==='prepared'&&!['claiming','funded','unknown'].includes(j.admissionState)){
      const why=input('industryCancel-'+j.id,'text','Reason for cancelling prepared job');why.maxLength=160;
      const cancel=btn('Cancel prepared job',async()=>{
       if(!active(id,stamp)||why.value.trim().length<4)return asError(Error('Enter a cancellation reason.'));
       cancel.disabled=true;try{await api(baseQueue+'/cancel','POST',{tenantId,jobId:j.id,reason:why.value.trim()});if(active(id,stamp))await loadRecipients()}catch(e){asError(e)}finally{cancel.disabled=false}
      },true);
      line.append(lab('Cancellation reason',why),cancel);
     }
     controls.append(line);
    }
    if(canRelease){
     const selectAll=btn('Select all eligible jobs on this page',()=>{for(const x of releasePicks){x.pick.checked=true;releaseSelection.add(x.id)}},true);
     selectAll.disabled=!releasePicks.length;
     const clearSelection=btn('Clear selected jobs',()=>{for(const x of releasePicks)x.pick.checked=false;releaseSelection.clear()},true);
     const ref=input('industryDispatchReference','text','Explicit reviewed calling approval');ref.maxLength=160;
     if(!admin)ref.value='Client Admin confirmed reviewed School calling batch';
     const seconds=node('select',{class:'field','aria-label':'Maximum call duration'},[90,120,150,180].map(n=>node('option',{value:String(n),text:String(n)+' seconds'})));seconds.value='180';
     const expiry=input('industryDispatchExpiry','datetime-local','Dispatch authorization expires');
     const limit=Math.min(Date.now()+55*60000,...releasePicks.map(x=>Math.min(Date.parse(x.job.expiresAt),x.job.admissionExpiresAt?Date.parse(x.job.admissionExpiresAt):Infinity)));
     if(Number.isFinite(limit)&&limit>Date.now()+205000){
      const local=new Date(limit);expiry.value=new Date(limit-local.getTimezoneOffset()*60000).toISOString().slice(0,16);
     }
     const release=btn(admin?'Authorize selected School calls':'Start selected School calls',async()=>{
      if(!active(id,stamp)||!releaseSelection.size||ref.value.trim().length<10||!expiry.value)return asError(Error('Select reviewed jobs and enter the explicit calling approval and expiry.'));
      const maxMinutes=releaseSelection.size*Number(seconds.value)/60;
      if(!confirm('Authorize real outbound calls to '+releaseSelection.size+' reviewed recipients? Up to '+maxMinutes+' client wallet minutes may be reserved over the batch, subject to available balance and shared provider limits. Calls are queued within the approved time window; not every job is guaranteed to run before expiry. Continue?'))return;
      release.disabled=true;try{
       const response=await api('/v1/human/industry-dispatch-release','POST',{tenantId,campaignId:id,jobIds:[...releaseSelection],manifestSha256:out.manifestSha256,maxSeconds:Number(seconds.value),expiresAt:new Date(expiry.value).toISOString(),approvalReference:ref.value.trim(),acknowledgeDialing:true});
       notice(response.authorized+' reviewed jobs queued for calling. The scheduler rechecks consent, audio, permissions, capacity and wallet before each call.');
       if(active(id,stamp))await loadRecipients();
      }catch(e){asError(e)}finally{release.disabled=false}
     });
     release.disabled=!readiness?.ready||!releasePicks.length;
     controls.append(node('p',{class:'note',text:admin?'Authorize the exact reviewed batch.':'Start calls from this client dashboard using your company wallet. Super Admin configuration/audio and recipient clearance reviews remain required; no separate batch funding approval is necessary.'}),div('formrow',selectAll,clearSelection),lab('Calling approval reference',ref),lab('Maximum duration (must match any existing funding approval)',seconds),lab('Dispatch expiry (within one hour)',expiry),release);
    }
    const previousJobs=btn('Previous prepared jobs',()=>{if(!queueLoading){jobOffset=Math.max(0,jobOffset-50);loadJobs().catch(asError)}},true);
    const nextJobs=btn('Next prepared jobs',()=>{if(!queueLoading){jobOffset+=50;loadJobs().catch(asError)}},true);
    previousJobs.disabled=jobOffset===0;nextJobs.disabled=!out.hasMore;
    controls.append(node('p',{class:'muted',text:'Showing '+out.jobs.length+' job(s) · page '+(Math.floor(jobOffset/50)+1)+'. Current status means local evidence and recorded audio approval, not fresh R2 byte verification.'}),div('formrow',previousJobs,nextJobs));
    if(editable&&!admin&&!archived&&out.tenantActive&&out.manifestSha256&&eligible.length){
     const selected=new Map();
     for(const x of eligible){
      const check=node('input',{type:'checkbox'});check.addEventListener('change',()=>check.checked?selected.set(x.leadId,{leadId:x.leadId,reviewRevision:x.revision}):selected.delete(x.leadId));
      controls.append(node('label',{class:'row'},[check,'Prepare '+(x.name||'CRM contact')+' · ••••'+x.destinationLast4]));
     }
     const prepare=btn('Prepare selected calling jobs (no calls)',async()=>{
      if(!active(id,stamp)||!selected.size)return asError(Error('Select at least one currently reviewed recipient.'));
      if(!confirm('Prepare these exact reviewed recipients and audio version? No calls or credit reservation will occur.'))return;
      prepare.disabled=true;
      try{const response=await api(baseQueue+'/prepare','POST',{tenantId,manifestSha256:out.manifestSha256,recipients:[...selected.values()],acknowledgePreparationOnly:true});notice(response.prepared+' jobs prepared. No calls started.');if(active(id,stamp))await loadRecipients()}catch(e){asError(e)}finally{prepare.disabled=false}
     },true);
     controls.append(prepare);
    }
   }catch(e){asError(e)}finally{queueLoading=false;showQueue.disabled=false}
  };
  const showQueue=btn('Load prepared calling jobs',loadJobs,true);
  list.append(showQueue);
  if(!r.recipients.length)list.append(node('p',{class:'muted',text:'No recipients added.'}));
  const prev=btn('Previous recipients',()=>{recipientOffset=Math.max(0,recipientOffset-50);loadRecipients().catch(asError)},true),next=btn('Next recipients',()=>{recipientOffset+=50;loadRecipients().catch(asError)},true);
  prev.disabled=recipientOffset===0;next.disabled=!r.hasMore;list.append(div('formrow',prev,next));
  if(editable&&!admin&&!archived){
   chooseBox.append(title('Add existing CRM contacts','h3'),div('formrow',lab('Search contacts',search),btn('Find contacts',()=>{leadOffset=0;loadAvailable().catch(asError)},true)),div('stack'));
   await loadAvailable();
  }
 }
 async function loadAvailable(){
  const id=campaign.value,stamp=seq,request=++leadSeq,container=chooseBox.lastElementChild;
  if(!id||!container)return;
  const r=await api(callPath()+'/available-leads'+query+'&offset='+leadOffset+'&q='+encodeURIComponent(search.value.trim()));
  if(!active(id,stamp)||request!==leadSeq||chooseBox.lastElementChild!==container)return;
  const selected=new Set();
  const rows=r.leads.map(x=>{
   const check=node('input',{type:'checkbox'});check.addEventListener('change',()=>check.checked?selected.add(x.id):selected.delete(x.id));
   return node('label',{class:'row'},[check,(x.name||'CRM contact')+' · ••••'+x.destinationLast4]);
  });
  const add=btn('Add selected contacts',async()=>{
   if(!active(id,stamp)||!selected.size)return asError(Error('Select at least one CRM contact.'));
   add.disabled=true;
   try{await api(base+'/'+encodeURIComponent(id)+'/recipients','POST',{tenantId,leadIds:[...selected]});if(active(id,stamp)){leadOffset=0;recipientOffset=0;await loadCampaigns(id)}}
   catch(e){asError(e)}finally{add.disabled=false}
  });
  const prev=btn('Previous contacts',()=>{leadOffset=Math.max(0,leadOffset-50);loadAvailable().catch(asError)},true),next=btn('Next contacts',()=>{leadOffset+=50;loadAvailable().catch(asError)},true);
  prev.disabled=leadOffset===0;next.disabled=!r.hasMore;
  container.replaceChildren(...rows,...(!rows.length?[node('p',{class:'muted',text:'No available contacts on this page.'})]:[]),div('formrow',prev,next,add));
 }
 async function loadCampaigns(wanted=campaign.value){
  const stamp=++seq;
  const r=await api(base+query+'&offset='+offset);
  if(!card.isConnected||stamp!==seq)return;
  campaigns=r.campaigns;
  campaign.replaceChildren(node('option',{value:'',text:'Choose a campaign'}),...campaigns.map(c=>node('option',{value:c.id,text:c.name+' · '+c.recipientCount+' contacts'+(c.archivedAt?' · archived':'')})));
  campaign.value=campaigns.some(c=>c.id===wanted)?wanted:campaigns[0]?.id||'';
  status.textContent=campaigns.length+' campaign(s) on this page. Calling remains disabled.';
  previous.disabled=offset===0;following.disabled=!r.hasMore;
  archive.disabled=admin||!editable||!campaign.value||!!campaigns.find(c=>c.id===campaign.value)?.archivedAt;
  await loadRecipients();
 }
 const previous=btn('Previous campaigns',()=>{offset=Math.max(0,offset-50);recipientOffset=0;leadOffset=0;loadCampaigns('').catch(asError)},true);
 const following=btn('Next campaigns',()=>{offset+=50;recipientOffset=0;leadOffset=0;loadCampaigns('').catch(asError)},true);
 const archive=btn('Archive selected campaign',async()=>{
  const id=campaign.value;if(!id||!confirm('Archive this campaign and invalidate its recipient readiness?'))return;
  archive.disabled=true;
  try{await api(base+'/'+encodeURIComponent(id)+'/archive','POST',{tenantId,confirm:true});await loadCampaigns(id)}catch(e){asError(e)}finally{archive.disabled=!!campaigns.find(c=>c.id===campaign.value)?.archivedAt}
 },true);
 archive.disabled=true;
 campaign.addEventListener('change',()=>{recipientOffset=0;leadOffset=0;archive.disabled=admin||!editable||!campaign.value||!!campaigns.find(c=>c.id===campaign.value)?.archivedAt;loadRecipients().catch(asError)});
 const create=btn('Create School campaign',async()=>{
  if(!launch.value||!name.value.trim())return asError(Error('Choose a reviewed School agent and enter a campaign name.'));
  create.disabled=true;
  try{const out=await api(base,'POST',{tenantId,launchRequestId:launch.value,name:name.value.trim()});name.value='';offset=0;recipientOffset=0;leadOffset=0;await loadCampaigns(out.id)}catch(e){asError(e)}finally{create.disabled=false}
 });
 const open=btn('Open industry campaigns',async()=>{
  if(loading)return;loading=true;open.disabled=true;
  try{
   if(editable&&!admin){
    const r=await api('/v1/human/industry-launch-requests'+query);
    launch.replaceChildren(node('option',{value:'',text:'Choose a reviewed version'}),...r.requests.filter(x=>x.state==='configuration_reviewed').map(x=>node('option',{value:x.id,text:'School · '+x.digest.slice(0,12)+' · '+new Date(x.requestedAt).toLocaleDateString()})));
    create.disabled=!r.requests.some(x=>x.state==='configuration_reviewed');
   }
   body.hidden=false;await loadCampaigns();
  }catch(e){asError(e)}finally{loading=false;open.disabled=false}
 },true);
 body.hidden=true;
 if(editable&&!admin)body.append(div('formrow',lab('Reviewed School agent',launch),lab('Campaign name',name),create));
 body.append(lab('Campaign',campaign),div('formrow',previous,following,editable&&!admin?archive:null),status,list,queueBox,chooseBox);
 card.append(open,body);
}
`;
