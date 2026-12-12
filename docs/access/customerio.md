# Customer.io: credentials for agent access

All claims below come from Customer.io's own documentation, read on 2026-12-12. Each claim cites a source number from the Sources list at the end. "Not confirmed" means the docs I read did not say.

Short version: Customer.io has two separate credential families. **API keys** (`pk_`/`sk_` and legacy keys) are all-or-nothing within one workspace. **Service account tokens** (`sa_live_`) are the only credential with a real read-only option and are what the official CLI uses. The official MCP server uses per-user OAuth with selectable scopes, not keys.

## 1. Credential types and which API each works with

| Credential | Format | Works with | Notes |
|---|---|---|---|
| Public API key | `pk_<region>_...` | Track API and Pipelines API (ingest only) | For browsers and mobile apps. Can identify people, send events, in-app messaging. Always visible on the API Credentials page. [1] |
| Private API key ("secret key") | `sk_<region>_...` | App API, Track API, Pipelines API | Sent as `Authorization: Bearer sk_...`. Rejected if sent with Basic auth. Shown once at creation; only a hash is stored. [1][2] |
| Audit-only private key | `sk_...`, labelled "Audit only" | App API audit log endpoints only | A private key created with "Limit this key to audit logs". Cannot read profiles or workspace data, send data, or change anything. [1][3] |
| Track site ID + key (legacy) | `site_id:key` | Track API v1 and v2, Basic auth | Still creatable from the Create API key dialog. [1] |
| App API key (legacy) | opaque | App API (`https://api.customer.io/v1/`), as a bearer token | Can no longer be created; existing keys still work. Replaced by private keys. [1][2] |
| Source write key (legacy, Pipelines) | opaque | Pipelines | Viewable and copyable on the API Credentials page, not deletable there. [1] |
| Service account token | `sa_live_...` | The APIs exposed by the `cio` CLI (docs name the "Journeys UI API" and the Pipelines API) | Exchanged for a 1-hour JWT at a token endpoint. Two kinds: user and system (see section 2). [4][5] |
| MCP OAuth connection | OAuth 2.0, dynamic client registration | Customer.io MCP server only | Each person signs in as themselves; the connection cannot exceed that person's permissions. [6] |

Base URLs: Pipelines `https://cdp.customer.io/v1` (EU `cdp-eu`), Track `https://track.customer.io` (EU `track-eu`), App `https://api.customer.io` (EU `api-eu`). [2]

Not confirmed: whether a `sa_live_` service account token (or its JWT) is accepted by the App API at `api.customer.io`. The docs only say the exchange is for "the APIs exposed by our CLI". [5]

## 2. What can and cannot be scoped

### API keys (`pk_`, `sk_`, legacy)

- **Workspace:** yes. You pick one workspace when you create a key. [1]
- **Read-only vs write:** **no.** There is no general read-only API key. A private key gets every App, Track and Pipelines capability for its workspace. The docs state: "Each key gives you access to the complete API, regardless of permissions set on your custom role." [1][7]
- **The one narrowing option:** "Limit this key to audit logs". Only Account Admins can tick it, only at creation, and it cannot be added later. [1][3]
- **IP allow-list:** yes, for private keys on `api.customer.io/v1/` (including `/v1/send`) and Track requests made with a private key. A per-key allow-list overrides the workspace allow-list. It does **not** apply to public keys or the Pipelines API. Adding the first address to a key immediately blocks every other address. [1]
- **Expiry:** none documented. [1]

### Service account tokens (`sa_live_`)

| | User service account | System service account |
|---|---|---|
| Who can create | Anyone | Account admins only |
| Permissions | Inherit the creating person's role, and stay in sync with it | A role picked when the token is created |
| Workspaces | Only the workspaces that person can access | **All workspaces in the account** (cannot be narrowed) |
| Read-only | Tick **Read-only** at token creation: permanently GET-only, cannot be undone | No checkbox. Pass `scope=read_only` at token exchange to get a GET-only session; the underlying token stays full-strength |

