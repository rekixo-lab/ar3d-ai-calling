import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {encryptCredentials,decryptCredentials,verifySignature,normalizeTemplate,publicRules,iso,hex,graphRequest,leadPreferences} from '../src/whatsapp-core.mjs';
import {handleWhatsAppRequest,handleWhatsAppWebhook,runWhatsAppCron} from '../src/whatsapp-routes.mjs';
import {enqueueMessage,dispatchMessage,reconcileAcceptedCalls,reconcileBehaviorPropertyFollowups,reconcileVisits,sendReply} from '../src/whatsapp-dispatch.mjs';
import {statusTransition,applyPendingStatusEvents} from '../src/whatsapp-webhook.mjs';
import {enqueueWhatsAppTick,handleWhatsAppQueue,WHATSAPP_TICK_QUEUE} from '../src/whatsapp-queue.mjs';

const T='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222',L='33333333-3333-4333-8333-333333333333',C='44444444-4444-4444-8444-444444444444',P='55555555-5555-4555-8555-555555555555',V='66666666-6666-4666-8666-666666666666';
const NOW=Date.parse('2026-11-26T12:00:00.000Z'),AT=iso(NOW),user={id:'client-a',globalRole:'user'};
function d1(kind){
 const sqlite=new DatabaseSync(':memory:');let queries=0;
 for(const file of readdirSync(new URL('../migrations/'+kind+'/',import.meta.url)).filter(x=>x.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../migrations/'+kind+'/'+file,import.meta.url),'utf8'));
 return {
  sqlite,get queries(){return queries;},reset(){queries=0;},
  prepare(sql){
   const stmt=sqlite.prepare(sql);
   return {bind(...params){return {
    async first(){queries++;return stmt.get(...params)||null;},
    async all(){queries++;return {results:stmt.all(...params)};},
    async run(){queries++;const r=stmt.run(...params);return {meta:{changes:Number(r.changes)}};},
    _run(){queries++;const r=stmt.run(...params);return {meta:{changes:Number(r.changes)}};}
   };}};
  },
  async batch(items){sqlite.exec('BEGIN');try{const r=items.map(i=>i._run());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e;}}
 };
}
function fixture(){
 const CONTROL_DB=d1('control'),CRM_DB=d1('crm'),env={CONTROL_DB,CRM_DB,MFA_ENCRYPTION_KEY:'k'.repeat(64)};
 for(const [id,slug]of [[T,'client-a'],[OTHER,'client-b']])CONTROL_DB.sqlite.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?,?,?,'starter','shared','active',?,?)").run(id,slug,slug,AT,AT);
 CONTROL_DB.sqlite.prepare("INSERT INTO human_users(id,email,password_salt,password_hash,password_iterations,created_at,updated_at) VALUES('client-a','test@example.test','salt','hash',300000,?,?)").run(AT,AT);
 CONTROL_DB.sqlite.prepare("INSERT INTO tenant_memberships(tenant_id,user_id,role,created_at) VALUES(?,'client-a','client_admin',?)").run(T,AT);
 CRM_DB.sqlite.prepare("INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,interest_status,preferred_location,budget_max_inr,created_at,updated_at,requirements_json) VALUES(?,?,'Test Customer','+919876543210','website','interested','Raipur',3000000,?,?,?)").run(T,L,AT,AT,JSON.stringify({propertyType:'plot',location:'Raipur'}));
 CRM_DB.sqlite.prepare("INSERT INTO call_campaign_drafts(tenant_id,id,name,language_mode,purpose,created_by,created_at,updated_at) VALUES(?,?,'Property campaign','hi','property_information','client-a',?,?)").run(T,C,AT,AT);
 CRM_DB.sqlite.prepare('INSERT INTO call_campaign_candidates(tenant_id,campaign_id,lead_id,created_at) VALUES(?,?,?,?)').run(T,C,L,AT);
 CRM_DB.sqlite.prepare("INSERT INTO properties(tenant_id,id,name,property_type,city,price_min_inr,price_max_inr,price_basis,revision,last_write_id,created_by,updated_by,created_at,updated_at,map_url) VALUES(?,?,'Green Estate','plot','Raipur',2000000,2500000,'total',1,'write','client-a','client-a',?,?,'https://maps.google.com/?q=Raipur')").run(T,P,AT,AT);
 CRM_DB.sqlite.prepare("INSERT INTO campaign_property_settings(tenant_id,campaign_id,revision,last_write_id,updated_by,updated_at) VALUES(?,?,1,'write','client-a',?)").run(T,C,AT);
 CRM_DB.sqlite.prepare('INSERT INTO campaign_properties(tenant_id,campaign_id,property_id,position) VALUES(?,?,?,0)').run(T,C,P);
 return {env,db:CRM_DB,control:CONTROL_DB,member:{tenant_id:T,storage_mode:'shared',display_name:'Client A'}};
}
const template=()=>normalizeTemplate({id:'123',name:'property_details',status:'APPROVED',language:'hi',category:'MARKETING',components:[{type:'BODY',text:'Hello {{1}}. {{2}}: {{3}}. {{4}}. {{5}}. {{6}}.'}]});
const templateResponse=()=>Response.json({data:[{id:'123',name:'property_details',status:'APPROVED',language:'hi',category:'MARKETING',components:[{type:'BODY',text:template().body}]}]});
async function ready(f,{enabled=true}={}){
 f.db.sqlite.prepare("INSERT INTO whatsapp_permissions(tenant_id,lead_id,status,source,reference,captured_at,actor,updated_at) VALUES(?,?,'granted','website_form','enquiry-form-123',?,'client-a',?)").run(T,L,AT,AT);
 f.db.sqlite.prepare("INSERT INTO whatsapp_rules(tenant_id,enabled,enabled_at,template_name,updated_at,cursor_at) VALUES(?,?,?,'property_details',?,?)").run(T,+enabled,iso(NOW-60000),AT,iso(NOW-60000));
 const credentials=await encryptCredentials(f.env,T,{accessToken:'test-token-'.repeat(8),appSecret:'a'.repeat(32)});
 f.control.sqlite.prepare("INSERT INTO whatsapp_connections(tenant_id,messaging_account_id,phone_number_id,display_phone,verified_name,status,credentials_ciphertext,verify_token_hash,templates_json,webhook_verified_at,connected_at,updated_at) VALUES(?,'123456789','987654321','+919000000000','Client A','connected',?,'hash',?,?,?,?)").run(T,credentials,JSON.stringify([template()]),AT,AT,AT);
 return f.control.sqlite.prepare('SELECT * FROM whatsapp_connections WHERE tenant_id=?').get(T);
}
const request=(data,method='POST')=>new Request('https://aicalling.ar3dstudio.in/v1/human/whatsapp'+(method==='GET'?'?tenantId='+data.tenantId:''),{method,headers:{origin:'https://aicalling.ar3dstudio.in','content-type':'application/json'},body:method==='POST'?JSON.stringify(data):undefined});
async function job(f,opts={}){const id=await enqueueMessage(f.db,{tenantId:T,leadId:L,campaignId:C,propertyId:P,kind:'property_details',dueAt:AT,sourceAt:AT,sourceKey:'manual:'+crypto.randomUUID(),templateName:'property_details',templateLanguage:'hi',now:NOW,...opts});return f.db.sqlite.prepare('SELECT * FROM whatsapp_messages WHERE tenant_id=? AND id=?').get(T,id);}
async function signedWebhook(f,value,{secret='a'.repeat(32),now=NOW}={}){
 return signedEnvelope(f,{object:'whatsapp_business_account',entry:[{id:'123456789',changes:[{field:'messages',value:{metadata:{phone_number_id:'987654321'},...value}}]}]},{secret,now});
}
async function signedEnvelope(f,payload,{secret='a'.repeat(32),now=NOW}={}){
 const raw=JSON.stringify(payload);
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature='sha256='+hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(raw)));
 return handleWhatsAppWebhook(new Request('https://aicalling.ar3dstudio.in/v1/provider/whatsapp',{method:'POST',headers:{'content-type':'application/json','x-hub-signature-256':signature},body:raw}),f.env,{now});
}
test('credentials are domain separated, authenticated and never portable across tenants',async()=>{
 const env={MFA_ENCRYPTION_KEY:'x'.repeat(64)},secret={accessToken:'private-token',appSecret:'secret'};
 const a=await encryptCredentials(env,T,secret),b=await encryptCredentials(env,T,secret);
 assert.notEqual(a,b);assert.ok(!a.includes('private-token'));assert.deepEqual(await decryptCredentials(env,T,a),secret);
 await assert.rejects(decryptCredentials(env,OTHER,a));await assert.rejects(decryptCredentials({...env,MFA_ENCRYPTION_KEY:'y'.repeat(64)},T,a));
});
test('template compatibility rejects unsafe dynamic layouts and never assumes category approval',()=>{
 assert.equal(template().supported,true);
 assert.equal(normalizeTemplate({name:'x',status:'PENDING',category:'MARKETING',components:[]}).supported,false);
 assert.equal(normalizeTemplate({name:'x',status:'APPROVED',category:'MARKETING',components:[{type:'BODY',text:'{{named}}'}]}).supported,false);
});
test('HTTP 5xx and transport errors are ambiguous; only explicit non-timeout 4xx provider errors are definite rejections',async()=>{
 await assert.rejects(graphRequest('/123456789/messages','secret',{method:'POST',body:{},fetcher:async()=>Response.json({error:{code:1}},{status:500})}),e=>e.definitive===false);
 await assert.rejects(graphRequest('/123456789/messages','secret',{method:'POST',body:{},fetcher:async()=>Response.json({error:{code:190}},{status:401})}),e=>e.definitive===true);
});
test('tenant access is isolated and only Super Admin can connect provider credentials',async()=>{
 const f=fixture();
 assert.equal((await handleWhatsAppRequest(request({tenantId:OTHER},'GET'),f.env,user,{now:NOW})).status,403);
 assert.equal((await handleWhatsAppRequest(request({tenantId:T,action:'connect'}),f.env,user,{now:NOW})).status,403);
 const overview=await handleWhatsAppRequest(request({tenantId:T},'GET'),f.env,user,{now:NOW});assert.equal(overview.status,200);
 const data=await overview.json();assert.equal(data.connection.status,'not_connected');assert.equal(data.canEdit,true);assert.equal(data.canConnect,false);
});
test('permission evidence does not mutate voice consent; revoked permission cancels queued WhatsApp',async()=>{
 const f=fixture();
 let r=await handleWhatsAppRequest(request({tenantId:T,action:'permission',leadId:L,status:'granted',source:'website_form',reference:'real-form-123',capturedAt:AT}),f.env,user,{now:NOW});assert.equal(r.status,200);
 assert.equal(f.db.sqlite.prepare('SELECT consent_status FROM leads').get().consent_status,'unknown');
 await job(f);
 r=await handleWhatsAppRequest(request({tenantId:T,action:'permission',leadId:L,status:'revoked',source:'website_form',reference:'real-form-123',capturedAt:AT}),f.env,user,{now:NOW});assert.equal(r.status,200);
 assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages').get().status,'cancelled');
});
test('no credentials and no connected numbers perform no outbound network operation',async()=>{
 const f=fixture();let requests=0;
 const result=await runWhatsAppCron(f.env,{now:NOW,fetcher:async()=>{requests++;throw Error('unexpected');}});
 assert.equal(requests,0);assert.equal(result.whatsapp.submitted,0);
});
test('manual schedule verifies campaign ownership and persists truthful pending setup',async()=>{
 const f=fixture();await ready(f);
 f.control.sqlite.prepare('DELETE FROM whatsapp_connections').run();
 const r=await handleWhatsAppRequest(request({tenantId:T,action:'schedule',leadId:L,campaignId:C,propertyId:P,kind:'property_details',dueAt:AT}),f.env,user,{now:NOW});
 assert.equal(r.status,201);assert.equal((await r.json()).status,'pending_setup');
 assert.equal(f.db.sqlite.prepare('SELECT provider_message_id FROM whatsapp_messages').get().provider_message_id,null);
});
test('current changed property is checked at dispatch and current price is used',async()=>{
 const f=fixture(),connection=await ready(f),m=await job(f),rules=publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get());
 f.db.sqlite.prepare('UPDATE properties SET price_min_inr=2100000,price_max_inr=2600000,revision=2').run();
 let payload;const result=await dispatchMessage(f.env,f.member,f.db,connection,rules,m,{now:NOW,fetcher:async(url,init)=>{if(init.method==='GET')return templateResponse();payload=JSON.parse(init.body);return Response.json({messages:[{id:'wamid.test'}]});}});
 assert.equal(result.sent,true);assert.match(payload.template.components[0].parameters[3].text,/21,00,000/);
 assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages').get().status,'submitted');
 assert.equal(f.db.sqlite.prepare('SELECT delivered_at FROM whatsapp_messages').get().delivered_at,null);
});
test('paused/sold property and customer opt-out prevent provider submission',async()=>{
 for(const variant of ['sold','optout']){
  const f=fixture(),connection=await ready(f),m=await job(f);let calls=0;
  if(variant==='sold')f.db.sqlite.prepare("UPDATE properties SET status='sold'").run();else f.db.sqlite.prepare("UPDATE leads SET consent_status='denied',dnd_status='blocked'").run();
  const result=await dispatchMessage(f.env,f.member,f.db,connection,publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get()),m,{now:NOW,fetcher:async()=>{calls++;}});
  assert.equal(result.sent,false);assert.equal(calls,0);
 }
});
test('ambiguous send remains unknown and a repeated tick never sends it twice',async()=>{
 const f=fixture(),connection=await ready(f),m=await job(f);let calls=0;
 const fetcher=async(url,init)=>{if(init.method==='GET')return templateResponse();calls++;return Response.json({error:{code:1}},{status:500});};
 await dispatchMessage(f.env,f.member,f.db,connection,publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get()),m,{now:NOW,fetcher});
 assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages').get().status,'unknown');
 await runWhatsAppCron(f.env,{now:NOW,fetcher});assert.equal(calls,1);
});
test('signed replies pause generic follow-up; duplicate webhook is idempotent; STOP suppresses contact',async()=>{
 const f=fixture();await ready(f);await job(f);
 const inbound={messages:[{id:'inbound-1',from:'919876543210',timestamp:String(NOW/1000),type:'text',text:{body:'Please send details'}}]};
 assert.equal((await signedWebhook(f,inbound,{secret:'b'.repeat(32)})).status,403);
 assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM whatsapp_inbound_messages').get().n,0);
 assert.equal((await signedWebhook(f,inbound)).status,200);assert.equal((await signedWebhook(f,inbound)).status,200);
 assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM whatsapp_inbound_messages').get().n,1);
 assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages').get().status,'cancelled');
 const stop={messages:[{id:'inbound-2',from:'919876543210',timestamp:String(NOW/1000),type:'text',text:{body:'बंद करें'}}]};
 assert.equal((await signedWebhook(f,stop)).status,200);assert.equal((await signedWebhook(f,stop)).status,200);
 assert.equal(f.db.sqlite.prepare('SELECT consent_status FROM leads').get().consent_status,'denied');
 assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM lead_opt_out_events').get().n,1);
});
test('statuses received before send acknowledgement are durable and do not regress read to sent',async()=>{
 const f=fixture();await ready(f);const m=await job(f);
 await signedWebhook(f,{statuses:[{id:'wamid.early',status:'read',timestamp:String(NOW/1000),recipient_id:'919876543210'}]});
 assert.equal(f.db.sqlite.prepare("SELECT processed_at FROM whatsapp_event_receipts WHERE event_key LIKE 'status:%'").get().processed_at,null);
 f.db.sqlite.prepare("UPDATE whatsapp_messages SET status='submitted',provider_message_id='wamid.early' WHERE id=?").run(m.id);
 await applyPendingStatusEvents(f.db,T,{now:NOW});assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages').get().status,'read');
 await signedWebhook(f,{statuses:[{id:'wamid.early',status:'sent',timestamp:String((NOW+1000)/1000),recipient_id:'919876543210'}]});
 assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages').get().status,'read');
 assert.equal(statusTransition('read','failed'),'read');
});
test('future-only call reconciliation is idempotent and joins campaign through run',async()=>{
 const f=fixture();await ready(f);
 const run='77777777-7777-4777-8777-777777777777',jobId='88888888-8888-4888-8888-888888888888';
 f.db.sqlite.prepare("INSERT INTO calling_runs(tenant_id,id,campaign_id,state,created_by,created_at,updated_at) VALUES(?,?,?,'completed','client-a',?,?)").run(T,run,C,AT,AT);
 f.db.sqlite.prepare("INSERT INTO calling_jobs(tenant_id,id,run_id,lead_id,state,created_at,updated_at) VALUES(?,?,?,?,'completed',?,?)").run(T,jobId,run,L,AT,AT);
 f.db.sqlite.prepare("INSERT INTO scripted_call_results(tenant_id,job_id,session_id,answers_json,saved_to_lead,captured_at) VALUES(?,?,'session',?,1,?)").run(T,jobId,JSON.stringify({propertyType:'plot',location:'Raipur',budgetInr:3000000}),AT);
 const rules=publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get());
 assert.equal(await reconcileAcceptedCalls(f.env,f.member,f.db,rules,{now:NOW}),1);
 assert.equal(await reconcileAcceptedCalls(f.env,f.member,f.db,rules,{now:NOW}),0);
 assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM whatsapp_messages').get().n,1);
 const m=f.db.sqlite.prepare('SELECT * FROM whatsapp_messages').get();f.db.sqlite.prepare('UPDATE leads SET budget_max_inr=1000000,updated_at=?').run(iso(NOW+1));let network=0;
 const result=await dispatchMessage(f.env,f.member,f.db,f.control.sqlite.prepare('SELECT * FROM whatsapp_connections').get(),rules,m,{now:NOW+600000,fetcher:async()=>{network++;}});
 assert.equal(result.sent,false);assert.equal(network,0);assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages').get().status,'review_required');
});
test('newly enabled rules never sweep historical calls and unbound visits never invent project',async()=>{
 const f=fixture();await ready(f);
 f.db.sqlite.prepare("INSERT INTO site_visits(tenant_id,id,lead_id,scheduled_at,status,created_at) VALUES(?,?,?,?,'confirmed',?)").run(T,V,L,iso(NOW+3600000),AT);
 await job(f); // A lead's property message is NOT a visit property assignment.
 const rules={...publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get()),visitReminderEnabled:true};
 assert.equal(await reconcileVisits(f.env,f.member,f.db,rules,{now:NOW}),0);
 assert.equal(leadPreferences({budget_max_inr:1000000,preferred_location:'Durg'},{budgetInr:3000000,location:'Raipur'}).budgetInr,1000000);
});
test('one cron invocation remains below the 50-query budget and sends at most one message',async()=>{
 const f=fixture();await ready(f);await job(f);await job(f);
 f.db.reset();f.control.reset();let sent=0;
 await runWhatsAppCron(f.env,{now:NOW,maxSends:100,maxTenants:100,fetcher:async(url,init)=>{if(init.method==='GET')return templateResponse();sent++;return Response.json({messages:[{id:'wamid.bounded'}]});}});
 assert.equal(sent,1);assert.ok(f.db.queries+f.control.queries<=50,`queries=${f.db.queries+f.control.queries}`);
});
test('a signed STOP racing with manual reply prevents the final paid-send claim',async()=>{
 const f=fixture();await ready(f);
 await signedWebhook(f,{messages:[{id:'question-before-reply',from:'919876543210',timestamp:String(NOW/1000),type:'text',text:{body:'What is the location?'}}]});
 const original=f.control.prepare.bind(f.control);let injected=false,network=0;
 f.control.prepare=sql=>{
  const statement=original(sql);
  if(sql==='SELECT * FROM whatsapp_connections WHERE tenant_id=?')return {bind(...args){const bound=statement.bind(...args);return {...bound,async first(){const row=await bound.first();if(!injected){injected=true;await signedWebhook(f,{messages:[{id:'race-stop',from:'919876543210',timestamp:String(NOW/1000),type:'text',text:{body:'STOP'}}]});}return row;}};}};
  return statement;
 };
 const response=await handleWhatsAppRequest(request({tenantId:T,action:'reply',leadId:L,text:'Here are the property details.'}),f.env,user,{now:NOW,fetcher:async()=>{network++;return Response.json({messages:[{id:'must-not-send'}]});}});
 assert.equal(response.status,409);assert.equal(network,0);assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) AS n FROM whatsapp_messages WHERE kind='reply'").get().n,0);
});
test('manual reply is submitted inside the window, with a durable idempotency key',async()=>{
 const f=fixture();await ready(f);await signedWebhook(f,{messages:[{id:'reply-window',from:'919876543210',timestamp:String(NOW/1000),type:'text',text:{body:'Please help'}}]});
 const data={tenantId:T,action:'reply',leadId:L,text:'Our salesperson will help you.',requestId:crypto.randomUUID()};let calls=0;
 const opts={now:NOW,fetcher:async()=>{calls++;return Response.json({messages:[{id:'wamid.human-reply'}]});}};
 assert.equal((await handleWhatsAppRequest(request(data),f.env,user,opts)).status,200);
 assert.equal((await handleWhatsAppRequest(request(data),f.env,user,opts)).status,200);assert.equal(calls,1);
});
test('visit time changes during template verification prevent stale reminder delivery',async()=>{
 const f=fixture(),connection=await ready(f),visitAt=iso(NOW+3600000);
 f.db.sqlite.prepare("INSERT INTO site_visits(tenant_id,id,lead_id,scheduled_at,status,created_at) VALUES(?,?,?,?,'confirmed',?)").run(T,V,L,visitAt,AT);
 const m=await job(f,{kind:'visit_reminder',visitId:V,payload:{visitAt}});let posts=0;
 const result=await dispatchMessage(f.env,f.member,f.db,connection,publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get()),m,{now:NOW,fetcher:async(url,init)=>{
  if(init.method==='GET'){f.db.sqlite.prepare('UPDATE site_visits SET scheduled_at=?').run(iso(NOW+7200000));return Response.json({data:[{id:'123',name:'property_details',status:'APPROVED',language:'hi',category:'UTILITY',components:[{type:'BODY',text:template().body}]}]});}
  posts++;return Response.json({messages:[{id:'never'}]});
 }});
 assert.equal(result.sent,false);assert.equal(posts,0);
});
test('manual reminder and cancellation prevent duplicate automatic reminders for same visit time',async()=>{
 const f=fixture();await ready(f);const visitAt=iso(NOW+3600000);
 f.db.sqlite.prepare("INSERT INTO site_visits(tenant_id,id,lead_id,scheduled_at,status,created_at) VALUES(?,?,?,?,'confirmed',?)").run(T,V,L,visitAt,AT);
 const m=await job(f,{kind:'visit_reminder',visitId:V,payload:{visitAt}}),rules={...publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get()),visitReminderEnabled:true};
 assert.equal(await reconcileVisits(f.env,f.member,f.db,rules,{now:NOW}),0);
 f.db.sqlite.prepare("UPDATE whatsapp_messages SET status='cancelled' WHERE id=?").run(m.id);
 assert.equal(await reconcileVisits(f.env,f.member,f.db,rules,{now:NOW}),0);
});
test('Meta-paused templates are checked before submission, not trusted from cached approval',async()=>{
 const f=fixture(),connection=await ready(f),m=await job(f);let posts=0;
 const result=await dispatchMessage(f.env,f.member,f.db,connection,publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get()),m,{now:NOW,fetcher:async(url,init)=>{
  if(init.method==='GET')return Response.json({data:[{id:'123',name:'property_details',status:'PAUSED',language:'hi',category:'MARKETING',components:[{type:'BODY',text:template().body}]}]});
  posts++;return Response.json({messages:[{id:'never'}]});
 }});
 assert.equal(result.sent,false);assert.equal(posts,0);assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages').get().status,'pending_setup');
});
test('manual schedule uses a stable request ID and reconciles retry without creating a second row',async()=>{
 const f=fixture();await ready(f);
 const data={tenantId:T,action:'schedule',requestId:crypto.randomUUID(),leadId:L,campaignId:C,propertyId:P,kind:'property_details',dueAt:AT};
 const one=await handleWhatsAppRequest(request(data),f.env,user,{now:NOW});const first=await one.json();assert.equal(one.status,201);
 const two=await handleWhatsAppRequest(request(data),f.env,user,{now:NOW+120000});const second=await two.json();assert.equal(two.status,200);assert.equal(second.id,first.id);
 assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM whatsapp_messages').get().n,1);
 assert.equal((await handleWhatsAppRequest(request({...data,kind:'followup'}),f.env,user,{now:NOW})).status,409);
});
test('large signed STOP batches resume from durable cursor below 50 queries on every retry',async t=>{
 const f=fixture();await ready(f);
 const messages=Array.from({length:12},(_,i)=>{
  const mobile=i?'+91'+String(9000000000+i):'+919876543210';
  if(i)f.db.sqlite.prepare("INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,created_at,updated_at) VALUES(?,?,'Batch customer',?,'website',?,?)").run(T,crypto.randomUUID(),mobile,AT,AT);
  return {id:'batched-stop-'+i,from:mobile.slice(1),timestamp:String(NOW/1000),type:'text',text:{body:'STOP'}};
 });
 let status=503,tries=0,maxQueries=0;
 while(status!==200&&tries++<10){f.db.reset();f.control.reset();const r=await signedWebhook(f,{messages});status=r.status;const count=f.db.queries+f.control.queries;maxQueries=Math.max(maxQueries,count);assert.ok(count<=50,'batch query count '+count);}
 assert.equal(status,200);assert.equal(tries,4);assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM whatsapp_inbound_messages').get().n,12);
 assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) AS n FROM leads WHERE consent_status='denied'").get().n,12);
 const batch=f.db.sqlite.prepare("SELECT cursor,processed_at,payload_json FROM whatsapp_event_receipts WHERE event_key LIKE 'batch:%'").get();assert.equal(batch.cursor,12);assert.ok(batch.processed_at);assert.equal(batch.payload_json,'{}');
 assert.ok(maxQueries<=50);
 t.diagnostic('Maximum D1 queries per signed STOP batch attempt: '+maxQueries);
});
test('50 status events also make durable progress without repeating all earlier SQL writes',async()=>{
 const f=fixture();await ready(f);
 const statuses=Array.from({length:50},(_,i)=>({id:'wamid.batch.'+i,status:'delivered',timestamp:String(NOW/1000),recipient_id:'919876543210'}));
 let status=503,tries=0;
 while(status!==200&&tries++<20){f.db.reset();f.control.reset();status=(await signedWebhook(f,{statuses})).status;assert.ok(f.db.queries+f.control.queries<=50);}
 assert.equal(status,200);assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) AS n FROM whatsapp_event_receipts WHERE event_key LIKE 'status:%'").get().n,50);
});
test('pending signed customer messages block dispatch until their durable batch tail is processed',async()=>{
 const f=fixture(),connection=await ready(f),m=await job(f);
 const pending=[{kind:'message',value:{id:'pending-stop',from:'919876543210',timestamp:String(NOW/1000),type:'text',text:{body:'STOP'}}}];
 f.db.sqlite.prepare('INSERT INTO whatsapp_event_receipts(tenant_id,event_key,received_at,payload_json) VALUES(?,?,?,?)').run(T,'batch:verified-test',AT,JSON.stringify(pending));
 let network=0;const r=await dispatchMessage(f.env,f.member,f.db,connection,publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get()),m,{now:NOW,fetcher:async()=>{network++;}});
 assert.equal(r.sent,false);assert.equal(network,0);
});
test('worst-case queue dispatch with accepted call, visit, brochure and status replay stays below 50 queries',async t=>{
 const f=fixture();await ready(f);
 f.db.sqlite.prepare("UPDATE whatsapp_rules SET second_enabled=1,visit_reminder_enabled=1,visit_template_name='property_details'").run();
 f.db.sqlite.prepare("INSERT INTO property_assets(tenant_id,id,property_id,kind,file_name,content_type,size_bytes,object_key,created_by,created_at) VALUES(?,?,?,'brochure','brochure.pdf','application/pdf',100,'property/test/brochure.pdf','client-a',?)").run(T,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',P,AT);
 for(let i=0;i<2;i++){
  const old=await job(f,{dueAt:iso(NOW-3600000),sourceKey:'manual:old-'+i});
  f.db.sqlite.prepare("UPDATE whatsapp_messages SET status='submitted',provider_message_id=? WHERE id=?").run('wamid.old.'+i,old.id);
  f.db.sqlite.prepare('INSERT INTO whatsapp_event_receipts(tenant_id,event_key,received_at,payload_json) VALUES(?,?,?,?)').run(T,'status:old-'+i,AT,JSON.stringify({id:'wamid.old.'+i,status:'delivered',at:AT,recipient:'919876543210'}));
 }
 const visitAt=iso(NOW+3600000);
 f.db.sqlite.prepare("INSERT INTO site_visits(tenant_id,id,lead_id,scheduled_at,status,created_at) VALUES(?,?,?,?,'confirmed',?)").run(T,V,L,visitAt,AT);
 await job(f,{kind:'visit_reminder',visitId:V,status:'cancelled',payload:{visitAt:iso(NOW+1800000)},dueAt:iso(NOW+1800000)});
 const run='77777777-7777-4777-8777-777777777777',jobId='88888888-8888-4888-8888-888888888888';
 f.db.sqlite.prepare("INSERT INTO calling_runs(tenant_id,id,campaign_id,state,created_by,created_at,updated_at) VALUES(?,?,?,'completed','client-a',?,?)").run(T,run,C,AT,AT);
 f.db.sqlite.prepare("INSERT INTO calling_jobs(tenant_id,id,run_id,lead_id,state,created_at,updated_at) VALUES(?,?,?,?,'completed',?,?)").run(T,jobId,run,L,AT,AT);
 f.db.sqlite.prepare("INSERT INTO scripted_call_results(tenant_id,job_id,session_id,answers_json,saved_to_lead,captured_at) VALUES(?,?,'session',?,1,?)").run(T,jobId,JSON.stringify({propertyType:'plot',location:'Raipur',budgetInr:3000000}),AT);
 await job(f,{dueAt:iso(NOW-1000)});
 f.db.reset();f.control.reset();let posts=0;
 let acknowledged=0;
 const queueBatch={queue:WHATSAPP_TICK_QUEUE,messages:[{body:{version:2,type:'ar3d.whatsapp.tick',slotStartMs:NOW,pass:0},ack(){acknowledged++;},retry(){throw Error('unexpected retry');}}]};
 const result=await handleWhatsAppQueue(queueBatch,f.env,{now:NOW,fetcher:async(url,init)=>{
  if(init.method==='GET')return Response.json({data:[{id:'123',name:'property_details',status:'APPROVED',language:'hi',category:'MARKETING',components:[{type:'HEADER',format:'DOCUMENT'},{type:'BODY',text:template().body}]}]});
  posts++;return Response.json({messages:[{id:'wamid.worst-case'}]});
 }});
 const queries=f.db.queries+f.control.queries;
 assert.equal(posts,1);assert.equal(result.whatsappQueue.processed,1);assert.equal(acknowledged,1);assert.ok(queries<=50,'queries='+queries);
 t.diagnostic('Worst-case WhatsApp queue D1 queries, including tick dedupe and post-ack replay: '+queries);
});
test('stale accepted calls and missing permission become visible review tasks, never scheduled sends',async()=>{
 for(const mode of ['staff_edit','newer_call','missing_permission']){
  const f=fixture();await ready(f);
  const run='77777777-7777-4777-8777-777777777777',jobId='88888888-8888-4888-8888-888888888888';
  f.db.sqlite.prepare("INSERT INTO calling_runs(tenant_id,id,campaign_id,state,created_by,created_at,updated_at) VALUES(?,?,?,'completed','client-a',?,?)").run(T,run,C,AT,AT);
  f.db.sqlite.prepare("INSERT INTO calling_jobs(tenant_id,id,run_id,lead_id,state,created_at,updated_at) VALUES(?,?,?,?,'completed',?,?)").run(T,jobId,run,L,AT,AT);
  f.db.sqlite.prepare("INSERT INTO scripted_call_results(tenant_id,job_id,session_id,answers_json,saved_to_lead,captured_at) VALUES(?,?,'original-session',?,1,?)").run(T,jobId,JSON.stringify({propertyType:'plot',location:'Raipur',budgetInr:3000000}),AT);
  if(mode==='staff_edit')f.db.sqlite.prepare('UPDATE leads SET updated_at=?,plot_size_preference=?').run(iso(NOW+1000),'5000 sqft');
  if(mode==='newer_call')f.db.sqlite.prepare('UPDATE leads SET requirements_json=?').run(JSON.stringify({scriptedCallPilot:{id:'newer-session',answers:{propertyType:'flat'}}}));
  if(mode==='missing_permission')f.db.sqlite.prepare('DELETE FROM whatsapp_permissions').run();
  const rules=publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get());
  assert.equal(await reconcileAcceptedCalls(f.env,f.member,f.db,rules,{now:NOW+2000}),0);
  const message=f.db.sqlite.prepare('SELECT status,reason FROM whatsapp_messages').get();assert.equal(message.status,'review_required');
  assert.match(message.reason,mode==='missing_permission'?/permission record/:/record changed/);
  assert.equal(await reconcileAcceptedCalls(f.env,f.member,f.db,rules,{now:NOW+3000}),0);
  assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM whatsapp_messages').get().n,1);
 }
});
test('global webhook cursor reaches all 13 connected groups and blocks unspooled pending senders',async t=>{
 const f=fixture();await ready(f);const changes=[],clients=[];
 for(let i=0;i<13;i++){
  const tenantId=i?crypto.randomUUID():T,leadId=i?crypto.randomUUID():L,phoneId=String(987654321+i),mobile=i?'+91'+String(9000000000+i):'+919876543210';
  if(i){
   f.control.sqlite.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?,?,?,'starter','shared','active',?,?)").run(tenantId,'webhook-client-'+i,'Client '+i,AT,AT);
   const credentials=await encryptCredentials(f.env,tenantId,{accessToken:'test-token-'.repeat(8),appSecret:'a'.repeat(32)});
   f.control.sqlite.prepare("INSERT INTO whatsapp_connections(tenant_id,messaging_account_id,phone_number_id,display_phone,status,credentials_ciphertext,verify_token_hash,webhook_verified_at,connected_at,updated_at) VALUES(?,'123456789',?,?,'connected',?,?,?,?,?)").run(tenantId,phoneId,mobile,credentials,'verify-'+i,AT,AT,AT);
   f.db.sqlite.prepare("INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,created_at,updated_at) VALUES(?,?,'Customer',?,'website',?,?)").run(tenantId,leadId,mobile,AT,AT);
  }
  clients.push({tenantId,leadId,phoneId,mobile});
  changes.push({field:'messages',value:{metadata:{phone_number_id:phoneId},messages:[{id:'multi-client-stop-'+i,from:mobile.slice(1),timestamp:String(NOW/1000),type:'text',text:{body:'STOP'}}]}});
 }
 const payload={object:'whatsapp_business_account',entry:[{id:'123456789',changes}]};
 f.db.reset();f.control.reset();let response=await signedEnvelope(f,payload),tries=1,maxQueries=f.db.queries+f.control.queries;assert.equal(response.status,503);assert.ok(maxQueries<=50);
 const last=clients.at(-1);
 assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM whatsapp_event_receipts WHERE tenant_id=?').get(last.tenantId).n,0,'group13 has not reached its CRM spool yet');
 f.db.sqlite.prepare('INSERT INTO whatsapp_threads(tenant_id,lead_id,paused,last_inbound_at,updated_at) VALUES(?,?,1,?,?)').run(last.tenantId,last.leadId,AT,AT);
 let sends=0;
 const reply=await sendReply(f.env,{tenant_id:last.tenantId,storage_mode:'shared',display_name:'Client13'},f.db,{leadId:last.leadId,text:'Please see these details'},user,{now:NOW,fetcher:async()=>{sends++;return Response.json({messages:[{id:'never'}]});}});
 assert.equal(reply.status,409);assert.equal(sends,0);
 while(response.status!==200&&tries++<20){f.db.reset();f.control.reset();response=await signedEnvelope(f,payload);const count=f.db.queries+f.control.queries;maxQueries=Math.max(maxQueries,count);assert.ok(count<=50,'queries='+count);}
 assert.equal(response.status,200);assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) AS n FROM leads WHERE consent_status='denied'").get().n,13);
 const global=f.control.sqlite.prepare('SELECT next_group,group_count,processed_at,pending_phone_ids_json FROM whatsapp_webhook_batches').get();assert.equal(global.next_group,13);assert.equal(global.group_count,13);assert.ok(global.processed_at);assert.ok(!global.pending_phone_ids_json.includes(last.mobile));
 f.db.reset();f.control.reset();assert.equal((await signedEnvelope(f,payload)).status,200);assert.equal(f.db.queries+f.control.queries,1);
 t.diagnostic('13 connected groups completed in '+tries+' attempts; maximum queries='+maxQueries);
});
test('36 unknown phone groups cannot starve the known STOP at the end of a valid batch',async()=>{
 const f=fixture();await ready(f);
 const unknown=Array.from({length:36},(_,i)=>({field:'messages',value:{metadata:{phone_number_id:String(800000000+i)},messages:[{id:'unknown-'+i,from:'919111111111',timestamp:String(NOW/1000),type:'text',text:{body:'STOP'}}]}}));
 const known={field:'messages',value:{metadata:{phone_number_id:'987654321'},messages:[{id:'known-after-unknowns',from:'919876543210',timestamp:String(NOW/1000),type:'text',text:{body:'STOP'}}]}};
 const payload={object:'whatsapp_business_account',entry:[{id:'123456789',changes:unknown.slice(0,20)},{id:'123456789',changes:[...unknown.slice(20),known]}]};
 f.db.reset();f.control.reset();const response=await signedEnvelope(f,payload);assert.equal(response.status,200);assert.ok(f.db.queries+f.control.queries<=50);
 assert.equal(f.db.sqlite.prepare('SELECT consent_status FROM leads WHERE tenant_id=? AND id=?').get(T,L).consent_status,'denied');
 assert.equal(f.control.sqlite.prepare('SELECT next_group FROM whatsapp_webhook_batches').get().next_group,37);
});

