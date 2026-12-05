#!/bin/sh
# Publishes canere.web.app (Firebase project agoral-a1, site canere): a single page, the live Apps Script web
# app's own page (scripts/standalone.mjs, the same copy publish-jsdelivr.sh puts on jsDelivr), with every path
# rewritten to it. interpres.web.app (project saxonplanner) and interpresapp.web.app, the site's addresses before it was
# renamed Canere, only redirect here (saxon-planner hosting/redirects, same script).
#
# Run after every Apps Script deploy (see README, Deploying), like publish-jsdelivr.sh.
set -e
cd "$(dirname "$0")/.."
OUT=$(mktemp -d); mkdir -p "$OUT/public"
node scripts/standalone.mjs "$OUT/public/index.html"
# the icon files too, so a browser asking for them gets them rather than the page every other path is rewritten to
cp public/favicon.svg public/favicon.png public/apple-touch-icon.png "$OUT/public/"
# On Firebase the page is the top window at the real address, so it starts on the address it was opened at
# (deep links work); the jsDelivr loader fills this placeholder in itself.
node -e 'const fs=require("fs"),f=process.argv[1];fs.writeFileSync(f,fs.readFileSync(f,"utf8").replace("\"__STANDALONE_BOOT__\"","({ path: location.pathname, search: location.search, url: \"\" })"))' "$OUT/public/index.html"
grep -q "location.pathname, search: location.search" "$OUT/public/index.html" || { echo "boot placeholder not replaced, refusing"; exit 1; }
grep -q '<title>Canere' "$OUT/public/index.html" || { echo "built page doesn't look like Canere, refusing"; exit 1; }
cat > "$OUT/firebase.json" <<'JSON'
{ "hosting": { "site": "canere", "public": "public", "rewrites": [ { "source": "**", "destination": "/index.html" } ] } }
JSON
(cd "$OUT" && npx -y firebase-tools@latest deploy --project agoral-a1 --only hosting:canere --non-interactive)
curl -s -m 30 https://canere.web.app/ -o "$OUT/live.html"
cmp -s "$OUT/live.html" "$OUT/public/index.html" && echo "canere.web.app is live with the new page" || { echo "live page differs from the build"; exit 1; }
