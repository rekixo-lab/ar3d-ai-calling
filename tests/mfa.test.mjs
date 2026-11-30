import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.mjs';
import {base32,totpAt,verifyTotp,encryptSecret,decryptSecret,challengeAfterPassword,handleMfaSettings,finishMfaLogin} from '../src/mfa.mjs';
import {makePassword} from '../src/human-auth.mjs';
const enc=new TextEncoder(),env={MFA_ENCRYPTION_KEY:'test only MFA encryption key with sufficient entropy to be used in mocked calls'};
test('RFC6238 SHA1 known vector is 287082 at second 59; replay denied',async()=>{
  const secret=enc.encode('12345678901234567890');
  assert.equal(await totpAt(secret,1),'287082');
  assert.equal(await verifyTotp(secret,'287082',-1,59000),1);
  assert.equal(await verifyTotp(secret,'287082',1,59000),null);
  assert.equal(await verifyTotp(secret,'287082',-1,59000+120000),null);
  assert.equal(await verifyTotp(secret,'invalid',-1,59000),null);
});
test('Base32 has exact RFC4648 formatting for known bytes',()=>{
  assert.equal(base32(enc.encode('foo')),'MZXW6');
  assert.equal(base32(enc.encode('foobar')),'MZXW6YTBOI');
});
test('AES-GCM encrypt/decrypt returns same bytes, rejects wrong Worker key',async()=>{
  const secret=enc.encode('12345678901234567890'),stored=await encryptSecret(secret,env);
  assert.match(stored.secret_iv,/^[a-f0-9]{24}$/);
  assert.match(stored.secret_ciphertext,/^[a-f0-9]{72}$/);
  assert.deepEqual(await decryptSecret(stored,env),secret);
  await assert.rejects(decryptSecret(stored,{MFA_ENCRYPTION_KEY:'another unrelated secure worker secret 123456789'}));
});
test('MFA login challenge cannot issue without encryption key or set a login session cookie',async()=>{
  const a=await challengeAfterPassword({}, {id:'test'}, {});
  assert.equal(a.status,503);
  let insert='';
  const db={prepare(sql){insert=sql;return {bind(){return {async run(){return {meta:{changes:1}}}}}}}};
  const b=await challengeAfterPassword(db,{id:'test'},env),json=await b.json();
  assert.equal(b.status,200);assert.equal(json.mfaRequired,true);
  assert.match(json.challenge,/^[a-f0-9]{64}$/);
  assert.equal(b.headers.get('set-cookie'),null);
  assert.match(insert,/human_mfa_challenges/);
});
test('MFA settings limited to Super Admin, even when a client is signed in',async()=>{
  const res=await handleMfaSettings(new Request('https://example.test/v1/human/mfa'),{}, {globalRole:'user'},null);
  assert.equal(res.status,403);
});
test('password success with enabled MFA issues challenge but no human_sessions insert',async()=>{
  const creds=await makePassword('valid strong password 123!');
  const sqls=[];
  const db={prepare(sql){sqls.push(sql);return {bind(){return {
    async first(){
      if(sql.includes('human_ip_login_limits'))return {attempt_count:1,blocked_until:0};
      if(sql.includes('FROM human_login_limits'))return null;
      if(sql.includes('FROM human_users'))return {id:'admin1',email:'admin@example.com',status:'active',global_role:'super_admin',
        password_salt:creds.salt,password_hash:creds.hash,password_iterations:creds.iterations};
      if(sql.includes('FROM human_mfa_settings'))return {enabled_at:'2026-11-18T00:00:00Z'};
      return null;
    },
    async run(){return {meta:{changes:1}}}
  }}}}};
  const request=new Request('https://example.test/v1/human/login',{method:'POST',
    headers:{origin:'https://example.test','cf-connecting-ip':'203.0.113.6','content-type':'application/json'},
    body:JSON.stringify({email:'admin@example.com',password:'valid strong password 123!'})});
  const response=await worker.fetch(request,{CONTROL_DB:db,LOGIN_RATE_LIMIT_SECRET:'some long ip login secret 1234567891234',
    MFA_ENCRYPTION_KEY:env.MFA_ENCRYPTION_KEY});
  assert.equal(response.status,200);
  assert.equal((await response.json()).mfaRequired,true);
  assert.equal(response.headers.get('set-cookie'),null);
  assert.ok(sqls.some(s=>s.includes('human_mfa_challenges')));
  assert.ok(!sqls.some(s=>s.includes('INSERT INTO human_sessions')));
});
test('MFA login cannot be verified without same-origin request and trusted IP',async()=>{
  const r=await worker.fetch(new Request('https://example.test/v1/human/login/mfa',{method:'POST',
    body:JSON.stringify({challenge:'a'.repeat(64),code:'123456'})}),{CONTROL_DB:{prepare(){throw Error('not queried')}}});
  assert.equal(r.status,403);
  const r2=await worker.fetch(new Request('https://example.test/v1/human/login/mfa',{method:'POST',
    headers:{origin:'https://example.test','content-type':'application/json'},
    body:JSON.stringify({challenge:'a'.repeat(64),code:'123456'})}),{
      CONTROL_DB:{prepare(){throw Error('not queried')}},LOGIN_RATE_LIMIT_SECRET:'long enough secret to pass configuration 123456'
    });
  assert.equal(r2.status,503);
});

