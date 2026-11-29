import assert from 'node:assert/strict';
import test from 'node:test';
import {createHmac} from 'node:crypto';
import {handleInboundTeamCall} from '../src/inbound-team.mjs';

test('signed inbound calls use the configured team during staffed hours',async()=>{
 const env={PLIVO_AUTH_TOKEN:'test-fixture-token',AR3D_INBOUND_NUMBER:'+918000000001',
  AR3D_INBOUND_TEAM_NUMBER:'+918000000002',AR3D_INBOUND_DAYS:'Mon,Tue',
  AR3D_INBOUND_OPEN_IST:'09:00',AR3D_INBOUND_CLOSE_IST:'18:00'};
 const url=new URL('https://aicalling.ar3dstudio.in/v1/provider/plivo/inbound-team');
 const signed=to=>{
  url.search=new URLSearchParams({Direction:'inbound',From:'+918000000003',To:to});
  const query=[...url.searchParams].map(([name,value])=>name+'='+value).join('&');
  const signature=createHmac('sha256',env.PLIVO_AUTH_TOKEN).update(url.origin+url.pathname+'?'+query+'.12345').digest('base64');
  return new Request(url,{headers:{'X-Plivo-Signature-V3':signature,'X-Plivo-Signature-V3-Nonce':'12345'}});
 };
 const open=new Date('2026-11-30T04:00:00Z');
 assert.match(await (await handleInboundTeamCall(signed(env.AR3D_INBOUND_NUMBER),env,open)).text(),/<Number>\+918000000002<\/Number>/);
 assert.doesNotMatch(await (await handleInboundTeamCall(signed(env.AR3D_INBOUND_NUMBER),env,new Date('2026-11-30T15:00:00Z'))).text(),/<Dial/);
 assert.doesNotMatch(await (await handleInboundTeamCall(signed(env.AR3D_INBOUND_TEAM_NUMBER),env,open)).text(),/<Dial/);
 assert.equal((await handleInboundTeamCall(new Request(url),env,open)).status,403);
});
