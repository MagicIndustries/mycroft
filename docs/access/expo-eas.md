# Expo / EAS (Expo Services): credentials and least-privilege access for agents

Read date for every source: **2026-12-12**. Source: docs.expo.dev only (the Markdown form of each page, i.e. the page URL plus `.md`). Each claim is followed by a source tag such as `[S1]`; the tags resolve in "Sources" at the end. "Not confirmed" means the docs are silent or I could not find it; it does not mean "no".

Naming note: the docs now call EAS "Expo Services" (Expo Build, Expo Update, Expo Submit, Expo Workflows). The `eas` commands, `eas.json` and `EAS_*` variables keep their names. [S24]

Two things in the current docs differ from the usual older picture, and both matter for a broker:

- There are **six** roles, not four: Owner, Admin, **Release Manager**, Developer, **Runner**, Viewer. [S2]
- A **personal access token can be limited** to a role and to selected accounts. A robot token cannot be limited; the robot's role is its limit. [S1]

---

## 1. Kinds of credential and what each works with

### Expo account credentials

| Credential | What it is | Works with | Source |
|---|---|---|---|
| Personal access token (PAT) | Created by a person. "Anyone with this token can perform actions on your behalf. By default, that applies to all content on your Personal Account, as well as any Organizations that you have been granted access to." Can be narrowed with **Limit access** (see section 2). | EAS CLI via `EXPO_TOKEN`; REST API at `https://api.expo.dev` as `Authorization: Bearer <token>` | [S1] [S12] |
| Robot user + its access token | Belongs to one account. "Accounts can create Robot users to take actions on resources owned by the Account. Bot Users can be assigned a role to limit the actions they are authorized to perform. Bot users cannot sign in to any Expo products, cannot own any projects themselves, and can only authenticate via an access token." | Same as PAT: `EXPO_TOKEN` for EAS CLI, bearer token for the REST API | [S1] [S12] |
| GitHub App robot | Added automatically when the Expo GitHub App is installed, named like "GitHub App · @my-github-org". Workflow runs triggered by GitHub events, schedules or App Store Connect events, and builds triggered from GitHub, act as this robot. Developer role by default; editable. If deleted, "Expo Services adds it again with the Developer role." | Not a token you hold; it is the identity of GitHub-triggered work | [S1] |
| Workflow job token | Every Expo Workflows job that runs on a VM already has an `EXPO_TOKEN`. It acts with the role of the person or robot that started the run, capped at Release Manager, or with the role set by `permissions` in the workflow. | Commands inside the job | [S10] [S18] |
| Interactive `eas login` session | Username/password login, browser by default (`--no-browser` for CLI login), `--device` for a code entered in a browser on any device, `-s/--sso` for SSO. "The `eas login` command is only used for username and password authentication. The `EXPO_TOKEN` auth method takes precedence over the username and password if both are configured." | EAS CLI; `npx expo login` for Expo CLI | [S1] [S9] [S4] |
| SSO login | Production and Enterprise plans only. `eas login --sso` / `npx expo login --sso`. New SSO users get "the View Only role" by default. SSO users belong only to their SSO organization. The organization must keep at least one non-SSO Owner. | Website, EAS CLI, Expo CLI | [S4] |
| MCP OAuth grant | The Expo MCP server authenticates by OAuth: "Sign in with your Expo account in the browser when prompted. The server will generate an access token automatically." | Expo MCP server only | [S8] |

`EXPO_TOKEN` is the environment variable that carries a PAT or robot token to EAS CLI: "Once you set the `EXPO_TOKEN` environment variable, you can run any EAS CLI command authenticated with the token without running the `eas login` command." The project must already be linked (`extra.eas.projectId` set), otherwise commands fail with `EAS project not configured`. [S1]

Whether SSO users can create personal access tokens: **not confirmed** (the SSO page does not mention tokens). [S4]

### Secrets Expo stores or needs

