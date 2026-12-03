import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyInternalPilotEngine} from '../scripts/internal-pilot-diagnostics.mjs';

test('legacy fixed-question Saaras is not labelled as realtime Custom AI',()=>{
 assert.equal(classifyInternalPilotEngine({engine:'sarvam'}),'legacy_fixed_question_saaras');
 assert.equal(classifyInternalPilotEngine({engine:'uploaded_mp3'}),'legacy_uploaded_prompt');
});

test('Custom AI stream states are classified separately from the legacy pilot',()=>{
 assert.equal(classifyInternalPilotEngine({mode:'ai_behavior_call_v1',streamState:'ready',engine:'sarvam'}),'custom_ai_realtime_stream_pending');
 assert.equal(classifyInternalPilotEngine({mode:'ai_behavior_call_v1',streamState:'finished',engine:'sarvam'}),'custom_ai_realtime_stream_finished');
 assert.equal(classifyInternalPilotEngine({mode:'ai_behavior_call_v1',engine:'sarvam'}),'custom_ai_behavior_nonstream_or_unverified');
});
