import {paths} from './topics.mjs';
import {topic,sections,renamed,label} from './editorial.mjs';
import {siteHeader,siteFooter,detailPages} from '../landing-page.mjs';

const root='https://aicalling.ar3dstudio.in';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const redirects=new Map(Object.entries({
 '/contact':'/policies#contact','/privacy-policy':'/policies#privacy','/terms-and-conditions':'/policies#terms',
 '/refund-policy':'/policies#billing','/ai-voice-agents-terms-and-conditions':'/policies#calling',
 '/product/instant-leads':'/product/new-enquiries','/product/campaigns':'/product/bulk-campaigns','/campaign':'/product/bulk-campaigns',...renamed
}));
const directories=new Map([['/resources','All resources'],...Object.entries(sections).map(([key,name])=>[key==='general'?'/guides':'/'+key,name]),['/ai-voice-agents/features','Calling features']]);
const existing=new Set(['/',...detailPages.map(([path])=>path),'/policies']);
const records=new Map();
for(const reference of paths){
 const path=renamed[reference]||reference;
 if(existing.has(path)||directories.has(path)||redirects.has(path))continue;
 records.set(path,topic(reference));
}
const all=[...records];
const publicPaths=[...new Set([...existing,...directories.keys(),...records.keys()])].sort();
const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+publicPaths.map(path=>'<url><loc>'+root+path+'</loc></url>').join('')+'</urlset>';
const link=(path,title)=>'<a href="'+escape(path)+'">'+escape(title)+'</a>';
function shell(title,description,path,body,noindex=false){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+' | AR3D AI Calling</title><meta name="description" content="'+escape(description)+'">'+(noindex?'<meta name="robots" content="noindex,follow">':'')+'<link rel="canonical" href="'+root+escape(path)+'"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/homepage.css"></head><body>'+siteHeader+'<main class="resource-main wrap">'+body+'</main>'+siteFooter+'</body></html>';
}
const sectionPath=item=>item.section==='general'?'/guides':'/'+item.section;
function detail(path,item){
 const resources=item.links.filter(l=>l!==path).map(l=>link(l,records.get(l)?.title||label(l.split('/').pop()) )).join('');
 const source=item.links.includes('/policies#calling')?'<p class="sources">'+link('https://trai.gov.in/tcccpr','TRAI commercial communication guidance')+' · '+link('/policies','AR3D policies')+'</p>':'';
 return shell(item.title,item.lead,path,'<div class="crumbs">'+link('/resources','Resources')+' / '+link(sectionPath(item),sections[item.section])+'</div><article class="reading"><h1>'+escape(item.title)+'</h1><p class="opening">'+escape(item.lead)+'</p><h2>'+escape(item.subhead)+'</h2><p>'+escape(item.body)+'</p>'+source+'<h2>Related reading</h2><div class="read-next">'+resources+'</div></article>');
}
function directory(url){
 const path=url.pathname,heading=directories.get(path),q=(url.searchParams.get('q')||'').trim().slice(0,120),words=q.toLowerCase().split(/\s+/).filter(Boolean);
 const folder=path==='/guides'?'general':path.slice(1);
 const found=all.filter(([key,item])=>{
  const matches=path==='/resources'||(path.endsWith('/features')?key.startsWith(path+'/'):item.section===folder);
  return matches&&words.every(word=>(key+' '+item.title).toLowerCase().includes(word));
 });
 const totalPages=Math.max(1,Math.ceil(found.length/30));
 const page=Math.min(totalPages,Math.max(1,parseInt(url.searchParams.get('page'),10)||1));
 const navUrl=n=>path+'?'+new URLSearchParams([...(q?[['q',q]]:[]),['page',String(n)]]);
 const menu=[...directories].filter(([key])=>!key.endsWith('/features')).map(([key,name])=>link(key,name)).join('');
 const entries=found.slice((page-1)*30,page*30).map(([key,item])=>'<li>'+link(key,item.title)+'</li>').join('');
 const pager='<nav aria-label="Result pages" class="resource-pager">'+(page>1?link(navUrl(page-1),'Previous'):'')+'<span>Page '+page+' of '+totalPages+'</span>'+(page<totalPages?link(navUrl(page+1),'Next'):'')+'</nav>';
 return shell(heading,'Explore AR3D calling examples, definitions and operating guides.',page===1?path:navUrl(page),'<div class="crumbs">'+link('/','AR3D Calling')+' / Resources</div><h1>'+heading+'</h1><div class="library-layout"><nav class="library-categories" aria-label="Resource categories">'+menu+'</nav><div><form class="library-search" action="'+path+'" method="get"><label for="topic-search">Search '+escape(heading.toLowerCase())+'</label><div><input id="topic-search" type="search" name="q" maxlength="120" value="'+escape(q)+'"><button class="button">Search</button></div></form><p>'+found.length+' topics</p><ul class="library-results">'+entries+'</ul>'+(found.length?pager:'<p>Try a shorter search or browse another category.</p>')+'</div></div>',!!q);
}
export function libraryAsset(request,url){
 const path=url.pathname;
 if(!redirects.has(path)&&!records.has(path)&&!directories.has(path)&&path!=='/sitemap.xml'&&path!=='/robots.txt')return null;
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 if(redirects.has(path))return new Response(null,{status:301,headers:{Location:redirects.get(path)}});
 const headers={'Content-Type':'text/html;charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
 let content;
 if(path==='/sitemap.xml'){headers['Content-Type']='application/xml;charset=utf-8';content=xml}
 else if(path==='/robots.txt'){headers['Content-Type']='text/plain;charset=utf-8';content='User-agent: *\nDisallow: /app\nDisallow: /v1/\nSitemap: '+root+'/sitemap.xml\n'}
 else if(request.method==='GET')content=directories.has(path)?directory(url):detail(path,records.get(path));
 return new Response(request.method==='HEAD'?null:content,{headers});
}