| Secret | Where it lives | Notes | Source |
|---|---|---|---|
| Android keystore + password | Expo servers by default (managed credentials), encrypted with KMS; or local via `credentials.json` | With Play App Signing, the keystore is only the upload key and can be reset by Google. | [S6] [S7] [S14] |
| iOS distribution certificate + provisioning profile | Expo servers (managed) or local via `credentials.json` | "There isn't much that a malicious actor could do with this alone — they would be unable to submit any apps without having your Apple Developer account credentials." | [S6] [S7] [S14] |
| Apple Developer account login | Not stored by Expo. "We do not store these on our servers — EAS CLI only uses them locally." Password kept in macOS Keychain unless `EXPO_NO_KEYCHAIN=1`. For ad hoc builds a session token is stored temporarily, then destroyed. | Human-only step. | [S14] |
| App Store Connect API key | Stored on Expo servers, KMS-encrypted, reused for later submissions. Or supplied yourself via `ascApiKeyPath` / `ascApiKeyIssuerId` / `ascApiKeyId` in `eas.json`. | Team key (EAS CLI generates this type) or individual key. "An individual key works only with Expo Submit and Expo Metadata. An individual key cannot manage certificates, provisioning profiles, or devices." | [S14] [S16] |
| Apple app-specific password | Not stored between submissions; kept "only for the period required to submit the app to the App Store plus 24 hours". Passed via `EXPO_APPLE_APP_SPECIFIC_PASSWORD`. | "This authentication method is **not recommended**." | [S14] [S16] |
| Google service account key | Stored on Expo servers, KMS-encrypted, assigned per Android application identifier. Or a file on the machine via `serviceAccountKeyPath`. | Limited to the permissions granted to the service account in Google. | [S14] [S15] |
| Push credentials (FCM key, APNs key) | Expo servers | Covered by credentials protection (section 2). | [S14] [S11] |
| EAS environment variables | Expo servers; project-wide or account-wide; per environment (`development`, `preview`, `production`; custom names on Production and Enterprise plans) | Three visibility levels, see below. | [S5] |
| EAS Update code-signing private key | **Not** on Expo servers. Generated locally; `eas update --private-key-path ...` signs locally "so that your private key never leaves your machine." Feature is only for Production or Enterprise plans. | The docs recommend storing it like other sensitive material (KMS, password manager). | [S17] |
| `credentials.json` | Local file in the project root, git-ignored. Selected with `"credentialsSource": "local"` (default is `"remote"`). On CI the docs suggest a base64 env var (`CREDENTIALS_JSON_BASE64`, a convention in the docs, not an EAS CLI variable). | | [S7] |

Environment variable visibility, quoted from the docs' table [S5]:

| Visibility | Description |
|---|---|
| Plain text | "Visible on the website, in EAS CLI, and in logs." |
| Sensitive | "Obfuscated in Expo Build and Workflows job logs. You can use a toggle to make them visible on the website. They are also readable in EAS CLI." |
| Secret | "Not readable outside of the Expo servers, including on the website and in EAS CLI. They are obfuscated in Expo Build and Workflows job logs." |

`eas env:pull` writes secret variables as a commented placeholder: "(secret variables are not available for reading)". [S19]

---

## 2. Scoping

### The role table (quoted)

"Users can have the _owner_, _admin_, _release manager_, _developer_, _runner_, or _viewer_ role within an Organization account. Each role can do everything the roles below it can do." [S2]

| Role | Description (verbatim from [S2]) |
|---|---|
| **Owner** | "Can take any action on an account or any projects, including deleting them." |
| **Admin** | "Can control most settings on your account, including signing up for paid services, changing permissions of other users, and managing programmatic access." |
| **Release Manager** | "Can manage protected resources, including publishing updates to protected channels." |
| **Developer** | "Can create new projects, make new builds, release updates, and manage credentials." |
| **Runner** | "Can view your projects and perform low-risk actions on them." |
| **Viewer** | "Can only view your projects through Expo Go but cannot modify your projects in any way." |

The docs call the lowest role both "Viewer" and "View Only". [S2] [S4] [S21]

More detail on individual roles, from other pages:

- **Runner** "is one step above Viewer. It can view your projects, start builds, run sandboxes and simulators, and start workflows. It has none of the permissions that the Developer role adds, such as releasing updates and managing credentials. Runner also cannot read protected environment variables." [S22] So Runner is **not** read-only: it can start builds and workflows (which cost money and run project code).
- Runner is the minimum role for creating and stopping simulator sessions; deleting a session needs Developer. [S21]
- The `eas observe` commands "only read data. The Runner role on the account that owns the project is enough to run them." [S23]
- A Runner "can start a run with `--ssh` but cannot connect"; connecting to a job over SSH needs Developer or higher. [S20]
- "submitting a build to the app stores needs the Developer role." [S22]
- Only Release Manager, Admin and Owner can act on protected resources (see below). [S11]
- Billing: changing plan, billing details or payment information needs Owner or Admin. [S25]
- Installing the Expo GitHub App needs Owner or Admin. [S13]
- Members: only Owner or Admin can invite, change roles, remove. Admin can grant up to Admin. [S2]
- Renaming or deleting an account, and being the source side of a project transfer: Owner. [S2]
- "managing programmatic access" (tokens and robots) is listed under Admin. [S2]

