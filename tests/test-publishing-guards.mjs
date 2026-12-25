// Regression checks for the release boundary and previously exposed examples.
// These checks complement manual review of new screenshots and specification examples.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { transformGitbookMarkdown } from '../scripts/lib/gitbook-transform.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const pinned = read('scripts/verify-staging.py').match(/^SCRIPT_SHA = "([a-f0-9]{64})"$/m)?.[1];
const script = fs.readFileSync(path.join(root, 'deploy/sync-portsip-kb.sh'));
assert.equal(createHash('sha256').update(script).digest('hex'), pinned,
  'Review the deploy script and update the matching verifier pin before release');
const ciText = read('.github/workflows/pr-check.yml');
const ci = yaml.load(ciText);
const release = yaml.load(read('.github/workflows/deploy-prod.yml'));
assert.deepEqual(ci.on.push.branches, ['main']);
assert.deepEqual(ci.on.pull_request.branches, ['main']);
assert.deepEqual(ci.permissions, { contents: 'read' });
assert.doesNotMatch(ciText, /\bsecrets[.[]|^\s*(?:environment|secrets):/im);
assert.equal(ci.jobs['build-check'].steps.find(step => step.uses?.startsWith('actions/checkout@')).with['persist-credentials'], false);
assert.deepEqual(Object.keys(release.on).sort(), ['push', 'workflow_dispatch']);
assert.deepEqual(release.on.push, { branches: ['main'] });
assert.equal(release.on.workflow_dispatch.inputs.confirm.default, false);
assert.deepEqual(release.permissions, { contents: 'read' });
assert.deepEqual(Object.keys(release.jobs).sort(), ['deploy', 'verify']);
const { verify, deploy } = release.jobs;
assert.deepEqual(deploy.concurrency, { group: 'portsip-kb-deploy', 'cancel-in-progress': false });
assert.equal(verify.uses, './.github/workflows/pr-check.yml');
assert.equal(verify.secrets, undefined);
assert.equal(deploy.needs, 'verify');
assert.equal(verify.with.release_target, "${{ vars.PORTSIP_DEPLOY_TARGET == 'production' && 'production' || 'staging' }}");
const build = ci.jobs['build-check'];
assert.equal(build.outputs.release_target, '${{ inputs.release_target }}');
assert.equal(ci.on.workflow_call.outputs.release_target.value, '${{ jobs.build-check.outputs.release_target }}');
assert.equal(ci.on.workflow_call.inputs.release_target.default, '');
assert.equal(deploy.environment, '${{ needs.verify.outputs.release_target }}');
assert.equal(build.env.SITE_URL, "${{ inputs.release_target == 'production' && 'https://support.portsip.com' || 'https://docs.portsip.com' }}");
assert.equal(deploy.env.SITE_URL, build.env.SITE_URL.replace('inputs.', 'needs.verify.outputs.'));
assert.ok(deploy.steps.every(step => !step.env?.SITE_URL), 'Keep the same origin throughout deployment');
assert.equal(deploy.if.trim().replace(/\s+/g,' '),
  "needs.verify.result == 'success' && needs.verify.outputs.release_id != '' && " +
  "(needs.verify.outputs.release_target == 'production' || needs.verify.outputs.release_target == 'staging') && " +
  "vars.PORTSIP_DEPLOY_ENABLED == 'true' && vars.PORTSIP_DEPLOY_TARGET == needs.verify.outputs.release_target");
const gate = verify.if.trim().replace(/\s+/g,' ');
assert.equal(gate, "github.ref == 'refs/heads/main' && vars.PORTSIP_DEPLOY_ENABLED == 'true' && " +
  "(vars.PORTSIP_DEPLOY_TARGET == 'production' || vars.PORTSIP_DEPLOY_TARGET == 'staging') && " +
  "((github.event_name == 'push' && !github.event.deleted) || " +
  "(github.event_name == 'workflow_dispatch' && inputs.confirm == true && vars.PORTSIP_DEPLOY_TARGET == inputs.target))");
const upload = ci.jobs['build-check'].steps.find(step => step.uses?.startsWith('actions/upload-artifact@'));
assert.equal(upload.if.trim().replace(/\s+/g,' '), "github.ref == 'refs/heads/main' && " +
  "(github.event_name == 'push' || github.event_name == 'workflow_dispatch') && " +
  "(inputs.release_target == 'production' || inputs.release_target == 'staging')");
assert.equal(upload.with.name, 'bundle-${{ steps.meta.outputs.release_id }}');
assert.equal(deploy.steps.find(step => step.uses?.startsWith('actions/download-artifact@')).with.name,
  'bundle-${{ needs.verify.outputs.release_id }}');
assert.match(deploy.steps[0].run, /commits\/main/);
assert.match(deploy.steps.find(step=>step.run?.includes('"activate ')).run, /commits\/main.*GITHUB_SHA/);
assert.ok(build.steps.some(step=>step.run?.includes('node tests/test-articles.mjs')));
const probe = deploy.steps.find(step => step.env?.PRE_DNS);
assert.equal(probe.env.PRE_DNS, '${{ vars.PORTSIP_PRE_DNS }}');
assert.equal(probe.env.ORIGIN_IP, '${{ secrets.DEPLOY_HOST }}');
assert.match(probe.run, /test "\$SITE_URL" = https:\/\/support\.portsip\.com/);
assert.match(probe.run, /--resolve "support\.portsip\.com:443:\$ORIGIN_IP"/);
assert.match(probe.run, /test "\$code" = 200/);
assert.match(probe.run, /\.commit == env\.GITHUB_SHA and \.siteUrl == env\.SITE_URL/);
assert.match(probe.run, /x-portsip-release: \$RELEASE_ID/i);
assert.doesNotMatch(probe.run, /--insecure|--location|\s-[a-zA-Z]*[kL]/);
assert.doesNotMatch(deploy.steps.map(s => s.run).join('\n'), /ssh-keyscan|StrictHostKeyChecking=no|--delete/);
const drill = ci.jobs['build-check'].steps.find(step => step.run?.includes('bash tests/debian13/run.sh'));
assert.equal(drill?.if, '${{ !inputs.release_target }}');
const runner = read('tests/debian13/run.sh');
assert.match(runner, /--network none --add-host docs\.portsip\.com:127\.0\.0\.1/);
assert.doesNotMatch(runner, /--privileged|--network[= ]host|--publish|docker\.sock/);
console.log('PASS: isolated checks, main push packaging, protected target and revision checks');

const blockedImages = new Set([
  '7c5a82ac8c8430ab61a17375a297e338024b059bbcf3bfc108764fc0409f4a3f',
  'f62bde73be0667b98655bc70d3794e777bf0c99c40dc49fc9fe95ecb33a549df',
  '3322b34667fb166a414e998f60cce3b54a574aa00b7071d31b28d126bb9be00d',
]);
const unsafe = /(?:-----BEGIN (?:\w+ )*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{20,}|(?:^|\s)-t\s+["']?[a-zA-Z0-9+/_=-]{24,}|[?&](?:access_token|token|api_key)=[a-zA-Z0-9+/_=-]{24,}|"(?:(?:access|refresh)_token|password)"\s*:\s*"[a-zA-Z0-9+/_=-]{28,}")/im;
const oldImage = /(?:im_server_update_address(?:_new_token)?|cdr-3)\.png/i;
const fixture = 'z'.repeat(48);
assert.ok(unsafe.test(`-t ${fixture}`));
assert.ok(unsafe.test(`{"access_token":"${fixture}"}`));
for (const dir of ['docs', 'static/img', 'audit']) {
  for (const rel of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    const file = path.join(dir, rel);
    const abs = path.join(root, file);
    if (!fs.statSync(abs).isFile()) continue;
    assert.ok(!oldImage.test(file), `Restricted image in ${file}`);
    if (dir === 'static/img') {
      const digest = createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
      assert.ok(!blockedImages.has(digest), `Restricted image content in ${file}`);
    }
    if (/\.(mdx?|html|svg|json)$/i.test(file)) {
      const data = read(file);
      assert.ok(!unsafe.test(data) && !oldImage.test(data), `Review public example in ${file}`);
    }
  }
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'portsip-public-'));
try {
  const legacy = path.join(temp, '.gitbook', 'assets');
  const images = path.join(temp, 'img');
  fs.mkdirSync(legacy, { recursive: true });
  const cases = [
    ['im_server_update_address_new_token.png', 'installation/generate-im-token.svg'],
    ['im_server_update_address.png', 'installation/verify-im-address.svg'],
    ['cdr-3.png', 'cdr/call-stages.svg'],
  ];
  for (const [oldName, newName] of cases) {
    fs.writeFileSync(path.join(legacy, oldName), 'fixture');
    const target = path.join(images, 'pbx-guide', newName);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(root, 'static/img/pbx-guide', newName), target);
    const result = transformGitbookMarkdown({
      rawContent: `-t ${fixture}\n\n<figure><img src=".gitbook/assets/${oldName}" alt=""></figure>`,
      sourceAbsPath: path.join(temp, 'install-im-service.md'),
      sourceRepoRoot: temp, staticImgDir: images,
      title: 'Install IM Service', slug: '/install-im-service',
    });
    assert.ok(!result.output.includes(fixture) && result.output.includes('IM_TOKEN'));
    assert.ok(result.output.includes(newName) && !oldImage.test(result.output));
    assert.equal(result.copiedImages.length, 0);
  }
  assert.ok(!fs.readdirSync(images, { recursive: true }).some(file => oldImage.test(file)));
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log('PASS: publication examples and synthetic re-import controls');
