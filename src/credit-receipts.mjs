// Historical payment acknowledgement only. Not a tax invoice or a live
// gateway balance/refund/settlement statement. No provider API or write.
import {currentSuperAdminMfa,requireMembership} from './human-auth.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'};
const fail=(error,status=400)=>Response.json({error},{status,headers});
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const time=s=>{const d=new Date(s);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'long'}).format(d):'Unavailable'};
const item=(label,value)=>'<div class="row"><dt>'+escape(label)+'</dt><dd>'+escape(value)+'</dd></div>';
const html=p=>{
 const online=p.actor==='system:razorpay';
 const rows=[['Reference','purchase:'+p.id],['Client company (current name)',p.company],['Company ID',p.tenant_id],['Payment evidence',online?'Razorpay capture verified at allocation':'External payment recorded by administrator'],['External receipt reference',p.receipt_ref],...(online?[['Razorpay payment ID',p.payment_id],...(p.subscription_invoice_id?[['Razorpay recurring invoice ID',p.subscription_invoice_id]]:[]),['Payment created (IST)',time(p.paid_at)],['Verified (IST)',time(p.verified_at)]]:[]),['Credits allocated (IST)',time(p.created_at)],['Purchased calling minutes',String(p.purchased_seconds/60)],['Amount recorded (INR)','₹'+(p.paid_paise/100).toFixed(2)]];
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AR3D payment receipt</title><style>body{font:15px/1.6 system-ui,sans-serif;margin:0;background:#f5f7fa;color:#142033}main{max-width:720px;margin:32px auto;background:#fff;padding:36px;box-sizing:border-box;border:1px solid #d6dce5;border-radius:12px}h1{font-size:26px;line-height:1.2;margin:8px 0}p{margin:8px 0 16px}.label{font-size:13px;color:#43536b;letter-spacing:.08em}dl{margin:24px 0}.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:16px;border-bottom:1px solid #d6dce5;padding:12px 0;break-inside:avoid}dt{color:#43536b}dd{margin:0;font-weight:600;overflow-wrap:anywhere}footer{border-top:2px solid #142033;padding-top:12px;color:#43536b;font-size:13px}@media(max-width:560px){main{margin:0;padding:20px;border:0;border-radius:0}.row{grid-template-columns:1fr;gap:2px}}@media print{body{background:white}main{margin:0;padding:16px;border:0;max-width:none} .screen{display:none}}</style></head><body><main><p class="label">AR3D AI CALLING · PREPAID CREDITS</p><h1>Recorded payment receipt</h1><p>Payment evidence and credits allocated at the time of the purchase.</p><dl>'+rows.map(([k,v])=>item(k,v)).join('')+'</dl><footer><strong>Not a GST tax invoice.</strong> This acknowledgement shows the historical allocation, not a statement of current wallet availability, refunds, disputes or gateway settlement. Calling requires separate provider funding and authorization.</footer><p class="screen">Use your browser’s Print command to save or print this receipt.</p></main></body></html>';
};
export async function readRecordedCreditPurchase(db,tid,id){
 return db.prepare("SELECT p.*,t.display_name AS company,COALESCE(r.payment_id,c.payment_id) AS payment_id,COALESCE(r.paid_at,c.paid_at) AS paid_at,COALESCE(r.verified_at,c.verified_at) AS verified_at,c.invoice_id AS subscription_invoice_id FROM tenant_credit_purchases p JOIN tenants t ON t.id=p.tenant_id JOIN tenant_minute_ledger l ON l.tenant_id=p.tenant_id AND l.id='purchase:'||p.id AND l.kind='allocation' AND l.delta_seconds=p.purchased_seconds AND l.previous_seconds=p.previous_seconds AND l.balance_seconds=p.previous_seconds+p.purchased_seconds AND l.actor=p.actor AND l.created_at=p.created_at LEFT JOIN razorpay_topup_links r ON r.tenant_id=p.tenant_id AND r.topup_id=p.id AND r.state='credited' AND p.receipt_ref='RAZORPAY:'||upper(r.payment_id) AND r.amount_paise=p.paid_paise AND r.purchased_seconds=p.purchased_seconds AND r.credited_at=p.created_at LEFT JOIN razorpay_subscription_charges c ON c.tenant_id=p.tenant_id AND c.id=p.id AND c.state='credited' AND p.receipt_ref='RAZORPAY:'||upper(c.payment_id) AND c.amount_paise=p.paid_paise AND c.purchased_seconds=p.purchased_seconds AND c.credited_at=p.created_at WHERE p.id=? AND p.tenant_id=? AND (p.actor<>'system:razorpay' OR r.payment_id IS NOT NULL OR c.payment_id IS NOT NULL)").bind(id,tid).first();
}
export async function handleCreditReceipt(req,env,user,{now=Date.now()}={}){
 const url=new URL(req.url);
 if(url.pathname!=='/v1/human/credits/receipt')return null;
 if(req.method!=='GET')return fail('method not allowed',405);
 const db=env.CONTROL_DB;if(!db)return fail('receipt unavailable',503);
 const keys=[...url.searchParams.keys()].sort(),tid=url.searchParams.get('tenantId'),id=url.searchParams.get('id');
 if(keys.join(',')!=='id,tenantId'||!UUID.test(tid||'')||!UUID.test(id||''))return fail('invalid receipt query');
 if(!user?.id||typeof user.token_hash!=='string'||!/^[a-f0-9]{64}$/.test(user.token_hash))return fail('forbidden',403);
 try{
  const admin=user.globalRole==='super_admin';
  if(admin?!await currentSuperAdminMfa(db,user,now):!await requireMembership(db,user,tid,true))return fail('forbidden',403);
  const session=await db.prepare("SELECT 1 AS ok FROM human_sessions s JOIN human_users u ON u.id=s.user_id WHERE u.id=? AND u.status='active' AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?").bind(user.id,user.token_hash,now).first();
  if(!session)return fail('forbidden',403);
  // Only a matching immutable allocation may generate a receipt.
  const p=await readRecordedCreditPurchase(db,tid,id);
  if(!p)return fail('recorded payment not found',404);
  return new Response(html(p),{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
 }catch(e){console.error('Credit receipt unavailable',String(e?.name||'error'));return fail('receipt unavailable',503)}
}