The docs do not publish a full permission matrix (which role can run which CLI command). Beyond the statements above, the exact abilities of each role are **not confirmed**.

### Robot users

- A robot is given one role on the one account that owns it. [S1]
- Roles the docs show being given to a robot: **Runner** [S21] [S23], **Developer** [S1] [S26], **Release Manager** [S1] [S11].
- **Can a robot be Viewer (a true read-only token)? Not confirmed.** The docs say robots "can be assigned a role" and link to the six-role table, but no page lists which roles the robot form offers or shows a Viewer robot. One page says a member "with the View Only role can read the controller tokens of a running session through the REST API or the Expo GraphQL API", which shows the Viewer role does work over the API, but that sentence is about members, not robots. [S1] [S2] [S21]
- What a Viewer token can do through EAS CLI (for example `eas build:list`, `eas build:view`, `eas update:list`, `eas workflow:logs`): **not confirmed**. The role description only says "view your projects through Expo Go". [S2]
- What a robot cannot do, per docs: "cannot sign in to any Expo products, cannot own any projects themselves, and can only authenticate via an access token." [S1] Anything further (for example a robot-specific bar on managing credentials, submitting or billing) is **not confirmed**; the docs describe those limits by role, not by robot-ness.
- "Tokens for robot users cannot be limited. To limit what a robot user can do, assign a role to the robot user." [S1]

### Personal access tokens

Quoted from [S1]: when creating a PAT you can turn on **Limit access** and choose

- "**All accounts**: The token has at most the selected role on every account you are a member of."
- "**Only selected accounts**: The token gets access to up to 10 accounts that you select, with a limited role for each account."

"A limited token never gets more access than you have. If your own role on an account is lower than the role you select, the token gets your role on that account."

Which roles the Limit access selector offers (for example whether Viewer and Runner are both there): **not confirmed**.

### What cannot be scoped

- **Per project/app: not confirmed as possible, and nothing in the docs offers it.** Every scoping control the docs describe is per account: a robot's role is on the account; a PAT's limit is a role per account; workflow `permissions` set "the role that jobs in the workflow act with on the account that owns the project". There is no documented way to restrict a token or robot to one project inside an account. The REST API does return 403 when "The token does not have access to the given `appId`", but that reflects account membership, not a per-project grant. [S1] [S10] [S12]
- **Per command or per resource type (builds only, updates only): not available in the docs.** The only granularity is the six roles. [S2]
- **Expiry: not confirmed.** The programmatic access page says nothing about token lifetime or an expiry date field. [S1]
- **Short-lived tokens you can mint yourself: not confirmed.** The only short-lived Expo credentials in the docs are ones Expo creates for you:
  - the per-job `EXPO_TOKEN` inside an Expo Workflows job, limited to the job's role [S10] [S18];
  - in the preview "Agent Sessions" feature, "an Expo token limited to the job's role and budget", and a per-sandbox token "that works only for its own connection to Expo" [S22].
  The docs do not state the lifetime of these job tokens. One related figure: for a run paused on approval, "Revoking the access token that started the run doesn't stop jobs from starting within 30 days after Expo Workflows creates the run." [S27]
- **Lowering a token's power for one job is possible** without a new token: workflow or job `permissions.account.role` accepts `runner`, `developer`, `release_manager`, and `eas.json` build profiles accept `permissions` (EAS CLI 26.0.0 or later). "The person or robot that starts the run must have the requested role or a higher one". Without `permissions`, jobs act with the starter's role "up to Release Manager". [S10] [S18]

### Protected resources (the only per-resource guard)

Only Release Manager, Admin and Owner can take protected actions. [S11]

- **Protected channels** (`eas channel:protect production`, EAS CLI 24.0.0 or later). Only those three roles can publish to a branch the channel points to (including `eas update`, republish, rollback), rename or delete such a branch, edit or delete the channel, or remove protection. "Developers can publish to branches that no protected channel points to." Transferring a project removes channel protection.
- **Protected credentials** (account-wide switch, Admin/Owner only). Only the three roles "can view, create, change, or delete build, submission, and push credentials stored on Expo servers. Protection applies to every project in the account. Developers lose access to these credentials."
- **Protected environment variables** (account-wide switch, Admin/Owner only). Applies to variables "that belong only to the `production` environment". Only the three roles can view and manage them. "Variables that also belong to another environment, such as `preview`, aren't protected."
- A build or job whose role is below Release Manager **fails** if its environment has protected variables. [S10] [S18]

