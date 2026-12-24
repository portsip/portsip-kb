#!/usr/bin/env bash
# Automated 36-Scenario Transaction, Durable Commit, Recovery, Integrity & Security Test Suite
# Runs natively on Linux CI (ubuntu-latest, full POSIX dir_fd/symlink/FIFO checks)
# and Windows Git Bash (with MSYS=winsymlinks:lnk; non-POSIX checks explicitly reported as SKIP).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

if ! python3 --version >/dev/null 2>&1; then
  if python --version >/dev/null 2>&1; then
    python3() { python "$@"; }
    export -f python3
  else
    echo "ERROR: python3 is required to run deploy tests" >&2
    exit 1
  fi
fi

TMP_ROOT="$(mktemp -d)"
trap 'rm -rf "${TMP_ROOT}"' EXIT

export PORTSIP_DEPLOY_ENV="/nonexistent"
export PORTSIP_BASE_DIR="${TMP_ROOT}/portsip-kb"
export PORTSIP_NGINX_REDIRECT_MAP="${TMP_ROOT}/portsip-kb-redirects.map"
export PORTSIP_LOCK_FILE="${TMP_ROOT}/deploy.lock"
export HEALTHCHECK_HOST="support.portsip.com"
export HEALTHCHECK_PORT="443"
export HEALTHCHECK_RETRIES="1"
export KEEP_RELEASES="25"

mkdir -p "${PORTSIP_BASE_DIR}/releases" "${PORTSIP_BASE_DIR}/incoming" "${PORTSIP_BASE_DIR}/builder-staging"

# shellcheck disable=SC1091
source "${REPO_ROOT}/deploy/sync-portsip-kb.sh"

MOCK_FAIL_LN_USED_FILE="${TMP_ROOT}/mock-ln-used"
MOCK_FAIL_RM_TARGET=""

if [[ "$(uname -s)" == MINGW* || "$(uname -s)" == MSYS* ]]; then
  ln() {
    if [[ "$1" == "-sfn" ]]; then
      if [[ "${MOCK_FAIL_LN_TARGET:-}" == "$3" && ! -f "${MOCK_FAIL_LN_USED_FILE}" ]]; then
        : > "${MOCK_FAIL_LN_USED_FILE}"
        return 1
      fi
      command rm -f "$3"
      command ln -s "$2" "$3"
    else
      command ln "$@"
    fi
  }
else
  ln() {
    if [[ "$1" == "-sfn" && "${MOCK_FAIL_LN_TARGET:-}" == "$3" && ! -f "${MOCK_FAIL_LN_USED_FILE}" ]]; then
      : > "${MOCK_FAIL_LN_USED_FILE}"
      return 1
    fi
    command ln "$@"
  }
fi

rm() {
  if [[ -n "${MOCK_FAIL_RM_TARGET:-}" ]]; then
    for arg in "$@"; do
      if [[ "${arg}" == "${MOCK_FAIL_RM_TARGET}" ]]; then
        return 1
      fi
    done
  fi
  command rm "$@"
}

mk_rel() {
  local id="$1"
  local site_url="${2:-https://support.portsip.com}"
  local d="${RELEASES_DIR}/${id}"
  mkdir -p "${d}/build/assets" "${d}/build/openapi"
  echo "map-for-${id}" > "${d}/redirects.map"
  printf '{"releaseId":"%s","siteUrl":"%s"}\n' "${id}" "${site_url}" > "${d}/RELEASE_META.json"
  echo "asset-${id}.js" > "${d}/OWN_ASSETS.txt"
  echo "js-${id}" > "${d}/build/assets/asset-${id}.js"
}

mk_bundle_in_root() {
  local root_dir="$1"
  local id="$2"
  local sha="$3"
  local site_url="$4"
  local add_space_file="${5:-0}"
  local d="${root_dir}/${id}"
  command rm -rf "${d}"
  mkdir -p "${d}/build/assets" "${d}/build/openapi"
  echo "<html>home</html>" > "${d}/build/index.html"
  echo "<html>404</html>" > "${d}/build/404.html"
  echo "js-content-${id}" > "${d}/build/assets/main-${id}.js"
  if [[ "${add_space_file}" == "1" ]]; then
    echo "space-asset" > "${d}/build/assets/diagram (v2) final.png"
  fi
  for spec in v22.2.json v22.3.json v22.5.json v22.6.json v22.8.json v22.9.json v22.9.2.json; do
    echo '{}' > "${d}/build/openapi/${spec}"
  done
  cp "${REPO_ROOT}/deploy/redirects.json" "${d}/redirects.json"
  python3 - "${d}" "${id}" "${sha}" "${site_url}" <<'PY'
import hashlib, json, os, sys
d, rid, sha, url = sys.argv[1:5]
with open(os.path.join(d, 'RELEASE_META.json'), 'w', encoding='utf-8', newline='\n') as f:
    json.dump({'releaseId': rid, 'commit': sha, 'ref': 'refs/heads/main', 'siteUrl': url}, f, indent=2)
    f.write('\n')
files = []
for r, _, fns in os.walk(d, followlinks=False):
    for fn in fns:
        full = os.path.join(r, fn)
        rel = os.path.relpath(full, d).replace('\\', '/')
        if rel == 'SHA256SUMS':
            continue
        files.append((rel, full))
files.sort(key=lambda x: x[0])
with open(os.path.join(d, 'SHA256SUMS'), 'w', encoding='utf-8', newline='\n') as out:
    for rel, full in files:
        h = hashlib.sha256()
        with open(full, 'rb') as fp:
            for chunk in iter(lambda: fp.read(65536), b''):
                h.update(chunk)
        out.write(f'{h.hexdigest()}  {rel}\n')
PY
}

MOCK_NGINX_T=0
MOCK_RELOAD=0
MOCK_HC_FAIL_ID=""
MOCK_FAIL_LN_TARGET=""

nginx() { return "${MOCK_NGINX_T}"; }
systemctl() { return "${MOCK_RELOAD}"; }
run_healthcheck() {
  [[ "$1" == "${MOCK_HC_FAIL_ID}" ]] && return 1
  return 0
}

assert_eq() {
  local label="$1" got="$2" want="$3"
  if [[ "${got}" != "${want}" ]]; then
    echo "FAIL [${label}]: got='${got}' want='${want}'" >&2
    exit 1
  fi
}
rel_name() { [[ -L "$1" ]] && basename "$(readlink -f "$1")" || echo "NONE"; }
map_state() {
  if [[ -L "${NGINX_REDIRECT_MAP}" ]]; then
    basename "$(dirname "$(readlink -f "${NGINX_REDIRECT_MAP}")")"
  elif [[ -f "${NGINX_REDIRECT_MAP}" ]]; then
    cat "${NGINX_REDIRECT_MAP}"
  else
    echo "NONE"
  fi
}

