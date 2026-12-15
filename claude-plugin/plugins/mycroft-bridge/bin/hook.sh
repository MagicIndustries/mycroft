#!/bin/sh
# Post a Claude Code hook payload (stdin) to Mycroft and print its answer.
# Usage: hook.sh <Event> [max-seconds] [background]
# With "background" the payload is sent without waiting and nothing is printed:
# for events Mycroft only records (every tool call), so recording them never
# holds the session up.
# The node's address and token live in ~/.mycroft/node.env. Without that file,
# or with Mycroft down, this does nothing and the session carries on untouched;
# a failed call is noted in ~/.mycroft/hook.log so a lost event can be explained.
[ -f "$HOME/.mycroft/node.env" ] || exit 0
. "$HOME/.mycroft/node.env"
if [ "${3:-}" = background ]; then
  body=$(mktemp "${TMPDIR:-/tmp}/mycroft-hook.XXXXXX")
  cat > "$body"
  ( curl --silent --fail --max-time "${2:-5}" -X POST \
      -H 'content-type: application/json' -H "x-mycroft-token: $MYCROFT_TOKEN" \
      --data-binary @"$body" "$MYCROFT_URL/bridge/hooks/$1" >/dev/null 2>&1; rm -f "$body" ) &
  exit 0
fi
errfile=$(mktemp "${TMPDIR:-/tmp}/mycroft-hook.XXXXXX")
curl --silent --show-error --fail --max-time "${2:-5}" -X POST \
  -H 'content-type: application/json' -H "x-mycroft-token: $MYCROFT_TOKEN" \
  --data-binary @- "$MYCROFT_URL/bridge/hooks/$1" 2>"$errfile"
code=$?
err=$(cat "$errfile"); rm -f "$errfile"
[ "$code" -eq 0 ] || printf '%s %s exit=%s %s\n' "$(date -u +%FT%TZ)" "$1" "$code" "$err" >> "$HOME/.mycroft/hook.log"
exit 0
