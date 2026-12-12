# Unity Cloud and Unity Build Automation: credentials for agent access

All claims below come from Unity's own documentation and API, read on 2026-12-12. Each claim cites a source number from the Sources list at the end. "Not confirmed" means the docs I read did not say.

Short version: the credential is a **service account key (key ID + secret)**, limited by roles assigned at organization, project or environment level. For Build Automation there are only two service account roles, and **neither is read-only**: the weaker one can still start and cancel builds.

**Deadline:** the Build Automation v1 REST API and its legacy API key are "deprecated and removed on December 21, 2026". After that v1 returns 410 or 404. Anything still on v1 must move to v2 and a service account. [1]

## 1. Credential types and which API each works with

| Credential | Format | Works with | Notes |
|---|---|---|---|
| Service account key | Key ID + secret key, sent as `Authorization: Basic base64(keyId:secret)` | Unity Services admin APIs at `services.api.unity.com`; **Build Automation API v2 and v3** | The recommended credential for API clients and CI. Secret shown once. [2][3][4] |
| Stateless token | JWT from `POST https://services.api.unity.com/auth/v2/token-exchange?projectId=...&environmentId=...`, sent as Bearer | Some non-admin Unity Gaming Services APIs (Cloud Save, Economy, Cloud Code, Leaderboards, Lobby, Matchmaker, Friends, Player Names) | Scoped to org, project or environment by the query parameters. **Not accepted by Build Automation v2**: returns `401 Untrusted issuer`. [1][2] |
| Legacy Build Automation API key | Opaque, sent as `Authorization: Bearer <API_KEY>` | Build Automation **v1 only** (`https://build-api.cloud.unity3d.com/api/v1`) | Found at Build Automation > Settings > API settings. Not supported on v2 or v3. Removed with v1 on 2026-12-21. [1][3] |
| Dashboard / interactive session token | JWT Bearer | Build Automation v2/v3 | "Used by the Unity dashboard and interactive sessions." Not a credential to issue to agents. [3] |
| Unity Hub login | Local session | `ugs` CLI | A person's own login. [5] |

Build Automation base URLs: v2 `https://build-automation.services.api.unity.com/v2`, v3 `https://build-automation.services.api.unity.com/v3`. Version 2 "is current and supported, and it holds most of the API". Version 3 covers only projects and their source-control connections. [3][4]

## 2. What can and cannot be scoped

- **Roles, not key scopes.** A key has no scopes of its own. It carries whatever roles the service account holds. To give two tiers of access you need **two service accounts**. [6]
- **Level:** roles are assigned at organization level (all projects), project level (chosen projects), or environment level (one environment in a project). [6]
- **Per-project limit:** yes, by assigning project roles only.
- **Read-only for Build Automation: no.** Unity's public role list (fetched 2026-12-12 from the Access API, see source 7) contains only two roles carrying `build_automation.*` permissions, each available at organization and project level:

| Role (category "Automation") | Build Automation permissions |
|---|---|
| **Automation User**: "permission to run pipelines and view jobs" | `build.create`, `build.read`, `build.update`, `credentials.read`, `groups.read`, `project.read`, `project_billing.read`, `share.create`, `share.delete`, `share.read`, `share.update`, `target.read`, `variables.read`. Org level adds `org.read`, `org_billing.read`, `org_credentials.read` |
| **Automation Developer**: "permission to create and edit pipelines and automations" | Everything above plus `artifacts.delete`, `build_state.update`, `credentials.create/update/delete`, `credentials_raw.read`, `groups.create/update/delete`, `project.update`, `project.delete`, `project_raw.read`, `scm.create/read/update/delete`, `target.create/update/delete`, `variables.update`. Org level adds `org.update`, `org_credentials.create/update/delete`, `org_scm.create/read` |

  (All permission IDs are prefixed `build_automation.`.) Both roles also carry Unity Pipeline Automation permissions such as `automation.pipelines.trigger` and `automation.jobs.terminate`. [7]

- Unity's support article names **Automation User** as the role to assign for Build Automation API access; without a role the API returns 403. [1]
- Other Unity services do have read-only roles (for example Unity Project Viewer, Cloud Code Viewer, Observability Viewer, Remote Config API Viewer). Build Automation does not. [7]
- **Which endpoint needs which permission:** not documented. The v2 reference lists endpoints but not required permissions. Mapping `build.create` to "start a build" and so on is inferred from the names.
- **Key expiry:** none documented. Not confirmed that keys can be given an expiry.
- **IP allow-list:** not documented. Not confirmed.

