// Classify internal call diagnostics without conflating the legacy fixed-question
// pilot with the reviewed Custom AI behavior runtime.
export function classifyInternalPilotEngine({mode=null,streamState=null,engine=null}={}){
 if(mode==='ai_behavior_call_v1'){
  if(streamState==='finished')return 'custom_ai_realtime_stream_finished';
  if(['ready','offered','claimed'].includes(streamState))return 'custom_ai_realtime_stream_pending';
  return 'custom_ai_behavior_nonstream_or_unverified';
 }
 return engine==='sarvam'?'legacy_fixed_question_saaras':'legacy_uploaded_prompt';
}
