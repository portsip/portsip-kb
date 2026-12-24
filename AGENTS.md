# AGENTS.md — PortSIP Knowledge Base (`portsip/portsip-kb`)

This file defines the mandatory architecture, design standards, migration rules, deployment safety constraints, and verification gates for AI agents and engineers implementing and maintaining the **PortSIP Knowledge Base** Docusaurus v3 site (**V3.1 Frozen Baseline**).

---

## 1. Project Context & Authoritative Reference Files

- **Target GitHub Repository**: `https://github.com/portsip/portsip-kb` (**Public / Open Source**)
- **Legacy GitBook Source Repo (Read-Only Input)**: `D:\repos\portsip-knowledge-base`
- **Authoritative V3.1 Frozen Plan**: [`./audit/portsip-docusaurus-migration-plan.md`](./audit/portsip-docusaurus-migration-plan.md)
- **Peer Review Report**: [`./audit/portsip-migration-review.md`](./audit/portsip-migration-review.md)
- **Phase 1 Audit Report**: [`./audit/portsip-phase1-review.md`](./audit/portsip-phase1-review.md)
- **Frozen Legacy URL Audit Manifest (2,165 sitemap paths + 2 aliases)**: [`./audit/portsip-url-audit.json`](./audit/portsip-url-audit.json)
- **Interactive UI/UX Visual Reference**: [`./audit/docs-portsip-preview.html`](./audit/docs-portsip-preview.html)
- **Production Infrastructure**: **Debian 13 (Trixie) + Nginx** serving `/var/www/portsip-kb/current/build`
- **Domain Rollout**:
  - **Current deployment**: `https://docs.portsip.com` is public and indexable with its own sitemap. Only the search utility is excluded. Keep GitHub's `staging` environment and manual approval. See [public docs setup](./deploy/DEBIAN13_SETUP.md#public-documentation-on-docsportsipcom). Keep the isolated pilot checks below and defer the support cutover until explicitly requested.
  - **Stage 1 (Pilot & Staging)**: `https://docs.portsip.com` (`X-Robots-Tag: noindex, nofollow` + access control / Basic Auth if strict non-indexing is required; note Google's warning that `robots.txt Disallow` alone can prevent crawlers from seeing `noindex`)
  - **Stage 2 (Production Cutover)**: `https://support.portsip.com` (TLS cert pre-issued via **DNS-01** before DNS cutover), with `https://docs.portsip.com` issuing `301` redirects to `https://support.portsip.com$request_uri`

---

## 2. Non-Negotiable Architecture Rules

### 2.1 Zero-Conflict Routing & 100% URL Preservation
- **Baseline counts (from `portsip-url-audit.json` / `sitemap-pages.xml`)**:
  - Total live legacy URLs: **2,165** = **406** normal pages (incl. `/` and handwritten API guides) + **7** active REST API version roots + **1,096** active REST API deep subpaths + **656** retired `v22.0`/`v22.1` API paths (+ **2** license aliases outside sitemap).
- Configure `@docusaurus/preset-classic` docs with:
  - `routeBasePath: '/'` (NO `/docs/` prefix)
  - `trailingSlash: false`
  - `markdown: { format: 'detect' }` (CommonMark for `.md`, MDX v3 for `.mdx`)
- **Single docs instance + multiple named sidebars** in `sidebars.ts` (`pbxGuideSidebar`, `sipTrunksSidebar`, `appsSidebar`, `developersSidebar`, `faqSidebar`, `v16Sidebar`, `v12Sidebar`). Never rename URL prefixes for navbar grouping.
- **Duplicate Route Prevention (MANDATORY)**:
  - `src/pages/index.tsx` **exclusively** owns `/`. Do NOT route `docs/README.md` to `/`; integrate "What is PortSIP?" content into the homepage or a distinct non-conflicting overview route.
  - Exclude the **7** `version-22.x/README.md` placeholders from docs route generation (use them only as sidebar links/metadata) so they never conflict with `@scalar/docusaurus`.
  - Enforce strict Docusaurus build checks:
    ```ts
    onBrokenLinks: 'throw',
    onBrokenAnchors: 'throw',
    onDuplicateRoutes: 'throw',
    ```

### 2.2 OpenAPI 3.1 Multi-Version & 1,096 Legacy Subpath Compatibility
- Configure **7 independent `@scalar/docusaurus` plugin instances** (unique plugin `id` + exact route `/development-portsip/rest-apis/version-22.9.2` down to `version-22.2`) loading `static/openapi/v22.x.json`.
- **1,096 Active API Deep Subpaths (`v22.9.2`: 766; `v22.9`: 57; `v22.8`: 51; `v22.6`: 57; `v22.5`: 56; `v22.3`: 56; `v22.2`: 53)**:
  - Build a verified mapping asset `data/api-legacy-routes.json` matching every legacy subpath to `{ version, kind: 'guide' | 'tag' | 'operation' | 'model' | 'model-index', scalarTarget, method?, apiPath?, title }`. Verify `operation` entries by `(version, HTTP method, OpenAPI path)`, map `/models` via `model-index`, and preserve standalone content for any guide with no OpenAPI equivalent. Note: all 7 active versions have `/models` but **no `/models/...` single-model subpaths exist on the legacy site** — verify single schemas directly in Scalar against the official OpenAPI JSON without fabricating non-existent legacy URLs.
  - **Empirically verify Scalar anchor/navigation behavior during the Pilot** against the installed `@scalar/docusaurus` version rather than assuming unverified anchor syntax.
  - Register all 1,096 routes via lightweight custom plugin `plugins/portsip-api-compat-routes` reusing ONE shared `<ScalarLegacyRoute />` component. Each route MUST return **HTTP 200** at its exact legacy URL and open directly to the targeted operation/tag/model-index/guide on direct open and F5 refresh (**falling back to the version homepage is a verification failure**).
- **Retired `v22.0` / `v22.1` (656 paths)**:
  - Do NOT migrate `v22.0`/`v22.1` `.md` files or old `.gitbook/assets/openapi*.json`.
  - Redirect via exact segment regex in Nginx `map`:
    `~^/development-portsip/rest-apis/version-22[.][01](?:/|$) /development-portsip/rest-apis;`
    (MUST verify `/version-22.1`, `/version-22.1/...`, AND negative-test future `/version-22.10` so it is never mis-redirected).
- Enrich `/development-portsip/rest-apis` overview page with links to all 7 active versions and handwritten guides.

### 2.3 Homepage & Visual Design Fidelity (`docs.nats.io` 1:1)
Match [`./audit/docs-portsip-preview.html`](./audit/docs-portsip-preview.html) and live `https://docs.nats.io/` strictly:
- **Typography** — serve all fonts from the site itself. Use the following system stack on the homepage. Documentation uses locally bundled Roboto at 16px/26px and IBM Plex Mono for code to match the original support site.
  - `--ifm-font-family-base: system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, Cantarell, "Noto Sans", sans-serif;` (`16px`, `line-height: 1.65`, `font-weight: 400`)
  - `--ifm-font-family-monospace: SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;` (`--ifm-code-font-size: 95%`)
  - **NEVER add `-webkit-font-smoothing: antialiased`**.
- **Colors**:
  - Light (default): `--ifm-color-primary: #3884ff` (`dark: #1a6ff7`, `darker: #0d62f0`, `darkest: #0a4fc5`, `light: #5699ff`), surface `#ffffff`, text `#1c1e21`, muted `#606770`, border `#ebedf0`, footer `#303846`.
  - Dark (`[data-theme='dark']`): `--ifm-color-primary: #5699ff`, bg `#1a1a1a`, surface/card/navbar `#242526`, text `#e3e3e3`, muted `#dadde1`, border `#444950`, footer `#1a1a1a`.
- **Hero** uses the local `hero-bg-light.webp` and `hero-bg-dark.webp` backgrounds, centered text, gradient fallback and two guide links. Keep the [official PortSIP wordmark](https://www.portsip.com/wp-content/uploads/2024/05/logo_V22_1.png) in the navbar.
- **PBX navigation** includes Administration, Cluster, High Availability, Tutorials, and App Guides. The latter references the five existing app entry points. Keep the 11 standalone articles defined in `scripts/prepare-guides.mjs` available at their original URLs and in search, outside sidebar listings.
- **6-Card Grid**: Centered `40px` header, 3×2 grid (`1140px`/`1320px`), `12px` radius, `2rem` padding, `1px solid var(--ifm-color-emphasis-200)` (no top/left stripe), `56×56` rounded-`14px` icon badge, 6 exact accents (`#27AAE1`, `#F59E0B`, `#8B5CF6`, `#34A574`, `#375C93`, `#EC4899`).
- **Inner Doc Pages**: Article `h1` is `40px / 700 / #3884ff`, `h2` is `32px / 600`, `p` / `li` / `.menu__link` / `.navbar__link` are `16px`.

---

## 3. Automated GitBook Migration Rules

1. **Parse `SUMMARY.md` via Markdown AST (`remark-parse`)** — NEVER regex — asserting all **1,069** referenced files exist on disk (handles angle-bracket paths like `<...3-tenant-management (1).md>` and `<...cdr (1).md>`). Exclude 656 retired API `.md` files and 184 unreferenced orphan files.
2. **Use `data/url-manifest.json` as the permanent mapping source of truth** (reconciled from `portsip-url-audit.json` after verifying all **60** `check_slug` / `different_content_at_inferred_path` entries, especially the 4 verified swapped-name traps: `3-tenant-management (1).md` → `/3-tenant-management`, `3-tenant-management.md` → `/3-tenant-management-1`, `cdr.md` → `/call-history`, `cdr (1).md` → `/cdr`).
3. **Serialize all Frontmatter with `js-yaml`** so titles with colons (e.g. `Backup and Restore: An Essential Guide`) never break YAML parsing.
4. **Convert GitBook syntax**: `{% hint %}` → Admonitions; `{% code %}` → fenced code block with `title`; `{% tabs %}` → `<Tabs><TabItem>` (`.mdx`); `<figure><img ...>` → clean Markdown / self-closing JSX; `<a href="#...">` → `{#id}`; `<mark>` / `<!-- -->` → MDX-safe equivalents.
5. **Media & License Aliases**: Copy only referenced `.gitbook/assets/*` images into `static/img/` (compressed/WebP, clean filenames), download all `~gitbook/image` and `firebasestorage` assets locally, rewrite internal `support.portsip.com` links to relative paths, and map the 2 license aliases (EULA / SDK) via Nginx redirects to their single canonical FAQ source (no duplicate copies).

---

## 4. Debian 13 + Nginx Deployment, Caching & Security Rules

- **Public Repo Security**: Run a secret/PII scan across Markdown, screenshots, JSON samples, and links before making `portsip/portsip-kb` public. Keep `pr-check.yml` (`pull_request`) completely isolated from deployment Secrets; store SSH credentials only in GitHub Repository/Environment Secrets.
- **Nginx `trailingSlash: false` Routing**:
  - Handle `location = /` explicitly (`try_files /index.html =404`).
  - Handle `location /` with `try_files $uri.html $uri $uri/index.html =404;` so parent pages with sibling directories and dotted version paths work cleanly and unknown URLs return genuine HTTP `404` (`error_page 404 /404.html`). NEVER SPA-fallback to `/index.html`.
- **Nginx `add_header` Inheritance Rule (CRITICAL for Staging `docs.portsip.com`)**:
  - In Nginx, any `location` block that defines `add_header` (such as `add_header Cache-Control ...`) silently drops all `add_header` directives inherited from the enclosing `server` block (including `X-Robots-Tag: noindex, nofollow`).
  - Always extract staging/common headers into a reusable snippet (`/etc/nginx/snippets/portsip-staging-headers.conf`) and `include` it inside **every** `location` block that uses `add_header` (including `/`, normal docs, `/assets/`, `/img/`, `/openapi/`, and `/404.html`). Verify `X-Robots-Tag` headers on homepage, doc page, API page, and 404 page during acceptance.
- **Tiered Caching**:
  - `/assets/` (content-hashed JS, CSS, hashed images): `public, max-age=31536000, immutable`
  - `/img/` (non-hashed named images): `public, max-age=3600, must-revalidate`
  - HTML & `/openapi/*.json`: `no-cache`
- **Atomic Release, Shared Lock & Rollback**:
  - GitHub Actions `deploy-prod.yml` MUST use `concurrency: { group: portsip-kb-deploy, cancel-in-progress: false }`.
  - Server-side auto-deploy, manual `sync-portsip-kb deploy`, and `sync-portsip-kb rollback` MUST share `flock -x /var/lock/portsip-kb-deploy.lock`.
  - Bundle and version `redirects.map` alongside `build/`; validate artifact completeness & `nginx -t` BEFORE flipping `current` symlink, run post-switch local healthcheck, and auto-rollback to `previous` (both `build/` and `redirects.map`) on failure.
  - Protect both `readlink -f current` and `readlink -f previous` during old-release cleanup, and retain previous hashed `/assets/` overlap so open browser tabs survive deploys.

---

## 5. Mandatory Pilot Gate & Verification Matrix

### Pilot Gate (Must Pass on Real Nginx BEFORE Full Migration; MVP CI/CD + `flock` + Rollback Built in Phase 1)
Verify: `/` homepage, the 4 swapped-name pages (`3-tenant-management*`, `cdr*`), **2 complementary syntax samples** (`development-portsip/call-control-api.md` for 7 Tabs + code; `install-im-service.md` for Hints + Figures + code), deep links across `v22.9.2` (`by-operation`, `/get-started/schema`, `/models`) + `v22.9` (`by-tag`, `/administrations`, `/models`) with empirically verified Scalar anchor/navigation behavior (and verify single-model schema rendering directly in Scalar without fabricating `/models/...` legacy URLs), 1 retired `v22.1` path + negative `v22.10` test + random 404 test (including `X-Robots-Tag` header check across all locations), plus 1 auto-deploy & 1 rollback drill.

### Full Cutover Verification Matrix (Always Against Frozen Legacy Baseline)
1. **1,509 / 1,509** preserved URLs return HTTP 200 with verified content identity (H1/title/canonical/anchors) and deep API target selection.
2. **656 / 656** retired `v22.0`/`v22.1` URLs single-hop 301 → `/development-portsip/rest-apis` (endpoint 200), and `/version-22.10` is NOT redirected.
3. **2 / 2** license aliases single-hop redirect to their canonical FAQ pages (endpoint 200).
4. **0** unexpected 404s (and random bogus paths return genuine HTTP 404).
5. **0** content mismatches, **0** duplicate routes, **0** broken links/anchors, **0** GitBook/Firebase image remnants.
6. **7 / 7** Scalar OpenAPI versions pass interactive navigation and spec download verification.
7. Production-build `Ctrl+K` search passes across `22.x`, `16.x`, `12.x`, duplicate titles, and API operations; auto-deploy, manual sync, and rollback drills pass.
