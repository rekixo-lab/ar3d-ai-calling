export const externalCrmJs=String.raw`// Tenant-controlled external CRM connector settings. Secrets are never re-read into the UI.
function externalCrmConnectorPanel(tenantId,content,role){
 const editable=role==='client_admin'||role==='super_admin';
 const card=div('card',title('External CRM synchronization','h3'),
  node('p',{class:'note',text:'Connect HubSpot or Salesforce using an encrypted server-side access token. Only the CRM fields you select are synchronized. Call recordings, transcripts, consent evidence and private financial records are never exported.'}));
 const status=node('p',{class:'muted',role:'status',text:'Checking external CRM connection…'}),summary=div('stack');
 const provider=node('select',{class:'field','aria-label':'External CRM provider'},[
  node('option',{value:'hubspot',text:'HubSpot'}),
  node('option',{value:'salesforce',text:'Salesforce'})
 ]);
 const token=input('externalCrmAccessToken','password','CRM private app / access token');
 token.autocomplete='new-password';
 const instance=input('externalCrmInstanceUrl','url','https://your-domain.my.salesforce.com');
 const instanceLabel=lab('Salesforce instance URL',instance);
 const fieldChoices=[
  ['name','Customer name',true],['mobile','Mobile number',false],
  ['interestStatus','Lead interest status',true],['consentStatus','Consent status',true],
  ['dndStatus','DND status',true],['preferredLocation','Preferred location',false],
  ['budgetMinInr','Minimum budget (INR)',false],['budgetMaxInr','Maximum budget (INR)',false]
 ];
 const checks=new Map();
 const fieldBox=div('stack');
 for(const [key,label,checked] of fieldChoices){
  const control=node('input',{type:'checkbox','aria-label':label});control.checked=checked;checks.set(key,control);
  fieldBox.append(node('label',{class:'row'},[control,node('span',{text:label})]));
 }
 const providerHelp=node('p',{class:'muted',text:'HubSpot requires a unique contact property ar3d_lead_id, an ar3d_erased property and the selected custom fields. Salesforce requires unique External ID Contact field AR3D_Lead_Id__c, AR3D_Erased__c and the selected custom fields.'});
 const configure=btn('Save encrypted CRM connection',async()=>{
  configure.disabled=true;
  try{
   const fields=[...checks].filter(([,c])=>c.checked).map(([k])=>k);
   const result=await api('/v1/human/crm-connectors','POST',{
    tenantId,action:'configure',provider:provider.value,accessToken:token.value,fields,
    instanceUrl:provider.value==='salesforce'?instance.value:'',confirmDataTransfer:true
   });
   token.value='';status.textContent='Credentials encrypted and saved. Run the provider schema test before enabling sync.';
   await refresh();
  }catch(e){asError(e)}
  finally{configure.disabled=false}
 },true);
 const test=btn('Test CRM connection',async()=>{
  test.disabled=true;
  try{const result=await api('/v1/human/crm-connectors','POST',{tenantId,action:'test'});status.textContent=result.tested?'Provider authentication and unique external-ID schema verified.':'CRM test did not complete';await refresh()}
  catch(e){asError(e);await refresh().catch(asError)}
  finally{test.disabled=false}
 },true);
 const enable=btn('Enable automatic CRM sync',async()=>{
  if(!confirm('Enable outbound synchronization of the selected customer fields to this external CRM?'))return;
  enable.disabled=true;
  try{await api('/v1/human/crm-connectors','POST',{tenantId,action:'enable',confirmDataTransfer:true});notice('External CRM synchronization enabled.');await refresh()}
  catch(e){asError(e)}
  finally{enable.disabled=false}
 },true);
 const disable=btn('Pause CRM synchronization',async()=>{
  if(!confirm('Pause all future external CRM synchronization for this client?'))return;
  disable.disabled=true;
  try{await api('/v1/human/crm-connectors','POST',{tenantId,action:'disable'});notice('External CRM synchronization paused.');await refresh()}
  catch(e){asError(e)}
  finally{disable.disabled=false}
 },true);
 const backfill=btn('Queue up to 50 existing customers',async()=>{
  if(!confirm('Queue up to 50 existing CRM contacts for transfer using the selected fields? No calls will be made.'))return;
  backfill.disabled=true;
  try{const result=await api('/v1/human/crm-connectors','POST',{tenantId,action:'backfill',confirmDataTransfer:true,limit:50});status.textContent=result.queued+' existing customer record(s) queued for external sync.';await refresh()}
  catch(e){asError(e)}
  finally{backfill.disabled=false}
 },true);
 const recoverErasure=btn('Recover pending CRM erasure cleanup',async()=>{
  if(!confirm('Queue up to 50 previously exported erased-contact tombstones for cleanup in this connected CRM? No live contact details will be exported.'))return;
  recoverErasure.disabled=true;
  try{const result=await api('/v1/human/crm-connectors','POST',{tenantId,action:'recover-erasure',confirmCleanup:true});await refresh();status.textContent=result.queued+' erasure cleanup record(s) queued.'}
  catch(e){asError(e)}
  finally{recoverErasure.disabled=false}
 },true);
 async function refresh(){
  const result=await api('/v1/human/crm-connectors?'+new URLSearchParams({tenantId}));
  const c=result.connector;
  summary.replaceChildren();
  if(!c){
   test.hidden=true;enable.hidden=true;disable.hidden=true;backfill.hidden=true;recoverErasure.hidden=true;
   status.textContent='No external CRM connector configured.';
   summary.append(node('p',{class:'muted',text:'Configure a provider below. Sync remains off until a successful schema test and explicit enable action.'}));
  }else{
   status.textContent=c.provider+' · '+c.state+' · schema test: '+c.testState;
   summary.append(node('p',{class:'muted',text:'Last provider test: '+(c.testedAt||'Not tested')+' · Last successful sync: '+(c.lastSuccessAt||'Not yet synced')}),
    node('p',{class:'muted',text:'Selected fields: '+c.fields.join(', ')}),
    node('p',{class:'muted',text:'Outbox: '+Object.entries(result.outbox||{}).map(([k,v])=>k+' '+v).join(' · ')||'empty'}));
   test.hidden=!editable;enable.hidden=!editable||c.state==='enabled'||c.testState!=='verified';disable.hidden=!editable||c.state!=='enabled';
   backfill.hidden=!editable||c.state!=='enabled';recoverErasure.hidden=!editable||c.state!=='enabled';
  }
  if(!editable){configure.hidden=true;test.hidden=true;enable.hidden=true;disable.hidden=true;backfill.hidden=true;recoverErasure.hidden=true}
 }
 provider.addEventListener('change',()=>{instanceLabel.hidden=provider.value!=='salesforce';providerHelp.textContent=provider.value==='hubspot'?'HubSpot: create a unique contact property ar3d_lead_id, ar3d_erased, and the selected custom properties before testing.':'Salesforce: create unique External ID Contact field AR3D_Lead_Id__c, AR3D_Erased__c and the selected custom fields before testing.'});
 instanceLabel.hidden=true;
 if(!editable){provider.disabled=true;token.disabled=true;instance.disabled=true;for(const c of checks.values())c.disabled=true;configure.hidden=true}
 card.append(summary,status);
 if(editable)card.append(title('Connect an external CRM','h4'),lab('Provider',provider),lab('Access token (stored encrypted)',token),instanceLabel,
  title('Fields allowed for transfer','h4'),node('p',{class:'muted',text:'Lead ID is always sent as the stable external key. Select only the additional fields this client authorizes.'}),fieldBox,providerHelp,
  div('formrow',configure,test,enable,disable,backfill,recoverErasure));
 content.append(card);
 refresh().catch(e=>{status.textContent='External CRM status unavailable.';asError(e)});
}
`;
