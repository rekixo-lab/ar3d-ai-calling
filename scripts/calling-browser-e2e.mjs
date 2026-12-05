// Real app routes + migrated SQLite, synthetic customers, dialing disabled.
import http from 'node:http';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import worker from '../src/index.mjs';
import {newSession,COOKIE,randomSecret} from '../src/human-auth.mjs';
import {sha256hex} from '../src/core.mjs';
import {fixture,tid,lead,cid} from '../tests/helpers/calling-fixture.mjs';
await mkdir('artifacts',{recursive:true});
const f=fixture();
// Explicit test allocation without enabling any calling or provider credentials.
f.c.db.prepare("INSERT INTO tenant_minute_ledger(id,tenant_id,kind,delta_seconds,previous_seconds,balance_seconds,actor,reason,created_at) VALUES('browser-wallet-test',?,'allocation',6000,0,6000,'admin','Synthetic browser credit allocation',?)").run(tid,new Date().toISOString());
f.env.LOGIN_RATE_LIMIT_SECRET='synthetic-browser-test-rate-limit-secret';
const token=await newSession(f.env.CONTROL_DB,'client');
let origin;
const server=http.createServer(async(req,res)=>{
 try{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  // Emulate the Cloudflare-provided client IP on the isolated localhost Worker.
  const headers={...req.headers,'cf-connecting-ip':'192.0.2.17'};
  const request=new Request(origin+req.url,{method:req.method,headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
  const response=await worker.fetch(request,f.env);
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end('{}')}
});
server.listen(0,'127.0.0.1');await once(server,'listening');origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CI?{channel:'chrome'}:{})});
let lastPage;
try{
 for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
 const context=await browser.newContext({viewport});await context.addCookies([{name:COOKIE,value:token,url:origin}]);
 const page=await context.newPage(),errors=[];lastPage=page;page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/app');
 const sidebar=page.locator('#client-sidebar-wallet');
 await sidebar.locator('.sidebar-credit-value').getByText('100m 00s',{exact:true}).waitFor();
 assert.equal(await page.locator('.provider-balances').count(),0);
 await sidebar.getByRole('button',{name:'Refresh balance'}).click();
 await sidebar.locator('.sidebar-credit-value').getByText('100m 00s',{exact:true}).waitFor();
 if(viewport.width===1440){
  // Verify a real ledger change crosses the foreground refresh boundary.
  const add=f.c.db.prepare("INSERT INTO tenant_minute_ledger(id,tenant_id,kind,delta_seconds,previous_seconds,balance_seconds,actor,reason,created_at) VALUES(?,?,?,?,?,?,'admin','Synthetic browser refresh check',?)");
  add.run('browser-live-allocation',tid,'allocation',60,6000,6060,new Date().toISOString());
  await sidebar.locator('.sidebar-credit-value').getByText('101m 00s',{exact:true}).waitFor({timeout:25000});
  assert.equal(await page.locator('.client-summary').getByText('Available minutes',{exact:true}).count(),0);
  await sidebar.getByRole('button',{name:'Wallet',exact:true}).click();
  await page.getByRole('heading',{name:'Calling credit ledger',exact:true}).waitFor();
  await page.getByRole('heading',{name:'Credit purchase requests',exact:true}).waitFor();
  await page.getByRole('button',{name:'Refresh purchase requests',exact:true}).waitFor();
  const topups=page.locator('.credit-topup-panel');
  await topups.getByText('No purchase requests yet.',{exact:true}).waitFor();
  await topups.getByLabel('Requested calling minutes',{exact:true}).fill('250');
  await topups.getByRole('button',{name:'Request calling credit quote',exact:true}).click();
  await topups.getByRole('heading',{name:'Awaiting quote',exact:true}).waitFor();
  const requested=f.c.db.prepare('SELECT state,requested_seconds FROM tenant_credit_topups WHERE tenant_id=?').get(tid);
  assert.equal(requested.state,'requested');assert.equal(requested.requested_seconds,15000);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) n FROM tenant_credit_purchases').get().n,0);
  const answerTopupDialog=dialog=>dialog.type()==='prompt'?dialog.accept('Synthetic browser cancellation'):dialog.accept();
  page.on('dialog',answerTopupDialog);
  await topups.getByRole('button',{name:'Cancel unpaid request',exact:true}).click();
  await topups.getByRole('heading',{name:'Cancelled',exact:true}).waitFor();
  page.off('dialog',answerTopupDialog);
  assert.equal(f.c.db.prepare('SELECT state FROM tenant_credit_topups WHERE tenant_id=?').get(tid).state,'cancelled');
  add.run('browser-live-recovery',tid,'recovery',-60,6060,6000,new Date().toISOString());
  await sidebar.locator('.sidebar-credit-value').getByText('100m 00s',{exact:true}).waitFor({timeout:25000});
  await page.locator('.minute-wallet').first().getByText('100m 00s',{exact:true}).first().waitFor();
 }
 // Multi-industry draft UI: a real authenticated client/editor on the isolated
 // SQLite test database. No provider, CRM mutation, customer communication or dial.
 if(viewport.width===1440){
  const beforeJobs=f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n;
  const beforeCalls=f.r.db.prepare('SELECT COUNT(*) AS n FROM calls').get().n;
  await page.getByRole('link',{name:'My AI Agents',exact:true}).click();
  await page.locator('#agents').getByRole('heading',{name:'My AI Agents',exact:true}).waitFor();
  await page.getByLabel('New AI template').selectOption('school_admission_v1');
  await page.getByRole('button',{name:'Create AI draft',exact:true}).click();
  await page.getByLabel('Agent name',{exact:true}).waitFor();
  await page.getByLabel('Agent name',{exact:true}).fill('Fictional admissions assistant');
  await page.getByLabel('AI Greeting',{exact:true}).fill('Welcome to our synthetic school. Are you interested in admission?');
  await page.getByRole('button',{name:'Preview AI script (no call)'}).click();
  await page.getByRole('heading',{name:'Text preview — no call'}).waitFor();
  await page.getByText('Welcome to our synthetic school. Are you interested in admission?',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Save AI draft',exact:true}).click();
  await page.getByText('Draft saved (revision 2). It is still not published or callable.',{exact:true}).waitFor();
  const record=f.c.db.prepare('SELECT name,status,revision FROM ai_flow_definitions WHERE tenant_id=?').get(tid);
  assert.equal(record?.name,'Fictional admissions assistant');
  assert.equal(record?.status,'draft');assert.equal(record?.revision,2);
  await page.getByLabel('Fictional conversation answers').fill(['Yes','Class 5','Please call me'].join('\n'));
  await page.getByRole('button',{name:'Run fictional conversation (no calls)'}).click();
  await page.getByRole('heading',{name:'Fictional conversation result'}).waitFor();
  await page.getByText('Status: simulated_complete · answers used: 3').waitFor();
  await page.getByRole('button',{name:'Freeze draft for simulation review',exact:true}).click();
  await page.getByText('1 immutable simulation version(s). Snapshots alone cannot make calls; reviewed jobs use the separate production calling panels.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Rehearse frozen version (no calls)',exact:true}).click();
  await page.getByRole('heading',{name:'Frozen fictional rehearsal',exact:true}).waitFor();
  await page.getByText('Simulation only · simulated_complete · Draft r2',{exact:true}).waitFor();
  // Simulate the *next* virtual speech turn from an immutable snapshot.
  // These are text-only would-speak/would-wait instructions, not Plivo commands.
  await page.getByLabel('Fictional conversation answers').fill('');
  await page.getByRole('button',{name:'Preview virtual voice turns (no calls)',exact:true}).click();
  await page.getByRole('heading',{name:'Virtual voice adapter commands (text only)',exact:true}).waitFor();
  await page.getByText('Virtual voice preview: awaiting_fictional_reply · 0 fictional answers · 0 real provider requests',{exact:true}).waitFor();
  await page.getByText('Waiting for fictional reply #1',{exact:true}).waitFor();
  await page.getByLabel('Fictional conversation answers').fill('Yes');
  await page.getByRole('button',{name:'Preview virtual voice turns (no calls)',exact:true}).click();
  await page.getByText('Virtual voice preview: awaiting_fictional_reply · 1 fictional answers · 0 real provider requests',{exact:true}).waitFor();
  await page.getByText('Waiting for fictional reply #2',{exact:true}).waitFor();
  await page.getByLabel('Fictional conversation answers').fill(['Yes','Class 5','Please call me'].join('\n'));
  await page.getByRole('button',{name:'Preview virtual voice turns (no calls)',exact:true}).click();
  await page.getByText('Virtual voice preview: virtual_preview_complete · 3 fictional answers · 0 real provider requests',{exact:true}).waitFor();
  await page.getByText('Virtual preview would end here.',{exact:true}).waitFor();

  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_flow_snapshots').get().n,1);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_flow_preview_reviews').get().n,0);
  await page.getByRole('button',{name:'Request production configuration review',exact:true}).click();
  await page.getByText('Production configuration review: requested. Separate audio and calling authorizations apply.',{exact:true}).waitFor();
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM school_audio_preparations').get().n,0);


  // The actual new panel must load on a credential-free Worker without
  // making calls, allocating wallet credits or claiming a reviewed job.
  const noticeBefore=f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_notice_jobs').get().n;
  const holdsBefore=f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n;
  await page.getByRole('button',{name:'Open custom AI calling',exact:true}).click();
  await page.getByRole('heading',{name:'Reviewed custom calls',exact:true}).waitFor();
  await page.getByText('No reviewed custom call jobs yet.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Start selected custom calls',exact:true}).isDisabled(),true);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_call_jobs').get().n,0);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,holdsBefore);
  await page.getByRole('button',{name:'Open announcement calling',exact:true}).click();
  await page.getByText('Calling setup required · Carrier authorization required · Private notice setup required · Calling hours closed',{exact:true}).waitFor();
  await page.getByRole('heading',{name:'Reviewed announcement jobs',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Start selected announcements',exact:true}).isDisabled(),true);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM industry_notice_jobs').get().n,noticeBefore);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,holdsBefore);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_flow_definitions').get().n,1);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,beforeJobs);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calls').get().n,beforeCalls);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM voice_call_routes').get().n,0);
 }
 // AI Testing uses an authenticated browser preview, never live phone or CRM.
 const aiLeadCount=f.r.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n;
 const aiCallsBefore=f.r.db.prepare('SELECT COUNT(*) AS n FROM calls').get().n;
 if(viewport.width===390){
  await page.goto(origin+'/app#ai-test');
 }else{
  await page.getByRole('link',{name:'Calling',exact:true}).click();
  await page.getByText('Practice with AI',{exact:true}).click();
 }
 await page.getByRole('heading',{name:'7-question AI test (no calls)',exact:true}).waitFor();
 const aiLang=viewport.width===1440?'en':'hi';
 await page.getByLabel('AI test language',{exact:true}).selectOption(aiLang);
 await page.getByRole('button',{name:'Start AI test',exact:true}).click();
 const aiAnswer=page.getByLabel('AI test answer',{exact:true});
 const step=async(answer,index)=>{
  await page.getByText('Question '+(index+1)+' of 7 —',{exact:false}).waitFor();
  await aiAnswer.fill(answer);
  await page.getByRole('button',{name:'Submit test answer',exact:true}).click();
 };
 await step('invalid property response',0);
 await page.getByText(/Please clarify: unclear property type/).waitFor();
 const sample=aiLang==='hi'?
  ['फ्लैट','रायपुर','शंकर नगर','3BHK','35 लाख','हाँ','2027-01-12']:
  ['flat','Raipur','Shankar Nagar','3BHK','35 lakh','yes','2027-01-12'];
 for(let i=0;i<sample.length;i++)await step(sample[i],i);
 await page.getByText('AI test completed — review the recognized answers below.').waitFor();
 await page.getByRole('heading',{name:'Test result',exact:true}).waitFor();
 await page.getByRole('row',{name:/Budget \(INR\) 3500000/}).waitFor();
 await page.getByRole('row',{name:/Visit date 2027-01-12/}).waitFor();
 await page.screenshot({path:'artifacts/ai-testing-'+viewport.width+'.png',fullPage:true});
 assert.ok(await page.getByRole('button',{name:'Submit test answer',exact:true}).isDisabled());
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n,aiLeadCount);
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calls').get().n,aiCallsBefore);
 await page.getByRole('button',{name:'Start AI test',exact:true}).click();
 await aiAnswer.fill(aiLang==='hi'?'कॉल मत करना':'do not call');
 await page.getByRole('button',{name:'Submit test answer',exact:true}).click();
 await page.getByText(/Stop-calling request detected/).waitFor();
 assert.ok(await page.getByRole('button',{name:'Submit test answer',exact:true}).isDisabled());
 // Task 5: explicitly choose a synthetic CRM customer and enable auto-save.
 // The standalone preview above must still have written zero rows.
 const autoId=viewport.width===1440?
  'eeeeeeee-1111-4111-8111-111111111111':'eeeeeeee-2222-4222-8222-222222222222';
 const autoName='AI Auto Test '+viewport.width,atAuto=new Date().toISOString();
 f.r.db.prepare(`INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,requirements_json,created_at,updated_at)
  VALUES(?,?,?,?,'excel',?,?,?)`)
  .run(tid,autoId,autoName,viewport.width===1440?'+919000000087':'+919000000088',
   JSON.stringify({raw:'Do not overwrite Excel notes'}),atAuto,atAuto);
 await page.getByLabel('Search CRM customer').fill(autoName);
 await page.getByRole('button',{name:'Find CRM customer'}).click();
 await page.getByLabel('Select CRM customer').selectOption(autoId);
 await page.getByLabel('Auto-save AI test answers to selected customer CRM').check();
 await page.getByRole('button',{name:'Start AI test',exact:true}).click();
 const visitDay=new Date(Date.now()+10*86400000+330*60000).toISOString().slice(0,10);
 const autoAnswers=aiLang==='hi'?
  ['फ्लैट','रायपुर','शंकर नगर','3BHK','35 लाख','हाँ',visitDay]:
  ['flat','Raipur','Shankar Nagar','3BHK','35 lakh','yes',visitDay];
 for(let i=0;i<autoAnswers.length;i++)await step(autoAnswers[i],i);
 await page.getByRole('status').getByText(/Auto-saved to/).waitFor();
 const saved=f.r.db.prepare('SELECT * FROM leads WHERE tenant_id=? AND id=?').get(tid,autoId);
 assert.equal(saved.budget_max_inr,3500000);
 assert.equal(saved.plot_size_preference,'3BHK');
 assert.equal(saved.consent_status,'unknown');
 assert.equal(saved.dnd_status,'unknown');
 assert.equal(JSON.parse(saved.requirements_json).raw,'Do not overwrite Excel notes');
 assert.equal(JSON.parse(saved.requirements_json).propertySurvey.simulated,true);
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM crm_audit_events WHERE tenant_id=? AND target_id=? AND action=?')
  .get(tid,autoId,'lead.ai_test_auto_saved').n,1);
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calls').get().n,aiCallsBefore);
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM site_visits').get().n,0);
 await page.screenshot({path:'artifacts/ai-auto-crm-'+viewport.width+'.png',fullPage:true});
 await page.getByRole('link',{name:'Calling',exact:true}).click();
 await page.getByRole('heading',{name:'Campaign controls',exact:true}).waitFor();
 await page.getByRole('link',{name:'Company details',exact:true}).click();
 await page.getByRole('heading',{name:'Company information',exact:true}).waitFor();
 await page.getByRole('heading',{name:'Request Changes',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Save company information'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Save new script version'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Publish AI agent for calls'}).count(),0);
 if(viewport.width===1440){
  await page.getByLabel('What should AR3D update?').fill('Please update our fictional Raipur plot price from 12 lakh to 14 lakh.');
  await page.getByRole('button',{name:'Send change request'}).click();
  await page.getByText(/Request sent to AR3D/).waitFor();
 }
 await page.getByText('Please update our fictional Raipur plot price from 12 lakh to 14 lakh.').waitFor();
 await page.getByRole('heading',{name:'Request Changes'}).locator('..').screenshot({path:'artifacts/script-editor-'+viewport.width+'.png'});

 await page.getByRole('link',{name:'Customers / Excel',exact:true}).click();
 await page.getByRole('button',{name:'Download Universal CSV template',exact:true}).waitFor();
 await page.screenshot({path:'artifacts/calling-customers-'+viewport.width+'.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const file=page.locator('input[type=file]');await file.setInputFiles({name:'customers.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Mobile,Lead Source,Consent Declared\r\nFictional buyer,9000000001,Website,Unknown\r\n')});
 await page.getByRole('button',{name:'Validate & Preview',exact:true}).click();await page.getByText(/1 valid rows; 1 existing; /).waitFor();
 await page.getByRole('button',{name:'Save customers only',exact:true}).click();await page.getByText('Import finished: 0 new, 1 duplicates, 0 consent claims pending review, 0 Do Not Call entries blocked. No calls placed.',{exact:true}).waitFor();
 await page.locator('input[type=file]').setInputFiles({name:'campaign.csv',mimeType:'text/csv',
  buffer:Buffer.from('Name,Mobile,Lead Source,Consent Declared\r\nUploaded buyer,9000000005,Website,Unknown\r\n')});
 await page.getByRole('button',{name:'Validate & Preview',exact:true}).click();
 assert.equal(await page.getByLabel('Campaign name for this file').isVisible(),false);
 await page.getByText('Prepare the existing Real Estate property-information campaign',{exact:true}).click();
 await page.getByLabel('Campaign name for this file').fill('Acceptance '+viewport.width);
 await page.getByRole('button',{name:'Import & prepare campaign'}).click();
 await page.getByText(/Campaign prepared with 1 customers from this file/).waitFor();
 const picker=page.getByRole('combobox',{name:'Calling campaign',exact:true});
 const draft=f.r.db.prepare('SELECT id FROM call_campaign_drafts WHERE tenant_id=? AND name=?').get(tid,'Acceptance '+viewport.width);
 await picker.locator('option[value="'+draft.id+'"]').waitFor({state:'attached'});
 assert.equal(await picker.inputValue(),draft.id);
 assert.ok(await page.getByRole('button',{name:'Start calling',exact:true}).isDisabled());
 await page.getByText(/AI calling is being prepared by AR3D/).waitFor();
 const selected=f.r.db.prepare(`SELECT l.id,l.name FROM call_campaign_candidates c JOIN leads l
   ON l.tenant_id=c.tenant_id AND l.id=c.lead_id WHERE c.tenant_id=? AND c.campaign_id=?`).all(tid,draft.id);
 assert.deepEqual(selected.map(x=>x.name),['Uploaded buyer']);
 const run=crypto.randomUUID(),job=crypto.randomUUID(),at=new Date().toISOString();
 f.r.db.prepare("INSERT INTO calling_runs(tenant_id,id,campaign_id,state,created_by,created_at,updated_at) VALUES(?,?,?,'completed','client',?,?)").run(tid,run,draft.id,at,at);
 f.r.db.prepare("INSERT INTO calling_jobs(tenant_id,id,run_id,lead_id,state,provider_status,duration_seconds,created_at,updated_at) VALUES(?,?,?,?,'completed','completed',50,?,?)").run(tid,job,run,selected[0].id,at,at);
 f.r.db.prepare("INSERT INTO scripted_call_results VALUES(?,?,?,?,1,?)").run(tid,job,crypto.randomUUID(),
  JSON.stringify({propertyType:'flat',location:'Raipur',area:'Shankar Nagar',size:'3BHK',budgetInr:3500000,interest:'interested',visitDate:'2027-01-12'}),at);
 await page.getByRole('button',{name:'View customer answers',exact:true}).click();
 assert.equal(await page.getByRole('heading',{name:'Operations & Security Report'}).count(),0);
 await page.getByText('Call activity and diagnostics',{exact:true}).click();
 await page.getByRole('heading',{name:'Operations & Security Report'}).waitFor();
 const outcomes=page.getByRole('region',{name:'Property survey · legacy job counts'});
 await outcomes.waitFor();
 assert.equal(await outcomes.locator('meter[aria-label="Completed"]').getAttribute('value'),'1');
 const unified=page.getByRole('region',{name:'All calling · recorded workflow states'});
 await unified.waitFor();
 assert.equal(await unified.locator('meter[aria-label="Legacy completed"]').getAttribute('value'),'1');
 const required=page.getByRole('region',{name:'Action required'});
 await required.getByText('Unknown provider outcomes requiring manual review: 0',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Refresh operations report'}).click();
 await page.getByRole('heading',{name:'Campaign results & customer answers'}).waitFor();
 await page.getByRole('button',{name:'Refresh customer answers'}).waitFor();
 assert.equal(await page.getByRole('combobox',{name:'Filter results by campaign'}).inputValue(),draft.id);
 await page.getByRole('row',{name:new RegExp('Uploaded buyer.*Acceptance '+viewport.width+'.*Saved to lead')}).waitFor();
 await page.getByRole('row',{name:new RegExp('Uploaded buyer.*Acceptance '+viewport.width)}).getByRole('button',{name:'View answers'}).click();
 await page.getByRole('heading',{name:'Uploaded buyer — call answers'}).waitFor();
 await page.getByText('3BHK',{exact:true}).waitFor();
 assert.equal(await page.getByRole('row',{name:/Fictional buyer/}).count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'results page overflow');
 assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll('.metric-heading')).filter(e=>e.getClientRects().length).every(e=>{
  const icon=e.querySelector('.metric-symbol'),label=e.querySelector('.muted');
  if(!icon||!label)return false;
  const a=icon.getBoundingClientRect(),b=label.getBoundingClientRect();
  return a.width>0&&a.right<=b.left+1&&b.right<=e.getBoundingClientRect().right+1;
 })),'metric icons overlap text');
 await page.screenshot({path:'artifacts/calling-results-'+viewport.width+'.png',fullPage:true});
 // A review snapshot is shown separately from a completed CRM save.
 f.r.db.prepare("UPDATE scripted_call_results SET answers_json=?,saved_to_lead=0 WHERE tenant_id=? AND job_id=?")
  .run(JSON.stringify({propertyType:'flat',location:'Raipur',__partial:true}),tid,job);
 f.r.db.prepare("UPDATE calling_jobs SET state='failed',provider_status='needs_review' WHERE tenant_id=? AND id=?").run(tid,job);
 await page.getByRole('button',{name:'Close answers'}).click();
 await page.getByRole('button',{name:'Refresh customer answers'}).click();
 await page.getByRole('row',{name:/Uploaded buyer.*Partial · review needed/}).waitFor();
 await page.getByRole('button',{name:'View partial answers'}).click();
 await page.getByText(/Incomplete conversation. Review accepted answers before filling blank CRM fields/).waitFor();
 await page.getByRole('heading',{name:'Uploaded buyer — partial call answers'}).waitFor();
 const beforePartial=f.r.db.prepare('SELECT * FROM leads WHERE tenant_id=? AND id=?').get(tid,selected[0].id);
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Review & fill blank CRM fields',exact:true}).click();
 await page.getByRole('row',{name:/Uploaded buyer.*Partial · reviewed/}).waitFor();
 const afterPartial=f.r.db.prepare('SELECT * FROM leads WHERE tenant_id=? AND id=?').get(tid,selected[0].id);
 assert.equal(afterPartial.preferred_location,beforePartial.preferred_location??'Raipur');
 assert.equal(afterPartial.consent_status,beforePartial.consent_status);
 assert.equal(afterPartial.dnd_status,beforePartial.dnd_status);
 assert.equal(JSON.parse(afterPartial.requirements_json).reviewedPartialCall.jobId,job);
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM crm_audit_events WHERE tenant_id=? AND target_id=? AND action=?').get(tid,job,'calling.partial_reviewed').n,1);
 const resultDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export this page (CSV)',exact:true}).click();
 assert.match((await resultDownload).suggestedFilename(),/^ar3d-campaign-results-\d+\.csv$/);
 await page.screenshot({path:'artifacts/partial-crm-'+viewport.width+'.png',fullPage:true});
 assert.deepEqual(errors,[]);await context.close();
 console.log('Calling UI '+viewport.width+': CSV-only campaign, disabled calling guard, saved answers in Results / CRM PASS');
 }
 // Multi-company Client Dashboard regression: a viewer in Demo is an admin only
 // of Secondary Builder. No previous tenant's data or controls may survive a switch.
 const otherTenant='77777777-7777-4777-8777-777777777777';
 const otherLead='88888888-8888-4888-8888-888888888888';
 f.c.db.prepare(`INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at)
  VALUES(?,'secondary-builder','Secondary Builder','starter','shared','active',?,?)`).run(otherTenant,'2020-01-01T00:00:00Z','2020-01-01T00:00:00Z');
 f.c.db.prepare("INSERT INTO tenant_memberships(tenant_id,user_id,role,created_at) VALUES(?,'viewer','client_admin',?)")
  .run(otherTenant,new Date().toISOString());
 f.r.db.prepare(`INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,created_at,updated_at)
  VALUES(?,?,'Secondary-only buyer','+919000000080','excel',?,?)`)
  .run(otherTenant,otherLead,new Date().toISOString(),new Date().toISOString());
 const multiContext=await browser.newContext({viewport:{width:390,height:844}});
 const multiToken=await newSession(f.env.CONTROL_DB,'viewer');
 await multiContext.addCookies([{name:COOKIE,value:multiToken,url:origin}]);
 const multiPage=await multiContext.newPage(),multiErrors=[];
 lastPage=multiPage;multiPage.setDefaultTimeout(10000);
 multiPage.on('pageerror',e=>multiErrors.push(e.message));
 await multiPage.goto(origin+'/app');
 await multiPage.locator('.workspace-role').getByText('Client viewer',{exact:true}).waitFor();
 const overview=multiPage.locator('.client-summary');
 await overview.getByText('Demo',{exact:true}).waitFor();
 await multiPage.getByRole('link',{name:'Home',exact:true}).waitFor();
 assert.equal(await multiPage.locator('input[type=file]').count(),0);
 assert.equal(await multiPage.getByText('Secondary-only buyer',{exact:true}).count(),0);
 await multiPage.locator('.company-switch select').selectOption(otherTenant);
 await multiPage.locator('.workspace-role').getByText('Client Admin',{exact:true}).waitFor();
 await overview.getByText('Secondary Builder',{exact:true}).waitFor();
 await multiPage.locator('#client-sidebar-wallet .sidebar-credit-value').getByText('0m 00s',{exact:true}).waitFor();
 assert.equal(await overview.getByText('1',{exact:true}).count(),1);
 await multiPage.getByRole('link',{name:'Customers / Excel',exact:true}).click();
 await multiPage.getByText('Secondary-only buyer',{exact:true}).waitFor();
 assert.equal(await multiPage.getByText('Fictional buyer',{exact:true}).count(),0);
 assert.equal(await multiPage.locator('input[type=file]').count(),1);
 // Confirm the previously broken manual add-customer form really persists
 // only to the selected tenant, with consent and DND still unknown.
 await multiPage.getByText('Add one customer manually',{exact:true}).click();
 await multiPage.locator('input[name=customerName]').fill('Secondary manual buyer');
 await multiPage.locator('input[name=customerMobile]').fill('9000000079');
 await multiPage.getByRole('button',{name:'Add customer',exact:true}).click();
 await multiPage.getByText('Secondary manual buyer',{exact:true}).waitFor();
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM leads WHERE tenant_id=?').get(otherTenant).n,2);
 assert.equal(f.r.db.prepare("SELECT consent_status,dnd_status FROM leads WHERE tenant_id=? AND name='Secondary manual buyer'").get(otherTenant).consent_status,'unknown');
 // Manual number straight into a new calling campaign.
 await multiPage.getByRole('link',{name:'Customers / Excel',exact:true}).click();
 await multiPage.getByText('Add one customer manually',{exact:true}).click();
 await multiPage.locator('input[name=customerName]').fill('Secondary campaign buyer');
 await multiPage.locator('input[name=customerMobile]').fill('9000000078');
 await multiPage.getByLabel('Add to calling campaign',{exact:true}).selectOption('new');
 await multiPage.getByLabel('Call language for new campaign',{exact:true}).selectOption('en');
 await multiPage.getByRole('button',{name:'Add customer',exact:true}).click();
 await multiPage.getByText(/Customer added to campaign “Manual numbers/).waitFor();
 await multiPage.getByRole('heading',{name:'Campaign controls',exact:true}).waitFor();
 const manualCampaign=f.r.db.prepare("SELECT d.id,d.language_mode AS lang FROM call_campaign_drafts d JOIN call_campaign_candidates c ON c.tenant_id=d.tenant_id AND c.campaign_id=d.id JOIN leads l ON l.tenant_id=c.tenant_id AND l.id=c.lead_id WHERE d.tenant_id=? AND l.name='Secondary campaign buyer'").get(otherTenant);
 assert.equal(manualCampaign.lang,'en');
 assert.equal(await multiPage.getByRole('combobox',{name:'Calling campaign',exact:true}).inputValue(),manualCampaign.id);
 await multiPage.getByRole('link',{name:'Home',exact:true}).click();
 await overview.getByText('3',{exact:true}).waitFor();
 assert.equal(await overview.getByText('3',{exact:true}).count(),1);
 await multiPage.screenshot({path:'artifacts/client-tenant-switch-mobile.png',fullPage:true});
 await multiPage.locator('.company-switch select').selectOption(tid);
 await multiPage.locator('.workspace-role').getByText('Client viewer',{exact:true}).waitFor();
 await overview.getByText('Demo',{exact:true}).waitFor();
 assert.ok(await multiPage.locator('#client-sidebar-wallet').isHidden());
 assert.equal(await multiPage.locator('#client-sidebar-wallet').innerText(),'');
 await multiPage.getByRole('link',{name:'Customers / Excel',exact:true}).click();
 await multiPage.getByText('Fictional buyer',{exact:true}).waitFor();
 assert.equal(await multiPage.getByText('Secondary-only buyer',{exact:true}).count(),0);
 assert.equal(await multiPage.locator('input[type=file]').count(),0);
 assert.ok(await multiPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(multiErrors,[]);
 await multiContext.close();
 console.log('Client Dashboard: multi-company role switch, separate CRM records, viewer restrictions and mobile layout PASS');
 const adminContext=await browser.newContext({viewport:{width:1440,height:1000}});
 const adminToken=await newSession(f.env.CONTROL_DB,'admin');await adminContext.addCookies([{name:COOKIE,value:adminToken,url:origin}]);
 const adminPage=await adminContext.newPage();lastPage=adminPage;adminPage.setDefaultTimeout(10000);
 await adminPage.goto(origin+'/app');
 await adminPage.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
 await adminPage.getByRole('link',{name:'Dashboard',exact:true}).click();
 const providers=adminPage.getByRole('region',{name:'Provider balances'});
 await providers.getByText('Not synced',{exact:true}).first().waitFor();
 assert.equal(await providers.getByText('Not synced',{exact:true}).count(),2);
 adminPage.once('dialog',d=>d.accept('₹987.20'));
 await providers.getByRole('button',{name:'Sync Plivo balance',exact:true}).click();
 await providers.getByText('₹987.20',{exact:true}).waitFor();
 adminPage.once('dialog',d=>d.accept('₹1,250.75'));
 await providers.getByRole('button',{name:'Sync Sarvam balance',exact:true}).click();
 await providers.getByText('₹1,250.75',{exact:true}).waitFor();
 assert.equal(f.c.db.prepare("SELECT balance_micros FROM provider_balance_snapshots WHERE provider='plivo' ORDER BY sequence DESC LIMIT 1").get().balance_micros,987200000);
 assert.equal(f.c.db.prepare("SELECT balance_micros FROM provider_balance_snapshots WHERE provider='sarvam' ORDER BY sequence DESC LIMIT 1").get().balance_micros,1250750000);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM provider_financial_journal').get().n,0);
 await providers.getByText('Client allocated minutes',{exact:true}).waitFor();
 await providers.getByText('100m 00s',{exact:true}).waitFor();
 assert.equal(await providers.getByText(/Plivo API reports|Trial account/).count(),0);
 assert.equal(await adminPage.locator('#client-sidebar-wallet').count(),0);
 await providers.getByRole('button',{name:'Refresh balances',exact:true}).click();
 await providers.getByText('₹987.20',{exact:true}).waitFor();
 await providers.getByText('₹1,250.75',{exact:true}).waitFor();
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM provider_balance_snapshots').get().n,2);
 await adminPage.getByRole('link',{name:'Clients',exact:true}).click();
 await adminPage.getByRole('heading',{name:'Client directory'}).waitFor();
 await adminPage.screenshot({path:'artifacts/calling-admin-clients.png',fullPage:true});
 await adminPage.getByRole('button',{name:'Demo',exact:true}).click();
 await adminPage.getByRole('button',{name:'Minutes & Wallet',exact:true}).click();
 await adminPage.getByRole('heading',{name:'Demo',exact:true}).waitFor();
 await adminPage.getByRole('heading',{name:'Calling credit ledger',exact:true}).waitFor();
 await adminPage.getByRole('link',{name:'Company details',exact:true}).click();
 await adminPage.getByRole('heading',{name:'Demo',exact:true}).waitFor();
 await adminPage.getByRole('heading',{name:'Company Knowledge',exact:true}).waitFor();

 await adminPage.getByRole('link',{name:'Calling Setup',exact:true}).click();
 await adminPage.getByRole('heading',{name:'Client calling activation',exact:true}).waitFor();
 await adminPage.getByRole('button',{name:'Change client'}).click();
 await adminPage.getByRole('link',{name:'Minutes & Wallet',exact:true}).click();
 await adminPage.getByText(/^Provider costs & reports/).click();
 await adminPage.getByRole('heading',{name:'Provider financial journal',exact:true}).waitFor();
 await adminPage.getByRole('heading',{name:'Client financial position',exact:true}).waitFor();
 await adminPage.getByRole('button',{name:'Export financial page (CSV)',exact:true}).waitFor();
 const reportTable=adminPage.locator('table[aria-label="Client financial position records"]');
 await reportTable.locator('thead th').first().waitFor();
 assert.equal(await reportTable.locator('thead th').count(),16);
 assert.equal(await reportTable.locator('tbody tr').first().locator('td').count(),16);
 await adminPage.route('**/v1/human/credits/provider-usage-summary?days=7',r=>r.fulfill({json:{available:true,currency:'INR',totalSpend:123.456,fromDate:'2026-11-17',toDate:'2026-11-24',checkedAt:new Date().toISOString()}}));
 await adminPage.getByRole('button',{name:'Check Plivo spend',exact:true}).click();
 await adminPage.getByText('INR 123.456',{exact:true}).waitFor();
 await adminPage.unroute('**/v1/human/credits/provider-usage-summary?days=7');
 assert.equal(await adminPage.getByRole('row',{name:/Sarvam dashboard sync: Credits Left/}).count(),0);
 await adminPage.locator('[name="providerJournalAmount"],#providerJournalAmount').first().fill('12.50');
 await adminPage.locator('[name="providerJournalReference"],#providerJournalReference').first().fill('browser-receipt-1');
 await adminPage.locator('[name="providerJournalReason"],#providerJournalReason').first().fill('Synthetic browser receipt evidence');
 adminPage.once('dialog',d=>d.accept());
 await adminPage.getByRole('button',{name:'Record provider transaction',exact:true}).click();
 await adminPage.getByRole('row',{name:/browser-receipt-1/}).waitFor();
 assert.equal(f.c.db.prepare("SELECT amount_micros FROM provider_financial_journal WHERE evidence_ref='browser-receipt-1'").get().amount_micros,12500000);
 await adminPage.getByRole('combobox',{name:'Minute wallet company'}).selectOption(tid);
 await adminPage.getByText('Connected time',{exact:true}).waitFor();
 const ledger=adminPage.locator('.minute-wallet').filter({has:adminPage.getByRole('heading',{name:'Calling credit ledger',exact:true})});
 await ledger.getByText('100m 00s',{exact:true}).first().waitFor();
 await ledger.getByLabel('Received INR',{exact:true}).fill('1000.00');
 await ledger.getByLabel('Purchased calling minutes',{exact:true}).fill('500');
 await ledger.getByLabel('Payment receipt reference',{exact:true}).fill('browser-client-purchase-500');
 adminPage.once('dialog',d=>d.accept());
 await ledger.getByRole('button',{name:'Record payment & allocate credits',exact:true}).click();
 await ledger.getByRole('row',{name:/BROWSER-CLIENT-PURCHASE-500/}).waitFor();
 assert.equal(f.c.db.prepare("SELECT paid_paise FROM tenant_credit_purchases WHERE receipt_ref='BROWSER-CLIENT-PURCHASE-500'").get().paid_paise,100000);
 assert.equal(f.c.db.prepare("SELECT balance_seconds FROM tenant_minute_ledger WHERE tenant_id=? ORDER BY sequence DESC LIMIT 1").get(tid).balance_seconds,36000);
 await ledger.getByText('600m 00s',{exact:true}).first().waitFor();
 await adminPage.getByRole('heading',{name:'Recorded collections by date',exact:true}).waitFor();
 const todayIst=new Date(Date.now()+330*60000).toISOString().slice(0,10);
 await adminPage.getByLabel('From (IST)',{exact:true}).fill(todayIst);
 await adminPage.getByLabel('To (IST)',{exact:true}).fill(todayIst);
 await adminPage.getByRole('button',{name:'Load collections',exact:true}).click();
 const collectionsCard=adminPage.locator('.card').filter({has:adminPage.getByRole('heading',{name:'Recorded collections by date',exact:true})}).last();
 await collectionsCard.getByRole('row',{name:/BROWSER-CLIENT-PURCHASE-500/}).waitFor();
 assert.ok(await collectionsCard.getByRole('button',{name:'Export receipt page (CSV)',exact:true}).isEnabled());
 // Real browser reconciliation against an isolated, synthetic settled hold.
 const costJob='98765432-aaaa-4aaa-8aaa-111111111111',costAt=new Date().toISOString();
 f.c.db.prepare("INSERT INTO provider_cost_reservations(tenant_id,job_id,reserved_seconds,plivo_currency,plivo_micros,sarvam_currency,sarvam_micros,created_at) VALUES(?,?,60,'USD',60000,'INR',200000,?)").run(tid,costJob,costAt);
 f.c.db.prepare("UPDATE tenant_minute_holds SET state='settled',charged_seconds=30,evidence_ref='browser-cdr',closed_at=? WHERE tenant_id=? AND job_id=?").run(costAt,tid,costJob);
 f.c.db.prepare("INSERT INTO provider_financial_journal(id,provider,currency,kind,amount_micros,evidence_ref,reason,actor,created_at) VALUES('browser-cost','plivo','USD','expense',20000,'browser-cdr-line','Synthetic per-call evidence','admin',?)").run(costAt);
 await adminPage.getByRole('heading',{name:'Provider expense reconciliation',exact:true}).waitFor();
 await adminPage.getByRole('button',{name:'Refresh expense attribution',exact:true}).click();
 const costRow=adminPage.getByRole('row',{name:new RegExp(costJob)});
 await costRow.getByRole('button',{name:'Link plivo expense',exact:true}).waitFor();
 const confirmCost=async d=>{if(d.type()==='prompt')await d.accept('browser-cdr-line');else await d.accept();};
 adminPage.on('dialog',confirmCost);
 try{await costRow.getByRole('button',{name:'Link plivo expense',exact:true}).click();await costRow.getByText('Actual USD 0.020000',{exact:true}).waitFor();}
 finally{adminPage.off('dialog',confirmCost)}
 assert.equal(f.c.db.prepare("SELECT actual_micros FROM provider_cost_reconciliations WHERE job_id=? AND provider='plivo'").get(costJob).actual_micros,20000);
 assert.equal(f.c.db.prepare("SELECT charged_seconds FROM tenant_minute_holds WHERE job_id=?").get(costJob).charged_seconds,30);

 await adminPage.getByRole('heading',{name:'Historical budget transaction history',exact:true}).waitFor();
 await adminPage.getByRole('heading',{name:'All credit transactions',exact:true}).waitFor();
 await adminPage.getByRole('combobox',{name:'Transaction type',exact:true}).selectOption('settled');
 await adminPage.getByRole('button',{name:'Refresh transactions',exact:true}).waitFor();
 await adminPage.screenshot({path:'artifacts/admin-minute-wallet.png',fullPage:true});
 await adminPage.getByRole('link',{name:'Calling Setup'}).click();
 await adminPage.getByRole('heading',{name:'Client calling activation',exact:true}).waitFor();
 await adminPage.getByText('Internal test and platform settings',{exact:true}).click();
 assert.ok(await adminPage.getByRole('button',{name:'Call legacy fixed-question test number once'}).isDisabled());
 assert.equal(await adminPage.getByRole('combobox',{name:'Recorded prompt language'}).inputValue(),'hi');
 await adminPage.getByRole('combobox',{name:'Recorded prompt language'}).selectOption('en');
 await adminPage.getByRole('link',{name:'Company details'}).click();
 await adminPage.getByRole('heading',{name:'Company profile',exact:true}).waitFor();
 await adminPage.locator('[name=company-companyName]').fill('Fictional Builder');
 await adminPage.getByRole('button',{name:'Save company information',exact:true}).click();
 await adminPage.getByText('Company information saved',{exact:true}).waitFor();
 assert.equal(await adminPage.getByRole('button',{name:'Save new script version'}).count(),0);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM calling_agent_publications').get().n,0);
 await adminPage.getByRole('heading',{name:'Client Change Requests',exact:true}).waitFor();
 await adminPage.getByText('Please update our fictional Raipur plot price from 12 lakh to 14 lakh.').waitFor();
 const schoolReview=adminPage.getByRole('heading',{name:'Industry production configuration review',exact:true});
 await schoolReview.waitFor();
 await adminPage.getByRole('textbox',{name:'Production review reference',exact:true}).fill('Fictional reviewed School script');
 await adminPage.getByText('I reviewed the script and understand this does not enable live calls.',{exact:true}).click();
 await adminPage.getByRole('button',{name:'Mark configuration reviewed',exact:true}).click();
 await adminPage.getByRole('button',{name:'Load School audio preparation',exact:true}).click();
 await adminPage.getByText('Paid generation disabled until separately funded TTS configuration is reviewed.',{exact:true}).waitFor();
 assert.equal(await adminPage.getByRole('button',{name:'Generate one reviewed School audio pack',exact:true}).count(),0);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM school_audio_preparations').get().n,0);

 // Exercise the actual Super Admin AI Behavior editor with an existing client.
 await adminPage.getByRole('link',{name:'AI Behavior',exact:true}).click();
 const behavior=adminPage.locator('#behavior');
 await behavior.getByLabel('AI Behavior client',{exact:true}).selectOption(tid);
 await behavior.getByRole('button',{name:'Open client AI Behavior',exact:true}).click();
 await behavior.getByRole('heading',{name:'AI Behavior Studio',exact:true}).waitFor();
 await behavior.getByLabel('New AI template',{exact:true}).selectOption('finance_due_notice_v1');
 await behavior.getByRole('button',{name:'Create AI draft',exact:true}).click();
 await behavior.getByLabel('Agent name',{exact:true}).waitFor();
 // Wait for creation rather than accidentally editing the earlier School draft.
 await behavior.getByLabel('Saved AI agent drafts',{exact:true}).locator('option:checked').filter({hasText:'Finance / NBFC Due Notice'}).waitFor({state:'attached'});
 await behavior.getByLabel('Agent name',{exact:true}).fill('Fictional finance information agent');
 await behavior.getByRole('button',{name:'Save AI draft',exact:true}).click();
 await behavior.getByText('Draft saved (revision 2). It is still not published or callable.',{exact:true}).waitFor();
 const financeDraft=f.c.db.prepare("SELECT name,revision,status FROM ai_flow_definitions WHERE tenant_id=? AND template_id='finance_due_notice_v1'").get(tid);
 assert.equal(financeDraft.name,'Fictional finance information agent');
 assert.equal(financeDraft.revision,2);assert.equal(financeDraft.status,'draft');
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM calling_agent_publications').get().n,0);
 await behavior.getByRole('button',{name:'Freeze draft for simulation review',exact:true}).click();
 await behavior.getByRole('heading',{name:'Independent frozen-version review',exact:true}).waitFor();
 await behavior.getByLabel('Fictional conversation answers',{exact:true}).fill('');
 await behavior.getByRole('button',{name:'Rehearse frozen version (no calls)',exact:true}).click();
 await behavior.getByText('Simulation only · simulated_complete · Draft r2',{exact:true}).waitFor();
 await adminPage.screenshot({path:'artifacts/super-admin-ai-behavior.png',fullPage:true});
 // Build a custom category with answer-dependent routing from the real browser UI.
 const custom=behavior.locator('.custom-behavior-panel');
 await custom.getByRole('button',{name:'Create custom behavior',exact:true}).click();
 assert.equal(await custom.getByLabel('Use the selected AI voice for opening consent',{exact:true}).isChecked(),true);
 await custom.getByLabel('Custom AI name',{exact:true}).fill('Fictional test-drive assistant');
 await custom.getByLabel('Custom business category',{exact:true}).fill('Automobile');
 await custom.getByLabel('Calling purpose',{exact:true}).fill('Test drive enquiry');
 await custom.getByLabel('Behavior mode',{exact:true}).selectOption('conditional');
 await custom.getByLabel('Question text',{exact:true}).fill('Interested in a test drive?');
 await custom.getByRole('button',{name:'Add answer rule',exact:true}).click();
 await custom.getByLabel('Answer matches',{exact:true}).fill('no');
 await custom.getByLabel('Action after answer',{exact:true}).selectOption('not_interested');
 await custom.getByLabel('AI reply for this answer',{exact:true}).fill('Thank you for your time.');
 await custom.getByRole('button',{name:'Add custom question',exact:true}).click();
 await custom.getByLabel('Question field',{exact:true}).nth(1).fill('visit');
 await custom.getByLabel('Question text',{exact:true}).nth(1).fill('Which showroom is convenient?');
 await custom.getByLabel('Ask only when earlier field',{exact:true}).nth(1).selectOption('interest');
 await custom.getByLabel('Earlier answer equals',{exact:true}).nth(1).fill('yes');
 await custom.getByRole('button',{name:'Save custom behavior version',exact:true}).click();
 await custom.getByText('Custom behavior version 1 saved. No live calls enabled.',{exact:true}).waitFor();
 const customSaved=f.c.db.prepare('SELECT config_json,revision,agent_id FROM ai_behavior_versions WHERE tenant_id=?').get(tid);
 const customConfig=JSON.parse(customSaved.config_json);
 assert.equal(customConfig.category,'Automobile');assert.equal(customConfig.questions[1].when.field,'interest');
 assert.equal(customConfig.questions[0].rules[0].action,'not_interested');
 await custom.getByLabel('Fictional custom conversation answers',{exact:true}).fill('no');
 await custom.getByRole('button',{name:'Rehearse saved custom version',exact:true}).click();
 await custom.getByText('Rehearsal · not_interested · 0 provider requests',{exact:true}).waitFor();
 assert.equal(await custom.getByText('AI: Which showroom is convenient?',{exact:true}).count(),0);
 await custom.getByLabel('Custom AI closing',{exact:true}).fill('Thank you, goodbye.');
 await custom.getByRole('button',{name:'Save custom behavior version',exact:true}).click();
 await custom.getByText('Custom behavior version 2 saved. No live calls enabled.',{exact:true}).waitFor();
 await custom.getByLabel('Custom behavior version',{exact:true}).selectOption('1');
 await custom.getByText('Historical version 1 (read only).',{exact:true}).waitFor();
 assert.equal(await custom.getByLabel('Custom AI closing',{exact:true}).isDisabled(),true);
 assert.equal(await custom.getByRole('button',{name:'Save custom behavior version',exact:true}).isDisabled(),true);
 await custom.getByRole('button',{name:'Use this historical draft as a new version',exact:true}).click();
 await custom.getByRole('button',{name:'Save custom behavior version',exact:true}).click();
 await custom.getByText('Custom behavior version 3 saved. No live calls enabled.',{exact:true}).waitFor();
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_versions WHERE tenant_id=? AND agent_id=?').get(tid,customSaved.agent_id).n,3);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM calling_agent_publications').get().n,0);
 await adminPage.screenshot({path:'artifacts/custom-ai-behavior-studio.png',fullPage:true});
 await custom.getByRole('button',{name:'Open saved voice and review',exact:true}).click();
 await custom.getByRole('heading',{name:'Saved-version voice preparation',exact:true}).waitFor();
 await custom.getByText('Script review: awaiting independent review',{exact:true}).waitFor();
 await custom.getByText('A different MFA-enabled Super Admin must review this saved script before audio preparation.',{exact:true}).waitFor();
 await custom.getByLabel('Saved voice prompt',{exact:true}).selectOption('system_consent');
 await custom.getByText(/यह स्वचालित कॉल है/).last().waitFor();
 await custom.getByLabel('Saved voice prompt',{exact:true}).selectOption('question_1');
 // Custom calling workspace is separate from draft/audio review and never dials on open.
 await custom.getByText('Interested in a test drive?',{exact:true}).last().waitFor();
 assert.equal(await custom.getByRole('button',{name:/Generate Sarvam MP3/}).count(),0);
 // Versioned tenant knowledge: one answer can recognize approved spoken variants.
 await custom.getByRole('button',{name:'Create custom behavior',exact:true}).click();
 await custom.getByLabel('Custom AI name',{exact:true}).fill('Fictional knowledge assistant');
 await custom.getByLabel('Custom business category',{exact:true}).fill('Automobile');
 await custom.getByLabel('Calling purpose',{exact:true}).fill('Opening hours enquiry');
 await custom.getByLabel('Behavior mode',{exact:true}).selectOption('conversational');
 await custom.getByRole('button',{name:'Add approved FAQ',exact:true}).click();
 await custom.getByLabel('FAQ question',{exact:true}).fill('What are your opening hours?');
 await custom.getByLabel('Alternative customer questions',{exact:true}).fill('कितने बजे खुलते हैं?\nshowroom kab khulta hai?');
 await custom.getByLabel('Approved FAQ answer',{exact:true}).fill('Ten to six.');
 await custom.getByRole('button',{name:'Save custom behavior version',exact:true}).click();
 await custom.getByText('Custom behavior version 1 saved. No live calls enabled.',{exact:true}).waitFor();
 assert.equal(await custom.getByLabel('Alternative customer questions',{exact:true}).inputValue(),'कितने बजे खुलते हैं?\nshowroom kab khulta hai?');
 await custom.getByLabel('Fictional custom conversation answers',{exact:true}).fill('showroom kab khulta hai?\nहाँ जी।\ndone');
 await custom.getByRole('button',{name:'Rehearse saved custom version',exact:true}).click();
 await custom.getByText('AI: Ten to six.',{exact:true}).waitFor();
 await custom.getByText('Rehearsal · completed · 0 provider requests',{exact:true}).waitFor();
 await custom.getByLabel('Voice delivery preference',{exact:true}).selectOption('live');
 await custom.getByRole('button',{name:'Save custom behavior version',exact:true}).click();
 await custom.getByText('Custom behavior version 2 saved. No live calls enabled.',{exact:true}).waitFor();
 await custom.getByRole('button',{name:'Open saved voice and review',exact:true}).click();
 await custom.getByText(/Stream-ready G\.711 mu-law, 8 kHz mono/).waitFor();
 await custom.getByText(/Complete approved telephony audio can be selected in Custom AI calling campaigns/).waitFor();





 await adminPage.getByRole('link',{name:'Calling Setup'}).click();
 assert.equal(await adminPage.getByRole('combobox',{name:'Recorded prompt language'}).inputValue(),'en');

 // Platform capacity card: matches Plivo/Sarvam limits, shared fairly by all companies.
 await adminPage.getByRole('heading',{name:'Calling capacity',exact:true}).waitFor();
 await adminPage.getByRole('heading',{name:'Emergency calling pause',exact:true}).waitFor();
 await adminPage.getByText('No operator pause. All funding, provider and consent checks still apply.',{exact:true}).waitFor();
 await adminPage.getByLabel('Reason for dispatch pause or resume',{exact:true}).fill('Fictional browser incident check');
 adminPage.once('dialog',dialog=>dialog.accept());
 await adminPage.getByRole('button',{name:'Pause new campaign calls',exact:true}).click();
 await adminPage.getByText('New campaign calls paused globally · Fictional browser incident check',{exact:true}).waitFor();
 assert.deepEqual({...f.c.db.prepare('SELECT revision,paused FROM calling_dispatch_pause_events ORDER BY revision DESC LIMIT 1').get()},{revision:1,paused:1});
 await adminPage.getByLabel('Reason for dispatch pause or resume',{exact:true}).fill('Fictional browser review complete');
 adminPage.once('dialog',dialog=>dialog.accept());
 await adminPage.getByRole('button',{name:'Resume new campaign calls',exact:true}).click();
 await adminPage.getByText('No operator pause. All funding, provider and consent checks still apply.',{exact:true}).waitFor();
 assert.deepEqual({...f.c.db.prepare('SELECT revision,paused FROM calling_dispatch_pause_events ORDER BY revision DESC LIMIT 1').get()},{revision:2,paused:0});
 await adminPage.getByText(/Occupied calling slots: 0 \/ 8 · Reserved\/submitted: 0 · Uncertain: 0/).waitFor();
 await adminPage.getByLabel('Calls at once, all companies (1–2000)',{exact:true}).fill('40');
 await adminPage.getByLabel('Calls at once, one company (1–500)',{exact:true}).fill('5');
 await adminPage.getByRole('button',{name:'Save capacity',exact:true}).click();
 await adminPage.getByText(/Occupied calling slots: 0 \/ 40/).waitFor();
 assert.deepEqual({...f.c.db.prepare('SELECT max_concurrent_calls AS a,max_calls_per_company AS b FROM calling_dispatch_settings').get()},{a:40,b:5});
 await adminPage.getByLabel('Calling activation reference',{exact:true}).fill('browser-owner-activation-reference');
 await adminPage.getByLabel('Customer consent mode',{exact:true}).selectOption('reviewed');
 await adminPage.getByRole('button',{name:'Save company calling settings',exact:true}).click();
 await adminPage.getByText('Company calling settings saved.',{exact:true}).waitFor();
 // Seed a synthetic pending consent claim and approve it through the real
 // Super Admin review queue before granting the separate campaign clearance.
 const browserEnquiryAt=new Date(Date.now()-3600000).toISOString();
 f.r.db.prepare('UPDATE leads SET enquiry_at=? WHERE tenant_id=? AND id=?').run(browserEnquiryAt,tid,lead);
 f.r.db.prepare(`INSERT INTO lead_consent_claims
  (tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,evidence_reference,captured_at,
   expires_at,source_name,source_reference,submitted_by,submitted_at,review_status,reviewed_by,reviewed_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',NULL,NULL)`)
  .run(tid,'44444444-4444-4444-8444-444444444444',lead,'+919000000001','yes','explicit','property_information',
   'signed_form','browser-consent-reference',browserEnquiryAt,null,
   'Signed enquiry form','browser-source-001','client',new Date().toISOString());
 await adminPage.getByText('Customer consent evidence review (Super Admin)',{exact:true}).click();
 const approveClaim=adminPage.getByRole('button',{name:'Approve consent evidence',exact:true});
 await approveClaim.waitFor();
 adminPage.once('dialog',dialog=>dialog.accept());
 await approveClaim.click();
 await adminPage.getByText('Consent evidence approved. Telecom DND and campaign checks remain required.',{exact:true}).waitFor();
 assert.equal(f.r.db.prepare("SELECT review_status FROM lead_consent_claims WHERE tenant_id=? AND evidence_reference='browser-consent-reference'").get(tid).review_status,'approved');
 await adminPage.getByLabel('Provider DND verification reference',{exact:true}).fill('browser-dnd-reference');
 await adminPage.getByLabel('Fictional buyer — '+lead.slice(0,8),{exact:true}).check();
 await adminPage.getByRole('button',{name:'Approve selected customers',exact:true}).click();
 await adminPage.getByText('1 customer approvals saved.',{exact:true}).waitFor();
 await adminPage.evaluate(()=>window.scrollTo(0,0));await adminPage.screenshot({path:'artifacts/premium-super-admin.png',fullPage:true});
 assert.equal(f.c.db.prepare('SELECT consent_mode FROM calling_company_settings WHERE tenant_id=?').get(tid).consent_mode,'reviewed');
 // Exercise the actual owner activation endpoint with a synthetic, signed-ended
 // acceptance record. This script never runs cron or submits a provider call.
 Object.assign(f.env,{AR3D_SCRIPTED_CAMPAIGNS_ENABLED:'enabled',AR3D_SCRIPTED_PILOT_ENABLED:'enabled',
  PLIVO_AUTH_ID:'SYNTHETIC123',PLIVO_AUTH_TOKEN:'syntheticdashboardtesttoken123',
  AR3D_PLIVO_CALLER_NUMBER:'+918000000000',AR3D_PLIVO_RECORDING_AUTH:'confirmed',
   AR3D_PLIVO_PROMOTIONAL_CALLER_NUMBER:'+911401234567',
   AR3D_PLIVO_PROMOTIONAL_CALLER_APPROVAL_REFERENCE:'synthetic-owner-approved-140-route',
  AR3D_SCRIPTED_PILOT_ORIGIN:'https://app.example.invalid',AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER:'+919000000009',
  AR3D_SCRIPTED_PILOT_TENANT_ID:tid,AR3D_SCRIPTED_PILOT_LEAD_ID:'88888888-8888-4888-8888-888888888888',
  SARVAM_API_KEY:'synthetic-key',AR3D_CAMPAIGN_SARVAM_DISCLOSURE:'approved',
  RECORDINGS:{async get(){return null},async head(){return null}}});
 f.c.db.prepare(`INSERT INTO scripted_phone_pilots(id,tenant_id,lead_id,lead_updated_at,actor_id,language,destination,caller,
  rate_slot,expires_at,phase,provider_account_id,survey_json,created_at,hangup_at)
  VALUES('synthetic-browser-acceptance',?,?,?,'admin','hi',?,?,1,?,'completed',?,'{"phoneMeta":{"engine":"sarvam"}}',?,?)`)
  .run(tid,f.env.AR3D_SCRIPTED_PILOT_LEAD_ID,new Date().toISOString(),f.env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER,
   f.env.AR3D_PLIVO_CALLER_NUMBER,Date.now()+600000,f.env.PLIVO_AUTH_ID,new Date().toISOString(),Date.now());
 const draftCount=f.r.db.prepare('SELECT COUNT(*) AS n FROM call_campaign_drafts').get().n;
 const jobCount=f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n;
 const clientCount=f.c.db.prepare("SELECT COUNT(*) AS n FROM tenants WHERE status IN('trial','active')").get().n;
 await adminPage.getByRole('link',{name:'Dashboard',exact:true}).click();
 const activation=adminPage.getByRole('region',{name:'Client calling activation'});
 await activation.getByRole('button',{name:'Enable client calling',exact:true}).click();
 await activation.getByText('Enabling client calling…',{exact:true}).waitFor({state:'detached'});
 const activationStatus=activation.getByRole('status');
 const activationMessage=(await activationStatus.innerText()).trim();
 const activationMatch=activationMessage.match(/^Calling enabled for (\d+) client compan(?:y|ies)\./);
 assert.ok(activationMatch,'Client activation did not complete successfully: '+activationMessage);
 const enabledCount=Number(activationMatch[1]);
 assert.ok(Number.isSafeInteger(enabledCount)&&enabledCount>=0&&enabledCount<=clientCount);
 assert.equal(f.c.db.prepare('SELECT enabled FROM provider_manual_funding_control').get().enabled,1);
 assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM calling_policies WHERE enabled=1 AND approval_reference='owner-dashboard-activation'").get().n,enabledCount);
 const activationResults=await activation.locator('details p').allTextContents();
 assert.equal(activationResults.length,clientCount,'Every active/trial company must have a visible activation result');
 assert.ok(activationResults.every(x=>/: (?:enabled|already_enabled|blocked)/.test(x)),activationResults.join(' | '));
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM call_campaign_drafts').get().n,draftCount);
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,jobCount);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM scripted_phone_pilots WHERE job_id IS NOT NULL').get().n,0);
 await adminContext.close();console.log('Super Admin UI: current MFA session, company policy and selected customer clearances PASS');
 // Client Admin cannot self-declare calling consent. The approved evidence
 // remains in the Super Admin-reviewed customer clearance workflow.
 const clientContext=await browser.newContext({viewport:{width:390,height:844}});
 await clientContext.addCookies([{name:COOKIE,value:await newSession(f.env.CONTROL_DB,'client'),url:origin}]);
 const clientPage=await clientContext.newPage();lastPage=clientPage;clientPage.setDefaultTimeout(10000);
 await clientPage.goto(origin+'/app#calling');
 await clientPage.getByRole('heading',{name:'Campaign controls',exact:true}).waitFor();
 await clientPage.getByRole('combobox',{name:'Calling campaign',exact:true}).selectOption(cid); // never started
 assert.equal(await clientPage.getByLabel('Where these customers came from',{exact:true}).count(),0);
 assert.equal(await clientPage.getByLabel('Consent declaration',{exact:true}).count(),0);
 assert.ok(await clientPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await clientPage.screenshot({path:'artifacts/client-reviewed-consent-390.png',fullPage:true});
 await clientContext.close();console.log('Client cannot self-declare calling consent; reviewed customer workflow retained PASS');

 // Real email/password lifecycle against migrated SQLite and the actual Worker.
 const loginContext=await browser.newContext({viewport:{width:390,height:844}});
 const loginPage=await loginContext.newPage();lastPage=loginPage;loginPage.setDefaultTimeout(10000);
 const loginEmail='invited-browser-client@example.invalid',loginPassword='synthetic-client-password-42';
 const invite=randomSecret(),expiredInvite=randomSecret(),start=Date.now();
 const addInvite=f.c.db.prepare("INSERT INTO human_invitations(token_hash,tenant_id,email,role,expires_at,created_by,created_at) VALUES(?,?,?,'client_admin',?,'admin',?)");
 addInvite.run(await sha256hex(invite),tid,loginEmail,start+3600000,new Date(start).toISOString());
 addInvite.run(await sha256hex(expiredInvite),tid,loginEmail,start-1000,new Date(start).toISOString());
 const visitInvite=token=>loginPage.goto(origin+'/app#invite='+token);
 const dashboard=()=>loginPage.getByRole('heading',{name:'Home',exact:true}).waitFor();
 const logout=async()=>{
  await loginPage.getByRole('button',{name:'Sign out',exact:true}).click();
  await loginPage.getByRole('button',{name:'Sign in',exact:true}).waitFor();
 };
 const fillInvitation=async password=>{
  await loginPage.getByLabel('Invited email',{exact:true}).fill(loginEmail);
  const field=loginPage.getByLabel('Create password',{exact:true});
  await field.fill(password);
  assert.equal(await field.getAttribute('type'),'password');
  await loginPage.getByRole('button',{name:'Show password',exact:true}).click();
  assert.equal(await field.getAttribute('type'),'text');
  await loginPage.getByRole('button',{name:'Hide password',exact:true}).click();
  assert.equal(await field.getAttribute('type'),'password');
  assert.equal(await field.inputValue(),password);
  await loginPage.getByRole('button',{name:'Activate client account',exact:true}).click();
 };
 const signIn=async()=>{
  await loginPage.getByLabel('Email address',{exact:true}).fill(loginEmail);
  const field=loginPage.getByLabel('Password',{exact:true});
  await field.fill(loginPassword);
  assert.equal(await field.getAttribute('type'),'password');
  const show=loginPage.getByRole('button',{name:'Show password',exact:true});
  const fieldBox=await field.boundingBox(),buttonBox=await show.boundingBox();
  assert.ok(fieldBox&&buttonBox&&buttonBox.width>=44&&buttonBox.x>=fieldBox.x&&buttonBox.x+buttonBox.width<=fieldBox.x+fieldBox.width+1,'Mobile password toggle fits field');
  await show.click();
  assert.equal(await field.getAttribute('type'),'text');
  assert.equal(await field.inputValue(),loginPassword);
  await loginPage.getByRole('button',{name:'Hide password',exact:true}).click();
  assert.equal(await field.getAttribute('type'),'password');
  assert.equal(await field.inputValue(),loginPassword);
  await loginPage.getByRole('button',{name:'Sign in',exact:true}).click();
  await dashboard();
  assert.equal(loginPage.url(),origin+'/app');
  assert.equal(await loginPage.getByRole('heading',{name:'Super Admin',exact:true}).count(),0);
 };
 await visitInvite(invite);
 await fillInvitation(loginPassword);
 await dashboard();
 assert.equal(loginPage.url(),origin+'/app');
 await logout();
 await visitInvite(invite);
 await fillInvitation('different-password-must-not-replace-existing');
 await loginPage.getByText(/This invitation has already been used, expired/).waitFor();
 assert.equal(loginPage.url(),origin+'/app');
 assert.equal(await loginPage.getByLabel('Email address',{exact:true}).inputValue(),loginEmail);
 assert.equal(await loginPage.getByLabel('Password',{exact:true}).inputValue(),'');
 await signIn();
 await logout();
 await visitInvite(expiredInvite);
 await fillInvitation('different-password-must-not-replace-existing');
 await loginPage.getByText(/This invitation has already been used, expired/).waitFor();
 await signIn();
 await logout();
 await visitInvite(invite);
 await loginPage.getByRole('button',{name:'Sign in with email and password',exact:true}).click();
 await signIn();
 await logout();
 await loginPage.goto(origin+'/app');
 await signIn();
 await logout();
 await visitInvite('malformed');
 await loginPage.getByRole('button',{name:'Sign in',exact:true}).waitFor();
 assert.equal(loginPage.url(),origin+'/app');
 await loginContext.close();
 console.log('Client login: activation, reused and expired invitation recovery, direct sign-in, and repeated sign-in with the existing password PASS');
}catch(e){console.error(await lastPage?.locator('body').innerText());await lastPage?.screenshot({path:'/tmp/ar3d-calling-failure.png',fullPage:true});throw e}finally{await browser.close();server.close();f.close()}