- **Expiry:** No expiration, 30, 60, 90 days, or 1 year. [5]
- **Session lifetime:** the exchanged JWT lasts 1 hour (`expires_in: 3600`). [5]
- **IP allow-list for service account tokens:** not confirmed.
- **Role list for system tokens:** the docs only say "Select a Role from the dropdown". Standard workspace roles are Workspace Admin, Author and Viewer; custom roles need a Premium or Enterprise plan. [5][7][8]
- Service account tokens cannot set up or change two-factor authentication (returns 403). [5]

### MCP OAuth scopes

Chosen by the person at connect time: `read` (always granted), `read:sensitive`, `write` (drafts and content), `write:live` (send, publish, subscriptions), `configure` (integrations, webhooks, settings). `write`, `write:live` and `configure` are independent. Admin toggles under Account settings > AI gate the whole server, live-data edits, and sensitive data. [6]

## 3. Recommended credentials per tier

| Tier | Credential | Exact settings |
|---|---|---|
| (a) Read-only investigation | **User service account token with Read-only ticked**, created by a dedicated team member whose workspace roles are **Viewer** in only the workspaces the agent should see | Permanently GET-only; limited to that member's workspaces. Set an expiry (30 to 90 days). [5][8] |
| (a) alternative, audit only | Audit-only private key | "Limit this key to audit logs". One per workspace. [3] |
| (b) Limited write for routine work | **User service account token (not read-only)** created by a dedicated member with the **Author** role in the target workspaces only | Author can manage content and automations but not integrations, imports/exports or workspace settings. [8] On Premium/Enterprise, a custom role can narrow this further. [7] |
| (c) Full/admin, rare | **System service account token** with an admin role (account-wide), short expiry; or a workspace **private key** (`sk_`) with a per-key IP allow-list when the App/Track/Pipelines APIs are needed | Private keys are full access to their workspace; there is no way to weaken one. [1][5] |

Points to be exact about:

- If an agent needs the App API or Track API with a key (for example to trigger a transactional send), the only credential is a private key, and it is **not** read-only. Treat every `sk_` key as tier (c) for its workspace.
- A system service account token cannot be confined to one workspace. Use a user service account when workspace limits matter.
- `scope=read_only` on a system token is a property of the session the orchestrator requests, not of the token. An agent that holds the raw `sa_live_` token can ask for a full session. Hand the agent the short-lived JWT, not the token.

## 4. Creating the credentials

### By a human, in the console

**Service account and token** [4][5]

1. Account Settings > API Credentials > **Service Accounts** tab.
2. **Create Service Account**. Enter Name and Description.
3. Choose **User service account** (tied to you) or **System service account** (admin only).
4. **Create Token**. Enter a token name and expiration.
   - User token: tick **Read-only** for tier (a).
   - System token: pick a **Role**.
5. **Create**, then copy the token. It is shown once.

**API key** [1]

1. Account Settings > API Credentials > **Create API key**.
2. Choose the workspace.
3. Choose **Public API key**, **Private API key**, or **Track site ID + key**.
4. Under **Used in**, pick a platform or server integration type, or leave empty (private key).
5. Name it. Account Admins creating a private key can tick **Limit this key to audit logs**.
6. **Create public key** / **Create private key**. Copy it; a private key cannot be retrieved later.

Creating keys needs the Account Admin role, or a Member with the account-level permission **Manage API credentials**. [1][7]

**IP allow-list** [1]: Account Settings > API Credentials > IP address allowlist > Add IP address. Enter IPv4 or CIDR, choose workspace, choose Workspace allowlist or a specific key under "Applies to", then Add to allowlist.

**MCP** [6]: an Account Admin turns on **Customer.io MCP** at Account settings > AI. Each person then connects their own AI tool and picks scopes on the consent screen.

### By CLI or API

- Service account tokens: **UI only.** The docs say "You'll create subsequent tokens in the UI." The one exception is `cio auth signup`, which creates a brand-new account and its first admin token. [5]
- API keys: no creation endpoint is documented. Not confirmed that one exists.
- The MCP server cannot create service accounts or tokens. [5]