# T1: cmd_status on empty releases dir returns 0
cmd_status >/dev/null
echo "PASS T1: cmd_status returns 0 on empty releases directory"

# T2: First-ever deploy nginx -t failure restores regular file map
echo "ORIG-REGULAR-MAP" > "${NGINX_REDIRECT_MAP}"
mk_rel "20261218-010000-aaaaaaa"
NGINX_T_CALLS=0
nginx() {
  NGINX_T_CALLS=$((NGINX_T_CALLS + 1))
  (( NGINX_T_CALLS == 1 )) && return 1
  return 0
}
MOCK_RELOAD=0; MOCK_HC_FAIL_ID=""; MOCK_FAIL_LN_TARGET=""
( switch_to_release "${RELEASES_DIR}/20261218-010000-aaaaaaa" ) >/dev/null 2>&1 && { echo "FAIL T2"; exit 1; } || true
nginx() { return "${MOCK_NGINX_T}"; }
assert_eq "T2 current" "$(rel_name "${CURRENT_LINK}")" "NONE"
assert_eq "T2 previous" "$(rel_name "${PREVIOUS_LINK}")" "NONE"
assert_eq "T2 map restored" "$(map_state)" "ORIG-REGULAR-MAP"
assert_eq "T2 tx cleaned" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
echo "PASS T2: First-ever deploy nginx -t failure cleanly restores original regular-file map"

# T3: First-ever deploy healthcheck failure removes current symlink
MOCK_NGINX_T=0; MOCK_RELOAD=0; MOCK_HC_FAIL_ID="20261218-010000-aaaaaaa"
( switch_to_release "${RELEASES_DIR}/20261218-010000-aaaaaaa" ) >/dev/null 2>&1 && { echo "FAIL T3"; exit 1; } || true
assert_eq "T3 current removed" "$(rel_name "${CURRENT_LINK}")" "NONE"
assert_eq "T3 map restored" "$(map_state)" "ORIG-REGULAR-MAP"
echo "PASS T3: First-ever deploy healthcheck failure leaves no failed current live"

# T4: Normal deploy B then A (current=A, previous=B)
mk_rel "20261218-010100-bbbbbbb"
MOCK_NGINX_T=0; MOCK_RELOAD=0; MOCK_HC_FAIL_ID=""
switch_to_release "${RELEASES_DIR}/20261218-010100-bbbbbbb" >/dev/null
switch_to_release "${RELEASES_DIR}/20261218-010000-aaaaaaa" >/dev/null
assert_eq "T4 current" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T4 previous" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T4 map" "$(map_state)" "20261218-010000-aaaaaaa"
echo "PASS T4: Normal B->A deploy sets current=A, previous=B, map=A"

# T5: Existing A/B, candidate C fails nginx -t -> A/B/A
mk_rel "20261218-010200-ccccccc"
NGINX_T_CALLS=0
nginx() {
  NGINX_T_CALLS=$((NGINX_T_CALLS + 1))
  (( NGINX_T_CALLS == 1 )) && return 1
  return 0
}
MOCK_RELOAD=0; MOCK_HC_FAIL_ID=""
( switch_to_release "${RELEASES_DIR}/20261218-010200-ccccccc" ) >/dev/null 2>&1 && { echo "FAIL T5"; exit 1; } || true
nginx() { return "${MOCK_NGINX_T}"; }
assert_eq "T5 current" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T5 previous" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T5 map" "$(map_state)" "20261218-010000-aaaaaaa"
assert_eq "T5 tx cleaned" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
echo "PASS T5: Existing A/B + nginx -t failure preserves A/B/A"

# T6: Existing A/B, candidate C fails systemctl reload nginx (first call only) -> A/B/A
RELOAD_CALLS=0
systemctl() {
  RELOAD_CALLS=$((RELOAD_CALLS + 1))
  (( RELOAD_CALLS == 1 )) && return 1
  return 0
}
MOCK_NGINX_T=0; MOCK_HC_FAIL_ID=""
( switch_to_release "${RELEASES_DIR}/20261218-010200-ccccccc" ) >/dev/null 2>&1 && { echo "FAIL T6"; exit 1; } || true
systemctl() { return "${MOCK_RELOAD}"; }
assert_eq "T6 current" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T6 previous" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T6 map" "$(map_state)" "20261218-010000-aaaaaaa"
assert_eq "T6 tx cleaned" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
echo "PASS T6: Existing A/B + reload failure preserves A/B/A and clears tx after verified recovery"

# T7: Existing A/B, candidate C fails healthcheck -> A/B/A
MOCK_NGINX_T=0; MOCK_RELOAD=0; MOCK_HC_FAIL_ID="20261218-010200-ccccccc"
( switch_to_release "${RELEASES_DIR}/20261218-010200-ccccccc" ) >/dev/null 2>&1 && { echo "FAIL T7"; exit 1; } || true
assert_eq "T7 current" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T7 previous" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T7 map" "$(map_state)" "20261218-010000-aaaaaaa"
echo "PASS T7: Existing A/B + healthcheck failure preserves A/B/A"

# T8: Existing A/B, updating current symlink fails -> A/B/A
command rm -f "${MOCK_FAIL_LN_USED_FILE}"
MOCK_NGINX_T=0; MOCK_RELOAD=0; MOCK_HC_FAIL_ID=""; MOCK_FAIL_LN_TARGET="${CURRENT_LINK}"
( switch_to_release "${RELEASES_DIR}/20261218-010200-ccccccc" ) >/dev/null 2>&1 && { echo "FAIL T8"; exit 1; } || true
MOCK_FAIL_LN_TARGET=""; command rm -f "${MOCK_FAIL_LN_USED_FILE}"
assert_eq "T8 current" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T8 previous" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T8 map" "$(map_state)" "20261218-010000-aaaaaaa"
assert_eq "T8 tx cleaned" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
echo "PASS T8: Updating current symlink failure restores full A/B/A"

# T9: Existing A/B, updating previous symlink fails -> full rollback A/B/A
command rm -f "${MOCK_FAIL_LN_USED_FILE}"
MOCK_NGINX_T=0; MOCK_RELOAD=0; MOCK_HC_FAIL_ID=""; MOCK_FAIL_LN_TARGET="${PREVIOUS_LINK}"
( switch_to_release "${RELEASES_DIR}/20261218-010200-ccccccc" ) >/dev/null 2>&1 && { echo "FAIL T9"; exit 1; } || true
MOCK_FAIL_LN_TARGET=""; command rm -f "${MOCK_FAIL_LN_USED_FILE}"
assert_eq "T9 current" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T9 previous" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T9 map" "$(map_state)" "20261218-010000-aaaaaaa"
assert_eq "T9 C not marked activated" "$(test -f "${RELEASES_DIR}/20261218-010200-ccccccc/.activated" && echo yes || echo no)" "no"
assert_eq "T9 tx cleaned" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
echo "PASS T9: Updating previous symlink failure rolls back cleanly to A/B/A"

