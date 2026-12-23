# PortSIP Knowledge Base

[![Documentation CI](https://github.com/portsip/portsip-kb/actions/workflows/pr-check.yml/badge.svg?branch=main&event=push)](https://github.com/portsip/portsip-kb/actions/workflows/pr-check.yml)

This repository contains the Docusaurus 3 migration pilot for the PortSIP PBX documentation. It includes six migrated guides, navigation seed pages and seven versions of the REST API reference. The full guide collection and the live website are outside the current pilot.

## Preview locally

Use Git, Node.js 22 and npm. A fresh checkout contains the pilot content and the self-hosted Scalar bundle.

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

## Validation and release

[Documentation CI](.github/workflows/pr-check.yml) runs on pull requests to `main`, pushes to `main` and manual checks. Ubuntu runs the publication checks, TypeScript, all 36 transaction scenarios, the production build, static and negative tests, Chromium navigation tests and a local package integrity check. Direct CI runs also test activation and rollback in a network-isolated [Debian 13 container](tests/debian13/run.sh) using Nginx, TLS and SSH. See [CONTRIBUTING.md](CONTRIBUTING.md) to reproduce the checks.

**A push does not publish the website.** The [release workflow](.github/workflows/deploy-prod.yml) requires an explicitly authorized manual run on `main`. Only its separate release job uses the selected environment's SSH secrets. The [Debian 13 runbook](deploy/DEBIAN13_SETUP.md) describes the release controls and the outstanding Nginx pilot drill. Keep publishing disabled until that drill is authorized.
