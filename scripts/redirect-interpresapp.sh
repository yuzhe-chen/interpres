#!/bin/sh
# interpresapp.web.app, the Firebase copy's address before the site was renamed Canere, sends every path to the same
# path on canere.web.app. Run once; publish-firebase.sh now publishes canere.web.app.
set -e
OUT=$(mktemp -d); mkdir -p "$OUT/public"
printf '<!doctype html><meta charset="utf-8"><title>Canere</title><a href="https://canere.web.app">canere.web.app</a>' > "$OUT/public/index.html"
cat > "$OUT/firebase.json" <<'JSON'
{ "hosting": { "site": "interpresapp", "public": "public", "redirects": [ { "source": "/:path*", "destination": "https://canere.web.app/:path", "type": 301 } ] } }
JSON
(cd "$OUT" && npx -y firebase-tools@13 deploy --project agoral-a1 --only hosting:interpresapp --non-interactive)
