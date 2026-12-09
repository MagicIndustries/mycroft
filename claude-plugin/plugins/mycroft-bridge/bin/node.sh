#!/bin/sh
# Run with the first Node that actually starts (Homebrew's default node is broken on some machines).
for n in node /opt/homebrew/opt/node@22/bin/node /usr/local/bin/node; do
  if "$n" -e 0 >/dev/null 2>&1; then exec "$n" "$@"; fi
done
echo "mycroft-bridge: no working node found" >&2; exit 127
