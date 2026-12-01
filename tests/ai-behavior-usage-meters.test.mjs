import test from 'node:test';
import assert from 'node:assert/strict';
import {recordBehaviorStreamMetrics} from '../src/ai-behavior-jobs-common.mjs';
const doc=()=>({phoneMeta:{costMeterVersion:1,llmRequests:0,llmInputTokens:0,llmOutputTokens:0,llmUsageUnknown:0}});
test('known semantic token usage is persisted exactly for provider reconciliation',()=>{
 const d=doc();
 assert.equal(recordBehaviorStreamMetrics(d,{version:1,llmRequests:2,llmInputTokens:320,llmOutputTokens:48,llmUsageUnknown:0}),true);
 assert.deepEqual(d.phoneMeta,{costMeterVersion:1,llmRequests:2,llmInputTokens:320,llmOutputTokens:48,llmUsageUnknown:0});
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
 assert.deepEqual(d.phoneMeta,{costMeterVersion:1,llmRequests:0,llmInputTokens:0,llmOutputTokens:0,llmUsageUnknown:0});
});

const groundedDoc=()=>({phoneMeta:{costMeterVersion:2,llmRequests:0,llmInputTokens:0,llmOutputTokens:0,llmUsageUnknown:0,
 ttsRequests:0,ttsV4FlashCharacters:0,ttsV3Characters:0,ttsUsageUnknown:0}});
test('grounded voice sessions persist exact model tokens and selected Bulbul character usage',()=>{
 const d=groundedDoc();
 assert.equal(recordBehaviorStreamMetrics(d,{version:2,llmRequests:1,llmInputTokens:44,llmOutputTokens:13,llmUsageUnknown:0,
  ttsRequests:1,ttsV4FlashCharacters:38,ttsV3Characters:0,ttsUsageUnknown:0}),true);
 assert.deepEqual(d.phoneMeta,{costMeterVersion:2,llmRequests:1,llmInputTokens:44,llmOutputTokens:13,llmUsageUnknown:0,
  ttsRequests:1,ttsV4FlashCharacters:38,ttsV3Characters:0,ttsUsageUnknown:0});
});
test('unknown dynamic TTS usage is retained and never treated as a complete provider bill',()=>{
 const d=groundedDoc();
 assert.equal(recordBehaviorStreamMetrics(d,{version:2,llmRequests:1,llmInputTokens:44,llmOutputTokens:13,llmUsageUnknown:0,
  ttsRequests:1,ttsV4FlashCharacters:38,ttsV3Characters:0,ttsUsageUnknown:1}),true);
 assert.equal(d.phoneMeta.ttsUsageUnknown,1);
 const e=groundedDoc();
 assert.equal(recordBehaviorStreamMetrics(e,{version:2,llmRequests:1,llmInputTokens:44,llmOutputTokens:13,llmUsageUnknown:0,
  ttsRequests:1,ttsV4FlashCharacters:0,ttsV3Characters:0,ttsUsageUnknown:0}),false);
 assert.equal(e.phoneMeta.ttsUsageUnknown,1);
});
test('a grounded meter cannot silently downgrade to the legacy token-only meter',()=>{
 const d=groundedDoc();
 assert.equal(recordBehaviorStreamMetrics(d,{version:1,llmRequests:1,llmInputTokens:44,llmOutputTokens:13,llmUsageUnknown:0}),false);
 assert.equal(d.phoneMeta.llmUsageUnknown,1);
 assert.equal(d.phoneMeta.ttsUsageUnknown,1);
});

test('invalid grounded TTS character totals retain the observed v3 characters and mark usage unknown',()=>{
 const d=groundedDoc();
 assert.equal(recordBehaviorStreamMetrics(d,{version:2,llmRequests:1,llmInputTokens:44,llmOutputTokens:13,llmUsageUnknown:0,
  ttsRequests:1,ttsV4FlashCharacters:0,ttsV3Characters:300,ttsUsageUnknown:0}),false);
 assert.equal(d.phoneMeta.ttsV3Characters,300);
 assert.equal(d.phoneMeta.ttsUsageUnknown,1);
});
