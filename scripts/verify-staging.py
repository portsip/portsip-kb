#!/usr/bin/env python3
"""Check a Debian 13 installation using TLS to loopback only.

No DNS resolution, credential logging, redirects, root shell sourcing or deployment.
Without --release this only checks the installation and TLS listener.
"""
import argparse
from contextlib import closing
import base64
import hashlib
import http.client
import json
import platform
import os
from pathlib import Path
import re
import secrets
import shlex
import socket
import ssl
import stat
import subprocess
import sys
import xml.etree.ElementTree as ET

HOST = "docs.portsip.com"
ORIGIN = "https://" + HOST
ROOT = Path("/var/www/portsip-kb")
SCRIPT = Path("/usr/local/bin/sync-portsip-kb")
SCRIPT_SHA = "fbb0cf0db5b0ebd651b101b845e4d1bbf352afd691aa2684607aa48f63e0b68a"
MAP = Path("/etc/nginx/conf.d/portsip-kb-redirects.map")
API = "/development-portsip/rest-apis"
GUIDE = "/portsip-communications-solution/portsip-pbx-administration-guide/"
SAMPLES = [
    GUIDE + "3-tenant-management/3-tenant-management",
    GUIDE + "3-tenant-management/3-tenant-management-1",
    GUIDE + "20-cdr-and-call-recordings/call-history",
    GUIDE + "20-cdr-and-call-recordings/cdr",
    "/development-portsip/call-control-api",
    GUIDE + "1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-im-service",
]
DEEP = [
    API + "/version-22.9.2/administrations/retrieve-network-configurations",
    API + "/version-22.9.2/get-started/schema",
    API + "/version-22.9.2/models",
    API + "/version-22.9/administrations",
    API + "/version-22.9/models",
]


def check(condition, message):
    if not condition:
        raise ValueError(message)


def trusted_file(path, mode):
    info = path.lstat()
    check(stat.S_ISREG(info.st_mode) and info.st_uid == info.st_gid == 0
          and stat.S_IMODE(info.st_mode) == mode, f"Check ownership or mode of {path}")


def read_config():
    # Accept the simple KEY=value syntax of deploy.env.example, never execute it.
    path = Path("/etc/portsip-kb/deploy.env")
    trusted_file(path, 0o600)
    config = {}
    for line in path.read_text().splitlines():
        fields = shlex.split(line, comments=True)
        if not fields:
            continue
        check(len(fields) == 1 and "=" in fields[0], "Unsupported deploy.env assignment")
        key, value = fields[0].split("=", 1)
        check(key not in config, f"Duplicate deploy.env setting: {key}")
        config[key] = value
    for key, value in {"HEALTHCHECK_HOST": HOST, "HEALTHCHECK_ADDR": "127.0.0.1",
                       "HEALTHCHECK_PORT": "443", "HEALTHCHECK_VERIFY_TLS": "1"}.items():
        check(config.get(key) == value, f"Unexpected deployment setting: {key}")
    check(config.get("SKIP_HEALTHCHECK", "0") == "0", "Skipped health checks")
    check(not any(key.startswith("PORTSIP_") and key != "PORTSIP_KB_REPO"
                  for key in config), "Check custom paths manually")
    # Only the documented root-only curl config with one Basic Auth entry is supported.
    if config.get("HEALTHCHECK_CURL_CONFIG"):
        path = Path(config["HEALTHCHECK_CURL_CONFIG"])
        trusted_file(path, 0o600)
        lines = [line for line in path.read_text().splitlines()
                 if line.strip() and not line.lstrip().startswith("#")]
        check(len(lines) == 1, "Expected a single curl user entry")
        key, _, value = lines[0].partition("=")
        parts = shlex.split(value)
        check(key.strip() == "user" and len(parts) == 1 and ":" in parts[0],
              "Unsupported curl user entry")
        return {"Authorization": "Basic " + base64.b64encode(parts[0].encode()).decode()}
    return {}


