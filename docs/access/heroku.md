# Heroku: credentials for agent access

All claims below come from Heroku's own Dev Center documentation, read on 2026-12-12. Each claim cites a source number from the Sources list at the end. "Not confirmed" means the docs I read did not say.

Short version: a Heroku token has a **scope** (read, write, and so on) but **no per-app limit**. A token reaches every app its owner can reach. The way to keep an agent out of production is a **dedicated machine user** whose team role and per-app permissions cover dev and staging only, plus a scoped token created by that user.

## 1. Credential types and which API each works with

All of these are OAuth tokens for the Platform API (`https://api.heroku.com`), prefixed `HRKU-`, sent as `Authorization: Bearer <token>`. The Heroku CLI and Git-over-HTTPS use the same tokens. [1][2]

| Credential | How it is made | Lifetime | Notes |
|---|---|---|---|
| CLI session token | `heroku login`; shown by `heroku auth:token` | "only valid for 1 year" by default | Scope `global`. Regenerated if the user changes password. [3][4] |
| Personal direct authorization | `heroku authorizations:create`, or Dashboard, or `POST /oauth/authorizations` | No expiry by default; `--expires-in <seconds>` sets one | Belongs to one user. Scope selectable. [1][3][5] |
| Team authorization (team-owned direct authorization) | `heroku authorizations:create --team=<team>`, or team Settings tab | Expires after at most one year (30, 60, 90 days or 1 year in the Dashboard) | Belongs to the team, not a person. Only team admins create and manage them. Reaches team resources only (apps, add-ons, spaces). [1] |
| Web-flow OAuth token | A registered OAuth client, via `https://id.heroku.com/oauth/authorize` | Access token 8 hours; refresh token does not expire | For third-party apps. Also what the remote MCP server uses. [1] |

The OAuth article's direct-authorization example response shows `"expires_in": 2592000` while the text says personal direct tokens do not expire. Check the `expires_in` field on the token you actually create. [1]

SSO accounts cannot make long-lived tokens: "Federated accounts cannot issue OAuth authorizations." Heroku's advice is "creating a separate user, inviting them to your Heroku organization, but not adding them to your identity provider." [2]

## 2. What can and cannot be scoped

### Token scopes [1]

