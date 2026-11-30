import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,now,at,admin,client} from './helpers/calling-fixture.mjs';
import {handleCreditTopups} from '../src/credit-topup-routes.mjs';
const actor={...client,token_hash:'d'.repeat(64)},viewer={id:'viewer',globalRole:'user',token_hash:'e'.repeat(64)};
const other='99999999-9999-4999-8999-999999999999',id='77777777-7777-4777-8777-777777777777';
function setup(f){
 for(const u of [actor,viewer])f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(u.token_hash,u.id,at,now+30*86400000);
 f.c.db.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?,'other','Other','starter','shared','active',?,?)").run(other,at,at);
}
const url='https://app.example.invalid/v1/human/credits/topups';
function send(f,user,d,stamp=now,origin='https://app.example.invalid'){
 return handleCreditTopups(new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({tenantId:tid,id,...d})}),f.env,user,{now:stamp});
}
const get=(f,user,tenantId=tid,stamp=now)=>handleCreditTopups(new Request(url+'?tenantId='+tenantId+'&offset=0'),f.env,user,{now:stamp});
const open=f=>send(f,actor,{action:'request',requestedSeconds:6000});
const quote=f=>send(f,admin,{action:'quote',quotedPaise:12345},now+1);
const submit=(f,receiptRef='bank-ref-123')=>send(f,actor,{action:'submit',receiptRef,quotedPaise:12345},now+2);
const approve=f=>send(f,admin,{action:'approve',receiptRef:'bank-ref-123',quotedPaise:12345,confirmReceived:true},now+3);
const counts=f=>[f.c.db.prepare('SELECT COUNT(*) n FROM tenant_credit_purchases').get().n,f.c.db.prepare('SELECT COUNT(*) n FROM tenant_minute_ledger').get().n];
test('client quote and receipt do not mint credits; confirmed exact receipt allocates once atomically',async()=>{
 const f=fixture();try{setup(f);
 assert.equal((await get(f,viewer)).status,403);assert.equal((await get(f,actor,other)).status,403);
 assert.equal((await send(f,actor,{action:'request',requestedSeconds:6000},now,'https://evil.invalid')).status,403);
 assert.equal((await open(f)).status,201);assert.equal((await open(f)).status,200);
 assert.equal((await send(f,actor,{id:other,action:'request',requestedSeconds:6000})).status,409);
 assert.equal((await send(f,actor,{action:'quote',quotedPaise:1})).status,403);
 assert.equal((await quote(f)).status,200);
 assert.equal((await submit(f)).status,200);
 assert.equal((await submit(f)).status,200);
 assert.equal((await send(f,actor,{action:'approve',receiptRef:'bank-ref-123',quotedPaise:12345,confirmReceived:true},now+3)).status,403);
 assert.deepEqual(counts(f),[0,0]);
 assert.equal((await send(f,admin,{action:'approve',receiptRef:'bank-ref-123',quotedPaise:1,confirmReceived:true},now+3)).status,409);
 assert.throws(()=>f.c.db.prepare("UPDATE tenant_credit_topups SET state='credited',closed_by='admin',closed_at=?,close_reason='Fabricated payment' WHERE id=?").run(at,id),/invalid top-up transition|constraint/i);
 // The old manual route cannot silently bypass an open claim in this company.
 assert.throws(()=>f.c.db.prepare("INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) VALUES(?,?,'BANK-REF-123',12345,6000,0,'admin',?)").run(other,tid,new Date(now+3).toISOString()),/reserved/);
 const res=await Promise.all([approve(f),approve(f)]);assert.ok(res.every(x=>x.status===200));
 assert.deepEqual(counts(f),[1,1]);
 const p=f.c.db.prepare('SELECT * FROM tenant_credit_purchases').get();assert.equal(p.id,id);assert.equal(p.paid_paise,12345);
 assert.equal(f.c.db.prepare('SELECT balance_seconds FROM tenant_minute_ledger').get().balance_seconds,6000);
 const data=await (await get(f,actor)).json();assert.equal(data.requests[0].state,'credited');assert.equal(data.requests[0].transactionId,'purchase:'+id);
 assert.equal(Object.hasOwn(data.requests[0],'requested_by'),false);assert.equal(data.onlinePayments,false);
 assert.throws(()=>f.c.db.prepare('DELETE FROM tenant_credit_topups').run(),/immutable/);
 assert.throws(()=>f.c.db.prepare('UPDATE tenant_credit_topups SET quoted_paise=1').run(),/invalid top-up/);
 }finally{f.close()}
});
test('expired quote, cancelled requests, reused receipts and revoked membership cannot grant credits',async()=>{
 const f=fixture();try{setup(f);
 await open(f);await quote(f);
 assert.equal((await send(f,actor,{action:'submit',quotedPaise:12345,receiptRef:'bank-ref-123'},now+8*86400000)).status,409);
 assert.equal((await send(f,actor,{action:'cancel',reason:'No payment was made'},now+2)).status,200);
 assert.equal((await submit(f)).status,409);assert.deepEqual(counts(f),[0,0]);
 const second='88888888-8888-4888-8888-888888888888';
 assert.equal((await send(f,actor,{id:second,action:'request',requestedSeconds:6000},now+3)).status,201);
 f.c.db.prepare("UPDATE tenant_memberships SET status='disabled' WHERE user_id='client'").run();
 assert.equal((await get(f,actor)).status,403);
 assert.equal((await send(f,actor,{id:second,action:'cancel',reason:'No payment was made'},now+4)).status,403);
 assert.deepEqual(counts(f),[0,0]);
 }finally{f.close()}
});
test('wallet overflow rolls back purchase and leaves the submitted receipt intact',async()=>{
 const f=fixture();try{setup(f);
 await open(f);await quote(f);await submit(f);
 f.c.db.prepare("INSERT INTO tenant_minute_ledger(id,tenant_id,kind,delta_seconds,previous_seconds,balance_seconds,actor,reason,created_at) VALUES('large',?,'allocation',1000000000,0,1000000000,'admin','Synthetic capacity limit',?)").run(tid,at);
 assert.equal((await approve(f)).status,409);assert.deepEqual(counts(f),[0,1]);
 assert.equal(f.c.db.prepare('SELECT state FROM tenant_credit_topups').get().state,'submitted');
 f.c.db.prepare("UPDATE human_sessions SET revoked_at=? WHERE user_id='admin'").run(at);
 assert.equal((await approve(f)).status,403);
 }finally{f.close()}
});

