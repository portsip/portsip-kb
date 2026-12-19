#!/usr/bin/env node
/**
 * Deterministically maps ALL 1,096 active legacy REST API subpaths in
 * audit/portsip-url-audit.json against the 7 official OpenAPI 3.1.0 specs in
 * static/openapi/v22.*.json.
 *
 * Outputs:
 *   - data/openapi-versions.json (version metadata & SHA-256 inventory)
 *   - data/api-legacy-routes.json (1,096 verified legacy route records)
 *
 * Exits non-zero if ANY single legacy subpath cannot be verified against its spec.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const AUDIT_PATH = path.join(REPO_ROOT, 'audit', 'portsip-url-audit.json');
const OPENAPI_DIR = path.join(REPO_ROOT, 'static', 'openapi');
const DATA_DIR = path.join(REPO_ROOT, 'data');

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];

/** GitBook-style slugify (strips apostrophes without hyphen, matches GitBook URLs 1:1) */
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

/** Plain lowercase slug without camelCase splitting (matches Scalar's github-slugger default) */
function scalarSlug(str) {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

/** GitBook heading/operation slug variant (strips apostrophes, no camelCase split) */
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
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function extractDescriptionHeadings(markdown) {
  const headings = [];
  const seen = new Map();
  for (const line of String(markdown || '').split(/\r?\n/)) {
    const m = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const level = m[1].length;
    const text = m[2].replace(/:\s*$/, '').trim();
    const baseScalar = scalarSlug(text);
    const count = seen.get(baseScalar) || 0;
    seen.set(baseScalar, count + 1);
    const scalarId = count === 0 ? baseScalar : `${baseScalar}-${count}`;
    headings.push({
      level,
      text,
      simpleSlug: simpleSlug(text),
      gitbookSlug: gitbookSlug(text),
      scalarSlug: scalarId,
    });
  }
  return headings;
}

function indexSpec(version) {
  const specFile = path.join(OPENAPI_DIR, `v${version}.json`);
  if (!fs.existsSync(specFile)) {
    throw new Error(`Missing OpenAPI spec file: ${specFile}`);
  }
  const raw = fs.readFileSync(specFile, 'utf8');
  const spec = JSON.parse(raw);
  const sha256 = sha256File(specFile);

  // 1. Index description headings (for /get-started and /get-started/* guides)
  const headings = extractDescriptionHeadings(spec.info?.description || '');
  const headingBySlug = new Map();
  for (const h of headings) {
    if (!headingBySlug.has(h.simpleSlug)) headingBySlug.set(h.simpleSlug, h);
    if (!headingBySlug.has(h.gitbookSlug)) headingBySlug.set(h.gitbookSlug, h);
    if (!headingBySlug.has(h.scalarSlug)) headingBySlug.set(h.scalarSlug, h);
  }

  // 2. Collect all declared + operation-referenced tags
  const tagMap = new Map(); // canonical tag.name -> tag info
  const tagBySlug = new Map(); // slug variant -> canonical tag.name

  const registerTag = (name, displayName = '') => {
    if (!name) return;
    if (!tagMap.has(name)) {
      tagMap.set(name, {
        name,
        displayName: displayName || name,
        scalarTagSlug: scalarSlug(name),
      });
    } else if (displayName && tagMap.get(name).displayName === name) {
      tagMap.get(name).displayName = displayName;
    }
    const info = tagMap.get(name);
    for (const candidate of [
      simpleSlug(name),
      gitbookSlug(name),
      scalarSlug(name),
      simpleSlug(info.displayName),
      gitbookSlug(info.displayName),
      scalarSlug(info.displayName),
    ]) {
      if (candidate && !tagBySlug.has(candidate)) {
        tagBySlug.set(candidate, name);
      }
    }
  };

  for (const t of spec.tags || []) {
    registerTag(t.name, t['x-displayName'] || '');
  }

  // 3. Index all operations grouped by tag
  const operations = [];
  const opsByTag = new Map(); // canonical tag name -> op[]

  for (const [apiPath, pathItem] of Object.entries(spec.paths || {})) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    for (const method of HTTP_METHODS) {
      const op = pathItem[method];
      if (!op || typeof op !== 'object') continue;
      const opTags = Array.isArray(op.tags) && op.tags.length > 0 ? op.tags : ['default'];
      const primaryTag = opTags[0];
      registerTag(primaryTag);

      const summary = String(op.summary || `${method.toUpperCase()} ${apiPath}`).trim();
      const rec = {
        method: method.toUpperCase(),
        apiPath,
        summary,
        operationId: op.operationId || '',
        tagName: primaryTag,
        tagDisplayName: tagMap.get(primaryTag)?.displayName || primaryTag,
        summarySimpleSlug: simpleSlug(summary),
        summaryGitbookSlug: gitbookSlug(summary),
        opIdSimpleSlug: simpleSlug(op.operationId || ''),
        scalarTagSlug: scalarSlug(primaryTag),
      };
      operations.push(rec);
      for (const tg of opTags) {
        registerTag(tg);
        if (!opsByTag.has(tg)) opsByTag.set(tg, []);
        opsByTag.get(tg).push(rec);
      }
    }
  }

  // Build disambiguated slug map within each tag (handles GitBook's -1, -2 duplicate summary suffixes!)
  const opLookupByTag = new Map(); // canonical tag -> Map<slug, op>
  for (const [tg, list] of opsByTag.entries()) {
    const slugMap = new Map();
    const counts = new Map();
    for (const op of list) {
      const base = op.summarySimpleSlug;
      const n = counts.get(base) || 0;
      counts.set(base, n + 1);
      const disambiguated = n === 0 ? base : `${base}-${n}`;
      if (!slugMap.has(disambiguated)) slugMap.set(disambiguated, op);
      if (n === 0 && !slugMap.has(op.summaryGitbookSlug)) {
        slugMap.set(op.summaryGitbookSlug, op);
      }
    }
    opLookupByTag.set(tg, slugMap);
  }

  return {
    version,
    specFile: `/openapi/v${version}.json`,
    sha256,
    sizeBytes: fs.statSync(specFile).size,
    openapiVersion: spec.openapi || '',
    infoVersion: spec.info?.version || '',
    infoTitle: spec.info?.title || 'PortSIP PBX Rest API',
    operationCount: operations.length,
    tagCount: tagMap.size,
    modelCount: Object.keys(spec.components?.schemas || {}).length,
    headingBySlug,
    tagMap,
    tagBySlug,
    opLookupByTag,
    opsByTag,
  };
}

