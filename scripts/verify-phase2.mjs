#!/usr/bin/env node
/**
 * Phase 2.2 Hardened Build & Frozen Baseline Verification Gate
 *
 * Independently cross-checks build/ against:
 *   1. Frozen baseline audit/portsip-url-audit.json (bidirectional 1,096-route equality,
 *      uniqueness, per-version counts — NEVER uses api-legacy-routes.json length as denominator)
 *   2. Built OpenAPI 3.1.0 specs in build/openapi/v*.json (SHA-256 integrity, 7 distinct digests,
 *      exact operation/schema counts including v22.9=707/138 & v22.9.2=709/140)
 *   3. INDEPENDENT semantic derivation of expected `scalarHash`, `method`, `apiPath`, `tagName`
 *      for ALL 1,096 legacy routes directly from each legacy URL + built OpenAPI spec, catching
 *      any swapped GET/POST scalarHash or mismatched HTML target!
 *   4. Independent golden fixture verification (same-tag GET/POST pairs, duplicate-summary `-1`
 *      pairs, and parameterized paths).
 *   5. All 7 Scalar root SSR HTML `<title>` tags, all 1,096 legacy HTMLs, vendor bundle, and 6 pilot docs.
 *
 * Supports PORTSIP_VERIFY_ROOT env override for isolated negative-testing copies.
 * Exits non-zero on ANY assertion failure.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = process.env.PORTSIP_VERIFY_ROOT
  ? path.resolve(process.env.PORTSIP_VERIFY_ROOT)
  : path.resolve(__dirname, '..');
const BUILD_DIR = path.join(REPO_ROOT, 'build');

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];

const EXPECTED_SPECS = {
  '22.9.2': {
    ops: 709,
    schemas: 140,
    sha256: '2db7a0bb1123cb20cf474e4cf693abfc5f07f8083bcbf9eea3b6c14e6f88debd',
    subpaths: 766,
  },
  '22.9': {
    ops: 707,
    schemas: 138,
    sha256: 'bbb237618b930968470db705823f3e011e4bbced70dc0439da311e199bdb8d0a',
    subpaths: 57,
  },
  '22.8': { ops: 698, subpaths: 51 },
  '22.6': { ops: 674, subpaths: 57 },
  '22.5': { ops: 657, subpaths: 56 },
  '22.3': { ops: 638, subpaths: 56 },
  '22.2': { ops: 568, subpaths: 53 },
};

const EXPECTED_TOTAL_SUBPATHS = 1096;

// Independent golden semantic cross-checks (same-tag GET/POST pairs, `-1` duplicate names, path params)
const GOLDEN_OPERATION_FIXTURES = [
  {
    path: '/development-portsip/rest-apis/version-22.9.2/administrations/retrieve-network-configurations',
    version: '22.9.2',
    method: 'GET',
    apiPath: '/network',
    scalarHash: 'tag/administration/GET/network',
  },
  {
    path: '/development-portsip/rest-apis/version-22.9.2/administrations/update-network-configurations',
    version: '22.9.2',
    method: 'POST',
    apiPath: '/network',
    scalarHash: 'tag/administration/POST/network',
  },
  {
    path: '/development-portsip/rest-apis/version-22.9.2/administrations/list-users',
    version: '22.9.2',
    method: 'GET',
    apiPath: '/admin/users',
    scalarHash: 'tag/administration/GET/admin/users',
  },
  {
    path: '/development-portsip/rest-apis/version-22.9.2/administrations/create-a-user',
    version: '22.9.2',
    method: 'POST',
    apiPath: '/admin/users',
    scalarHash: 'tag/administration/POST/admin/users',
  },
  {
    path: '/development-portsip/rest-apis/version-22.9.2/sms-mms/retrieve-a-sms-mms-service',
    version: '22.9.2',
    method: 'GET',
    apiPath: '/sms/{id}',
    scalarHash: 'tag/smsmms/GET/sms/{id}',
  },
  {
    path: '/development-portsip/rest-apis/version-22.9.2/get-started/schema',
    version: '22.9.2',
    scalarHash: 'description/schema',
  },
  {
    path: '/development-portsip/rest-apis/version-22.9/administrations',
    version: '22.9',
    scalarHash: 'tag/administration',
  },
  {
    path: '/development-portsip/rest-apis/version-22.2/models',
    version: '22.2',
    scalarHash: 'models',
  },
];

function gitbookSlug(str) {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function scalarSlug(str) {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

function simpleSlug(str) {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

/** Independently builds a semantic resolver from a built OpenAPI spec JSON */
function buildIndependentSpecResolver(spec) {
  const headingBySlug = new Map();
  const seenHeadings = new Map();
  for (const line of String(spec.info?.description || '').split(/\r?\n/)) {
    const m = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const text = m[2].replace(/:\s*$/, '').trim();
    const base = scalarSlug(text);
    const n = seenHeadings.get(base) || 0;
    seenHeadings.set(base, n + 1);
    const id = n === 0 ? base : `${base}-${n}`;
    const rec = { text, scalarHash: `description/${id}` };
    for (const k of [simpleSlug(text), gitbookSlug(text), id]) {
      if (k && !headingBySlug.has(k)) headingBySlug.set(k, rec);
    }
  }

  const tagMap = new Map();
  const tagBySlug = new Map();
  const registerTag = (name, displayName = '') => {
    if (!name) return;
    if (!tagMap.has(name)) {
      tagMap.set(name, { name, displayName: displayName || name, scalarTagSlug: scalarSlug(name) });
    } else if (displayName && tagMap.get(name).displayName === name) {
      tagMap.get(name).displayName = displayName;
    }
    const info = tagMap.get(name);
    for (const k of [
      simpleSlug(name),
      gitbookSlug(name),
      scalarSlug(name),
      simpleSlug(info.displayName),
      gitbookSlug(info.displayName),
      scalarSlug(info.displayName),
    ]) {
      if (k && !tagBySlug.has(k)) tagBySlug.set(k, name);
    }
  };
  for (const t of spec.tags || []) registerTag(t.name, t['x-displayName'] || '');

  const opMap = new Map();
  const opsByTag = new Map();
  for (const [apiPath, item] of Object.entries(spec.paths || {})) {
    if (!item || typeof item !== 'object') continue;
    for (const m of HTTP_METHODS) {
      const op = item[m];
      if (!op || typeof op !== 'object') continue;
      const opTags = Array.isArray(op.tags) && op.tags.length > 0 ? op.tags : ['default'];
      const primaryTag = opTags[0];
      registerTag(primaryTag);
      const method = m.toUpperCase();
      const summary = String(op.summary || `${method} ${apiPath}`).trim();
      const rec = {
        method,
        apiPath,
        summary,
        tagName: primaryTag,
        summarySimpleSlug: simpleSlug(summary),
        summaryGitbookSlug: gitbookSlug(summary),
        opIdSimpleSlug: simpleSlug(op.operationId || ''),
        scalarHash: `tag/${scalarSlug(primaryTag)}/${method}${apiPath}`,
      };
      opMap.set(`${method} ${apiPath}`, rec);
      for (const tg of opTags) {
        registerTag(tg);
        if (!opsByTag.has(tg)) opsByTag.set(tg, []);
        opsByTag.get(tg).push(rec);
      }
    }
  }

  const opLookupByTag = new Map();
  for (const [tg, list] of opsByTag.entries()) {
    const slugMap = new Map();
    const counts = new Map();
    for (const op of list) {
      const base = op.summarySimpleSlug;
      const n = counts.get(base) || 0;
      counts.set(base, n + 1);
      const disambig = n === 0 ? base : `${base}-${n}`;
      if (!slugMap.has(disambig)) slugMap.set(disambig, op);
      if (n === 0 && !slugMap.has(op.summaryGitbookSlug)) slugMap.set(op.summaryGitbookSlug, op);
    }
    opLookupByTag.set(tg, slugMap);
  }

  const resolveLegacyPath = (version, fullPath) => {
    const prefix = `/development-portsip/rest-apis/version-${version}/`;
    if (!fullPath.startsWith(prefix)) return null;
    const segs = fullPath.slice(prefix.length).split('/');
    if (segs.length === 1 && segs[0] === 'models') {
      return { kind: 'model-index', scalarHash: 'models' };
    }
    if (segs[0] === 'get-started') {
      const key = segs.length === 1 ? 'get-started' : segs[1];
      const h = headingBySlug.get(key);
      return h ? { kind: 'guide', scalarHash: h.scalarHash } : null;
    }
    const tagName = tagBySlug.get(segs[0]);
    if (!tagName) return null;
    const tagInfo = tagMap.get(tagName);
    if (segs.length === 1) {
      return { kind: 'tag', tagName, scalarHash: `tag/${tagInfo.scalarTagSlug}` };
    }
    if (segs.length === 2) {
      const opSlug = segs[1];
      let op = opLookupByTag.get(tagName)?.get(opSlug);
      if (!op) {
        op = (opsByTag.get(tagName) || []).find(
          (o) => o.summaryGitbookSlug === opSlug || o.summarySimpleSlug === opSlug || o.opIdSimpleSlug === opSlug,
        );
      }
      if (!op) return null;
      return {
        kind: 'operation',
        tagName: op.tagName,
        method: op.method,
        apiPath: op.apiPath,
        scalarHash: op.scalarHash,
      };
    }
    return null;
  };

  return {
    opMap,
    schemaCount: Object.keys(spec.components?.schemas || {}).length,
    resolveLegacyPath,
  };
}

