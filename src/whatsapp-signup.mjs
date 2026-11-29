import {currentSuperAdminMfa} from './human-auth.mjs';
import {boundedText, decryptCredentials, encryptCredentials, fail, GRAPH_VERSION, json, randomToken, sha256hex, validId} from './whatsapp-core.mjs';

const keyScope = 'platform:whatsapp';

export async function signupConfig(env) {
 return env.CONTROL_DB.prepare('SELECT app_id AS appId,config_id AS configId FROM whatsapp_platform WHERE id=?').bind(1).first();
}

export async function platformSettings(req, env, user, data, now) {
 if(user.globalRole !== 'super_admin' || !await currentSuperAdminMfa(env.CONTROL_DB,user,now)) return fail('forbidden',403);
 if(req.method === 'POST') {
  if(!validId(data.appId) || !validId(data.configId) || !/^[a-f0-9]{32}$/i.test(data.appSecret || '')) return fail('Check the Meta App ID, configuration ID and app secret');
  const verifyToken = randomToken();
  const secrets = await encryptCredentials(env,keyScope,{appSecret:data.appSecret,verifyToken});
  const result = await env.CONTROL_DB.prepare('INSERT INTO whatsapp_platform(id,app_id,config_id,secrets,verify_token_hash) VALUES(1,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(data.appId,data.configId,secrets,await sha256hex(verifyToken)).run();
  if(!result.meta.changes) return fail('Platform settings already exist. Refresh the panel.',409);
 }
 const row = await env.CONTROL_DB.prepare('SELECT * FROM whatsapp_platform WHERE id=?').bind(1).first();
 if(!row) return json({configured:false});
 const {verifyToken} = await decryptCredentials(env,keyScope,row.secrets);
 return json({configured:true, appId:row.app_id, verifyToken, webhookUrl:new URL('/v1/provider/whatsapp',req.url).href});
}

async function metaPost(path, body, fetcher, accessToken) {
 const response = await fetcher('https://graph.facebook.com/'+GRAPH_VERSION+'/'+path,{
  method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),
  headers:accessToken?{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'}:{},
  body:accessToken?JSON.stringify(body):new URLSearchParams(body)
 });
 if(response.status>=300 && response.status<400)throw Error('Meta returned an unexpected redirect');
 const result = JSON.parse(await boundedText(response,65536));
 if(!response.ok || result.error) {
  const error = Error('Meta signup failed');
  error.definitive = true;
  error.providerCode = Number(result.error?.code)||response.status;
  throw error;
 }
 return result;
}

export async function exchangeSignup(env, code, fetcher) {
 const row = await env.CONTROL_DB.prepare('SELECT app_id,secrets FROM whatsapp_platform WHERE id=?').bind(1).first();
 if(!row) return null;
 const {appSecret} = await decryptCredentials(env,keyScope,row.secrets);
 const result = await metaPost('oauth/access_token',{client_id:row.app_id,client_secret:appSecret,code},fetcher);
 return {accessToken:result.access_token,appSecret};
}

export async function enableSignupNumber(data, number, token, fetcher) {
 if(number.status !== 'CONNECTED') {
  const registered = await metaPost(data.phoneNumberId+'/register',{messaging_product:'whatsapp',pin:data.pin},fetcher,token);
  if(registered.success !== true) throw Error('Meta registration incomplete');
 }
 const subscribed = await metaPost(data.messagingAccountId+'/subscribed_apps',{},fetcher,token);
 if(subscribed.success !== true) throw Error('Meta subscription incomplete');
}