// A pending configuration must not monopolize the single per-tick send slot.
test('ready WhatsApp messages are not starved by older pending-setup messages',async()=>{
 const f=fixture();await ready(f);
 const older=await job(f,{status:'pending_setup',dueAt:iso(NOW-60000)});
 const readyMessage=await job(f,{status:'scheduled',dueAt:iso(NOW-30000)});
 let posts=0;
 const result=await runWhatsAppCron(f.env,{now:NOW,fetcher:async(_url,init)=>{
  if(init.method==='GET')return templateResponse();
  posts++;return Response.json({messages:[{id:'wamid.fair-queue'}]});
 }});
 assert.equal(result.whatsapp.submitted,1);assert.equal(posts,1);
 assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages WHERE id=?').get(readyMessage.id).status,'submitted');
 assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages WHERE id=?').get(older.id).status,'pending_setup');
});

test('Meta bearer requests reject redirects, oversized streams, invalid UTF-8 and ambiguous error responses',async()=>{
 const path='/123456789/messages',post={method:'POST',body:{}};
 let reads=0,cancelled=false;
 const redirected=await assert.rejects(graphRequest(path,'synthetic-token',{...post,fetcher:async(url,opts)=>{
  reads++;assert.match(url,/^https:\/\/graph\.facebook\.com\//);assert.equal(opts.redirect,'manual');
  return new Response(null,{status:302,headers:{Location:'https://untrusted.invalid/'}});
 }}),e=>!e.definitive);
 assert.equal(reads,1);
 const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(1048576));c.enqueue(new Uint8Array(1));},cancel(){cancelled=true;}});
 for(const response of [
  new Response(stream,{headers:{'Content-Type':'application/json'}}),
  new Response(Uint8Array.of(0x7b,0xff,0x7d),{headers:{'Content-Type':'application/json'}}),
  new Response('{"messages":[]}',{headers:{'Content-Type':'text/html'}}),
  Response.json([], {status:200}),Response.json({}, {status:400}),
  Response.json({error:{code:190}}, {status:408})
 ]){
  await assert.rejects(graphRequest(path,'synthetic-token',{...post,fetcher:async()=>response}),e=>!e.definitive);
 }
 assert.equal(cancelled,true);
 for(const bad of ['/123456789/messages#x','/123456789/messages?x=1','/123456789/phone_numbers','/123456789/phone_numbers?x=1#fragment','/123456789/messages?x=1/../phone_numbers']){
  await assert.rejects(graphRequest(bad,'synthetic-token',{...post,fetcher:async()=>assert.fail('invalid endpoint must not access network')}),/invalid Meta endpoint/);
 }
});
function verifiedAdmin(f){
 const a={id:'wa-admin',globalRole:'super_admin',token_hash:'a'.repeat(64)};
 const db=f.control.sqlite;
 db.prepare("INSERT INTO human_users(id,email,password_salt,password_hash,password_iterations,global_role,created_at,updated_at) VALUES(?,'wa-admin@example.invalid','salt','hash',300000,'super_admin',?,?)").run(a.id,AT,AT);
 db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(a.token_hash,a.id,AT,NOW+86400000);
 db.prepare('INSERT INTO human_mfa_settings(user_id,secret_ciphertext,secret_iv,enabled_at,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(a.id,'c'.repeat(72),'i'.repeat(24),AT,AT,AT);
 return a;
}
test('WhatsApp credential and template writes recheck admin authorization and connection revision after network reads',async()=>{
 for(const mode of ['disabled','revoked','reconnected','paused','connect']){
  const f=fixture(),a=verifiedAdmin(f),connection=await ready(f),db=f.control.sqlite;
  const action=mode==='connect'?'connect':mode==='paused'?'resume_connection':'sync_templates';
  if(mode==='disabled')db.prepare("UPDATE human_users SET status='disabled' WHERE id=?").run(a.id);
  if(mode==='paused')db.prepare("UPDATE whatsapp_connections SET status='paused' WHERE tenant_id=?").run(T);
  let reads=0;
  const data={tenantId:T,action,...(action==='connect'?{messagingAccountId:'123456789',phoneNumberId:'987654321',accessToken:'synthetic-token-12345678901234567890',appSecret:'a'.repeat(32)}:{})};
  const r=await handleWhatsAppRequest(request(data),f.env,a,{now:NOW,fetcher:async(url,opts)=>{
   reads++;assert.equal(opts.redirect,'manual');
   if(mode==='revoked')db.prepare('UPDATE human_sessions SET revoked_at=? WHERE user_id=?').run(AT,a.id);
   if(['reconnected','connect'].includes(mode))db.prepare("UPDATE whatsapp_connections SET revision=revision+1,templates_json='[]' WHERE tenant_id=?").run(T);
   if(mode==='paused')db.prepare("UPDATE whatsapp_connections SET revision=revision+1,status='paused' WHERE tenant_id=?").run(T);
   if(url.includes('/phone_numbers'))return Response.json({data:[{id:'987654321',status:'CONNECTED',code_verification_status:'VERIFIED'}]});
   return templateResponse();
  }});
  assert.equal(r.status,['disabled','revoked'].includes(mode)?403:409,mode+': '+await r.clone().text());
  assert.equal(reads,mode==='disabled'?0:['paused','connect'].includes(mode)?2:1);
  const saved=db.prepare('SELECT * FROM whatsapp_connections WHERE tenant_id=?').get(T);
  assert.equal(saved.credentials_ciphertext,connection.credentials_ciphertext);
  if(['reconnected','connect'].includes(mode))assert.equal(saved.templates_json,'[]');
  if(mode==='paused')assert.equal(saved.status,'paused');
 }
});
test('a template cache refresh racing a reconnect cannot overwrite the new account or POST',async()=>{
 const f=fixture(),connection=await ready(f),m=await job(f),rules=publicRules(f.db.sqlite.prepare('SELECT * FROM whatsapp_rules').get());
 let posts=0;
 const result=await dispatchMessage(f.env,f.member,f.db,connection,rules,m,{now:NOW,fetcher:async(url,opts)=>{
  if(opts.method==='POST'){posts++;return Response.json({messages:[{id:'never'}]});}
  f.control.sqlite.prepare("UPDATE whatsapp_connections SET revision=revision+1,templates_json='[]' WHERE tenant_id=?").run(T);
  return Response.json({data:[{id:'123',name:'property_details',status:'APPROVED',language:'hi',category:'MARKETING',components:[{type:'BODY',text:'Updated '+template().body}]}]});
 }});
 assert.equal(result.sent,false);assert.equal(posts,0);assert.equal(f.control.sqlite.prepare('SELECT templates_json FROM whatsapp_connections WHERE tenant_id=?').get(T).templates_json,'[]');
 assert.equal(f.db.sqlite.prepare('SELECT status FROM whatsapp_messages WHERE id=?').get(m.id).status,'pending_setup');
});

test('one platform setup onboards client numbers using scoped Meta signup codes',async()=>{
 const f=fixture(), admin=verifiedAdmin(f);
 const settings={action:'platform_settings',appId:'12345000',configId:'23456000',appSecret:'b'.repeat(32)};
 const call=(data,actor=user,opts={})=>handleWhatsAppRequest(request(data),f.env,actor,{now:NOW,...opts});
 assert.equal((await call(settings)).status,403);
 const configured=await (await call(settings,admin)).json();
 assert.equal(configured.configured,true);
 const url=new URL(configured.webhookUrl);
 url.search=new URLSearchParams({'hub.mode':'subscribe','hub.challenge':'123','hub.verify_token':configured.verifyToken});
 assert.equal(await (await handleWhatsAppWebhook(new Request(url),f.env)).text(),'123');
 const overview=await (await handleWhatsAppRequest(request({tenantId:T},'GET'),f.env,user,{now:NOW})).json();
 assert.deepEqual(overview.setup.signup,{appId:settings.appId,configId:settings.configId});
 assert.ok(!JSON.stringify(overview).includes(settings.appSecret));
 const data={action:'finish_signup',tenantId:T,code:'single-use-code',messagingAccountId:'123456789',phoneNumberId:'987654321',pin:'543210'};
 const endpoints=[];
 const fetcher=async(url,options)=>{
  endpoints.push(new URL(url).pathname.split('/').pop());
  if(url.endsWith('/access_token')){
   assert.equal(options.body.get('client_secret'),settings.appSecret);
   return Response.json({access_token:'tenant-specific-code-exchange-token'});
  }
  if(url.includes('/phone_numbers?'))return Response.json({data:[{id:data.phoneNumberId,display_phone_number:'+919876543210',status:'PENDING',code_verification_status:'VERIFIED'}]});
  if(url.endsWith('/register'))assert.equal(JSON.parse(options.body).pin,data.pin);
  if(url.includes('/message_templates?'))return templateResponse();
  return Response.json({success:true});
 };
 assert.equal((await call({...data,tenantId:OTHER},user,{fetcher})).status,403);
 assert.deepEqual(endpoints,[]);
 const connected=await call(data,user,{fetcher});
 assert.deepEqual(await connected.json(),{saved:true});
 assert.deepEqual(endpoints,['access_token','phone_numbers','register','subscribed_apps','message_templates']);
 const stored=f.control.sqlite.prepare('SELECT * FROM whatsapp_connections').get();
 assert.equal(stored.tenant_id,T);
 assert.equal(stored.phone_number_id,data.phoneNumberId);
 assert.equal(stored.webhook_verified_at,null);
});

test('a simultaneous 16-client backlog routes each send once under repeated queue delivery', t=>checkBacklog(t,false));
test('a due message behind fifteen idle tenants reaches the provider within five minutes', t=>checkBacklog(t,true));

async function checkBacklog(t,sparse){
 const f=fixture();
 await ready(f);
 const senders=new Map([['987654321','919876543210']]);
 await job(f);
 for(let index=1;index<16;index++){
  const tenant=crypto.randomUUID(),sender=String(800000000+index),mobile=String(919000000000+index);
  if(!sparse)senders.set(sender,mobile);
  f.control.sqlite.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?,?,?,'starter','shared','active',?,?)").run(tenant,'tenant-'+index,'Fixture '+index,AT,AT);
  const cipher=await encryptCredentials(f.env,tenant,{accessToken:'fixture-token-'+index,appSecret:'a'.repeat(32)});
  f.control.sqlite.prepare("INSERT INTO whatsapp_connections(tenant_id,messaging_account_id,phone_number_id,display_phone,status,credentials_ciphertext,verify_token_hash,templates_json,webhook_verified_at,connected_at,updated_at) VALUES(?,?,?,?,'connected',?,?,?,?,?,?)").run(tenant,sender,sender,'+'+mobile,cipher,'hash'+index,JSON.stringify([template()]),AT,AT,AT);
  for(const table of ['leads','call_campaign_drafts','call_campaign_candidates','properties','campaign_property_settings','campaign_properties','whatsapp_permissions','whatsapp_rules']){
   const cols=f.db.sqlite.prepare('PRAGMA table_info('+table+')').all().map(row=>row.name);
   const select=cols.map(col=>col==='tenant_id'?'?':col);
   f.db.sqlite.prepare('INSERT INTO '+table+' ('+cols.join(',')+') SELECT '+select.join(',')+' FROM '+table+' WHERE tenant_id=?').run(tenant,T);
  }
  f.db.sqlite.prepare('UPDATE leads SET mobile_e164=? WHERE tenant_id=?').run('+'+mobile,tenant);
  if(!sparse)await job(f,{tenantId:tenant});
 }
 if(sparse)f.control.sqlite.prepare('UPDATE whatsapp_connections SET last_polled_at=? WHERE tenant_id=?').run(new Date(NOW-60000).toISOString(),T);
 const submissions=[],acceptedAt=[],pending=[];
 f.env.WHATSAPP_TICKS={async send(body){pending.push(structuredClone(body));}};
 const timed=process.env.AR3D_WA_TIMED_DRILL==='1';
 const start=performance.now();
 const wait=async ms=>{if(timed&&ms>0)await new Promise(resolve=>setTimeout(resolve,ms));};
 let clock=NOW,maxQueries=0,duplicates=0;
 async function advance(ms){
  await wait(ms);
  clock=timed?NOW+Math.floor(performance.now()-start):clock+ms;
 }
 const fetcher=async(url,init)=>{
  await advance(500); // simulated provider round trip
  if(init.method==='GET')return templateResponse();
  const sender=new URL(url).pathname.split('/').at(-2);
  submissions.push([sender,JSON.parse(init.body).to.replace(/^\+/,'')]);
  acceptedAt.push(clock);
  return Response.json({messages:[{id:'wamid.fixture.'+submissions.length}]});
 };
 // All are due just after the preceding cron. Exercise the real producer, consumer
 // and continuation messages, including queue wait and a duplicate of every pass.
 for(let minute=1;minute<=5&&submissions.length<senders.size;minute++){
  const scheduledTime=NOW+minute*60000;
  await advance(scheduledTime-clock);
  await enqueueWhatsAppTick({cron:'* * * * *',scheduledTime},f.env);
  let passes=0;
  while(pending.length){
   assert.ok(++passes<=4);
   await advance(2000);
   const batch={queue:WHATSAPP_TICK_QUEUE,messages:[{body:pending.shift(),ack(){},retry(){throw Error('unexpected retry')}}]};
   f.db.reset();f.control.reset();
   assert.equal((await handleWhatsAppQueue(batch,f.env,{now:clock,fetcher})).whatsappQueue.processed,1);
   duplicates+=(await handleWhatsAppQueue(batch,f.env,{now:clock,fetcher})).whatsappQueue.duplicates;
   maxQueries=Math.max(maxQueries,f.db.queries+f.control.queries);
  }
 }
 assert.deepEqual(submissions.sort(),[...senders].sort());
 assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) n FROM whatsapp_messages WHERE status='submitted'").get().n,senders.size);
 assert.equal(duplicates,16);
 const latest=Math.max(...acceptedAt)-NOW;
 assert.ok(latest<=300000,'last provider submission took '+latest+'ms');
 assert.ok(maxQueries<=50);
 t.diagnostic('16 clients; first/last mock provider acceptance in ms: '+(acceptedAt[0]-NOW)+'/'+latest+'; duplicates suppressed: '+duplicates+'; max D1 queries incl. replay: '+maxQueries);
}

