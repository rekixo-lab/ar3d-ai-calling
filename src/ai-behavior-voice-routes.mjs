// Current-MFA Super Admin review, MP3 upload/listen and explicitly funded Sarvam generation.
// Never submits a phone call. No live customer data, provider request retry or client-minute debit.
import {mutationOriginAllowed} from './human-auth.mjs';
import {industryEditorDenied} from './industry-editor-access.mjs';
import {readBehaviorVersion,verifyBehaviorVersion} from './ai-behavior-routes.mjs';
import {sha256hex} from './core.mjs';
import {behaviorVoicePlan,sarvamSpeechRequest} from './ai-behavior-voice-plan.mjs';
import {audioSha,validMP3Header,SCHOOL_AUDIO_MAX} from './industry-school-voice-plan.mjs';
import {readBoundedBytes,answerContentType} from './scripted-speech.mjs';
import {resolveFundingEnv,resolvedFunding} from './provider-funding.mjs';
import {manualCostRows,providerBudgetPosition} from './provider-cost-reservations.mjs';
import {recordProviderFault} from './provider-safety.mjs';
import {validTelephonyAudio,telephonyAudioFromWav,telephonyAudioPreview,TELEPHONY_AUDIO_TYPE,TELEPHONY_MAX_BYTES} from './ai-behavior-telephony-audio.mjs';
const BASE='/v1/human/ai-behavior-voice/';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(d,status=200)=>Response.json(d,{status,headers});
const error=(c,status=400)=>json({error:c},status);
const reason=x=>typeof x==='string'&&x.trim().length>=10&&x.length<=300&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(x);
const session="EXISTS(SELECT 1 FROM human_sessions s JOIN human_users u ON u.id=s.user_id JOIN human_mfa_settings m ON m.user_id=u.id WHERE u.id=? AND u.global_role='super_admin' AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at)";
const eligible="EXISTS(SELECT 1 FROM tenants WHERE id=? AND status IN('active','trial'))";
const current="(SELECT MAX(revision) FROM ai_behavior_versions WHERE tenant_id=? AND agent_id=?)=?";
const streaming=s=>s.plan.voice.streamAudio==='mulaw8k';
const audioType=s=>streaming(s)?TELEPHONY_AUDIO_TYPE:'audio/mpeg';
const validAudio=(s,bytes)=>streaming(s)?validTelephonyAudio(bytes):bytes instanceof Uint8Array&&bytes.length<=SCHOOL_AUDIO_MAX&&validMP3Header(bytes);
function storage(env){return typeof env.RECORDINGS?.put==='function'&&typeof env.RECORDINGS?.get==='function'}
function providerReady(env){return typeof env.SARVAM_API_KEY==='string'&&!!env.SARVAM_API_KEY.trim()&&env.SARVAM_API_KEY.length<=512&&env.AR3D_CAMPAIGN_SARVAM_DISCLOSURE==='approved'}
async function body(req){
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('invalid_behavior_voice_payload');
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)))}catch{throw Error('invalid_behavior_voice_payload')}
}
const reviewTable=s=>s.owner?'ai_owner_test_reviews':'ai_behavior_reviews';
const assetTable=s=>s.owner?'ai_owner_test_audio_assets':'ai_behavior_audio_assets';
export async function ownerScope(env,tenantId,actor){
 const claim=env.AR3D_INTERNAL_TEST_FUNDED_CLAIM_ID,lead=env.AR3D_SCRIPTED_PILOT_LEAD_ID,phone=env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER;
 if(!actor||!uuid(claim)||!uuid(lead)||tenantId!==env.AR3D_SCRIPTED_PILOT_TENANT_ID||!/^\+91[6-9]\d{9}$/.test(phone))return null;
 const row=await env.CRM_DB.prepare("SELECT 1 AS ok FROM lead_consent_claims c JOIN leads l ON l.tenant_id=c.tenant_id AND l.id=c.lead_id AND l.mobile_e164=c.destination WHERE c.id=? AND c.tenant_id=? AND c.lead_id=? AND c.destination=? AND c.submitted_by=? AND c.reviewed_by=? AND c.review_status='approved' AND c.declared_status='yes' AND c.consent_type='explicit' AND c.purpose_code='internal_ai_test' AND c.evidence_reference=?")
  .bind(claim,tenantId,lead,phone,actor,actor,'internal-ai-test-owner:'+claim).first();
 return row?sha256hex(JSON.stringify(['owner-number-review-v1',tenantId,lead,phone,actor])):null;
}
const args=s=>[s.tid,s.id,s.rev];
async function review(db,s){return db.prepare('SELECT * FROM '+reviewTable(s)+' WHERE tenant_id=? AND agent_id=? AND revision=?').bind(...args(s)).first()}
async function asset(db,s,p){return db.prepare('SELECT * FROM '+assetTable(s)+' WHERE tenant_id=? AND agent_id=? AND revision=? AND prompt_id=?').bind(...args(s),p.id).first()}
function key(s,p,sha){return ['ai-behavior-voice','v1',s.tid,s.id,String(s.rev),s.v.digest,p.id,sha+(streaming(s)?'.ulaw':'.mp3')].join('/')}
async function readAsset(env,s,p,a){
 if(!a||!['ready','approved','rejected'].includes(a.state)||a.config_sha256!==s.v.digest||a.speech_sha256!==p.speechSha256||!digest(a.audio_sha256))throw Error('behavior_audio_unavailable');
 const obj=await env.RECORDINGS.get(key(s,p,a.audio_sha256));
 if(!obj?.body||obj.size!==a.byte_count||obj.httpMetadata?.contentType!==audioType(s))throw Error('behavior_audio_integrity');
 const bytes=await readBoundedBytes({headers:new Headers({'content-length':String(obj.size)}),body:obj.body},SCHOOL_AUDIO_MAX);
 if(!validAudio(s,bytes)||bytes.length!==a.byte_count||await audioSha(bytes)!==a.audio_sha256)throw Error('behavior_audio_integrity');
 return bytes;
}
async function funding(env){
 if(!providerReady(env)||!storage(env))return null;
 const f=resolvedFunding(await resolveFundingEnv(env)),g=f?.config?.fundingGuard;
 return f?.source==='manual_balance'&&g?.kind==='manual_balance'&&f.config.sarvam.currency==='INR'?f.config:null;
}
function publicAsset(a,user,s){
 return a?{state:a.state,source:a.source,sha256:a.audio_sha256,bytes:a.byte_count,estimatedMicros:a.reserved_micros,
 canReview:a.state==='ready'&&(s.owner?a.claimed_by===user.id:a.claimed_by!==user.id),reviewReason:a.review_reason??null}:null;
}
async function status(env,s,user){
 const db=env.CONTROL_DB,r=await review(db,s);
 const latest=await db.prepare('SELECT MAX(revision) AS revision FROM ai_behavior_versions WHERE tenant_id=? AND agent_id=?').bind(s.tid,s.id).first();
 const isLatest=latest?.revision===s.rev;
 const records=await db.prepare('SELECT * FROM '+assetTable(s)+' WHERE tenant_id=? AND agent_id=? AND revision=?').bind(...args(s)).all();
 const assets=new Map(records.results.map(a=>[a.prompt_id,a]));
 const config=await funding(env);
 let available=null;
 if(config){const b=await providerBudgetPosition(db,config);available=b.accounts.find(a=>a.provider==='sarvam')?.remainingMicros??null}
 const prompts=s.plan.prompts.map(p=>({...p,asset:publicAsset(assets.get(p.id),user,s)}));
 const approved=prompts.filter(p=>p.asset?.state==='approved').length;
 return {ownerTest:!!s.owner,ownerTestAvailable:!!s.availableOwner,numberLast4:s.availableOwner?env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER.slice(-4):null,digest:s.v.digest,revision:s.rev,isLatest,review:r?{decision:r.decision,reason:r.reason,reviewedAt:r.reviewed_at}:null,
  canReview:!r&&isLatest&&(!!s.owner||s.v.createdBy!==user.id),canPrepare:r?.decision==='approved'&&isLatest&&storage(env),
  generationConfigured:!!config&&available!==null,availableSarvamMicros:available,voice:s.plan.voice,prompts,
  approvedPrompts:approved,allAudioReviewed:r?.decision==='approved'&&approved===prompts.length,callable:false,published:false};
}
async function claim(env,s,p,source,user,now,config){
 const db=env.CONTROL_DB,stamp=new Date(now).toISOString(),g=config?.fundingGuard;
 const generated=source==='generated',cost=generated?p.estimatedMicros:0;
 const rows=generated?manualCostRows(config):null;
 const prefix=generated?'WITH cost_rows AS ('+rows.sql+') ':'';
 const money=generated?" AND EXISTS(SELECT 1 FROM provider_manual_funding_control WHERE id=1 AND enabled=1 AND revision=?)"+
  " AND (SELECT MAX(sequence) FROM provider_balance_snapshots WHERE provider='plivo')=?"+
  " AND (SELECT MAX(sequence) FROM provider_balance_snapshots WHERE provider='sarvam')=?"+
  " AND NOT EXISTS(SELECT 1 FROM provider_safety_events e WHERE provider='sarvam' AND kind='blocked' AND sequence=(SELECT MAX(sequence) FROM provider_safety_events WHERE provider=e.provider))"+
  " AND NOT EXISTS(SELECT 1 FROM cost_rows WHERE mismatch<>0)"+
  " AND NOT EXISTS(SELECT 1 FROM tenant_minute_holds h WHERE h.state='held' AND NOT EXISTS(SELECT 1 FROM provider_cost_reservations r WHERE r.tenant_id=h.tenant_id AND r.job_id=h.job_id))"+
  " AND ?>=?+COALESCE((SELECT SUM(sarvam) FROM cost_rows),0)":"";
 const insert=db.prepare(prefix+"INSERT INTO "+assetTable(s)+"(tenant_id,agent_id,revision,prompt_id,config_sha256,speech_sha256,source,reserved_micros,funding_sequence,claimed_by,claimed_at)"+
  " SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE "+session+" AND "+eligible+" AND "+current+
  " AND EXISTS(SELECT 1 FROM "+reviewTable(s)+" WHERE tenant_id=? AND agent_id=? AND revision=? AND decision='approved' AND config_sha256=?)"+
  " AND NOT EXISTS(SELECT 1 FROM "+assetTable(s)+" WHERE tenant_id=? AND agent_id=? AND revision=? AND prompt_id=?)"+money)
  .bind(...(generated?rows.values:[]),...args(s),p.id,s.v.digest,p.speechSha256,source,cost,generated?g.sarvamSequence:null,user.id,stamp,
   user.id,user.token_hash,now,s.tid,...args(s),...args(s),s.v.digest,...args(s),p.id,
   ...(generated?[g.revision,g.plivoSequence,g.sarvamSequence,config.sarvam.capMicros,cost]:[]));
 const result=await insert.run();
 return Number(result.meta.changes)===1;
}
async function failClaim(db,s,p,clock){
 await db.prepare("UPDATE "+assetTable(s)+" SET state='failed',finished_at=? WHERE tenant_id=? AND agent_id=? AND revision=? AND prompt_id=? AND state='claimed'").bind(new Date(clock()).toISOString(),...args(s),p.id).run();
}
async function saveAudio(env,s,p,user,bytes,clock){
 if(!validAudio(s,bytes))throw Error(streaming(s)?'invalid_behavior_telephony_audio':'invalid_behavior_mp3');
 const sha=await audioSha(bytes),r2key=key(s,p,sha);
 await env.RECORDINGS.put(r2key,bytes,{onlyIf:new Headers({'If-None-Match':'*'}),sha256:sha,httpMetadata:{contentType:audioType(s),cacheControl:'private, no-store'}});
 const candidate={state:'ready',config_sha256:s.v.digest,speech_sha256:p.speechSha256,audio_sha256:sha,byte_count:bytes.length};
 await readAsset(env,s,p,candidate);
 const stamp=clock(),db=env.CONTROL_DB;
 const result=await db.prepare("UPDATE "+assetTable(s)+" SET state='ready',audio_sha256=?,byte_count=?,finished_at=? WHERE tenant_id=? AND agent_id=? AND revision=? AND prompt_id=? AND state='claimed' AND claimed_by=? AND "+session+" AND "+eligible)
  .bind(sha,bytes.length,new Date(stamp).toISOString(),...args(s),p.id,user.id,user.id,user.token_hash,stamp,s.tid).run();
 if(result.meta.changes!==1)throw Error('behavior_audio_claim_lost');
}
export async function handleAiBehaviorVoiceRequest(req,env,user,{now=Date.now(),fetcher=fetch}={}){
 const url=new URL(req.url);if(!url.pathname.startsWith(BASE))return null;
 const m=url.pathname.match(/^\/v1\/human\/ai-behavior-voice\/([^/]+)\/([1-9]\d{0,2})(?:\/(review)|\/prompts\/([a-z][a-z0-9_]{0,39})\/(upload|generate|audio|review))?$/);
 if(!m||!uuid(m[1])||Number(m[2])>100)return error('invalid_behavior_voice_scope');
 const id=m[1],rev=Number(m[2]),op=m[3]?'config_review':m[5]||'status',tid=url.searchParams.get('tenantId'),get=op==='status'||op==='audio';
 const ownerRequested=url.searchParams.get('ownerTest')==='1';
 if(!uuid(tid)||[...url.searchParams].length!==(ownerRequested?2:1))return error('invalid_behavior_voice_scope');
 if(req.method!==(get?'GET':'POST'))return error('method_not_allowed',405);
 if(user?.globalRole!=='super_admin')return error('super_admin_required',403);
 if(!get&&!mutationOriginAllowed(req))return error('same_origin_required',403);
 const started=Date.now(),clock=()=>now+Math.max(0,Date.now()-started),db=env.CONTROL_DB;
 try{
  const denied=await industryEditorDenied(db,user,tid,{write:!get,now});
  if(denied)return error(denied.code,denied.status);
  const v=await readBehaviorVersion(db,tid,id,rev);if(!v)return error('behavior_version_not_found',404);
  const s={tid,id,rev,v,plan:await behaviorVoicePlan(v.config)};
  if(v.createdBy===user.id&&v.config.mode==='conversational'&&v.config.voice.groundedRepliesVersion===1)
   s.availableOwner=await ownerScope(env,tid,user.id);
  if(ownerRequested){
   if(!s.availableOwner)return error('owner_test_scope_required',403);
   s.owner=s.availableOwner;
   const saved=await review(db,s);
   if(saved&&saved.scope_hash!==s.owner)return error('owner_test_number_changed',409);
  }
  if(op==='status')return json(await status(env,s,user));
  if(op==='config_review'){
   const d=await body(req);
   if(!exact(d,['digest','decision','reason','acknowledge'])||d.digest!==v.digest||!['approved','rejected'].includes(d.decision)||!reason(d.reason)||d.acknowledge!==true)return error('invalid_behavior_review');
   if(!s.owner&&v.createdBy===user.id)return error('independent_behavior_reviewer_required',403);
   const stamp=clock();
   const r=await db.prepare("INSERT INTO "+reviewTable(s)+"(tenant_id,agent_id,revision,config_sha256,decision,reason,reviewed_by,reviewed_at"+(s.owner?",scope_hash":"")+") SELECT ?,?,?,?,?,?,?,?"+(s.owner?",?":"")+" WHERE "+
    session+" AND "+eligible+" AND "+current+" AND NOT EXISTS(SELECT 1 FROM "+reviewTable(s)+" WHERE tenant_id=? AND agent_id=? AND revision=?)")
    .bind(...args(s),v.digest,d.decision,d.reason.trim(),user.id,new Date(stamp).toISOString(),...(s.owner?[s.owner]:[]),user.id,user.token_hash,stamp,tid,...args(s),...args(s)).run();
   return r.meta.changes===1?json(await status(env,s,user),201):error('behavior_review_conflict',409);
  }
  const p=s.plan.prompts.find(x=>x.id===m[4]);if(!p)return error('behavior_prompt_not_found',404);
  if(!storage(env))return error('behavior_audio_storage_unavailable',503);
  if(op==='audio'){
   const a=await asset(db,s,p);if(!a||!['ready','approved','rejected'].includes(a.state))return error('behavior_audio_not_found',404);
   const bytes=await readAsset(env,s,p,a);
   if(await industryEditorDenied(db,user,tid,{now:clock()}))return error('forbidden',403);
   const preview=streaming(s)?telephonyAudioPreview(bytes):bytes;
   return new Response(preview,{headers:{...headers,'Content-Type':streaming(s)?'audio/wav':'audio/mpeg','Content-Length':String(preview.length)}});
  }
  if(op==='review'){
   const d=await body(req),a=await asset(db,s,p);
   if(!exact(d,['audioSha256','decision','reason','acknowledgeListened'])||!digest(d.audioSha256)||!['approved','rejected'].includes(d.decision)||!reason(d.reason)||d.acknowledgeListened!==true)return error('invalid_behavior_audio_review');
   if(!a||a.state!=='ready'||a.audio_sha256!==d.audioSha256)return error('behavior_audio_review_conflict',409);
   if(!s.owner&&a.claimed_by===user.id)return error('independent_audio_reviewer_required',403);
   await readAsset(env,s,p,a);
   const stamp=clock();
   const updated=await db.prepare("UPDATE "+assetTable(s)+" SET state=?,reviewed_by=?,reviewed_at=?,review_reason=? WHERE tenant_id=? AND agent_id=? AND revision=? AND prompt_id=? AND state='ready' AND audio_sha256=? AND "+session+" AND "+eligible+" AND "+current)
    .bind(d.decision,user.id,new Date(stamp).toISOString(),d.reason.trim(),...args(s),p.id,d.audioSha256,user.id,user.token_hash,stamp,tid,...args(s)).run();
   return updated.meta.changes===1?json(await status(env,s,user)):error('behavior_audio_review_conflict',409);
  }
  if((await review(db,s))?.decision!=='approved')return error('behavior_configuration_review_required',409);
  if(await asset(db,s,p))return error('behavior_audio_already_prepared_use_new_version',409);
  let bytes,request,config=null;
  if(op==='upload'){
   const code=streaming(s)?'invalid_behavior_telephony_audio':'invalid_behavior_mp3';
   const type=answerContentType(req.headers);
   if(req.headers.get('x-behavior-digest')!==v.digest||(streaming(s)?!['audio/wav','audio/x-wav'].includes(type):type!=='audio/mpeg'))return error(code);
   try{
    bytes=await readBoundedBytes(req,streaming(s)?TELEPHONY_MAX_BYTES*2+65536:SCHOOL_AUDIO_MAX);
    if(streaming(s))bytes=telephonyAudioFromWav(bytes);
   }catch{return error(code)}
   if(!validAudio(s,bytes))return error(code);
  }else{
   const d=await body(req);
   if(!exact(d,['digest','speechSha256','expectedMicros','confirm'])||d.digest!==v.digest||d.speechSha256!==p.speechSha256||
    !Number.isSafeInteger(p.estimatedMicros)||d.expectedMicros!==p.estimatedMicros||d.confirm!=='GENERATE_REVIEWED_STATIC_PROMPT_NO_CALLS')return error('invalid_behavior_generation_confirmation');
   request=sarvamSpeechRequest(p,s.plan.voice);
   config=await funding(env);if(!config)return error('behavior_tts_funding_or_provider_required',409);
  }
  if(!await claim(env,s,p,op==='upload'?'uploaded':'generated',user,clock(),config))return error('behavior_audio_claim_or_budget_unavailable',409);
  try{
   if(await industryEditorDenied(db,user,tid,{now:clock()}))throw Error('behavior_audio_claim_lost');
   if(op==='generate'){
    const response=await fetcher('https://api.sarvam.ai/text-to-speech/stream',{method:'POST',
     headers:{'api-subscription-key':env.SARVAM_API_KEY,'Content-Type':'application/json','Accept':audioType(s)},
     body:JSON.stringify(request),redirect:'manual',signal:AbortSignal.timeout(15000)});
    if(!response.ok||answerContentType(response.headers)!==audioType(s)){
     try{await response.body?.cancel()}catch{}
     await recordProviderFault(db,'sarvam',response.status,'behavior-tts:'+crypto.randomUUID(),clock());
     throw Error('behavior_tts_provider_failed');
    }
    bytes=await readBoundedBytes(response,streaming(s)?TELEPHONY_MAX_BYTES:SCHOOL_AUDIO_MAX);
   }
   await saveAudio(env,s,p,user,bytes,clock);
  }catch{
   await failClaim(db,s,p,clock);
   return error('behavior_audio_preparation_failed_reservation_retained',503);
  }
  return json(await status(env,s,user),201);
 }catch(e){
  const code=String(e?.message||'');
  if(code.startsWith('invalid_behavior_'))return error(code);
  if(['behavior_audio_integrity','behavior_version_integrity'].includes(code))return error(code,503);
  return error('behavior_voice_unavailable',503);
 }
}

