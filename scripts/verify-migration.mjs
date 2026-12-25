#!/usr/bin/env node
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {load} from 'cheerio';
import {publishedArticles,checkSitemap} from './lib/article-routes.mjs';
const repo=fileURLToPath(new URL('../', import.meta.url));
const read=f=>fs.readFileSync(path.join(repo,f),'utf8');
const json=f=>JSON.parse(read(f));
const rows=json('data/url-manifest.json');
const audit=json('audit/portsip-url-audit.json');
const redirect=json('deploy/redirects.json');
const docs=rows.filter(r=>r.owner==='docs');
const standalone=docs.filter(r=>r.sidebar==='pbxGuideSidebar' && !r.parent &&
  ![8,242,247,265].includes(r.line));
assert.equal(standalone.length,11);
const omittedLinks=new Set(standalone.map(r=>r.path));
// Check the visible topic groups and every first-level entry in source order.
// Three single-index trees now show their direct children as peers of the index.
const sectionsBySidebar = {
 pbxGuideSidebar: 11, sipTrunksSidebar: 2, faqSidebar: 4, appsSidebar: 3,
 developersSidebar: 3, v16Sidebar: 2, v12Sidebar: 3,
};
const openIndexes = new Set(rows.filter(r=>[8,161,284].includes(r.line)).map(r=>r.path));
const expectedNav = new Map(Object.keys(sectionsBySidebar).map(name=>[name,
 docs.filter(r=>r.sidebar===name && !omittedLinks.has(r.path) &&
   (!r.parent || openIndexes.has(r.parent))).map(r=>r.path)]));
const appIndex = expectedNav.get('appsSidebar')[0];
expectedNav.get('pbxGuideSidebar').push(appIndex);
const legacy=Object.values(audit.activeApiSubpaths).flat();
const preserved=new Set([...rows.map(r=>r.path),...legacy]);
assert.equal(preserved.size,1509);
assert.equal(docs.length,405);
assert.equal(legacy.length,1096);
assert.deepEqual(rows.map(({line,path,owner,source,title,match})=>({line,path,owner,source,title,match})),
  audit.candidatePages.map(({line,path,owner,source,title,match})=>({line,path,owner,source,title,match})));
for (const row of docs) assert.ok(fs.existsSync(path.join(repo,row.dest)), 'Missing source '+row.dest);
const current = json('.docusaurus/globalData.json')['docusaurus-plugin-content-docs'].default
  .versions.find(v=>v.name==='current');
const {added,canonical:published} = publishedArticles({
  built:current.docs, migrated:docs, preserved, redirects:redirect, sidebars:sectionsBySidebar,
});
const newPaths = new Set(added.map(r=>r.path));
const compare=s=>s.normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase();
const file=u=>'build'+(u==='/'?'/index':u)+'.html';
const base=process.env.SITE_URL||'https://docs.portsip.com';
const errors=[],headers=new Map(),links=[],images=new Set();
const check=(condition,msg)=>{if(!condition) errors.push(msg);};
const sitemap=load(read('build/sitemap.xml'),{xmlMode:true});
const locations=sitemap('urlset > url > loc').toArray().map(n=>sitemap(n).text());
checkSitemap(locations,base,published);
// Line numbers identify the frozen source pages independently of their labels.
const topics = new Map([[291,'multi-tenant PBX'],[6,'cloud PBX'],[309,'unified communications'],
  [312,'UCaaS'],[315,'CCaaS'],[311,'CPaaS']]);