So an agent cannot mint its own Customer.io credentials. A human must create every one.

**Token exchange (this part an orchestrator can automate)** [5]

```
POST https://us.fly.customer.io/v1/service_accounts/oauth/token     (EU: https://eu.fly.customer.io/...)
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&client_secret=sa_live_xxxxx&scope=read_only
```

`scope=read_only` is optional. The response has `access_token`, `token_type: Bearer`, `expires_in: 3600`. The endpoint is rate-limited per IP; cache the JWT.

## 5. Rotation, revocation, audit

- **Rotate an API key:** create a new key, copy any IP allow-list across, deploy, then delete the old key. [1]
- **Revoke an API key:** delete it on the API Credentials page. Immediate and permanent. [1]
- **Revoke a service account token:** Service Accounts tab > expand the account > **Revoke**. This "immediately invalidates it and any active sessions". Deleting the service account revokes all its tokens and cannot be undone. No one-step rotate is documented; create a new token, then revoke the old. [5]
- **Revoke an MCP connection:** Personal settings > Connected clients > Manage access > Revoke. Only the person who made the connection can do it; admins cannot see or revoke other people's connections. Turning the admin MCP toggle off blocks every request but does not delete tokens. [6]
- **Audit log:** yes. Account settings > Audit logs (account) and Workspace settings > Audit logs (workspace). The account log covers sign-ins, failed sign-ins, team members, roles, SSO and API key changes. Entries show the team member or service account and the IP address; agent activity is labelled (for example "... via MCP"). [3]
- **Audit log API:** `GET /v1/account/audit_logs` (needs an audit-only key whose creator is still an Account Admin) and `GET /v1/audit_logs` (workspace; a normal private key works). [3]
- **Limits:** Essentials plan shows the last 30 days. Most Integrations activity and Pipelines integration API key data are not audited. Per-key API request usage is **not confirmed** to be logged; the page covers changes, not calls. [3]

## 6. CLI and MCP server

| Tool | Official? | Auth | Environment variables |
|---|---|---|---|
| `cio` CLI. Install: `npm install -g @customerio/cli` or `go install github.com/customerio/cli@latest` | Yes, documented on docs.customer.io | Service account token. Resolution order: `--token` flag, then `CIO_TOKEN`, then `~/.cio/config.json` (written by `cio auth login`) | `CIO_TOKEN` [4] |
| Customer.io MCP server, `https://mcp.customer.io/mcp` (EU fallback `https://mcp-eu.customer.io/mcp`), Streamable HTTP only | Yes | Per-user OAuth 2.0 with dynamic client registration. No client ID/secret to create | None documented. Not confirmed that an API key or service account token can be used with it. [6] |

Useful CLI facts: non-interactive login is `echo "$CIO_TOKEN" | cio auth login --with-token`; `cio auth status` shows the current state; `cio api` makes requests; `cio schema` lists endpoints; `--dry-run` shows the resolved request without sending it. [4]

MCP tools are `cio_read_api` (GET), `cio_write_api` (POST/PUT/PATCH), `cio_delete_api` (DELETE), plus `cio_prime`, `cio_schema`, `cio_skills_list`, `cio_skills_read`, `cio_auth_status`, `cio_feedback`. [6]

## Sources

All read 2026-12-12.

1. Manage your API credentials: https://docs.customer.io/accounts-and-workspaces/managing-credentials/
2. About Customer.io's APIs: https://docs.customer.io/integrations/api/customerio-apis/
3. Audit logs: https://docs.customer.io/accounts/audit-logs/
4. Get started with the Customer.io CLI: https://docs.customer.io/ai/cli/get-started.md
5. Service accounts: https://docs.customer.io/ai/cli/service-accounts/
6. Get started with the Customer.io MCP server: https://docs.customer.io/ai/mcp/get-started/
7. Create and assign custom roles: https://docs.customer.io/accounts-and-workspaces/create-roles/
8. Assign standard roles: https://docs.customer.io/accounts-and-workspaces/assign-standard-roles/
9. Docs index used to locate the above: https://docs.customer.io/llms.txt