# T10: Single-generation hashed asset retention (D copies A, NOT grandparent B)
MOCK_NGINX_T=0; MOCK_RELOAD=0; MOCK_HC_FAIL_ID=""
mk_rel "20261218-010300-ddddddd"
switch_to_release "${RELEASES_DIR}/20261218-010300-ddddddd" >/dev/null
assert_eq "T10 parent A copied" "$(test -f "${RELEASES_DIR}/20261218-010300-ddddddd/build/assets/asset-20261218-010000-aaaaaaa.js" && echo yes || echo no)" "yes"
assert_eq "T10 grandparent B skipped" "$(test -f "${RELEASES_DIR}/20261218-010300-ddddddd/build/assets/asset-20261218-010100-bbbbbbb.js" && echo yes || echo no)" "no"
cmd_status >/dev/null
echo "PASS T10: Single-generation asset retention & cmd_status returns 0 with unactivated dirs present"

# T11: Full SHA256SUMS + siteUrl + unverified extra file enforcement
SHA_OK="1111111111111111111111111111111111111111"
mk_bundle_in_root "${INCOMING_DIR}" "20261218-020000-1111111" "${SHA_OK}" "https://support.portsip.com"
import_to_private_staging "${INCOMING_DIR}" "${INCOMING_DIR}/20261218-020000-1111111" "${TMP_ROOT}/stage_ok" "20261218-020000-1111111"
validate_private_staging "${TMP_ROOT}/stage_ok" "20261218-020000-1111111"

cp -a "${TMP_ROOT}/stage_ok" "${TMP_ROOT}/stage_nosum"
command rm -f "${TMP_ROOT}/stage_nosum/SHA256SUMS"
( validate_private_staging "${TMP_ROOT}/stage_nosum" "20261218-020000-1111111" ) >/dev/null 2>&1 && { echo "FAIL T11a"; exit 1; } || true

cp -a "${TMP_ROOT}/stage_ok" "${TMP_ROOT}/stage_extra"
echo "sneaky" > "${TMP_ROOT}/stage_extra/build/sneaky.html"
( validate_private_staging "${TMP_ROOT}/stage_extra" "20261218-020000-1111111" ) >/dev/null 2>&1 && { echo "FAIL T11b"; exit 1; } || true

mk_bundle_in_root "${INCOMING_DIR}" "20261218-020100-1111111" "${SHA_OK}" "https://docs.portsip.com"
import_to_private_staging "${INCOMING_DIR}" "${INCOMING_DIR}/20261218-020100-1111111" "${TMP_ROOT}/stage_wronghost" "20261218-020100-1111111"
( validate_private_staging "${TMP_ROOT}/stage_wronghost" "20261218-020100-1111111" ) >/dev/null 2>&1 && { echo "FAIL T11c"; exit 1; } || true
echo "PASS T11: Private staging enforces full SHA256SUMS, rejects extra files & wrong siteUrl"

# T12: Real run_healthcheck passes valid baseline (404 on unknown), and rejects ONLY wrong 301 host,
# ONLY wrong X-PortSIP-Release header, ONLY wrong releaseId body, and ONLY wrong siteUrl body!
unset -f run_healthcheck
source "${REPO_ROOT}/deploy/sync-portsip-kb.sh"
MOCK_HC_HDR="20261218-020000-1111111"
MOCK_HC_BODY="20261218-020000-1111111"
MOCK_HC_SITE="https://support.portsip.com"
MOCK_HC_LOC="https://support.portsip.com/development-portsip/rest-apis"
curl() {
  local url="${@: -1}"
  local hdr_out="" body_out=""
  local args=("$@")
  for ((i=0; i<${#args[@]}; i++)); do
    [[ "${args[$i]}" == "-D" ]] && hdr_out="${args[$((i+1))]}"
    [[ "${args[$i]}" == "-o" ]] && body_out="${args[$((i+1))]}"
  done
  if [[ "${url}" == *"/release-meta.json" ]]; then
    if [[ -n "${MOCK_HC_PATTERN:-}" ]]; then printf 'm' >> "$TMP_ROOT/meta-probes"; fi
    printf 'HTTP/1.1 200 OK\r\nX-PortSIP-Release: %s\r\n\r\n' "${MOCK_HC_HDR}" > "${hdr_out}"
    printf '{"releaseId":"%s","siteUrl":"%s"}\n' "${MOCK_HC_BODY}" "${MOCK_HC_SITE}" > "${body_out}"
    printf '200'
  elif [[ "${url}" == *"/version-22.1" ]]; then
    if [[ -n "${MOCK_HC_PATTERN:-}" ]]; then
      local round
      round="$(cat "$TMP_ROOT/meta-probes")"
      if [[ "${MOCK_HC_PATTERN:${#round}-1:1}" != g ]]; then
        printf '301 https://support.portsip.com/intentionally-wrong'
        return 0
      fi
    fi
    printf '301 %s' "${MOCK_HC_LOC}"
  elif [[ "${url}" == *"/__portsip_healthcheck_nonexistent_404__" ]]; then
    printf '404'
  elif [[ "${url}" == "https://support.portsip.com/" || "${url}" == "https://support.portsip.com/development-portsip/rest-apis" ]]; then
    printf '200'
  else
    printf '404'
  fi
}
run_healthcheck "20261218-020000-1111111" >/dev/null
MOCK_HC_LOC="https://evil.example.com/development-portsip/rest-apis"
T12_OUT="$(run_healthcheck "20261218-020000-1111111" 2>&1 || true)"
echo "${T12_OUT}" | grep -q "301 Location mismatch" || { echo "FAIL T12a: ${T12_OUT}"; exit 1; }
MOCK_HC_LOC="https://support.portsip.com/development-portsip/rest-apis"
MOCK_HC_HDR="20261218-010000-aaaaaaa"
T12_OUT="$(run_healthcheck "20261218-020000-1111111" 2>&1 || true)"
echo "${T12_OUT}" | grep -q "did not match" || { echo "FAIL T12b: ${T12_OUT}"; exit 1; }
MOCK_HC_HDR="20261218-020000-1111111"
MOCK_HC_BODY="20261218-010000-aaaaaaa"
T12_OUT="$(run_healthcheck "20261218-020000-1111111" 2>&1 || true)"
echo "${T12_OUT}" | grep -q "did not match" || { echo "FAIL T12c: ${T12_OUT}"; exit 1; }
MOCK_HC_BODY="20261218-020000-1111111"
MOCK_HC_SITE="https://docs.portsip.com"
T12_OUT="$(run_healthcheck "20261218-020000-1111111" 2>&1 || true)"
echo "${T12_OUT}" | grep -q "did not match" || { echo "FAIL T12d: ${T12_OUT}"; exit 1; }
MOCK_HC_SITE="https://support.portsip.com"
# One stale redirect after a valid probe must reset the consecutive count.
# Redirections on a different worker cannot be trusted on the next attempt.
(
  HEALTHCHECK_RETRIES=4
  sleep() { :; }
  for MOCK_HC_PATTERN in gbgg bggg gbgb bbbb; do
    : > "$TMP_ROOT/meta-probes"
    if run_healthcheck "$MOCK_HC_HDR" >"$TMP_ROOT/probe.log" 2>&1; then
      case "$MOCK_HC_PATTERN" in
        gbgg) expected=mmmm ;;
        bggg) expected=mmm ;;
        *) echo "FAIL T12e: accepted $MOCK_HC_PATTERN"; exit 1 ;;
      esac
    else
      [[ "$MOCK_HC_PATTERN" == gbgb || "$MOCK_HC_PATTERN" == bbbb ]] || exit 1
      expected=mmmm
    fi
    [[ "$(cat "$TMP_ROOT/meta-probes")" == "$expected" ]] || exit 1
    grep -q '301 Location mismatch' "$TMP_ROOT/probe.log"
  done
  echo "PASS T12e: stale redirect resets the entire check, persistent or alternating failures rejected"
)
echo "PASS T12: Healthcheck passes true baseline & rejects mutated host, header, releaseId, or siteUrl"

