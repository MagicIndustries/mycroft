#!/bin/sh
# Claude Code's status line command for sessions Mycroft starts. Nobody reads
# the line itself: it is here because the status line's input is the one place
# Claude Code reports how much of the account's subscription limits is used
# (rate_limits: five_hour and seven_day, each used_percentage and resets_at).
# The input is passed on to Mycroft only when those figures have changed since
# the last time, so a session redrawing its line does not post each time.
# Fails open and silent: without ~/.mycroft/node.env, or with Mycroft down,
# nothing happens.
# Where Mycroft keeps its things on this machine; a second instance sets its own.
MYCROFT_HOME="${MYCROFT_HOME:-$HOME/.mycroft}"

body=$(cat)
printf 'mycroft'
[ -f "$MYCROFT_HOME/node.env" ] || exit 0
case "$body" in *'"rate_limits"'*) ;; *) exit 0 ;; esac
# The figures after "rate_limits", as one line, to compare with last time.
now=$(printf '%s' "$body" | tr -d '\n' | sed 's/.*"rate_limits"//' | grep -o '"\(used_percentage\|resets_at\)":[0-9.]*' | tr '\n' ' ')
seen="${TMPDIR:-/tmp}/mycroft-usage-$(id -u)-$(printf '%s' "${CLAUDE_CONFIG_DIR:-default}" | cksum | cut -d' ' -f1)"
[ -f "$seen" ] && [ "$(cat "$seen")" = "$now" ] && exit 0
printf '%s' "$now" > "$seen"
. "$MYCROFT_HOME/node.env"
file=$(mktemp "${TMPDIR:-/tmp}/mycroft-usage.XXXXXX")
printf '%s' "$body" > "$file"
( curl --silent --fail --max-time 5 -X POST \
    -H 'content-type: application/json' -H "x-mycroft-token: $MYCROFT_TOKEN" \
    --data-binary @"$file" "$MYCROFT_URL/bridge/hooks/StatusLine" >/dev/null 2>&1; rm -f "$file" ) &
exit 0
