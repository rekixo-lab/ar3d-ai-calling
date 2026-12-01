import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join,resolve} from 'node:path';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const migrationRoot=join(root,'migrations');
const workflow=readFileSync(join(root,'.github/workflows/deploy-production.yml'),'utf8');

test('each D1 migration stream has unique four-digit migration numbers',()=>{
 for(const database of ['control','crm']){
  const directory=join(migrationRoot,database);
  const files=readdirSync(directory).filter(name=>name.endsWith('.sql')).sort();
  const numbers=new Map();
  for(const file of files){
   const match=file.match(/^(\\d{4})_[a-z0-9_]+\\.sql$/);
   assert.ok(match, database+'/'+file+' must use a four-digit migration prefix');
   const previous=numbers.get(match[1]);
   assert.equal(previous,undefined,
    database+' migration number '+match[1]+' is reused by '+previous+' and '+file);
   numbers.set(match[1],file);
   const path='migrations/'+database+'/'+file;
   assert.ok(workflow.includes(path),'Production workflow must explicitly apply '+path);
  }
 }
});
