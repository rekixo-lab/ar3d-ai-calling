// Shared tenant-scoped authorization for editing and rehearsing industry AI configurations.
import {currentSuperAdminMfa,requireMembership} from './human-auth.mjs';
const tenantIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function industryEditorDenied(db,user,tenantId,{write=false,now=Date.now()}={}){
 if(!user||typeof tenantId!=='string'||!tenantIdPattern.test(tenantId))return {code:'forbidden',status:403};
 if(user.globalRole==='super_admin'){
  if(!await currentSuperAdminMfa(db,user,now))return {code:'current_super_admin_mfa_required',status:403};
  const tenant=await db.prepare("SELECT id FROM tenants WHERE id=? AND status IN('active','trial')").bind(tenantId).first();
  return tenant?null:{code:'tenant_unavailable',status:404};
 }
 return await requireMembership(db,user,tenantId,write)?null:{code:'forbidden',status:403};
}
