# Sentry: credentials for agent access

All claims below come from Sentry's own documentation, read on 2026-12-12. Each claim cites a source number from the Sources list at the end. "Not confirmed" means the docs I read did not say.

Short version: use **service accounts**. They are the only Sentry credential that can be limited to chosen projects, given a chosen set of scopes, and given an expiry. True read-only access is possible.

## 1. Credential types and which API each works with

| Credential | Prefix | Bound to | Works with | Notes |
|---|---|---|---|---|
| Service account token | `sntrym_` | A non-human account in one organization | Sentry web API (`/api/0/...`) as a Bearer token | You choose scopes and project access. Does not act as any person. [1] |
| Organization token | `sntrys_` | One organization, all its projects | CI endpoints only: releases, source map and debug file upload, code mappings | Fixed scope `org:ci`. Not customizable. Cannot read issues. [2][3] |
| Internal integration token | not stated | One organization, all its projects | Sentry web API | Scopes set on the integration and editable later. Up to 20 tokens per integration. No automatic expiry. [2][4] |
| Personal token (user auth token) | not stated | One user, every org and project that user can reach | Sentry web API, including user-specific endpoints | Scopes chosen at creation, not editable later. Dies if the user leaves the org. Sentry advises against it for CI. [2][5] |
| OAuth access token | n/a | A user, via the `sentry` CLI login or the remote MCP server | Sentry web API | Access tokens expire after 30 days and are renewed with a refresh token. [5] |
| DSN (client key) | URL | One project | Event ingestion only | **Not a read credential.** "DSNs are safe to keep public because they only allow submission of new events"; "they do not allow read access to any information." DSN auth on the web API is "very limited" (the docs' example is user reports). [5][6] |
| API key (legacy) | n/a | Organization | Web API via Basic auth | Legacy; disabled for new accounts. [5] |

All tokens are sent as `Authorization: Bearer <token>`. [5]

## 2. What can and cannot be scoped

### Scopes

Scopes come in read / write / admin levels per resource. Read covers GET, write covers PUT/POST, admin covers DELETE. [7]

| Resource | Scopes |
|---|---|
| Organization | `org:read`, `org:write`, `org:admin` |
| Project | `project:read`, `project:write`, `project:admin` |
| Team | `team:read`, `team:write`, `team:admin` |
| Member | `member:read`, `member:write`, `member:admin` |
| Issues and events | `event:read`, `event:write` (issue updates), `event:admin` (issue deletion) |
| Releases | `project:releases` (read, write and delete in one scope) |
| CI | `org:ci` |

Listing an organization's projects needs `org:read`; `project:read` alone is not enough. [1]

### Per credential

| | Read-only possible | Per-project limit | Expiry | IP allow-list |
|---|---|---|---|---|
| Service account token | Yes | **Yes** (All projects or Specific projects) | 7 days, 30 days (default), 90 days, 1 year, or none | Not confirmed |
| Organization token | No (fixed `org:ci`) | No, whole org | Not documented | Not confirmed |
| Internal integration token | Yes (choose read permissions) | **No.** Org-wide: adding a scope "grants access across the whole organization" | None; revoke manually | Not confirmed |
| Personal token | Yes | No. Follows the user's own team/project access | Not documented | Not confirmed |

Service account details [1]:

- The account's permissions are a ceiling. A token can hold a subset of them.
- A token always reaches every project the account can reach. Project limits are set on the account, not the token, so **one service account per project set**.
- Adding a project to the account extends existing tokens. Adding a scope does not; make a new token.
- Removing a scope from the account removes it from existing tokens.
- Service accounts cannot create or manage other service accounts.
- The UI offers these resource rows: Issue & Event, Project, Organization, Team, Member (each No Access / Read / Read & Write / Admin), Alerts (No Access / Read / Read & Write), Release (No Access / Admin), Seer (No Access / Read / Read & Write).
- Plan availability for service accounts: not confirmed (the page does not say).

One quirk: a personal token with `project:releases` can create releases and upload artifacts for any project in the org, even ones the user's teams do not own. [2][7]

## 3. Recommended credentials per tier

Create one service account per tier (and per project set), so that the scope ceiling itself differs.

| Tier | Service account permissions | Resulting scopes | Token |
|---|---|---|---|
| (a) Read-only investigation | Issue & Event: Read. Project: Read. Organization: Read. Team: Read. Member: Read (or No Access). Everything else No Access. Project Access: Specific projects | `event:read`, `project:read`, `org:read`, `team:read`, `member:read` | 30 or 90 day expiry |
| (b) Limited write: triage, releases | Issue & Event: Read & Write. Project: Read. Organization: Read. Team: Read. Release: Admin if the agent ships releases. Project Access: Specific projects | `event:read`, `event:write`, `project:read`, `org:read`, `team:read`, plus `project:releases` | 30 day expiry |
| (b) alternative, CI upload only | Organization token | `org:ci` | Use when the only write is source maps and releases |
| (c) Full/admin, rare | Issue & Event: Admin. Project: Admin. Organization: Read & Write. Team: Read & Write. Project Access as needed | `event:admin`, `project:admin`, `org:write`, `team:write` | 7 day expiry, created on approval |

The five scopes in tier (a) are the defaults Sentry pre-selects for a new service account, and are exactly what `sentry auth login --read-only` requests. [1][8]

The scope names written by the Alerts, Release and Seer rows are not listed on the service accounts page. `project:releases` for Release is taken from the permissions page; scope names for Alerts and Seer are not confirmed. [1][7]

## 4. Creating the credentials

### By a human, in the console

**Service account** (needs the Manager or Owner org role; you can only grant permissions and projects you hold yourself) [1]

1. Organization Settings > Service Accounts > **New Service Account**.
2. **Name** (up to 64 characters).
3. **Project Access**: All projects, or Specific projects (pick at least one).
4. **Permissions**: set each resource row as in section 3.
5. Save. On the account page, under **Access Tokens**, click **Create Token**.
6. **Name** the token (for example `agent: read-only investigation`).
7. **Scopes**: keep All available scopes, or Choose scopes for a subset.
8. **Expiration**: 7 days, 30 days, 90 days, 1 year, or no expiration.
9. **Create Token** and copy it. Shown once.

**Organization token** [2]: Organization Settings > Developer Settings > Organization Tokens. Any member can create one; all owners are emailed. Shown once.

**Internal integration** [2][4][9]: Organization Settings > Integrations > Custom Integrations > create an internal integration, set permissions, save. A token is generated on creation. You cannot grant permissions above your own. Required org role: not confirmed.

**Personal token** [2]: Account Settings > Developer Settings > Personal Tokens.

### By CLI or API

- **Organization tokens: yes, by CLI.** `sentry token create <org>/<name>` (also `sentry token list`, `sentry token delete`). New tokens always get `org:ci`. This only works from an interactive `sentry auth login` session holding the `org:tokens` scope; it does **not** work with `SENTRY_AUTH_TOKEN`, a personal token, or an org token. So an agent cannot do it unattended. [3]
- **Service accounts and their tokens:** no API endpoint or CLI command is documented. Not confirmed that one exists. Plan on a human.
- **Internal integrations and personal tokens:** no creation endpoint documented. Not confirmed.

## 5. Rotation, revocation, audit

- **Service account token:** rotate by creating a new token, switching to it, then **Revoke** on the old one under Access Tokens. Revocation "can take a short time to take effect" and cannot be undone. Deleting the service account revokes all its tokens. The account page shows when each token was last used. [1]
- **Organization token:** only Owners and Managers can revoke (UI, or `sentry token delete`, which needs `org:write`). [2][3]
- **Internal integration token:** Custom Integrations > the integration > revoke or create a new token. [4]
- **Personal token:** the owning user can revoke at any time. [2]
- **DSN:** rotate or revoke under the project's Client Keys (DSN) settings. [6]
- **Audit log:** Organization Settings > Audit Log. It records service account creation, edits and deletion, and service account token creation and revocation. [1] Sentry's help centre says audit log retention is indefinite and available to all organizations. [10]
- **Per-request usage:** the audit log records changes, not API calls. The only usage signal documented is the per-token "last used" time on the service account page. [1]
- A complete list of audited actions is not confirmed; no docs page listing them was found.

## 6. CLI and MCP server

### `sentry` CLI (official, v4; replaces `sentry-cli`)

- Docs: https://cli.sentry.dev. Install: `curl https://cli.sentry.dev/install -fsS | bash`, or the `sentry` npm package. The `sentry-cli` name still runs with a warning; `@sentry/cli` on npm is deprecated; v3 can be pinned. [11][12]
- Environment variables [12]:
  - `SENTRY_AUTH_TOKEN`: the API token. (`SENTRY_TOKEN` is a legacy alias.)
  - `SENTRY_FORCE_ENV_TOKEN=1`: **set this.** By default a stored `sentry auth login` credential wins over the environment token. This makes the environment token the only credential used.
  - `SENTRY_ORG`, `SENTRY_PROJECT` (also accepts `org/project`), `SENTRY_DSN` (project detection only).
  - `SENTRY_HOST` / `SENTRY_URL`: self-hosted only.
  - `SENTRY_CONFIG_DIR`: where the CLI stores its login database (default `~/.config/sentry/`). Point each agent session at its own directory to stop sessions sharing a login.
- `--auth-token` no longer exists; `SENTRY_API_KEY` is no longer read. [11]
- `sentry auth login --read-only` requests `project:read, org:read, event:read, member:read, team:read`; `--scope` requests a custom set; `sentry auth login --token <token>` stores an API token. [8]
- Not confirmed: the CLI docs do not state required scopes per command, and do not explicitly say a `sntrym_` service account token is accepted, though they describe `SENTRY_AUTH_TOKEN` generically as "Authentication token for the Sentry API".

### Sentry MCP server (official)

- **Remote:** `https://mcp.sentry.dev/mcp`, or scoped `https://mcp.sentry.dev/mcp/{org}` or `.../{org}/{project}`. OAuth only: "All connections use OAuth." It acts as the signed-in person, so it cannot carry a service account token. [13]
- **Local stdio:** `sentry mcp [<org>/ | <org>/<project>]`, using the CLI's credential. Legacy: `npx @sentry/mcp-server@latest`. [13][14][15]
- Limits: the positional argument or `--org` / `--project` restrict every call to one org or project. `--skills <list>`, `--disable-skills <list>`, `--all-skills` choose which tool groups are exposed. Skill names seen in the docs: `inspect`, `triage`, `seer`, `project-management`. A full skill list and what each permits is not confirmed; check `sentry mcp --help`. [14][15]
- Environment variables: `SENTRY_AUTH_TOKEN` (overrides stored login), `SENTRY_HOST`, `SENTRY_URL`, `MCP_SKILLS`, `MCP_DISABLE_SKILLS`. `SENTRY_ACCESS_TOKEN` and `--access-token` are deprecated. Optional AI-search provider keys: `EMBEDDED_AGENT_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`. [12][15]
- The README lists the token scopes the server expects as `org:read, project:read, project:write, team:read, team:write, event:write` ("as of writing"). With a tier (a) read-only token, write tools should fail at the API; restrict skills so the agent is not offered them. Behaviour with a reduced-scope token is not confirmed in the docs. [15]

## Sources

All read 2026-12-12.

1. Service Accounts: https://docs.sentry.io/organization/service-accounts/
2. Auth Tokens: https://docs.sentry.io/account/auth-tokens/
3. `sentry token` command: https://cli.sentry.dev/commands/token/
4. Internal Integrations: https://docs.sentry.io/organization/integrations/integration-platform/internal-integration/
5. API Authentication: https://docs.sentry.io/api/auth/
6. Data Source Name (DSN): https://docs.sentry.io/concepts/key-terms/dsn-explainer/
7. API Permissions and Scopes: https://docs.sentry.io/api/permissions/
8. `sentry auth` command: https://cli.sentry.dev/commands/auth/
9. Integration Platform: https://docs.sentry.io/integrations/integration-platform.md
10. Audit log retention (Sentry help centre): https://sentry.zendesk.com/hc/en-us/articles/44907049805979-What-is-the-retention-period-of-my-org-s-audit-log
11. Migrating from v3: https://cli.sentry.dev/migrating-from-v3/
12. CLI configuration: https://cli.sentry.dev/configuration/
13. Sentry MCP: https://mcp.sentry.dev/
14. `sentry mcp` command: https://cli.sentry.dev/commands/mcp/
15. Sentry MCP server repository README: https://github.com/getsentry/sentry-mcp
16. Organization and User Management (roles): https://docs.sentry.io/organization/membership/
