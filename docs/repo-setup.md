# Repo set-up survey

Surveyed 2026-12-12 on this Mac (Darwin 25.5, Apple Silicon), from files only. Nothing was
installed, built or changed. Env files were read for variable NAMES only.

"Stated" means the repo itself gives the command (package.json script, README, onboarding doc).
"Inferred" means the repo does not say and the command is the standard one for that toolchain.

## What this machine has

| Tool | State |
|---|---|
| Homebrew | 7.0.10 |
| node (default, `/opt/homebrew/bin/node`, 26.7.0) | **Broken.** Linked against `libsimdjson.33.dylib`; installed simdjson 5.0.3 ships `.34`. `node`, `npm`, `npx`, `yarn` all fail with a dyld error |
| node@22 (`/opt/homebrew/opt/node@22/bin`) | v22.23.3, works, with npm 10.9.9 and corepack 0.36.0. Not on PATH. Its `npm` only works when that directory is first on PATH (the shebang is `env node`) |
| nvm | 0.40.6 installed, **no Node versions installed** (`~/.nvm/versions/node` absent) |
| pnpm | 11.25.0 standalone (`~/Library/pnpm`, `@pnpm/exe`, does not need node). Switches itself to a repo's `packageManager` pin (reported 10.22.0 inside emagineer-core) |
| yarn | Homebrew yarn classic, broken with default node. No corepack on PATH |
| bun | not installed |
| GitHub Packages auth | **`~/.npmrc` does not exist.** No pnpm rc either. `gh` is logged in with `read:packages` scope |
| ruby | system 2.6.10 (bundler 1.17.2); rbenv 1.3.2 with **3.4.4** only (bundler 2.7.1, rails 8.0.2.1 gems present). rbenv global = system |
| python | python3 3.15.0 (Homebrew), also 3.14, 3.13; uv 0.12.5 with managed CPython 3.12.14 |
| rust | rustc/cargo 1.97.1 from **Homebrew**; **no rustup**; only target `aarch64-apple-darwin`. `~/.cargo/bin` is on PATH but absent. No `cargo tauri` |
| Xcode | Xcode.app 26.6 (17F113) installed, but `xcode-select -p` = `/Library/Developer/CommandLineTools`, so `xcodebuild` fails. First-launch check returns 69 (not completed). No simulator runtimes. CLT 26.6 present |
| CocoaPods | not installed |
| Java | `java_home` lists only JDK 26 (Homebrew openjdk 26.0.2.1, Temurin 26). `JAVA_HOME` in `~/.zshrc` points at `/Library/Java/JavaVirtualMachines/zulu-17.jdk`, which **does not exist**. Homebrew `openjdk@17` (17.0.20.1) is installed but keg-only and unlinked. Android Studio bundles JBR 25 |
| Android SDK | `ANDROID_HOME`/`ANDROID_SDK_ROOT` = `~/Library/Android/sdk`. platforms 36 and 37.0; build-tools 35.0.0, 36.0.0; NDK 27.1.12297006 (`NDK_HOME` set); cmake; emulator binary; adb 37.0.1. **No cmdline-tools (`sdkmanager`), no system images, no AVDs** |
| Docker | CLI 29.7.1, Compose v5.1.2, engine = OrbStack (running). Docker.app also installed. One container up: `mycroft-postgres-1` (postgres:16 on 127.0.0.1:5442) |
| Postgres | client only: `psql` 18.6 from `libpq`. **No server installed.** `~/.zshrc` adds `postgresql@15/bin` to PATH, which does not exist |
| Redis | not installed |
| Mailpit | Homebrew service running (1025 / 8025) |
| Caddy | installed (not running) |
| Unity | Hub installed. Editors: `6000.0.59f2` (Android module only), `6000.5.7f1` (macOS + WebGL modules) |
| Blender | 5.2.2 LTS |
| aws | 2.36.21 |
| tofu | 1.12.5 (terraform not installed; core's infra docs use tofu) |
| heroku, eas, fastlane, restic, ansible, wrangler, just, gradle, mise, asdf | not installed |
| vips, imagemagick, libpq, librsvg, git-lfs, watchman, ffmpeg, gh | installed |

`~/.zshrc` also carries stale lines from another machine: `openjdk@21`, `postgresql@15`,
`/Users/tobytremayne/...` paths.

## (a) One row per repo

Paths: `E/` = `/Users/toby/dev/work/emagineer/`, `P/` = `/Users/toby/dev/projects/`.

| Repo | Type | Toolchain declared | Install | Dev | Test | Build | Services and env names | Deps installed? | Missing on this machine |
|---|---|---|---|---|---|---|---|---|---|
| `E/emagineer-core` | pnpm workspace, Hodor app (9 packages) | node >=22 (CI and Dockerfile: 22), `packageManager` pnpm@10.22.0, `@magicindustries` scope on GitHub Packages | `pnpm install` | `pnpm dev` (API :3000, admin :5173, hub :5174); or `./deploy/local.sh up` for the docker stack | `pnpm test`; gates: `pnpm typecheck && pnpm test && pnpm lint && pnpm lint:deps` | `pnpm --recursive build` (Dockerfile only; no root build script) | Native Postgres 16 (`createdb emagineer_core`, then `./deploy/seed.sh native`, which wants `postgresql@16`'s `pg_restore`). Redis optional (`REDIS_URL` absent = inline jobs). Env: `HODOR_DBHOST/PORT/NAME/USER/PASS`, `BRICKIE_PARTS_DIR`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `REBRICKABLE_API_KEY`, optional `S3_*`, `SMTP_TRANSPORT`, `MAIL_FROM`, `STORAGE_ROOT`. No `.env` exists | No | Working node 22 on PATH; `~/.npmrc` token; Postgres 16 server; `.env`; the parts catalog for `BRICKIE_PARTS_DIR` (not in any repo) |
| `E/emagineer-website` | pnpm workspace, Hodor app (admin + website) | node >=22, pnpm@10.22.0, GitHub Packages | `pnpm install` | `pnpm dev` | `pnpm test` (+ typecheck, lint, lint:deps) | none stated | Postgres at `DATABASE_URL` (drizzle default `localhost:5432/app`). `.env` exists: `STORAGE_ROOT`, `DATABASE_URL`, `PORT`, `API_PORT`, `REVALIDATE_SECRET`. `pnpm db:migrate`, `pnpm seed` | No | node 22 on PATH; `~/.npmrc` token; a Postgres server. **No README or getting-started doc** |
| `P/mycroft` | pnpm workspace, Hodor app | node >=22, pnpm@10.22.0, GitHub Packages | `pnpm install` | `pnpm dev` | `pnpm test` (+ typecheck, lint, lint:deps) | none stated | Postgres 16 via `docker compose up -d` (port 5442, running now). `.env` exists: `HODOR_DB*`, `STORAGE_ROOT`, `PORT`, `MYCROFT_NODE_TOKEN`, `MYCROFT_CLAUDE_PLUGIN_DIR`, `MYCROFT_CLAUDE_SETTINGS` | **Yes** | node 22 on PATH (default node is broken); `~/.npmrc` token for any re-install |
| `E/emagineer-companion` | VS Code extension, pnpm single package | pnpm@10.22.0, CI node 20, `engines.vscode ^1.93.0` | `pnpm install --frozen-lockfile` | `pnpm watch` | `pnpm test`, `pnpm test:smoke`, `pnpm lint`, `pnpm typecheck` | `pnpm build`; `pnpm package` (VSIX) | none | No (stale `dist/` present) | working node |
| `E/brickie-export` | Node tool: Vite + tsx server, pnpm | node >=22, pnpm (unpinned) | `pnpm install` | `pnpm start` (or double-click `Start Brickie Export.command`) | `pnpm test`, `pnpm typecheck` | `vite build` (inside start) | Heroku CLI sign-in to `emagineer-webservices-dev`/`-prod`, or a complete `.env`: `BRICKIE_EXPORT_DEV_DATABASE_URL`, `BRICKIE_EXPORT_PROD_DATABASE_URL`, `BRICKIE_EXPORT_S3_BUCKET/REGION/ACCESS_KEY_ID/SECRET_ACCESS_KEY`. `.env` exists. Maintainer scripts need a core checkout beside it and core's DB | No | working node; heroku CLI (only if `.env` is incomplete) |
| `E/hodor-dev-proxy` | Node CLI, zero dependencies, no lockfile | node 20+ | none (`./dev-setup.sh` symlinks `hodorproxy` into Homebrew bin; then `hodorproxy setup`) | `hodorproxy up` | none | none; publish with `pnpm publish --no-git-checks` | Caddy | n/a | working node. Caddy is present |
| `E/emagineerRN` | Expo React Native (SDK 56, RN 0.85.3, expo-router), CNG: no `ios/` or `android/` committed | **Conflict:** `packageManager` yarn@4.6.0, lockfile `package-lock.json`, README `npm install`, CLAUDE.md "`bun` (or `npm`)". No node pin. EAS project configured | `npm install` (runs `patch-package`) | `npx expo start`; `npm run android` / `npm run ios` | `npm test` (jest-expo), `npm run lint` | EAS profiles `development`, `preview`, `test`, `staging`, `production`; local `expo run:*` | emagineer-core's public API. `.env.local` from `.env.example`: `EXPO_PUBLIC_API_SERVER_URL`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, optional `EXPO_PUBLIC_SAMPLE_COLLECTION` | No | working node/npm; `~/.npmrc` token (`@magicindustries/ldraw`, `scene`); valid JDK 17 `JAVA_HOME`; for iOS: `xcode-select` to Xcode.app, first launch, simulator runtime, CocoaPods; eas-cli; `.env.local`. `push-build` script hard-codes `/Users/tobytremayne/Library/Android/sdk` |
| `/Users/toby/dev/corymbia/CorymbiaAndroidFieldKit` | Expo React Native (SDK 57, RN 0.86.3) in a pnpm + Turborepo monorepo, Android only, CNG | README: Node v22.12.0, pnpm 9.12.0 (`packageManager`), `node-linker=hoisted` | `pnpm install` | `cd apps/fieldkit && npx expo run:android` (needs a connected device); `npx expo prebuild --platform android --clean` after `app.json` changes | `pnpm turbo run test`, `pnpm turbo run lint`, `pnpm turbo run typecheck`, `pnpm run lint:verify-rules` | `pnpm build`; release: `npx expo run:android --variant release` | none (offline-first, SQLite). No env files | **Yes** (`node_modules`); `android/` not generated | working node; valid JDK 17 `JAVA_HOME`. Not an Android Gradle project despite the name |
| `E/emagineer-webservices` | Rails 8 API + Sidekiq, with a one-package yarn classic install | `.ruby-version` 3.4.4; **conflict:** `.node-version` v24.19.0 vs `.tool-versions` nodejs 20.18.0 vs ONBOARDING.md "Node.js 20.18.0" (LOCAL-DEVELOPMENT.md says 24.19.0); bundler 2.7.1; Postgres pinned 16.13 | `bundle install` then `yarn --frozen-lockfile` (or `bin/setup`) | `bin/dev up` (starts compose services, checks toolchain, runs web :3000 + Sidekiq); then `bin/dev pull-data`, `bin/dev migrate` | `bundle exec rspec`; `standardrb`; `brakeman` | none (Heroku Procfile) | Docker: `compose.yaml` gives postgres:16.13 (:5433), redis:7 (:6380), mailpit (:1026/:8026). vips + imagemagick. `.env.development` exists (from `.env.development.example`); the one required pair is `SNAPSHOT_AWS_ACCESS_KEY_ID` / `SNAPSHOT_AWS_SECRET_ACCESS_KEY`; also `PGHOST/PGPORT/PGUSER/PGPASSWORD`, `REDIS_URL`, `SECRET_KEY_BASE`, `OPENAI_*`, `GEMINI_*`, `S3_SOURCE_*`, `REBRICKABLE_API_KEY`, `BRICKSET_API_KEY` and many optional | **Gems yes** (`bundle check` passes under rbenv 3.4.4); `node_modules` present | Node 24.19.0 (nvm has none) and a working yarn |
| `E/ldview_api` | Sinatra app, meant to run in Docker | `.ruby-version` 3.3.6, but the Dockerfile base is Ruby 3.0 on Ubuntu 20.04 with an **amd64-only** LDView `.deb`; bundler 2.2.33 | `docker build -t $DOCKER_IMAGE --ssh default .` | `docker-compose up app` (port 4567) | none | the docker build | Docker. `DOCKER_IMAGE` comes from a `.env` that is **not in the repo and has no example**; `LD_DRAW_PATH` is set in the image | No | `.env` with `DOCKER_IMAGE`; amd64 emulation in OrbStack; ruby 3.3.6 only if run natively. README points at a Bitbucket remote and a `development` branch |
| `E/ldraw_org_csv_generator` | Plain Ruby script | `.ruby-version` 3.3.6, bundler 2.2.32 | `bundle install` | `ruby run.rb` (long scrape of ldraw.org) | none | none | network only | No | ruby 3.3.6 |
| `E/emagineer-unity-client` | Unity project, plus fastlane Gemfile and a small Android Gradle sub-project (`AndroidStickerKeyboard`, Gradle 8.5, compileSdk 33) | Unity `6000.0.59f2`; fastlane 2.225.0 (bundler 2.5.16), no ruby pin | Open in Unity Hub; packages resolve from `Packages/manifest.json` (git URLs). `bundle install` for fastlane | Press Play in the editor; local device builds need the `ENV_EDGE` define and a clean addressables build | Unity Test Runner (EditMode/PlayMode asmdefs exist); no CLI command stated | Unity Cloud Build, triggered by PR title tags through `buildVersion.yml` | emagineer-webservices API (dev environment by default). Unity account in the emagineer org | `Library/` present (3.5 GB) | iOS Build Support module for 6000.0.59f2 (only Android is installed); Xcode selected, for local iOS builds; fastlane gems |
| `E/emagineer-unity-addressable-assets` | Built asset bundles only (`Android/`, `iOS/`, 2.9 GB). Data, not code | none | none | none | none | none | none | n/a | nothing. No README |
| `P/chapters` | **Tauri v2** (Rust) + React 19 / Vite 7 frontend; Android target generated; Cloudflare Worker in `sync-endpoint/` | Crates: tauri 2.11.5, tauri-build 2.6.3, wry 0.55.1. JS: `@tauri-apps/cli ^2` (2.11.x in `package-lock.json`). No Rust or Node pin. Android: Gradle 8.14.3, AGP 8.11.0, compileSdk 36, minSdk 24 | `npm install` (committed lockfile is `package-lock.json`; `tauri.conf.json` calls `npm run dev`/`npm run build`) | `npm run tauri dev` (stated in `.scratch`); Vite on :1420 | `cargo test` in `src-tauri` (inferred from `scripts/sync-probe.sh`); no JS tests | `npm run tauri build` (inferred); Android: `npm run tauri android dev` / `android build` (inferred) | none locally; syncs to the deployed worker `chapters-sync.magicindustries.workers.dev`. No env files | No (`node_modules`, `src-tauri/target` both absent) | See "chapters in detail" below |
| `P/emailAgent` | npm workspace: two Node packages + **Tauri v2** / Svelte 5 desktop app (`apps/mailhat`) | `.nvmrc` 24, `engines.node >=24`; Rust `rust-version = "1.80"`; tauri 2.11.5 | `npm install` at the root | `npm run app` in `apps/mailhat` (`tauri dev`, Vite :5184); `node src/cli.ts <cmd>` in each package | `npm test` per package (mailhat also runs `cargo test --lib`) | `npm run app:build` (macOS dmg + app, signs with an Apple Development identity if found) | Google OAuth client files under `~/.config/emailAgent/oauth/`; `GMAIL_USER`; backup: restic + `RESTIC_REPOSITORY` (Wasabi), Keychain password. `.env` exists in both packages | No | Node 24; restic (backup package only). Rust 1.97.1 and CLT are enough for the desktop build |
| `P/lego-vision` | Python / uv | `.python-version` 3.12, `requires-python >=3.12,<3.13` | `uv sync --group dev --extra train --extra mlx` | no server; modules under `src/lego_vision` | `uv run pytest`; `uv run pytest -m live` needs core's DB | none | core's catalogue DB for live tests; `LEGO_DATA_DIR`, `LDRAW_DIR`, `HODOR_DB*`. `.env` exists | No (`.venv` absent) | `~/data/lego-scanner` and an LDraw library on disk; core's database |
| `/Users/toby/dev/work/morpheus` | Python / uv, drives headless Blender | `requires-python >=3.12,<3.13`; Blender 5.2 LTS + ImportLDraw add-on | `uv sync` (`--extra train` for sim-to-real) | `uv run python -m morpheus.run <spec>` | `uv run pytest`; `-m blender` for Blender tests | none | `LEGO_DATA_DIR`, `LDRAW_DIR`, `BLENDER_BIN`. `.env` exists | **Yes** (`.venv`, CPython 3.12) | LDraw library and `~/data/lego-scanner` data root (neither on disk). Blender 5.2.2 is present |
| `P/research-test` | Research notes repo with two small npm TypeScript tools (`tools/brickie-check`, `tools/brickie-gen`) | none pinned; `@types/node ^22` | `npm install` in each tool (inferred) | `npm run check` (brickie-check) | `npm test` (vitest) | `npm run build` (tsc) | none | No | **Broken dependency path:** both tools depend on `file:/Users/tobytremayne/work/ldraw-verify`, which does not exist. The repo is at `/Users/toby/dev/work/emagineer/ldraw-verify` |
| `P/eshelf` | Single Node script (`lookupISBN.js`), Yarn Berry | `packageManager` yarn@3.6.3, `nodeLinker: node-modules`; depends on `node-libcurl` (native build) | `yarn install` via corepack (inferred) | `node lookupISBN.js` (inferred) | none | none | none stated | No; `.yarn/cache` partly present | corepack/yarn 3. **Not a git repo; README is one line; no setup information** |
| `P/homelab` | Two copied folders, **not a git repo**: `papermark/` (Next.js 14 + Prisma, third-party app) and `ansible/` (a Python venv with playbooks inside it) | papermark: node >=18.17, `pkgx.yaml` node@20 / npm@10 / python@3.11 | papermark: `npm install` | `npm run dev:prisma` then `npm run dev` | none | `npm run build` | papermark: Postgres (`POSTGRES_PRISMA_URL`, `POSTGRES_PRISMA_URL_NON_POOLING`), `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, plus Resend, Tinybird, QStash, Hanko, Trigger, upload (`NEXT_PRIVATE_UPLOAD_*`) names. `.env` exists | No | A Postgres server. **`ansible/` venv is dead:** its `python3.13` symlink targets `/Library/Frameworks/Python.framework/...` and it was created at `/Users/tobytremayne/work/homelab/ansible`; neither exists here. No ansible on the machine |
| `P/mdhatter` | Documents only (eval notes, an HTML comparison page, a 26 MB zip). Not a git repo. No code | none | none | open `app-comparison/index.html` | none | none | none | n/a | nothing. The real mdhatter app is not here |
| `P/mdhatter-skilleval` | Skill-evaluation harness: shell + Python scripts driving Claude Code over scenario repos. Not a git repo | none declared | none | `harness/build.sh`, `harness/run.sh <scenario>`, `harness/run-all.sh`, `harness/analyse.py` | none | none | Claude Code CLI | n/a | nothing declared |

### chapters in detail (Tauri)

- **Major version: Tauri 2.** `tauri = "2"` resolves to 2.11.5 in `Cargo.lock`; `tauri.conf.json` uses the
  v2 schema (`https://schema.tauri.app/config/2`); capabilities live in `src-tauri/capabilities/`
  (`default.json`, `mobile.json`). JS side: `@tauri-apps/api ^2`, `@tauri-apps/cli ^2`, plugins `dialog`,
  `opener`, `barcode-scanner`.
- **Package manager:** npm. `package-lock.json` is committed and `tauri.conf.json` runs `npm run dev` and
  `npm run build`. A `pnpm-lock.yaml` also sits in the folder, untracked (dated after the last
  `package.json` change) — a stray from someone running pnpm. Do not use it.
- **Targets:** macOS desktop (`bundle.targets: "all"`) and Android (`src-tauri/gen/android`, plus a local
  plugin crate `src-tauri/plugins/chapters-android`). iOS is **not** initialised (no `gen/apple`), although
  `mobile.json` lists `iOS` as a platform.
- **Rust:** no `rust-version`, no `rust-toolchain` file. Uses `rusqlite` with `bundled` (compiles SQLite, needs a
  C compiler), `reqwest` with rustls (no OpenSSL needed), `keyring` with `apple-native` on desktop.
- **The CLI** is the npm devDependency, run as `npm run tauri <cmd>`. `cargo tauri` is not needed.

Prerequisites and their state here:

| Need | For | State |
|---|---|---|
| Xcode Command Line Tools (clang, linker) | desktop build | present (26.6) |
| Rust stable | all | present: 1.97.1 from Homebrew, host target only |
| Node + npm | frontend, tauri CLI | **default node is broken**; node@22 works if put first on PATH |
| `node_modules` | all | **absent** — `npm install` not run |
| `src-tauri/target` | all | absent — first build compiles everything |
| rustup with Android targets `aarch64-linux-android`, `armv7-linux-androideabi`, `i686-linux-android`, `x86_64-linux-android` | Android | **missing: no rustup at all.** Homebrew rust cannot add targets |
| JDK 17 with a valid `JAVA_HOME` | Android (Gradle 8.14.3 / AGP 8.11.0) | **`JAVA_HOME` points at a JDK that is not installed.** The only registered JDKs are 26, which is newer than Gradle 8.14.3 is documented to run on. Homebrew `openjdk@17` is on disk, unlinked |
| `ANDROID_HOME`, `NDK_HOME`, SDK platform 36, build-tools, NDK | Android | present (NDK 27.1.12297006, platform 36, build-tools 35/36) |
| Android device or emulator | `tauri android dev` | adb present; no AVD or system image, so a physical device is the only option |
| Full Xcode selected, iOS targets, CocoaPods | iOS, if ever initialised | Xcode.app installed but not selected and first launch not run; no CocoaPods |
| wrangler | deploying `sync-endpoint/` | not installed; the folder has no `package.json`, so `npx wrangler` is the only route |

So: the macOS desktop app needs only a working node and `npm install`. Android needs rustup + targets and
a JDK 17 `JAVA_HOME` on top.

## (b) Repo types

### 1. Hodor app (pnpm workspace) — 3 repos

`emagineer-core`, `emagineer-website`, `mycroft`.

**Detect:** `hodor.lock` and `.hodor/` at the root, with `pnpm-workspace.yaml` and a `"dev": "hodor dev"` script.

**Routine:**
1. Node >=22 on PATH (22 is what CI and the Dockerfile use).
2. GitHub Packages token for the `@magicindustries` scope in `~/.npmrc` (repo `.npmrc` only sets the registry).
3. `pnpm install` (pnpm honours `packageManager: pnpm@10.22.0`).
4. Postgres 16 reachable; create the database; write `.env` (there is no file to copy in core — the doc says "create `.env`").
5. `pnpm db:migrate` (or seed).
6. `pnpm dev`.
7. Gates: `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm lint:deps`, then boot.

**Exceptions:**
- core: Postgres is expected **native** on 5432 (`postgresql@16`), seeded with `./deploy/seed.sh native`, then a password minted with `set-password.ts`. Needs `BRICKIE_PARTS_DIR` data from outside the repo. Has a full docker stack alternative (`./deploy/local.sh up`, which needs `NPM_TOKEN` in `deploy/.env.local`). Redis optional.
- mycroft: Postgres comes from its own `docker-compose.yml` on port 5442; `.env` already written.
- website: connection is a single `DATABASE_URL`; has `pnpm seed`; no setup documentation at all.

### 2. pnpm single-package Node/TypeScript tool — 2 repos (+1 zero-dependency CLI)

`emagineer-companion`, `brickie-export`; `hodor-dev-proxy` is the degenerate case.

**Detect:** `package.json` + `pnpm-lock.yaml`, no `pnpm-workspace.yaml`, no `hodor.lock`.

**Routine:** node on PATH, `pnpm install`, then the `test` and `build`/`start` scripts from `package.json`.

**Exceptions:** companion is a VS Code extension (`pnpm package` makes a VSIX; smoke test launches VS Code). brickie-export needs Heroku CLI sign-in or a filled `.env`. hodor-dev-proxy has no lockfile and nothing to install: run `./dev-setup.sh`, then `hodorproxy setup`.

### 3. Expo React Native — 2 repos

`emagineerRN`, `CorymbiaAndroidFieldKit` (`apps/fieldkit`).

**Detect:** `app.json` with an `expo` key and `expo` in dependencies. `eas.json` means EAS builds. No committed `ios/`/`android/` means prebuild (CNG).

**Routine:**
1. Node 22 on PATH; install with the lockfile's manager (`package-lock.json` -> `npm install`; `pnpm-lock.yaml` -> `pnpm install`).
2. Android: `JAVA_HOME` = JDK 17, `ANDROID_HOME` set, a device on adb; `npx expo run:android` (prebuilds on first run).
3. iOS: full Xcode selected, simulator runtime, CocoaPods; `npx expo run:ios`.
4. JS only: `npx expo start`. Tests: the `test` script (jest-expo).

**Exceptions:**
- emagineerRN: trust `package-lock.json` over the `packageManager` field (yarn@4.6.0) and over CLAUDE.md's `bun`. Needs the GitHub Packages token, `.env.local`, and a running emagineer-core (`EXPO_PUBLIC_API_SERVER_URL`, with the `/public` suffix; LAN IP for a physical device).
- Corymbia: monorepo, so install at the root with pnpm 9.12.0 and run Expo from `apps/fieldkit`. Android only. Use `npx expo prebuild --platform android --clean` after `app.json` changes. `expo run:android` never exits.

### 4. Tauri v2 + web frontend — 2 repos

`chapters`, `emailAgent/apps/mailhat`.

**Detect:** `src-tauri/tauri.conf.json` whose `$schema` ends `/config/2` (v1 would have a `tauri.allowlist` block and `@tauri-apps/cli ^1`), plus `src-tauri/Cargo.toml`. `src-tauri/gen/android` or `gen/apple` means mobile targets.

**Routine:**
1. Xcode CLT, Rust stable, Node (version per `.nvmrc`/`engines`).
2. Install JS deps with the manager `beforeDevCommand` names (`npm install` in both).
3. `npm run tauri dev` to run; `npm run tauri build` to bundle; `cargo test` in `src-tauri`.
4. Mobile only: rustup + mobile targets, JDK 17, Android SDK/NDK env vars; `npm run tauri android dev`.

**Exceptions:**
- chapters: has an Android target and a Cloudflare Worker sub-folder; ignore the untracked `pnpm-lock.yaml`.
- mailhat: lives in an npm workspace, so install at the repo root; Node 24; scripts are `npm run app` and `npm run app:build`; desktop only; build script looks for an Apple Development signing identity.

### 5. Rails — 1 repo

`emagineer-webservices`.

**Detect:** `Gemfile` containing `rails`, `bin/rails`, `config/application.rb`.

**Routine:** ruby from `.ruby-version` via rbenv; `bundle install`; JS deps if `package.json` exists; start backing services from `compose.yaml`; copy the env example; `bin/dev up`; `bundle exec rspec`.

**Exceptions (this repo):** `bin/dev up` does most of it and refuses to start if the env points at deployed infrastructure. Never copy env values from Heroku or a teammate. Data arrives with `bin/dev pull-data` (needs the snapshot AWS pair). Services use non-standard ports (5433, 6380, 1026). Needs vips and imagemagick.

### 6. Plain Ruby (script or Sinatra) — 2 repos

`ldraw_org_csv_generator`, `ldview_api`.

**Detect:** `Gemfile` without rails.

**Routine:** `rbenv install` the `.ruby-version`, `bundle install`, run the entry file.

**Exceptions:** ldview_api is only meaningful in Docker (it shells out to LDView under Xvfb): `docker build`, `docker-compose up app`. It needs a `.env` defining `DOCKER_IMAGE` that the repo does not provide, and the image is amd64.

### 7. Python / uv — 2 repos

`lego-vision`, `morpheus`.

**Detect:** `pyproject.toml` + `uv.lock`.

**Routine:** `uv sync` (uv fetches CPython 3.12), `cp .env.example .env`, `uv run pytest`.

**Exceptions:** lego-vision wants `uv sync --group dev --extra train --extra mlx` and core's database for live tests. morpheus needs Blender 5.2 LTS, the ImportLDraw add-on and an LDraw library for `-m blender` tests. Both share the data root `LEGO_DATA_DIR` (default `~/data/lego-scanner`).

### 8. Unity — 1 project (+1 asset-bundle repo)

`emagineer-unity-client`; `emagineer-unity-addressable-assets` holds its built bundles.

**Detect:** `ProjectSettings/ProjectVersion.txt` + `Assets/` + `Packages/manifest.json`.

**Routine:** install the exact editor version from `ProjectVersion.txt` through Unity Hub with the platform modules needed; add the project in Hub; let it import. Builds run in Unity Cloud Build.

**Exceptions:** the addressables repo has nothing to set up — it is output. The client also carries fastlane (`bundle install`) and a Gradle sub-project.

### 9. No set-up routine applies — 5 folders

`research-test` (notes plus two npm tools with a broken `file:` dependency), `eshelf` (one script, Yarn 3, no git), `homelab` (copied folders, no git), `mdhatter` (documents), `mdhatter-skilleval` (shell/Python harness, no manifest).

**Detect:** no `.git`, or no manifest at the root. The orchestrator should report these as "nothing to set up" rather than guess.

## (c) Missing on this machine

Commands are listed, not run.

| # | Missing | Needed by | Install |
|---|---|---|---|
| 1 | A working default `node` | every Node repo | `brew reinstall node` (relinks against the installed simdjson). Or stop using it: `nvm install 22 && nvm alias default 22` |
| 2 | Node 22 on PATH | the three Hodor apps, brickie-export, RN, Corymbia | `nvm install 22` (nvm is installed, with no versions), or `brew link --overwrite --force node@22` |
| 3 | Node 24 | emailAgent (`.nvmrc` 24), webservices (`.node-version` 24.19.0) | `nvm install 24.19.0` |
| 4 | GitHub Packages token in `~/.npmrc` | core, website, mycroft, emagineerRN, hodor-dev-proxy publish | `echo "//npm.pkg.github.com/:_authToken=$(gh auth token)" >> ~/.npmrc` (the gh token has `read:packages`) |
| 5 | PostgreSQL 16 server | core native dev and `seed.sh`, website, papermark | `brew install postgresql@16 && brew services start postgresql@16` |
| 6 | rustup and Android Rust targets | chapters Android | `brew install rustup && rustup default stable && rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android`; then put rustup's toolchain ahead of Homebrew `rust` on PATH (or `brew uninstall rust`) |
| 7 | JDK 17 that `JAVA_HOME` resolves to | emagineerRN, Corymbia, chapters Android, AndroidStickerKeyboard | `brew install --cask zulu@17` (matches the existing `~/.zshrc` line), or change the export to `/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home` |
| 8 | Xcode selected and initialised | any iOS build (RN, Unity, Tauri iOS) | `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer && sudo xcodebuild -license accept && xcodebuild -runFirstLaunch && xcodebuild -downloadPlatform iOS` |
| 9 | CocoaPods | emagineerRN iOS | `brew install cocoapods` |
| 10 | Android cmdline-tools, a system image, an AVD | emulator runs only (devices work now) | `brew install --cask android-commandlinetools`, then `sdkmanager "system-images;android-36;google_apis;arm64-v8a"` and `avdmanager create avd ...` |
| 11 | eas-cli | emagineerRN EAS builds | `npm install -g eas-cli` |
| 12 | Heroku CLI | brickie-export sign-in path | `brew tap heroku/brew && brew install heroku` |
| 13 | Ruby 3.3.6 | ldraw_org_csv_generator, ldview_api (native) | `rbenv install 3.3.6` |
| 14 | fastlane 2.225.0 | emagineer-unity-client uploads | `bundle install` in that repo under an rbenv ruby (it has no `.ruby-version`) |
| 15 | Unity iOS Build Support for 6000.0.59f2 | local iOS builds of the Unity client | Unity Hub > Installs > 6000.0.59f2 > Add modules > iOS Build Support |
| 16 | corepack / Yarn 3 | eshelf | `brew install corepack && corepack enable` (or use node@22's bundled corepack) |
| 17 | Redis | optional: core native with queues (`REDIS_URL`); webservices uses Docker | `brew install redis && brew services start redis` |
| 18 | restic | emailAgent `packages/backup` | `brew install restic` |
| 19 | ansible | homelab playbooks | `brew install ansible` (the copied venv cannot be repaired; recreate it) |
| 20 | wrangler | deploying chapters `sync-endpoint` | `npx wrangler deploy` on demand; nothing to install globally |
| 21 | Data that is in no repo | core (`BRICKIE_PARTS_DIR` parts catalog, about 150 MB); lego-vision and morpheus (`~/data/lego-scanner`, an LDraw library, the ImportLDraw Blender add-on) | no install command; must be copied from another machine or a teammate |

Not missing, despite appearances: Docker (OrbStack), tofu, aws, Blender 5.2, vips/imagemagick, ruby 3.4.4
with the webservices gems, Unity 6000.0.59f2 with Android support, Android SDK/NDK, adb, Caddy, Mailpit.

## Things that were surprising

- **`node` itself is broken** on this machine, which silently breaks npm and yarn too. pnpm keeps working because it is the standalone build.
- **No `~/.npmrc`**, yet mycroft has `node_modules` with `@magicindustries` packages — it was installed some other way (probably a token in the environment at the time). A fresh `pnpm install` in core or website will fail on auth.
- **Conflicting pins:** webservices says Node 24.19.0 in `.node-version` and LOCAL-DEVELOPMENT.md, 20.18.0 in `.tool-versions` and ONBOARDING.md. emagineerRN names three package managers. ldview_api pins Ruby 3.3.6 locally and 3.0 in its Dockerfile.
- **Paths from another machine** (`/Users/tobytremayne/...`): research-test's `ldraw-verify` dependency, emagineerRN's `push-build` script, homelab's ansible venv, and `~/.zshrc`.
- **Copied, incomplete folders:** `homelab`, `eshelf`, `mdhatter`, `mdhatter-skilleval` are not git repos. homelab's ansible venv is unusable. `mdhatter` contains no app.
- **No setup information:** `emagineer-website` (no README), `eshelf`, `emagineer-unity-addressable-assets`. emagineerRN's README is the unedited Expo template.
- **`CorymbiaAndroidFieldKit` is Expo/React Native**, not a native Android Gradle project.
- **chapters has two lockfiles**; only `package-lock.json` is tracked.
- `JAVA_HOME` is set to a JDK that is not installed, so every Gradle build fails before it starts even though a JDK 17 is on disk.

The mycroft repo needs Node 22.
