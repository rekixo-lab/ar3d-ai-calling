import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,now,at,admin,client} from './helpers/calling-fixture.mjs';
import {handleCreditPackages,listCreditPackages} from '../src/credit-packages.mjs';
import {handleCreditTopups} from '../src/credit-topup-routes.mjs';
const actor={...client,token_hash:'d'.repeat(64)},viewer={id:'viewer',globalRole:'user',token_hash:'e'.repeat(64)};
const pack='77777777-7777-4777-8777-777777777777',id='88888888-8888-4888-8888-888888888888',other='99999999-9999-4999-8999-999999999999';
const origin='https://app.example.invalid',endpoint=origin+'/v1/human/credits/packages';
function setup(f){
 for(const u of [actor,viewer])f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(u.token_hash,u.id,at,now+86400000);
 f.c.db.prepare("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?,'other','Other','starter','shared','active',?,?)").run(other,at,at);
}
function send(f,user,d,stamp=now,site=origin){
 return handleCreditPackages(new Request(endpoint,{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:JSON.stringify(d)}),f.env,user,{now:stamp});
}
const publish={id:pack,action:'publish',name:'Synthetic calling minutes',amountPaise:12345,purchasedSeconds:6000};
const selection={id,action:'select',tenantId:tid,packageId:pack,amountPaise:12345,purchasedSeconds:6000};
const count=(f,table)=>f.c.db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;
test('operator publishes immutable package; client selects exact price and receives automatic quote with no credit or provider charge',async()=>{
 const f=fixture();try{setup(f);
 assert.deepEqual(await listCreditPackages(f.env.CONTROL_DB),[]);
 assert.equal((await send(f,actor,publish)).status,403);
 assert.equal((await send(f,admin,publish,now,'https://evil.invalid')).status,403);
 assert.equal((await send(f,admin,publish)).status,201);
 assert.equal((await send(f,admin,publish)).status,200);
 assert.deepEqual(await listCreditPackages(f.env.CONTROL_DB),[{id:pack,name:publish.name,amountPaise:12345,purchasedSeconds:6000}]);
 assert.equal((await send(f,actor,{...selection,amountPaise:1},now+1000)).status,400);
 assert.equal((await send(f,actor,{...selection,amountPaise:12346},now+1000)).status,409);
 assert.equal((await send(f,viewer,selection,now+1000)).status,403);
 assert.equal((await send(f,actor,{...selection,tenantId:other},now+1000)).status,403);
 const pair=await Promise.all([send(f,actor,selection,now+1000),send(f,actor,selection,now+1000)]);assert.deepEqual(pair.map(x=>x.status).sort(),[200,201]);
 assert.equal(count(f,'credit_package_orders'),1);assert.equal(count(f,'tenant_credit_topups'),1);
 const q=f.c.db.prepare('SELECT * FROM tenant_credit_topups').get();assert.equal(q.state,'quoted');assert.equal(q.quoted_paise,12345);assert.equal(q.requested_seconds,6000);assert.equal(q.quoted_by,'admin');assert.equal(q.requested_by,'client');
 assert.equal(Date.parse(q.quote_expires_at)-Date.parse(q.quoted_at),7*86400000);
 assert.equal(count(f,'tenant_credit_purchases'),0);assert.equal(count(f,'tenant_minute_ledger'),0);
 assert.throws(()=>f.c.db.prepare('UPDATE credit_packages SET amount_paise=100').run(),/immutable/);
 assert.throws(()=>f.c.db.prepare('DELETE FROM credit_package_orders').run(),/immutable/);
 const list=await handleCreditTopups(new Request(origin+'/v1/human/credits/topups?tenantId='+tid+'&offset=0'),f.env,actor,{now:now+2000});
 assert.equal(list.status,200);const data=await list.json();assert.equal(data.requests[0].state,'quoted');assert.equal(data.packages[0].id,pack);
 assert.equal((await send(f,admin,{id:pack,action:'retire'},now+2000)).status,200);
 assert.deepEqual(await listCreditPackages(f.env.CONTROL_DB),[]);
 assert.equal(f.c.db.prepare('SELECT quoted_paise FROM tenant_credit_topups').get().quoted_paise,12345);
 assert.equal((await send(f,actor,selection,now+3000)).status,200);
 assert.equal((await send(f,actor,{...selection,id:other},now+3000)).status,409);
 }finally{f.close()}
});
test('retired package, expired or revoked session and an existing quote cannot create a second request',async()=>{
 const f=fixture();try{setup(f);await send(f,admin,publish);
 const request=await handleCreditTopups(new Request(origin+'/v1/human/credits/topups',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({tenantId:tid,id:other,action:'request',requestedSeconds:120})}),f.env,actor,{now:now+1000});
 assert.equal(request.status,201);
 assert.equal((await send(f,actor,selection,now+2000)).status,409);assert.equal(count(f,'credit_package_orders'),0);
 f.c.db.prepare("UPDATE human_sessions SET revoked_at=? WHERE user_id='client'").run(at);
 assert.equal((await send(f,actor,selection,now+3000)).status,403);
 f.c.db.prepare("UPDATE human_sessions SET revoked_at=? WHERE user_id='admin'").run(at);
 assert.equal((await send(f,admin,{id:pack,action:'retire'},now+3000)).status,403);
 assert.equal(count(f,'tenant_credit_purchases'),0);assert.equal(count(f,'tenant_minute_ledger'),0);
 }finally{f.close()}
});