const failures = [];
const assert = (cond, msg) => {
  if (!cond) failures.push(msg);
};

// 1. Load frozen baseline independently
const auditPath = path.join(REPO_ROOT, 'audit', 'portsip-url-audit.json');
assert(fs.existsSync(auditPath), `Missing frozen baseline: ${auditPath}`);
const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));

const frozenPaths = new Set();
const frozenByVersion = {};
for (const [ver, list] of Object.entries(audit.activeApiSubpaths || {})) {
  frozenByVersion[ver] = list.length;
  for (const p of list) {
    assert(!frozenPaths.has(p), `Duplicate path in frozen baseline: ${p}`);
    frozenPaths.add(p);
  }
}
assert(
  frozenPaths.size === EXPECTED_TOTAL_SUBPATHS,
  `Frozen baseline count mismatch: got ${frozenPaths.size}, expected ${EXPECTED_TOTAL_SUBPATHS}`,
);

// 2. Load version metadata & legacy routes
const versions = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'data', 'openapi-versions.json'), 'utf8'),
).versions;
const legacy = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'data', 'api-legacy-routes.json'), 'utf8'),
).routes;

assert(versions.length === 7, `Expected 7 active OpenAPI versions, got ${versions.length}`);

const routeByPath = new Map();
const mappedByVersion = {};
for (const r of legacy) {
  assert(!routeByPath.has(r.path), `Duplicate path in api-legacy-routes.json: ${r.path}`);
  routeByPath.set(r.path, r);
  mappedByVersion[r.version] = (mappedByVersion[r.version] || 0) + 1;
}

