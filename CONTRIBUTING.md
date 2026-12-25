# Contributing to PortSIP documentation

Start with the [local preview](DEVELOPMENT.md#preview-locally) and [Markdown article instructions](DEVELOPMENT.md#add-a-markdown-article). Contributors can open a pull request with the URLs changed and checks run. Maintainers can push directly to `main`. Use synthetic data in examples and attach only sanitized screenshots.

## Writing and migration

- Keep the existing `slug` and sidebar IDs. The homepage owns `/`. The seven version roots belong to Scalar. Use `.md` for Markdown and `.mdx` for React components such as tabs.
- Quote titles containing a colon. Generated frontmatter uses `js-yaml`. Keep the strict link, anchor and duplicate-route checks enabled.
- Put local figures in `static/img/<section>/` with descriptive alt text. Review screenshots, URLs, JSON, code blocks and query strings for credentials and customer data. Never include real tokens, private keys, or identifiable call details.
- Keep the frozen URL inventory and the versioned OpenAPI inputs separate from generated mappings. Preserve the distinction between v22.9 and v22.9.2. Include independent test expectations for new mapping rules.
- Ordinary writing needs no GitBook checkout. Maintainers regenerating the six pilot pages can set `PORTSIP_GITBOOK_ROOT` to a read-only checkout and run `node scripts/migrate-pilot.mjs`. This overwrites pilot pages. Review the diff, including the public diagrams substituted by the converter.

## Reproduce CI

Use Node.js 22, npm, Bash, Python 3 and Chrome or Chromium. Start with a clean checkout and run the following from the repository root.

```bash
npm ci
node tests/test-publishing-guards.mjs
node tests/test-articles.mjs
npm run typecheck
bash tests/test-sync-portsip-kb.sh
npm run build
node scripts/verify-phase2.mjs
node scripts/verify-migration.mjs
node tests/test-verify-phase2-negatives.mjs
npm run serve -- --host 127.0.0.1 --port 3088 --no-open
```

Keep the preview running. In a second Bash terminal, run the browser suite.

```bash
E2E_BASE_URL=http://127.0.0.1:3088 node scripts/e2e-phase2-browser.mjs
```

Set `CHROME_PATH` if auto-detection fails. On Windows, Git Bash may need `export MSYS=winsymlinks:lnk` for the transaction tests. Linux CI requires real symlink and FIFO rejection in T18c and T18d. A Windows skip cannot satisfy that gate.

Direct CI also rehearses the packaged build with real Nginx and SSH in a disposable Debian 13 container. See the [test scope and prerequisites](deploy/DEBIAN13_SETUP.md#isolated-rehearsal-and-its-limits). Never run the inner container setup script on a host.

## Release boundary

Pull requests and pushes run checks with read-only repository permissions. Keep deployment credentials in the protected GitHub environment. Each push to `main` starts a new build. Only the production reviewer can approve its release to [support.portsip.com](https://support.portsip.com/). Follow the [publication steps](DEVELOPMENT.md#publish-to-supportportsipcom).
