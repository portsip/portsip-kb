#!/usr/bin/env bash
# PortSIP Knowledge Base — Hardened Transactional Activation, Manual Sync, Recovery & Rollback
# Target OS: Debian 13 (Trixie) + Nginx 1.26+
# Install path: /usr/local/bin/sync-portsip-kb (chown root:root, chmod 755)
#
# Phase 2.3. All mutations share one exclusive lock. A v2 journal is validated
# before the switch and again on recovery, including recovery after a signal.
# An existing previous release owns its marker. Only a fresh activation writes
# a new marker, and only its in_progress recovery may remove that marker.
# The committed journal is the decision point, including on writer errors.

set -euo pipefail

DEPLOY_ENV_FILE="${PORTSIP_DEPLOY_ENV:-/etc/portsip-kb/deploy.env}"
if [[ -f "${DEPLOY_ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  source "${DEPLOY_ENV_FILE}"
fi

BASE_DIR="${PORTSIP_BASE_DIR:-/var/www/portsip-kb}"
INCOMING_DIR="${BASE_DIR}/incoming"
BUILDER_STAGING_DIR="${BASE_DIR}/builder-staging"
RELEASES_DIR="${BASE_DIR}/releases"
REPO_DIR="${BASE_DIR}/repo"
CURRENT_LINK="${BASE_DIR}/current"
PREVIOUS_LINK="${BASE_DIR}/previous"
TX_STATE_FILE="${BASE_DIR}/.tx-in-progress"
TX_MAP_BACKUP="${BASE_DIR}/.tx-map-backup"
NGINX_REDIRECT_MAP="${PORTSIP_NGINX_REDIRECT_MAP:-/etc/nginx/conf.d/portsip-kb-redirects.map}"
LOCK_FILE="${PORTSIP_LOCK_FILE:-/var/lock/portsip-kb-deploy.lock}"
REPO_URL="${PORTSIP_KB_REPO:-https://github.com/portsip/portsip-kb.git}"
BUILD_USER="${BUILD_USER:-docs-builder}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"

HEALTHCHECK_HOST="${HEALTHCHECK_HOST:-docs.portsip.com}"
HEALTHCHECK_ADDR="${HEALTHCHECK_ADDR:-127.0.0.1}"
HEALTHCHECK_PORT="${HEALTHCHECK_PORT:-443}"
HEALTHCHECK_VERIFY_TLS="${HEALTHCHECK_VERIFY_TLS:-1}"
HEALTHCHECK_CURL_CONFIG="${HEALTHCHECK_CURL_CONFIG:-}"
HEALTHCHECK_RETRIES="${HEALTHCHECK_RETRIES:-5}"

TX_NULL_SENTINEL="__NULL__"
RECOVERED_TX_OUTCOME="none"

log() {
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] $*"
}

die() {
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] ERROR: $*" >&2
  exit 1
}

acquire_lock_exclusive() {
  mkdir -p "$(dirname "${LOCK_FILE}")"
  exec 9>"${LOCK_FILE}"
  flock -x -w 120 9 || die "Could not acquire exclusive lock ${LOCK_FILE} within 120s"
}

acquire_lock_shared() {
  mkdir -p "$(dirname "${LOCK_FILE}")"
  exec 9>"${LOCK_FILE}"
  flock -s -w 30 9 || die "Could not acquire shared lock ${LOCK_FILE} within 30s"
}

validate_release_id() {
  local rid="$1"
  [[ "${rid}" =~ ^[0-9]{8}-[0-9]{6}-[0-9a-f]{7}$ ]] \
    || die "Invalid release_id format (expected YYYYMMDD-HHMMSS-<7hex>): ${rid}"
}

validate_site_url_allowlist() {
  local url="$1"
  case "${url}" in
    https://docs.portsip.com|https://support.portsip.com) return 0 ;;
    *) die "Rejected disallowed SITE_URL: ${url}" ;;
  esac
}

# Verify a release directory has a non-empty, structurally valid atomic .activated JSON marker
is_valid_activated_release() {
  local rel_dir="$1"
  [[ -d "${rel_dir}" && ! -L "${rel_dir}" ]] || return 1
  local expected_id
  expected_id="$(basename "${rel_dir}")"
  python3 - "${rel_dir}" "${expected_id}" <<'PY'
import json, os, stat, sys

rel_dir, expected_id = sys.argv[1:3]
marker = os.path.join(rel_dir, '.activated')
try:
    st = os.lstat(marker)
except OSError:
    raise SystemExit(1)
if stat.S_ISLNK(st.st_mode) or not stat.S_ISREG(st.st_mode) or st.st_size == 0:
    raise SystemExit(1)
try:
    with open(marker, 'r', encoding='utf-8') as f:
        data = json.load(f)
except Exception:
    raise SystemExit(1)
if not isinstance(data, dict):
    raise SystemExit(1)
if data.get('releaseId') != expected_id:
    raise SystemExit(1)
if not isinstance(data.get('activatedAt'), str) or not data['activatedAt']:
    raise SystemExit(1)
PY
}