test('valid TOTP finishes an MFA challenge and creates an HttpOnly session only once',async()=>{
  const secret=new TextEncoder().encode('12345678901234567890');
  const stored=await encryptSecret(secret,env);
  const code=await totpAt(secret,Math.floor(Date.now()/30000));
  const log=[];
  let attempted=false;
  const db={
    prepare(sql){log.push(sql);return {bind(...params){return {
      async first(){
        if(sql.includes('INSERT INTO human_ip_login_limits'))return {attempt_count:1,blocked_until:0};
        if(sql.includes('FROM human_mfa_challenges'))return {
          user_id:'admin1',attempts:0,secret_ciphertext:stored.secret_ciphertext,
          secret_iv:stored.secret_iv,last_used_step:-1
        };
        return null;
      },
      async run(){return {meta:{changes:1}}}
    }}}},
    async batch(){return attempted?[{meta:{changes:0}},{meta:{changes:0}}]:
      (attempted=true,[{meta:{changes:1}},{meta:{changes:1}}])}
  };
  const request=new Request('https://example.test/v1/human/login/mfa',{method:'POST',
    headers:{origin:'https://example.test','cf-connecting-ip':'203.0.113.12'}});
  const data={challenge:'a'.repeat(64),code};
  const runtime={CONTROL_DB:db,LOGIN_RATE_LIMIT_SECRET:'IP guard secret of sufficient length for verification 123',
    MFA_ENCRYPTION_KEY:env.MFA_ENCRYPTION_KEY};
  const res=await finishMfaLogin(request,runtime,data);
  assert.equal(res.status,200);
  assert.match(res.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/);
  assert.ok(log.some(x=>x.includes('INSERT INTO human_sessions')));
  const twice=await finishMfaLogin(request,runtime,data);
  assert.equal(twice.status,409);
  assert.equal(twice.headers.get('set-cookie'),null);
});
test('wrong MFA code increments challenge attempts and does not mint a session',async()=>{
  const secret=new TextEncoder().encode('12345678901234567890');
  const stored=await encryptSecret(secret,env);
  const expected=await totpAt(secret,Math.floor(Date.now()/30000));
  const wrong=expected==='000000'?'999999':'000000';
  const statements=[];
  const db={prepare(sql){statements.push(sql);return {bind(){return {
    async first(){
      if(sql.includes('human_ip_login_limits'))return {attempt_count:1,blocked_until:0};
      if(sql.includes('FROM human_mfa_challenges'))return {user_id:'u',secret_ciphertext:stored.secret_ciphertext,
        secret_iv:stored.secret_iv,last_used_step:-1,attempts:0};
      return null;
    },
    async run(){return {meta:{changes:1}}}
  }}}}};
  const request=new Request('https://example.test/v1/human/login/mfa',{method:'POST',headers:{
    'cf-connecting-ip':'203.0.113.13'
  }});
  const res=await finishMfaLogin(request,{CONTROL_DB:db,
    LOGIN_RATE_LIMIT_SECRET:'IP guard secret of sufficient length for verification 123',
    MFA_ENCRYPTION_KEY:env.MFA_ENCRYPTION_KEY},{challenge:'a'.repeat(64),code:wrong});
  assert.equal(res.status,401);
  assert.ok(statements.some(s=>s.includes('SET attempts=attempts+1')));
  assert.ok(!statements.some(s=>s.includes('INSERT INTO human_sessions')));
});