test('reviewed custom property mapping schedules once, honors permission and sends exact property links',async()=>{
 for(const variant of ['ok','missing_permission','changed','negative','removed_candidate']){
  const f=fixture(),connection=await ready(f),db=f.db.sqlite,id=crypto.randomUUID(),a=crypto.randomUUID();
  db.prepare("INSERT INTO property_assets(tenant_id,id,property_id,kind,file_name,content_type,size_bytes,object_key,active,created_by,created_at) VALUES(?,?,?,'brochure','brochure.pdf','application/pdf',100,?,1,'client-a',?)").run(T,a,P,'brochure/'+a,AT);
  const m={campaignId:C,propertyId:P,propertyRevision:1,propertyName:'Green Estate',interestField:'interest'};
  const j={tenant_id:T,id,lead_id:L,agent_id:crypto.randomUUID(),revision:1,config_sha256:'a'.repeat(64),manifest_sha256:'b'.repeat(64),purpose_code:'property_information',max_seconds:120,language:'hi',destination:'+919876543210',lead_updated_at:AT,review_sha256:'c'.repeat(64),consent_ref:'web-consent',dnd_ref:'dnd-evidence',provider_ref:'provider-approval',provider_account_id:'test-account',caller:'+918000000001',reviewed_by:'admin',reviewed_at:NOW,review_expires_at:NOW+3600000,updated_at:NOW};
  const keys=Object.keys(j);db.prepare('INSERT INTO ai_behavior_call_jobs('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')').run(...Object.values(j));
  db.prepare("UPDATE ai_behavior_call_jobs SET state='authorized',actor_id='client-a',authorized_at=?,release_expires_at=?,updated_at=? WHERE id=?").run(NOW+1,NOW+360000,NOW+1,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='claiming',claimed_at=?,updated_at=? WHERE id=?").run(NOW+2,NOW+2,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='funded',updated_at=? WHERE id=?").run(NOW+3,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='claimed',session_id=?,updated_at=? WHERE id=?").run(crypto.randomUUID(),NOW+4,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='posting',updated_at=? WHERE id=?").run(NOW+5,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='receipt',request_id=?,call_uuid=?,hangup_at=?,billed_seconds=60,connected_seconds=35,reported_amount='0.01',result='completed',result_json=?,verified_at=?,updated_at=? WHERE id=?").run(crypto.randomUUID(),crypto.randomUUID(),NOW+35000,JSON.stringify({status:'completed',fields:{interest:variant==='negative'?'no':'yes'},skipped:[],effects:[],propertyFollowup:m}),NOW+60000,NOW+60000,id);
  db.prepare("UPDATE ai_behavior_call_jobs SET state='settled',updated_at=? WHERE id=?").run(NOW+60001,id);
  if(variant==='missing_permission')db.prepare('DELETE FROM whatsapp_permissions').run();
  const rules=publicRules(db.prepare('SELECT * FROM whatsapp_rules').get()),t=NOW+60002;
  const eligible=['ok','changed','removed_candidate'].includes(variant);
  assert.equal(await reconcileBehaviorPropertyFollowups(f.env,f.member,f.db,rules,{now:t}),eligible?1:0);
  assert.equal(await reconcileBehaviorPropertyFollowups(f.env,f.member,f.db,rules,{now:t}),0);
  const msg=db.prepare('SELECT * FROM whatsapp_messages').get();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM whatsapp_messages').get().n,1);
  if(!eligible){assert.equal(msg.status,'review_required');continue}
  assert.equal(msg.campaign_id,C);assert.equal(msg.property_id,P);assert.equal(msg.source_key,'behavior:'+id+':first');
  if(variant==='changed')db.prepare('UPDATE properties SET revision=2').run();
  if(variant==='removed_candidate')db.prepare('DELETE FROM call_campaign_candidates').run();
  let payload,posts=0;
  const result=await dispatchMessage(f.env,f.member,f.db,connection,rules,msg,{now:Date.parse(msg.due_at)+1,origin:'https://aicalling.ar3dstudio.in',fetcher:async(url,init)=>{if(init.method==='GET')return templateResponse();posts++;payload=JSON.parse(init.body);return Response.json({messages:[{id:'wamid.custom-property'}]})}});
  assert.equal(result.sent,variant==='ok');assert.equal(posts,variant==='ok'?1:0);
  if(variant==='ok'){assert.match(JSON.stringify(payload),/maps.google.com/);assert.match(JSON.stringify(payload),/property-media/);assert.equal(db.prepare('SELECT status FROM whatsapp_messages').get().status,'submitted')}
 }
});