## 3. Recommended credentials per tier

| Tier | Service account | Roles | What it can do |
|---|---|---|---|
| (a) Read-only investigation | `agent-uba-read` | **Automation User** at **project** level on the chosen projects only | Read builds, logs, targets, variables. **It can also start and cancel builds and manage share links.** Unity offers nothing narrower. Enforce read-only in the orchestrator by allowing only GET requests through. |
| (b) Limited write: trigger and cancel builds | `agent-uba-run` (may be the same account as (a), since the role is the same) | **Automation User** at project level | Start builds, cancel builds, update build info, share links |
| (c) Full/admin, rare | `agent-uba-admin` | **Automation Developer** at project level; at **organization** level only if org signing credentials, org SCM or the org SSH key must change | Create, change and delete build targets, signing credentials, environment variables, SCM connections; delete artifacts; archive projects |

Note that `variables.read` and `credentials.read` are in the tier (a) role. Build environment variables often hold secrets, so treat even the weakest Build Automation credential as sensitive.

If the agent also needs general project metadata, add **Unity Project Viewer** (project level, `unity.projects.get`). [7]

## 4. Creating the credentials

### By a human, in the console [6]

1. Unity Dashboard (https://cloud.unity.com) > **Account** menu > **Manage organization**.
2. **Administration** menu > **Service Accounts**.
3. **New**. Enter a name and description. **Create**.
4. In the **Keys** section, **Add key**. Copy the **Key ID**, **Secret key** and **Authorization header**. "These values are displayed only once."
5. Add roles:
   - **Manage organization roles** for organization-wide access, or
   - **Manage project roles** for chosen projects (use this), or
   - **Manage environment roles** for one environment.
   Pick category **Automation**, role **Automation User** or **Automation Developer**. [1]

Who can do this: the admin authentication page says you must be an Organization Owner or Organization Manager. [2] The roles page additionally lists "Manage service accounts (create, edit, and delete)" and "Create and delete API credentials for service accounts" as Yes for Project Owner and Project Manager, No for Project User. [8]

### By CLI or API

- **Create a service account or assign roles by API or CLI:** no endpoint or command is documented. Not confirmed that one exists. Plan on a human.
- **List assignable roles (no auth required in the docs' example):**
  `GET https://services.api.unity.com/access/v1/service-account-roles?entityType=project&includePermissions=true` [9]
- **A service account rotating its own keys:** possible if a human first gives it the organization role **Service Account API Credentials Rotator**. Then, authenticated as that service account: [9]
  - `GET /access/v1/organizations/{organizationId}/service-accounts/me/api-credentials`
  - `POST /access/v1/organizations/{organizationId}/service-accounts/me/api-credentials` (secret returned once)
  - `DELETE /access/v1/organizations/{organizationId}/service-accounts/me/api-credentials/{apiCredentialId}`

## 5. Rotation, revocation, audit

- **Rotate:** add a second key to the service account, switch to it, delete the old key. Either in the dashboard Keys section, or by the self-rotation endpoints above. A step-by-step rotation page was not found; this follows from the create and delete operations that are documented. [6][9]
- **Revoke:** delete the key, remove the role, or delete the service account. A dashboard page describing key deletion was not found for Unity Cloud (only for the self-hosted product). Not confirmed in detail.
- **Stateless tokens** cannot be revoked individually; issuing a new one "doesn't invalidate your previous token". They expire on their `exp` time (duration not stated). [2]
- **Audit log, Build Automation:** the v2 API has `GET /orgs/{orgid}/projects/{projectid}/auditlog` ("historical settings changes for this project") and `GET .../buildtargets/{buildtargetid}/auditlog`. These cover settings changes, not API calls. [3]
- **Audit log, organization-wide (service account creation, key creation, API usage):** not confirmed. No Unity Cloud docs page describing one was found. The per-user Account > Security history covers a person's own sign-ins only.

## 6. CLI and MCP server

**There is no official CLI or MCP server for Build Automation.** An agent calls the REST API directly:

```
curl -u "$KEY_ID:$SECRET_KEY" \
  https://build-automation.services.api.unity.com/v2/orgs/{orgid}/projects/{projectid}/buildtargets
```

`orgid` here is the organization's numeric ID (`orgFk` in responses), not its Core ID; `projectid` is the project GUID. [3] Useful v2 endpoints: `GET /orgs/{orgid}/projects`, `GET .../buildtargets`, `GET .../buildtargets/{id}/builds` (`_all` allowed), `POST .../buildtargets/{id}/builds` (start; returns 202), `DELETE .../builds/{number}` (cancel), `GET .../builds/{number}/log`. [3]

No environment variable names are defined for the REST API; choose your own.

| Tool | Official? | Covers Build Automation? | Environment variables |
|---|---|---|---|
| `ugs` (Unity Gaming Services CLI, v2.0) | Yes | **No.** Its service sections are Access, Cloud Code, Cloud Content Delivery, Cloud Save, Leaderboards, Lobby, Matchmaker, Observability, Player, Purchasing, Remote Config, Scheduler, Triggers. The only Build Automation page is about running `ugs` inside a build's pre/post-build script. | `UGS_CLI_SERVICE_KEY_ID`, `UGS_CLI_SERVICE_SECRET_KEY`, `UGS_CLI_PROJECT_ID`, `UGS_CLI_ENVIRONMENT_NAME`, `UGS_CLI_AUTH_TOKEN` (bearer), `UGS_CLI_USE_HUB_AUTH`, `UGS_CLI_CONFIG_DIR`, `UGS_CLI_TELEMETRY_DISABLED` [5][10][11] |
| `unity` (Unity CLI: installs Editors, manages projects) | Yes | No build automation command is documented on the page read | `UNITY_SERVICE_ACCOUNT_ID`, `UNITY_SERVICE_ACCOUNT_SECRET` [12] |
| Unity MCP Server | Yes, but it is an Editor-side server (scene, scripts, console), not a cloud or Build Automation server | No | Not applicable |

`ugs` credential order, first found wins: `UGS_CLI_AUTH_TOKEN`, then `UGS_CLI_USE_HUB_AUTH`, then the credential saved by `ugs login`, then `UGS_CLI_SERVICE_KEY_ID` + `UGS_CLI_SERVICE_SECRET_KEY`. A saved `ugs login` therefore **beats** the service account environment variables. Give each agent session its own `UGS_CLI_CONFIG_DIR` so a saved login cannot leak across sessions. Non-interactive login: `ugs login --service-key-id "<id>" --secret-key-stdin < secret-file`. [5][10]

## Sources

All read 2026-12-12.

1. How do I migrate my UBA REST API calls from V1 to V2 (Unity Support): https://support.unity.com/hc/en-us/articles/51178448254356-How-do-I-migrate-my-Unity-Build-Automation-UBA-REST-API-calls-from-V1-to-V2
2. Admin authentication (service accounts, token exchange): https://docs.unity.com/legacy-services-docs/docs/service-account-auth/ (redirected from https://services.docs.unity.com/docs/service-account-auth/)
3. Build Automation Client API v2.0.0 (OpenAPI): https://docs.unity.com/en-us/oas-build-automation-client/2.0.0 (markdown: `.../2.0.0.md`, last updated 2026-08-12)
4. Build Automation Client API v3.0.0: https://docs.unity.com/en-us/oas-build-automation-client/3.0.0 (last updated 2026-09-22)
5. `ugs login`: https://docs.unity.com/en-us/services-cli/2.0.0/manual/general/base-commands/login
6. Service accounts (create): https://docs.unity.com/en-us/cloud/accounts/create-service-account
7. Live role list from the documented Access API endpoint: https://services.api.unity.com/access/v1/service-account-roles?includePermissions=true (139 roles returned on 2026-12-12)
8. User types, roles, and permissions: https://docs.unity.com/en-us/cloud/organizations/roles-and-permissions
9. Access Client API v1: https://docs.unity.com/en-us/oas-access-client/1.0.0
10. `ugs` configuration keys: https://docs.unity.com/en-us/services-cli/2.0.0/manual/general/base-commands/configuration/configuration-keys
11. `ugs` and Unity Build Automation: https://docs.unity.com/en-us/services-cli/2.0.0/manual/general/samples/ci-cd-pipeline-usage/unity-build-automation
12. Use the Unity CLI: https://docs.unity.com/en-us/unity-cli/use-unity-cli
13. Build Automation v1 reference (Swagger UI, content not machine-readable): https://build-api.cloud.unity3d.com/docs/
