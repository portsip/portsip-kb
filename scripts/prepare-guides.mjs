#!/usr/bin/env node
// Default mode checks every input and builds a conversion plan in memory only.
// Writing the live docs tree is a separate step after the real Debian pilot.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import yaml from 'js-yaml';
import {legacy,repo,frozen,inventoryPages} from './audit-migration.mjs';
import {transformGitbookMarkdown} from './lib/gitbook-transform.mjs';
import {createMediaPlan} from './lib/migration-media.mjs';

const local=f=>path.join(repo,f);
const read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n');
const pages=JSON.parse(read(local('data/url-manifest.json')));
assert.deepEqual(inventoryPages(),pages,'Unexpected source drift, reconcile data/url-manifest.json first');
const all=new Map(pages.map(row=>[row.path,row]));
const byLine=new Map(pages.map(row=>[row.line,row]));
const url=n=>byLine.get(n).path;
// Keep the marketing articles addressable and searchable with the PBX navigation
// alongside them, but out of the guide menu and its previous/next sequence.
const standalone=new Set([6,7,307,308,309,310,311,312,313,314,315].map(url));
const mapped=Object.fromEntries(pages.map(row=>[row.source,row.path]));
const media=createMediaPlan();
const targets=new Map();
const internal=new Set([...all.keys(),...Object.values(frozen.activeApiSubpaths).flat()]);
const canonical=value=>{
  if (internal.has(value))return value;
  if (value.endsWith('/5-user-management/users'))return url(53);
  if (value.startsWith('/portsip-pbx-administration-guide/') && internal.has('/portsip-communications-solution'+value)) return '/portsip-communications-solution'+value;
  return value;
};
const fragments=new Map();
function move(from,hash,to,target=''){
  for(const id of [].concat(from))fragments.set(url(id)+'#'+hash,url(to)+(target?'#'+target:''));
}
// These sections moved or were renamed in the legacy source.
move([109,110,111],'push-cdr-to-webhook',112,'push-cdr-to-webhook');
move(109,'automatically-stop-recording-if-the-call-between-two-external-numbers',113,'automatically-stop-recording-for-calls-between-external-numbers');
move(20,'upgrade-the-data-flow-service',20,'step-5-install-or-upgrade-the-data-flow-service');
move(1101,'subscribe-global-queue-event',1102,'subscribe-to-global-queue-events');
for(const hash of ['queue_events','cdr_events']) move(1101,hash,1102,hash);
move(36,'snom-phone',36,'snom-phone-templates-special-requirement');
move(16,'id-2.-ssl-certificate',16,'2-ssl-certificate');
move(82,'id-2-configuring-the-portsip-pbx',82,'2-configuring-the-portsip-pbx');
move(16,'step-6-install-the-data-flow-service',16,'install-the-data-flow-service');
move(251,'upgrading-portsip-pbx-ha-v16.x-to-v22.x',251,'upgrading-portsip-pbx-high-availability-from-v16x-to-v22x');
move(32,'dhcp-option-66-and-auto-provisioning-in-portsip-pbx',32,'dhcp-option-66-and-legacy-device-compatibility');
move(140,'advanced-routing-for-inbound-rule',140,'advanced-routing-for-inbound-rules');
move(81,'2-add-sbc-as-teams-trunk-in-pbx',81,'2-add-sbc-as-a-teams-trunk-in-pbx');
move(64,'outbound-parameters-and-inbound-parameters',64,'outbound-parameters-and-inbound-parameters-advanced');
move(89,'adding-and-deleting-a-call-park-group',91,'add-or-delete-a-call-park-group');
move(141,'apply-mail-settings-to-tenants',141,'apply-mail-settings-to-all-tenants');
move(1126,'upgrade-the-pbx-ha',1127);
move(1157,'portsip-uc-signaling-and-media-paths',1157,'portsip-ucaas-signaling-and-media-paths');