test('unverified reference from another company cannot block a real payment or reveal whether it was already recorded',async()=>{
 const f=fixture();try{setup(f);
 // Company A's unverified claim must not reserve the actual receipt from B.
 await open(f);await quote(f);await submit(f);
 const legitimate='88888888-8888-4888-8888-888888888888';
 f.c.db.prepare("INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) VALUES(?,?,'BANK-REF-123',12345,6000,0,'admin',?)").run(legitimate,other,new Date(now+3).toISOString());
 assert.equal((await approve(f)).status,409);
 assert.equal(f.c.db.prepare('SELECT balance_seconds FROM tenant_minute_ledger WHERE tenant_id=?').get(other).balance_seconds,6000);
 assert.equal((await send(f,admin,{action:'reject',reason:'No matching bank payment for this company'},now+4)).status,200);
 assert.equal((await approve(f)).status,409);
 const second='55555555-5555-4555-8555-555555555555';
 assert.equal((await send(f,actor,{id:second,action:'request',requestedSeconds:6000},now+5)).status,201);
 assert.equal((await send(f,admin,{id:second,action:'quote',quotedPaise:12345},now+6)).status,200);
 // Same client submission behavior for any syntactically valid reference.
 assert.equal((await send(f,actor,{id:second,action:'submit',quotedPaise:12345,receiptRef:'BANK-REF-123'},now+7)).status,200);
 assert.equal((await send(f,admin,{id:second,action:'approve',quotedPaise:12345,receiptRef:'BANK-REF-123',confirmReceived:true},now+8)).status,409);
 assert.deepEqual(counts(f),[1,1]);assert.equal(f.c.db.prepare('SELECT COUNT(*) n FROM tenant_minute_ledger WHERE tenant_id=?').get(tid).n,0);
 }finally{f.close()}
});
