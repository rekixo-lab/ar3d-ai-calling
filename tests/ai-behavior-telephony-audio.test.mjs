import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeMuLaw,decodeMuLaw,validTelephonyAudio,telephonyAudioFromWav,telephonyAudioPreview,telephonyFrameBase64,telephonySilence} from '../src/ai-behavior-telephony-audio.mjs';
test('G.711 sample encoding matches fixed signed PCM vectors and all 256 decode/re-encode values',()=>{
 for(const [s,code,decoded] of [[0,255,0],[-1,127,0],[1000,206,988],[-1000,78,-988],[32767,128,32124],[-32768,0,-32124]])
  {assert.equal(encodeMuLaw(s),code);assert.equal(decodeMuLaw(code),decoded)}
 for(let i=0;i<256;i++)assert.equal(encodeMuLaw(decodeMuLaw(i)),i===127?255:i);
 const a=Uint8Array.from({length:800},(_,i)=>i%2?206:78),wav=telephonyAudioPreview(a);
 assert.equal(wav.length,1644);
 assert.deepEqual(telephonyAudioFromWav(wav),a);
 assert.equal(new DataView(wav.buffer).getInt16(44,true),-988);
 assert.equal(new DataView(wav.buffer).getInt16(46,true),988);
});
test('malformed, stereo, mismatched rate and compressed WAVs are never accepted as telephony input',()=>{
 const wav=telephonyAudioPreview(new Uint8Array(800).fill(255));
 for(const [offset,value,width] of [[4,1,4],[20,7,2],[22,2,2],[24,16000,4],[28,32000,4],[32,4,2],[34,8,2],[40,999999,4],[40,1599,4]]){
  const bad=wav.slice(),d=new DataView(bad.buffer);
  if(width===4)d.setUint32(offset,value,true);else d.setUint16(offset,value,true);
  assert.throws(()=>telephonyAudioFromWav(bad),/invalid_behavior_telephony_audio/);
 }
 assert.throws(()=>telephonyAudioFromWav(wav.subarray(0,-1)),/invalid_behavior_telephony_audio/);
 assert.equal(validTelephonyAudio(wav),false);
 assert.equal(validTelephonyAudio(new Uint8Array(159)),false);
 assert.equal(validTelephonyAudio(new Uint8Array(524289)),false);
 assert.equal(validTelephonyAudio(new Uint8Array(160).fill(255)),true);
});
test('carrier frames contain only raw samples; bounded natural pause contains G.711 silence',()=>{
 const silence=telephonySilence(450);
 assert.equal(silence.length,3600);assert.ok(silence.every(b=>b===255));
 const frame=silence.subarray(0,160);
 assert.deepEqual(Uint8Array.from(atob(telephonyFrameBase64(frame)),s=>s.charCodeAt(0)),frame);
 assert.throws(()=>telephonyFrameBase64(silence),/invalid_behavior_telephony_audio/);
 assert.throws(()=>telephonySilence(1001),/invalid_behavior_telephony_audio/);
});
