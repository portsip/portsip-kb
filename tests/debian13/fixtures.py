"""Create disposable A/B/C bundles inside the no-network Debian test container."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import shutil

if (not Path("/etc/portsip-ci-container").is_file()
        or not Path("/.dockerenv").is_file()
        or {p.name for p in Path("/sys/class/net").iterdir()} != {"lo"}):
    raise SystemExit("This fixture is only for the isolated CI container")

meta = json.loads(Path("/bundle/RELEASE_META.json").read_text())
if meta["siteUrl"] != "https://docs.portsip.com":
    raise SystemExit("Expected a staging build")
timestamp = datetime.strptime(meta["releaseId"][:15], "%Y%m%d-%H%M%S").replace(tzinfo=timezone.utc)
ids = []
sample = b"/* old page dependency, isolated CI only */\n"
asset = "js/pilot." + sha256(sample).hexdigest()[:12] + ".js"

for delta in [-1, 0, 1]:
    stamp = (timestamp + timedelta(seconds=delta)).strftime("%Y%m%d-%H%M%S")
    rid = stamp + "-" + meta["commit"][:7]
    ids.append(rid)
    dest = Path("/tmp") / rid
    shutil.copytree("/bundle", dest)
    if delta == 0 and meta["ref"] == "refs/heads/main":
        # Exercise the exact package and checksums produced by main CI.
        continue
    # PR fixtures exercise the import format entirely inside the container.
    data = dict(meta, ref="refs/heads/main", releaseId=rid, fixture=True)
    (dest / "RELEASE_META.json").write_text(json.dumps(data) + "\n")
    if delta == -1:
        (dest / "build/assets" / asset).write_bytes(sample)
    if delta == 1:
        path = dest / "redirects.json"
        redirects = json.loads(path.read_text())
        redirects["retiredApiTarget"] = "/intentionally-wrong"
        path.write_text(json.dumps(redirects) + "\n")
    manifest = dest / "SHA256SUMS"
    with manifest.open("w", encoding="utf8") as out:
        for file in sorted(dest.rglob("*")):
            if file.is_file() and file != manifest:
                out.write(f"{sha256(file.read_bytes()).hexdigest()}  {file.relative_to(dest)}\n")

Path("/tmp/ids").write_text(" ".join([*ids, asset]) + "\n")
