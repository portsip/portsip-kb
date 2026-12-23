"""Fail before any server setup if this is not our isolated rehearsal."""
from pathlib import Path
import socket


def check_container():
    if not Path("/etc/portsip-ci-container").is_file() or not Path("/test/drill.sh").is_file():
        raise SystemExit("Missing disposable fixture markers")
    # Container runtimes differ in the presence of /.dockerenv and in sysfs
    # visibility. Inspect actual interfaces and flags in this process's namespace.
    devices = socket.if_nameindex()
    print("Network namespace interfaces:", devices, flush=True)
    if not devices or not any(name == "lo" for _, name in devices):
        raise SystemExit("No loopback")
    for _, name in devices:
        if name != "lo":
            flags = int((Path("/sys/class/net") / name / "flags").read_text(), 16)
            if flags & 1:
                raise SystemExit("Non-loopback interface is up")
    addresses = {entry[4][0] for entry in socket.getaddrinfo("docs.portsip.com", 443, type=socket.SOCK_STREAM)}
    if addresses != {"127.0.0.1"}:
        raise SystemExit("Staging hostname must resolve exclusively to loopback")
    print("Isolation verified: only loopback active, staging name pinned to 127.0.0.1")


if __name__ == "__main__":
    check_container()
