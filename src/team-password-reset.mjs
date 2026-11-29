import {sha256hex} from './core.mjs';
import {makePassword,randomSecret,validEmail} from './human-auth.mjs';
import {decryptSecret,verifyTotp} from './mfa.mjs';

const result=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const denied=()=>result({error:'Temporary password or authenticator code is invalid or expired.'},403);
const format=/^AR3D-TEMP-[a-f0-9]{32}$/;
const activeReset=` FROM team_password_resets r
 JOIN human_users u ON u.id=r.user_id AND u.status='active' AND u.global_role='super_admin'
 JOIN human_users issuer ON issuer.id=r.issued_by AND issuer.status='active' AND issuer.global_role='super_admin'
 JOIN human_mfa_settings m ON m.user_id=u.id AND m.enabled_at IS NOT NULL
 WHERE u.email=? AND r.token_hash=? AND r.expires_at>? AND r.failures<5`;

export async function isTeamTemporaryPassword(db,email,password){
 if(!format.test(password))return false;
 return !!await db.prepare('SELECT 1 AS ok'+activeReset).bind(email,await sha256hex(password),Date.now()).first();
}

export async function issueTeamPassword(db,user,id,at){
 if(typeof id!=='string'||id===user.id)return result({error:'Choose another active Super Admin.'},400);
 const temporaryPassword='AR3D-TEMP-'+randomSecret().slice(0,32);
 const digest=await sha256hex(temporaryPassword),now=Date.now(),expiresAt=now+30*60000;
 const event=crypto.randomUUID(),claimed='EXISTS(SELECT 1 FROM tenant_audit_events WHERE id=?)';
 const [issued]=await db.batch([
  db.prepare(`INSERT INTO tenant_audit_events(id,actor,action,target_id,created_at)
   SELECT ?,?,'team.password_reset_issued',u.id,? FROM human_users u JOIN human_mfa_settings m ON m.user_id=u.id
   WHERE u.id=? AND u.status='active' AND u.global_role='super_admin' AND m.enabled_at IS NOT NULL
   AND EXISTS(SELECT 1 FROM human_sessions s JOIN human_users a ON a.id=s.user_id
    JOIN human_mfa_settings am ON am.user_id=a.id WHERE a.id=? AND a.status='active' AND a.global_role='super_admin'
    AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.created_at>=am.enabled_at)`)
   .bind(event,user.id,at,id,user.id,user.token_hash,now),
  // checkPassword accepts only a valid digest. This also invalidates any previous ticket via trigger.
  db.prepare("UPDATE human_users SET password_hash='reset_pending',updated_at=? WHERE id=? AND "+claimed).bind(at,id,event),
  db.prepare('UPDATE human_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL AND '+claimed).bind(at,id,event),
  db.prepare('DELETE FROM human_mfa_challenges WHERE user_id=? AND '+claimed).bind(id,event),
  db.prepare('INSERT INTO team_password_resets(user_id,issued_by,token_hash,expires_at) SELECT ?,?,?,? WHERE '+claimed)
   .bind(id,user.id,digest,expiresAt,event)
 ]);
 return issued.meta.changes===1?result({temporaryPassword,expiresAt},201):result({error:'Team access changed. Refresh the team.'},409);
}

export async function finishTeamPassword(env,body,at){
 const db=env.CONTROL_DB,email=validEmail(body.email),temporary=body.temporaryPassword;
 if(typeof temporary!=='string'||!format.test(temporary))return denied();
 if(typeof body.password!=='string'||body.password.length<12||body.password.length>128||format.test(body.password))
  return result({error:'Choose a personal password of 12 to 128 characters.'},400);
 const digest=await sha256hex(temporary);
 const row=await db.prepare('SELECT u.id,m.secret_iv,m.secret_ciphertext,m.last_used_step'+activeReset).bind(email,digest,Date.now()).first();
 if(!row)return denied();
 const step=await verifyTotp(await decryptSecret(row,env),body.code,row.last_used_step);
 if(step===null){
  await db.prepare('UPDATE team_password_resets SET failures=failures+1 WHERE token_hash=? AND failures<5').bind(digest).run();
  return denied();
 }
 const pw=await makePassword(body.password),event=crypto.randomUUID();
 const claimed='EXISTS(SELECT 1 FROM tenant_audit_events WHERE id=?)';
 // The audit insert is the conditional claim. The password update invalidates the ticket via trigger.
 const [claim]=await db.batch([
  db.prepare(`INSERT INTO tenant_audit_events(id,actor,action,target_id,created_at)
   SELECT ?,u.id,'team.password_reset_completed',u.id,?`+activeReset+
   ' AND m.secret_ciphertext=? AND m.last_used_step<?').bind(event,at,email,digest,Date.now(),row.secret_ciphertext,step),
  db.prepare('UPDATE human_mfa_settings SET last_used_step=? WHERE user_id=? AND '+claimed).bind(step,row.id,event),
  db.prepare('UPDATE human_users SET password_salt=?,password_hash=?,password_iterations=?,updated_at=? WHERE id=? AND '+claimed)
   .bind(pw.salt,pw.hash,pw.iterations,at,row.id,event),
  db.prepare('UPDATE human_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL AND '+claimed).bind(at,row.id,event),
  db.prepare('DELETE FROM human_mfa_challenges WHERE user_id=? AND '+claimed).bind(row.id,event),
  db.prepare('DELETE FROM human_login_limits WHERE email_hash=? AND '+claimed).bind(await sha256hex(email),event)
 ]);
 return claim.meta.changes===1?result({ok:true}):denied();
}
