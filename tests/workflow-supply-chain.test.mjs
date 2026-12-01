import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const dir=new URL('../.github/workflows/',import.meta.url);
test('all workflow actions use immutable commit SHAs and checkout does not persist credentials',()=>{
 const workflows=readdirSync(dir).filter(name=>/\.ya?ml$/.test(name));
 assert.ok(workflows.length>=7);
 for(const name of workflows){
  const content=readFileSync(new URL(name,dir),'utf8');
  const lines=content.split('\n');
  for(let i=0;i<lines.length;i++){
   const line=lines[i],match=line.match(/^\s*(?:-\s*)?uses:\s+(\S+)/);
   if(!match||match[1].startsWith('./'))continue;
   assert.match(match[1],/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/,name+': '+line);
   if(match[1].startsWith('actions/checkout@')){
    const block=lines.slice(i+1).filter((_,j,a)=>!a.slice(0,j+1).some(x=>/^\s*-\s/.test(x))).join('\n');
    assert.match(block,/^\s*with:\s*$[\s\S]*?^\s*persist-credentials:\s*false\s*$/m,name);
   }
  }
 }
});
test('backup and restore verify the pinned rclone archive before extracting it',()=>{
 for(const name of ['backup-production.yml','restore-drill.yml']){
  const content=readFileSync(new URL(name,dir),'utf8');
  const download=content.indexOf('https://downloads.rclone.org/v1.69.1/rclone-v1.69.1-linux-amd64.zip');
  const checksum=content.indexOf("231841f8d8029ae6cfca932b601b3b50d0e2c3c2cb9da3166293f1c3eae7d79c");
  const check=content.indexOf('sha256sum --check --strict');
  const unzip=content.indexOf('unzip -q /tmp/rclone.zip');
  assert.ok(download>=0&&checksum>download&&check>checksum&&unzip>check,name);
  assert.match(content,/curl --proto '=https' --proto-redir '=https' --tlsv1\.2/);
 }
});
