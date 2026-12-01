import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.mjs';
import {fixture,tid,at} from './helpers/calling-fixture.mjs';
import {assertCurrentPropertyKnowledge} from '../src/ai-behavior-property-knowledge.mjs';
import {newSession,COOKIE} from '../src/human-auth.mjs';
const endpoint='/v1/human/ai-behaviors',origin='https://app.example.invalid';
const other='77777777-7777-4777-8777-777777777777';
const call=(f,token,path=endpoint,method='GET',payload,validOrigin=true)=>worker.fetch(new Request(origin+path,{
 method,headers:{cookie:COOKIE+'='+token,...(validOrigin?{origin}:{}),...(payload?{'content-type':'application/json'}:{})},
 ...(payload?{body:JSON.stringify(payload)}:{})
}),f.env);
const config={schemaVersion:1,category:'Automobile service',purpose:'Service reminder',name:'Fictional AI',mode:'announcement',language:'en',greeting:'Hello, I am the AI assistant.',information:'Our service center is open on Monday.',questions:[],faq:[],closing:'Thank you.',voice:{delivery:'hybrid',speaker:'default',style:'friendly',pace:0.95,pauseMs:450,bargeIn:true}};
async function ok(response,status){assert.equal(response.status,status,await response.clone().text());return response.json()}
test('Super Admin custom behavior drafts are tenant scoped, immutable, versioned and rehearsable',async()=>{
 const f=fixture();
 try{
  const admin=await newSession(f.env.CONTROL_DB,'admin'),client=await newSession(f.env.CONTROL_DB,'client'),viewer=await newSession(f.env.CONTROL_DB,'viewer');
  f.c.db.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?, 'other','Other client','starter','shared','active',?,?)").run(other,at,at);
  const q='?tenantId='+tid;
  assert.equal((await call(f,client,endpoint+q)).status,200);
  assert.equal((await call(f,client,endpoint+'?tenantId='+other)).status,403);
  assert.equal((await call(f,viewer,endpoint,'POST',{tenantId:tid,config})).status,403);
  assert.equal((await call(f,admin,endpoint,'POST',{tenantId:tid,config},false)).status,403);
  assert.equal((await call(f,admin,endpoint,'POST',{tenantId:tid,config:{...config,callable:true}})).status,400);
  const v1=(await ok(await call(f,admin,endpoint,'POST',{tenantId:tid,config}),201)).version;
  assert.equal(v1.revision,1);assert.equal(v1.callable,false);
  const detail=endpoint+'/'+v1.id;
  assert.equal((await call(f,admin,detail+'?tenantId='+other)).status,404);
  assert.equal((await ok(await call(f,admin,endpoint+'?tenantId='+other),200)).agents.length,0);
  const config2={...config,information:'Our service center is open on Tuesday.'};
  const v2=(await ok(await call(f,admin,detail,'PATCH',{tenantId:tid,baseRevision:1,config:config2}),200)).version;
  assert.equal(v2.revision,2);assert.notEqual(v2.digest,v1.digest);
  assert.equal((await call(f,admin,detail,'PATCH',{tenantId:tid,baseRevision:1,config})).status,409);
  const history=await ok(await call(f,admin,detail+q+'&revision=1'),200);
  assert.equal(history.version.config.information,config.information);
  assert.equal(history.latestRevision,2);assert.deepEqual(history.history.map(v=>v.revision),[2,1]);
  const list=await ok(await call(f,admin,endpoint+q),200);
  assert.equal(list.agents.length,1);assert.equal(list.agents[0].revision,2);
  const p=await ok(await call(f,admin,detail+'/rehearse','POST',{tenantId:tid,revision:1,answers:[]}),200);
  assert.equal(p.status,'completed');assert.equal(p.version.revision,1);assert.ok(p.transcript.some(t=>t.text===config.information));
  assert.equal(p.providerRequests,0);assert.equal(p.crmMutations,0);assert.equal(p.walletCharges,0);
  assert.throws(()=>f.c.db.prepare("UPDATE ai_behavior_versions SET config_json='{}' WHERE tenant_id=?").run(tid),/immutable/);
  assert.throws(()=>f.c.db.prepare('DELETE FROM ai_behavior_versions WHERE tenant_id=?').run(tid),/immutable/);
  assert.throws(()=>f.c.db.prepare('INSERT INTO ai_behavior_versions SELECT tenant_id,agent_id,4,config_json,config_sha256,created_by,created_at FROM ai_behavior_versions WHERE tenant_id=? AND revision=2').run(tid),/advance once/);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_versions').get().n,2);
  for(const name of ['scripted_phone_pilots','calling_agent_publications','voice_call_routes','tenant_minute_holds','provider_cost_reservations'])assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM '+name).get().n,0,name);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,0);
  f.c.db.prepare("UPDATE human_mfa_settings SET enabled_at=? WHERE user_id='admin'").run(new Date(Date.now()+10000).toISOString());
  assert.equal((await call(f,admin,endpoint+q)).status,403);
 }finally{f.close()}
});