const missingFromMapping = [...frozenPaths].filter((p) => !routeByPath.has(p));
const extraInMapping = [...routeByPath.keys()].filter((p) => !frozenPaths.has(p));
assert(
  missingFromMapping.length === 0,
  `Paths in frozen baseline missing from api-legacy-routes.json (${missingFromMapping.length}): ${missingFromMapping.slice(0, 5).join(', ')}`,
);
assert(
  extraInMapping.length === 0,
  `Extra paths in api-legacy-routes.json not in frozen baseline (${extraInMapping.length}): ${extraInMapping.slice(0, 5).join(', ')}`,
);

// 3. Independently verify all 7 OpenAPI specs in build/openapi/
const resolverByVersion = new Map();
const seenDigests = new Set();

for (const v of versions) {
  const exp = EXPECTED_SPECS[v.version];
  assert(Boolean(exp), `Unexpected version in openapi-versions.json: ${v.version}`);
  if (!exp) continue;

  assert(
    mappedByVersion[v.version] === exp.subpaths && frozenByVersion[v.version] === exp.subpaths,
    `Per-version subpath count mismatch for v${v.version}: mapped=${mappedByVersion[v.version]} frozen=${frozenByVersion[v.version]} expected=${exp.subpaths}`,
  );

  const builtSpecPath = path.join(BUILD_DIR, v.specUrl.replace(/^\//, ''));
  const staticSpecPath = path.join(REPO_ROOT, 'static', v.specUrl.replace(/^\//, ''));
  assert(fs.existsSync(builtSpecPath), `Missing built OpenAPI spec: ${builtSpecPath}`);
  assert(fs.existsSync(staticSpecPath), `Missing static OpenAPI spec: ${staticSpecPath}`);
  if (!fs.existsSync(builtSpecPath)) continue;

  const digest = sha256File(builtSpecPath);
  const staticDigest = sha256File(staticSpecPath);
  assert(digest === staticDigest, `Built spec differs from static spec for v${v.version}`);
  assert(digest === v.sha256, `openapi-versions.json sha256 mismatch for v${v.version}`);
  assert(!seenDigests.has(digest), `Duplicate OpenAPI SHA-256 detected on v${v.version}: ${digest}`);
  seenDigests.add(digest);
  if (exp.sha256) {
    assert(digest === exp.sha256, `Pinned SHA-256 mismatch for v${v.version}: got=${digest} want=${exp.sha256}`);
  }

  const spec = JSON.parse(fs.readFileSync(builtSpecPath, 'utf8'));
  const resolver = buildIndependentSpecResolver(spec);
  assert(
    resolver.opMap.size === exp.ops,
    `Operation count mismatch for v${v.version}: got=${resolver.opMap.size}, expected=${exp.ops}`,
  );
  if (exp.schemas !== undefined) {
    assert(
      resolver.schemaCount === exp.schemas,
      `Schema count mismatch for v${v.version}: got=${resolver.schemaCount}, expected=${exp.schemas}`,
    );
  }
  assert(
    v.operationCount === resolver.opMap.size && v.modelCount === resolver.schemaCount,
    `openapi-versions.json counts stale for v${v.version}`,
  );

  const hasNewCdr =
    resolver.opMap.has('POST /dataflow/analytics/calls/cdrs') &&
    resolver.opMap.has('POST /dataflow/analytics/calls/user/cdrs');
  if (v.version === '22.9') {
    assert(!hasNewCdr, 'v22.9 spec must NOT include v22.9.2-only CDR POST endpoints');
  } else if (v.version === '22.9.2') {
    assert(hasNewCdr, 'v22.9.2 spec MUST include both v22.9.2 CDR POST endpoints');
  }

  resolverByVersion.set(v.version, resolver);
}

// 4. Verify all 7 Scalar root HTMLs AND their initial SSR `<title>`
let rootOk = 0;
let rootTitleOk = 0;
for (const v of versions) {
  const f = path.join(BUILD_DIR, `${v.route.replace(/^\//, '')}.html`);
  if (!fs.existsSync(f)) {
    failures.push(`Missing Scalar root HTML: ${v.route}`);
    continue;
  }
  rootOk++;
  const html = fs.readFileSync(f, 'utf8');
  const expectedTitle = `${v.title} | PortSIP Documentation`;
  if (html.includes(`>${expectedTitle}</title>`)) {
    rootTitleOk++;
  } else {
    failures.push(`Scalar root SSR <title> missing version "${expectedTitle}" in ${v.route}.html`);
  }
}

// 5. Independently verify ALL 1,096 legacy routes' semantic scalarHash + method/path + SSR HTML!
let legacyOk = 0;
let semanticOk = 0;
let opVerified = 0;
const seenVersionHash = new Set();
const seenOpKeys = new Set();

for (const r of legacy) {
  const resolver = resolverByVersion.get(r.version);
  const derived = resolver?.resolveLegacyPath(r.version, r.path);
  assert(Boolean(derived), `Independent spec resolver could not derive target for ${r.path}`);

  if (derived) {
    assert(r.kind === derived.kind, `Kind mismatch on ${r.path}: mapping=${r.kind} derived=${derived.kind}`);
    assert(
      r.scalarHash === derived.scalarHash,
      `SEMANTIC scalarHash mismatch on ${r.path}: mapping="${r.scalarHash}" derived="${derived.scalarHash}"`,
    );
    if (derived.kind === 'operation') {
      assert(
        r.method === derived.method && r.apiPath === derived.apiPath && r.tagName === derived.tagName,
        `Operation identity mismatch on ${r.path}: mapping=${r.method} ${r.apiPath} (${r.tagName}) vs derived=${derived.method} ${derived.apiPath} (${derived.tagName})`,
      );
      const opKey = `${r.version}|${derived.method}|${derived.apiPath}`;
      assert(!seenOpKeys.has(opKey), `Duplicate operation binding: ${opKey}`);
      seenOpKeys.add(opKey);
      opVerified++;
    }
  }

  const vhKey = `${r.version}|${r.scalarHash}`;
  assert(!seenVersionHash.has(vhKey), `Duplicate (version, scalarHash) binding: ${vhKey} on ${r.path}`);
  seenVersionHash.add(vhKey);

  const f = path.join(BUILD_DIR, `${r.path.replace(/^\//, '')}.html`);
  if (!fs.existsSync(f)) {
    failures.push(`Missing legacy API HTML: ${r.path}`);
    continue;
  }
  legacyOk++;
  const html = fs.readFileSync(f, 'utf8');
  const expectedHash = derived ? derived.scalarHash : r.scalarHash;
  const htmlHasTarget =
    html.includes(`data-api-target="${expectedHash}"`) &&
    html.includes(`data-api-version="${r.version}"`) &&
    html.includes(`data-api-kind="${r.kind}"`);
  const htmlHasOpLabel =
    derived?.kind !== 'operation' || html.includes(`${derived.method} ${derived.apiPath}`);

  if (htmlHasTarget && htmlHasOpLabel) {
    semanticOk++;
  } else {
    failures.push(
      `SSR HTML target mismatch on ${r.path}: expected data-api-target="${expectedHash}"${
        derived?.kind === 'operation' ? ` and "${derived.method} ${derived.apiPath}"` : ''
      }`,
    );
  }
}

assert(opVerified === 709, `Expected 709 verified operation bindings, got ${opVerified}`);

// 6. Independent golden operation fixtures (catches full-pair/same-tag swaps even if generator changed)
for (const g of GOLDEN_OPERATION_FIXTURES) {
  const r = routeByPath.get(g.path);
  assert(Boolean(r), `Golden fixture path missing from routes: ${g.path}`);
  if (!r) continue;
  assert(r.version === g.version, `Golden version mismatch on ${g.path}`);
  assert(
    r.scalarHash === g.scalarHash,
    `Golden scalarHash mismatch on ${g.path}: got="${r.scalarHash}" want="${g.scalarHash}"`,
  );
  if (g.method) {
    assert(r.method === g.method && r.apiPath === g.apiPath, `Golden op mismatch on ${g.path}`);
  }
  const f = path.join(BUILD_DIR, `${g.path.replace(/^\//, '')}.html`);
  if (fs.existsSync(f)) {
    const html = fs.readFileSync(f, 'utf8');
    assert(
      html.includes(`data-api-target="${g.scalarHash}"`),
      `Golden HTML target mismatch on ${g.path}: expected "${g.scalarHash}"`,
    );
  }
}

// 7. Self-hosted Scalar vendor bundle & 6 Pilot Gate docs
const vendorExists = fs.existsSync(path.join(BUILD_DIR, 'vendor', 'scalar-api-reference.js'));
assert(vendorExists, 'Missing self-hosted build/vendor/scalar-api-reference.js');

const pilotChecks = [
  {
    path: '/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management',
    h1: 'Managing Tenants',
  },
  {
    path: '/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management-1',
    h1: 'Password and Sign-In Security',
  },
  {
    path: '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history',
    h1: 'Call History',
  },
  {
    path: '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr',
    h1: 'CDR',
  },
  {
    path: '/development-portsip/call-control-api',
    h1: 'Call Control APIs',
  },
  {
    path: '/portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-im-service',
    h1: 'Install IM Service',
  },
];

const pilotResults = [];
for (const c of pilotChecks) {
  const f = path.join(BUILD_DIR, `${c.path.replace(/^\//, '')}.html`);
  const exists = fs.existsSync(f);
  const html = exists ? fs.readFileSync(f, 'utf8') : '';
  const hasH1 = html.includes(`>${c.h1}</h1>`) || html.includes(`${c.h1}</h1>`);
  const hasGitbookLeak =
    html.includes('.gitbook/assets') ||
    html.includes('~gitbook/image') ||
    html.includes('&lt;mark') ||
    html.includes('{% hint') ||
    html.includes('{% tabs');
  const hasBearerEscapeBug = html.includes('Bearer &amp;lt;token&amp;gt;');

  assert(exists, `Missing pilot doc HTML: ${c.path}`);
  assert(hasH1, `Pilot doc H1 mismatch on ${c.path}: expected "${c.h1}"`);
  assert(!hasGitbookLeak, `Raw GitBook syntax leak detected on ${c.path}`);
  assert(!hasBearerEscapeBug, `Escaped Bearer <token> bug detected on ${c.path}`);

  pilotResults.push({ path: c.path, exists, hasH1, hasGitbookLeak, hasBearerEscapeBug });
}

const summary = {
  frozenBaselineTotal: frozenPaths.size,
  scalarRoots: `${rootOk}/7`,
  scalarRootSsrTitles: `${rootTitleOk}/7`,
  distinctOpenApiDigests: `${seenDigests.size}/7`,
  legacyHtmlFiles: `${legacyOk}/${EXPECTED_TOTAL_SUBPATHS}`,
  semanticScalarHashAndHtmlOk: `${semanticOk}/${EXPECTED_TOTAL_SUBPATHS}`,
  verifiedOperationsAgainstSpecs: `${opVerified}/709`,
  goldenFixturesChecked: GOLDEN_OPERATION_FIXTURES.length,
  vendorBundlePresent: vendorExists,
  pilotResults,
  failureCount: failures.length,
  failures: failures.slice(0, 20),
};

console.log(JSON.stringify(summary, null, 2));

if (failures.length > 0) {
  console.error(`\nPHASE 2 STATIC VERIFICATION FAILED (${failures.length} failure(s)).`);
  process.exitCode = 1;
} else {
  console.log('\nPHASE 2 STATIC VERIFICATION PASSED (0 failures).');
}
