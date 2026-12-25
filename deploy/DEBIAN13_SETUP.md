# Debian 13 (Trixie) + Nginx Setup Runbook for `portsip-kb` (Phase 2.5 preparation)

Production runs at https://support.portsip.com. A push to `main` prepares the release. The protected `production` environment requires the designated reviewer's approval before publication. The `docs.portsip.com` examples below describe the isolated rehearsal or a separately provisioned staging host.

## Isolated rehearsal and its limits

Ordinary [CI](../.github/workflows/pr-check.yml) runs the [Debian 13 drill](../tests/debian13/run.sh) separately from release jobs. Docker downloads the base system and packages at image build time. The test container has only loopback, binds no host ports and mounts the checked input files read-only. The container creates disposable TLS and SSH keys. All traffic for `docs.portsip.com` stays inside the container. No real staging credentials are needed.

- A and B use one build. A adds a unique asset. The main-branch B package is byte-for-byte the CI bundle. PRs use a test-only metadata copy inside the container.
- A real SSH and rsync upload, restricted sudo, a blocked lock contender, and an Nginx reload exercise the release script. An intentional bad 301 in candidate C must automatically restore B. A manual rollback must then restore A.
- The server checks all 1,509 retained URLs, both license aliases and the 656 retired paths after A, B, the rejection of C, and the final rollback. Chromium checks the homepage, six docs, and representative deep links on B.
- The [HTTP checks](../tests/debian13/verify-http.sh) exercise both Nginx templates over HTTP/2. After rollback the container loads the production template using its disposable certificate. Curl pins both domains to loopback. The bundle remains a staging fixture. Verify production sitemap entries separately using a build with `SITE_URL=https://support.portsip.com`.
- The container uses `nginx -s reload` in place of systemd. The rehearsal cannot verify staging approvals, external routing, real certificates, real credentials, or the target host's systemd service. Reserve the live gate for two distinct approved revisions and verify the full pilot in section 6.

For local reproduction use Linux, Docker, Node 22 and a staging build. From the project root, run the assembly step in `pr-check.yml` to create `release-bundle/`, then run `bash tests/debian13/run.sh`. Keep the bundle out of Git. The setup in `drill.sh` runs exclusively in the disposable test image.

## 1. Install Required Packages

```bash
sudo apt update
sudo apt install -y nginx rsync git curl ca-certificates python3 certbot python3-certbot-nginx
```

## 2. Create Privilege-Separated Accounts & Directories

- `docs-deploy`: SSH upload account. Can write **ONLY** to `/var/www/portsip-kb/incoming/` and invoke **ONLY** `sync-portsip-kb activate <id>`. Cannot touch live `releases/`, `current`, `previous`, or Nginx configs.
- `docs-builder`: Optional unprivileged account for manual server-side `sync-portsip-kb deploy` builds (never runs `npm` as `root`).

```bash
sudo useradd --system --user-group --no-create-home --home-dir /var/lib/portsip-kb-uploader --shell /bin/sh docs-deploy
sudo adduser --disabled-password --gecos "PortSIP Docs Builder" docs-builder

# Root owns base & live releases; uploader owns ONLY incoming/; builder owns repo/ & builder-staging/
sudo mkdir -p /var/www/portsip-kb/{incoming,builder-staging,releases,repo} /etc/portsip-kb
sudo chown root:www-data /var/www/portsip-kb /var/www/portsip-kb/releases
sudo chmod 755 /var/www/portsip-kb /var/www/portsip-kb/releases

sudo chown docs-deploy:docs-deploy /var/www/portsip-kb/incoming
sudo chmod 750 /var/www/portsip-kb/incoming

sudo chown docs-builder:docs-builder /var/www/portsip-kb/repo /var/www/portsip-kb/builder-staging
sudo chmod 750 /var/www/portsip-kb/repo /var/www/portsip-kb/builder-staging

# Optional (only if using manual server-side `sync-portsip-kb deploy`):
# Verify unprivileged docs-builder can run Node 22+ and npm cleanly on its PATH:
# sudo -u docs-builder bash -lc 'node -v && npm -v && git --version'
```