# Atomically write .activated marker via same-directory temp file + fsync + rename
write_activated_marker_atomic() {
  local rel_dir="$1"
  local release_id="$2"
  local site_url="$3"
  python3 - "${rel_dir}" "${release_id}" "${site_url}" <<'PY'
import datetime, json, os, sys

rel_dir, rid, site_url = sys.argv[1:4]
tmp_path = os.path.join(rel_dir, '.activated.tmp')
final_path = os.path.join(rel_dir, '.activated')
payload = {
    'releaseId': rid,
    'siteUrl': site_url,
    'activatedAt': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
}
try:
    fd = os.open(tmp_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o644)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as f:
            json.dump(payload, f, indent=2)
            f.write('\n')
            f.flush()
            os.fsync(f.fileno())
    except Exception:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
        raise
    os.replace(tmp_path, final_path)
    if os.name == 'posix':
        parent = os.open(rel_dir, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(parent)
        finally:
            os.close(parent)
except Exception as exc:
    try:
        os.unlink(tmp_path)
    except OSError:
        pass
    raise SystemExit(f"Atomic .activated write failed: {exc}")
PY
}

# Validate a release's RELEASE_META.json matches expected releaseId and target host siteUrl
validate_release_target_host() {
  local rel_dir="$1"
  local expected_site_url="https://${HEALTHCHECK_HOST}"
  local expected_id
  expected_id="$(basename "${rel_dir}")"
  python3 - "${rel_dir}" "${expected_id}" "${expected_site_url}" <<'PY'
import json, os, re, sys

rel_dir, expected_id, expected_site_url = sys.argv[1:4]
meta_path = os.path.join(rel_dir, 'RELEASE_META.json')
if not os.path.isfile(meta_path):
    raise SystemExit(f"Missing RELEASE_META.json in {rel_dir}")
with open(meta_path, 'r', encoding='utf-8') as f:
    meta = json.load(f)
rid = meta.get('releaseId', '')
site_url = meta.get('siteUrl', '')
if rid != expected_id:
    raise SystemExit(f"RELEASE_META.json releaseId mismatch: {rid!r} != {expected_id!r}")
if site_url != expected_site_url:
    raise SystemExit(f"Cross-domain release rejected: release siteUrl={site_url!r}, server={expected_site_url!r}")
commit = meta.get('commit', '')
if commit and not re.fullmatch(r'[0-9a-f]{40}', commit):
    raise SystemExit(f"Invalid commit SHA in RELEASE_META.json: {commit!r}")
PY
}

# Atomically write persistent JSON transaction journal (tx_version=2) with explicit null vs string
write_tx_state_atomic() {
  local target_rel="$1"
  local orig_current="$2"
  local orig_previous="$3"
  local orig_map_mode="$4"
  local orig_map_target="$5"
  local orig_map_backup="$6"
  local state="$7"
  local target_site_url="https://${HEALTHCHECK_HOST}"
  local target_id
  target_id="$(basename "${target_rel}")"

  python3 - "${TX_STATE_FILE}" "${TX_NULL_SENTINEL}" "${target_rel}" "${target_id}" "${target_site_url}" \
    "${orig_current}" "${orig_previous}" "${orig_map_mode}" "${orig_map_target}" "${orig_map_backup}" "${state}" <<'PY'
import datetime, json, os, sys

(
    tx_file, sentinel, target_rel, target_id, target_site_url,
    orig_cur, orig_prev, map_mode, map_target, map_backup, state,
) = sys.argv[1:12]

if state not in ('in_progress', 'committed'):
    raise SystemExit(f"Invalid transaction state: {state!r}")
if map_mode not in ('symlink', 'file', 'absent'):
    raise SystemExit(f"Invalid orig_map_mode: {map_mode!r}")

def to_nullable(v):
    return None if (v == sentinel or v == '') else v

tmp = tx_file + '.tmp'
payload = {
    'tx_version': 2,
    'state': state,
    'target_rel': target_rel,
    'target_id': target_id,
    'target_site_url': target_site_url,
    'orig_current': to_nullable(orig_cur),
    'orig_previous': to_nullable(orig_prev),
    'orig_map_mode': map_mode,
    'orig_map_target': to_nullable(map_target),
    'orig_map_backup': to_nullable(map_backup),
    'updatedAt': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
}
fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
try:
    with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(payload, f, indent=2)
        f.write('\n')
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, tx_file)
    if os.name == 'posix':
        parent = os.open(os.path.dirname(tx_file), os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(parent)
        finally:
            os.close(parent)
except Exception:
    try:
        os.unlink(tmp)
    except OSError:
        pass
    raise
PY
}

# Persist affected directory entries on Linux. The seed map is copied before
# the first journal write. Make that copy durable before mutating the live map.
sync_tx_paths() {
  python3 - "$@" <<'PY'
import os, sys
if os.name == 'posix':
    for path in dict.fromkeys(sys.argv[1:]):
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
PY
}

# Remove transaction journal FIRST; only remove map backup after journal deletion succeeds.
# Never ignores journal deletion errors (eliminates P0-1 partial cleanup / backup loss).
cleanup_tx_files_strict() {
  local map_backup="$1"
  if [[ -e "${TX_STATE_FILE}" || -L "${TX_STATE_FILE}" ]]; then
    if ! rm -f "${TX_STATE_FILE}"; then
      log "CRITICAL ALERT: Failed to remove transaction journal ${TX_STATE_FILE}; preserving backup!"
      return 1
    fi
    sync_tx_paths "${BASE_DIR}" || return 1
  fi
  if [[ -n "${map_backup}" && "${map_backup}" != "${TX_NULL_SENTINEL}" && -f "${map_backup}" ]]; then
    rm -f "${map_backup}" || log "WARN: Failed to remove obsolete map backup ${map_backup}"
  fi
  return 0
}

# Safely import <source_root>/<expected_id> into a root-owned 0700 private staging dir.
# On POSIX/Linux: walks strictly via dir_fd + O_DIRECTORY | O_NOFOLLOW and copies bytes
# directly from each fstat-verified file descriptor (eliminating path-reopen TOCTOU).
# Rejects symlinks, special files, walk errors, and reserved server control filenames.
import_to_private_staging() {
  local source_root="$1"
  local src_dir="$2"
  local staging_dir="$3"
  local expected_id="$4"

  python3 - "${source_root}" "${src_dir}" "${staging_dir}" "${expected_id}" <<'PY'
import os, stat, sys

source_root, src_dir, staging_dir, expected_id = sys.argv[1:5]

if not expected_id or '/' in expected_id or '\\' in expected_id or expected_id in ('.', '..'):
    raise SystemExit(f"Invalid release id for import: {expected_id!r}")

RESERVED_CONTROL_FILES = {
    '.activated',
    '.activated.tmp',
    '.tx-in-progress',
    '.tx-in-progress.tmp',
    '.tx-map-backup',
    'OWN_ASSETS.txt',
    'redirects.map',
}

root_real = os.path.realpath(source_root)
src_real = os.path.realpath(src_dir)
if src_real != os.path.join(root_real, expected_id):
    raise SystemExit(f"Source path escape detected: {src_real} not directly under {root_real}")

os.makedirs(staging_dir, mode=0o700, exist_ok=False)

def copy_fd_to_file(src_fd, dst_path):
    dst_flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, 'O_BINARY', 0)
    dst_fd = os.open(dst_path, dst_flags, 0o600)
    try:
        with os.fdopen(src_fd, 'rb', closefd=False) as rf, os.fdopen(dst_fd, 'wb', closefd=False) as wf:
            while True:
                chunk = rf.read(65536)
                if not chunk:
                    break
                wf.write(chunk)
    finally:
        os.close(dst_fd)

USE_DIR_FD = (
    hasattr(os, 'O_NOFOLLOW')
    and hasattr(os, 'O_DIRECTORY')
    and (os.open in getattr(os, 'supports_dir_fd', set()))
    and (os.stat in getattr(os, 'supports_dir_fd', set()))
    and (os.stat in getattr(os, 'supports_follow_symlinks', set()))
    and (os.listdir in getattr(os, 'supports_fd', set()))
)

if os.name != 'nt' and not USE_DIR_FD:
    raise SystemExit("POSIX import requires directory descriptors and no-follow stat support")
if USE_DIR_FD:
    O_DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    O_FILE_FLAGS = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK

    root_fd = os.open(root_real, O_DIR_FLAGS)
    try:
        top_fd = os.open(expected_id, O_DIR_FLAGS, dir_fd=root_fd)
    finally:
        os.close(root_fd)

    def copy_tree_fd(cur_dir_fd, dst_dir):
        st_dir = os.fstat(cur_dir_fd)
        if not stat.S_ISDIR(st_dir.st_mode):
            raise SystemExit("Opened source directory descriptor is not a directory")
        for name in os.listdir(cur_dir_fd):
            if name in ('.', '..') or '/' in name or '\\' in name:
                raise SystemExit(f"Unsafe entry name in bundle: {name!r}")
            if name in RESERVED_CONTROL_FILES:
                raise SystemExit(f"Rejected reserved server control file in bundle: {name!r}")
            st_l = os.stat(name, dir_fd=cur_dir_fd, follow_symlinks=False)
            if stat.S_ISLNK(st_l.st_mode):
                raise SystemExit(f"Rejected symlink in bundle: {name!r}")
            dst_entry = os.path.join(dst_dir, name)
            if stat.S_ISDIR(st_l.st_mode):
                os.makedirs(dst_entry, mode=0o700, exist_ok=False)
                sub_fd = os.open(name, O_DIR_FLAGS, dir_fd=cur_dir_fd)
                try:
                    st_sub = os.fstat(sub_fd)
                    if not stat.S_ISDIR(st_sub.st_mode) or (st_sub.st_dev, st_sub.st_ino) != (st_l.st_dev, st_l.st_ino):
                        raise SystemExit(f"Directory swap/TOCTOU detected for {name!r}")
                    copy_tree_fd(sub_fd, dst_entry)
                finally:
                    os.close(sub_fd)
            elif stat.S_ISREG(st_l.st_mode):
                file_fd = os.open(name, O_FILE_FLAGS, dir_fd=cur_dir_fd)
                try:
                    st_f = os.fstat(file_fd)
                    if not stat.S_ISREG(st_f.st_mode) or (st_f.st_dev, st_f.st_ino) != (st_l.st_dev, st_l.st_ino):
                        raise SystemExit(f"File swap/TOCTOU detected for {name!r}")
                    copy_fd_to_file(file_fd, dst_entry)
                finally:
                    os.close(file_fd)
            else:
                raise SystemExit(f"Rejected special/non-regular file in bundle: {name!r}")

    try:
        copy_tree_fd(top_fd, staging_dir)
    finally:
        os.close(top_fd)
else:
    st_top = os.lstat(src_real)
    if stat.S_ISLNK(st_top.st_mode) or not stat.S_ISDIR(st_top.st_mode):
        raise SystemExit(f"Source is not a real directory: {src_real}")

    def on_walk_err(err):
        raise SystemExit(f"Directory traversal error during import: {err}")

    for root, dirs, files in os.walk(src_real, followlinks=False, onerror=on_walk_err):
        rel_root = os.path.relpath(root, src_real)
        dst_root = staging_dir if rel_root == '.' else os.path.join(staging_dir, rel_root)
        if rel_root != '.':
            os.makedirs(dst_root, mode=0o700, exist_ok=False)
        for d in list(dirs):
            if d in RESERVED_CONTROL_FILES:
                raise SystemExit(f"Rejected reserved control directory in bundle: {d!r}")
            p = os.path.join(root, d)
            st = os.lstat(p)
            if stat.S_ISLNK(st.st_mode) or not stat.S_ISDIR(st.st_mode):
                raise SystemExit(f"Rejected symlink or non-directory in bundle: {p}")
        for f in files:
            if f in RESERVED_CONTROL_FILES:
                raise SystemExit(f"Rejected reserved server control file in bundle: {f!r}")
            p = os.path.join(root, f)
            st_l = os.lstat(p)
            if stat.S_ISLNK(st_l.st_mode) or not stat.S_ISREG(st_l.st_mode):
                raise SystemExit(f"Rejected symlink or non-regular file in bundle: {p}")
            fd = os.open(p, os.O_RDONLY | getattr(os, 'O_BINARY', 0))
            try:
                st_f = os.fstat(fd)
                if not stat.S_ISREG(st_f.st_mode):
                    raise SystemExit(f"Opened handle is not a regular file: {p}")
                copy_fd_to_file(fd, os.path.join(dst_root, f))
            finally:
                os.close(fd)
PY
}