class LoopbackTLS(http.client.HTTPSConnection):
    def connect(self):
        with socket.create_connection(("127.0.0.1", 443), timeout=10) as raw:
            self.sock = self._context.wrap_socket(raw, server_hostname=HOST)


def preflight():
    check(os.geteuid() == 0, "Run the reviewed checker as root on the target host")
    os_info = platform.freedesktop_os_release()
    check(os_info.get("ID") == "debian" and os_info.get("VERSION_ID") == "13", "Expected Debian 13")
    trusted_file(SCRIPT, 0o755)
    check(hashlib.sha256(SCRIPT.read_bytes()).hexdigest() == SCRIPT_SHA, "Script SHA-256 mismatch")
    auth = read_config()
    for path in (ROOT, ROOT / "releases", Path("/etc/nginx/conf.d"), SCRIPT, MAP,
                 Path("/etc/portsip-kb/deploy.env")):
        check(path.exists(), f"Missing {path}")
        rc = subprocess.run(["runuser", "-u", "docs-deploy", "--", "test", "-w", path]).returncode
        check(rc == 1, f"Check docs-deploy permissions on {path}")
    subprocess.run(["runuser", "-u", "docs-deploy", "--", "test", "-w", ROOT / "incoming"], check=True)
    check(not os.path.lexists(ROOT / ".tx-in-progress"), "Unfinished transaction")
    subprocess.run(["nginx", "-t"], check=True)
    with closing(LoopbackTLS(HOST, context=ssl.create_default_context())) as conn:
        conn.connect()
        tls = conn.sock.version()
    print(f"PASS preflight: Debian 13, script {SCRIPT_SHA[:12]}, permissions, Nginx, {tls} on loopback")
    return auth


def release_dir(rid):
    check(re.fullmatch(r"[0-9]{8}-[0-9]{6}-[0-9a-f]{7}", rid), "Invalid release ID")
    directory = ROOT / "releases" / rid
    check(directory.is_dir() and not directory.is_symlink(), "Invalid release directory")
    for filename in (".activated", "RELEASE_META.json"):
        data = json.loads((directory / filename).read_bytes())
        check(data.get("releaseId") == rid and data.get("siteUrl") == ORIGIN,
              f"Unexpected release metadata: {rid}/{filename}")
    return directory


def links(rid, previous):
    directory = release_dir(rid)
    for link, target in [(ROOT / "current", directory), (MAP, directory / "redirects.map")]:
        check(link.is_symlink() and link.resolve(strict=True) == target, f"Wrong link: {link}")
    prior = ROOT / "previous"
    if previous == "none":
        check(not os.path.lexists(prior), "Unexpected previous link")
    else:
        check(previous != rid and prior.is_symlink() and prior.resolve(strict=True) == release_dir(previous),
              "Wrong previous link")
    return directory / "build"


def paths(audit):
    if not audit:
        return DEEP, [API + "/version-22.0", API + "/version-22.1", API + "/version-22.1/about"]
    data = json.loads(audit.read_bytes())
    def flatten(key, count):
        result = [path for group in data[key].values() for path in group]
        check(len(result) == len(set(result)) == count, f"Invalid frozen {key} count")
        check(all(re.fullmatch(r"/development-portsip/rest-apis/version-[a-zA-Z0-9._/-]+", p)
                  and ".." not in p for p in result), f"Unexpected {key} path")
        return result
    active = flatten("activeApiSubpaths", 1096)
    check(set(DEEP) <= set(active), "Frozen pilot routes missing")
    return active, flatten("retiredApiPaths", 656)


def additional_articles(build, frozen):
    """Derive additions from actual release files, independently of the sitemap."""
    pages = {"/" + p.relative_to(build).as_posix()[:-5] for p in build.rglob("*.html")}
    pages -= {"/404", "/index", "/search"}
    check(frozen <= pages, "Missing frozen HTML files")
    added = sorted(pages - frozen)
    check(all(re.fullmatch(r"/[A-Za-z0-9_~-][A-Za-z0-9._~-]*(?:/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*", p)
              for p in added), "Invalid additional article path")
    catalog = json.loads((build / "search-catalog-v1.json").read_bytes())
    check(pages <= {doc["u"] for doc in catalog["titles"]}, "Missing article in search catalog")
    return added