const descriptions=new Set();
let rendered=0;
for(const row of [...rows,...added,...legacy.map(path=>({path,owner:'scalar'})),{path:'/search',owner:'search'}]){
 const u=row.path;
 const $=load(read(file(u)));
 const brand=$('a.navbar__brand');
 check(brand.length===1 && brand.attr('href')==='https://www.portsip.com/' &&
   brand.attr('target')==='_self',u+' incorrect navbar logo link');
 const nav=$('.navbar__items > a.navbar__link');
 const home=nav.first();
 check(home.text().trim()==='Home' && home.attr('href')==='/' && !home.attr('target') &&
   nav.eq(1).text().trim()==='PBX Guide' && nav.filter('.navbar-item-home').length===1 &&
   home.hasClass('navbar__link--active')===(u==='/'),u+' incorrect Home navigation');
 const canonical=$('link[rel=canonical]');
 check(canonical.length===1 && canonical.attr('href')===base+u,u+' canonical '+canonical.attr('href'));
 const robots=$('head meta').toArray().filter(n=>/^(robots|googlebot)$/i.test(n.attribs.name||n.attribs.property||''))
   .map(n=>n.attribs.content).join(',');
 check(/\b(noindex|none)\b/i.test(robots)===(u==='/search'),u+' unexpected robots policy '+robots);
 if(row.owner==='scalar'||row.owner==='search')continue;
 if (row.sidebar) {
   const list=$('aside nav.menu > ul');
   const titles=list.children('.kb-section').children('h2');
   check(titles.length===sectionsBySidebar[row.sidebar] &&
     list.children().first().hasClass('kb-section') &&
     !list.find('.kb-section + .kb-section, .kb-section:last-child').length,
     row.line+' missing or empty topic section in '+row.sidebar);
   const top=list.children('li').children('a, .menu__list-item-collapsible').toArray()
     .map(n=>$(n).is('a')?$(n).attr('href'):$(n).children('a').attr('href'));
   check(JSON.stringify(top.filter(href=>!newPaths.has(href)))===JSON.stringify(expectedNav.get(row.sidebar)),
     row.line+' missing or reordered first-level link in '+row.sidebar);
   if(newPaths.has(u))check(list.find('a[href]').toArray().some(n=>$(n).attr('href')===u),
     u+' missing from its own sidebar');
 }
 if(row.sidebar==='pbxGuideSidebar'){
   const menu=$('aside .menu__link[href]').toArray().map(n=>$(n).attr('href'));
   check(menu.length>0,row.line+' missing PBX navigation');
   check(!menu.some(href=>omittedLinks.has(href)),row.line+' standalone article in PBX menu');
   const labels=$('aside nav.menu > ul > li > .menu__list-item-collapsible > a')
     .toArray().map(n=>$(n).text().trim());
   check(labels.at(-1)==='App Guides' && menu.includes(appIndex),row.line+' App Guides in PBX navigation');
 }
 const h=$('h1');
 const label=row.owner==='homepage'?'Welcome to PortSIP Documentation':row.title;
 const title=$('title').text();
 check(h.length===1 && h.text().trim() && (!newPaths.has(u)||$('main article h1').length===1) &&
   (!label||compare(h.text()).includes(compare(label))),row.line+' '+h.length+' H1 '+h.text().slice(0,58));
 if(row.owner==='homepage'){
   check(title==='Multi-Tenant PBX & Unified Communications | PortSIP Documentation','Homepage title '+title);
   const site=JSON.parse($('script[type="application/ld+json"]').text());
   check(site['@type']==='WebSite' && site.url===base+'/' && site.name==='PortSIP Documentation','Homepage site identity');
   for(const [line,term] of topics){
     const {path}=rows.find(r=>r.line===line);
     const anchor=$(`main article a[href="${path}"]`);
     check(compare(anchor.text()).includes(compare(term)),'Homepage missing topic link '+term);
   }
 }else check(title.trim() && (!label||compare(title).includes(compare(label))),row.line+' title '+title.slice(0,68));
 if(row.owner==='homepage'||topics.has(row.line)){
   const term=topics.get(row.line)??'cloud PBX';
   const meta=$('meta[name=description]');
   const description=meta.attr('content')||'';
   check(meta.length===1 && compare(description).includes(compare(term)) &&
     $('meta[property="og:description"]').attr('content')===description,u+' incorrect summary');
   check(!descriptions.has(description),u+' duplicate description');
   descriptions.add(description);
 }
 const html=$('main article').html()||'';
 check(html.length>20,row.line+' empty article');
 check(!/\.gitbook\/assets|~gitbook\/image|firebasestorage|\/broken\/pages\/|\{%\s*(?:hint|code|tab)|<figure\b/i.test(html),row.line+' GitBook remnants');
 const ids=$('[id]').toArray().map(n=>$(n).attr('id'));
 const headings=$('article :header[id]').toArray().map(n=>$(n).attr('id'));
 check(new Set(headings).size===headings.length,row.line+' duplicate headings');
 headers.set(u,new Set(ids));
 $('article img').each((_,n)=>{
   const src=$(n).attr('src');
   rendered++;images.add(src);
   check(/^data:image\/(?:webp|svg\+xml|png|jpeg);base64,[\w+/=]+$/.test(src) ||
     (/^\/(?:assets|img)\//.test(src) && fs.existsSync(path.join(repo,'build',src))),row.line+' bad image');
 });
 $('article a[href]').each((_,n)=>{
   const href=$(n).attr('href');
   if(/^https?:\/\/support\.portsip\.com(?:\/|$)/i.test(href))errors.push(row.line+' absolute old link');
   if(!/^(\/|#)/.test(href))return;
   const link=new URL(href,base+u);
   links.push({from:row.line,to:link.pathname,hash:decodeURIComponent(link.hash.slice(1))});
 });
}
check(descriptions.size===topics.size+1,'Missing topic descriptions');
for(const {from,to,hash} of links){
  check(published.has(to)||/^\/(?:img|openapi|assets)\//.test(to),from+' internal path '+to.slice(-69));
  if(hash && headers.has(to))check(headers.get(to).has(hash),from+' unresolved #'+hash.slice(0,61)+' in '+to.slice(-38));
}
for (const {path:alias,location:target} of audit.observedAliasesOutsideSitemap){
 check(redirect.exactRedirects.some(x=>x.from===alias&&x.to===target)&&preserved.has(target),alias+' unresolved');
}
check(images.size>1000 && rendered>=1354,'Images: '+rendered+', unique: '+images.size);
check(!/\.gitbook\/assets|~gitbook\/image|firebasestorage/.test(read('src/content/about.md')),'Homepage source image');
// The root docs instance must not swallow custom routes in local search.
const fullIndex = json('build/search-index.json');
const titles = fullIndex[0].documents;
const catalogText = read('build/search-catalog-v1.json');
const catalog = JSON.parse(catalogText);
assert.deepEqual(catalog.titles, titles, 'Quick search must cover every indexed page');
assert(gzipSync(catalogText, {level: 5}).length <= 48 * 1024, 'Title catalog size regression');
function searchAsset(hash) {
  assert.match(hash, /^[0-9a-f]{24}$/);
  const text = read('build/assets/search/' + hash + '.json');
  assert.equal(createHash('sha256').update(text).digest('hex').slice(0, 24), hash);
  return JSON.parse(text);
}
function unpack(ranges) {
  const entries = new Map();
  for (let i = 0; i < ranges.length; i++) {
    const [first, hash] = ranges[i];
    const next = ranges[i + 1]?.[0];
    for (const [key, value] of Object.entries(searchAsset(hash))) {
      const id = typeof first === 'number' ? Number(key) : key;
      assert(id >= first && (next === undefined || id < next) && !entries.has(id));
      entries.set(id, value);
    }
  }
  return entries;
}
const {words, terms, documents} = searchAsset(catalog.dictionary);
const postings = unpack(terms);
assert.deepEqual([...postings.keys()].sort(), words);
const byPage = new Map(titles.map(d => [d.i, d.u]));
let expectedHits = 0;
for (const [type, group] of fullIndex.entries()) {
  if (type) {
    const records = unpack(documents[type]);
    assert.equal(records.size, group.documents.length);
    for (const doc of group.documents) {
      assert.deepEqual({...records.get(doc.i), u: byPage.get(doc.p)}, doc);
    }
  }
  for (const [word, {t}] of group.index.invertedIndex) {
    const hits = postings.get(word).filter(([kind]) => kind === type);
    assert.equal(hits.length, Object.keys(t).length);
    expectedHits += hits.length;
    for (const [, id, weight, position] of hits) {
      assert(Number.isFinite(weight));
      assert.deepEqual(position, t[id].position);
    }
  }
}
assert.equal([...postings.values()].reduce((n, hits) => n + hits.length, 0), expectedHits);
console.log('Compact search verified', {terms: words.length, postings: expectedHits});
const search = new Map(titles.map(doc=>[doc.u,doc.t]));
for(const url of published) if(url!=='/')check(search.has(url),'Missing search entry '+url);
for(const r of json('data/api-legacy-routes.json').routes){
  if(r.kind==='operation')check(search.get(r.path)?.includes(r.method+' '+r.apiPath),'Missing search method '+r.path);
}
console.log({indexed:search.size,docs:current.docs.length,added:added.length,preserved:preserved.size,
  canonical:published.size,images:images.size,rendered,links:links.length,errors:errors.length});
if(errors.length){ for(const line of errors.slice(0,40))console.error(line);process.exitCode=1; }
