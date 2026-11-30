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