# Strict verification on the private root-owned staging copy (zero TOCTOU)
validate_private_staging() {
  local staging_dir="$1"
  local expected_id="$2"
  local expected_site_url="https://${HEALTHCHECK_HOST}"

  python3 - "${staging_dir}" "${expected_id}" "${expected_site_url}" <<'PY'
import hashlib, json, os, re, sys

staging, expected_id, expected_site_url = sys.argv[1:4]
sums_path = os.path.join(staging, 'SHA256SUMS')
if not os.path.isfile(sums_path):
    raise SystemExit("Mandatory SHA256SUMS file is missing")

expected_hashes = {}
line_re = re.compile(r'^([0-9a-f]{64}) [ *](.+)$')
with open(sums_path, 'r', encoding='utf-8') as f:
    for idx, raw in enumerate(f, 1):
        line = raw.rstrip('\r\n')
        if not line:
            continue
        m = line_re.match(line)
        if not m:
            raise SystemExit(f"Malformed SHA256SUMS line {idx}: {line!r}")
        digest, rel = m.group(1), m.group(2)
        if rel.startswith('./'):
            rel = rel[2:]
        if rel.startswith('/') or rel.startswith('\\') or '..' in rel.split('/'):
            raise SystemExit(f"Unsafe path in SHA256SUMS: {rel!r}")
        if rel in expected_hashes:
            raise SystemExit(f"Duplicate entry in SHA256SUMS: {rel!r}")
        expected_hashes[rel] = digest

actual_files = set()
for root, _, files in os.walk(staging, followlinks=False):
    for fn in files:
        full = os.path.join(root, fn)
        rel = os.path.relpath(full, staging).replace('\\', '/')
        if rel == 'SHA256SUMS':
            continue
        actual_files.add(rel)

missing = sorted(set(expected_hashes.keys()) - actual_files)
extra = sorted(actual_files - set(expected_hashes.keys()))
if missing:
    raise SystemExit(f"Files listed in SHA256SUMS missing from bundle ({len(missing)}): {missing[:5]}")
if extra:
    raise SystemExit(f"Unverified extra files not covered by SHA256SUMS ({len(extra)}): {extra[:5]}")

for rel, want in expected_hashes.items():
    full = os.path.join(staging, rel)
    h = hashlib.sha256()
    with open(full, 'rb') as fp:
        for chunk in iter(lambda: fp.read(65536), b''):
            h.update(chunk)
    got = h.hexdigest()
    if got != want:
        raise SystemExit(f"SHA256 mismatch for {rel}: got={got} want={want}")

required = [
    'RELEASE_META.json',
    'redirects.json',
    'build/index.html',
    'build/404.html',
    'build/openapi/v22.2.json',
    'build/openapi/v22.3.json',
    'build/openapi/v22.5.json',
    'build/openapi/v22.6.json',
    'build/openapi/v22.8.json',
    'build/openapi/v22.9.json',
    'build/openapi/v22.9.2.json',
]
for req in required:
    if req not in actual_files:
        raise SystemExit(f"Missing mandatory bundle file: {req}")

with open(os.path.join(staging, 'RELEASE_META.json'), 'r', encoding='utf-8') as f:
    meta = json.load(f)

rid = meta.get('releaseId', '')
commit = meta.get('commit', '')
ref = meta.get('ref', '')
site_url = meta.get('siteUrl', '')

if rid != expected_id:
    raise SystemExit(f"RELEASE_META.json releaseId mismatch: {rid!r} != {expected_id!r}")
if not re.fullmatch(r'[0-9a-f]{40}', commit):
    raise SystemExit(f"Invalid commit SHA in RELEASE_META.json: {commit!r}")
if not rid.endswith('-' + commit[:7]):
    raise SystemExit(f"releaseId suffix does not match commit SHA: {rid!r} vs {commit[:7]!r}")
if ref != 'refs/heads/main':
    raise SystemExit(f"Rejected non-main ref in RELEASE_META.json: {ref!r}")
if site_url != expected_site_url:
    raise SystemExit(f"Target siteUrl mismatch: bundle={site_url!r} server={expected_site_url!r}")
PY
}

