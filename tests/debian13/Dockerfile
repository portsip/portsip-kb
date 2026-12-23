# Build from this file alone. No checkout, credentials or release files in the image.
FROM debian:13-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates curl nginx openssl python3 rsync sudo openssh-server util-linux \
    chromium libnss3-tools fonts-liberation \
    && rm -rf /var/lib/apt/lists/* /etc/ssh/ssh_host_* \
    && touch /etc/portsip-ci-container
WORKDIR /tmp
ENTRYPOINT ["/bin/bash", "/test/drill.sh"]
