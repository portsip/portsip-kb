# PortSIP Knowledge Base

[![Documentation CI](https://github.com/portsip/portsip-kb/actions/workflows/pr-check.yml/badge.svg?branch=main&event=push)](https://github.com/portsip/portsip-kb/actions/workflows/pr-check.yml)

This Docusaurus 3 site includes 405 guides, a homepage, seven self-hosted Scalar API references and 1,096 compatible API deep links. The [staging site](https://docs.portsip.com/) serves the most recent approved release. The legacy support domain remains separate.

## Preview locally

Use Git, Node.js 22 and npm. A fresh checkout contains the complete documentation and the self-hosted Scalar bundle.

```bash
git clone https://github.com/portsip/portsip-kb.git
cd portsip-kb
npm ci
npm start
```

Open [the local homepage](http://localhost:3000/). To test a deep link, try [Retrieve network configurations](http://localhost:3000/development-portsip/rest-apis/version-22.9.2/administrations/retrieve-network-configurations). Refresh the page and check that Scalar still selects the operation.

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

When enabled for staging, the [release workflow](.github/workflows/deploy-prod.yml) verifies pushes to `main` and deploys the verified bundle to [docs.portsip.com](https://docs.portsip.com/) subject to environment protection rules. Only manual releases can target production. See the [Debian 13 runbook](deploy/DEBIAN13_SETUP.md) for the restricted uploader, release switches and rollback steps.