# Compile redirects.json -> trusted redirects.map INCLUDING $portsip_active_release
render_redirects_map() {
  local json_path="$1"
  local out_map="$2"
  local release_id="${3:-unknown}"
  [[ -f "${json_path}" ]] || die "Missing redirects.json at ${json_path}"

  python3 - "${json_path}" "${out_map}" "${release_id}" <<'PY'
import json, re, sys

src, dst, release_id = sys.argv[1:4]
if not re.fullmatch(r'[A-Za-z0-9._-]+', release_id):
    raise SystemExit(f"Invalid release_id for Nginx map: {release_id!r}")

with open(src, 'r', encoding='utf-8') as f:
    data = json.load(f)

SAFE_PATH = re.compile(r'^/[A-Za-z0-9._/~%-]+$')
SAFE_RETIRED_REGEX = r'^/development-portsip/rest-apis/version-22[.][01](?:/|$)'

retired_re = data.get('retiredApiPrefixRegex', '')
retired_target = data.get('retiredApiTarget', '')
if retired_re != SAFE_RETIRED_REGEX:
    raise SystemExit(f"Rejected unexpected retiredApiPrefixRegex: {retired_re!r}")
if not SAFE_PATH.match(retired_target) or '..' in retired_target:
    raise SystemExit(f"Rejected unsafe retiredApiTarget: {retired_target!r}")

lines = [
    '# Auto-generated by root sync-portsip-kb from validated redirects.json',
    'map $uri $portsip_active_release {',
    f'    default "{release_id}";',
    '}',
    '',
    'map $uri $portsip_redirect_target {',
    '    default "";',
    f'    ~{retired_re} {retired_target};',
]

seen = set()
for item in data.get('exactRedirects', []):
    frm = item.get('from', '')
    to = item.get('to', '')
    if not SAFE_PATH.match(frm) or not SAFE_PATH.match(to):
        raise SystemExit(f"Rejected unsafe redirect path: {frm!r} -> {to!r}")
    if '..' in frm or '..' in to or frm == to:
        raise SystemExit(f"Rejected invalid redirect path: {frm!r} -> {to!r}")
    if frm in seen:
        raise SystemExit(f"Duplicate redirect source: {frm!r}")
    seen.add(frm)
    lines.append(f'    {frm} {to};')

lines.append('}')
lines.append('')

with open(dst, 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(lines))
PY
}

record_own_assets() {
  local rel_dir="$1"
  if [[ -d "${rel_dir}/build/assets" ]]; then
    (cd "${rel_dir}/build/assets" && find . -type f | sed 's|^\./||' | sort) > "${rel_dir}/OWN_ASSETS.txt"
  else
    : > "${rel_dir}/OWN_ASSETS.txt"
  fi
}

preserve_one_gen_assets() {
  local prev_rel="$1"
  local new_rel="$2"
  [[ -n "${prev_rel}" && "${prev_rel}" != "${TX_NULL_SENTINEL}" && -f "${prev_rel}/OWN_ASSETS.txt" ]] || return 0
  [[ -d "${prev_rel}/build/assets" && -d "${new_rel}/build/assets" ]] || return 0

  while IFS= read -r rel_asset; do
    [[ -z "${rel_asset}" ]] && continue
    [[ "${rel_asset}" == *".."* ]] && continue
    local src_file="${prev_rel}/build/assets/${rel_asset}"
    local dst_file="${new_rel}/build/assets/${rel_asset}"
    if [[ -f "${src_file}" && ! -f "${dst_file}" ]]; then
      mkdir -p "$(dirname "${dst_file}")" || return 1
      cp -p "${src_file}" "${dst_file}" || return 1
    fi
  done < "${prev_rel}/OWN_ASSETS.txt"
}

expected_origin() {
  if [[ "${HEALTHCHECK_PORT}" == "443" ]]; then
    echo "https://${HEALTHCHECK_HOST}"
  else
    echo "https://${HEALTHCHECK_HOST}:${HEALTHCHECK_PORT}"
  fi
}

run_healthcheck() {
  local expected_release_id="$1"
  if [[ "${SKIP_HEALTHCHECK:-0}" == "1" ]]; then
    log "Healthcheck skipped via SKIP_HEALTHCHECK=1"
    return 0
  fi

  # A graceful reload can send successive fresh connections to different
  # workers. Repeat the entire set, including the release header and body.
  # A stale redirect invalidates the round, including any prior success.
  local attempt=0 consecutive=0 required=2
  if (( HEALTHCHECK_RETRIES == 1 )); then required=1; fi
  while (( attempt < HEALTHCHECK_RETRIES )); do
    attempt=$((attempt + 1))
    if check_release_once "$expected_release_id"; then
      consecutive=$((consecutive + 1))
      if (( consecutive >= required )); then
        log "Healthcheck PASSED (release=$expected_release_id, siteUrl & Nginx reload verified, consecutive=$consecutive)"
        return 0
      fi
    else
      consecutive=0
    fi
    if (( attempt < HEALTHCHECK_RETRIES )); then sleep 0.5; fi
  done
  log "Healthcheck FAILED: $expected_release_id did not stabilize in $attempt rounds"
  return 1
}

check_release_once() {
  local expected_release_id="$1"
  local expected_site_url="https://${HEALTHCHECK_HOST}"
  local curl_opts=(-sS --max-time 10 -H "Connection: close" --resolve "${HEALTHCHECK_HOST}:${HEALTHCHECK_PORT}:${HEALTHCHECK_ADDR}")
  if [[ "${HEALTHCHECK_VERIFY_TLS}" != "1" ]]; then
    curl_opts+=(-k)
  fi
  if [[ -n "${HEALTHCHECK_CURL_CONFIG}" && -f "${HEALTHCHECK_CURL_CONFIG}" ]]; then
    curl_opts+=(-K "${HEALTHCHECK_CURL_CONFIG}")
  fi

  local origin
  origin="$(expected_origin)"
  local base_url="${origin}"

  local hdr_file body_file code_meta hdr_rel body_ok=0
  hdr_file="$(mktemp /tmp/portsip-hc-hdr.XXXXXX)" || return 1
  body_file="$(mktemp /tmp/portsip-hc-body.XXXXXX)" || { rm -f "$hdr_file"; return 1; }
  code_meta="$(curl "${curl_opts[@]}" -D "${hdr_file}" -o "${body_file}" -w '%{http_code}' "${base_url}/release-meta.json" || echo "000")"
  hdr_rel="$(grep -i '^x-portsip-release:' "${hdr_file}" | tail -n 1 | cut -d':' -f2- | tr -d ' \r\n' || true)"
  if [[ "${code_meta}" == "200" ]] && python3 - "${body_file}" "${expected_release_id}" "${expected_site_url}" <<'PY'
import json, sys
body_path, want_id, want_site = sys.argv[1:4]
try:
    with open(body_path, 'r', encoding='utf-8') as f:
        d = json.load(f)
except Exception:
    raise SystemExit(1)
if d.get('releaseId') != want_id or d.get('siteUrl') != want_site:
    raise SystemExit(1)
PY
  then
    body_ok=1
  fi
  rm -f "${hdr_file}" "${body_file}" || return 1
  if [[ "$body_ok" != "1" || "$hdr_rel" != "$expected_release_id" ]]; then
    log "Healthcheck FAILED: release-meta.json (releaseId/siteUrl) or X-PortSIP-Release header did not match ${expected_release_id} / ${expected_site_url}"
    return 1
  fi

  local code_home
  code_home="$(curl "${curl_opts[@]}" -o /dev/null -w '%{http_code}' "${base_url}/" || echo "000")"
  [[ "${code_home}" == "200" ]] || { log "Healthcheck FAILED: / returned ${code_home}"; return 1; }

  local redir_out
  redir_out="$(curl "${curl_opts[@]}" -o /dev/null -w '%{http_code} %{redirect_url}' "${base_url}/development-portsip/rest-apis/version-22.1" || echo "000 ")"
  local code_301="${redir_out%% *}"
  local loc_301="${redir_out#* }"
  local want_loc="${origin}/development-portsip/rest-apis"
  [[ "${code_301}" == "301" ]] || { log "Healthcheck FAILED: retired v22.1 returned ${code_301}"; return 1; }
  [[ "${loc_301}" == "${want_loc}" ]] || { log "Healthcheck FAILED: 301 Location mismatch: got='${loc_301}' want='${want_loc}'"; return 1; }

  local code_target
  code_target="$(curl "${curl_opts[@]}" -o /dev/null -w '%{http_code}' "${loc_301}" || echo "000")"
  [[ "${code_target}" == "200" ]] || { log "Healthcheck FAILED: 301 target ${loc_301} returned ${code_target}"; return 1; }

  local code_404
  code_404="$(curl "${curl_opts[@]}" -o /dev/null -w '%{http_code}' "${base_url}/__portsip_healthcheck_nonexistent_404__" || echo "000")"
  [[ "${code_404}" == "404" ]] || { log "Healthcheck FAILED: bogus path returned ${code_404}"; return 1; }

  return 0
}