### Can a build-capable token read secrets indirectly?

What the docs say directly:

- Secret variables exist to "provide values to an Expo Build or Workflows job"; inside a build "you can read it ... with `process.env.VARIABLE_NAME` from Node.js or in shell scripts as `$VARIABLE_NAME`." [S5] [S28]
- About workflows that check out a branch: "the code of that branch can change **.eas/agents/run-agent.sh** and the workflow files, and read the `EXPO_TOKEN` of the job and the key of your agent." [S26]
- An SSH session on a job lets you "Run a failing command again on the same worker, with the same tools and environment variables", and needs Developer or higher. [S20]
- With the default Runner role an agent job cannot "Read your provider token, your production environment variables, or your signing credentials." [S22] (This is stated for the preview Agent Sessions job type, which runs the agent on a separate VM from project code.)

**Inference, not a docs statement:** any identity that can start a build or workflow from a Git ref or project upload whose scripts it controls can make that job print or send out every environment variable the job loads, including "secret" ones, because the job's own code reads them as ordinary environment variables. Log obfuscation hides values in logs only. The documented defence is environment-variable protection, which blocks jobs below Release Manager from loading production-only variables at all. Runner can start builds [S22], so treat a Runner token as able to reach unprotected `development`/`preview` secrets. Whether signing credentials can be extracted from a build job by project code is **not confirmed**.

---

## 3. Recommended credentials by tier

Assumption carried through this section: no per-project scoping exists (section 2), so the account boundary is the only hard boundary.

### (a) Read-only investigation (view builds, updates, logs)

- First choice if it turns out to be offered: a **robot with the Viewer role**. Whether the dashboard allows this is **not confirmed**; a human must check the role selector when creating the robot.
- Documented fallback 1: a **personal access token with Limit access**, "Only selected accounts", lowest role offered, on the one account needed. Downside: it is tied to a person, and the selectable roles are not confirmed. [S1]
- Documented fallback 2: a **Runner robot**. Docs confirm Runner can view projects and run the read-only `eas observe` commands. It is not read-only: it can also start builds, workflows, sandboxes and simulator sessions, which spend money and run code. [S22] [S23]
- Alternative with no token handed over: the **Expo MCP server** over OAuth exposes read tools (`build_list`, `build_info`, `build_logs`, `workflow_list`, `workflow_info`, `workflow_logs`, `observe_*`, `testflight_crashes`, and so on), but the same connection also exposes write tools (`build_run`, `build_submit`, `workflow_run`). The docs do not say whether the OAuth grant can be limited to a role, so read-only via MCP is **not confirmed**. [S8]
- Turn on **Protect credentials** and **Protect production environment variables** so that nothing below Release Manager can view either. [S11]

### (b) Limited write (preview/internal build, update to a preview channel, TestFlight/internal track)

- Trigger a preview build or a workflow: **Runner robot** is enough to start builds and workflows per [S22]. Put `permissions: account: role: runner` (or `developer` where needed) in the workflow so the job token is capped whoever starts it. [S10]
- Publish an update to a non-production branch: **Developer robot**. Protect the production channel so Developer cannot publish to it: "Developers can publish to branches that no protected channel points to." [S11]
- Submit to TestFlight or the Play internal track: **Developer** ("submitting a build to the app stores needs the Developer role") [S22]. Expo roles do not distinguish TestFlight from App Store release or internal from production track. The limit has to come from the store-side key: the App Store Connect API key's role in Apple, the Google service account's permissions in Play Console, and the `track` set in the `eas.json` submit profile. [S14] [S15] [S16] With credentials protection on, Developers "lose access to these credentials"; whether a Developer-started submission can still use a protected stored key is **not confirmed**. [S11]
- Prefer not handing the agent a token at all: let the agent push a branch or apply a PR label (`eas-build-[platform]:[profile]`) and have the **GitHub App robot** (Developer by default) run the build or workflow. [S1] [S13] Or have the broker call `POST https://api.expo.dev/v2/workflows/dispatch` itself with a robot token, passing only `appId`, `gitRef`, `fileName`, `inputs`. [S12]
- Add a `require-approval` job before any step that publishes or submits. Note that jobs after approval "use the access of the user or robot that started the run, not the approver's." [S27]

### (c) Production / admin