## 3. Configure SSH Deploy Key & Pinned Host Key

1. Generate an Ed25519 deploy key pair (no passphrase) on a trusted admin workstation:
   ```bash
   ssh-keygen -t ed25519 -C "github-actions-portsip-kb" -f portsip_kb_deploy -N ""
   ```
2. Install the restricted public key and the forced command. Use the public key file on the target server. The account has a locked password and cannot change its authorization file. The wrapper allows only a new incoming directory, a write-only transfer through Debian's `rrsync` and an activation request for a valid release ID.
   ```bash
   sudo install -m 755 -o root -g root deploy/portsip-kb-upload /usr/local/sbin/portsip-kb-upload
   sudo install -d -m 755 -o root -g root /var/lib/portsip-kb-uploader{,/.ssh}
   printf 'restrict,command="/usr/local/sbin/portsip-kb-upload" %s
' "$(cat portsip_kb_deploy.pub)" |
     sudo install -m 644 -o root -g root /dev/stdin /var/lib/portsip-kb-uploader/.ssh/authorized_keys
   ```
3. Export the server's **verified SSH host public key** on Debian 13 (used to pin `DEPLOY_HOST_KEY` instead of runtime `ssh-keyscan`):
   ```bash
   # Use the exact hostname/IP. For a non-default port, use [<DEPLOY_HOST>]:<DEPLOY_PORT>.
   echo "<DEPLOY_HOST> $(cat /etc/ssh/ssh_host_ed25519_key.pub)"
   ```