prune_old_releases() {
  local active_real=""
  local prev_real=""
  [[ -L "${CURRENT_LINK}" ]] && active_real="$(readlink -f "${CURRENT_LINK}")"
  [[ -L "${PREVIOUS_LINK}" ]] && prev_real="$(readlink -f "${PREVIOUS_LINK}")"

  local -a activated_dirs=()
  shopt -s nullglob
  for d in "${RELEASES_DIR}"/*; do
    if is_valid_activated_release "${d}"; then
      activated_dirs+=("${d}")
    fi
  done
  shopt -u nullglob

  (( ${#activated_dirs[@]} > KEEP_RELEASES )) || return 0

  mapfile -t sorted_dirs < <(ls -1dt "${activated_dirs[@]}")
  local idx=0
  for dir in "${sorted_dirs[@]}"; do
    idx=$((idx + 1))
    if (( idx <= KEEP_RELEASES )); then
      continue
    fi
    local real_dir
    real_dir="$(readlink -f "${dir}")"
    if [[ "${real_dir}" == "${active_real}" || "${real_dir}" == "${prev_real}" ]]; then
      log "Protecting active/previous release from pruning: ${dir}"
      continue
    fi
    log "Pruning old activated release: ${dir}"
    rm -rf "${dir}" || log "WARN: Failed to prune old release ${dir}"
  done
  return 0
}

# Shared transactional restore primitive used by BOTH in-flight rollback AND startup recovery.
# Never removes TX_MAP_BACKUP until TX_STATE_FILE is confirmed removed.
# The validator supplies a cleanup target only for a fresh activation.
execute_transaction_restore() {
  local reason="$1"
  local orig_current="$2"
  local orig_previous="$3"
  local orig_map_mode="$4"
  local orig_map_target="$5"
  local orig_map_backup="$6"
  local uncommitted_target="${7:-}"

  [[ "${orig_current}" == "${TX_NULL_SENTINEL}" ]] && orig_current=""
  [[ "${orig_previous}" == "${TX_NULL_SENTINEL}" ]] && orig_previous=""
  [[ "${orig_map_target}" == "${TX_NULL_SENTINEL}" ]] && orig_map_target=""
  [[ "${orig_map_backup}" == "${TX_NULL_SENTINEL}" ]] && orig_map_backup=""
  [[ "${uncommitted_target}" == "${TX_NULL_SENTINEL}" ]] && uncommitted_target=""

  log "TRANSACTION ROLLBACK triggered (${reason})"
  local restore_rc=0

  case "${orig_map_mode}" in
    symlink)
      if [[ -n "${orig_map_target}" && -f "${orig_map_target}" ]]; then
        ln -sfn "${orig_map_target}" "${NGINX_REDIRECT_MAP}" || restore_rc=1
      else
        log "CRITICAL ALERT: Original symlink map target missing at ${orig_map_target}"
        restore_rc=1
      fi
      ;;
    file)
      if [[ -n "${orig_map_backup}" && -f "${orig_map_backup}" ]]; then
        rm -f "${NGINX_REDIRECT_MAP}" && cp -p "${orig_map_backup}" "${NGINX_REDIRECT_MAP}" &&
          sync_tx_paths "$NGINX_REDIRECT_MAP" || restore_rc=1
      else
        log "CRITICAL ALERT: Original regular-file map backup missing at ${orig_map_backup}"
        restore_rc=1
      fi
      ;;
    absent)
      rm -f "${NGINX_REDIRECT_MAP}" || restore_rc=1
      ;;
    *)
      log "CRITICAL ALERT: Unknown orig_map_mode '${orig_map_mode}'"
      restore_rc=1
      ;;
  esac

  if [[ -n "${orig_current}" ]]; then
    ln -sfn "${orig_current}" "${CURRENT_LINK}" || restore_rc=1
  else
    rm -f "${CURRENT_LINK}" || restore_rc=1
  fi

  if [[ -n "${orig_previous}" ]]; then
    ln -sfn "${orig_previous}" "${PREVIOUS_LINK}" || restore_rc=1
  else
    rm -f "${PREVIOUS_LINK}" || restore_rc=1
  fi

  if [[ -n "${uncommitted_target}" && "${uncommitted_target}" != "${orig_current}" &&
        "${uncommitted_target}" != "${orig_previous}" && -d "${uncommitted_target}" ]]; then
    rm -f "${uncommitted_target}/.activated" "${uncommitted_target}/.activated.tmp" || restore_rc=1
    sync_tx_paths "${uncommitted_target}" || restore_rc=1
  fi
  sync_tx_paths "${BASE_DIR}" "$(dirname "${NGINX_REDIRECT_MAP}")" || restore_rc=1

  if nginx -t >/dev/null 2>&1 && systemctl reload nginx >/dev/null 2>&1; then
    if [[ -n "${orig_current}" ]]; then
      local orig_id
      orig_id="$(basename "${orig_current}")"
      if run_healthcheck "${orig_id}"; then
        log "Rollback recovery verified healthy on ${orig_id}"
      else
        log "CRITICAL ALERT: Rollback restored ${orig_id} but post-rollback healthcheck FAILED!"
        restore_rc=1
      fi
    else
      log "First-ever deploy rolled back cleanly; no live current symlink left active."
    fi
  else
    log "CRITICAL ALERT: Failed to test/reload Nginx during rollback recovery!"
    restore_rc=1
  fi

  if (( restore_rc == 0 )); then
    if ! cleanup_tx_files_strict "${orig_map_backup}"; then
      restore_rc=1
    fi
  fi

  if (( restore_rc != 0 )); then
    log "CRITICAL ALERT: Recovery incomplete — PRESERVING ${TX_STATE_FILE} and map backup to block unsafe switches!"
    log "Operator recovery: inspect ${TX_STATE_FILE}, fix Nginx/permissions, then run 'sync-portsip-kb recover' (never double-rollback)."
  fi

  return "${restore_rc}"
}

# Validate the same invariants before publishing a journal and before replay.
# For v2, the only valid pre-existing destination is the snapshot's previous
# release. Derive marker ownership from that identity, never from a marker
# observed after a crash (a fresh candidate may already have written one).
validate_tx_snapshot() {
  python3 - "$TX_STATE_FILE" "$TX_NULL_SENTINEL" "https://$HEALTHCHECK_HOST" \
    "$RELEASES_DIR" "$TX_MAP_BACKUP" "$@" <<'PY' | tr -d '\r'
import json, os, re, stat, sys

tx_file, sentinel, site, releases, backup, mode, *args = sys.argv[1:]

def check(condition, reason):
    if not condition:
        raise SystemExit(reason)

def regular(path):
    return bool(path) and os.path.lexists(path) and stat.S_ISREG(os.lstat(path).st_mode)

def read_object(path):
    check(regular(path), f"Expected a regular file: {path!r}")
    with open(path, encoding='utf-8') as handle:
        result = json.load(handle)
    check(isinstance(result, dict), f"Expected JSON object in {path}")
    return result

def key(path):
    return os.path.normcase(os.path.normpath(path))

def same_path(path, expected):
    return bool(path) and os.path.isabs(path) and key(path) == key(expected) and '..' not in path.replace('\\', '/').split('/')

def release(path, activated):
    rid = os.path.basename(path)
    check(re.fullmatch(r'[0-9]{8}-[0-9]{6}-[0-9a-f]{7}', rid)
          and same_path(path, os.path.join(releases, rid)),
          f"Invalid release directory: {path!r}")
    check(os.path.lexists(path) and stat.S_ISDIR(os.lstat(path).st_mode), f"Invalid or linked release: {path}")
    check(regular(os.path.join(path, 'redirects.map')), f"Invalid release map: {path}")
    filenames = ['RELEASE_META.json']
    if activated:
        filenames.append('.activated')
    for name in filenames:
        info = read_object(os.path.join(path, name))
        check(info.get('releaseId') == rid and info.get('siteUrl') == site,
              f"Release ID or site mismatch in {path}/{name}")
        if name == '.activated':
            check(isinstance(info.get('activatedAt'), str) and info['activatedAt'].strip(),
                  f"Invalid activation time in {path}")

nullable = ('orig_current', 'orig_previous', 'orig_map_target', 'orig_map_backup')
strings = ('target_rel', 'target_id', 'target_site_url', 'orig_map_mode')
if mode == 'prepare':
    target, current, previous, kind, link, saved = args
    d = dict(tx_version=2, state='in_progress', target_rel=target,
             target_id=os.path.basename(target), target_site_url=site, orig_map_mode=kind)
    d.update({k: None if v == sentinel else v for k, v in zip(nullable, (current, previous, link, saved))})
else:
    check(mode == 'recover', "Unknown snapshot validation mode")
    d = read_object(tx_file)

check(type(d.get('tx_version')) is int and d['tx_version'] == 2, "Unsupported journal version")
state = d.get('state')
check(state in ('in_progress', 'committed'), "Invalid transaction state")
for name in strings + nullable:
    check(name in d, f"Missing journal field {name}")
    v = d[name]
    if v is None and name in nullable:
        continue
    check(isinstance(v, str) and v and v != sentinel and not re.search(r'[\x00-\x1f]', v),
          f"Invalid journal field {name}")

target, rid, target_site, kind = (d[k] for k in strings)
current, previous, link, saved = (d[k] for k in nullable)
check(target_site == site and os.path.basename(target) == rid, "Target site or ID mismatch")
rollback = previous is not None and same_path(target, previous)
check(current is None or not same_path(target, current), "Target is already current")
check(current is not None or previous is None, "Previous without current")
check(previous is None or not same_path(previous, current), "Duplicate current and previous")

if current is None:
    check(kind in ('file', 'absent') and link is None, "Invalid first-deploy map state")
    if kind == 'file':
        check(same_path(saved, backup) and regular(saved), "Missing or unexpected seed map backup")
    else:
        check(saved is None, "Unexpected backup for absent map")
else:
    check(kind == 'symlink' and saved is None and same_path(link, os.path.join(current, 'redirects.map')),
          "Map must point to the original current release")
    release(current, True)
if previous is not None:
    release(previous, True)
if not rollback:
    release(target, state == 'committed')
    if mode == 'prepare':
        check(not os.path.lexists(os.path.join(target, '.activated')),
              "An existing activation may only be selected through previous")

if mode == 'prepare':
    print('rollback' if rollback else 'activate')
else:
    cleanup = None if rollback else target
    for value in (state, target, rid, current, previous, kind, link, saved, cleanup):
        print(sentinel if value is None else value)
PY
}

recover_unfinished_transaction() {
  RECOVERED_TX_OUTCOME="none"
  [[ -e "$TX_STATE_FILE" || -L "$TX_STATE_FILE" ]] || return 0

  log "Validating transaction journal before recovery..."
  local parsed
  if ! parsed="$(validate_tx_snapshot recover)"; then
    die "Invalid transaction journal. Leaving current, previous, map and journal untouched."
  fi

  local -a tx_fields=()
  while IFS= read -r line; do
    tx_fields+=("${line%$'\r'}")
  done <<< "${parsed}"

  local rec_state="${tx_fields[0]:-}"
  local rec_target_rel="${tx_fields[1]:-}"
  local rec_target_id="${tx_fields[2]:-}"
  local rec_orig_current="${tx_fields[3]:-}"
  local rec_orig_previous="${tx_fields[4]:-}"
  local rec_orig_map_mode="${tx_fields[5]:-}"
  local rec_orig_map_target="${tx_fields[6]:-}"
  local rec_orig_map_backup="${tx_fields[7]:-}"
  local cleanup_target="${tx_fields[8]:-}"

  if [[ "${rec_state}" == "committed" ]]; then
    log "Transaction journal shows release ${rec_target_id} ALREADY COMMITTED — verifying live state and finishing cleanup (no rollback)..."
    if [[ ! -L "$CURRENT_LINK" || ! "$CURRENT_LINK" -ef "$rec_target_rel" ||
          ! -L "$NGINX_REDIRECT_MAP" || ! "$NGINX_REDIRECT_MAP" -ef "$rec_target_rel/redirects.map" ]]; then
      die "Committed target differs from current or map. Preserving journal."
    fi
    if [[ "$rec_orig_current" == "$TX_NULL_SENTINEL" ]]; then
      [[ ! -e "$PREVIOUS_LINK" && ! -L "$PREVIOUS_LINK" ]] || die "Unexpected previous after initial activation"
    else
      [[ -L "$PREVIOUS_LINK" && "$PREVIOUS_LINK" -ef "$rec_orig_current" ]] || die "Committed previous mismatch"
    fi
    if ! run_healthcheck "${rec_target_id}"; then
      die "Committed release ${rec_target_id} failed verification during journal cleanup; preserving ${TX_STATE_FILE}."
    fi
    if ! cleanup_tx_files_strict "${rec_orig_map_backup}"; then
      die "Committed release ${rec_target_id} is healthy, but removing ${TX_STATE_FILE} still failed."
    fi
    RECOVERED_TX_OUTCOME="committed_cleanup"
    log "Committed journal cleaned up cleanly; release ${rec_target_id} remains live."
    return 0
  fi

  if ! execute_transaction_restore \
    "startup recovery for unfinished switch to ${rec_target_rel}" \
    "${rec_orig_current}" \
    "${rec_orig_previous}" \
    "${rec_orig_map_mode}" \
    "${rec_orig_map_target}" \
    "${rec_orig_map_backup}" \
    "${cleanup_target}"; then
    die "Startup recovery of unfinished transaction FAILED. ${TX_STATE_FILE} preserved; resolve Nginx/healthcheck issues before running 'sync-portsip-kb recover'."
  fi

  RECOVERED_TX_OUTCOME="rolled_back"
  log "Unfinished transaction recovered cleanly to verified pre-switch state."
  return 0
}

# Reconcile errors using the same durable decision as startup and signal handling.
abort_switch() {
  trap - INT TERM
  log "Switch interrupted: $1"
  recover_unfinished_transaction
  if [[ "$RECOVERED_TX_OUTCOME" == committed_cleanup ]]; then
    die "Writer reported an error after commit. The committed release was verified and retained."
  fi
  die "Switch aborted: $1"
}

switch_to_release() {
  local target_rel="$1"
  local target_id
  target_id="$(basename "${target_rel}")"

  recover_unfinished_transaction || die "Unfinished transaction recovery failed"

  local orig_current="${TX_NULL_SENTINEL}"
  local orig_previous="${TX_NULL_SENTINEL}"
  local orig_map_mode="absent"
  local orig_map_target="${TX_NULL_SENTINEL}"
  local orig_map_backup="${TX_NULL_SENTINEL}"

  local action
  if [[ -L "$CURRENT_LINK" ]]; then
    orig_current="$(readlink -f "$CURRENT_LINK")" || die "Cannot resolve current"
  elif [[ -e "$CURRENT_LINK" ]]; then
    die "Expected current to be a release link"
  fi
  if [[ -L "$PREVIOUS_LINK" ]]; then
    orig_previous="$(readlink -f "$PREVIOUS_LINK")" || die "Cannot resolve previous"
  elif [[ -e "$PREVIOUS_LINK" ]]; then
    die "Expected previous to be a release link"
  fi

  if [[ -L "$NGINX_REDIRECT_MAP" ]]; then
    orig_map_mode="symlink"
    orig_map_target="$(readlink -f "$NGINX_REDIRECT_MAP")" || die "Cannot resolve map"
  elif [[ -f "$NGINX_REDIRECT_MAP" ]]; then
    orig_map_mode="file"
    orig_map_backup="$TX_MAP_BACKUP"
    rm -f "$orig_map_backup" && cp -p "$NGINX_REDIRECT_MAP" "$orig_map_backup" &&
      chmod 600 "$orig_map_backup" && sync_tx_paths "$orig_map_backup" "$BASE_DIR" ||
      die "Cannot persist the initial map backup"
  elif [[ -e "$NGINX_REDIRECT_MAP" ]]; then
    die "Unexpected map file type"
  fi

  local -a snapshot=("$target_rel" "$orig_current" "$orig_previous" "$orig_map_mode" "$orig_map_target" "$orig_map_backup")
  action="$(validate_tx_snapshot prepare "${snapshot[@]}")" || die "Invalid deployment snapshot"
  [[ "$action" == activate || "$action" == rollback ]] || die "Unknown switch action"
  sync_tx_paths "$RELEASES_DIR" || die "Cannot sync release directory"
  write_tx_state_atomic "${snapshot[@]}" in_progress || die "Failed to record pending switch"

  # Bash can dispatch a pending signal immediately after the writer renames
  # the journal. Only the on-disk state can determine which version to keep.
  trap 'trap - INT TERM; recover_unfinished_transaction; exit 143' INT TERM
  if ! preserve_one_gen_assets "$orig_current" "$target_rel"; then
    abort_switch "copying previous assets failed"
  fi

  ln -sfn "$target_rel/redirects.map" "$NGINX_REDIRECT_MAP" || abort_switch "map update failed"
  nginx -t >/dev/null 2>&1 || abort_switch "nginx -t failed"
  ln -sfn "$target_rel" "$CURRENT_LINK" || abort_switch "current link update failed"
  systemctl reload nginx >/dev/null 2>&1 || abort_switch "nginx reload failed"
  run_healthcheck "$target_id" || abort_switch "post-switch healthcheck failed"

  if [[ "$orig_current" != "$TX_NULL_SENTINEL" ]]; then
    ln -sfn "$orig_current" "$PREVIOUS_LINK" || abort_switch "previous link update failed"
  fi

  # Rollback reuses a verified historical marker, including its original timestamp.
  if [[ "$action" == activate ]]; then
    write_activated_marker_atomic "$target_rel" "$target_id" "https://$HEALTHCHECK_HOST" ||
      abort_switch "activation marker write failed"
  fi

  sync_tx_paths "$BASE_DIR" "$(dirname "$NGINX_REDIRECT_MAP")" ||
    abort_switch "sync of release pointers failed"
  write_tx_state_atomic "${snapshot[@]}" committed || abort_switch "commit writer reported failure"
  trap - INT TERM
  if ! cleanup_tx_files_strict "$orig_map_backup"; then
    log "WARN: $target_id is committed. Run recover to reconcile journal cleanup before pruning."
    return 0
  fi
  prune_old_releases || log "WARN: prune_old_releases encountered an error after commit"
  log "COMMITTED release successfully: $target_rel"
  return 0
}

activate_from_root() {
  local source_root="$1"
  local release_id="$2"
  validate_release_id "${release_id}"

  recover_unfinished_transaction || die "Unfinished transaction recovery failed"

  local src_dir="${source_root}/${release_id}"
  [[ -d "${src_dir}" && ! -L "${src_dir}" ]] || die "Release source directory not found: ${src_dir}"

  local target_rel="${RELEASES_DIR}/${release_id}"
  [[ ! -e "${target_rel}" ]] || die "Target release directory already exists: ${target_rel}"

  mkdir -p "${RELEASES_DIR}"
  local staging_rel="${RELEASES_DIR}/.staging-${release_id}"
  rm -rf "${staging_rel}"

  if ! import_to_private_staging "${source_root}" "${src_dir}" "${staging_rel}" "${release_id}"; then
    rm -rf "${staging_rel}"
    die "Failed safe import from ${src_dir}"
  fi

  if ! validate_private_staging "${staging_rel}" "${release_id}"; then
    rm -rf "${staging_rel}"
    die "Bundle validation failed on private staging copy"
  fi

  record_own_assets "${staging_rel}"
  cp "${staging_rel}/RELEASE_META.json" "${staging_rel}/build/release-meta.json"
  if ! render_redirects_map "${staging_rel}/redirects.json" "${staging_rel}/redirects.map" "${release_id}"; then
    rm -rf "${staging_rel}"
    die "Failed to compile validated redirects.map"
  fi

  if id -u www-data >/dev/null 2>&1; then
    chown -R root:www-data "${staging_rel}" 2>/dev/null || true
  fi
  chmod -R u=rwX,g=rX,o=rX "${staging_rel}"
  mv "${staging_rel}" "${target_rel}"

  rm -rf "${src_dir}"

  switch_to_release "${target_rel}"
}

cmd_activate() {
  local release_id="${1:-}"
  [[ -n "${release_id}" ]] || die "Usage: sync-portsip-kb activate <release-id>"
  activate_from_root "${INCOMING_DIR}" "${release_id}"
}

cmd_deploy() {
  local site_url="${1:-https://${HEALTHCHECK_HOST}}"
  validate_site_url_allowlist "${site_url}"
  [[ "${site_url}" == "https://${HEALTHCHECK_HOST}" ]] \
    || die "Requested site_url (${site_url}) does not match server HEALTHCHECK_HOST (https://${HEALTHCHECK_HOST})"

  recover_unfinished_transaction || die "Unfinished transaction recovery failed"

  id "${BUILD_USER}" >/dev/null 2>&1 || die "Unprivileged BUILD_USER '${BUILD_USER}' does not exist"
  mkdir -p "${REPO_DIR}" "${BUILDER_STAGING_DIR}"
  chown "${BUILD_USER}:${BUILD_USER}" "${REPO_DIR}" "${BUILDER_STAGING_DIR}"
  chmod 750 "${REPO_DIR}" "${BUILDER_STAGING_DIR}"

  # Perform git, build, static baseline verification, bundle assembly, and SHA256SUMS
  # STRICTLY as unprivileged BUILD_USER inside isolated builder-staging/ (never touches incoming/).
  local release_id
  release_id="$(runuser -u "${BUILD_USER}" -- env \
    PORTSIP_REPO_DIR="${REPO_DIR}" \
    PORTSIP_REPO_URL="${REPO_URL}" \
    PORTSIP_BUILDER_STAGING="${BUILDER_STAGING_DIR}" \
    PORTSIP_SITE_URL="${site_url}" \
    bash -euo pipefail -c '
      if [[ ! -d "${PORTSIP_REPO_DIR}/.git" ]]; then
        git clone --branch main --single-branch "${PORTSIP_REPO_URL}" "${PORTSIP_REPO_DIR}"
      else
        git -C "${PORTSIP_REPO_DIR}" fetch origin main
        git -C "${PORTSIP_REPO_DIR}" reset --hard origin/main
      fi
      cd "${PORTSIP_REPO_DIR}"
      FULL_SHA="$(git rev-parse HEAD)"
      [[ "${FULL_SHA}" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid git HEAD SHA: ${FULL_SHA}" >&2; exit 1; }
      SHORT_SHA="${FULL_SHA:0:7}"
      RELEASE_ID="$(date -u +%Y%m%d-%H%M%S)-${SHORT_SHA}"

      # Use the same origin for building and verifying every canonical link.
      export SITE_URL="${PORTSIP_SITE_URL}"
      npm ci
      npm run build
      node "${PORTSIP_REPO_DIR}/scripts/verify-phase2.mjs" >&2
      node "${PORTSIP_REPO_DIR}/scripts/verify-migration.mjs" >&2

      STAGE_OUT="${PORTSIP_BUILDER_STAGING}/${RELEASE_ID}"
      rm -rf "${STAGE_OUT}"
      mkdir -p "${STAGE_OUT}"
      cp -a "${PORTSIP_REPO_DIR}/build" "${STAGE_OUT}/build"
      cp "${PORTSIP_REPO_DIR}/deploy/redirects.json" "${STAGE_OUT}/redirects.json"

      python3 - "${STAGE_OUT}" "${RELEASE_ID}" "${FULL_SHA}" "${PORTSIP_SITE_URL}" <<'\''PY'\''
import datetime, hashlib, json, os, sys

stage_out, rid, sha, url = sys.argv[1:5]
meta_path = os.path.join(stage_out, "RELEASE_META.json")
with open(meta_path, "w", encoding="utf-8", newline="\n") as f:
    json.dump({
        "releaseId": rid,
        "commit": sha,
        "ref": "refs/heads/main",
        "siteUrl": url,
        "builtAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "actor": "manual-server-sync",
    }, f, indent=2)
    f.write("\n")

files = []
for root, _, fns in os.walk(stage_out, followlinks=False):
    for fn in fns:
        full = os.path.join(root, fn)
        rel = os.path.relpath(full, stage_out).replace("\\", "/")
        if rel == "SHA256SUMS":
            continue
        files.append((rel, full))
files.sort(key=lambda x: x[0])

with open(os.path.join(stage_out, "SHA256SUMS"), "w", encoding="utf-8", newline="\n") as out:
    for rel, full in files:
        h = hashlib.sha256()
        with open(full, "rb") as fp:
            for chunk in iter(lambda: fp.read(65536), b""):
                h.update(chunk)
        out.write(f"{h.hexdigest()}  {rel}\n")
PY
      echo "${RELEASE_ID}"
    ' | tail -n 1)"

  validate_release_id "${release_id}"
  activate_from_root "${BUILDER_STAGING_DIR}" "${release_id}"
}

cmd_recover() {
  if [[ ! -e "${TX_STATE_FILE}" && ! -L "${TX_STATE_FILE}" ]]; then
    log "No unfinished transaction journal found at ${TX_STATE_FILE}; nothing to recover."
    return 0
  fi
  recover_unfinished_transaction || die "Recovery failed; inspect ${TX_STATE_FILE}"
  return 0
}

cmd_rollback() {
  recover_unfinished_transaction || die "Unfinished transaction recovery failed"

  # Prevent accidental double-step rollback: if rollback just recovered an unfinished
  # in_progress switch back to the last known-good release, STOP here!
  if [[ "${RECOVERED_TX_OUTCOME}" == "rolled_back" ]]; then
    log "Recovered unfinished transaction back to last known-good release. Stopping here to prevent double-stepping; run 'sync-portsip-kb rollback' again if you also intend to step back to previous."
    return 0
  fi

  [[ -L "${PREVIOUS_LINK}" ]] || die "No previous release symlink found at ${PREVIOUS_LINK}"
  local prev_rel
  prev_rel="$(readlink -f "${PREVIOUS_LINK}")"
  is_valid_activated_release "${prev_rel}" || die "Previous release invalid or not validly activated: ${prev_rel}"
  validate_release_target_host "${prev_rel}" || die "Previous release failed target host/metadata validation: ${prev_rel}"

  log "Rolling back to verified previous release: ${prev_rel}"
  switch_to_release "${prev_rel}"
}

cmd_status() {
  echo "=== PortSIP KB Deployment Status ==="
  echo "Healthcheck host: ${HEALTHCHECK_HOST}"
  if [[ -f "${TX_STATE_FILE}" ]]; then
    echo "WARNING: Transaction journal present at ${TX_STATE_FILE} (run 'sync-portsip-kb recover' to reconcile)!"
  fi
  if [[ -L "${CURRENT_LINK}" ]]; then
    echo "Current : $(readlink -f "${CURRENT_LINK}")"
    if [[ -f "${CURRENT_LINK}/RELEASE_META.json" ]]; then
      cat "${CURRENT_LINK}/RELEASE_META.json"
    fi
  else
    echo "Current : (none)"
  fi
  if [[ -L "${PREVIOUS_LINK}" ]]; then
    echo "Previous: $(readlink -f "${PREVIOUS_LINK}")"
  else
    echo "Previous: (none)"
  fi
  echo "--- Retained Activated Releases ---"
  local found=0
  shopt -s nullglob
  for d in "${RELEASES_DIR}"/*; do
    if is_valid_activated_release "${d}"; then
      echo "  $(basename "${d}")"
      found=1
    fi
  done
  shopt -u nullglob
  if (( found == 0 )); then
    echo "  (none)"
  fi
  return 0
}

main() {
  local subcmd="${1:-status}"
  shift || true
  case "${subcmd}" in
    activate) acquire_lock_exclusive; cmd_activate "$@" ;;
    deploy)   acquire_lock_exclusive; cmd_deploy "$@" ;;
    recover)  acquire_lock_exclusive; cmd_recover ;;
    rollback) acquire_lock_exclusive; cmd_rollback "$@" ;;
    status)   acquire_lock_shared; cmd_status ;;
    *)        die "Usage: sync-portsip-kb {activate <id>|deploy [site_url]|recover|rollback|status}" ;;
  esac
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  main "$@"
fi