test('CRM property FAQ preview is read-only, tenant-scoped, role-gated, and excludes private and volatile fields',async()=>{
 const f=fixture();try{
  const admin=await newSession(f.env.CONTROL_DB,'admin'),client=await newSession(f.env.CONTROL_DB,'client');
  const id='33333333-3333-4333-8333-333333333333',otherId='44444444-4444-4444-8444-444444444444';
  f.c.db.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?, 'other','Other client','starter','shared','active',?,?)").run(other,at,at);
  const insert=f.r.db.prepare("INSERT INTO properties(tenant_id,id,name,property_type,city,locality,description,contact_name,contact_phone,price_basis,price_min_inr,price_max_inr,size_min,size_max,status,revision,last_write_id,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,'plot','Durg','Central Area','PRIVATE DESCRIPTION','Private Person','+919123456789','total',1234567,1234567,1000,1500,?,1,'write','admin','admin',?,?)");
  insert.run(tid,id,'Fictional Metro City','available',at,at);insert.run(other,otherId,'Other project','available',at,at);
  const base=endpoint+'/property-faq?tenantId='+tid;
  assert.equal((await call(f,client,base)).status,200);
  assert.equal((await call(f,client,endpoint+'/property-faq?tenantId='+other)).status,403);
  const list=await ok(await call(f,admin,base),200);assert.deepEqual(list.properties,[{id,name:'Fictional Metro City',revision:1}]);
  assert.equal((await call(f,admin,base+'&propertyId='+otherId+'&language=hi')).status,404);
  assert.equal((await call(f,admin,base+'&propertyId='+id+'&language=hi&tenantId='+tid)).status,400);
  const preview=await ok(await call(f,admin,base+'&propertyId='+id+'&language=hi'),200);
  assert.equal(preview.revision,1);assert.equal(preview.faq.length,2);assert.equal(preview.callsStarted,0);
  assert.deepEqual(preview.faq[0].propertySource,{propertyId:id,revision:1});
  assert.equal(await assertCurrentPropertyKnowledge(f.env.CRM_DB,tid,{faq:preview.faq}),true);
  await assert.rejects(assertCurrentPropertyKnowledge(f.env.CRM_DB,other,{faq:preview.faq}),/behavior_property_knowledge_stale/);
  assert.equal(preview.faq[0].context.topic,preview.faq[1].context.topic);assert.ok(preview.faq[1].context.followUps.includes('और इसका साइज?'));
  assert.match(JSON.stringify(preview),/Central Area/);assert.match(JSON.stringify(preview),/1000/);
  for(const forbidden of ['PRIVATE DESCRIPTION','Private Person','9123456789','1234567','Other project'])assert.equal(JSON.stringify(preview).includes(forbidden),false);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_versions').get().n,0);
  f.r.db.prepare("UPDATE properties SET status='sold',revision=2 WHERE tenant_id=? AND id=?").run(tid,id);
  await assert.rejects(assertCurrentPropertyKnowledge(f.env.CRM_DB,tid,{faq:preview.faq}),/behavior_property_knowledge_stale/);
  assert.equal(await assertCurrentPropertyKnowledge(f.env.CRM_DB,tid,{faq:[]}),true);
  assert.equal((await call(f,admin,base+'&propertyId='+id+'&language=hi')).status,404);
 }finally{f.close()}
});

