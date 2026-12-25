# PortSIP Knowledge Base

[![Documentation CI](https://github.com/portsip/portsip-kb/actions/workflows/pr-check.yml/badge.svg?branch=main&event=push)](https://github.com/portsip/portsip-kb/actions/workflows/pr-check.yml)

The [PortSIP Knowledge Base](https://support.portsip.com/) serves the latest approved release. Its migration baseline covers 405 guides, a homepage, seven self-hosted Scalar API references and 1,096 compatible API deep links. Authors can add new articles directly in this repository.

## Preview locally

Use Git, Node.js 22 and npm. A fresh checkout contains the complete documentation and the self-hosted Scalar bundle.

```bash
git clone https://github.com/portsip/portsip-kb.git
cd portsip-kb
npm ci
npm start
```

Open [the local homepage](http://localhost:3000/). To test a deep link, try [Retrieve network configurations](http://localhost:3000/development-portsip/rest-apis/version-22.9.2/administrations/retrieve-network-configurations). Refresh the page and check that Scalar still selects the operation.

## Add a Markdown article

Create a file in the relevant section, for example `docs/portsip-communications-solution/tutorials/configure-call-alerts.md`. Use a short, hyphenated filename. A heading and body are enough.

```md
# Configure call alerts

Learn when a call alert is sent and who receives it.

## Before you begin

Sign in as a tenant administrator.
```

Open [the example preview URL](http://localhost:3000/portsip-communications-solution/tutorials/configure-call-alerts) after creating the file. The nearest existing sidebar category picks up the article. A new folder by itself does not create a new menu group. If there is no matching section, the article appears in PBX Guide. Search and the sitemap are generated during `npm run build`.

| Under `docs/` | Navigation |
| --- | --- |
| `portsip-communications-solution/portsip-pbx-administration-guide/` or `portsip-communications-solution/tutorials/` | PBX Guide |
| `portsip-communications-solution/faq/` | FAQ |
| `portsip-communications-solution/configuring-sip-trunks/` | SIP Trunks |
| `apps-guides/` | App Guides |
| `development-portsip/` | Developers |
| `v16.x-maintenance-mode/` or `pbx_v12/` | Previous versions |

Optional YAML frontmatter can set `title`, `sidebar_label`, `sidebar_position` (order among additions), or a unique `slug` such as `/portsip-communications-solution/tutorials/configure-call-alerts`. Keep existing URLs stable. Use `draft: true` to exclude a new article from production builds. The repository is public, so even drafts must contain only public information. Leave the migration manifest and generated files alone.

## Publish to support.portsip.com

1. Preview the change with `npm start`. In GitHub Desktop select `portsip-kb`, check the changed files and commit to `main`. Click **Push origin**. A merged pull request starts the same process.
2. Open [Deploy verified documentation](https://github.com/portsip/portsip-kb/actions/workflows/deploy-prod.yml) for the latest commit. Verification and packaging start automatically. The separate **Documentation CI** run has no deployment button.
3. When verification succeeds, the designated reviewer selects **Review deployments → production → Approve and deploy**. The job checks the commit and bundle, publishes the approved build and verifies the live release.
4. Check the article and [release metadata](https://support.portsip.com/release-meta.json). If a newer commit has arrived, reject the older waiting deployment and approve the newest successful build. A superseded revision cannot pass the main-branch checks.

## Where to work

| Path | Purpose |
| --- | --- |
| [docs](docs/) and [sidebars.ts](sidebars.ts) | Guides, stable slugs and navigation |
| [src/pages](src/pages/) and [src/css](src/css/) | Homepage and theme |
| [OpenAPI versions](data/openapi-versions.json) and [specifications](static/openapi/) | Seven versioned specifications. v22.9 has 707 operations and v22.9.2 has 709. |
| [Legacy routes](data/api-legacy-routes.json) and [compatibility plugin](plugins/portsip-api-compat-routes/) | Direct navigation for 1,096 active API URLs |
| [Frozen URL inventory](audit/portsip-url-audit.json) | Migration acceptance baseline. Keep it independent of generated output. |

## Migration and future edits

The [URL manifest](data/url-manifest.json) records the frozen GitBook source, canonical path, document file and sidebar parent. Edit the Markdown files directly for normal maintenance. Running the bulk importer again replaces the imported text, so use it only in a clean, separate checkout with the reviewed source snapshot. The application and CI have no runtime dependency on that snapshot.

For an offline import check, point `PORTSIP_GITBOOK_ROOT` at the original checkout and `PORTSIP_MEDIA_CACHE` at the 11 reviewed images in [the remote asset manifest](data/remote-images.json). Run `node scripts/audit-migration.mjs` and `node scripts/prepare-guides.mjs`. Only the latter's explicit `--write` option generates pages and assets. The media policy uses source digests and region coordinates. Review new screenshots and examples for credentials and private data before making them public.

## Validation and release

[Documentation CI](.github/workflows/pr-check.yml) runs on pull requests to `main`, pushes to `main` and manual checks. Ubuntu runs the publication checks, TypeScript, all 36 transaction scenarios, the production build, static and negative tests, Chromium navigation tests and a local package integrity check. Direct CI runs also test activation and rollback in a network-isolated [Debian 13 container](tests/debian13/run.sh) using Nginx, TLS and SSH. See [CONTRIBUTING.md](CONTRIBUTING.md) to reproduce the checks.

The [release workflow](.github/workflows/deploy-prod.yml) uses the protected environment selected for the repository. See the [Debian 13 runbook](deploy/DEBIAN13_SETUP.md) for the restricted uploader, release switches and rollback steps.
