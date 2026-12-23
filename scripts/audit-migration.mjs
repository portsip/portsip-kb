#!/usr/bin/env node
// Reconcile the read-only GitBook tree against the reviewed sitemap before writing docs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { unified } from 'unified';
import parse from 'remark-parse';

export const repo = fileURLToPath(new URL('../', import.meta.url));
export const legacy = path.resolve(process.env.PORTSIP_GITBOOK_ROOT || 'D:/repos/portsip-knowledge-base');
const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
export const frozen = JSON.parse(read(path.join(repo, 'audit/portsip-url-audit.json')));
const inventory = new Map(frozen.candidatePages.map(row => [row.line, row]));
const legacyPath = s => path.join(legacy, ...s.split('/'));
const canonical = new Map([
  [27, ['3-tenant-management (1).md', '/3-tenant-management', 'Managing Tenants']],
  [29, ['3-tenant-management.md', '/3-tenant-management-1', 'Password and Sign-In Security']],
  [110, ['cdr.md', '/call-history', 'Call History']],
  [111, ['cdr (1).md', '/cdr', 'CDR']],
]);
const established = {
  27: 'managing-tenants', 29: 'password-and-sign-in-security',
  162: 'twilio-sip-trunk/README', 265: 'tutorials/README', 348: 'rest-apis/README',
  320: 'portsip-one-app/portsip-one-desktop-app',
};
function group(url) {
  if (url === '/') return null;
  if (url.startsWith('/development-portsip/')) return 'developersSidebar';
  if (url.startsWith('/apps-guides/')) return 'appsSidebar';
  if (url.startsWith('/v16.x-maintenance-mode/')) return 'v16Sidebar';
  if (url.startsWith('/pbx_v12/')) return 'v12Sidebar';
  if (url.startsWith('/portsip-communications-solution/configuring-sip-trunks')) return 'sipTrunksSidebar';
  if (url.startsWith('/portsip-communications-solution/faq')) return 'faqSidebar';
  assert(url.startsWith('/portsip-communications-solution/'));
  return 'pbxGuideSidebar';
}
export function inventoryPages() {
  const seen = new Set();
  const pages = [];
  let retired = 0;
  const tree = unified().use(parse).parse(read(legacyPath('SUMMARY.md')));
  function walk(node, ancestors = []) {
    if (node.type === 'link') {
      if (/^https?:/i.test(node.url)) return;
      const source = decodeURIComponent(node.url);
      const line = node.position.start.line;
      assert(source.endsWith('.md') && !source.includes('..') && !path.isAbsolute(source), 'Unexpected source on line '+line);
      const file = legacyPath(source);
      assert(fs.statSync(file).isFile(), 'Missing '+source);
      assert(!seen.has(source), 'Duplicate '+source);
      seen.add(source);
      if (/^development-portsip\/rest-apis\/version-22\.[01](\/|$)/.test(source)) {
        assert(!inventory.has(line)); retired++; return;
      }
      const record = inventory.get(line);
      assert.equal(record?.source, source, 'Source drift at SUMMARY.md line '+line);
      const { path: url, owner, title, match } = record;
      const body = read(file);
      const heading = body.match(/^# (.+)$/m)?.[1];
      const norm = x => x?.toLowerCase().replace(/[^a-z0-9]/g,'');
      if (owner !== 'scalar') {
        assert.equal(norm(heading?.replace('Sclability','Scalability')), norm(title), 'Heading drift at '+line);
      }
      if (canonical.has(line)) {
        const [name, tail, h1] = canonical.get(line);
        assert(source.endsWith('/'+name) && url.endsWith(tail) && title === h1);
      }
      const sidebar = group(url);
      const parent = ancestors.at(-2)?.row;
      const fileId = established[line] ? path.posix.join(path.posix.dirname(url), established[line]).slice(1) : url.slice(1);
      const mdx = /\{%\s*tabs\s*%\}/.test(body);
      const dest = owner === 'docs' ? 'docs/'+fileId+(mdx?'.mdx':'.md') :
        owner === 'homepage' ? 'src/content/about.md' : null;
      const item = {source, path:url, title, owner, line, match, sidebar, parent: parent?.sidebar===sidebar ? parent.path : null, dest,
        sourceSha256:createHash('sha256').update(body).digest('hex')};
      if (ancestors.length) ancestors.at(-1).row = item;
      pages.push(item);
    }
    if (node.type === 'listItem') ancestors = [...ancestors, {}];
    for (const c of node.children || []) walk(c, ancestors);
  }
  walk(tree);
  assert.equal(seen.size,1069);
  assert.equal(retired,656);
  assert.equal(pages.length,413);
  assert.equal(new Set(pages.map(p=>p.path)).size,413);
  assert.equal(pages.filter(p=>p.match!=='same_path').length,60);
  assert.equal(pages.filter(p=>p.owner==='docs').length,405);
  assert.equal(pages.filter(p=>p.owner==='scalar').length,7);
  assert.equal(new Set(pages.map(p=>p.dest?.toLowerCase()).filter(Boolean)).size,406);
  const active = new Set(pages.map(p=>p.path));
  assert(pages.every(p=>!p.parent || active.has(p.parent)));
  return pages;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pages = inventoryPages();
  const manifest = path.join(repo,'data/url-manifest.json');
  const json=JSON.stringify(pages,null,2)+'\n';
  if(process.argv.includes('--write')) {
    const audit=JSON.parse(read(process.argv[process.argv.indexOf('--write')+1]));
    const checked=pages.filter(p=>p.match!=='same_path');
    assert.equal(audit.length,60);
    for (const row of checked) assert(audit.some(a=>a.line===row.line && a.source===row.source && a.path===row.path && a.status===200 && a.matched && a.expected===row.title));
    fs.writeFileSync(manifest,json);
  } else assert.equal(read(manifest),json,'Review drift before regenerating the URL manifest');
  console.log('Verified 1,069 Markdown references, 656 retired sources excluded, 405 docs, home and 7 Scalar roots.');
}
