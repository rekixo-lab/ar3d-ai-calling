import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,admin,client} from './helpers/calling-fixture.mjs';
import {handleCreditReceipt} from '../src/credit-receipts.mjs';
import {handleCreditWalletRequest} from '../src/credit-wallet-routes.mjs';
const id='12345678-1111-4111-8111-111111111111',foreign='99999999-9999-4999-8999-999999999999';
const url='https://app.example.invalid/v1/human/credits/receipt?'+new URLSearchParams({tenantId:tid,id});
test('recorded receipt is read-only, escaped and restricted to current company administrators',async()=>{
 const f=fixture();try{
  const now=Date.now(),at=new Date(now).toISOString();
  f.c.db.prepare("UPDATE human_sessions SET created_at=?,expires_at=? WHERE user_id='admin'").run(at,now+3600000);
  for(const user of ['client','viewer'])f.c.db.prepare('INSERT INTO human_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run((user==='client'?'b':'c').repeat(64),user,at,now+3600000);
  const c={...client,token_hash:'b'.repeat(64)},v={id:'viewer',globalRole:'user',token_hash:'c'.repeat(64)};
  const get=(u= c,uri=url,method='GET')=>handleCreditReceipt(new Request(uri,{method}),f.env,u,{now});
  assert.equal((await get()).status,404);
  assert.equal((await get(v)).status,403);
  assert.equal((await get(client)).status,403);
  assert.equal((await get(c,url+'&id='+id)).status,400);
  assert.equal((await get(c,url,'POST')).status,405);
  f.c.db.prepare('UPDATE tenants SET display_name=? WHERE id=?').run('<script>alert("x")</script>',tid);
  f.c.db.prepare("INSERT INTO tenant_credit_purchases(id,tenant_id,receipt_ref,paid_paise,purchased_seconds,previous_seconds,actor,created_at) VALUES(?,?,?,100000,30000,0,'admin',?)").run(id,tid,'REF-500',at);
  const r=await handleCreditWalletRequest(new Request(url),f.env,c);
  assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.match(r.headers.get('content-security-policy'),/default-src 'none'/);
  const body=await r.text();assert.match(body,/Recorded payment receipt/);assert.match(body,/Not a GST tax invoice/);assert.match(body,/REF-500/);assert.match(body,/₹1000\.00/);assert.match(body,/&lt;script&gt;alert/);assert.doesNotMatch(body,/<script>/);assert.match(body,/External payment recorded by administrator/);assert.doesNotMatch(body,/admin@example/);
  assert.equal((await get(admin)).status,200);
  assert.equal((await get(c,url.replace(tid,foreign))).status,403);
  f.c.db.prepare("UPDATE human_sessions SET revoked_at=? WHERE user_id='client'").run(at);
  assert.equal((await get()).status,403);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) n FROM tenant_credit_purchases').get().n,1);
  assert.equal(f.c.db.prepare('SELECT COUNT(*) n FROM tenant_minute_ledger').get().n,1);
 }finally{f.close()}
});
test('gateway receipt shows the original verified payment identity only after allocation',async()=>{
 const f=fixture();try{
  const now=Date.now(),at=new Date(now).toISOString(),paid=new Date(now-1000).toISOString(),quoted=new Date(now-2000).toISOString(),expires=new Date(now+600000).toISOString();
  f.c.db.prepare("UPDATE human_sessions SET created_at=?,expires_at=? WHERE user_id='admin'").run(quoted,now+3600000);
  f.c.db.prepare("INSERT INTO tenant_credit_topups(id,tenant_id,requested_seconds,requested_by,requested_at) VALUES(?,?,6000,'client',?)").run(id,tid,quoted);
  f.c.db.prepare("UPDATE tenant_credit_topups SET state='quoted',quoted_paise=50000,quoted_by='admin',quoted_at=?,quote_expires_at=? WHERE id=?").run(quoted,expires,id);
  f.c.db.prepare("INSERT INTO razorpay_topup_links(topup_id,tenant_id,account_id,amount_paise,purchased_seconds,expires_at,created_at,created_by) VALUES(?,?,'acc_receipts',50000,6000,?,?,'client')").run(id,tid,Math.floor(Date.parse(expires)/1000),quoted);
  f.c.db.prepare("UPDATE razorpay_topup_links SET state='ready',link_id='plink_receipt',checkout_url='https://rzp.io/r/receipt' WHERE topup_id=?").run(id);
  f.c.db.prepare("UPDATE razorpay_topup_links SET state='captured',payment_id='pay_originalReceipt',order_id='order_receipt',paid_at=?,verified_at=? WHERE topup_id=?").run(paid,at,id);
  const get=()=>handleCreditReceipt(new Request(url),f.env,admin,{now});
  assert.equal((await get()).status,404);
  f.c.db.prepare("UPDATE razorpay_topup_links SET state='credited',credited_at=? WHERE topup_id=?").run(at,id);
  const r=await get();assert.equal(r.status,200);const body=await r.text();assert.match(body,/pay_originalReceipt/);assert.match(body,/Razorpay capture verified at allocation/);assert.match(body,/₹500\.00/);assert.doesNotMatch(body,/acc_receipts|https:\/\/rzp.io/);
 }finally{f.close()}
});
