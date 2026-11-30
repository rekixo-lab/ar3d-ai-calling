import test from 'node:test';
import assert from 'node:assert/strict';
import {recordBehaviorStreamMetrics} from '../src/ai-behavior-jobs-common.mjs';
const doc=()=>({phoneMeta:{llmRequests:0,llmInputTokens:0,llmOutputTokens:0,llmUsageUnknown:0}});
test('known semantic token usage is persisted exactly for provider reconciliation',()=>{
 const d=doc();
 assert.equal(recordBehaviorStreamMetrics(d,{version:1,llmRequests:2,llmInputTokens:320,llmOutputTokens:48,llmUsageUnknown:0}),true);
 assert.deepEqual(d.phoneMeta,{llmRequests:2,llmInputTokens:320,llmOutputTokens:48,llmUsageUnknown:0});
});
test('unknown or missing usage marks the semantic provider cost as unmetered',()=>{
 const d=doc();
 recordBehaviorStreamMetrics(d,{version:1,llmRequests:1,llmInputTokens:0,llmOutputTokens:0,llmUsageUnknown:1});
 assert.equal(d.phoneMeta.llmUsageUnknown,1);
 const e=doc();e.phoneMeta.llmRequests=1;
 assert.equal(recordBehaviorStreamMetrics(e,null),false);
 assert.equal(e.phoneMeta.llmUsageUnknown,1);
});
test('zero-token or inconsistent request counters cannot be reported as exact usage',()=>{
 const d=doc();
 assert.equal(recordBehaviorStreamMetrics(d,{version:1,llmRequests:1,llmInputTokens:0,llmOutputTokens:10,llmUsageUnknown:0}),false);
 assert.equal(d.phoneMeta.llmUsageUnknown,1);
 const e=doc();
 assert.equal(recordBehaviorStreamMetrics(e,{version:1,llmRequests:0,llmInputTokens:4,llmOutputTokens:3,llmUsageUnknown:0}),false);
 assert.equal(e.phoneMeta.llmUsageUnknown,1);
});
test('sessions without semantic requests remain exactly zero-cost for LLM usage',()=>{
 const d=doc();
 assert.equal(recordBehaviorStreamMetrics(d,{version:1,llmRequests:0,llmInputTokens:0,llmOutputTokens:0,llmUsageUnknown:0}),true);
 assert.deepEqual(d.phoneMeta,{llmRequests:0,llmInputTokens:0,llmOutputTokens:0,llmUsageUnknown:0});
});
