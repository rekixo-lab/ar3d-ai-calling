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

test('guarded production deployment embeds and verifies the actual checkout',()=>{
 const deploy=readFileSync(new URL('../.github/workflows/deploy-production.yml',import.meta.url),'utf8');
 const readiness=readFileSync(new URL('../.github/workflows/production-readiness.yml',import.meta.url),'utf8');
 assert.ok(deploy.indexOf('node scripts/stamp-production-release.mjs')>=0);
 assert.ok(deploy.indexOf('node scripts/stamp-production-release.mjs')<deploy.indexOf('deploy --keep-vars'));
 assert.equal(deploy.split('AR3D_EXPECTED_RELEASE_COMMIT: ${{ github.sha }}').length-1,2);
 assert.ok(readiness.includes('AR3D_EXPECTED_RELEASE_COMMIT: ${{ github.sha }}'));
});

test('production deployment checks main branch protection before any production writes',()=>{
 const deploy=readFileSync(new URL('../.github/workflows/deploy-production.yml',import.meta.url),'utf8');
 const gate=deploy.indexOf('node scripts/verify-main-branch-protection.mjs');
 const firstWrite=deploy.indexOf('d1 execute');
 assert.ok(gate>0&&firstWrite>gate);
 assert.match(deploy,/administration:\s*read/);
 assert.match(deploy,/GITHUB_TOKEN:\s*\$\{\{ github\.token \}\}/);
});