run_healthcheck() {
  [[ "$1" == "${MOCK_HC_FAIL_ID}" ]] && return 1
  return 0
}

# T13: redirects.json compiler emits $portsip_active_release & blocks Nginx injection
render_redirects_map "${REPO_ROOT}/deploy/redirects.json" "${TMP_ROOT}/out.map" "20261218-020000-1111111"
grep -q 'default "20261218-020000-1111111";' "${TMP_ROOT}/out.map"
grep -q 'apps-guides/portsip-one-desktop-app;' "${TMP_ROOT}/out.map"
cat > "${TMP_ROOT}/evil.json" <<'EOF'
{"retiredApiPrefixRegex":"^/development-portsip/rest-apis/version-22[.][01](?:/|$)","retiredApiTarget":"/development-portsip/rest-apis","exactRedirects":[{"from":"/a","to":"/b; include /etc/passwd"}]}
EOF
( render_redirects_map "${TMP_ROOT}/evil.json" "${TMP_ROOT}/evil.map" "20261218-020000-1111111" ) >/dev/null 2>&1 && { echo "FAIL T13"; exit 1; } || true
echo "PASS T13: redirects.json compiler emits reload proof map & blocks Nginx injection"

# T14: Interrupted transaction crash recovery (in_progress) -> recovers A/B/A -> deploy E sets previous=A -> rollback returns to A
MOCK_NGINX_T=0; MOCK_RELOAD=0; MOCK_HC_FAIL_ID=""
ln -sfn "${RELEASES_DIR}/20261218-010000-aaaaaaa" "${CURRENT_LINK}"
ln -sfn "${RELEASES_DIR}/20261218-010100-bbbbbbb" "${PREVIOUS_LINK}"
ln -sfn "${RELEASES_DIR}/20261218-010000-aaaaaaa/redirects.map" "${NGINX_REDIRECT_MAP}"
write_activated_marker_atomic "${RELEASES_DIR}/20261218-010000-aaaaaaa" "20261218-010000-aaaaaaa" "https://support.portsip.com"
write_activated_marker_atomic "${RELEASES_DIR}/20261218-010100-bbbbbbb" "20261218-010100-bbbbbbb" "https://support.portsip.com"

command rm -f "${RELEASES_DIR}/20261218-010200-ccccccc/.activated"
write_tx_state_atomic \
  "${RELEASES_DIR}/20261218-010200-ccccccc" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa" \
  "${RELEASES_DIR}/20261218-010100-bbbbbbb" \
  "symlink" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa/redirects.map" \
  "${TX_NULL_SENTINEL}" \
  "in_progress"
ln -sfn "${RELEASES_DIR}/20261218-010200-ccccccc/redirects.map" "${NGINX_REDIRECT_MAP}"
ln -sfn "${RELEASES_DIR}/20261218-010200-ccccccc" "${CURRENT_LINK}"

mk_rel "20261218-010400-eeeeeee"
switch_to_release "${RELEASES_DIR}/20261218-010400-eeeeeee" >/dev/null
assert_eq "T14 current is E" "$(rel_name "${CURRENT_LINK}")" "20261218-010400-eeeeeee"
assert_eq "T14 previous is A" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T14 map is E" "$(map_state)" "20261218-010400-eeeeeee"
cmd_rollback >/dev/null
assert_eq "T14 rollback returned to A" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
echo "PASS T14: Interrupted transaction recovers A/B/A on startup so next deploy sets previous=A & rollback succeeds"

# T15: Double-failure preserves .tx-in-progress and blocks switches until recovery succeeds
MOCK_NGINX_T=0; MOCK_RELOAD=1; MOCK_HC_FAIL_ID=""
( switch_to_release "${RELEASES_DIR}/20261218-010200-ccccccc" ) >/dev/null 2>&1 && { echo "FAIL T15a"; exit 1; } || true
assert_eq "T15 tx preserved" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "yes"
( switch_to_release "${RELEASES_DIR}/20261218-010400-eeeeeee" ) >/dev/null 2>&1 && { echo "FAIL T15b"; exit 1; } || true
assert_eq "T15 tx still preserved" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "yes"
MOCK_RELOAD=0
cmd_recover >/dev/null
assert_eq "T15 tx cleared via recover" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
echo "PASS T15: Double-failure preserves .tx-in-progress and blocks switches until cmd_recover succeeds"

# T16: Zero-byte or malformed .activated marker rejected
mk_rel "20261218-010500-fffffff"
: > "${RELEASES_DIR}/20261218-010500-fffffff/.activated"
is_valid_activated_release "${RELEASES_DIR}/20261218-010500-fffffff" && { echo "FAIL T16a"; exit 1; } || true
echo '{"releaseId":"wrong-id","activatedAt":"2026-12-19T00:00:00Z"}' > "${RELEASES_DIR}/20261218-010500-fffffff/.activated"
is_valid_activated_release "${RELEASES_DIR}/20261218-010500-fffffff" && { echo "FAIL T16b"; exit 1; } || true
echo "PASS T16: Atomic .activated validation rejects zero-byte and mismatched markers"

