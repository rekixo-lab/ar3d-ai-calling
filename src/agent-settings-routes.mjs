// Authenticated, tenant-scoped agent list and detail view. No agent activation or dialing.
import {requireMembership} from './human-auth.mjs';
import {resolveCrmDb} from './core.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(error,status=400)=>json({error},status);
const agentPath=/^\/v1\/human\/agents\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i;
export async function handleAgentSettingsRequest(req,env,user){
  const u=new URL(req.url),path=u.pathname,method=req.method;
  const match=path.match(agentPath);
  if(path!=='/v1/human/agents'&&!match)return null;
  try{
    if(path==='/v1/human/agents'&&method==='POST')return null; // existing create endpoint
    if(!['GET','PATCH'].includes(method))return fail('method not allowed',405);
    if(method==='PATCH')return fail('company_ai_managed_by_super_admin',403);
    const member=await requireMembership(env.CONTROL_DB,user,u.searchParams.get('tenantId'),false);
    if(!member)return fail('forbidden',403);
    const db=resolveCrmDb(env,member),tid=member.tenant_id;
    if(!match){
      const rows=await db.prepare("SELECT id,display_name AS displayName,language_mode AS languageMode,questions_json AS questionsJson,status,created_at AS createdAt,updated_at AS updatedAt FROM agents WHERE tenant_id=? ORDER BY created_at DESC,id DESC LIMIT 100").bind(tid).all();
      return json({agents:rows.results.map(r=>({id:r.id,displayName:r.displayName,languageMode:r.languageMode,
        questions:JSON.parse(r.questionsJson),status:r.status,createdAt:r.createdAt,updatedAt:r.updatedAt})),
        notice:'Contact your Super Admin to request changes to these company agents.'});
    }
    const id=match[1];
    const existing=await db.prepare("SELECT id,display_name AS displayName,language_mode AS languageMode,questions_json AS questionsJson,status FROM agents WHERE tenant_id=? AND id=?").bind(tid,id).first();
    if(!existing)return fail('agent not found',404);
    return json({agent:{...existing,questions:JSON.parse(existing.questionsJson)}});
  }catch(e){
    const message=String(e?.message||'');
    if(/invalid|question|body|too large|no agent updates|Agent needs/i.test(message))return fail(message);
    if(/not provisioned|not configured/i.test(message))return fail('database not provisioned',503);
    console.error('AR3D agent settings error',e);return fail('internal server error',500);
  }
}