test('Super Admin without MFA is restricted to enrollment and receives an MFA status marker',async()=>{
  const statements=[];
  const db={prepare(sql){statements.push(sql);return {bind(){return {
    async first(){if(sql.includes('FROM human_sessions'))return {token_hash:'a'.repeat(64),id:'admin',email:'admin@example.com',globalRole:'super_admin'};if(sql.includes('SELECT enabled_at FROM human_mfa_settings'))return null;return null;},
    async all(){return {results:[]}},async run(){return {meta:{changes:1}}}
  }}}}};
  const cookie='ar3d_calling_session='+ 'b'.repeat(64);
  const runtime={CONTROL_DB:db};
  const blocked=await worker.fetch(new Request('https://example.test/v1/human/tenants',{headers:{cookie}}),runtime);
  assert.equal(blocked.status,403);
  const me=await worker.fetch(new Request('https://example.test/v1/human/me',{headers:{cookie}}),runtime);
  assert.equal(me.status,200);
  const summary=await me.json();assert.equal(summary.securitySetupRequired,true);assert.equal(summary.mfaEnabled,false);
});


test('enabling MFA replaces the pre-enrollment session with a fresh verified session',async()=>{
  const secret=new TextEncoder().encode('12345678901234567890');
  const stored=await encryptSecret(secret,env);
  const code=await totpAt(secret,Math.floor(Date.now()/30000));
  const statements=[];
  const db={
    prepare(sql){statements.push(sql);return {bind(){return {
      async first(){
        if(sql.includes('SELECT secret_ciphertext,secret_iv,last_used_step FROM human_mfa_settings'))
          return {secret_ciphertext:stored.secret_ciphertext,secret_iv:stored.secret_iv,last_used_step:-1};
        return null;
      },
      async run(){return {meta:{changes:1}}}
    }}}},
    async batch(rows){return rows.map(()=>({meta:{changes:1}}))}
  };
  const oldSession='b'.repeat(64);
  const request=new Request('https://example.test/v1/human/mfa/enable',{method:'POST',
    headers:{cookie:'ar3d_calling_session='+oldSession,origin:'https://example.test','content-type':'application/json'},
    body:JSON.stringify({code})});
  const result=await handleMfaSettings(request,{...env,CONTROL_DB:db},{id:'admin1',globalRole:'super_admin'}, {code});
  assert.equal(result.status,200);
  const body=await result.json();assert.equal(body.enabled,true);assert.equal(body.recoveryCodes.length,8);
  assert.match(result.headers.get('set-cookie'),/ar3d_calling_session=[a-f0-9]{64};.*HttpOnly; Secure; SameSite=Strict/);
  assert.ok(statements.some(sql=>sql.includes('UPDATE human_sessions SET revoked_at')));
  assert.ok(statements.some(sql=>sql.includes('INSERT INTO human_sessions')));
});


test('Super Admin sessions created before MFA activation must reauthenticate with TOTP',async()=>{
  const db={prepare(sql){return {bind(){return {
    async first(){
      if(sql.includes('FROM human_sessions'))return {token_hash:'a'.repeat(64),id:'admin',email:'admin@example.com',globalRole:'super_admin'};
      if(sql.includes('SELECT enabled_at FROM human_mfa_settings'))return {enabled_at:'2026-11-30T00:00:00.000Z'};
      if(sql.includes('JOIN human_mfa_settings'))return null;
      return null;
    },
    async all(){return {results:[]}},async run(){return {meta:{changes:1}}}
  }}}}};
  const cookie='ar3d_calling_session='+'b'.repeat(64);
  const runtime={CONTROL_DB:db};
  const identity=await worker.fetch(new Request('https://example.test/v1/human/me',{headers:{cookie}}),runtime);
  assert.equal(identity.status,401);
  const admin=await worker.fetch(new Request('https://example.test/v1/human/tenants',{headers:{cookie}}),runtime);
  assert.equal(admin.status,403);
});
