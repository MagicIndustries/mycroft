#!/bin/sh
# Run a script with a Node that actually starts. A machine's default `node` can
# be broken (a half-upgraded Homebrew is enough), and probing for a working one
# costs seconds when the broken one crashes, so the answer is remembered in
# ~/.mycroft/node-bin and re-probed only when that stops working.
cache="$HOME/.mycroft/node-bin"
if [ -r "$cache" ]; then
  n=$(cat "$cache")
  [ -x "$n" ] && exec "$n" "$@"
fi
for n in "$(command -v node 2>/dev/null)" /opt/homebrew/opt/node@22/bin/node /opt/homebrew/bin/node /usr/local/bin/node; do
  [ -n "$n" ] && [ -x "$n" ] || continue
  if "$n" -e 0 >/dev/null 2>&1; then
    mkdir -p "$HOME/.mycroft" && printf '%s\n' "$n" > "$cache"
    exec "$n" "$@"
  fi
done 2>/dev/null
echo "mycroft: no working node found" >&2
exit 127