// Internal package reader: metadata and hashes are pinned. Actual playback must
// re-read and verify the exact R2 clip. New sessions use the latest version;
// already-pinned sessions may keep their reviewed historical package.
export async function readApprovedBehaviorPack(env,{tenantId:tid,agentId:id,revision:rev,configDigest=null,manifestDigest=null,requireLatest=true},owner=null){
 if(!uuid(tid)||!uuid(id)||!Number.isInteger(rev)||rev<1||rev>100||
  (!requireLatest&&(!digest(configDigest)||!digest(manifestDigest))))throw Error('behavior_pack_scope_invalid');
 const db=env.CONTROL_DB;
 // Load the pinned version, current revision and its review in one snapshot.
 // This check runs twice around the dispatch claim, under the queue's D1 budget.
 const row=await db.prepare(`SELECT v.*,t.display_name,
   (SELECT MAX(w.revision) FROM ai_behavior_versions w WHERE w.tenant_id=v.tenant_id AND w.agent_id=v.agent_id) AS latest,
   r.decision,r.config_sha256 AS reviewed_digest,r.reviewed_by,${owner?'r.scope_hash':'NULL'} AS review_scope
   FROM tenants t LEFT JOIN ai_behavior_versions v ON v.tenant_id=t.id AND v.agent_id=? AND v.revision=?
   LEFT JOIN ${reviewTable({owner})} r ON r.tenant_id=v.tenant_id AND r.agent_id=v.agent_id AND r.revision=v.revision
   WHERE t.id=? AND t.status='active'`).bind(id,rev,tid).first();
 if(!row)throw Error('behavior_pack_tenant_unavailable');
 if(!row.agent_id||configDigest!==null&&configDigest!==row.config_sha256)throw Error('behavior_pack_version_changed');
 const v=await verifyBehaviorVersion(row);
 if(requireLatest){
  if(v.config.voice.consentCompany!==undefined&&v.config.voice.consentCompany!==String(row.display_name||'').normalize('NFC').trim())throw Error('behavior_pack_consent_company_changed');
  if(row.latest!==rev)throw Error('behavior_pack_version_changed');
 }
 if(owner&&(row.review_scope!==owner||row.decision!=='approved'))throw Error('behavior_owner_review_unavailable');
 if(row.decision!=='approved'||row.reviewed_digest!==v.digest||(owner?row.reviewed_by!==row.created_by:row.reviewed_by===row.created_by))throw Error('behavior_pack_review_required');
 const plan=await behaviorVoicePlan(v.config),s={tid,id,rev,v,plan,owner};
 const records=await db.prepare('SELECT * FROM '+assetTable(s)+' WHERE tenant_id=? AND agent_id=? AND revision=?').bind(...args(s)).all();
 if(records.results.length!==plan.prompts.length)throw Error('behavior_pack_audio_incomplete');
 const assets=new Map(records.results.map(a=>[a.prompt_id,a]));
 const entries=plan.prompts.map(p=>{
  const a=assets.get(p.id);
  if(!a||a.state!=='approved'||!a.reviewed_by||(owner?(a.reviewed_by!==row.created_by||a.claimed_by!==row.created_by):a.reviewed_by===a.claimed_by)||a.config_sha256!==v.digest||a.speech_sha256!==p.speechSha256||
   !digest(a.audio_sha256)||!Number.isSafeInteger(a.byte_count)||a.byte_count<4||a.byte_count>SCHOOL_AUDIO_MAX)throw Error('behavior_pack_audio_unapproved');
  return {promptId:p.id,speechSha256:p.speechSha256,audioSha256:a.audio_sha256,bytes:a.byte_count};
 });
 const manifest={schemaVersion:1,tenantId:tid,agentId:id,revision:rev,configDigest:v.digest,entries,...(owner?{ownerScopeHash:owner}:{})};
 const manifestSha256=await sha256hex('ar3d:behavior-pack:v1:'+JSON.stringify(manifest));
 if(manifestDigest!==null&&manifestDigest!==manifestSha256)throw Error('behavior_pack_digest_changed');
 return {config:v.config,voice:plan.voice,manifest,manifestSha256,callable:false};
}
export async function readInternalJobPack(env,pin,job){
 const claim=env.AR3D_INTERNAL_TEST_FUNDED_CLAIM_ID;
 if(uuid(claim)&&job.tenant_id===pin.tenantId&&job.lead_id===env.AR3D_SCRIPTED_PILOT_LEAD_ID&&
    job.destination===env.AR3D_SCRIPTED_PILOT_VERIFIED_NUMBER&&job.purpose_code==='internal_ai_test'&&
    job.max_seconds===90&&job.consent_ref==='internal-ai-test-owner:'+claim){
  const owner=await ownerScope(env,pin.tenantId,job.reviewed_by);
  if(owner){
   try{return await readApprovedBehaviorPack(env,pin,owner)}
   catch(e){if(!['behavior_owner_review_unavailable','behavior_pack_digest_changed','behavior_pack_audio_incomplete','behavior_pack_audio_unapproved'].includes(e.message))throw e}
  }
 }
 return readApprovedBehaviorPack(env,pin);
}
export async function readPinnedBehaviorPrompt(env,pin,promptId){
 const pack=await readApprovedBehaviorPack(env,{tenantId:pin.tenantId,agentId:pin.agentId,revision:pin.revision,configDigest:pin.configDigest,manifestDigest:pin.manifestDigest,requireLatest:false});
 return readBehaviorPackPrompt(env,pack,promptId);
}
// Only call with a freshly verified server-owned package, never client input.
export async function readBehaviorPackPrompt(env,pack,promptId){
 const m=pack.manifest,entry=m.entries.find(x=>x.promptId===promptId);
 if(!entry)throw Error('behavior_pack_prompt_unavailable');
 const plan=await behaviorVoicePlan(pack.config),p=plan.prompts.find(x=>x.id===promptId);
 const s={tid:m.tenantId,id:m.agentId,rev:m.revision,v:{digest:m.configDigest},plan};
 return readAsset(env,s,p,{state:'approved',config_sha256:m.configDigest,speech_sha256:entry.speechSha256,audio_sha256:entry.audioSha256,byte_count:entry.bytes});
}
