#!/usr/bin/env bash
# Run from the repository root after CI packages the site. Nothing listens on the host.
set -euo pipefail
test -f release-bundle/SHA256SUMS
test -f audit/portsip-url-audit.json
iid="$(mktemp)"
trap 'rm -f "$iid"' EXIT
docker build --progress plain --iidfile "$iid" - < tests/debian13/Dockerfile
image=$(cat "$iid")
echo "Starting isolated Debian rehearsal with $image"
docker run --rm --network none --add-host docs.portsip.com:127.0.0.1 --shm-size=1g \
  --mount "type=bind,src=$PWD/tests/debian13,dst=/test,readonly" \
  --mount "type=bind,src=$PWD/release-bundle,dst=/bundle,readonly" \
  --mount "type=bind,src=$PWD/deploy,dst=/config,readonly" \
  --mount "type=bind,src=$PWD/scripts,dst=/checks,readonly" \
  --mount "type=bind,src=$PWD/audit/portsip-url-audit.json,dst=/audit.json,readonly" \
  --mount "type=bind,src=$(command -v node),dst=/usr/local/bin/node,readonly" \
  "$image"