# T17: Cross-domain rollback guard blocks docs->support rollback
before_t17="$(readlink -f "$PREVIOUS_LINK")"
mk_rel "20261218-010600-9999999" "https://docs.portsip.com"
write_activated_marker_atomic "${RELEASES_DIR}/20261218-010600-9999999" "20261218-010600-9999999" "https://docs.portsip.com"
ln -sfn "${RELEASES_DIR}/20261218-010600-9999999" "${PREVIOUS_LINK}"
( cmd_rollback ) >/dev/null 2>&1 && { echo "FAIL T17"; exit 1; } || true
assert_eq "T17 current unchanged" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T17 previous unchanged" "$(rel_name "$PREVIOUS_LINK")" "20261218-010600-9999999"
ln -sfn "$before_t17" "$PREVIOUS_LINK"
echo "PASS T17: Cross-domain rollback guard blocks docs->support rollback"

# T18: Filenames with spaces pass; reserved .activated rejected; real OS symlink & FIFO rejected on POSIX
SHA_SP="2222222222222222222222222222222222222222"
mk_bundle_in_root "${INCOMING_DIR}" "20261218-020200-2222222" "${SHA_SP}" "https://support.portsip.com" 1
import_to_private_staging "${INCOMING_DIR}" "${INCOMING_DIR}/20261218-020200-2222222" "${TMP_ROOT}/stage_space" "20261218-020200-2222222"
validate_private_staging "${TMP_ROOT}/stage_space" "20261218-020200-2222222"
assert_eq "T18 space file imported" "$(test -f "${TMP_ROOT}/stage_space/build/assets/diagram (v2) final.png" && echo yes || echo no)" "yes"

mk_bundle_in_root "${INCOMING_DIR}" "20261218-020300-2222222" "${SHA_SP}" "https://support.portsip.com"
echo '{"releaseId":"20261218-020300-2222222","activatedAt":"2026-01-01T00:00:00Z"}' > "${INCOMING_DIR}/20261218-020300-2222222/.activated"
( import_to_private_staging "${INCOMING_DIR}" "${INCOMING_DIR}/20261218-020300-2222222" "${TMP_ROOT}/stage_ctrl" "20261218-020300-2222222" ) >/dev/null 2>&1 \
  && { echo "FAIL T18b"; exit 1; } || true

mk_bundle_in_root "${INCOMING_DIR}" "20261218-020400-2222222" "${SHA_SP}" "https://support.portsip.com"
command ln -s /etc/hosts "${INCOMING_DIR}/20261218-020400-2222222/build/evil-link" 2>/dev/null || true
if python3 -c "import os,stat,sys; sys.exit(0 if stat.S_ISLNK(os.lstat(sys.argv[1]).st_mode) else 1)" "${INCOMING_DIR}/20261218-020400-2222222/build/evil-link" 2>/dev/null; then
  if import_to_private_staging "${INCOMING_DIR}" "${INCOMING_DIR}/20261218-020400-2222222" "${TMP_ROOT}/stage_sym" "20261218-020400-2222222" >"$TMP_ROOT/T18c.log" 2>&1; then
    echo "FAIL T18c: unsafe fixture accepted"; exit 1
  fi
  grep -Fq 'Rejected symlink in bundle:' "$TMP_ROOT/T18c.log" || { cat "$TMP_ROOT/T18c.log"; exit 1; }
  mk_bundle_in_root "${INCOMING_DIR}" "20261218-020401-2222222" "${SHA_SP}" "https://support.portsip.com"
  mkfifo "${INCOMING_DIR}/20261218-020401-2222222/build/evil-fifo"
  if import_to_private_staging "${INCOMING_DIR}" "${INCOMING_DIR}/20261218-020401-2222222" "${TMP_ROOT}/stage_fifo" "20261218-020401-2222222" >"$TMP_ROOT/T18d.log" 2>&1; then
    echo "FAIL T18d: unsafe fixture accepted"; exit 1
  fi
  grep -Fq 'Rejected special/non-regular file in bundle:' "$TMP_ROOT/T18d.log" || { cat "$TMP_ROOT/T18d.log"; exit 1; }
  echo "PASS T18: Spaces verified; .activated, real POSIX symlinks & FIFOs rejected via dir_fd"
elif [[ "$(uname -s)" == MINGW* || "$(uname -s)" == MSYS* ]]; then
  echo "PASS T18: Spaces & .activated rejection verified [SKIP T18c/T18d: native POSIX symlink/FIFO requires Linux]"
else
  echo "FAIL T18c: required native symlink fixture unavailable on POSIX" >&2
  exit 1
fi

