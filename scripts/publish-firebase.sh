#!/bin/sh
# Publishes interpresapp.web.app (Firebase project agoral-a1, site interpresapp): a single page, the live Apps Script web
# app's own page (scripts/standalone.mjs, the same copy publish-jsdelivr.sh puts on jsDelivr), with every path
# rewritten to it. interpres.web.app (project saxonplanner) only redirects here (saxon-planner hosting/redirects).
#
# Run after every Apps Script deploy (see README, Deploying), like publish-jsdelivr.sh.
set -e
cd "$(dirname "$0")/.."
OUT=$(mktemp -d); mkdir -p "$OUT/public"
node scripts/standalone.mjs "$OUT/public/index.html"
grep -q '<title>Interpres' "$OUT/public/index.html" || { echo "built page doesn't look like Interpres, refusing"; exit 1; }
cat > "$OUT/firebase.json" <<'JSON'
{ "hosting": { "site": "interpresapp", "public": "public", "rewrites": [ { "source": "**", "destination": "/index.html" } ] } }
JSON
(cd "$OUT" && npx -y firebase-tools@latest deploy --project agoral-a1 --only hosting:interpresapp --non-interactive)
curl -s -m 30 https://interpresapp.web.app/ -o "$OUT/live.html"
cmp -s "$OUT/live.html" "$OUT/public/index.html" && echo "interpresapp.web.app is live with the new page" || { echo "live page differs from the build"; exit 1; }