- Publish to a protected production channel, manage protected credentials and production variables: **Release Manager** (robot or person). Give the GitHub App robot Release Manager only if GitHub-triggered workflows must touch protected resources. [S1] [S11]
- Create or revoke tokens and robots, change member roles, switch protections on or off, billing, install the GitHub App: **Admin**. [S2] [S11] [S13] [S25]
- Delete or rename the account, delete projects, start a project transfer: **Owner**. [S2]
- Creating iOS signing credentials needs an Apple Developer login with 2FA on a person's machine; keep that human-only. [S6] [S14]
- Keep the EAS Update code-signing private key outside Expo and outside the agent; sign in a broker-controlled step. [S17]

### Mitigations for no per-project scoping

1. **Separate Expo organizations per trust level.** The docs list this as a use of organizations: "Structuring projects for different contexts. For example, when working for different clients, a new organization may be created for each client", and "Expenses need to be isolated." A robot belongs to one account, so an account boundary is a real boundary. Cost: a project can be transferred only "up to four times", and plans are per account. [S2]
2. **Protected channels, credentials and production variables** inside each organization, so Developer and Runner tokens cannot reach production. [S11]
3. **Role capping per job** with `permissions` in workflows and `eas.json`. [S10] [S18]
4. **No token to the agent**: GitHub App robot, REST dispatch from the broker, or the preview Agent Sessions job type that gets "a scoped Expo credential with the Runner role" plus a usage budget. [S1] [S12] [S22]

---

## 4. Creating credentials

### Personal access token (dashboard)

1. Go to `https://expo.dev/settings/access-tokens` (Access tokens). [S1] [S29]
2. Click **Create token**. [S29]
3. Optionally turn on **Limit access** and pick "All accounts" with a role, or "Only selected accounts" (up to 10) with a role each. [S1]
4. Copy the token. [S29] Whether it is shown only once: **not confirmed**.

### Robot user and its token (dashboard)

1. In the account that owns the project, open **Access tokens** in account settings: `https://expo.dev/accounts/[account]/settings/access-tokens`. [S1] [S26]
2. "Under **Robot users**, create a robot user with the Developer role" (or the role you need). [S26]
3. "Then create a token for the robot user." [S26]
4. To change a role later: find the robot and select **Edit robot**. [S1]

The exact button labels ("Add robot" and so on) are **not confirmed**; the docs describe the steps only in the words quoted above. Who may create robots: the role table puts "managing programmatic access" under Admin, so Admin or Owner. [S2]

### By CLI or API

- The EAS CLI reference has **no** command to create, list or revoke access tokens or robot users. The account commands are `account:audit`, `account:login`, `account:logout`, `account:usage`, `account:view`. [S9]
- A documented public API for creating tokens or robots: **not confirmed** (no docs page describes one; the docs mention an "Expo GraphQL API" in passing but do not document it for this). [S21]
- So the documented path is the website only. A human with Admin or Owner must do it.

### Store-side keys

- App Store Connect API key: `eas credentials --platform ios`, log in with an Apple Developer account, then "App Store Connect: Manage your API Key". Interactive and human. Or upload a `.p8` in the dashboard. [S16]
- Google service account key: create in Google Cloud, then upload in the Expo dashboard under **Service credentials** or via `eas credentials`. Cannot be set up in `--non-interactive` mode. [S15]

---

## 5. Rotate, revoke, audit

- **Revoke a token**: "go to the Access Token page on your dashboard and delete the token you want to revoke." "When you revoke the access token, you block all access to your account using this token." No password change needed. [S1]
- **Rotate**: no rotate button is documented. Rotation is: create a new token, switch to it, delete the old one. The docs list "Renew a token to keep it as secure as possible" as a use but give no mechanism. [S1]
- **Delete a robot**: the only statement is about the GitHub App robot ("If you delete the robot or remove it from the account, Expo Services adds it again with the Developer role"). Steps for deleting an ordinary robot, and whether deleting it revokes its tokens: **not confirmed**. [S1]
- **Revocation is not instant for paused workflow runs**: "Revoking the access token that started the run doesn't stop jobs from starting within 30 days after Expo Workflows creates the run. Access changes don't cancel running jobs." Cancel the run explicitly (`eas workflow:cancel`). Changing the starter's role (for example to Viewer) or removing its account access does make later jobs fail. [S27]
- **Token last-used display**: **not confirmed** (not mentioned in the docs).
- **Token expiry**: **not confirmed** (section 2).
- **Security activity** (per user, not per token): "a list of changes that happened to an account's profile. It includes changes to password, email, and 2FA authentication setup". Under Overview > User settings. [S2]
- **SSO offboarding**: removing a user in the identity provider cuts access "Depending on the token refresh duration you configured with your IdP"; they can also be removed on the Members page. [S4]

