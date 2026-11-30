// Read-only public CRM catalog -> editable, independently reviewed FAQ draft.
// Never expose personal contact fields, marketing free text, prices or live stock.
import {safeBehaviorKnowledgeAlias} from './ai-behavior-language.mjs';
const safe=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&/^[\p{L}\p{M}\p{N} .&()'-]+$/u.test(s)&&safeBehaviorKnowledgeAlias(s);
const nameOk=s=>safe(s,80)&&!/^(?:yes|no)$/i.test(s.trim());
const locationOk=s=>safe(s,120);
const units={sqft:['square feet','वर्ग फीट'],sqm:['square metres','वर्ग मीटर'],sqyd:['square yards','वर्ग गज'],acre:['acres','एकड़']};
function faq(language,questions,en,hi){
 const idx=language==='en'?0:language==='hi'?1:2;
 return {question:questions[idx],answer:language==='en'?en:hi,aliases:questions.filter((_,i)=>i!==idx),retrievalVersion:3};
}
export function buildPropertyKnowledgeFaq(p,language){
 if(!['hi','en','hi-en'].includes(language)||!nameOk(p?.name)||!locationOk(p.city)||p.locality&&!locationOk(p.locality))return null;
 const n=p.name.trim(),place=[p.locality?.trim(),p.city.trim()].filter(Boolean).join(', ');
 const topic=typeof p.id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(p.id)?'p_'+p.id.toLowerCase().replaceAll('-',''):null;
 const rows=[faq(language,['Where is '+n+' located?',n+' कहाँ है?',n+' kaha hai?'],n+' is located in '+place+'.',n+' '+place+' में स्थित है।')];
 const lo=p.size_min,hi=p.size_max,unit=units[p.size_unit];
 if(unit&&typeof lo==='number'&&typeof hi==='number'&&Number.isFinite(lo)&&Number.isFinite(hi)&&lo>0&&hi>=lo&&hi<=1e8){
  const range=lo===hi?String(lo):lo+' to '+hi,rangeHi=lo===hi?String(lo):lo+' से '+hi;
  rows.push(faq(language,['What is the size of '+n+'?',n+' का साइज कितना है?',n+' ka size kitna hai?'],
   'The catalog lists the size as '+range+' '+unit[0]+'. Please confirm current details with the team.',
   'कैटलॉग में साइज '+rangeHi+' '+unit[1]+' दिया गया है। कृपया टीम से वर्तमान जानकारी की पुष्टि करें।'));
 }
 if(topic){
  rows[0].context={topic,followUps:['Where is it?','और इसका पता क्या है?','iska address kya hai?']};
  if(rows[1])rows[1].context={topic,followUps:['What is its size?','और इसका साइज?','aur iska size?','इसका साइज कितना है?','iska size kitna hai?']};
 }
 if(rows.some(f=>f.question.length>160||f.answer.length>450||!f.aliases.every(safeBehaviorKnowledgeAlias)))return null;
 return rows;
}
export async function propertyKnowledgeDraft(db,tenantId,{propertyId,language}){
 if(!propertyId){
  const {results}=await db.prepare("SELECT id,name,revision FROM properties WHERE tenant_id=? AND status='available' ORDER BY updated_at DESC,id LIMIT 100").bind(tenantId).all();
  return {properties:results.filter(p=>nameOk(p.name)).map(p=>({id:p.id,name:p.name,revision:p.revision})),draftOnly:true,callsStarted:0};
 }
 const p=await db.prepare("SELECT id,name,city,locality,size_min,size_max,size_unit,revision FROM properties WHERE tenant_id=? AND id=? AND status='available'").bind(tenantId,propertyId).first();
 if(!p)return null;
 const rows=buildPropertyKnowledgeFaq(p,language);
 return rows?{propertyId:p.id,revision:p.revision,faq:rows.map(f=>({...f,propertySource:{propertyId:p.id,revision:p.revision}})),draftOnly:true,callsStarted:0}:null;
}

// Source pins are part of the approved configuration digest. They do not
// mutate approved text or generate new paid audio. One bounded indexed
// predicate can be reused in the existing realtime CRM authorization query.
export function propertyKnowledgeSourceGuard(config){
 const pins=[...new Map((config.faq||[]).filter(f=>f.propertySource).map(f=>[f.propertySource.propertyId,f.propertySource])).values()];
 if(!pins.length)return {sql:'',args:[]};
 if(pins.length>20)throw Error('behavior_property_source_limit');
 return {sql:" AND NOT EXISTS(SELECT 1 FROM json_each(?) pin WHERE NOT EXISTS(SELECT 1 FROM properties p WHERE p.tenant_id=? AND p.id=json_extract(pin.value,'$.propertyId') AND p.revision=json_extract(pin.value,'$.revision') AND p.status='available'))",args:[JSON.stringify(pins)]};
}
export async function assertCurrentPropertyKnowledge(db,tid,config){
 const guard=propertyKnowledgeSourceGuard(config);
 if(!guard.sql)return true;
 const row=await db.prepare('SELECT 1 AS ok WHERE 1=1'+guard.sql).bind(...guard.args,tid).first();
 if(!row)throw Error('behavior_property_knowledge_stale_reimport_and_review');
 return true;
}
