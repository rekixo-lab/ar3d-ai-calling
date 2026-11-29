import assert from 'node:assert/strict';
import test from 'node:test';
import {publicLanding} from '../src/client-applications.mjs';
import {paths} from '../src/public-library/topics.mjs';

const origin='https://aicalling.ar3dstudio.in';
const visit=(path,method='GET')=>publicLanding(new Request(new URL(path,origin),{method}),{});

test('all mapped public topics resolve and every internal reading link has a destination',async()=>{
 const sitemap=await (await visit('/sitemap.xml')).text();
 const listed=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match=>new URL(match[1]).pathname);
 const known=new Set(listed);
 assert.equal(known.size,listed.length);
 const links=new Set();
 for(const path of new Set([...paths,...listed])){
  let response=await visit(path);
  assert.ok(response,path);
  if(response.status===301){
   const to=response.headers.get('Location');
   assert.ok(known.has(new URL(to,origin).pathname),path+' → '+to);
   response=await visit(to);
  }
  assert.equal(response.status,200,path);
  const html=await response.text();
  assert.match(html,/<h1[ >]/,path);
  assert.doesNotMatch(html,/>undefined<|<p class="opening"><\/p>/,path);
  for(const match of html.matchAll(/href="(\/[^"]*)"/g))links.add(new URL(match[1].replaceAll('&amp;','&'),origin).pathname);
 }
 for(const path of links)if(!known.has(path)&&path!=='/app')assert.equal((await visit(path,'HEAD'))?.status,200,path);
});

test('glossary search, paging, redirects and methods use the public website routes',async()=>{
 const result=await (await visit('/glossary?q=latency')).text();
 assert.match(result,/href="\/glossary\/latency"/);
 assert.doesNotMatch(result,/href="\/glossary\/barge-in"/);
 assert.match(await (await visit('/questions?page=2')).text(),/Page 2 of/);
 assert.equal((await visit('/questions/what-is-outpero')).headers.get('location'),'/questions/what-is-ar3d-ai-calling');
 assert.equal((await visit('/glossary/latency','POST')).status,405);
 assert.equal(await (await visit('/glossary/latency','HEAD')).text(),'');
 assert.equal(await visit('/questions/this-topic-does-not-exist'),null);
});