| Scope | Meaning (Heroku's wording) |
|---|---|
| `global` | "Read and write access to all of your account, apps and resources." The CLI default. |
| `identity` | "Read-only access to your account information." |
| `read`, `write` | "Read and write access to all of your apps and resources, excluding account information and configuration variables." |
| `read-protected`, `write-protected` | "Read and write access to all of your apps and resources, excluding account information", **including** config vars ("runtime secrets such as database connection strings"). |

What **cannot** be scoped on a token:

- **Per-app or per-pipeline: no.** Every scope says "all of your apps". A token reaches whatever its owner (user or team) reaches.
- **Per-team:** only by using a team authorization, which is "intentionally limited to team resources".
- **IP allow-list on tokens:** not documented. Not confirmed. (Enterprise has trusted IP ranges; whether they bind API tokens was not checked.)
- **`read` is not fully safe:** "some read-only resources can include write credentials in metadata. For example, log drain definitions often contain embedded credentials ... visible via the API to any user or integration with `read` or `read-protected` access."
- Whether `--scope` can be combined with `--team` (a read-only team authorization) is not confirmed. The Dashboard form for team authorizations has only description and expiry fields.

### Limiting by user: team roles and app permissions

Because tokens cannot be limited per app, limit the **user** the token belongs to.

Team roles [6]:

| Role | Summary |
|---|---|
| `admin` | "Full control over all resources, users, and settings." |
| `member` | Can view all team apps and create apps. "By default, they can't perform any other operations on the app. You must grant users in the member role additional permissions on a per-app basis." |
| `viewer` | "Read-only access to resources." |
| `collaborator` | "Not a full team member, but can be invited to specific apps for limited access." Sees only the apps they are invited to. |

Per-app permissions [7]:

| Permission | Key abilities |
|---|---|
| `view` | Basic app info, releases, dyno list, metrics, `git pull`. **Not** config var values, **not** logs. All team members have `view` on all team apps. |
| `deploy` | Push code, view and edit config vars, rollback, run one-off dynos, scale, free add-ons, maintenance mode |
| `operate` | View and edit config vars, view logs, restart, scale, run one-off dynos, paid add-ons, log drains, rollback |
| `manage` | Rename, delete, transfer, lock; manage access; domains and SSL |

Note that `deploy` and `operate` both include reading and editing config vars and running one-off commands, so either one is effectively full control of that app's runtime.

Plan caveat: the team roles article says both regular Heroku Teams and Enterprise Teams use these roles and per-app permissions. But the pipelines article says that for review apps and CI apps in **non-Enterprise Heroku Teams**, "permissions are static and can't be modified". Confirm on the real team that per-app permissions can be edited before relying on this. [6][8]

### Pipelines [8]

- Pipelines have no separate token scope.
- The pipeline **Access** tab only governs review apps and CI apps ("ephemeral apps"). By default every team `member` is auto-joined to those with View, Operate and Deploy; admins can turn auto-join off (permissions editable on Enterprise Teams only).
- The permission needed to promote is not stated on the pipelines page. Promotion creates a release on the downstream app, so it is expected to need `deploy` on the target app, but that is not confirmed in the docs read.
- "Even if a user has no permissions on a pipeline, they can still view and perform actions on the individual apps" if they hold app-level permissions.

## 3. Recommended credentials per tier

Create one machine user (an ordinary Heroku account on a mailbox you control, not in the SSO identity provider), for example `agent-bot@...`. Add it to the team as `member`. Grant it nothing on production apps beyond the automatic `view`.

| Tier | Owner | App permissions | Token |
|---|---|---|---|
| (a) Read-only investigation | Machine user (`member`, or `viewer`) | `view` only (automatic) on team apps. Add `operate` on a dev/staging app only if the agent must read its logs | `heroku authorizations:create --scope read --expires-in 2592000 --description "agent read-only"`. Excludes config vars. Use `read-protected` only if config var values are needed |
| (b) Limited write, routine deploys to dev and staging | Machine user (`member`) | `deploy` and/or `operate` on the dev and staging apps only. Nothing extra on production | `heroku authorizations:create --scope write --expires-in 2592000 --description "agent dev+staging write"`. Use `write-protected` if the agent must set config vars |
| (c) Full/admin, rare | A human admin, or a team authorization | n/a | `heroku authorizations:create --scope global --expires-in 3600 --description "one-off admin"`, created on approval and revoked afterwards |

Things to know about this layout:

- The machine user can still **see** production apps (name, releases, dynos, metrics, source via `git pull`) because every team member has `view` on every team app. To hide production completely, do not add the bot to the team; instead add it as a **collaborator** on the dev and staging apps only (`heroku access:add`). Collaborators "only see the apps they're invited to". [7][9]
- A tier (a) token and a tier (b) token from the same user differ only by scope. The scope is the read/write boundary; the user's app permissions are the dev/staging-versus-production boundary. Both are needed.
- Whether `read` and `write` must be requested together (for example `--scope read,write`), and the exact list syntax for `--scope`, is not stated in the CLI reference ("set custom OAuth scopes"). Not confirmed; check the `Scope:` line the command prints.
- A team authorization avoids needing a machine user, but it reaches **all** of the team's apps including production, and only admins can create it. It suits tier (c), not (a) or (b).

## 4. Creating the credentials

### By a human, in the Dashboard

**Machine user** [9]

1. Create a normal Heroku account for the bot and enable MFA (mandatory on Heroku).
2. Team > **Access** page > add the user with role `member` (team admins only).
3. For each dev/staging app: app > **Access** tab > pencil icon beside the user > tick the permissions (View, Deploy, Operate, Manage) > Save. [10]

**Personal token:** Account Settings > Applications > Authorizations > **Create authorization**. [11] The fields on that form (scope, expiry) are not confirmed; the CLI is the documented way to set scope and expiry.

**Team authorization** [1]: Team > **Settings** tab > **Team Authorizations** > **Create Authorization**. Enter a description, choose 30 days / 60 days / 90 days / 1 year, **Create**. Copy the token; it is shown once.

### By CLI or API (an agent can do all of this given an admin token)

```
# team membership and app permissions (as a team admin)
heroku members:add agent-bot@example.com --team <team> --role member
heroku access:add agent-bot@example.com --app <staging-app> --permissions deploy,operate
heroku access:update agent-bot@example.com --app <staging-app> --permissions deploy
heroku access:remove agent-bot@example.com --app <app>

# tokens (run while authenticated AS the user who should own the token)
heroku authorizations:create --scope read --expires-in <seconds> --description "..." [--short] [--json]
heroku authorizations:create --team <team> --description "..."
heroku authorizations            # list;  add --team <team> for team-owned
heroku authorizations:info <id>
```

[3][9][10] The `members:add --role` help text lists `admin, collaborator, member, owner`; `viewer` is not in that list. Setting the viewer role by CLI is not confirmed. [3] New members get an email invitation they must accept. [12]

API equivalent for tokens [5]:

```
POST https://api.heroku.com/oauth/authorizations
Accept: application/vnd.heroku+json; version=3
Authorization: Bearer <token of the owning user>
{"scope": ["read"], "description": "agent read-only", "expires_in": 2592000}
```

`scope` is required; `description`, `expires_in` and `client` are optional. A personal token can only be created by (a token of) the user who will own it, so the orchestrator needs the machine user's own `global` token to mint that user's narrower tokens. Creating the Heroku account itself and passing MFA is a human job.

## 5. Rotation, revocation, audit

- **Rotate:** `heroku authorizations:rotate <id>`, or `POST /oauth/authorizations/{id}/actions/regenerate-tokens` ("only available to direct authorizations or privileged OAuth clients"). Team tokens can also be regenerated from Settings > Team Authorizations; the old value stops working immediately. [1][3][5]
- **Revoke:** `heroku authorizations:revoke <id>` (alias `authorizations:destroy`), or `DELETE /oauth/authorizations/{id}`. Team tokens: any team admin can revoke, in the Dashboard or by the same endpoint. Permanent. [1][3][5]
- **CLI session token:** regenerate in the web interface; changing the account password also regenerates it. [4]
- **Removing the machine user** from the team (`heroku members:remove`) cuts off all its tokens' access to team apps at once. [9]
- **Audit log:** only for **Enterprise accounts**. A monthly JSON archive, not real time. Export from the Enterprise account's Settings tab ("Export as JSON" in the Audit Logs row) or `heroku enterprise:audits:export [YYYY-MM] -e <account>` (plugin `@heroku-cli/plugin-enterprise`). Events include `app.*`, `addon.*`, `code_release.create`, `config_change.set/remove`, `collaborator.create/destroy`, `team_membership.*`, `domain.*`, `space.*`, `trusted_ip.update`. [13]
- **No events for token creation or for API calls made with a token** are in the supported list. Per-token usage is not visible in any documented log. [13]
- Non-Enterprise teams: no audit trail is documented. Each app's activity stream shows releases and config var changes (names, not values) per user. [7]

## 6. CLI and MCP server

| Tool | Official? | Auth | Environment variables |
|---|---|---|---|
| Heroku CLI (`heroku`) | Yes | Keychain or `~/.netrc` login, or a token in the environment | `HEROKU_API_KEY` ("overrides any token saved in your system keychain or set in the `.netrc` file"), `HEROKU_APP` (default app for `-a`), `HEROKU_NETRC_WRITE` [3][4] |
| Heroku MCP Server, stdio: `heroku mcp:start` (CLI 10.8.1 or later) | Yes ("early development") | Uses the CLI's current authentication, so set `HEROKU_API_KEY` for the CLI process to pin it to a scoped token | `HEROKU_API_KEY` via the CLI [11] |
| Heroku MCP Server, stdio: `npx -y @heroku/mcp-server` | Yes | Token in the environment | `HEROKU_API_KEY` (required) [11] |
| Heroku Remote MCP Server, `https://mcp.heroku.com/mcp` | Yes | Web OAuth as a person, via `id.heroku.com`. Scopes requested are not stated | None [14] |

The MCP server has **no read-only mode or tool filter** in the docs. Its tools include writes (`create_app`, `deploy_to_heroku`, `ps_scale`, `ps_restart`, `maintenance_on`, `pipelines_promote`, `pg_psql`, `pg_kill`, `pg_upgrade`, and others). The only control is the token: give it a `read`-scope token from the machine user and write tools will be refused by the API. Required scopes per tool are not documented, and some tools (for example Postgres ones) may not work with a `read` token. Not confirmed. [11]

Setting `HEROKU_API_KEY` per agent session is the clean way to hand out tiers: the CLI and the MCP server both honour it over any stored login.

## Sources

All read 2026-12-12.

1. OAuth (scopes, direct and team authorizations): https://devcenter.heroku.com/articles/oauth
2. Getting Started with the Platform API: https://devcenter.heroku.com/articles/platform-api-quickstart
3. Heroku CLI Commands: https://devcenter.heroku.com/articles/heroku-cli-commands
4. Heroku CLI Authentication: https://devcenter.heroku.com/articles/authentication
5. Platform API Reference, OAuth Authorization section: https://devcenter.heroku.com/articles/platform-api-reference
6. Team Roles and Allowed Actions: https://devcenter.heroku.com/articles/team-roles
7. App Permissions: https://devcenter.heroku.com/articles/app-permissions
8. Pipelines: https://devcenter.heroku.com/articles/pipelines
9. Managing Team Roles and App Access: https://devcenter.heroku.com/articles/managing-team-roles
10. Managing App Permissions: https://devcenter.heroku.com/articles/managing-app-permissions
11. Heroku MCP Server STDIO Mode: https://devcenter.heroku.com/articles/heroku-mcp-server
12. Heroku Teams: https://devcenter.heroku.com/articles/heroku-teams
13. Audit Trails for Enterprise Accounts: https://devcenter.heroku.com/articles/audit-trail
14. Heroku Remote MCP Server: https://devcenter.heroku.com/articles/heroku-remote-mcp-server
