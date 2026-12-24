#!/usr/bin/env bash
# Destructive setup is limited to a fresh disposable CI container.
set -Eeuo pipefail
stage=isolation
trap 'echo "::error::Isolated rehearsal failed at $stage (line $LINENO)" >&2' ERR
# Entrypoint must be PID 1 in this dedicated test image, with no installed site.
echo "Checking fresh rehearsal container (PID $$, UID $EUID)"
[[ $$ == 1 && $EUID == 0 && -f /etc/portsip-ci-container ]]
[[ ! -e /var/www/portsip-kb && ! -e /etc/portsip-kb ]]
python3 /test/isolation.py
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export NO_PROXY='*'
base=/var/www/portsip-kb
tool=/usr/local/bin/sync-portsip-kb
lock=/var/lock/portsip-kb-deploy.lock
stage=bootstrap
cat /etc/debian_version
nginx -v
node --version
chromium --version
(cd /bundle && sha256sum --check --quiet --strict SHA256SUMS)

useradd -m -s /bin/bash docs-deploy
useradd -m -s /bin/bash docs-builder
useradd -m -s /bin/bash browser
install -d -m 755 -g www-data "$base" "$base/releases"
install -d -m 750 -o docs-deploy -g docs-deploy "$base/incoming"
install -d -m 750 -o docs-builder -g docs-builder "$base/builder-staging" "$base/repo"
install -d /etc/portsip-kb /run/sshd
install -m 755 /config/sync-portsip-kb.sh "$tool"
install -m 600 /config/deploy.env.example /etc/portsip-kb/deploy.env
echo "docs-deploy ALL=(root) NOPASSWD: $tool activate *" > /etc/sudoers.d/portsip-kb-deploy
chmod 440 /etc/sudoers.d/portsip-kb-deploy
visudo -c

# No systemd as PID 1. The unmodified release script still calls systemctl.
# Translate only the exact reload request into a real Nginx reload.
cat > /usr/local/bin/systemctl <<'SH'
#!/bin/sh
[ "$#" = 2 ] && [ "$1" = reload ] && [ "$2" = nginx ] || exit 64
exec /usr/sbin/nginx -s reload
SH
chmod 755 /usr/local/bin/systemctl

stage=tls
cert=/etc/letsencrypt/live/docs.portsip.com
ca=/usr/local/share/ca-certificates/portsip-ci.crt
install -d "$cert" /root/.ssh
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=PortSIP-CI-Only \
  -addext basicConstraints=critical,CA:TRUE,pathlen:0 \
  -addext keyUsage=critical,keyCertSign,cRLSign \
  -addext subjectKeyIdentifier=hash -keyout /root/ca.key -out "$ca" 2>/dev/null
openssl req -newkey rsa:2048 -nodes -subj /CN=docs.portsip.com \
  -keyout "$cert/privkey.pem" -out /root/server.csr 2>/dev/null
openssl x509 -req -in /root/server.csr -days 1 -CA "$ca" -CAkey /root/ca.key -CAcreateserial \
  -extfile <(printf '%s\n' 'subjectAltName=DNS:docs.portsip.com,DNS:support.portsip.com' 'extendedKeyUsage=serverAuth' \
    'keyUsage=critical,digitalSignature,keyEncipherment' 'basicConstraints=critical,CA:FALSE' \
    'subjectKeyIdentifier=hash' 'authorityKeyIdentifier=keyid:always') \
  -out "$cert/fullchain.pem"
openssl verify -x509_strict -CAfile "$ca" -purpose sslserver -verify_hostname docs.portsip.com "$cert/fullchain.pem"
update-ca-certificates >/dev/null
for db in /home/browser/.pki/nssdb /home/browser/.local/share/pki/nssdb; do
  runuser -u browser -- mkdir -p "$db"
  runuser -u browser -- certutil -N --empty-password -d "sql:$db"
  runuser -u browser -- certutil -A -d "sql:$db" -n PortSIP-CI -t 'C,,' -i "$ca"
done
install -m 644 /config/portsip-kb-map.conf /etc/nginx/conf.d/portsip-kb-map.conf
install -m 644 /config/redirects.map /etc/nginx/conf.d/portsip-kb-redirects.map
install -m 644 /config/portsip-staging-headers.conf /etc/nginx/snippets/portsip-staging-headers.conf
install -m 644 /config/nginx-staging.conf /etc/nginx/sites-available/portsip-kb.conf
ln -s /etc/nginx/sites-available/portsip-kb.conf /etc/nginx/sites-enabled/
nginx -t
nginx

stage=ssh
ssh-keygen -q -t ed25519 -N '' -f /etc/ssh/ssh_host_ed25519_key
ssh-keygen -q -t ed25519 -N '' -f /root/.ssh/id_ed25519
install -d -m 700 -o docs-deploy -g docs-deploy /home/docs-deploy/.ssh
install -m 600 -o docs-deploy -g docs-deploy /root/.ssh/id_ed25519.pub /home/docs-deploy/.ssh/authorized_keys
printf '127.0.0.1 %s\n' "$(cat /etc/ssh/ssh_host_ed25519_key.pub)" > /root/.ssh/known_hosts
/usr/sbin/sshd -o ListenAddress=127.0.0.1 -o PasswordAuthentication=no \
  -o KbdInteractiveAuthentication=no -o AllowUsers=docs-deploy