### Audit logs [S3]

- Plan: "Audit logs are available for Enterprise plan customers." Some logs are available at once; others are collected only after the subscription starts.
- Append-only: "Audit logs can only be created and never modified or deleted".
- Retention: "Audit logs are stored for 1.5 years. If an account is deleted, its audit logs will be deleted after 90 days."
- Fields: Actor, Entity Type, Action Type (`CREATE`, `UPDATE`, `DELETE`), Message, Created At; a row opens further metadata.
- Entities recorded: Account; Account subscription; Android App Credentials; Android Keystore; App Store Connect API key; Apple Device; Apple Distribution Certificate; Apple Provisioning Profile; Apple Team; Expo Hosting Alias, Custom Domain, Deployment; Expo Update Branch; Expo Update Channel; Google Service Account key; iOS App Credentials; LogRocket Organization and Project; Organization SSO Configuration; Project; User Invitation; User Permission; Workflow; Workflow Revision.
- Not in that list: access tokens, robot users, builds, submissions, individual update publishes, environment variables. Whether token creation or revocation is audited is **not confirmed**. Permission changes are recorded "by permission name, not by role" (example: `PUBLISH_PROTECTED`).
- Where: Account/Organization settings > Audit logs.
- Export: website only, **Export** button, "a time range of up to 30 days", file includes all fields "except for the **Message** field". File format: **not confirmed**.
- Programmatic read: `eas account:audit [ACCOUNT_NAME] [--limit <value>] [--after <value>] [--json] [--non-interactive]`; limit defaults to 50, capped at 100; `--after` takes the previous `endCursor`. [S9]
- Which role is needed to read audit logs: **not confirmed**.

---

## 6. Tools an agent would use, and environment variables

### EAS CLI (`eas-cli`)

- Install `npm install --global eas-cli` or run `npx eas-cli@latest`. Needs Node.js 20.18.3+ (Node 20 deprecated) or 22+. [S9]
- Auth: `EXPO_TOKEN`, which takes precedence over a stored login. [S1]
- Useful flags for agents: `--non-interactive`, `--json`, `--no-wait` on builds. [S9] [S30]
- Read-style commands in the reference: `build:list`, `build:view`, `update:list`, `update:view`, `channel:list`, `channel:view`, `branch:list`, `workflow:runs`, `workflow:logs`, `workflow:status`, `submit:list`, `submit:status`, `observe:*`, `account:audit`, `whoami`. The minimum role for each is **not confirmed** except `observe:*` (Runner). [S9] [S23]

### Expo CLI (`npx expo`)

- Has `npx expo login` and `npx expo login --sso`. [S4]
- Whether Expo CLI reads `EXPO_TOKEN`: **not confirmed** in the Expo CLI reference, whose environment-variable table does not list it. Other pages imply it in passing (the MCP page asks only that Expo CLI be logged in to the same account; a simulators page says the signed tunnel "works with an `EXPO_TOKEN` or a robot user"). [S31] [S8] [S32]

### REST API

- Base `https://api.expo.dev`, `Authorization: Bearer <EXPO_TOKEN>`. Documented endpoints: `POST /v2/workflows/dispatch`, `GET /v2/workflows/runs/:workflowRunId`, and the simulator session endpoints under `/v2/device-run-sessions`. The docs recommend a robot user "with a scoped role" for production integrations. [S12] [S21]

### Environment variables confirmed in the docs

| Variable | Purpose | Source |
|---|---|---|
| `EXPO_TOKEN` | Access token for EAS CLI and the REST API examples | [S1] [S12] |
| `EAS_NO_VCS` | Set to `1` to upload a copy of the project directory without Git | [S33] |
| `EXPO_ASC_API_KEY_PATH` | Path to the App Store Connect API key `.p8` | [S30] |
| `EXPO_ASC_KEY_ID` | Key ID of that key | [S30] |
| `EXPO_ASC_ISSUER_ID` | Issuer ID of that key | [S30] |
| `EXPO_APPLE_TEAM_ID` | Apple Team ID | [S30] |
| `EXPO_APPLE_TEAM_TYPE` | `IN_HOUSE`, `COMPANY_OR_ORGANIZATION` or `INDIVIDUAL` | [S30] |
| `EXPO_APPLE_APP_SPECIFIC_PASSWORD` | App-specific password for `eas submit` (not recommended method) | [S16] |
| `EXPO_NO_KEYCHAIN` | `1` disables macOS Keychain storage of the Apple ID password | [S14] |
| `EXPO_UNSTABLE_MCP_SERVER` | `1` with `npx expo start` enables the local MCP capabilities | [S8] |
| `EAS_LOCAL_BUILD_SKIP_CLEANUP`, `EAS_LOCAL_BUILD_WORKINGDIR`, `EAS_LOCAL_BUILD_ARTIFACTS_DIR` | Local build (`--local`) controls | [S34] |

