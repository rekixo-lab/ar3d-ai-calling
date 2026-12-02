import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('production requires reusable acceptance for the event commit without duplicating npm test',()=>{
 const deploy=readFileSync(new URL('../.github/workflows/deploy-production.yml',import.meta.url),'utf8');
 const ci=readFileSync(new URL('../.github/workflows/ci.yml',import.meta.url),'utf8');
 assert.match(deploy,/uses: \.\/\.github\/workflows\/ci\.yml/);
 assert.match(deploy,/needs: acceptance\s+if: needs\.acceptance\.result == 'success'/);
 assert.ok(deploy.includes('ref: ${{ github.sha }}'));
 assert.doesNotMatch(deploy,/^\s*run: npm test\s*$/m);assert.match(ci,/^\s*run: npm test\s*$/m);
 assert.match(ci,/needs: foundation-tests/);assert.match(deploy,/Recheck complete safety triggers, columns and identities before deploy/);assert.match(deploy,/Read-only custom domain smoke/);
});


test('production uses first-party consent and suppression with no external authority secrets',()=>{
 const deploy=readFileSync(new URL('../.github/workflows/deploy-production.yml',import.meta.url),'utf8');
 const verifier=readFileSync(new URL('../scripts/verify-private-worker-services.mjs',import.meta.url),'utf8');
 const consent=readFileSync(new URL('../src/first-party-calling-policy.mjs',import.meta.url),'utf8');
 const calling=readFileSync(new URL('../src/scripted-phone-pilot.mjs',import.meta.url),'utf8');
 assert.ok(deploy.includes('migrations/crm/0037_first_party_consent_claims.sql'));
 assert.ok(deploy.includes('migrations/control/0059_global_call_suppressions.sql'));
 assert.ok(deploy.includes("steps.schema.outputs.needs_first_party_consent == 'true'"));
 assert.ok(deploy.includes("steps.schema.outputs.needs_global_suppressions == 'true'"));
 assert.ok(consent.includes('lead_consent_claims'));
 assert.ok(consent.includes('global_call_suppressions'));
 assert.ok(calling.includes('firstPartyConsentExpiry'));
 assert.ok(calling.includes('firstPartyDndExpiry'));
 assert.ok(!deploy.includes('AR3D_PRIVATE_CONSENT_SECRETS_JSON'));
 assert.ok(!deploy.includes('AR3D_PRIVATE_DND_SECRETS_JSON'));
 assert.ok(!deploy.includes('AUTHORITY_URL'));
 assert.ok(!deploy.includes('AUTHORITY_TOKEN'));
 assert.ok(!deploy.includes('AUTHORITY_APPROVAL_REF'));
 assert.ok(!verifier.includes('ar3d-calling-consent'));
 assert.ok(!verifier.includes('ar3d-calling-dnd'));
});

test('commercial dispatch uses first-party CRM and suppression checks, not private authority services',()=>{
 const policy=readFileSync(new URL('../src/industry-dispatch-policy.mjs',import.meta.url),'utf8');
 const behavior=readFileSync(new URL('../src/ai-behavior-dispatch.mjs',import.meta.url),'utf8');
 const notice=readFileSync(new URL('../src/industry-notice-dispatch.mjs',import.meta.url),'utf8');
 const school=readFileSync(new URL('../src/industry-school-dispatch.mjs',import.meta.url),'utf8');
 const calling=readFileSync(new URL('../src/scripted-phone-pilot.mjs',import.meta.url),'utf8');
 for(const source of [policy,behavior,notice,school,calling]){
  assert.ok(!source.includes('CALLING_CONSENT_SERVICE'));
  assert.ok(!source.includes('CALLING_DND_SERVICE'));
 }
 assert.ok(calling.includes('firstPartyConsentExpiry'));
 assert.ok(calling.includes('firstPartyDndExpiry'));
});

test('guarded production deployment embeds and verifies the actual checkout',()=>{
 const deploy=readFileSync(new URL('../.github/workflows/deploy-production.yml',import.meta.url),'utf8');
 const readiness=readFileSync(new URL('../.github/workflows/production-readiness.yml',import.meta.url),'utf8');
 assert.ok(deploy.indexOf('node scripts/stamp-production-release.mjs')>=0);
 assert.ok(deploy.indexOf('node scripts/stamp-production-release.mjs')<deploy.indexOf('deploy --keep-vars'));
 assert.equal(deploy.split('AR3D_EXPECTED_RELEASE_COMMIT: ${{ github.sha }}').length-1,2);
 assert.ok(readiness.includes('AR3D_EXPECTED_RELEASE_COMMIT: ${{ github.sha }}'));
});

test('guarded production deployment refuses to migrate or publish an unprotected main branch',()=>{
 const deploy=readFileSync(new URL('../.github/workflows/deploy-production.yml',import.meta.url),'utf8');
 const guard=deploy.indexOf('node scripts/verify-main-protection.mjs');
 const firstRemoteWrite=deploy.indexOf('d1 execute');
 assert.ok(guard>0&&firstRemoteWrite>guard);
 assert.match(deploy,/GITHUB_TOKEN:\s*\$\{\{ github\.token \}\}/);
 const privateDeploy=readFileSync(new URL('../.github/workflows/deploy-private-authorities.yml',import.meta.url),'utf8');
 assert.ok(privateDeploy.indexOf('node scripts/verify-main-protection.mjs')>privateDeploy.indexOf('actions/setup-node'));
 assert.match(privateDeploy,/GITHUB_TOKEN:\s*\$\{\{ github\.token \}\}/);
});
