#!/usr/bin/env bash
# Both virtual hosts run only on loopback inside the no-network Debian test container.
set -euo pipefail
python3 /test/isolation.py
case "$1" in
  staging) host=docs.portsip.com ;;
  production) host=support.portsip.com ;;
  *) exit 64 ;;
esac

cd /var/www/portsip-kb/current/build
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
request() {
  local url="$1" status="$2" encoding="${3:-identity}" response
  response=$(curl -qsS --max-time 30 --noproxy '*' --http2 \
    --resolve docs.portsip.com:443:127.0.0.1 --resolve support.portsip.com:443:127.0.0.1 \
    -H "Accept-Encoding: $encoding" -D "$tmp/headers" -o "$tmp/body" \
    -w '%{response_code} %{http_version}' "$url")
  echo "$response $encoding $url"
  [[ "$response" == "$status 2" ]]
  tr -d '\r' <"$tmp/headers" >"$tmp/fields"
  if [[ "$host" == docs.portsip.com ]]; then
    grep -Fixq 'X-Robots-Tag: noindex, nofollow' "$tmp/fields"
  elif [[ "$url" == "https://$host/search"* && "$url" != "https://$host/search-index.json" ]]; then
    grep -Fixq 'X-Robots-Tag: noindex, follow' "$tmp/fields"
  elif grep -iq '^X-Robots-Tag:' "$tmp/fields"; then
    echo 'Staging header on production response' >&2
    exit 1
  fi
}

check_gzip() {
  local file="$1" cache="$2"
  request "https://$host/$file" 200 gzip
  grep -Fixq 'Content-Encoding: gzip' "$tmp/fields"
  grep -Eiq '^Vary: .*Accept-Encoding' "$tmp/fields"
  grep -Fixq "Cache-Control: $cache" "$tmp/fields"
  gzip -dc "$tmp/body" | cmp - "$file"
  echo "gzip $file $(wc -c <"$file") -> $(wc -c <"$tmp/body") bytes"
  request "https://$host/$file" 200 identity
  if grep -iq '^Content-Encoding:' "$tmp/fields"; then exit 1; fi
  cmp "$tmp/body" "$file"
}

if [[ "$1" == production ]]; then
  # Both templates return 200 and the test certificate covers both names.
  # A worker draining the previous config can still serve the docs sitemap.
  printf 'User-agent: *\nAllow: /\n\nSitemap: https://support.portsip.com/sitemap.xml\n' > "$tmp/expected-robots"
  ready=0
  for attempt in {1..30}; do
    if curl -qfsS --noproxy '*' --max-time 3 --http2 \
        --resolve support.portsip.com:443:127.0.0.1 https://support.portsip.com/robots.txt -o "$tmp/probe" \
        && cmp -s "$tmp/expected-robots" "$tmp/probe"; then
      ready=1
      break
    fi
    sleep 0.25
  done
  if [[ "$ready" != 1 ]]; then
    echo 'Timed out waiting for the support sitemap on the isolated listener' >&2
    exit 1
  fi
  echo "Isolated support sitemap confirmed on probe $attempt"
  request "https://$host/robots.txt" 200
  grep -Eiq '^Content-Type: text/plain(;|$)' "$tmp/fields"
  cmp "$tmp/expected-robots" "$tmp/body"
  request 'https://docs.portsip.com/search?q=pbx' 301
  grep -Fixq 'Location: https://support.portsip.com/search?q=pbx' "$tmp/fields"
  request 'https://docs.portsip.com/development-portsip/rest-apis/version-22.1/about?q=pbx' 301
  grep -Fixq 'Location: https://support.portsip.com/development-portsip/rest-apis?q=pbx' "$tmp/fields"
  request "https://$host/sitemap-pages.xml" 301
  grep -Fixq "Location: https://$host/sitemap.xml" "$tmp/fields"
  for path in 'search' 'search/?q=pbx' 'search.html'; do
    request "https://$host/$path" 200
    cmp "$tmp/body" search.html
  done
else
  request "https://$host/robots.txt" 404
fi

check_gzip search-index.json no-cache
check_gzip openapi/v22.9.2.json no-cache
check_gzip vendor/scalar-api-reference.js 'public, max-age=86400, must-revalidate'
check_gzip sitemap.xml no-cache
styles=(assets/css/styles.*.css)
check_gzip "${styles[0]}" 'public, max-age=31536000, immutable'
for theme in light dark; do
  files=(assets/images/hero-bg-"$theme"-*.webp)
  request "https://$host/${files[0]}" 200 gzip
  grep -Fixq 'Cache-Control: public, max-age=31536000, immutable' "$tmp/fields"
  cmp "$tmp/body" "${files[0]}"
done
echo "PASS $host HTTP/2, gzip, identity, banner caching and crawler policy"
