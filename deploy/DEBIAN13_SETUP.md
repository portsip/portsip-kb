# Debian 13 (Trixie) + Nginx Setup Runbook for `portsip-kb` (Phase 2.5 preparation)

This runbook configures a privilege-separated Debian 13 server for `docs.portsip.com` (staging) and `support.portsip.com` (production) with manually authorized GitHub Actions deployment, transactional activation, and verified rollback.

## Isolated rehearsal and its limits

Ordinary [CI](../.github/workflows/pr-check.yml) runs the [Debian 13 drill](../tests/debian13/run.sh) separately from release jobs. Docker downloads the base system and packages at image build time. The test container has only loopback, binds no host ports and mounts the checked input files read-only. The container creates disposable TLS and SSH keys. All traffic for `docs.portsip.com` stays inside the container. No real staging credentials are needed.

- A and B use one build. A adds a unique asset. The main-branch B package is byte-for-byte the CI bundle. PRs use a test-only metadata copy inside the container.
- A real SSH and rsync upload, restricted sudo, a blocked lock contender, and an Nginx reload exercise the release script. An intentional bad 301 in candidate C must automatically restore B. A manual rollback must then restore A.
- The server checks all 1,096 active API paths and 656 retired paths after A, B, the rejection of C, and the final rollback. Chromium checks the homepage, six docs, and representative deep links on B.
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
sudo adduser --disabled-password --gecos "PortSIP Docs Uploader" docs-deploy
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
2. Install `portsip_kb_deploy.pub` into `/home/docs-deploy/.ssh/authorized_keys` (`chmod 700` on `.ssh`, `chmod 600` on `authorized_keys`, owned by `docs-deploy:docs-deploy`).
3. Export the server's **verified SSH host public key** on Debian 13 (used to pin `DEPLOY_HOST_KEY` instead of runtime `ssh-keyscan`):
   ```bash
   # Use the exact hostname/IP. For a non-default port, use [<DEPLOY_HOST>]:<DEPLOY_PORT>.
   echo "<DEPLOY_HOST> $(cat /etc/ssh/ssh_host_ed25519_key.pub)"
   ```
4. Configure the protected GitHub environment for the approved destination. Restrict deployments to `main` and require a reviewer. Use `staging` for `https://docs.portsip.com` and `production` for `https://support.portsip.com`. Configure distinct credentials in each environment. Store `DEPLOY_HOST`, `DEPLOY_PORT`, `DEPLOY_USER` (`docs-deploy`), `DEPLOY_SSH_KEY` (private key) and `DEPLOY_HOST_KEY` (pinned line from step 3) as environment secrets.
5. Leave repository Actions variables `PORTSIP_DEPLOY_ENABLED` and `PORTSIP_DEPLOY_TARGET` unset during CI-only work. Pushes and pull requests cannot start the release workflow. The build URL is derived from the selected environment.
6. Only during an authorized release window, set the repository variable `PORTSIP_DEPLOY_TARGET` to the approved environment name and `PORTSIP_DEPLOY_ENABLED` to `true`. In Actions, choose **Deploy verified documentation**, select `main` and the matching environment, and confirm publication. Check the commit and environment before approval. Clear the enable flag after the run, including on failure. Separately cancel any pending release if authorization changes.
7. The release reuses the Linux checks without passing secrets. A separate runner retrieves the verified bundle from the same run and checks the checksums, commit, ref, site URL and release ID before using SSH. A skipped job never establishes a successful release.

## 4. Install Root-Owned Script, Server Config & Restricted Sudoers

```bash
sudo install -o root -g root -m 755 deploy/sync-portsip-kb.sh /usr/local/bin/sync-portsip-kb
sudo install -o root -g root -m 600 deploy/deploy.env.example /etc/portsip-kb/deploy.env
# Edit /etc/portsip-kb/deploy.env to confirm HEALTHCHECK_HOST (docs.portsip.com during staging)

# Grant docs-deploy ONLY `activate` (never `deploy`, `rollback`, or shell access to root)
echo 'docs-deploy ALL=(root) NOPASSWD: /usr/local/bin/sync-portsip-kb activate *' | sudo tee /etc/sudoers.d/portsip-kb-deploy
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

## 6. Validate the release path and run the staging drill

Scan Markdown, screenshots, links and JSON samples for secrets and personal data before making the repository public. Complete the release controls in section 3 before an authorized staging drill. For private repositories, give the builder read access if using manual builds.

Run `bash tests/test-sync-portsip-kb.sh` in a trusted Linux checkout. Require T1–T36 to pass, including native symlink and FIFO cases T18c and T18d. Windows skips those two checks. The release workflow calls the same CI suite. Manual builds must also pass `node scripts/verify-phase2.mjs` before packaging.

Before enabling release variables, review [verify-staging.py](../scripts/verify-staging.py) and copy it and the frozen audit JSON into a root-owned directory on the staging host. Use a trusted checkout and verify the files against the approved revision. Run the check below after starting Nginx. It fails closed on an unexpected script digest, environment, privileges or TLS listener. It reads the documented simple deploy.env assignments without executing the file. The optional root-only curl config must contain only a single `user = "username:password"` setting. Keep credentials out of the command line and repository.

```bash
sudo python3 -I /root/portsip-pilot/verify-staging.py
```

The first deployment accepts a regular seed map or no map. Keep the release history scoped to one site URL. Prepare a separate same-domain production baseline for cutover. Changing only `HEALTHCHECK_HOST` leaves incompatible staging releases.

1. Establish healthy release A via GitHub Actions or `sudo /usr/local/bin/sync-portsip-kb deploy https://docs.portsip.com`. Expect current A and no previous release.
2. After a second approved revision passes CI, dispatch the automated release of B to staging. This verifies the release pipeline. A push-triggered staging drill requires separate authorization and a reviewed trigger change. Expect current B, previous A and the map from B. Confirm that a hashed asset unique to A still loads and that concurrent switches serialize on the shared lock.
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

## 7. Recover after an interrupted command

Inspect `sudo /usr/local/bin/sync-portsip-kb status`. After addressing reported faults, run `sudo /usr/local/bin/sync-portsip-kb recover`. Check status and the release probe again. An interrupted command may have committed already.

- An `in_progress` transaction restores the verified prior snapshot. Only a new candidate loses its uncommitted marker. The previous release retains its original marker through a failed rollback and can be retried.
- A `committed` transaction keeps the selected release. Recovery checks its pointers and health before completing cleanup.
- If journal fields, site URLs, markers or map targets disagree, preserve the journal and backup. Investigate the inconsistency before retrying. Avoid manually deleting markers or resetting links.
- `recover` only reconciles state. A separate `rollback` intentionally changes versions. If `rollback` itself restores an unfinished switch, it stops after the recovery.
