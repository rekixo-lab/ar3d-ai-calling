import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
export function releaseStampSource({ref,commit,head}){
 if(ref!=='refs/heads/main'||typeof commit!=='string'||!/^[a-f0-9]{40}$/.test(commit)||head!==commit)
  throw Error('Exact main checkout required for production release stamp');
 return '// Generated in the guarded production deploy checkout.\nexport const releaseCommit='+JSON.stringify(commit)+';\n';
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  const root=new URL('../',import.meta.url);
  const head=execFileSync('git',['rev-parse','HEAD'],{cwd:fileURLToPath(root),encoding:'utf8'}).trim();
  const source=releaseStampSource({ref:process.env.GITHUB_REF,commit:process.env.GITHUB_SHA,head});
  writeFileSync(new URL('src/release-revision.mjs',root),source,{encoding:'utf8'});
  console.log('Stamped exact checked-out main revision for production release.');
 }catch{console.error('Production release stamp rejected.');process.exitCode=1}
}