# T19: Isolated builder-staging activation never touches incoming/
command rm -rf "${INCOMING_DIR:?}"/*
SHA_BLD="3333333333333333333333333333333333333333"
mk_bundle_in_root "${BUILDER_STAGING_DIR}" "20261218-020500-3333333" "${SHA_BLD}" "https://support.portsip.com"
activate_from_root "${BUILDER_STAGING_DIR}" "20261218-020500-3333333" >/dev/null
assert_eq "T19 current activated from builder-staging" "$(rel_name "${CURRENT_LINK}")" "20261218-020500-3333333"
assert_eq "T19 incoming stayed completely empty" "$(ls -A "${INCOMING_DIR}" | wc -l | tr -d ' ')" "0"
echo "PASS T19: Manual builder-staging path activates cleanly without touching incoming/"

# T19b: exercise cmd_deploy itself. Only the checkout and build tools are doubles.
# Run the real builder shell, its -e gate, metadata and packaging in a fresh sandbox.
(
  export MANUAL_TRACE="$TMP_ROOT/manual.trace"
  REPO_DIR="$TMP_ROOT/manual-repo"
  REPO_URL="$TMP_ROOT/no-remote"
  BUILDER_STAGING_DIR="$TMP_ROOT/manual-output"
  mkdir -p "$REPO_DIR"/{.git,deploy,build} "$TMP_ROOT/manual-bin"
  cp "$REPO_ROOT/deploy/redirects.json" "$REPO_DIR/deploy/"
  export PATH="$TMP_ROOT/manual-bin:$PATH"
  cat > "$TMP_ROOT/manual-bin/git" <<'SH'
#!/usr/bin/env bash
if [[ $1 == rev-parse ]]; then printf '%040d\n' 123; fi
SH
  cat > "$TMP_ROOT/manual-bin/npm" <<'SH'
#!/usr/bin/env bash
echo "npm $* $SITE_URL" >> "$MANUAL_TRACE"
SH
  cat > "$TMP_ROOT/manual-bin/node" <<'SH'
#!/usr/bin/env bash
echo "${1##*/} $SITE_URL" >> "$MANUAL_TRACE"
if [[ $1 == */verify-migration.mjs && $FAIL_MIGRATION == 1 ]]; then exit 17; fi
SH
  chmod +x "$TMP_ROOT"/manual-bin/*
  id() { [[ "$1" == "$BUILD_USER" ]]; }
  chown() { :; }
  recover_unfinished_transaction() { :; }
  runuser() {
    [[ $1 == -u && $2 == "$BUILD_USER" && $3 == -- && $4 == env ]] || exit 1
    shift 3
    "$@"
  }
  activate_from_root() {
    [[ $1 == "$BUILDER_STAGING_DIR" && -s $1/$2/SHA256SUMS ]] || exit 1
    echo activated >> "$MANUAL_TRACE"
  }
  export SITE_URL=https://docs.portsip.com FAIL_MIGRATION=1
  host=https://support.portsip.com
  expected="npm ci $host
npm run build $host
verify-phase2.mjs $host
verify-migration.mjs $host"
  if (cmd_deploy "$host") >"$TMP_ROOT/manual.log" 2>&1; then
    echo "FAIL T19b: failed migration gate accepted"; exit 1
  fi
  assert_eq 'T19b both checks use production origin' "$(cat "$MANUAL_TRACE")" "$expected"
  [[ -z "$(ls -A "$BUILDER_STAGING_DIR")" ]]
  : > "$MANUAL_TRACE"
  export FAIL_MIGRATION=0
  cmd_deploy "$host"
  assert_eq 'T19b activation follows migration' "$(cat "$MANUAL_TRACE")" "$expected
activated"
)
echo "PASS T19b: Manual builds use the target origin and abort before packaging on migration failure"

# ==============================================================================
# PHASE 2.2 NEW FAULT-INJECTION TESTS (T20 - T26)
# ==============================================================================

# Reset clean A / B / A baseline
ln -sfn "${RELEASES_DIR}/20261218-010000-aaaaaaa" "${CURRENT_LINK}"
ln -sfn "${RELEASES_DIR}/20261218-010100-bbbbbbb" "${PREVIOUS_LINK}"
ln -sfn "${RELEASES_DIR}/20261218-010000-aaaaaaa/redirects.map" "${NGINX_REDIRECT_MAP}"

# T20 (P0-1a): Removing .tx-in-progress fails AFTER durable commit of C ->
# Journal persists state="committed"; next recover/switch NEVER rolls back C!
MOCK_FAIL_RM_TARGET="${TX_STATE_FILE}"
switch_to_release "${RELEASES_DIR}/20261218-010200-ccccccc" >/dev/null
MOCK_FAIL_RM_TARGET=""
assert_eq "T20 current is C" "$(rel_name "${CURRENT_LINK}")" "20261218-010200-ccccccc"
assert_eq "T20 previous is A" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T20 journal still present" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "yes"
grep -q '"state": "committed"' "${TX_STATE_FILE}"
# Next recovery reconciles committed journal WITHOUT rolling back C!
cmd_recover >/dev/null
assert_eq "T20 C STILL live after recovery" "$(rel_name "${CURRENT_LINK}")" "20261218-010200-ccccccc"
assert_eq "T20 previous STILL A" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T20 journal cleaned" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
echo "PASS T20: Committed journal cleanup failure NEVER rolls back committed C on next run"

# T21 (P0-1b): First-ever deploy with regular-file map + rm .tx-in-progress failure ->
# Backup preserved while journal exists; next run keeps C live & cleans journal + backup!
command rm -f "${CURRENT_LINK}" "${PREVIOUS_LINK}" "${NGINX_REDIRECT_MAP}" "${TX_STATE_FILE}" "${TX_MAP_BACKUP}"
echo "FIRST-DEPLOY-REGULAR-MAP" > "${NGINX_REDIRECT_MAP}"
mk_rel "20261218-030100-1234567"
MOCK_FAIL_RM_TARGET="${TX_STATE_FILE}"
switch_to_release "${RELEASES_DIR}/20261218-030100-1234567" >/dev/null
MOCK_FAIL_RM_TARGET=""
assert_eq "T21 current is live" "$(rel_name "${CURRENT_LINK}")" "20261218-030100-1234567"
assert_eq "T21 backup preserved while journal exists" "$(test -f "${TX_MAP_BACKUP}" && echo yes || echo no)" "yes"
cmd_recover >/dev/null
assert_eq "T21 current NOT removed" "$(rel_name "${CURRENT_LINK}")" "20261218-030100-1234567"
assert_eq "T21 journal cleaned" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
assert_eq "T21 backup cleaned after journal" "$(test -f "${TX_MAP_BACKUP}" && echo yes || echo no)" "no"
echo "PASS T21: First-ever deploy preserves backup while journal exists & never removes committed current"

# T22 (P0-1c): Crash AFTER writing C/.activated, BEFORE state="committed" ->
# Startup recovery rolls back to A/B/A AND removes uncommitted C/.activated!
ln -sfn "${RELEASES_DIR}/20261218-010000-aaaaaaa" "${CURRENT_LINK}"
ln -sfn "${RELEASES_DIR}/20261218-010100-bbbbbbb" "${PREVIOUS_LINK}"
ln -sfn "${RELEASES_DIR}/20261218-010000-aaaaaaa/redirects.map" "${NGINX_REDIRECT_MAP}"
mk_rel "20261218-030200-7654321"
write_tx_state_atomic \
  "${RELEASES_DIR}/20261218-030200-7654321" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa" \
  "${RELEASES_DIR}/20261218-010100-bbbbbbb" \
  "symlink" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa/redirects.map" \
  "${TX_NULL_SENTINEL}" \
  "in_progress"
ln -sfn "${RELEASES_DIR}/20261218-030200-7654321/redirects.map" "${NGINX_REDIRECT_MAP}"
ln -sfn "${RELEASES_DIR}/20261218-030200-7654321" "${CURRENT_LINK}"
ln -sfn "${RELEASES_DIR}/20261218-010000-aaaaaaa" "${PREVIOUS_LINK}"
write_activated_marker_atomic "${RELEASES_DIR}/20261218-030200-7654321" "20261218-030200-7654321" "https://support.portsip.com"
cmd_recover >/dev/null
assert_eq "T22 rolled back to A" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T22 previous restored to B" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T22 uncommitted .activated removed" "$(test -f "${RELEASES_DIR}/20261218-030200-7654321/.activated" && echo yes || echo no)" "no"
echo "PASS T22: Crash after .activated but before durable commit rolls back A/B/A & strips uncommitted .activated"

# T23 (P0-2a): Valid JSON journal MISSING orig_current/orig_previous keys ->
# MUST refuse non-zero and leave A/B/A 100% untouched!
write_tx_state_atomic \
  "${RELEASES_DIR}/20261218-010200-ccccccc" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa" \
  "${RELEASES_DIR}/20261218-010100-bbbbbbb" \
  "symlink" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa/redirects.map" \
  "${TX_NULL_SENTINEL}" \
  "in_progress"
python3 - "${TX_STATE_FILE}" <<'PY'
import json, sys
p = sys.argv[1]
with open(p, 'r', encoding='utf-8') as f:
    d = json.load(f)
del d['orig_current']
del d['orig_previous']
with open(p, 'w', encoding='utf-8') as f:
    json.dump(d, f)
PY
( cmd_recover ) >/dev/null 2>&1 && { echo "FAIL T23 missing keys accepted"; exit 1; } || true
assert_eq "T23 current UNTOUCHED (A)" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T23 previous UNTOUCHED (B)" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T23 map UNTOUCHED (A)" "$(map_state)" "20261218-010000-aaaaaaa"
assert_eq "T23 journal preserved" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "yes"
echo "PASS T23: Missing keys in transaction journal refused non-zero without touching A/B/A"

# T24 (P0-2b): Reject unknown state, missing map backup, and cross-domain orig_current (all pointers untouched!)
# 24a: unknown state
python3 - "${TX_STATE_FILE}" <<'PY'
import json, sys
p = sys.argv[1]
d = {
    'tx_version': 2, 'state': 'bogus_state', 'target_rel': '/x/20261218-010200-ccccccc',
    'target_id': '20261218-010200-ccccccc', 'target_site_url': 'https://support.portsip.com',
    'orig_current': None, 'orig_previous': None, 'orig_map_mode': 'absent',
    'orig_map_target': None, 'orig_map_backup': None,
}
with open(p, 'w', encoding='utf-8') as f:
    json.dump(d, f)
PY
( cmd_recover ) >/dev/null 2>&1 && { echo "FAIL T24a unknown state accepted"; exit 1; } || true
assert_eq "T24a current untouched" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"

# 24b: file mode with missing backup
write_tx_state_atomic \
  "${RELEASES_DIR}/20261218-010200-ccccccc" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa" \
  "${RELEASES_DIR}/20261218-010100-bbbbbbb" \
  "file" \
  "${TX_NULL_SENTINEL}" \
  "${TMP_ROOT}/nonexistent-backup" \
  "in_progress"
( cmd_recover ) >/dev/null 2>&1 && { echo "FAIL T24b missing backup accepted"; exit 1; } || true
assert_eq "T24b current untouched" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"

# 24c: cross-domain orig_current (server switched to docs.portsip.com while orig_current is support.portsip.com)
write_tx_state_atomic \
  "${RELEASES_DIR}/20261218-010200-ccccccc" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa" \
  "${RELEASES_DIR}/20261218-010100-bbbbbbb" \
  "symlink" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa/redirects.map" \
  "${TX_NULL_SENTINEL}" \
  "in_progress"
HEALTHCHECK_HOST="docs.portsip.com"
( cmd_recover ) >/dev/null 2>&1 && { echo "FAIL T24c cross-domain recovery accepted"; exit 1; } || true
HEALTHCHECK_HOST="support.portsip.com"
# Change only the original release. The journal site still matches the server.
mk_rel "20261218-010000-aaaaaaa" "https://docs.portsip.com"
if ( cmd_recover ) >"$TMP_ROOT/t24-origin.log" 2>&1; then
  echo "FAIL T24c: foreign original release accepted"; exit 1
fi
grep -q 'Release ID or site mismatch' "$TMP_ROOT/t24-origin.log"
mk_rel "20261218-010000-aaaaaaa" "https://support.portsip.com"
assert_eq "T24c map untouched" "$(map_state)" "20261218-010000-aaaaaaa"
assert_eq "T24c current untouched" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T24c previous untouched" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
command rm -f "${TX_STATE_FILE}"
echo "PASS T24: Unknown state, missing backup, and cross-domain recovery all refused untouched"

# T25 (P1): Interrupted C/B/C + operator runs cmd_rollback -> recovers A/B/A and STOPS (no double-step to B!)
write_tx_state_atomic \
  "${RELEASES_DIR}/20261218-030200-7654321" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa" \
  "${RELEASES_DIR}/20261218-010100-bbbbbbb" \
  "symlink" \
  "${RELEASES_DIR}/20261218-010000-aaaaaaa/redirects.map" \
  "${TX_NULL_SENTINEL}" \
  "in_progress"
ln -sfn "${RELEASES_DIR}/20261218-030200-7654321/redirects.map" "${NGINX_REDIRECT_MAP}"
ln -sfn "${RELEASES_DIR}/20261218-030200-7654321" "${CURRENT_LINK}"
cmd_rollback >/dev/null
assert_eq "T25 rollback stopped at A (NOT double-stepped to B)" "$(rel_name "${CURRENT_LINK}")" "20261218-010000-aaaaaaa"
assert_eq "T25 previous remained B" "$(rel_name "${PREVIOUS_LINK}")" "20261218-010100-bbbbbbb"
assert_eq "T25 map is A" "$(map_state)" "20261218-010000-aaaaaaa"
echo "PASS T25: cmd_rollback stops after recovering unfinished transaction (zero double-stepping)"

# T26 (P0-1d): If removing .tx-in-progress fails during rollback recovery, backup is preserved & recovery returns non-zero
command rm -f "${CURRENT_LINK}" "${PREVIOUS_LINK}" "${NGINX_REDIRECT_MAP}" "${TX_STATE_FILE}" "${TX_MAP_BACKUP}"
echo "REGULAR-BACKUP-T26" > "${NGINX_REDIRECT_MAP}"
mk_rel "20261218-030300-1234aaa"
MOCK_HC_FAIL_ID="20261218-030300-1234aaa"
MOCK_FAIL_RM_TARGET="${TX_STATE_FILE}"
( switch_to_release "${RELEASES_DIR}/20261218-030300-1234aaa" ) >/dev/null 2>&1 && { echo "FAIL T26"; exit 1; } || true
MOCK_FAIL_RM_TARGET=""; MOCK_HC_FAIL_ID=""
assert_eq "T26 journal preserved on rm failure" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "yes"
assert_eq "T26 map backup preserved on rm failure" "$(test -f "${TX_MAP_BACKUP}" && echo yes || echo no)" "yes"
cmd_recover >/dev/null
assert_eq "T26 journal cleaned on retry" "$(test -f "${TX_STATE_FILE}" && echo yes || echo no)" "no"
assert_eq "T26 backup cleaned on retry" "$(test -f "${TX_MAP_BACKUP}" && echo yes || echo no)" "no"
echo "PASS T26: Rollback journal-removal failure preserves backup & retries cleanly via cmd_recover"

# T27-T36. Exercise both sides of the journal's commit point, including
# failure when the destination is a historical release rather than a new one.
A=20261219-010000-aaaaaaa
B=20261219-010100-bbbbbbb
C=20261219-010200-ccccccc
site="https://$HEALTHCHECK_HOST"
for id in "$A" "$B" "$C"; do mk_rel "$id" "$site"; done
switch_to_release "$RELEASES_DIR/$B" >/dev/null
switch_to_release "$RELEASES_DIR/$A" >/dev/null
cp "$RELEASES_DIR/$B/.activated" "$TMP_ROOT/original-B"
assert_links() {
  assert_eq "$1 current"  "$(rel_name "$CURRENT_LINK")" "$2"
  assert_eq "$1 previous" "$(rel_name "$PREVIOUS_LINK")" "$3"
  assert_eq "$1 map" "$(map_state)" "$2"
}
check_b() {
  is_valid_activated_release "$RELEASES_DIR/$B"
  cmp "$TMP_ROOT/original-B" "$RELEASES_DIR/$B/.activated"
}
pending() {
  write_tx_state_atomic "$RELEASES_DIR/$1" "$2" "$RELEASES_DIR/$B" symlink \
    "$RELEASES_DIR/${3:-$A}/redirects.map" "$TX_NULL_SENTINEL" in_progress
}
reject_snapshot() {
  if ( cmd_recover ) >"$TMP_ROOT/recover.log" 2>&1; then
    echo "FAIL $1: inconsistent recovery snapshot accepted"; exit 1
  fi
  grep -Fq "$2" "$TMP_ROOT/recover.log" || { cat "$TMP_ROOT/recover.log"; exit 1; }
  assert_links "$1" "$A" "$B"
  [[ -f "$TX_STATE_FILE" ]]
  command rm -f "$TX_STATE_FILE"
}

if ( MOCK_HC_FAIL_ID="$B"; cmd_rollback ) >"$TMP_ROOT/failed-rollback" 2>&1; then
  echo "FAIL T27: simulated health failure ignored"; exit 1
fi
grep -Fq 'post-switch healthcheck failed' "$TMP_ROOT/failed-rollback"
assert_links T27 "$A" "$B"
check_b
cmd_rollback >/dev/null
assert_links T27-retry "$B" "$A"
check_b
cmd_rollback >/dev/null
echo "PASS T27: Failed rollback preserves B byte-for-byte and retry succeeds"

pending "$B" "$RELEASES_DIR/$A"
cmd_recover >/dev/null
assert_links T28 "$A" "$B"
check_b
echo "PASS T28: Interrupted rollback to B preserves its original activation"

# Wrap the real Python interpreter only inside a child shell. Each event
# requires a successful write and an observed journal state before injection.
if command python3 --version >/dev/null 2>&1; then
  real_python="$(type -P python3)"
else
  real_python="$(type -P python)"
fi
inject_switch_fault() {
  local event="$1" next_id="$2" rc=0
  (
    python3() {
      "$real_python" "$@" || return $?
      if [[ "$event" == pre_term && "${2:-}" == "$RELEASES_DIR/$next_id" && -f "$RELEASES_DIR/$next_id/.activated" ]] &&
          grep -Fq '"state": "in_progress"' "$TX_STATE_FILE"; then
        : > "$TMP_ROOT/$event"
        kill -TERM "$BASHPID"
      elif [[ "${2:-}" == "$TX_STATE_FILE" && "${!#}" == committed ]] &&
          grep -Fq '"state": "committed"' "$TX_STATE_FILE"; then
        : > "$TMP_ROOT/$event"
        if [[ "$event" == writer_error ]]; then return 1; fi
        kill -TERM "$BASHPID"
      fi
      return 0
    }
    switch_to_release "$RELEASES_DIR/$next_id"
  ) >"$TMP_ROOT/$event.log" 2>&1 || rc=$?
  [[ -f "$TMP_ROOT/$event" ]] || { cat "$TMP_ROOT/$event.log"; echo "Injection missed"; exit 1; }
  if [[ "$event" == writer_error ]]; then
    assert_eq "$event" "$rc" 1
  else
    assert_eq "$event" "$rc" 143
  fi
  cmd_recover >/dev/null
  [[ ! -e "$TX_STATE_FILE" ]]
}

inject_switch_fault post_term "$C"
assert_links T29 "$C" "$A"
is_valid_activated_release "$RELEASES_DIR/$C"
echo "PASS T29: TERM after committed does not undo C"

# The following tests deliberately build invalid records. Restore the
# known-good fixture between them without invoking the operation under test.
ln -sfn "$RELEASES_DIR/$A" "$CURRENT_LINK"
ln -sfn "$RELEASES_DIR/$B" "$PREVIOUS_LINK"
ln -sfn "$RELEASES_DIR/$A/redirects.map" "$NGINX_REDIRECT_MAP"
C=20261219-010300-ddddddd
mk_rel "$C" "$site"

pending "$C" "$TX_NULL_SENTINEL"
reject_snapshot T30 "Previous without current"
echo "PASS T30: Explicit null current with previous is rejected"

mk_rel "$B" "https://docs.portsip.com"
write_activated_marker_atomic "$RELEASES_DIR/$B" "$B" https://docs.portsip.com
pending "$C" "$RELEASES_DIR/$A"
reject_snapshot T31 "Release ID or site mismatch"
mk_rel "$B" "$site"
echo "PASS T31: Cross-domain previous rejected"

command rm -f "$RELEASES_DIR/$B/.activated"
pending "$C" "$RELEASES_DIR/$A"
reject_snapshot T32 ".activated"
cp "$TMP_ROOT/original-B" "$RELEASES_DIR/$B/.activated"
echo "PASS T32: Missing previous marker rejected"

inject_switch_fault pre_term "$C"
assert_links T33 "$A" "$B"
[[ ! -e "$RELEASES_DIR/$C/.activated" ]]
check_b
echo "PASS T33: TERM before commit restores A/B/A and removes fresh marker"

pending "$C" "$RELEASES_DIR/$A" "$B"
reject_snapshot T34 "Map must point"
echo "PASS T34: Map belonging to another release rejected"

command rm -f "$RELEASES_DIR/$B/.activated"
if ( switch_to_release "$RELEASES_DIR/$C" ) >"$TMP_ROOT/preflight.log" 2>&1; then
  echo "FAIL T35: damaged previous accepted"; exit 1
fi
grep -Fq 'Invalid deployment snapshot' "$TMP_ROOT/preflight.log"
assert_links T35 "$A" "$B"
[[ ! -e "$TX_STATE_FILE" && ! -e "$RELEASES_DIR/$C/.activated" ]]
cp "$TMP_ROOT/original-B" "$RELEASES_DIR/$B/.activated"
echo "PASS T35: Invalid baseline refused before journaling or switching"

inject_switch_fault writer_error "$C"
assert_links T36 "$C" "$A"
is_valid_activated_release "$RELEASES_DIR/$C"
echo "PASS T36: Writer failure after replacement retains committed C"
echo "ALL 36 TRANSACTION, DURABLE-COMMIT, RECOVERY, INTEGRITY & SECURITY TESTS PASSED!"
