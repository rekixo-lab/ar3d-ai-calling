import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,tid,cid,lead,admin,now,route} from './helpers/calling-fixture.mjs';

const expiresAt=new Date(now+7*86400000).toISOString();
function seed(f,{source='Website Form',reference='website-form-1234',capturedAt=new Date(now-3600000).toISOString()}={}){
 f.r.db.prepare('UPDATE leads SET lead_source_detail=?,lead_source_reference=?,enquiry_at=? WHERE tenant_id=? AND id=?')
  .run(source,reference,capturedAt,tid,lead);
}
test('Super Admin can batch-clear a recent digital enquiry without a separate consent claim',async()=>{
 const f=fixture();try{
  seed(f);
  const response=await route(f,'clearances',{tenantId:tid,campaignId:cid,leadIds:[lead],
   purpose:'property_information',dndReference:'local-dnd-check',expiresAt},admin);
  assert.equal(response.status,200,await response.clone().text());
  const body=await response.json();
  assert.equal(body.reviewed,1);assert.equal(body.enquiryBased,1);
  const row=f.r.db.prepare('SELECT consent_reference,expires_at FROM calling_clearances WHERE tenant_id=? AND lead_id=? AND purpose=?')
   .get(tid,lead,'property_information');
  assert.equal(row.consent_reference,'enquiry:website-form-1234');
  assert.ok(Date.parse(row.expires_at)<=now-3600000+7*86400000);
 }finally{f.close()}
});
test('an enquiry older than seven days or a local STOP cannot receive a clearance',async()=>{
 const old=fixture();try{
  seed(old,{capturedAt:new Date(now-8*86400000).toISOString()});
  const response=await route(old,'clearances',{tenantId:tid,campaignId:cid,leadIds:[lead],
   purpose:'property_information',dndReference:'local-dnd-check',expiresAt},admin);
  assert.equal(response.status,409);
 }finally{old.close()}
 const stopped=fixture();try{
  seed(stopped);
  stopped.r.db.prepare("INSERT INTO lead_opt_out_events(tenant_id,id,lead_id,source,actor,created_at) VALUES(?,? ,?,'customer_request','client',?)")
   .run(tid,crypto.randomUUID(),lead,new Date(now).toISOString());
  const response=await route(stopped,'clearances',{tenantId:tid,campaignId:cid,leadIds:[lead],
   purpose:'property_information',dndReference:'local-dnd-check',expiresAt},admin);
  assert.equal(response.status,409);
 }finally{stopped.close()}
});
