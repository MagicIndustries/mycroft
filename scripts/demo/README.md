# The console demo

A repeatable, recorded run of Mycroft's console in use: several long-running
workstreams across emagineer-core, emagineerRN, Mycroft and mdhatter, new
thoughts typed as they come, notes, a split suggestion taken with Tab, two
questions answered and an upload approved from the needs-you list, and moves
between threads from the keyboard. A badge shows each key or click, and a
caption says what is happening.

**The work is made up. Mycroft is not.** The demo runs a third Mycroft (its own
database, ports and home) whose `claude` is `fake-claude.mjs`. Mycroft's own
model calls (reading the general line, naming and filing threads, choosing
models, suggesting splits) go to the real Claude Code CLI in print mode, so
the filing is genuine. Each session is played by `sim.mjs` from a script in
`scenario.mjs`: tool calls, progress lines, split proposals, questions and a
permission prompt, sent over the same HTTP calls a real session's hooks and
bus tools make. Projects keep no folders in the demo database, so no repo is
brought in and nothing outside `~/.mycroft-demo` and
`~/.mycroft/workspaces/_demo` is written.

## Run it

```sh
scripts/demo/instance.sh rebuild   # fresh demo database (server 4597, console 5194)
node scripts/demo/setup.mjs        # limits for a dozen sessions
node scripts/demo/record.mjs       # about ten minutes; prints the mp4 path and checks the filing
scripts/demo/instance.sh down      # when done
```

Recording needs Playwright with Chromium, looked for in `PLAYWRIGHT_DIR`
(default `~/.mycroft/dev/demo-tools`: `npm i playwright@1.49.1 && npx
playwright install chromium` there), and ffmpeg. Videos go to
`~/.mycroft-demo/video`. `node scripts/demo/peek.mjs` prints the threads and
what needs the operator. `DEMO_SPEED=2` (in the server's environment) plays
the sessions twice as fast. What each played session did is in
`~/.mycroft-demo/sim/sim.log`.

To change the story: the work each session does is in `scenario.mjs`, and
what the operator types and keys is in `record.mjs` ("The story").

## What it checks

The long-running threads and the project each belongs to are in `THREADS` in
`scenario.mjs`. Mycroft files every thread itself from what is typed; the run
gives each thread the operator's name and checks it ended up under its
project (or unfiled), prints `filing: N of N as expected`, and exits non-zero
on any mismatch.
Trial D1 line, safe to remove.