The `EXPO_ASC_*` and `EXPO_APPLE_TEAM_*` variables are for repairing iOS credentials on CI, and "This ASC API key must be a team key." [S30]

Set by Expo inside a build job (read-only inputs, not credentials): `CI=1`, `EAS_BUILD=true`, `EAS_BUILD_PLATFORM`, `EAS_BUILD_RUNNER`, `EAS_BUILD_ID`, `EAS_BUILD_PROFILE`, `EAS_BUILD_PROJECT_ID`, `EAS_BUILD_GIT_COMMIT_HASH`, `EAS_BUILD_USERNAME` ("it's undefined for bot users"), `EAS_BUILD_WORKINGDIR`, cache URLs and cache-disable switches. [S28]

`EAS_BUILD_PROFILE` is therefore something a build exposes, not something you set to choose a profile; the profile is chosen with `--profile`. [S28] [S16]

### Expo MCP server [S8]

- Remote server hosted by Expo. Server type: Streamable HTTP. URL: `https://mcp.expo.dev/mcp`. "**Authentication**: OAuth". Add to Claude Code with `claude mcp add --transport http expo https://mcp.expo.dev/mcp`, then `/mcp` to authenticate.
- Authenticating with a static access token or robot token instead of OAuth: **not confirmed** (only OAuth is documented). This means the grant is tied to a person's browser sign-in; whether it carries that person's full role or can be limited is **not confirmed**.
- Plan: "An Expo account is required". Only `search_documentation` is marked "requires an Expo Services paid plan". Local capabilities need the `expo-mcp` package and a running dev server (`EXPO_UNSTABLE_MCP_SERVER=1 npx expo start`), logged in to Expo CLI with the same account.
- Server tools, by group:
  - Docs and budgets: `read_documentation`, `search_documentation`, `usage_budget_get`, `usage_budget_create`
  - Workflows: `workflow_info`, `workflow_list`, `workflow_logs`, `workflow_run`, `workflow_cancel`, `workflow_validate`
  - Builds: `build_list`, `build_info`, `build_logs`, `build_run` (needs a connected GitHub repository), `build_submit`, `build_cancel`
  - Sandboxes: `sandbox_create`, `sandbox_list`, `sandbox_wait`, `sandbox_stop`, `sandbox_exec`, `sandbox_write_stdin`, `sandbox_read_file`, `sandbox_artifact_create`, `sandbox_artifact_get`, `sandbox_artifact_list`
  - Observe: `observe_versions`, `observe_metrics_summary`, `observe_metrics`, `observe_routes`, `observe_event_names`, `observe_events`, `observe_session`, `observe_span_names`, `observe_spans`, `observe_trace`, `observe_errors`, `observe_error_occurrences`, `observe_error_breakdown`
  - Sentry: `sentry_issue`
  - Cloud simulators: `simulator_start`, `simulator_get`, `simulator_list`, `simulator_stop`; `automation_tap`, `automation_take_screenshot`, `automation_find_view`, `automation_type`, `automation_scroll`
  - Stores: `testflight_crashes`, `testflight_feedback`, `appstore_reviews`, `appstore_reply_review`, `appstore_delete_review_response`, `playstore_crashes`, `playstore_reviews`, `playstore_reply_review`
- Local tools: `expo_router_sitemap`, `open_devtools`, `collect_app_logs`, `automation_tap`, `automation_take_screenshot`, `automation_find_view`.
- No MCP tools for publishing updates, managing credentials, environment variables, tokens or members appear in the table.
- Write tools that reply publicly to store reviews say they require user confirmation (first call previews). `sandbox_create` and `simulator_start` start billable resources.

---

## Not confirmed (collected)

