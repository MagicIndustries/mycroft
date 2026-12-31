#!/bin/sh
# Post a Claude Code hook payload (stdin) to Mycroft and print its answer.
# Usage: hook.sh <Event> [max-seconds] [background|gate|hold]
# With "background" the payload is sent without waiting and nothing is printed:
# for events Mycroft only records (every tool call), so recording them never
# holds the session up.
# With "gate" the call is the check on a risky action (see risk.service.ts) and
# fails closed: when Mycroft cannot be reached after a few tries, the action is
# refused, because a production change must not run unchecked just because the
# server was down. Everything else here fails open.
# With "hold" the call is a request for permission that Mycroft holds open until
# someone answers. A restart of Mycroft drops the open request, and with no
# answer Claude Code shows its own prompt, where a background session waits for
# good: nobody is at it. So a dropped or refused connection is tried again, and
# Mycroft asks afresh once it is back. PLACEHOLDER, not measured: 20 tries 3
# seconds apart, to outlast a restart; replace from how long restarts take.
# The node's address and token live in ~/.mycroft/node.env. Without that file,
# or with Mycroft down, this does nothing and the session carries on untouched;
# a failed call is noted in ~/.mycroft/hook.log so a lost event can be explained.
# Where Mycroft keeps its things on this machine; a second instance sets its own.
MYCROFT_HOME="${MYCROFT_HOME:-$HOME/.mycroft}"

[ -f "$MYCROFT_HOME/node.env" ] || exit 0
. "$MYCROFT_HOME/node.env"
if [ "${3:-}" = background ]; then
  body=$(mktemp "${TMPDIR:-/tmp}/mycroft-hook.XXXXXX")
  cat > "$body"
  ( curl --silent --fail --max-time "${2:-5}" -X POST \
      -H 'content-type: application/json' -H "x-mycroft-token: $MYCROFT_TOKEN" \
      --data-binary @"$body" "$MYCROFT_URL/bridge/hooks/$1" >/dev/null 2>&1; rm -f "$body" ) &
  exit 0
fi
if [ "${3:-}" = gate ]; then
  body=$(mktemp "${TMPDIR:-/tmp}/mycroft-hook.XXXXXX")
  errfile=$(mktemp "${TMPDIR:-/tmp}/mycroft-hook.XXXXXX")
  cat > "$body"
  out=$(curl --silent --show-error --fail --retry 5 --retry-delay 2 --retry-connrefused \
    --max-time "${2:-3590}" -X POST \
    -H 'content-type: application/json' -H "x-mycroft-token: $MYCROFT_TOKEN" \
    --data-binary @"$body" "$MYCROFT_URL/bridge/hooks/$1" 2>"$errfile")
  code=$?
  err=$(cat "$errfile"); rm -f "$errfile" "$body"
  if [ "$code" -eq 0 ]; then printf '%s' "$out"; exit 0; fi
  printf '%s %s exit=%s %s\n' "$(date -u +%FT%TZ)" "$1" "$code" "$err" >> "$MYCROFT_HOME/hook.log"
  printf '%s' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"Mycroft could not be reached to check this action against its risk rules, so it was not run. Wait a moment and try again."}}'
  exit 0
fi
if [ "${3:-}" = hold ]; then
  body=$(mktemp "${TMPDIR:-/tmp}/mycroft-hook.XXXXXX")
  errfile=$(mktemp "${TMPDIR:-/tmp}/mycroft-hook.XXXXXX")
  cat > "$body"
  tries=0
  while :; do
    out=$(curl --silent --show-error --fail --max-time "${2:-3590}" -X POST \
      -H 'content-type: application/json' -H "x-mycroft-token: $MYCROFT_TOKEN" \
      --data-binary @"$body" "$MYCROFT_URL/bridge/hooks/$1" 2>"$errfile")
    code=$?
    [ "$code" -eq 0 ] && break
    printf '%s %s exit=%s %s\n' "$(date -u +%FT%TZ)" "$1" "$code" "$(cat "$errfile")" >> "$MYCROFT_HOME/hook.log"
    # 7 refused, 52 empty reply, 56 connection reset: Mycroft is down or restarting.
    case "$code" in 7|52|56) ;; *) break ;; esac
    tries=$((tries + 1))
    [ "$tries" -ge 20 ] && break
    sleep 3
  done
  rm -f "$errfile" "$body"
  [ "$code" -eq 0 ] && printf '%s' "$out"
  exit 0
fi
errfile=$(mktemp "${TMPDIR:-/tmp}/mycroft-hook.XXXXXX")
curl --silent --show-error --fail --max-time "${2:-5}" -X POST \
  -H 'content-type: application/json' -H "x-mycroft-token: $MYCROFT_TOKEN" \
  --data-binary @- "$MYCROFT_URL/bridge/hooks/$1" 2>"$errfile"
code=$?
err=$(cat "$errfile"); rm -f "$errfile"
[ "$code" -eq 0 ] || printf '%s %s exit=%s %s\n' "$(date -u +%FT%TZ)" "$1" "$code" "$err" >> "$MYCROFT_HOME/hook.log"
exit 0
