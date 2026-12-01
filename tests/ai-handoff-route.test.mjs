import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,admin,client,now,at} from './helpers/calling-fixture.mjs';
import {handleHandoffRoute,currentApprovedHandoffRoute} from '../src/ai-handoff-route.mjs';
const base='https://app.example.invalid/v1/human/ai-handoff-route';
const user={...client,token_hash:'b'.repeat(64)};
const propose={tenantId:tid,action:'propose',expectedRevision:0,staffUserId:'viewer',staffNumber:'+919000000002',consentReference:'staff-consent-record'};
const approve={tenantId:tid,action:'approve',expectedRevision:1,providerReference:'carrier-approved-route',expiresAt:now+86400000,confirmReviewed:true};
function signIn(f){f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(user.token_hash,user.id,at,now+86400000)}
const post=(f,data,actor=user,origin='https://app.example.invalid')=>handleHandoffRoute(new Request(base,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),f.env,actor,{now});
const get=(f,actor=user,tenant=tid)=>handleHandoffRoute(new Request(base+'?tenantId='+tenant),f.env,actor,{now});
test('client proposes and current MFA super admin approves exact immutable staff destination',async()=>{
 const f=fixture();try{signIn(f);
 assert.equal((await get(f)).status,200);
 assert.equal((await post(f,propose)).status,201);
 assert.equal(await currentApprovedHandoffRoute(f.env.CONTROL_DB,tid,now+100),null);
 const data=await (await get(f)).json();assert.equal(data.route.staffLast4,'0002');assert.equal(Object.hasOwn(data.route,'staffNumber'),false);
 const reviewed=await (await get(f,admin)).json();assert.equal(reviewed.route.staffNumber,propose.staffNumber);
 assert.equal((await post(f,approve)).status,403);
 assert.equal((await post(f,approve,admin)).status,201);
 const route=await currentApprovedHandoffRoute(f.env.CONTROL_DB,tid,now+1000);assert.equal(route.staff_number,propose.staffNumber);assert.equal(route.revision,2);
 assert.equal((await post(f,approve,admin)).status,409);
 assert.equal(await currentApprovedHandoffRoute(f.env.CONTROL_DB,tid,approve.expiresAt),null);
 assert.equal(f.c.db.prepare("SELECT COUNT(*) AS n FROM tenant_audit_events WHERE action LIKE 'handoff.route_%'").get().n,2);
 assert.equal(f.c.db.prepare('SELECT COUNT(*) AS n FROM tenant_minute_holds').get().n,0);
 assert.equal(f.r.db.prepare('SELECT COUNT(*) AS n FROM calls').get().n,0);
 assert.throws(()=>f.c.db.prepare("UPDATE ai_handoff_routes SET staff_number='+919000000003'").run(),/immutable/);
 assert.throws(()=>f.c.db.prepare('DELETE FROM ai_handoff_routes').run(),/immutable/);
 assert.equal((await post(f,{tenantId:tid,action:'revoke',expectedRevision:2})).status,201);
 assert.equal(await currentApprovedHandoffRoute(f.env.CONTROL_DB,tid,now+1000),null);
 }finally{f.close()}
});
test('staff route denies forged actors, cross-tenant access, invalid number and stale approval',async()=>{
 const f=fixture();try{signIn(f);
 assert.equal((await get(f,user,'99999999-9999-4999-8999-999999999999')).status,403);
 assert.equal((await post(f,propose,{...user,token_hash:'f'.repeat(64)})).status,403);
 assert.equal((await post(f,propose,user,'https://evil.invalid')).status,400);
 for(const bad of [{...propose,staffUserId:'other-staff'},{...propose,staffNumber:'+14155551234'},{...propose,staffNumber:'+919000000002,919000000003'},{...propose,consentReference:'client-declared:fake'},{...propose,consentReference:' client-declared:fake'}])assert.ok((await post(f,bad)).status>=400);
 assert.equal((await post(f,propose)).status,201);
 assert.equal((await post(f,{...approve,confirmReviewed:false},admin)).status,400);
 assert.equal((await post(f,approve,admin)).status,201);
 assert.equal((await post(f,{...propose,expectedRevision:2,staffNumber:'+919000000003'})).status,201);
 assert.equal(await currentApprovedHandoffRoute(f.env.CONTROL_DB,tid,now+1000),null);
 assert.equal((await post(f,approve,admin)).status,409);
 assert.equal((await post(f,{...approve,expectedRevision:3},admin)).status,201);
 f.c.db.prepare("UPDATE tenant_memberships SET status='disabled' WHERE tenant_id=? AND user_id='viewer'").run(tid);
 assert.equal(await currentApprovedHandoffRoute(f.env.CONTROL_DB,tid,now+1000),null);
 }finally{f.close()}
});