test('client administrator drafts and rehearses without gaining review, provider or approved-version mutation authority',async()=>{
 const f=fixture();try{
  const client=await newSession(f.env.CONTROL_DB,'client'),viewer=await newSession(f.env.CONTROL_DB,'viewer'),admin=await newSession(f.env.CONTROL_DB,'admin');
  const created=await ok(await call(f,client,endpoint,'POST',{tenantId:tid,config}),201);
  const id=created.version.id,detail=endpoint+'/'+id,q='?tenantId='+tid;
  assert.equal(created.version.callable,false);
  assert.equal((await ok(await call(f,client,detail+q),200)).version.draftEditable,true);
  assert.equal((await call(f,viewer,detail+q)).status,403);
  assert.equal((await call(f,client,detail,'PATCH',{tenantId:tid,baseRevision:1,config},false)).status,403);
  const v2=(await ok(await call(f,client,detail,'PATCH',{tenantId:tid,baseRevision:1,config:{...config,information:'We open on Tuesday.'}}),200)).version;
  const rehearse=await ok(await call(f,client,detail+'/rehearse','POST',{tenantId:tid,revision:2,answers:[]}),200);
  assert.equal(rehearse.providerRequests,0);assert.equal(rehearse.walletCharges,0);
  const voice='/v1/human/ai-behavior-voice/'+id+'/2';
  assert.equal((await call(f,client,voice+q)).status,403);
  f.c.db.prepare("INSERT INTO ai_behavior_reviews(tenant_id,agent_id,revision,config_sha256,decision,reason,reviewed_by,reviewed_at) VALUES(?,?,2,?,'approved','Independent synthetic review','admin',?)").run(tid,id,v2.digest,at);
  assert.equal((await ok(await call(f,client,detail+q),200)).version.draftEditable,false);
  assert.equal((await call(f,client,detail,'PATCH',{tenantId:tid,baseRevision:2,config})).status,409);
  const otherDraft=(await ok(await call(f,admin,endpoint,'POST',{tenantId:tid,config}),201)).version;
  assert.equal((await call(f,client,endpoint+'/'+otherDraft.id,'PATCH',{tenantId:tid,baseRevision:1,config})).status,409);
  const separate=(await ok(await call(f,client,endpoint,'POST',{tenantId:tid,config}),201)).version;
  assert.notEqual(separate.id,id);
  f.c.db.prepare("UPDATE tenant_memberships SET status='disabled' WHERE tenant_id=? AND user_id='client'").run(tid);
  assert.equal((await call(f,client,endpoint,'POST',{tenantId:tid,config})).status,403);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_versions WHERE agent_id=?').get(id).n,2);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_call_jobs').get().n,0);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
 }finally{f.close()}
});


test('safe Real Estate and School industry drafts import into immutable reviewed Custom AI lifecycle without activation',async()=>{
 const f=fixture();
 try{
  const client=await newSession(f.env.CONTROL_DB,'client'),admin=await newSession(f.env.CONTROL_DB,'admin');
  const industry='/v1/human/ai-flows',importPath=endpoint+'/import-industry';
  const property={templateId:'property_enquiry_v1',name:'Property Assistant',mode:'interactive',language:'hi-en',
   greeting:'नमस्ते, मैं आपकी प्रॉपर्टी टीम की AI सहायक हूँ।',questions:['आप किस प्रकार की प्रॉपर्टी देख रहे हैं?','आपका बजट कितना है?'],
   closing:'धन्यवाद। हमारी टीम आपसे संपर्क करेगी।'};
  const created=await ok(await call(f,client,industry,'POST',{tenantId:tid,config:property}),201);
  const imported=await ok(await call(f,client,importPath,'POST',{tenantId:tid,industryDraftId:created.draft.id,confirmImport:true}),201);
  assert.equal(imported.imported,true);
  assert.equal(imported.source.templateId,'property_enquiry_v1');
  assert.equal(imported.version.config.category,'Real Estate');
  assert.equal(imported.version.config.questions.length,2);
  assert.equal(imported.lifecycle.draft,true);
  assert.equal(imported.version.callable,false);
  assert.equal(imported.version.published,false);
  const saved=await ok(await call(f,client,endpoint+'/'+imported.version.id+'?tenantId='+tid),200);
  assert.equal(saved.version.revision,1);
  assert.equal(saved.version.config.name,'Property Assistant');
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_reviews').get().n,0);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_audio_assets').get().n,0);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM scripted_phone_pilots').get().n,0);
  assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calling_jobs').get().n,0);

  const school={templateId:'school_admission_v1',name:'Admission Assistant',mode:'hybrid',language:'hi',
   greeting:'नमस्ते, स्कूल में प्रवेश की जानकारी के लिए धन्यवाद।',questions:['किस कक्षा में प्रवेश चाहिए?'],
   closing:'धन्यवाद।'};
  const schoolDraft=await ok(await call(f,admin,industry,'POST',{tenantId:tid,config:school}),201);
  const schoolImport=await ok(await call(f,admin,importPath,'POST',{tenantId:tid,industryDraftId:schoolDraft.draft.id,confirmImport:true}),201);
  assert.equal(schoolImport.sourceModeAdjusted,true);
  assert.equal(schoolImport.version.config.mode,'interactive');
  assert.equal(schoolImport.version.callable,false);

  const finance={templateId:'finance_due_notice_v1',name:'Finance Notice',mode:'announcement',language:'hi',
   greeting:'नमस्ते, यह एक सामान्य सूचना है।',questions:[],closing:'धन्यवाद।'};
  const regulated=await ok(await call(f,admin,industry,'POST',{tenantId:tid,config:finance}),201);
  const rejected=await call(f,admin,importPath,'POST',{tenantId:tid,industryDraftId:regulated.draft.id,confirmImport:true});
  assert.equal(rejected.status,409);
  assert.equal((await rejected.json()).error,'industry_template_requires_verified_notice_path');
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM ai_behavior_versions').get().n,2);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM calling_agent_publications').get().n,0);
 }finally{f.close()}
});