const routesFor = row => pages.filter(r=>r.parent===row.path);
const queryGuide='/development-portsip/rest-apis/version-22.9.2/get-started/query-options-overview';
assert(internal.has(queryGuide));
function preprocess(input,row){
  let s=input.replace(/^---\n[\s\S]*?\n---\n*/,'');
  const fixed={'HYNilqLl52W9urfWCLid':21,'6uo0BsKGLXFqs7Cz40HY':24,'gsi6heTY2aTH1UABLlye':320,'-Mfkbk0i9gzj9bPzoXOL':6,'qvwW8wLGi3egyPWd3Hcs':1116};
  s=s.replace(/\/broken\/pages\/([a-zA-Z0-9_-]+)/g,(_,key)=>url(fixed[key]));
  s=s.replace(/"(access_token|refresh_token)"\s*:\s*"[a-zA-Z0-9+/=_-]{28,}"/g,'"$1": "<$1>"');
  s=s.replace(/^[ \t]*-t[ \t]+[a-z0-9\-_+/=]{32,}[ \t]*$/gim,match=>match.replace(/\S{32,}/,'"$'+'{IM_TOKEN:?Set IM_TOKEN first}"'));
  s=s.replace(/(Identity:\s*)eyJ[a-zA-Z0-9_.+-]{30,}/g,'$1<signed-PASSporT>');
  s=s.replace(/\(version-22\.0\/about\.md#query-options-overview\)/g,'('+queryGuide+')');
  s=s.replace(/https?:\/\/support\.portsip\.com(?=\/)(?!\/~gitbook\/image)(\/[a-zA-Z0-9_./%-]*)(#[a-zA-Z0-9_.%-]+)?/g,
    (_,pathname,hash='')=>canonical(pathname)+hash);
  s=s.replaceAll('&#x20;',' ').replace(/\s+$/,'');
  if(row.line===248)s=s.replace('Sclability','Scalability');
  if(row.line===1096){
    let serial=0;
    s=s.replace(/id="id-2-retrieve-cdr-list"/g,()=>{const id=serial++;return 'id="id-2-retrieve-cdr-list'+(id?'-'+id:'')+'"';});
  }
  // Markdown code blocks can contain JSON, angle brackets and non-HTML type arguments.
  s=s.replace(/!\[([^\]\n]*)\]\((<[^>\n]+>|[^)\s]+)\)/g,(match,alt,src)=>{
    if(!/\.gitbook\/assets\/|^<?https?:\/\//.test(src))return match;
    return '!['+alt+']('+media.resolve(src)+')';
  });
  return s;
}
const overviews = new Set([265,1145,1151]);
for(const row of pages){
  if(row.owner==='scalar') continue;
  const src=path.join(legacy,row.source);
  const raw=read(src);
  const res=transformGitbookMarkdown({
    rawContent:preprocess(raw,row),sourceAbsPath:src,sourceRepoRoot:legacy,
    staticImgDir:local('static/img'),title:row.title,slug:row.path,resolveAsset:media.resolve,
    linkMap:mapped, displayedSidebar:standalone.has(row.path) ? row.sidebar : undefined,
  });
  let output=res.output;
  if(row.line===348){
    output=read(local(row.dest)).replace(/## Developer Guides[\s\S]*?:::note/,'## Developer Guides\n\n'+
      [349,1095,1096,1097,1101].map(n=>'- ['+byLine.get(n).title+']('+url(n)+')').join('\n')+'\n\n:::note');
  }
  if(overviews.has(row.line)){
    const children=routesFor(row);
    assert(children.length);
    output+='\n'+children.map(c=>'- ['+c.title+']('+c.path+')').join('\n')+'\n';
  }
  if(row.owner==='homepage'){
    output=output.replace(/^---\n[\s\S]*?\n---\n*/,'').replace(/^# /m,'## ');
  } else {
    const fm=yaml.load(output.split('\n---\n')[0].slice(4));
    assert.equal(fm.slug,row.path);
    assert.equal(fm.title,row.title);
    assert(row.dest.endsWith(res.extension));
  }
  output=output.replace(/\]\((\/[^\s)]*|#[^\s)]*)\)/g,(full,u)=>{
    const f=fragments.get(u[0]==='#'?row.path+u:u);
    return f?']('+f+')':full;
  });
  let inCode=false;
  output=output.split('\n').map(line=>{
    if (line.trim().startsWith('```')) inCode=!inCode;
    const t=line.trimEnd();
    if(!inCode && t && !t.endsWith('\\') && line.length-t.length>1) return t+'\\';
    return t;
  }).join('\n').trimEnd()+'\n';
  output=output.replace(/<div align="(?:left|right|center)">\s*(!\[[^\]\n]*\]\(\/img\/[^)]+\))\s*<\/div>/g,'$1');
  // GitBook put some empty heading anchors immediately before the real
  // numbered heading. Reattach one stable id and avoid an empty TOC entry.
  output=output.replace(/^#{2,6}[ \t]+\{#([^}]+)\}[ \t]*\n+(#{2,6} [^\n]+)/gm,
    (_,id,next)=>next.includes('{#')?next:next+' {#'+id+'}');
  const before=(raw.match(/\{%\s*tab\s+title=/g)||[]).length;
  assert.equal((output.match(/<TabItem /g)||[]).length,before,'Tabs at '+row.line);
  const oldPics=(raw.match(/<img\s+src=|!\[[^\]\n]*\]\(/g)||[]).length;
  const newPics=(output.match(/!\[[^\]\n]*\]\(\/img\//g)||[]).length;
  assert.equal(newPics,oldPics,'Media mismatch on SUMMARY line '+row.line);
  if(/(?:\.gitbook\/assets|~gitbook\/image|firebasestorage|{%\s*[a-z]|<figure\b|<mark\b|https?:\/\/support\.portsip\.com)/i.test(output)){
    const issues=[...output.matchAll(/(?:\.gitbook\/assets|~gitbook\/image|firebasestorage|{%\s*[a-z]+|<figure\b|<mark\b|https?:\/\/support\.portsip\.com)/ig)].map(q=>q[0]);
    throw new Error('GitBook syntax on line '+row.line+': '+[...new Set(issues)].join(','));
  }
  targets.set(row,output);
}
console.log('Preflight',targets.size,'sources including homepage,',media.outputs.size,'planned media files');
const unbound=new Map()
let count=0,assets=0,docsWithCode=0;
const risky=/(?:-----BEGIN (?:\w+ )*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{20,}|(?:^|\s)-t\s+["']?[a-zA-Z0-9+/_=-]{24,}|[?&](?:access_token|token|api_key)=[a-zA-Z0-9+/_=-]{24,}|"(?:(?:access|refresh)_token|password)"\s*:\s*"[a-zA-Z0-9+/_=-]{28,}")/im;
for(const [row,body] of targets){
  assert(!risky.test(body),'Inspect a sensitive example on SUMMARY line '+row.line);
  if(body.includes('```'))docsWithCode++;
  assets+=(body.match(/!\[[^\]\n]*\]\(\/img\//g)||[]).length;
  for (const link of body.matchAll(/(?<!!)\[[^\]\n]*\]\((<[^>\n]+>|[^\s)]+)\)/g)){
    const u=link[1].replace(/^<|>$/g,''); if(/^(?:https?:|mailto:|tel:|#|\/(?:openapi|img)\/)/i.test(u))continue;
    count++; const p=u.split('#')[0].split('?')[0];
    if(!internal.has(p))unbound.set(p,row.line);
  }
  if(row.dest.endsWith('.mdx')){
    const {compile}=await import('@mdx-js/mdx');
    try {const {escapeMarkdownHeadingIds}=await import('@docusaurus/utils'); await compile(escapeMarkdownHeadingIds(body.replace(/^---\n[\s\S]*?\n---\n*/,'')));}catch(e){throw new Error('Invalid MDX on SUMMARY line '+row.line+' at '+e.line);}
  }
}
console.log('Local refs',count,'media',assets,'docs with code',docsWithCode,'unresolved',unbound.size);
for(const [u,n] of [...unbound].slice(0,12))console.log('CHECK unknown',n,u.slice(-72));
assert.equal(unbound.size,0,'Unresolved internal links');
const slugs=new Map();
const {default:GithubSlugger}=await import("github-slugger");
for(const [row,body] of targets){
 const ids=new Set();slugs.set(row.path,ids);
 const slugger=new GithubSlugger()
 for(const [,heading] of body.replace(/```[\s\S]*?```/g,'').matchAll(/^#+ (.*)$/gm)){
  const explicit=heading.match(/\{#([^}]+)\}/)?.[1];
  if(explicit)ids.add(explicit);
  const cleaned=heading.replace(/\s*\{#[^}]+\}/,'').replace(/[*`]/g,'').replaceAll('\\_','_').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/<[^>]*>/g,'').trim();
  ids.add(slugger.slug(cleaned));
 }
}
let miss=new Set();
for(const [row,body] of targets)for(const m of body.matchAll(/\]\(((?:\/[^\s#)]*)?)#([^\s)]*)\)/g)){
 const p=m[1]||row.path; const hash=m[2];
 if(slugs.has(p) && hash && !slugs.get(p).has(hash))miss.add(all.get(p).line+' ' + hash.slice(0,58));
}
assert.equal(miss.size,0,'Check local heading targets: '+[...miss].slice(0,12).join(', '));

const docId=row=>row.dest.replace(/^docs\//,'').replace(/\.mdx?$/,'');
function item(row){
 const kids=routesFor(row);
 if(row.owner==='scalar')return {type:'link',label:row.title,href:row.path};
 const id=docId(row);
 if(!kids.length)return id;
 return {type:'category',label:row.title,link:{type:'doc',id},collapsed:true,items:kids.map(item)};
}
if(process.argv.includes('--write')){
 const sidebars={};
 for (const name of new Set(pages.map(r=>r.sidebar).filter(Boolean))){
   const entries=pages.filter(r=>r.sidebar===name && !r.parent && !standalone.has(r.path));
   sidebars[name]=entries.map(item);
 }
 assert.equal(Object.keys(sidebars).length,7);
 // Point to the existing app guides without taking ownership of their navigation.
 sidebars.pbxGuideSidebar.push({
   type:'category',label:'App Guides',collapsed:true,
   items:pages.filter(r=>r.sidebar==='appsSidebar' && !r.parent)
     .map(r=>({type:'ref',id:docId(r)})),
 });
 await media.writeAll();
 for (const [row,body] of targets){
   const file=local(row.dest);
   fs.mkdirSync(path.dirname(file),{recursive:true});
   fs.writeFileSync(file,body);
 }
 fs.writeFileSync(local('sidebars.ts'),[
   "import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';",
   '',
   '// Ordered by the reviewed source manifest. The homepage and Scalar own their routes.',
   'const sidebars: SidebarsConfig = '+JSON.stringify(sidebars,null,2)+';',
   '',
   "export default require('./plugins/portsip-articles').withArticleSlots(sidebars);",
   '',
 ].join('\n'));
 console.log('Wrote 405 docs, the homepage introduction, seven sidebars and localized assets.');
}
