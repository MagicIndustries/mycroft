// Owned forever — hodor never touches this file. It is the app's own record
// of who should hold what, and both the CLI and the boot sync read it.
//
// Shape is a CONTRACT between two halves that live in different repos:
//   - `hodor add model` appends to it (hodor .scratch/capability-gated-nav/04)
//   - identity's capability-sync applies it at boot (hodor-registry's own 04)
// Change the shape and both halves have to change together.
//
// ## What it does
//
// Each declared (role, capability) pair is granted exactly ONCE, ever — the
// first boot that sees it. After that the role admin is the authority:
//
//   - revoke a capability in the admin and no deploy hands it back;
//   - add a line here months later and the next boot grants it;
//   - a role named here that does not exist is created holding exactly these
//     keys, which grants nobody anything until a user is assigned to it.
//
// That is why "already granted" is tracked in its own table rather than
// inferred from whether the permission row was new. Inference needs no table
// and looks equivalent, but it makes a later edit to this file silently do
// nothing — a fresh instance of the bug this whole mechanism exists to fix.
//
// ## Editing it
//
// Keys are `<module>:<action>` — the same strings the routers gate on. Grant
// all the actions a role actually needs, not just `read`: a list that loads
// and a form that 403s on save is the original bug in miniature.
//
//   export const capabilityGrants: CapabilityGrants = {
//     Editor: ['post:read', 'post:create', 'post:update'],
//     Viewer: ['post:read'],
//   };

/** Role name → the capability keys that role should hold. */
export type CapabilityGrants = Record<string, readonly string[]>;

export const capabilityGrants: CapabilityGrants = {
  admin: [
    'thread-nudge:read',
    'thread-nudge:create',
    'thread-nudge:update',
    'thread-nudge:delete',
    'orchestrator-action:read',
    'orchestrator-action:create',
    'orchestrator-action:update',
    'orchestrator-action:delete',
    'project-repo:read',
    'project-repo:create',
    'project-repo:update',
    'project-repo:delete',
    'thread-worktree:read',
    'thread-worktree:create',
    'thread-worktree:update',
    'thread-worktree:delete',
    'merge-conflict:read',
    'merge-conflict:create',
    'merge-conflict:update',
    'merge-conflict:delete',
    'thread-project:read',
    'thread-project:create',
    'thread-project:update',
    'thread-project:delete',
    'repo:read',
    'repo:create',
    'repo:update',
    'repo:delete',
    'repo-need:read',
    'repo-need:create',
    'repo-need:update',
    'repo-need:delete',
    'machine:read',
    'machine:create',
    'machine:update',
    'machine:delete',
    'risk-rule:read',
    'risk-rule:create',
    'risk-rule:update',
    'risk-rule:delete',
    'work-limit:read',
    'work-limit:create',
    'work-limit:update',
    'work-limit:delete',
    'account:read',
    'account:create',
    'account:update',
    'account:delete',
    'quota-reading:read',
    'quota-reading:create',
    'quota-reading:update',
    'quota-reading:delete',
    'model-preference:read',
    'model-preference:create',
    'model-preference:update',
    'model-preference:delete',
    'model-trial:read',
    'model-trial:create',
    'model-trial:update',
    'model-trial:delete',
    'risk-check:read',
    'risk-check:create',
    'risk-check:update',
    'risk-check:delete',
    'term:read',
    'term:create',
    'term:update',
    'term:delete',
    'project-area:read',
    'project-area:create',
    'project-area:update',
    'project-area:delete',
    'session-replacement:read',
    'session-replacement:create',
    'session-replacement:update',
    'session-replacement:delete',
    'plan:read',
    'plan:create',
    'plan:update',
    'plan:delete',
    'plan-step:read',
    'plan-step:create',
    'plan-step:update',
    'plan-step:delete',
    'result-packet:read',
    'result-packet:create',
    'result-packet:update',
    'result-packet:delete',
    'delivery:read',
    'delivery:create',
    'delivery:update',
    'delivery:delete',
  ],
};

/**
 * Capability keys that are held by no role ON PURPOSE — reserved for `'*'`
 * holders (superusers). The role admin lists these apart from the ones that
 * are simply ungranted, so a deliberate choice never reads as a permanent
 * defect nobody can clear.
 *
 * **Prefer declaring it on the action.** Since core 3.13.0 an action carries
 * the fact itself — `admin: { describe: 'Administer settings', reserved: true }`
 * — which is the better home: the fact moves with the action or not at all.
 * A key listed here is a string nothing checks, so renaming or removing the
 * action leaves an entry describing a capability that no longer exists,
 * inside the very report whose job is to notice capabilities nobody holds.
 *
 * This list remains as a fallback and is unioned with what the declarations
 * say, so nothing breaks by staying here. It will be dropped once nothing
 * needs it.
 *
 *   export const reservedCapabilities: readonly string[] = ['audit:purge'];
 */
export const reservedCapabilities: readonly string[] = [];