remote=docs-deploy@127.0.0.1
transport='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=5'
$transport "$remote" 'test -w /var/www/portsip-kb/incoming && test ! -w /var/www/portsip-kb/releases'
if $transport "$remote" "sudo -n -l $tool rollback" >/dev/null 2>&1; then
  echo 'Uploader must not have rollback rights' >&2
  exit 1
fi
stage=preflight
python3 /checks/verify-staging.py

# Each fixture is derived from one checked CI build. A has a unique asset,
# B is the original build, and C has a valid map with a wrong retired target.
stage=fixtures
python3 /test/fixtures.py
read -r a b c asset < /tmp/ids
upload() {
  rsync -az -e "$transport" "/tmp/$1/" "$remote:$base/incoming/$1/"
}
activate() {
  $transport "$remote" "sudo -n $tool activate $1"
}
verify() {
  python3 /checks/verify-staging.py --release "$1" --previous "$2" --audit /audit.json --full
  curl --fail --silent --show-error "https://docs.portsip.com/assets/$asset" | cmp - "/tmp/$a/build/assets/$asset"
}

stage=initial
upload "$a"
activate "$a"
verify "$a" none
stage=lock
upload "$b"
# Hold the actual release lock and wait for a real blocked writer before releasing it.
# Keep the lock-owning process alive so that its waiters are visible in /proc/locks.
mkfifo /tmp/lock-release
flock --no-fork -x "$lock" bash -c 'touch /tmp/lock-ready; read -r line < /tmp/lock-release' &
holder=$!
for _ in {1..80}; do
  if [[ -e /tmp/lock-ready ]]; then break; fi
  sleep 0.1
done
[[ -e /tmp/lock-ready ]]
activate "$b" &
publisher=$!
blocked=0
for _ in {1..80}; do
  if grep -q -- '-> FLOCK .* WRITE ' /proc/locks; then blocked=1; break; fi
  sleep 0.1
done
[[ $blocked == 1 && "$(readlink -f "$base/current")" == "$base/releases/$a" ]]
[[ ! -e "$base/releases/$b" && -d "$base/incoming/$b" ]]
echo release > /tmp/lock-release
wait "$holder"
stage=second
wait "$publisher"
verify "$b" "$a"
bash /test/verify-http.sh staging
echo '::notice::Debian 13 TLS and SSH passed for A and B, lock and old asset verified'

stage=browser
runuser -u browser -- env NODE_EXTRA_CA_CERTS="$ca" E2E_BASE_URL=https://docs.portsip.com \
  CHROME_PATH=/usr/bin/chromium node /checks/e2e-phase2-browser.mjs

stage=failure
upload "$c"
if activate "$c" > /tmp/rejected.log 2>&1; then
  echo 'Invalid redirect target passed health check' >&2
  exit 1
fi
cat /tmp/rejected.log
grep -Fq '301 Location mismatch' /tmp/rejected.log
[[ ! -e "$base/releases/$c/.activated" ]]
verify "$b" "$a"
echo 'PASS automatic recovery from bad 301, B and previous A intact'

stage=rollback
"$tool" rollback
verify "$a" "$b"
echo '::notice::Chromium passed. Rejected C and rolled back to A, previous B, map A. Four HTTPS checks each passed 1096 active and 656 retired URLs.'

# Exercise public docs on the same hostname, without changing the release or CI environment.
stage=public-docs
install -m 644 /config/portsip-docs-headers.conf /config/nginx-docs-public.conf /etc/nginx/snippets/
sed -e 's/portsip-staging-headers.conf/portsip-docs-headers.conf/g' \
    -e '/^    index index.html;$/a\    include /etc/nginx/snippets/nginx-docs-public.conf;' \
    /config/nginx-staging.conf > /etc/nginx/sites-available/portsip-kb.conf
nginx -t
nginx -s reload
curl -qfsS --noproxy '*' --max-time 10 --retry 5 --retry-delay 1 --retry-all-errors \
  --resolve docs.portsip.com:443:127.0.0.1 https://docs.portsip.com/robots.txt -o /dev/null
python3 /checks/verify-staging.py --public-docs --release "$a" --previous "$b" --audit /audit.json --full

# Only replace the vhost inside the disposable, network-isolated container.
# The checked bundle stays a staging fixture. No production release is created.
stage=production-template
ln -s "$cert" /etc/letsencrypt/live/support.portsip.com
install -m 644 /config/nginx-prod.conf /etc/nginx/sites-available/portsip-kb.conf
nginx -t 2>&1 | tee /tmp/nginx-production-test.log
if grep -qi deprecated /tmp/nginx-production-test.log; then exit 1; fi
nginx -s reload
bash /test/verify-http.sh production
