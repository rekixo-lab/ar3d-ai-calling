import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {js} from '../src/app-assets.mjs';
test('custom behavior UI is wired into Super Admin client editor, version API and actual rehearsal',()=>{
 assert.doesNotThrow(()=>new vm.Script(js));
 assert.match(js,/customBehaviorPanel\(t\.id,custom,String\(t\.display_name\|\|''\)\.normalize\('NFC'\)\.trim\(\)\)/);
 assert.match(js,/function customBehaviorPanel\(tenantId,content,companyName[^)]*\)/);
 assert.ok(js.includes("customBehaviorPanel(id,section,String(d.tenant.name||'').normalize('NFC').trim(),{admin:false})"));
 assert.ok(js.includes('Copy into a separate new draft'));assert.ok(js.includes('All calling engines'));
 for(const title of ['Custom business category','Calling purpose','Behavior mode','Answer type','Ask only when earlier field','Answer matches','Voice speaking speed','Public speech recognition terms','Reviewed answer aliases','FAQ recognition mode','FAQ context topic','Context-only follow-up questions','Import property FAQ draft','Calling readiness and capacity','Provider and wallet evidence','Rehearse saved custom version','Use this historical draft as a new version'])assert.ok(js.includes(title),title);
 assert.match(js,/\/v1\/human\/ai-behaviors/);
 assert.ok(js.includes('groundedRepliesVersion:1'));
 assert.ok(js.includes('Import Multi-Industry AI draft'));
 assert.ok(js.includes('Import as Custom AI draft'));
 assert.ok(js.includes('/import-industry'));
 assert.ok(js.includes('short spoken replies grounded in one approved FAQ'));
 assert.ok(js.includes('cannot invent facts, access private records or take actions'));
});
