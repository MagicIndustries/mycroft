#!/bin/bash
# A third Mycroft on this machine, for the scripted demo (scripts/demo/README.md).
#
#   instance.sh up        make it if it is not there, and start it
#   instance.sh down      stop it (its data stays)
#   instance.sh rebuild   throw its database away and make it again
#   instance.sh status
#
# Server on 4597, console on http://localhost:5194/console, database
# mycroft_demo. It runs the checkout this script is in. Its sessions are not
# Claude Code: `claude` on its PATH is scripts/demo/fake-claude.mjs, which
# plays each session from the demo's script and passes Mycroft's own model
# calls (print mode) through to the real CLI. So Mycroft's naming, filing and
# split suggestions are real, the work is not, and nothing outside the demo's
# folders is touched: projects keep no folders here, so no repo is brought in.
set -e
DEMO="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$DEMO/../.." && pwd)"
MAIN_ENV="${MYCROFT_MAIN_ENV:-/Users/toby/dev/projects/mycroft/.env}"
DHOME="$HOME/.mycroft-demo"; WORK="$HOME/.mycroft/workspaces/_demo"
UIDN=$(id -u); L=net.magicindustries.mycroft.demo
set -a; . "$MAIN_ENV"; set +a
DB=mycroft_demo; PORT=4597; CLIENT=5194
REAL_CLAUDE="$(command -v claude || echo "$HOME/.local/bin/claude")"
export PATH="/opt/homebrew/opt/node@22/bin:$HOME/.local/bin:$HOME/Library/pnpm/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
pg() { docker exec -i -e PGPASSWORD="$HODOR_DBPASS" mycroft-postgres-1 "$@"; }
sql() { pg psql -U "$HODOR_DBUSER" -d "$DB" -At -v ON_ERROR_STOP=1 -c "$1"; }

# Reference data the demo starts with. No project folders: nothing real is checked out.
KEEP="user role permission role_permission role_assignment capability_grant session organisation account model_option model_preference work_limit service setting project repo term machine"

build_db() {
  pg psql -U "$HODOR_DBUSER" -d postgres -At -c "drop database if exists $DB" -c "create database $DB" >/dev/null
  (cd "$REPO" && env -u DATABASE_URL HODOR_DBNAME=$DB pnpm exec drizzle-kit push --force >/dev/null)
  args=(); for t in $KEEP; do args+=(-t "public.\"$t\""); done
  pg pg_dump -U "$HODOR_DBUSER" -d "$HODOR_DBNAME" --data-only --disable-triggers "${args[@]}" \
    | pg psql -U "$HODOR_DBUSER" -d "$DB" -q -v ON_ERROR_STOP=1 >/dev/null
  sql "update term set from_thread_id=null" >/dev/null
  mkdir -p "$DHOME"
  (umask 077; printf 'email=demo@mycroft.test\npassword=demo-%s\n' "$(openssl rand -hex 6)" > "$DHOME/demo-login")
  (cd "$REPO" && ADMIN_PASSWORD="$(sed -n 's/^password=//p' "$DHOME/demo-login")" HODOR_DBNAME=$DB \
    ./node_modules/.bin/tsx --env-file-if-exists="$MAIN_ENV" packages/domain/scripts/seed-admin.ts demo@mycroft.test >/dev/null)
  echo "database $DB built: $(sql 'select count(*) from project') projects"
}

make_home() {
  mkdir -p "$DHOME/bin" "$WORK" "$DHOME/sim"
  sed -E "/^MYCROFT_URL=/s#:[0-9]+#:$PORT#" "$HOME/.mycroft/node.env" > "$DHOME/node.env"
  grep -v -E '^(PORT|HODOR_DBNAME|STORAGE_ROOT|MYCROFT_HOME|MYCROFT_WORKSPACES|DATABASE_URL)=' "$MAIN_ENV" > "$DHOME/server.env"
  printf 'PORT=%s\nHODOR_DBNAME=%s\nSTORAGE_ROOT=%s\nMYCROFT_HOME=%s\nMYCROFT_WORKSPACES=%s\nMYCROFT_REPOS=%s\n' \
    "$PORT" "$DB" "$DHOME/storage" "$DHOME" "$WORK" "$DHOME/repos" >> "$DHOME/server.env"
  chmod 600 "$DHOME/server.env" "$DHOME/node.env"
  # `claude` for this instance only.
  cat > "$DHOME/bin/claude" <<RUN
#!/bin/zsh
export DEMO_REAL_CLAUDE="$REAL_CLAUDE" DEMO_HOME="$DHOME" DEMO_URL="http://localhost:$PORT"
exec node "$DEMO/fake-claude.mjs" "\$@"
RUN
  chmod +x "$DHOME/bin/claude"
  cat > "$DHOME/run-server.sh" <<RUN
#!/bin/zsh
export PATH="$DHOME/bin:$PATH"
cd "$REPO" || exit 1
exec ./node_modules/.bin/tsx --env-file="$DHOME/server.env" packages/server/src/main.ts
RUN
  cat > "$DHOME/run-client.sh" <<RUN
#!/bin/zsh
export PATH="$PATH"
cd "$REPO/packages/client" || exit 1
API_PORT=$PORT exec pnpm exec vite --port $CLIENT --strictPort
RUN
  chmod +x "$DHOME/run-server.sh" "$DHOME/run-client.sh"
  for n in server client; do
    cat > "$DHOME/$L.$n.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$L.$n</string>
  <key>ProgramArguments</key><array><string>$DHOME/run-$n.sh</string></array>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$HOME/.mycroft/logs/demo-$n.log</string>
  <key>StandardErrorPath</key><string>$HOME/.mycroft/logs/demo-$n.log</string>
</dict></plist>
PL
  done
}

running() { launchctl print "gui/$UIDN/$L.$1" >/dev/null 2>&1; }
stop() { for n in server client; do running $n && launchctl bootout "gui/$UIDN/$L.$n"; done; true; }
start() {
  # A bootstrap straight after a bootout can be refused while the old job is still going.
  for n in server client; do
    for i in 1 2 3 4 5; do running $n && break; launchctl bootstrap "gui/$UIDN" "$DHOME/$L.$n.plist" 2>/dev/null || sleep 2; done
  done
  for i in $(seq 1 40); do curl -s -o /dev/null "http://localhost:$PORT/" && curl -s -o /dev/null "http://localhost:$CLIENT/" && break; sleep 1; done
}
status() {
  for n in server client; do running $n && echo "$n: running" || echo "$n: stopped"; done
  curl -s -o /dev/null -m 3 -w "server on $PORT answers: %{http_code}\n" "http://localhost:$PORT/" || echo "server on $PORT: no answer"
  echo "console: http://localhost:$CLIENT/console"
}

case "${1:-status}" in
  up)
    make_home
    pg psql -U "$HODOR_DBUSER" -d postgres -At -c "select 1 from pg_database where datname='$DB'" | grep -q 1 || build_db
    start; status ;;
  down) stop; pkill -f "scripts/demo/sim.mjs" || true; status ;;
  rebuild) stop; pkill -f "scripts/demo/sim.mjs" || true; rm -rf "$DHOME/sim" "$WORK"; make_home; build_db; start; status ;;
  status) status ;;
  *) echo "usage: instance.sh up|down|rebuild|status"; exit 2 ;;
esac
