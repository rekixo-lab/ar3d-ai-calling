import {currentSuperAdminMfa,requireMembership,mutationOriginAllowed} from './human-auth.mjs';
import {readBoundedBytes} from './scripted-speech.mjs';
const BASE='/v1/human/credits/packages';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const amount=v=>Number.isSafeInteger(v)&&v>=100&&v<=1000000000;
const seconds=v=>Number.isSafeInteger(v)&&v>=60&&v<=6000000&&v%60===0;
const name=v=>typeof v==='string'&&v.trim()===v&&v.length>=2&&v.length<=80&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
const iso=n=>new Date(n).toISOString();
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const err=(error,status=400)=>json({error},status);
const publicPackage=p=>({id:p.id,name:p.name,amountPaise:p.amount_paise,purchasedSeconds:p.purchased_seconds});
const adminPackage=p=>({...publicPackage(p),state:p.state,publishedAt:p.published_at,retiredAt:p.retired_at,publishedBy:p.published_by,retiredBy:p.retired_by});
const activeAdmin="EXISTS(SELECT 1 FROM human_users u JOIN human_sessions s ON s.user_id=u.id JOIN human_mfa_settings m ON m.user_id=u.id WHERE u.id=? AND u.global_role='super_admin' AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND m.enabled_at IS NOT NULL AND s.created_at>=m.enabled_at)";
export async function listCreditPackages(db){
 const rows=(await db.prepare("SELECT * FROM credit_packages WHERE state='active' ORDER BY purchased_seconds,amount_paise,id LIMIT 30").all()).results;
 return rows.map(publicPackage);
}
export async function handleCreditPackages(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url);if(url.pathname!==BASE)return null;
 if(!['GET','POST'].includes(req.method))return err('method not allowed',405);
 const db=env.CONTROL_DB,admin=user?.globalRole==='super_admin';
 if(!db)return err('credit packages unavailable',503);
 if(!user?.id||!token(user.token_hash))return err('forbidden',403);
 try{
  if(req.method==='GET'){
   if(!admin||!await currentSuperAdminMfa(db,user,now))return err('current Super Admin MFA required',403);
   const offset=url.searchParams.get('offset')||'0';
   if([...url.searchParams].some(([k])=>k!=='offset')||url.searchParams.getAll('offset').length>1||!/^\d{1,5}$/.test(offset))return err('invalid query');
   const rows=(await db.prepare("SELECT * FROM credit_packages ORDER BY CASE WHEN state='active' THEN 0 ELSE 1 END,published_at DESC,id LIMIT 51 OFFSET ?").bind(Number(offset)).all()).results;
   return json({packages:rows.slice(0,50).map(adminPackage),hasMore:rows.length>50});
  }
  if(url.search||!mutationOriginAllowed(req))return err('same origin required',403);
  let d;
  try{
   if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return err('invalid request');
   d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedBytes(req,2048)));
  }catch{return err('invalid request')}
  if(!uuid(d?.id))return err('invalid request ID');
  const stamp=iso(now),conflict=()=>err('Package changed, retired or another credit request is open. Refresh and try again.',409);
  if(d.action==='publish'||d.action==='retire'){
   if(!admin||!await currentSuperAdminMfa(db,user,now))return err('current Super Admin MFA required',403);
   const args=[user.id,user.token_hash,now];
   const read=()=>db.prepare('SELECT * FROM credit_packages WHERE id=?').bind(d.id).first();
   let row=await read(),result;
   if(d.action==='publish'){
    if(!exact(d,['id','action','name','amountPaise','purchasedSeconds'])||!name(d.name)||!amount(d.amountPaise)||!seconds(d.purchasedSeconds))return err('invalid package');
    if(row)return row.published_by===user.id&&row.name===d.name&&row.amount_paise===d.amountPaise&&row.purchased_seconds===d.purchasedSeconds?json({package:adminPackage(row)}):conflict();
    result=await db.prepare("INSERT INTO credit_packages(id,name,amount_paise,purchased_seconds,published_by,published_at) SELECT ?,?,?,?,?,? WHERE "+activeAdmin+" AND (SELECT COUNT(*) FROM credit_packages WHERE state='active')<30 ON CONFLICT DO NOTHING RETURNING id").bind(d.id,d.name,d.amountPaise,d.purchasedSeconds,user.id,stamp,...args).first();
    row=await read();if(!result&&!(row&&row.published_by===user.id&&row.name===d.name&&row.amount_paise===d.amountPaise&&row.purchased_seconds===d.purchasedSeconds))return conflict();
    return json({package:adminPackage(row)},result?201:200);
   }
   if(!exact(d,['id','action']))return err('invalid retire request');
   if(!row)return err('package not found',404);
   if(row.state==='retired')return json({package:adminPackage(row)});
   result=await db.prepare("UPDATE credit_packages SET state='retired',retired_by=?,retired_at=? WHERE id=? AND state='active' AND "+activeAdmin+" RETURNING id").bind(user.id,stamp,d.id,...args).first();
   row=await read();return result||row?.state==='retired'?json({package:adminPackage(row)}):conflict();
  }
  if(d.action!=='select'||admin||!exact(d,['id','action','tenantId','packageId','amountPaise','purchasedSeconds'])||!uuid(d.tenantId)||!uuid(d.packageId)||!amount(d.amountPaise)||!seconds(d.purchasedSeconds))return err('invalid package selection');
  if(!await requireMembership(db,user,d.tenantId,true))return err('forbidden',403);
  const session=await db.prepare("SELECT 1 AS ok FROM human_sessions s JOIN human_users u ON u.id=s.user_id WHERE u.id=? AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?").bind(user.id,user.token_hash,now).first();
  if(!session)return err('forbidden',403);
  const read=()=>db.prepare('SELECT * FROM credit_package_orders WHERE id=? AND tenant_id=?').bind(d.id,d.tenantId).first();
  const same=row=>row&&row.created_by===user.id&&row.package_id===d.packageId&&row.amount_paise===d.amountPaise&&row.purchased_seconds===d.purchasedSeconds;
  const reply=(row,status)=>json({topupId:row.id,quotedPaise:row.amount_paise,requestedSeconds:row.purchased_seconds,quoteExpiresAt:row.expires_at,paymentCollected:false},status);
  let row=await read();if(row)return same(row)?reply(row,200):conflict();
  // The selection and automatic quote are one database statement. Client
  // amounts are comparison-only and never used as the price authority.
  const result=await db.prepare("INSERT INTO credit_package_orders(id,tenant_id,package_id,amount_paise,purchased_seconds,created_by,created_at,expires_at) SELECT ?,t.id,p.id,p.amount_paise,p.purchased_seconds,?,?,? FROM credit_packages p JOIN tenants t ON t.id=? WHERE p.id=? AND p.state='active' AND p.amount_paise=? AND p.purchased_seconds=? AND t.status IN('trial','active') AND EXISTS(SELECT 1 FROM tenant_memberships m JOIN human_users u ON u.id=m.user_id JOIN human_sessions s ON s.user_id=u.id WHERE m.tenant_id=t.id AND m.user_id=? AND m.role='client_admin' AND m.status='active' AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?) AND NOT EXISTS(SELECT 1 FROM credit_package_orders WHERE id=?) AND NOT EXISTS(SELECT 1 FROM tenant_credit_topups q WHERE q.id=? OR (q.tenant_id=t.id AND q.state IN('requested','quoted','submitted'))) AND NOT EXISTS(SELECT 1 FROM tenant_credit_purchases WHERE id=?) ON CONFLICT DO NOTHING RETURNING id").bind(d.id,user.id,stamp,iso(now+7*86400000),d.tenantId,d.packageId,d.amountPaise,d.purchasedSeconds,user.id,user.token_hash,now,d.id,d.id,d.id).first();
  row=await read();if(!same(row))return conflict();return reply(row,result?201:200);
 }catch(e){
  if(/constraint|unique|credit package|immutable/i.test(String(e?.message||'')))return err('Package unavailable or request changed. Refresh.',409);
  console.error('Credit packages unavailable',String(e?.name||'error'));return err('credit packages unavailable',503);
 }
}