function main() {
  const audit = JSON.parse(fs.readFileSync(AUDIT_PATH, 'utf8'));
  const versionsOrder = ['22.9.2', '22.9', '22.8', '22.6', '22.5', '22.3', '22.2'];

  const versionMeta = [];
  const routes = [];
  const unmatched = [];
  const kindCounts = { guide: 0, tag: 0, operation: 0, 'model-index': 0 };

  const VERSION_SOURCES = {
    '22.9.2': { sourceKind: 'team-original', sourceRef: 'portsip-pbx-rest-api-v22.9.2.json' },
    '22.9': {
      sourceKind: 'gitbook-pilot-snapshot',
      sourceRef: 'https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/version22-9.json',
    },
    '22.8': { sourceKind: 'team-original', sourceRef: 'portsip-pbx-rest-api-v22.8.json' },
    '22.6': { sourceKind: 'team-original', sourceRef: 'portsip-pbx-rest-api-v22.6.json' },
    '22.5': { sourceKind: 'team-original', sourceRef: 'portsip-pbx-rest-api-v22.5.json' },
    '22.3': { sourceKind: 'team-original', sourceRef: 'portsip-pbx-rest-api-v22.3.json' },
    '22.2': { sourceKind: 'team-original', sourceRef: 'portsip-pbx-rest-api-v22.2.json' },
  };

  for (const v of versionsOrder) {
    const idx = indexSpec(v);
    const subpaths = audit.activeApiSubpaths[v] || [];
    const prefix = `/development-portsip/rest-apis/version-${v}/`;
    const srcMeta = VERSION_SOURCES[v] || { sourceKind: 'unknown', sourceRef: '' };

    versionMeta.push({
      version: v,
      pluginId: `api-v${v.replace(/\./g, '-')}`,
      route: `/development-portsip/rest-apis/version-${v}`,
      specUrl: idx.specFile,
      sourceKind: srcMeta.sourceKind,
      sourceRef: srcMeta.sourceRef,
      sha256: idx.sha256,
      sizeBytes: idx.sizeBytes,
      openapiVersion: idx.openapiVersion,
      infoVersion: idx.infoVersion,
      title: `PortSIP PBX REST API v${v}`,
      operationCount: idx.operationCount,
      tagCount: idx.tagCount,
      modelCount: idx.modelCount,
      legacySubpathCount: subpaths.length,
    });

    for (const fullPath of subpaths) {
      if (!fullPath.startsWith(prefix)) {
        unmatched.push({ version: v, path: fullPath, reason: 'unexpected prefix' });
        continue;
      }
      const rest = fullPath.slice(prefix.length);
      const segs = rest.split('/');

      // 1. /models -> model-index
      if (segs.length === 1 && segs[0] === 'models') {
        kindCounts['model-index']++;
        routes.push({
          path: fullPath,
          version: v,
          kind: 'model-index',
          title: `Models — REST API v${v}`,
          scalarHash: 'models',
        });
        continue;
      }

      // 2. /get-started and /get-started/<section> -> guide
      if (segs[0] === 'get-started') {
        const key = segs.length === 1 ? 'get-started' : segs[1];
        const heading = idx.headingBySlug.get(key);
        if (!heading) {
          unmatched.push({ version: v, path: fullPath, reason: `guide heading not found: ${key}` });
          continue;
        }
        kindCounts.guide++;
        routes.push({
          path: fullPath,
          version: v,
          kind: 'guide',
          title: `${heading.text} — REST API v${v}`,
          headingText: heading.text,
          scalarHash: `description/${heading.scalarSlug}`,
        });
        continue;
      }

      // 3. Depth 1 -> tag
      const tagName = idx.tagBySlug.get(segs[0]);
      if (!tagName) {
        unmatched.push({ version: v, path: fullPath, reason: `tag not found: ${segs[0]}` });
        continue;
      }
      const tagInfo = idx.tagMap.get(tagName);

      if (segs.length === 1) {
        kindCounts.tag++;
        routes.push({
          path: fullPath,
          version: v,
          kind: 'tag',
          title: `${tagInfo.displayName} — REST API v${v}`,
          tagName: tagInfo.name,
          tagDisplayName: tagInfo.displayName,
          scalarHash: `tag/${tagInfo.scalarTagSlug}`,
        });
        continue;
      }

      // 4. Depth 2 -> operation (verified by method + apiPath in spec)
      if (segs.length === 2) {
        const opSlug = segs[1];
        const tagOpsMap = idx.opLookupByTag.get(tagName);
        let matchedOp = tagOpsMap?.get(opSlug);

        // Fallback matching within the SAME tag for punctuation / camelCase / suffix variants
        if (!matchedOp) {
          const candidates = idx.opsByTag.get(tagName) || [];
          matchedOp = candidates.find(
            (op) =>
              op.summaryGitbookSlug === opSlug ||
              op.summarySimpleSlug === opSlug ||
              op.opIdSimpleSlug === opSlug,
          );
        }

        if (!matchedOp) {
          unmatched.push({
            version: v,
            path: fullPath,
            reason: `operation not found in tag "${tagName}" for slug "${opSlug}"`,
          });
          continue;
        }

        kindCounts.operation++;
        routes.push({
          path: fullPath,
          version: v,
          kind: 'operation',
          title: `${matchedOp.summary} — REST API v${v}`,
          tagName: tagInfo.name,
          tagDisplayName: tagInfo.displayName,
          method: matchedOp.method,
          apiPath: matchedOp.apiPath,
          operationSummary: matchedOp.summary,
          scalarHash: `tag/${tagInfo.scalarTagSlug}/${matchedOp.method}${matchedOp.apiPath}`,
        });
        continue;
      }

      unmatched.push({ version: v, path: fullPath, reason: `unsupported depth ${segs.length}` });
    }
  }

  console.log('=== API Legacy Route Generation Summary ===');
  console.log('Total matched :', routes.length);
  console.log('Kind counts   :', kindCounts);
  console.log('Total unmatched:', unmatched.length);

  // Verify 1-to-1 uniqueness for all operation routes within each version
  const seenOps = new Map();
  const dupOps = [];
  for (const r of routes) {
    if (r.kind !== 'operation') continue;
    const key = `${r.version}|${r.method}|${r.apiPath}`;
    if (seenOps.has(key)) {
      dupOps.push({ key, first: seenOps.get(key), second: r.path });
    } else {
      seenOps.set(key, r.path);
    }
  }
  console.log('Duplicate op bindings:', dupOps.length);
  if (dupOps.length > 0) {
    console.error('Duplicate operation bindings detected:', dupOps.slice(0, 10));
    process.exit(1);
  }
  if (unmatched.length > 0) {
    console.error('\nUnmatched samples (first 30):');
    for (const u of unmatched.slice(0, 30)) {
      console.error(`  [${u.version}] ${u.path} => ${u.reason}`);
    }
    process.exit(1);
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(DATA_DIR, 'openapi-versions.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), versions: versionMeta }, null, 2) + '\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(DATA_DIR, 'api-legacy-routes.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalRoutes: routes.length,
        kindCounts,
        routes,
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  console.log('Wrote data/openapi-versions.json and data/api-legacy-routes.json successfully.');
}

main();
