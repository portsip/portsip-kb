#!/usr/bin/env node
/**
 * Negative Self-Test Suite for scripts/verify-phase2.mjs
 * Runs in an isolated temporary copy (never mutates repo files!) and proves:
 *   N1: Swapping `scalarHash` between `administrations/list-users` (GET /admin/users)
 *       and `administrations/create-a-user` (POST /admin/users) in BOTH routes AND HTML
 *       causes verify-phase2.mjs to FAIL (non-zero exit code).
 *   N2: Removing `v22.2/models` from api-legacy-routes.json causes verify-phase2.mjs to FAIL.
 *   N3: Reverting a Scalar root HTML `<title>` to generic `PortSIP Documentation` causes FAIL.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const VERIFY_SCRIPT = path.join(REPO_ROOT, 'scripts', 'verify-phase2.mjs');

function runVerify(rootDir) {
  return spawnSync(process.execPath, [VERIFY_SCRIPT], {
    env: { ...process.env, PORTSIP_VERIFY_ROOT: rootDir },
    encoding: 'utf8',
  });
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portsip-verify-neg-'));
try {
  // Prepare lightweight isolated copy (symlinks/junctions for static & audit, real copies for data & mutated build files)
  fs.cpSync(path.join(REPO_ROOT, 'audit'), path.join(tmpDir, 'audit'), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, 'data'), path.join(tmpDir, 'data'), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, 'static', 'openapi'), path.join(tmpDir, 'static', 'openapi'), {
    recursive: true,
  });
  fs.cpSync(path.join(REPO_ROOT, 'build'), path.join(tmpDir, 'build'), { recursive: true });

  // Baseline sanity: unmutated copy MUST pass
  const base = runVerify(tmpDir);
  if (base.status !== 0) {
    throw new Error(`Baseline verify failed unexpectedly:\n${base.stdout}\n${base.stderr}`);
  }
  console.log('PASS N0: Unmutated isolated copy passes verify-phase2.mjs');

  // N1: Swap scalarHash between list-users (GET /admin/users) and create-a-user (POST /admin/users)
  const routesFile = path.join(tmpDir, 'data', 'api-legacy-routes.json');
  const origRoutesRaw = fs.readFileSync(routesFile, 'utf8');
  const routesData = JSON.parse(origRoutesRaw);
  const pList = '/development-portsip/rest-apis/version-22.9.2/administrations/list-users';
  const pCreate = '/development-portsip/rest-apis/version-22.9.2/administrations/create-a-user';
  const rList = routesData.routes.find((r) => r.path === pList);
  const rCreate = routesData.routes.find((r) => r.path === pCreate);
  if (!rList || !rCreate) throw new Error('Expected list-users / create-a-user routes');

  const listHtmlPath = path.join(tmpDir, 'build', `${pList.slice(1)}.html`);
  const createHtmlPath = path.join(tmpDir, 'build', `${pCreate.slice(1)}.html`);
  const origListHtml = fs.readFileSync(listHtmlPath, 'utf8');
  const origCreateHtml = fs.readFileSync(createHtmlPath, 'utf8');

  const tmpHash = rList.scalarHash;
  rList.scalarHash = rCreate.scalarHash;
  rCreate.scalarHash = tmpHash;
  fs.writeFileSync(routesFile, JSON.stringify(routesData, null, 2), 'utf8');
  fs.writeFileSync(
    listHtmlPath,
    origListHtml.replace(`data-api-target="${tmpHash}"`, `data-api-target="${rList.scalarHash}"`),
    'utf8',
  );
  fs.writeFileSync(
    createHtmlPath,
    origCreateHtml.replace(`data-api-target="${rList.scalarHash}"`, `data-api-target="${tmpHash}"`),
    'utf8',
  );

  const n1 = runVerify(tmpDir);
  if (n1.status === 0 || !n1.stdout.includes('SEMANTIC scalarHash mismatch')) {
    throw new Error(`FAIL N1: swapped GET/POST scalarHash was NOT caught!\n${n1.stdout}`);
  }
  console.log('PASS N1: Swapping GET/POST scalarHash (list-users <-> create-a-user) exits non-zero & reports semantic mismatch');

  // Restore N1 mutations
  fs.writeFileSync(routesFile, origRoutesRaw, 'utf8');
  fs.writeFileSync(listHtmlPath, origListHtml, 'utf8');
  fs.writeFileSync(createHtmlPath, origCreateHtml, 'utf8');

  // N2: Remove v22.2/models from api-legacy-routes.json
  const routesData2 = JSON.parse(origRoutesRaw);
  routesData2.routes = routesData2.routes.filter(
    (r) => r.path !== '/development-portsip/rest-apis/version-22.2/models',
  );
  fs.writeFileSync(routesFile, JSON.stringify(routesData2, null, 2), 'utf8');
  const n2 = runVerify(tmpDir);
  if (n2.status === 0 || !n2.stdout.includes('missing from api-legacy-routes.json')) {
    throw new Error(`FAIL N2: missing frozen route was NOT caught!\n${n2.stdout}`);
  }
  console.log('PASS N2: Removing v22.2/models exits non-zero & reports missing frozen path');
  fs.writeFileSync(routesFile, origRoutesRaw, 'utf8');

  // N3: Strip version from Scalar root SSR <title>
  const rootHtmlPath = path.join(tmpDir, 'build', 'development-portsip', 'rest-apis', 'version-22.9.html');
  const origRootHtml = fs.readFileSync(rootHtmlPath, 'utf8');
  fs.writeFileSync(
    rootHtmlPath,
    origRootHtml.replace(/<title[^>]*>[^<]*<\/title>/i, '<title>PortSIP Documentation</title>'),
    'utf8',
  );
  const n3 = runVerify(tmpDir);
  if (n3.status === 0 || !n3.stdout.includes('Scalar root SSR <title> missing version')) {
    throw new Error(`FAIL N3: generic root SSR <title> was NOT caught!\n${n3.stdout}`);
  }
  console.log('PASS N3: Generic Scalar root SSR <title> exits non-zero & reports missing version');

  console.log('ALL NEGATIVE ANTI-SWAP & GATE SELF-TESTS PASSED!');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