def pilot(conn, auth, args):
    build = links(args.release, args.previous)
    active, retired = paths(args.audit)
    public = args.public_docs or args.production
    def get(path, status=200, cache="no-cache", file=None):
        conn.request("GET", path, headers=auth)
        response = conn.getresponse()
        body = response.read()
        check(response.status == status, f"{path} expected {status}, got {response.status}")
        robots = response.getheader("X-Robots-Tag", "").lower()
        if public:
            search = path.split("?")[0] in ("/search", "/search/", "/search.html")
            check(robots == ("noindex, follow" if search else ""), f"{path} public robots")
            check(response.getheader("X-Content-Type-Options") == "nosniff", f"{path} nosniff")
            check(response.getheader("Referrer-Policy") == "strict-origin-when-cross-origin", f"{path} referrer")
        else:
            check({s.strip() for s in robots.split(",")} == {"noindex", "nofollow"}, f"{path} robots")
        if cache:
            directives = {c.strip() for c in response.getheader("Cache-Control", "").split(",")}
            check(directives == set(cache.split(", ")), f"{path} unexpected cache {directives}")
        if file:
            check(body == (build / file).read_bytes() and body, f"{path} body mismatch")
        return response, body

    def probe():
        response, body = get("/release-meta.json", cache="no-store, no-cache", file="release-meta.json")
        meta = json.loads(body)
        installed = json.loads((build.parent / "RELEASE_META.json").read_bytes())
        check(meta == installed and meta["siteUrl"] == ORIGIN and meta["releaseId"] == args.release
              and response.getheader("X-PortSIP-Release") == args.release, "Release probe mismatch")

    probe()
    get("/", file="index.html")
    get("/search/?q=Twilio", file="search.html")
    if public:
        get("/search", file="search.html")
        get("/search.html", file="search.html")
        response, robots = get("/robots.txt")
        check(response.getheader("Content-Type", "").startswith("text/plain"), "robots.txt type")
        check(robots.decode().splitlines() == ["User-agent: *", "Allow: /", "", "Sitemap: " + ORIGIN + "/sitemap.xml"],
              "robots.txt must point to this origin")
        response, xml = get("/sitemap.xml", file="sitemap.xml")
        check("xml" in response.getheader("Content-Type", ""), "sitemap type")
        ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
        tree = ET.fromstring(xml)
        check(tree.tag == ns + "urlset", "sitemap namespace")
        urls = [row.findtext(ns + "loc") for row in tree]
        check(len(urls) == len(set(urls)) and all(u and u.startswith(ORIGIN + "/") for u in urls),
              "sitemap has duplicate or foreign URLs")
        check(ORIGIN + "/" in urls and not {ORIGIN + "/search", ORIGIN + "/search/"}.intersection(urls),
              "sitemap must include home and omit search")
        print(f"PASS {HOST} robots.txt and sitemap.xml with {len(urls)} unique URLs")
        if args.production:
            response, _ = get("/sitemap-pages.xml", 301, None)
            check(response.getheader("Location") == ORIGIN + "/sitemap.xml", "GitBook sitemap redirect")
            response, _ = get("/apps-guides/portsip-one-app/portsip-one-desktop-app", 301, None)
            check(response.getheader("Location") == ORIGIN + "/apps-guides/portsip-one-desktop-app",
                  "Desktop app redirect")
    versions = ["22.9.2", "22.9", "22.8", "22.6", "22.5", "22.3", "22.2"]
    roots = [API + "/version-" + v for v in versions]
    destinations = [*SAMPLES, API, *roots, *active]
    if args.full:
        data = json.loads(args.audit.read_bytes())
        normal = [row["path"] for row in data["candidatePages"]]
        check(len(normal) == 413 and "/" in normal and set(roots + list(SAMPLES)) <= set(normal),
              "Missing or changed frozen pilot paths")
        check(all(re.fullmatch(r"/[a-z0-9._/-]*", path) and ".." not in path and "//" not in path
                  for path in normal), "Unexpected canonical path")
        destinations = [path for path in normal if path != "/"] + active
        check(len(set(destinations)) == 1508 and "/" not in destinations, "Expected 1509 URLs including home")
        added = additional_articles(build, set(destinations))
        destinations.extend(added)
        if public:
            check({ORIGIN + "/", *(ORIGIN + p for p in destinations)} == set(urls),
                  "Sitemap must match the frozen URLs plus all added articles")
    for path in destinations:
        _, body = get(path, file=path[1:] + ".html")
        if args.production:
            check(f'rel="canonical" href="{ORIGIN}{path}"'.encode() in body, f"Wrong canonical: {path}")
    if args.full:
        aliases = data["observedAliasesOutsideSitemap"]
        check(len(aliases) == len({a["path"] for a in aliases}) == 2, "Invalid alias count")
        for alias in aliases:
            source, target = alias["path"], alias["location"]
            check(re.fullmatch(r"/license-agreement/[a-z0-9-]+", source) and target in normal
                  and target.startswith("/portsip-communications-solution/faq/"), "Invalid alias")
            response, _ = get(source, 301, None)
            check(response.getheader("Location") == ORIGIN + target, f"{source} alias mismatch")
            get(target, file=target[1:] + ".html")
        get("/search-index.json", file="search-index.json")
        print(f"PASS 1509/1509 frozen URLs, {len(added)} additional articles, 2/2 license aliases and search index")
    for path in retired:
        response, _ = get(path, 301, None)
        check(response.getheader("Location") == ORIGIN + API, f"{path} must redirect directly to {API}")
    for path in (API + "/version-22.10", API + "/version-22.10/about", "/missing-" + secrets.token_hex(12)):
        get(path, 404, file="404.html")
    for ver in versions:
        spec = "openapi/v" + ver + ".json"
        get("/" + spec, file=spec)
    get("/img/portsip-icon.svg", cache="public, max-age=3600, must-revalidate", file="img/portsip-icon.svg")
    vendor = "vendor/scalar-api-reference.js"
    get("/" + vendor, cache="public, max-age=86400, must-revalidate", file=vendor)
    js = next((build / "assets/js").glob("*.js")).relative_to(build).as_posix()
    get("/" + js, cache="public, max-age=31536000, immutable", file=js)
    probe()
    links(args.release, args.previous)
    print(f"PASS HTTPS {args.release} previous={args.previous}: home, search, 6 guides, 7 roots/specs, "
          f"{len(active)} deep URLs, {len(retired)} retired URLs, future versions, 404, headers, cache")


def main():
    global HOST, ORIGIN
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release", help="Expected current release ID")
    parser.add_argument("--previous", help="Expected previous release ID, or 'none' for A")
    parser.add_argument("--audit", type=Path, help="Optional frozen portsip-url-audit.json")
    parser.add_argument("--full", action="store_true", help="Check every frozen document and both license aliases")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--public-docs", action="store_true", help="Check the public docs site")
    mode.add_argument("--production", action="store_true", help="Check support.portsip.com on loopback")
    args = parser.parse_args()
    if args.production:
        HOST = "support.portsip.com"
        ORIGIN = "https://" + HOST
    if args.public_docs and not args.release:
        parser.error("--public-docs requires --release and --previous")
    if args.full and not args.audit:
        parser.error("--full requires the frozen --audit JSON")
    if bool(args.release) != bool(args.previous) or (args.audit and not args.release):
        parser.error("Provide --release and --previous together for a pilot run")
    auth = preflight()
    if args.release:
        with closing(LoopbackTLS(HOST, context=ssl.create_default_context())) as conn:
            pilot(conn, auth, args)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, ET.ParseError, subprocess.CalledProcessError, http.client.HTTPException) as exc:
        sys.exit(f"FAIL {HOST} verification: {exc}")
