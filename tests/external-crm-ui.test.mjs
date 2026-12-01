import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {externalCrmJs} from '../src/external-crm-ui.mjs';
test('external CRM UI parses and exposes encrypted HubSpot/Salesforce setup, explicit enable and bounded backfill',()=>{
 const source=externalCrmJs;
 assert.doesNotThrow(()=>new vm.Script(source));
 for(const value of ['HubSpot','Salesforce','Save encrypted CRM connection','Test CRM connection',
  'Enable automatic CRM sync','Pause CRM synchronization','Queue up to 50 existing customers',
  'confirmDataTransfer:true','ar3d_lead_id','AR3D_Lead_Id__c','Call recordings, transcripts'])assert.ok(source.includes(value),value);
 assert.match(source,/accessToken:token\.value/);
 assert.match(source,/token\.value=''/);
 assert.match(source,/\/v1\/human\/crm-connectors/);
});