4. Configure the protected GitHub environment for the approved destination. Restrict deployments to `main` and require a reviewer. Use `staging` for `https://docs.portsip.com` and `production` for `https://support.portsip.com`. Configure distinct credentials in each environment. Store `DEPLOY_HOST`, `DEPLOY_PORT`, `DEPLOY_USER` (`docs-deploy`), `DEPLOY_SSH_KEY` (private key) and `DEPLOY_HOST_KEY` (pinned line from step 3) as environment secrets.
5. Configure the required reviewer and branch restriction **before** setting `PORTSIP_DEPLOY_TARGET=production` and `PORTSIP_DEPLOY_ENABLED=true`. These are repository variables. Each new `main` commit builds for the selected origin. For CI only, leave the switch unset or false. To suspend publication, disable the switch and cancel waiting runs. Use `staging` only if that separate environment and host are provisioned.
6. In [Deploy verified documentation](https://github.com/portsip/portsip-kb/actions/workflows/deploy-prod.yml) review the latest passing commit, select **Review deployments**, select **production**, then **Approve and deploy**. Reject obsolete waiting revisions. Deployments share a lock while newer builds can continue. Bundles expire after seven days. A manual run for the latest `main` is available for retries and requires a matching target, explicit confirmation and the same environment approval.
7. The release reuses the Linux checks without passing secrets. A separate runner retrieves the verified bundle from the same run and checks the checksums, commit, ref, site URL and release ID before using SSH. A skipped job never establishes a successful release.

## 4. Install Root-Owned Script, Server Config & Restricted Sudoers

The commands below are for a new installation. An Actions release publishes the site and redirect data only. It leaves the host's root-owned script, checker and Nginx configuration in place.

For an existing host, review the changes first. Preserve the host's TLS paths, listeners, credentials, sudoers and active redirect map. Back up the installed script and checker together. With writers paused and the deployment lock held, install the reviewed `deploy/sync-portsip-kb.sh` and the matching `scripts/verify-staging.py` from one revision. Verify the installed script against the checker's single `SCRIPT_SHA`. Run the preflight and full check in section 6. If either fails, restore the previous pair. Keep using the original matching checker on hosts awaiting this maintenance.

```bash
sudo install -o root -g root -m 755 deploy/sync-portsip-kb.sh /usr/local/bin/sync-portsip-kb
sudo install -o root -g root -m 600 deploy/deploy.env.example /etc/portsip-kb/deploy.env
# Edit /etc/portsip-kb/deploy.env to confirm HEALTHCHECK_HOST (docs.portsip.com during staging)

# Grant docs-deploy ONLY `activate` (never `deploy`, `rollback`, or shell access to root)
echo 'docs-deploy ALL=(root) NOPASSWD: /usr/local/bin/sync-portsip-kb ^activate [0-9]{8}-[0-9]{6}-[0-9a-f]{7}$' | sudo tee /etc/sudoers.d/portsip-kb-deploy
sudo chmod 440 /etc/sudoers.d/portsip-kb-deploy
sudo visudo -c
```

## 5. Install Nginx Map Loader, Headers Snippet & Staging Site (`docs.portsip.com`)

Debian 13's default `/etc/nginx/nginx.conf` loads `/etc/nginx/conf.d/*.conf` (NOT `*.map`). Install `portsip-kb-map.conf` so `map_hash_bucket_size 128;` and `portsip-kb-redirects.map` are loaded once in `http {}`:

```bash
sudo install -o root -g root -m 644 deploy/portsip-kb-map.conf /etc/nginx/conf.d/portsip-kb-map.conf
sudo install -o root -g root -m 644 deploy/redirects.map /etc/nginx/conf.d/portsip-kb-redirects.map
sudo install -o root -g root -m 644 deploy/portsip-staging-headers.conf /etc/nginx/snippets/portsip-staging-headers.conf

sudo certbot certonly --nginx -d docs.portsip.com
sudo install -o root -g root -m 644 deploy/nginx-staging.conf /etc/nginx/sites-available/portsip-kb.conf
sudo ln -sfn /etc/nginx/sites-available/portsip-kb.conf /etc/nginx/sites-enabled/portsip-kb.conf
sudo nginx -t && sudo systemctl reload nginx
```

> **Note**: If `/etc/nginx/nginx.conf` already defines `map_hash_bucket_size`, raise it to `128` there and remove the duplicate directive from `/etc/nginx/conf.d/portsip-kb-map.conf`.

### Public documentation on docs.portsip.com

The live documentation site uses the GitHub environment named `staging` and its required reviewer. Keep `HEALTHCHECK_HOST=docs.portsip.com` and the same deployment target. The support cutover template redirects this hostname away and is reserved for a separate cutover.

After the pilot and explicit authorization to allow indexing, keep the host's current certificate paths and listen addresses. Back up the existing site and use the deployment lock while installing the public configuration. Keep the existing map and release links intact.

1. Install [portsip-docs-headers.conf](./portsip-docs-headers.conf) and [nginx-docs-public.conf](./nginx-docs-public.conf) in `/etc/nginx/snippets/` as root with mode `0644`.
2. In the docs virtual host change **every** staging header include to `/etc/nginx/snippets/portsip-docs-headers.conf`. Include `/etc/nginx/snippets/nginx-docs-public.conf` once inside its TLS server after `index index.html;`. The [Debian drill](../tests/debian13/drill.sh) tests this opt-in configuration and the original isolated pilot separately.
3. Check `nginx -t`, reload Nginx, and run the trusted verifier with the current and previous release IDs. Restore the saved configuration and reload if verification fails.

```bash
sudo python3 -I /root/portsip-pilot/verify-staging.py --public-docs --full \
  --release "$(basename "$(readlink -f /var/www/portsip-kb/current)")" \
  --previous "$(basename "$(readlink -f /var/www/portsip-kb/previous)")" \
  --audit /root/portsip-pilot/portsip-url-audit.json
```

Public mode keeps the search results accessible with `noindex, follow`. The build omits this utility from the sitemap. The verifier checks every preserved URL, the docs-only sitemap and robots policy. The original pilot checks still require `noindex, nofollow` when run without `--public-docs`.

## 6. Validate the release path and run the staging drill

Scan Markdown, screenshots, links and JSON samples for secrets and personal data before making the repository public. Complete the release controls in section 3 before an authorized staging drill. For private repositories, give the builder read access if using manual builds.

Run `bash tests/test-sync-portsip-kb.sh` in a trusted Linux checkout. Require T1–T36 to pass, including the native symlink and FIFO cases T18c and T18d and the manual build failure case T19b. Windows skips the two native checks. Manual builds run `node scripts/verify-phase2.mjs` followed by `node scripts/verify-migration.mjs` with the same exported `SITE_URL` as the build. Either failure stops packaging and activation.

Before enabling release variables, review [verify-staging.py](../scripts/verify-staging.py) and copy it and the frozen audit JSON into a root-owned directory on the staging host. Use a trusted checkout and verify the files against the approved revision. Run the check below after starting Nginx. It fails closed on an unexpected script digest, environment, privileges or TLS listener. It reads the documented simple deploy.env assignments without executing the file. The optional root-only curl config must contain only a single `user = "username:password"` setting. Keep credentials out of the command line and repository.

```bash
sudo python3 -I /root/portsip-pilot/verify-staging.py
```

The first deployment accepts a regular seed map or no map. Keep the release history scoped to one site URL. Prepare a separate same-domain production baseline for cutover. Changing only `HEALTHCHECK_HOST` leaves incompatible staging releases.

1. Establish healthy release A via GitHub Actions or `sudo /usr/local/bin/sync-portsip-kb deploy https://docs.portsip.com`. Expect current A and no previous release.
2. Publish B through the authorized staging workflow on main. Check current B, previous A and the map from B. Confirm that a hashed asset unique to A still loads and that concurrent switches serialize on the shared lock.
3. Run `sudo /usr/local/bin/sync-portsip-kb rollback` once. Expect current A, previous B and the map from A. Check the pilot pages again.
4. At each step record the commit, workflow run when applicable, status, map target and release probe. Confirm that `X-PortSIP-Release` matches the JSON `releaseId` and `siteUrl` equals `https://docs.portsip.com`.

```bash
# Supply release IDs recorded independently from the workflow for the expected releases.
# First A uses --previous none. Next use B/A and finally A/B.
sudo python3 -I /root/portsip-pilot/verify-staging.py \
  --release "$EXPECTED_CURRENT" --previous "$EXPECTED_PREVIOUS" \
  --audit /root/portsip-pilot/portsip-url-audit.json
sudo /usr/local/bin/sync-portsip-kb status
sudo readlink -f /etc/nginx/conf.d/portsip-kb-redirects.map
sudo -u docs-deploy test ! -w /var/www/portsip-kb/releases
sudo -u docs-deploy test ! -w /etc/nginx/conf.d
curl -isS https://docs.portsip.com/release-meta.json
curl -I https://docs.portsip.com/
curl -I https://docs.portsip.com/apps-guides/portsip-one-desktop-app
curl -I 'https://docs.portsip.com/search/?q=Twilio'
curl -I https://docs.portsip.com/development-portsip/rest-apis/version-22.9.2/models
curl -I https://docs.portsip.com/development-portsip/rest-apis/version-22.1
curl -I https://docs.portsip.com/development-portsip/rest-apis/version-22.10
curl -I https://docs.portsip.com/__nonexistent_404__
```

Run the full §6.1 pilot on Debian 13 and Nginx. The homepage, six documents and five deep links must serve HTTP 200 and open the intended content. Include direct loads, refresh and schema expansion. A retired v22.1 URL must return one 301 to the API overview, which must serve 200. The future v22.10 URL must avoid that redirect. An unknown path must return 404. Check `X-Robots-Tag: noindex, nofollow` across staging pages, assets and error responses.

### Prepare support before changing public DNS

Preserve the public docs build and its routing map outside the production cleanup set. Use distinct Nginx map variables for the frozen docs host. Keep the company's other hosts, certificate paths and listen addresses intact. Start the production release directory without a current or previous link. Keep the same deployment lock. Install the production upload key with the restricted command and retire staging access to this directory. Set `HEALTHCHECK_HOST=support.portsip.com` and keep loopback TLS verification enabled.

For the initial installation, omit the block between `# BEGIN docs consolidation` and `# END docs consolidation` in `nginx-prod.conf`. Test before reloading. Keep docs live until the production hostname has passed public acceptance. Run the reviewed checker from a root-owned directory.

```bash
sudo python3 verify-staging.py --production
sudo python3 verify-staging.py --production --release "$current" --previous "$previous" --audit portsip-url-audit.json --full
```

For the first release set `previous=none`. Use a separate protected `production` environment limited to main. Only during preparation set its environment variable `PORTSIP_PRE_DNS=true`. Use the verified origin IPv4 address as `DEPLOY_HOST`. The approved job connects to that address with the support hostname and normal certificate validation. It checks the status, revision, environment and Nginx release header. A green origin check does not establish public DNS readiness.

Rehearse two approved production releases and a same-host rollback. Check the official hostname over multiple networks after the DNS change. Remove `PORTSIP_PRE_DNS` to use normal public resolution for subsequent releases. Enable docs consolidation only after the public checks pass. Keep the prior service available until caches have expired and the rollback window has closed.

## 7. Recover after an interrupted command

Inspect `sudo /usr/local/bin/sync-portsip-kb status`. After addressing reported faults, run `sudo /usr/local/bin/sync-portsip-kb recover`. Check status and the release probe again. An interrupted command may have committed already.

- An `in_progress` transaction restores the verified prior snapshot. Only a new candidate loses its uncommitted marker. The previous release retains its original marker through a failed rollback and can be retried.
- A `committed` transaction keeps the selected release. Recovery checks its pointers and health before completing cleanup.
- If journal fields, site URLs, markers or map targets disagree, preserve the journal and backup. Investigate the inconsistency before retrying. Avoid manually deleting markers or resetting links.
- `recover` only reconciles state. A separate `rollback` intentionally changes versions. If `rollback` itself restores an unfinished switch, it stops after the recovery.

## Full staging check

For a complete release, install the reviewed verifier and invoke it with `--full` together with the existing `--release`, `--previous` and `--audit` arguments. Use `--production` on support. It uses verified loopback TLS and checks the 1,509 retained pages, all additional articles, 656 retired redirects, both license aliases, the search index, metadata, real 404s and cache headers. On the staging host, adapt the certificate paths and IPv4/IPv6 listeners to the provisioned virtual host. Keep its server name independent of the company homepage.

## Compression and crawler checks

Both HTTPS content servers use [Nginx gzip](https://nginx.org/en/docs/http/ngx_http_gzip_module.html) at server scope, including JSON in the root location. Keep the existing cache policies. On a host with a separate `/search-index.json` override, merge the server-level settings and remove redundant compression directives only after reviewing the local overrides. Test the configuration with `nginx -t` before reload.

For each site, request `/search-index.json`, `/openapi/v22.9.2.json` and `/vendor/scalar-api-reference.js` with `Accept-Encoding: gzip`. Expect `Content-Encoding: gzip`, `Vary: Accept-Encoding` and identical content after decompression. The [HTTP/2 directive](https://nginx.org/en/docs/http/ngx_http_v2_module.html#http2) applies separately to each TLS server. Staging returns `noindex, nofollow` even on its 404 for `/robots.txt`. Only the production host serves the [robots.txt sitemap declaration](https://developers.google.com/search/docs/crawling-indexing/robots/create-robots-txt) pointing to `https://support.portsip.com/sitemap.xml`.
