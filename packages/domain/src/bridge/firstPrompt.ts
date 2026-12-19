// A session Mycroft has just started has been handed its first prompt but has
// not yet taken it: Claude Code is still starting. Restarting it in that
// moment to deliver a message kills the process before the prompt is read, and
// the prompt is lost (seen 2026-12-20: a thread split one second after its
// parent's session started, and that session never did its work). So mail for
// such a session is left queued; it is handed over with the first prompt.
// Pure.

// PLACEHOLDER, not measured beyond a handful: how long a started session is
// given to take its first prompt before it is treated as any other idle
// session. In the runs seen it took under a second to 13 seconds. The bound
// exists so that a process that died while starting does not hold its mail
// for ever.
export const FIRST_PROMPT_WAIT_MS = 60_000;

/** Whether a session started at `startedAt` (ms; undefined when it has taken its prompt or was not started here) is still to take its first prompt. */
export function awaitsFirstPrompt(startedAt: number | undefined, now: number): boolean {
  return startedAt !== undefined && now - startedAt < FIRST_PROMPT_WAIT_MS;
}