1. Whether a robot user can be given the Viewer role.
2. What a Viewer token can do through EAS CLI (list/view builds, updates, logs).
3. Which roles the PAT "Limit access" selector offers.
4. Any per-project/app scoping for tokens or robots (none documented).
5. Token expiry or expiry dates; any way to mint short-lived tokens yourself; lifetime of workflow job tokens.
6. Token last-used display.
7. Robot-specific limits beyond "cannot sign in ... cannot own any projects" (credentials, submitting, billing are limited by role in the docs, not by being a robot).
8. Exact dashboard button labels for creating a robot; whether a token is shown only once.
9. Any CLI command or public API for creating or revoking tokens and robots (none in the CLI reference).
10. Steps for deleting an ordinary robot, and whether that revokes its tokens.
11. Whether token and robot creation or revocation appear in audit logs; which role may read audit logs; export file format.
12. Whether a Developer-started submission can use stored submit keys when credentials protection is on.
13. Whether signing credentials can be extracted by project code during a build (the env-var exposure is an inference, labelled as such in section 2).
14. Whether Expo CLI (`npx expo`) reads `EXPO_TOKEN`.
15. Whether the MCP server accepts a static token, and whether its OAuth grant can be limited to a role.
16. Whether SSO users can create personal access tokens.
17. A full per-role permission matrix.

---

## Sources

All read 2026-12-12. Each was fetched as Markdown by appending `.md` to the path.

- [S1] https://docs.expo.dev/accounts/programmatic-access/
- [S2] https://docs.expo.dev/accounts/account-types/
- [S3] https://docs.expo.dev/accounts/audit-logs/
- [S4] https://docs.expo.dev/accounts/sso/
- [S5] https://docs.expo.dev/eas/environment-variables/
- [S6] https://docs.expo.dev/app-signing/managed-credentials/
- [S7] https://docs.expo.dev/app-signing/local-credentials/
- [S8] https://docs.expo.dev/mcp/ (the path `/eas/ai/mcp/` also serves this content in HTML; its `.md` form returns 404)
- [S9] https://docs.expo.dev/eas/cli/
- [S10] https://docs.expo.dev/eas/workflows/syntax/ (sections `permissions` and `jobs.<job_id>.permissions`)
- [S11] https://docs.expo.dev/eas/protected-resources/
- [S12] https://docs.expo.dev/eas/workflows/rest-api/
- [S13] https://docs.expo.dev/build/building-from-github/
- [S14] https://docs.expo.dev/app-signing/security/
- [S15] https://docs.expo.dev/submit/android/
- [S16] https://docs.expo.dev/submit/ios/
- [S17] https://docs.expo.dev/eas-update/code-signing/
- [S18] https://docs.expo.dev/eas/json/ (build profile `permissions`)
- [S19] https://docs.expo.dev/eas/environment-variables/manage/
- [S20] https://docs.expo.dev/eas/workflows/debug-with-ssh/
- [S21] https://docs.expo.dev/eas/simulators/how-it-works/security-model/ and https://docs.expo.dev/eas/simulators/reference/security-and-data/ and https://docs.expo.dev/eas/simulators/how-to/run-in-ci/ and https://docs.expo.dev/eas/simulators/reference/rest-api/
- [S22] https://docs.expo.dev/preview/agent-sessions/permissions-and-security/ and https://docs.expo.dev/preview/agent-sessions/agent-job-reference/ (preview feature)
- [S23] https://docs.expo.dev/eas/observe/eas-cli/
- [S24] https://docs.expo.dev/eas-to-expo/ and https://docs.expo.dev/llms.txt
- [S25] https://docs.expo.dev/billing/faq/
- [S26] https://docs.expo.dev/agentic-workflows/setup/ and https://docs.expo.dev/agentic-workflows/issue-to-pr/
- [S27] https://docs.expo.dev/eas/workflows/pre-packaged-jobs/ (section "Require Approval")
- [S28] https://docs.expo.dev/eas/environment-variables/usage/
- [S29] https://docs.expo.dev/eas-update/github-actions/
- [S30] https://docs.expo.dev/build/building-on-ci/
- [S31] https://docs.expo.dev/more/expo-cli/
- [S32] https://docs.expo.dev/eas/simulators/how-to/iterate-on-your-code/
- [S33] https://docs.expo.dev/build-reference/project-upload/
- [S34] https://docs.expo.dev/build-reference/local-builds/

Also read, nothing extra used: https://docs.expo.dev/accounts/two-factor/, https://docs.expo.dev/app-signing/app-credentials/, https://docs.expo.dev/app-signing/existing-credentials/, https://docs.expo.dev/eas/environment-variables/faq/, https://docs.expo.dev/eas/workflows/environment/, https://docs.expo.dev/eas-update/eas-cli/, https://docs.expo.dev/billing/plans/.
