#!/usr/bin/env bash
# Does a 304 answer to a conditional request without a token spare the rate limit? (PLAN.md, "Handling the
# GitHub rate limit", to verify). Asks three times for the same releases with the ETag of the first answer.
set -euo pipefail
url="https://api.github.com/repos/usebruno/bruno/releases?per_page=1"
headers=$(curl -s -D - -o /dev/null "$url")
etag=$(echo "$headers" | grep -i '^etag:' | cut -d' ' -f2- | tr -d '\r')
echo "first: $(echo "$headers" | grep -iE '^(HTTP|x-ratelimit-(limit|remaining|used))' | tr -d '\r' | tr '\n' ' ')"
for i in 1 2 3; do
  echo "conditional $i: $(curl -s -D - -o /dev/null -H "If-None-Match: $etag" "$url" | grep -iE '^(HTTP|x-ratelimit-(limit|remaining|used))' | tr -d '\r' | tr '\n' ' ')"
done
echo "plain: $(curl -s -D - -o /dev/null "$url" | grep -iE '^(HTTP|x-ratelimit-(remaining|used))' | tr -d '\r' | tr '\n' ' ')"
