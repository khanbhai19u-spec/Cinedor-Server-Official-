#!/usr/bin/env bash
# Saves a site's pages and scripts so the "Server 3" (MovieNestBD) reader can be written.
# Runs only on GitHub Actions (Actions → Probe a movie site → Run workflow).
set -u
SITE="${1:-https://movienestbd.best}"
UA="Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
OUT=probe
mkdir -p "$OUT/pages" "$OUT/js"
get() { curl -sSL -m 30 -A "$UA" -H "Referer: $SITE/" -o "$2" -w "%{http_code} %{url_effective}\n" "$1" >> "$OUT/log.txt" 2>&1 || echo "FAIL $1" >> "$OUT/log.txt"; }

get "$SITE/" "$OUT/pages/home.html"
get "$SITE/?s=dark" "$OUT/pages/search_s.html"
get "$SITE/search?q=dark" "$OUT/pages/search_q.html"
get "$SITE/search/dark" "$OUT/pages/search_path.html"
for p in robots.txt sitemap.xml api api/movies api/posts wp-json/wp/v2/posts; do get "$SITE/$p" "$OUT/pages/$(echo "$p" | tr '/' '_')"; done

# Detail pages linked from the home page (first 6), and pages linked from the first one.
grep -oE 'href="[^"#]+"' "$OUT/pages/home.html" | sed 's/href="//;s/"$//' | sort -u > "$OUT/home_links.txt"
n=0
while read -r link; do
  case "$link" in http*) url="$link" ;; /*) url="$SITE$link" ;; *) continue ;; esac
  echo "$url" | grep -qiE 'telegram|facebook|login|category|genre|\.css|\.png|\.jpg|\.ico' && continue
  n=$((n+1)); [ $n -gt 6 ] && break
  get "$url" "$OUT/pages/detail_$n.html"
done < "$OUT/home_links.txt"

# Scripts (to find the site's own API addresses).
for f in "$OUT"/pages/*.html; do grep -oE 'src="[^"]+\.js[^"]*"' "$f"; done | sed 's/src="//;s/"$//' | sort -u | head -40 > "$OUT/js_list.txt"
i=0
while read -r s; do
  case "$s" in http*) u="$s" ;; //*) u="https:$s" ;; /*) u="$SITE$s" ;; *) u="$SITE/$s" ;; esac
  i=$((i+1)); get "$u" "$OUT/js/$i.js"
done < "$OUT/js_list.txt"

# Quick hints: API-looking strings and video/download links.
grep -rhoE '"(/api/[^"]{1,80})"|https?://[a-zA-Z0-9.-]+/api/[^"'"'"' ]{0,80}' "$OUT" | sort -u | head -200 > "$OUT/api_hints.txt"
grep -rhoE 'https?://[^"'"'"' <>]+\.(m3u8|mp4|mkv)[^"'"'"' <>]*' "$OUT/pages" | sort -u | head -100 > "$OUT/video_hints.txt"
grep -rhoE '(href|data-[a-z-]+)="[^"]*(download|watch|stream|player|embed|drive|gdrive|links?)[^"]*"' "$OUT/pages" | sort -u | head -200 > "$OUT/link_hints.txt"
ls -la "$OUT" "$OUT/pages" "$OUT/js" >> "$OUT/log.txt"

# Extra addresses (input "urls"): saved with their headers, redirects listed, and the scripts they load.
if [ -n "${EXTRA_URLS:-}" ]; then
  mkdir -p "$OUT/extra"
  k=0
  for u in $EXTRA_URLS; do
    k=$((k+1))
    sleep 12   # the site allows only a few requests at a time (429, retry-after 10)
    curl -sS -m 30 -A "$UA" -H "Referer: $SITE/" -D "$OUT/extra/$k.headers" -o "$OUT/extra/$k.body" "$u" -w "$k %{http_code} $u -> %{redirect_url}\n" >> "$OUT/extra/index.txt" 2>&1
    curl -sSL -m 30 -A "$UA" -H "Referer: $SITE/" -o "$OUT/extra/$k.final" "$u" -w "$k-final %{http_code} %{url_effective}\n" >> "$OUT/extra/index.txt" 2>&1
    for s in $(grep -oE 'src="[^"]+\.js[^"]*"' "$OUT/extra/$k.final" | sed 's/src="//;s/"$//' | head -8); do
      case "$s" in http*) su="$s" ;; //*) su="https:$s" ;; /*) su="$(echo "$u" | grep -oE '^https?://[^/]+')$s" ;; *) continue ;; esac
      k2=$(echo "$su" | md5sum | cut -c1-8)
      curl -sSL -m 30 -A "$UA" -H "Referer: $u" -o "$OUT/extra/$k.js.$k2" "$su" -w "$k-js %{http_code} $su\n" >> "$OUT/extra/index.txt" 2>&1
    done
    grep -hoE 'https?://[^"'"'"' <>\\]+\.(m3u8|mp4|mkv)[^"'"'"' <>\\]*' "$OUT/extra/$k".* >> "$OUT/extra/video_hints.txt" 2>/dev/null
  done
fi
exit 0
