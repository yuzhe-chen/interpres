#!/bin/sh
# Claude Code Stop hook: a session working on Canere may not end while the translator's checks fail.
# When the translator (server, scripts/translator, test, public/js/lib) is unchanged since the last passing
# finish-check, it lets the session stop at once; otherwise it runs the finish check and, if anything fails,
# blocks the stop and hands the failures back as the reason. Disable it in /hooks.
input=$(cat)
cwd=$(printf '%s' "$input" | /usr/bin/python3 -c 'import json,sys; print(json.load(sys.stdin).get("cwd",""))' 2>/dev/null)
case "$cwd" in
  "$HOME/Cursor"|"$HOME/Cursor/interpres"|"$HOME/Cursor/interpres/"*) ;;
  *) exit 0 ;;
esac
cd "$HOME/Cursor/interpres" || exit 0
stamp=$(node -e "import('./scripts/translator/finish-check.mjs').then(m=>console.log(m.stateStamp()))" 2>/dev/null)
[ -n "$stamp" ] && [ "$stamp" = "$(cat .cache/finish-check.stamp 2>/dev/null)" ] && exit 0
out=$(node scripts/translator/finish-check.mjs 2>&1) && exit 0
printf '%s' "$out" | /usr/bin/python3 -c 'import json,sys; print(json.dumps({"decision":"block","reason":"The Canere translator is not done. Fix every failure as a rule (never list it), rerun, and publish:\n\n"+sys.stdin.read()[:6000]}))'
exit 0
