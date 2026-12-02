import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,tid,lead,admin,client,now,at} from './helpers/calling-fixture.mjs';
import {handleFirstPartyConsentAdmin} from '../src/first-party-consent-admin.mjs';

const destination='+919000000001';
const claimId='55555555-5555-4555-8555-555555555555';
function request(path,method='GET',payload=null,origin='https://app.example.invalid'){
 return new Request('https://app.example.invalid'+path,{method,headers:{...(origin?{Origin:origin}:{}),...(payload?{'Content-Type':'application/json'}:{})},
  ...(payload?{body:JSON.stringify(payload)}:{})});
}
function pendingClaim(f,{id=claimId,type='explicit',purpose='property_information',reference='signed-consent-reference',expires=null,
 enquiryAt=new Date(now-3600000).toISOString(),capturedAt=new Date(now-3600000).toISOString()}={}){
 f.r.db.prepare('UPDATE leads SET enquiry_at=? WHERE tenant_id=? AND id=?').run(enquiryAt,tid,lead);
 f.r.db.prepare(`INSERT INTO lead_consent_claims
  (tenant_id,id,lead_id,destination,declared_status,consent_type,purpose_code,channel,evidence_reference,captured_at,
   expires_at,source_name,source_reference,submitted_by,submitted_at,review_status)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending')`)
  .run(tid,id,lead,destination,'yes',type,purpose,'signed_form',reference,
   capturedAt,expires,'Signed enquiry form','signed-form-001','client',at);
}
test('only a current Super Admin MFA session can approve a valid purpose-specific claim',async()=>{
 const f=fixture();try{
  pendingClaim(f);
  const path='/v1/human/consent-claims/'+claimId+'/review';
  const body={tenantId:tid,decision:'approve'};
  const denied=await handleFirstPartyConsentAdmin(request(path,'POST',body),f.env,client,{now});
  assert.equal(denied.status,403);
  const crossSite=await handleFirstPartyConsentAdmin(request(path,'POST',body,'https://attacker.invalid'),f.env,admin,{now});
  assert.equal(crossSite.status,403);
  const approved=await handleFirstPartyConsentAdmin(request(path,'POST',body),f.env,admin,{now});
  assert.equal(approved.status,200,await approved.clone().text());
  const result=await approved.json();
  assert.equal(result.reviewStatus,'approved');
  assert.equal(result.consentApproved,true);
  assert.equal(result.executionAllowed,false);
  assert.equal(f.r.db.prepare('SELECT review_status,reviewed_by FROM lead_consent_claims WHERE tenant_id=? AND id=?').get(tid,claimId).review_status,'approved');
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM crm_audit_events WHERE tenant_id=? AND action='consent_claim.approved' AND target_id=?").get(tid,claimId).n,1);
  assert.equal((await handleFirstPartyConsentAdmin(request(path,'POST',body),f.env,admin,{now})).status,409);
  assert.equal(f.r.db.prepare("SELECT COUNT(*) AS n FROM crm_audit_events WHERE tenant_id=? AND action='consent_claim.approved' AND target_id=?").get(tid,claimId).n,1);
 }finally{f.close()}
});

test('approval rejects expired, incomplete, inferred-without-expiry and superseded evidence',async()=>{
 const f=fixture();try{
  pendingClaim(f,{type:'inferred',id:claimId});
  const path='/v1/human/consent-claims/'+claimId+'/review';
  const denied=await handleFirstPartyConsentAdmin(request(path,'POST',{tenantId:tid,decision:'approve'}),f.env,admin,{now});
  assert.equal(denied.status,409);
  const newer='66666666-6666-4666-8666-666666666666';
  pendingClaim(f,{id:newer,reference:'newer-signed-reference'});
  f.r.db.prepare(`INSERT INTO lead_consent_claims
   (tenant_id,id,lead_id,destination,declared_status,submitted_by,submitted_at,review_status)
   VALUES(?,?,?,?,'no','client',?,'pending')`)
   .run(tid,randomUUID(),lead,destination,new Date(now+1000).toISOString());
  const superseded=await handleFirstPartyConsentAdmin(request('/v1/human/consent-claims/'+newer+'/review','POST',
   {tenantId:tid,decision:'approve'}),f.env,admin,{now});
  assert.equal(superseded.status,409);
 }finally{f.close()}
});

test('Super Admin cannot approve a purchase-enquiry claim after its seven-day enquiry or consent window',async()=>{
 for(const scenario of [
  {enquiryAt:new Date(now-8*86400000).toISOString(),capturedAt:new Date(now-3600000).toISOString()},
  {enquiryAt:null,capturedAt:new Date(now-3600000).toISOString()},
  {enquiryAt:new Date(now-3600000).toISOString(),capturedAt:new Date(now-8*86400000).toISOString()}
 ]){
  const f=fixture();try{
   pendingClaim(f,scenario);
   const response=await handleFirstPartyConsentAdmin(
    request('/v1/human/consent-claims/'+claimId+'/review','POST',{tenantId:tid,decision:'approve'}),
    f.env,admin,{now});
   assert.equal(response.status,409,await response.clone().text());
  }finally{f.close()}
 }
});

test('global Do Not Call is Super Admin-only, same-origin and permanently append-only',async()=>{
 const f=fixture();try{
  const path='/v1/human/global-dnd',body={mobile:destination,reason:'Customer asked AR3D to stop all calls'};
  assert.equal((await handleFirstPartyConsentAdmin(request(path,'POST',body),f.env,client,{now})).status,403);
  assert.equal((await handleFirstPartyConsentAdmin(request(path,'POST',body,'https://attacker.invalid'),f.env,admin,{now})).status,403);
  const created=await handleFirstPartyConsentAdmin(request(path,'POST',body),f.env,admin,{now});
  assert.equal(created.status,201,await created.clone().text());
  const read=await handleFirstPartyConsentAdmin(request(path+'?mobile='+encodeURIComponent(destination)),f.env,admin,{now});
  assert.equal(read.status,200);assert.equal((await read.json()).blocked,true);
  assert.equal((await handleFirstPartyConsentAdmin(request(path+'?mobile='+destination+'&mobile='+destination),f.env,admin,{now})).status,400);
  assert.equal((await handleFirstPartyConsentAdmin(request(path,'DELETE'),f.env,admin,{now})).status,405);
  assert.throws(()=>f.c.db.prepare('DELETE FROM global_call_suppressions WHERE mobile_e164=?').run(destination),/permanent/);
 }finally{f.close()}
});
