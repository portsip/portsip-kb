#!/usr/bin/env node
/**
 * Phase 2 Pilot Migration Script
 * Migrates the 6 required V3.1 Pilot Gate documents from D:\repos\portsip-knowledge-base:
 *   - 4 verified swapped/duplicate-name pages (Managing Tenants, Password & Sign-In Security, Call History, CDR)
 *   - 2 complementary syntax samples:
 *       1. development-portsip/call-control-api.md (7 Tabs groups + code blocks -> .mdx)
 *       2. install-im-service.md (Hints + Figures + code blocks -> .md)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformGitbookMarkdown } from './lib/gitbook-transform.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const GITBOOK_ROOT = process.env.PORTSIP_GITBOOK_ROOT || 'D:\\repos\\portsip-knowledge-base';
const DOCS_DIR = path.join(REPO_ROOT, 'docs');
const STATIC_IMG_DIR = path.join(REPO_ROOT, 'static', 'img');

const PILOT_DOCS = [
  {
    source: 'portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management (1).md',
    targetRelNoExt: 'portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/managing-tenants',
    title: 'Managing Tenants',
    slug: '/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management',
    assetSubdir: 'pbx-guide/tenant-management',
  },
  {
    source: 'portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management.md',
    targetRelNoExt: 'portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/password-and-sign-in-security',
    title: 'Password and Sign-In Security',
    slug: '/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management-1',
    assetSubdir: 'pbx-guide/tenant-management',
  },
  {
    source: 'portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr.md',
    targetRelNoExt: 'portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history',
    title: 'Call History',
    slug: '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history',
    assetSubdir: 'pbx-guide/cdr',
  },
  {
    source: 'portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr (1).md',
    targetRelNoExt: 'portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr',
    title: 'CDR',
    slug: '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr',
    assetSubdir: 'pbx-guide/cdr',
  },
  {
    source: 'development-portsip/call-control-api.md',
    targetRelNoExt: 'development-portsip/call-control-api',
    title: 'Call Control APIs',
    slug: '/development-portsip/call-control-api',
    assetSubdir: 'developers/call-control',
  },
  {
    source: 'portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.3/install-im-service.md',
    targetRelNoExt: 'portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-im-service',
    title: 'Install IM Service',
    slug: '/portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-im-service',
    assetSubdir: 'pbx-guide/installation',
  },
];

const PILOT_LINK_MAP = {
  'portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management (1).md':
    '/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management',
  'portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management.md':
    '/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management-1',
  'portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr.md':
    '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history',
  'portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr (1).md':
    '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr',
  'portsip-communications-solution/portsip-pbx-administration-guide/installation-of-portsip-pbx-v22.3-beta-version/install-portsip-pbx.md':
    '/portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-portsip-pbx',
  'development-portsip/rest-apis/README.md': '/development-portsip/rest-apis',
  'development-portsip/going-real-time-with-portsip-pbx-pub-sub.md':
    '/development-portsip/going-real-time-with-portsip-pbx-pub-sub',
};

// Stale legacy self-anchors removed in GitBook (Push CDR moved to separate cdr-1.md in Phase 3)
const PILOT_ANCHOR_OVERRIDES = {
  '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr#push-cdr-to-webhook':
    '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr#cdr-service-and-real-time-delivery',
  '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history#push-cdr-to-webhook':
    '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history#cdr-service-and-real-time-delivery',
};

let totalImgs = 0;
for (const doc of PILOT_DOCS) {
  const srcAbs = path.join(GITBOOK_ROOT, doc.source);
  if (!fs.existsSync(srcAbs)) {
    throw new Error(`Pilot source missing: ${srcAbs}`);
  }
  const rawContent = fs.readFileSync(srcAbs, 'utf8');
  const res = transformGitbookMarkdown({
    rawContent,
    sourceAbsPath: srcAbs,
    sourceRepoRoot: GITBOOK_ROOT,
    staticImgDir: STATIC_IMG_DIR,
    title: doc.title,
    slug: doc.slug,
    assetSubdir: doc.assetSubdir,
    linkMap: PILOT_LINK_MAP,
    anchorOverrides: PILOT_ANCHOR_OVERRIDES,
  });

  // Remove alternate extension if switching .md <-> .mdx
  const outAbs = path.join(DOCS_DIR, `${doc.targetRelNoExt}${res.extension}`);
  const altAbs = path.join(DOCS_DIR, `${doc.targetRelNoExt}${res.extension === '.mdx' ? '.md' : '.mdx'}`);
  if (fs.existsSync(altAbs)) fs.unlinkSync(altAbs);

  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, res.output, 'utf8');
  totalImgs += res.copiedImages.length;
  console.log(
    `MIGRATED [${res.extension}] ${doc.title} -> ${doc.slug} (images=${res.copiedImages.length})`,
  );
}
console.log(`\nPilot migration complete: ${PILOT_DOCS.length} docs, ${totalImgs} images copied.`);
