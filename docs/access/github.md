# GitHub: credentials for a least-privilege agent broker

Researched from GitHub's official documentation only. Every page was read on **2026-12-12**; the `[Sn]` markers point at the Sources list at the end. Where the docs are silent or the fact could not be confirmed from a fetched page, the text says **not confirmed**. Quoted strings are verbatim from the cited page.

Short version:

- A **GitHub App** is the right primary credential. The broker keeps the App's private key, and for each agent session mints an **installation access token** that lasts one hour and is narrowed to named repositories and named permissions.
- True read-only is possible (every permission can be granted at `read`), short-lived is built in (1 hour, revocable early), and no token type can be scoped to a branch or a path. Branch and path limits come from rulesets, branch protection and deployment environments, not from the token.

---

## 1. Credential kinds and what each works with

### The kinds

| Credential | Prefix | Lifetime | Identity it acts as | Source |
|---|---|---|---|---|
| GitHub App private key (signs a JWT) | PEM file | Key: "Private keys do not expire and instead need to be manually revoked." JWT: `exp` "must be no more than 10 minutes into the future." | The App itself | [S5][S4] |
| GitHub App **installation access token** | `ghs_` | "The installation access token will expire after 1 hour." | The App installation (no user) | [S2][S6] |
| GitHub App **user access token** | `ghu_` (refresh token `ghr_`) | "The user access token expires after eight hours, and the refresh token expires after six months." Expiration "is enabled by default" for new apps. | A user, limited by the App's permissions | [S7][S6] |
| Fine-grained personal access token | `github_pat_` | Chosen at creation; default 30 days; "Infinite lifetimes are allowed but may be blocked by a maximum lifetime policy set by your organization or enterprise owner." | A user, one resource owner | [S8][S6] |
| Personal access token (classic) | `ghp_` | Optional expiry; "Personal access tokens (classic) do not have an expiration requirement" by default | A user, everything the user can reach within the scopes | [S8][S9][S6] |
| OAuth app access token | `gho_` | "OAuth apps can use access tokens that expire" (8 hours plus refresh token) when opted in; otherwise non-expiring. See the note below. | A user, limited by scopes | [S10][S6] |
| Deploy key | SSH key | "Deploy keys are credentials that don't have an expiry date." | One repository; "read-only by default, but you can give them write access" | [S11] |
| User SSH key | SSH key | No expiry documented on the pages read | A user (Git only) | [S6] |
| `GITHUB_TOKEN` in Actions | (an installation token) | "expires when the job finishes or after its effective maximum lifetime" | "a GitHub App installation access token"; "limited to the repository that contains your workflow" | [S12] |
| OIDC token from Actions | JWT from `https://token.actions.githubusercontent.com` | Lifetime **not confirmed** (docs only describe the `exp` claim) | The workflow run; exchanged with a cloud provider for a cloud credential | [S13][S14] |

Notes on changes that are recent or pending:

- **Installation token format.** "Starting April 27, 2026, GitHub began a staged rollout of a stateless format (`ghs_APPID_JWT`) to all newly minted GitHub App installation tokens". "If your application expects or relies on installation tokens being exactly 40 characters long, it may not handle this new token format correctly." The broker must treat tokens as opaque strings of unknown length. [S2]
- **Expiring tokens become mandatory for new apps.** "Starting January 5, 2027, newly registered GitHub Apps and OAuth apps on GitHub.com" only get expiring user tokens; existing apps are not affected by that date. [S10][S15]
- **OAuth app tokens.** Expiring OAuth tokens are opt-in today: an app can request the `offline_access` scope per sign-in, or require expiring tokens for the whole app. [S10] The comparison page states the 8-hour default flatly ("OAuth app user access tokens expire after eight hours by default and can be renewed with a refresh token") [S16]; the two pages disagree on what "default" means for existing OAuth apps, so treat an existing OAuth app's tokens as non-expiring unless you have checked its setting.

### What each one can be used with

| Credential | REST | GraphQL | Git over HTTPS | Git over SSH | `gh` CLI | Official MCP server | Packages / registries |
|---|---|---|---|---|---|---|---|
| App JWT | Only the `/app/...` endpoints; "you must use `Authorization: Bearer`" [S17] | not confirmed | No | No | not confirmed | The local server can hold the key and mint its own tokens [S18] | No |
| Installation token `ghs_` | Yes [S3] | Yes: "The access token will work with both the GraphQL API and the REST API." [S3] | Yes: `git clone https://x-access-token:TOKEN@github.com/owner/repo.git`; "Your app must have the "Contents" repository permission." [S3] | No | Yes by composition: `gh` reads "an authentication token" from `GH_TOKEN` [S19], and the manual's own Actions example is `GH_TOKEN: ${{ github.token }}` [S20], which is an installation token [S12]. Not stated in so many words. | Local server: yes via App mode [S18]. Passing a `ghs_` token directly: **not confirmed** (see section 6) | See packages note below |
| User access token `ghu_` | Yes | Yes | Yes ("The token is used as the HTTP password" for GitHub Apps) [S16] | No | not confirmed | not confirmed | not confirmed |
| Fine-grained PAT | Yes, with exceptions (section 2) | Yes: "You can authenticate to the GraphQL API using a personal access token, GitHub App, or OAuth app." [S21] | Yes: "Personal access tokens can only be used for HTTPS Git operations." [S8] | No | Yes, via `GH_TOKEN` (the manual recommends the env var over `--with-token` for fine-grained tokens) [S20] | Yes (PAT); tools are not pre-filtered, "API enforces permissions" [S22] | **No**: listed limitation "Using fine-grained personal access token to access Packages." [S8] |
| Classic PAT | Yes | Yes | Yes | No | Yes; `gh auth login --with-token` wants minimum scopes "repo", "read:org", "gist" [S20] | Yes; "Tools are filtered at startup based on token scopes." [S22] | **Yes, and the only PAT type that works** |
| OAuth app token | Yes | Yes | Yes ("The token is used as the HTTP username" for OAuth apps) [S16] | No | This is what `gh auth login` in browser mode obtains [S20] | The remote server's default is OAuth [S23] | not confirmed |
| Deploy key | No | No | No | Yes, one repo | No | No | No |
| User SSH key | No | No | No | Yes | No (gh can upload one, it does not authenticate API calls with it) [S6] | No | No |
| `GITHUB_TOKEN` | Yes | Yes | Yes | No | Yes [S20] | not confirmed | Yes, for "packages associated with the workflow repository" [S24] |

**Packages note.** The packages permissions page says: "GitHub Packages only supports authentication using a personal access token (classic)." with scopes `read:packages`, `write:packages`, `delete:packages`; inside Actions, `GITHUB_TOKEN` works for the workflow's own repository. [S24] The installation-token endpoint does list a `packages` permission (read/write) [S1], but the packages documentation read does not say an installation token can authenticate to a registry, so App access to registries is **not confirmed**. Plan on a classic PAT (or Actions) for registries.

**OIDC note.** OIDC lets a workflow "exchange short-lived tokens directly from your cloud provider" so you do not "duplicate your cloud credentials as long-lived GitHub secrets." The job "must grant the `id-token: write` permission". Subject claims look like `repo:octo-org/octo-repo:environment:prod`. Documented providers: "AWS, Azure, GCP, HashiCorp Vault, and others." [S13][S14] This is a credential issued *by* GitHub *to* clouds; it does not authenticate to the GitHub API.

**Header forms.** "In most cases, you can use `Authorization: Bearer` or `Authorization: token` to pass a token." [S17] GraphQL endpoint: `https://api.github.com/graphql`. [S21]

---

## 2. Scoping

### GitHub App

**Permissions chosen at registration.** "App permissions are classified as repository, organization, enterprise, or account permissions." "GitHub Apps don't have any permissions by default." "You should select the minimum permissions required for the app." [S25] In the registration form each permission is set to "Read-only," "Read & write," or "No access." [S15] (The task brief mentioned an "admin" level; the pages read show only read and write values in the token API, with `administration` being a permission *name*, not a level. [S1])

Repository permission names currently documented for Apps: Actions, Administration, Agent secrets, Agent variables, Artifact metadata, Attestations, Checks, Code quality, Code scanning alerts, Codespaces (several), Commit statuses, Contents, Copilot agent settings, Custom properties, Dependabot alerts, Dependabot secrets, Deployments, Environments, GitHub App installation repository access, Issues, Metadata, Pages, Pull requests, Repository creation, Repository security advisories, Rulesets, Secret scanning alerts, Secrets, Variables, Webhooks, Workflows. Organization permissions include Administration, Members, Personal access token requests, Personal access tokens, Projects, Rulesets, Secrets, Self-hosted runners, Variables, Webhooks and others. [S26]

**Changing permissions later.** If you add permissions after installation, "the owner of each account where the app was installed will be prompted to approve the new permissions"; until then the installation keeps the old set. [S25]

**Installation scope.** At install time: "select **All repositories** or **Only select repositories**". The app always has at least read-only access to public repositories. [S27]

**Narrowing a token at mint time.** `POST /app/installations/{installation_id}/access_tokens` ("You must use a JWT to access this endpoint.") takes exactly three body parameters: [S1][S2]

- `repositories`: "List of repository names that the token should have access to"
- `repository_ids`: "List of repository IDs that the token should have access to"
- `permissions`: "The permissions granted to the fine-grained access token."

Rules, verbatim:

- "Up to 500 repositories can be listed in this manner." / "You can list up to 500 repositories."
- "If you don't use `repositories` or `repository_ids` to grant access to specific repositories, the installation access token will have access to all repositories that the installation was granted access to."
- "The installation access token cannot be granted access to repositories that the installation was not granted access to."
- "If `permissions` is not specified, the installation access token will have all of the permissions that were granted to the app."
- "The installation access token cannot be granted permissions that the app was not granted."

The practical consequence: **an unnarrowed call returns the App's full power.** The broker must always send both `repositories` (or `repository_ids`) and `permissions`.

Permission keys and values in the `permissions` object (as listed on the endpoint): `actions`, `administration`, `checks`, `contents`, `deployments`, `environments`, `issues`, `metadata`, `pull_requests`, `secrets`, `statuses`, `members`, `organization_administration`, `organization_secrets`, `packages`, `repository_hooks` each take `read` or `write`; `workflows` takes `write` only. [S1]

Success is `201 Created`; the response carries `token`, `expires_at`, `permissions` and `repository_selection`, so the broker can verify what it actually got. [S1]

**Expiry.** Tokens "expire one hour from the time you create them." [S1] The endpoint has no lifetime parameter, so **the hour cannot be shortened at mint time**; the way to end a token sooner is to revoke it. "Using an expired token produces a status code of 401 - Unauthorized, and requires creating a new installation token." [S1]

**Early revocation.** `DELETE /installation/token`: "Revokes the installation token you're using to authenticate as an installation and access this endpoint." "Once an installation token is revoked, the token is invalidated and cannot be used." [S28] Note the call is authenticated *with the token being revoked*, so the broker must keep a copy of each token it hands out in order to revoke it at session end.

**Rate limits for installation tokens.** Installations "use the installation's minimum rate limit of 5,000 requests per hour"; outside Enterprise Cloud "the rate limit for the installation will scale with the number of users and repositories" and "cannot increase beyond 12,500 requests per hour"; on an Enterprise Cloud organization "the installation has a rate limit of 15,000 requests per hour." The limit is per installation, so every session token minted from one installation shares one budget. Secondary limits apply too: "No more than 100 concurrent requests are allowed", "No more than 900 points per minute are allowed for REST API endpoints", "no more than 80 content-generating requests per minute" and "no more than 500 content-generating requests per hour". [S29] For comparison, PATs get "5,000 requests per hour" per user and `GITHUB_TOKEN` "1,000 requests per hour per repository". [S29]

### Fine-grained personal access tokens

- **Resource owner:** "Each token is limited to access resources owned by a single user or organization." [S8]
- **Repository selection:** all, or "Only select repositories"; and "Tokens always include read-only access to all public repositories on GitHub." [S8] (The three UI option labels were not quoted in full by the page read; "public only / all / selected" as three options is **not confirmed** verbatim.)
- **Permissions:** "Each token is granted specific, fine-grained permissions". [S8] The permission list mirrors the App list but has **no "Checks" permission**. [S30]
- **Expiry:** default "30 days, or less if the target has a token lifetime policy set"; the `expires_in` URL parameter accepts "Integer between 1 and 366, or `none`"; "Infinite lifetimes are allowed but may be blocked by a maximum lifetime policy set by your organization or enterprise owner." [S8]
- **Org maximum lifetime policy:** for fine-grained tokens "the default maximum lifetime policy for organizations requires tokens to expire within 366 days"; owners can change it under "Set maximum lifetimes for personal access tokens". Non-compliant tokens are blocked from the org but not revoked. The allowed range and enterprise override: **not confirmed**. [S9]
- **Org approval:** default is "Require administrator approval": "An organization owner must approve each fine-grained personal access token that can access the organization." Orgs can also block either PAT type outright. [S9]
- **Count limit:** "limit of 50 fine-grained personal access tokens you can create." [S8]
- **Cleanup:** "GitHub automatically removes personal access tokens that haven't been used in a year." [S8]

**Documented limitations of fine-grained PATs** (current list, verbatim where the fetch returned full sentences; two items were truncated by the fetch tool and are marked): [S8]

- "Using fine-grained personal access token to contribute to public repos where the user is not a member."
- "Using fine-grained personal access token to contribute to repositories where the user is an outside or" ... (truncated; the item concerns outside/repository collaborators)
- "Using fine-grained personal access token to access multiple organizations at once."
- "Using fine-grained personal access token to access Packages."
- "Using fine-grained personal access token to call the Checks API."
- "Using fine-grained personal access token to access Projects owned by a user account."

And the classic-only capabilities stated on the same page:

- "Only personal access tokens (classic) have write access for public repositories that are not owned by you" ... (truncated)
- "Outside collaborators can only use personal access tokens (classic) to access organization repositories" ... (truncated)
- "A few REST API endpoints are only available with a personal access tokens (classic)."

### Classic PATs

Scopes are coarse. [S31]

- `repo`: "Grants full access to public and private repositories including read and write access to code, commit statuses, repository…" (all-or-nothing, and across every repository the user can reach).
- `public_repo`: "Limits access to public repositories."
- `repo:status`: commit statuses "*without* granting access to the code."
- `workflow`: "Grants the ability to add and update GitHub Actions workflow files."
- `read:org` / `write:org` / `admin:org`, `read:packages` / `write:packages` / `delete:packages`, `delete_repo`, `admin:repo_hook`.
- "(no scope)": "Grants read-only access to public information".

**There is no read-only scope for private repository code.** The scope list contains nothing between "no scope" (public only) and `repo` (full read/write). A classic PAT is therefore never a true read-only credential for private repos, and never limited to particular repos.

### What cannot be scoped by any token

- **No per-branch scope and no per-path scope.** None of the token pages read (installation tokens [S1], fine-grained PATs [S8], classic scopes [S31]) offers one: the only dimensions are repository and permission. Deploy keys are per-repo only. [S11]
- **`contents: write` means "push to any branch the rules allow".** The complementary controls are on the repository side:
  - **Rulesets.** "A ruleset is a named list of rules that applies to a repository or to multiple repositories in an organization." Rules include *Restrict updates* ("only users with bypass permissions can push to branches or tags whose name matches the pattern you specify"), *Restrict creations*, *Restrict deletions*, *Block force pushes*, *Require a pull request before merging* ("require that all changes to the target branch be associated with a pull request"), *Require status checks*, *Require signed commits*. Bypass "can be users with a certain role, such as repository administrator, or it can be specific teams or GitHub Apps", so **do not put the agent App on a bypass list**. Layering: "The rules from each source are aggregated, and all rules apply"; "the most restrictive version of the rule applies." [S32][S33][S34]
  - **Path limits exist only as push rulesets**: *Restrict file paths* ("Prevent commits that include changes in specified file paths from being pushed to the repository."), and push rulesets apply to a "private or internal repository" and its fork network. [S33] Plan availability of rulesets on private repos for Free/Pro accounts: **not confirmed** (the page read says rulesets are available "for customers on GitHub Team and GitHub Enterprise plans", which may refer only to organization-level rulesets). [S32]
  - **Branch protection.** "By default, each branch protection rule disables force pushes to the matching branches" and "prevents the matching branches from being deleted." With push restrictions, "only users, teams, or apps that have been given permission can push to the protected branch." By default "the restrictions of a branch protection rule do not apply to people with admin permissions" unless "Do not allow bypassing the above settings" is on. Push restrictions are available in "public repositories owned by a GitHub Free organization" and all repos on Team / Enterprise Cloud. [S35]
- **Workflow files need their own permission.** For `.github/workflows`, "request the "Workflows" repository permission" [S25]; classic equivalent is the `workflow` scope [S31]. A token with only `contents: write` cannot change workflows, which is a useful default barrier: workflow edits are how a writer escalates to the Actions secrets.
- **Deployments.** Environments are the gate: "You can list up to six users or teams as reviewers." "Only one of the required reviewers needs to approve the job for it to proceed." "a job cannot access environment secrets until one of the required reviewers approves it." Prevent self-review: "users who initiate a deployment cannot approve the deployment job." "Allow administrators to bypass configured protection rules" is on by default and should be turned off. Plan catch: on Free, Pro or Team "required reviewers are only available for public repositories." [S36]
- **`metadata`** is listed as a normal read/write key on the token endpoint [S1]; whether it is forced on automatically was **not confirmed** from the pages read (the permissions page says Apps have no permissions by default [S25]).

---

## 3. Recommended credentials, three tiers

All three are installation tokens minted by the broker from a GitHub App. Permission keys are the exact names accepted by the `permissions` body parameter. [S1]

### (a) Read-only investigation (default for every session)

```json
{
  "repositories": ["repo-a", "repo-b"],
  "permissions": {
    "contents": "read",
    "metadata": "read",
    "pull_requests": "read",
    "issues": "read",
    "actions": "read",
    "checks": "read",
    "statuses": "read"
  }
}
```

Gives: clone and fetch over HTTPS (needs Contents [S3]), read code, PRs, issues, workflow runs and logs, check runs, commit statuses. Cannot push, comment, or trigger anything. This is a genuine read-only credential for private repos, which a classic PAT cannot be. [S31]

### (b) Limited write for routine work (on approval, single repo)

```json
{
  "repositories": ["repo-a"],
  "permissions": {
    "contents": "write",
    "metadata": "read",
    "pull_requests": "write",
    "issues": "write",
    "actions": "read",
    "checks": "read",
    "statuses": "read"
  }
}
```

Gives: push branches, open and update PRs, comment on issues. Add `"workflows": "write"` only when the task is to edit `.github/workflows` (the only value that permission accepts is `write` [S1]).

This tier is only safe if the repository has a ruleset or branch protection on the default branch that requires a pull request and restricts updates, **and the App is not on the bypass list**. The token itself cannot tell `main` from a feature branch. [S33][S34][S35]

### (c) Admin / production (explicit human approval each time)

Mint a token holding only the one permission the action needs, on one repo, and revoke it straight after:

- `administration: write` (repo settings, branch protection, collaborators)
- `actions: write` (re-run, cancel, dispatch workflows)
- `deployments: write`
- `environments: write`
- `secrets: write` / `organization_secrets: write`
- `members: write`, `organization_administration: write`

Two gates, not one: the broker's approval to mint the token, and on the GitHub side a **deployment environment with required reviewers** so that even a token with `actions: write` cannot reach production secrets until a human approves the job. [S36] Turn off administrator bypass and turn on prevent-self-review.

### The broker pattern

**One App, superset of permissions.** Register one App whose registered permissions are the union of everything tier (a) to (c) will ever need, install it on the selected repositories, and keep the private key only in the broker. For each session the broker signs a JWT, calls the access-token endpoint with `repositories` + `permissions`, hands the session the resulting `ghs_` token, and calls `DELETE /installation/token` when the session ends. GitHub's own guidance matches: "you can further limit the repositories that the app can access and the permissions that the token has" and "you can also revoke tokens as soon as you no longer need them". [S37]

The weakness is stated in the MCP server's own docs: "The private key can mint tokens for every repository and permission granted to the installation." [S18] A bug in the broker's narrowing logic, or a stolen key, yields full write/admin.

**Two Apps (read App and write App).** Register a read App whose *registered* permissions are all read-only, and a separate write App (optionally a third admin App). The read path then holds a key that is structurally incapable of minting a write token ("The installation access token cannot be granted permissions that the app was not granted." [S1]). The write App's key can live in a separate, more tightly guarded store (the docs suggest "storing the key in a key vault" as a sign-only key [S5]) and only be touched on approval. Extra benefits: separate rate-limit budgets per installation [S29], separate audit actors, and the write App can be suspended without stopping read-only work. Cost: two registrations and two installs to maintain. A user or organization "can register up to 100 GitHub Apps". [S15]

Recommendation: two Apps if the broker's read path is exposed to many low-trust sessions; one App is acceptable if the broker is the only thing that ever sees the key and the narrowing is tested.

---

## 4. Creating the credentials

### By hand: register a GitHub App [S15]

1. Profile picture, then "Settings" (personal) or "Your organizations" then "Settings" next to the org.
2. Left sidebar: "Developer settings", then "GitHub Apps", then "New GitHub App".
3. "GitHub App name": 34 characters or fewer, unique across GitHub.
4. "Homepage URL": required; any URL (a repository URL is accepted).
5. "Callback URL": leave empty if the app never generates user access tokens.
6. Leave "Expire user authorization tokens" selected.
7. Under "Webhook", deselect "Active" (a broker that only mints tokens needs no webhook).
8. Under "Permissions", set each permission to "Read-only", "Read & write" or "No access". Choose the minimum.
9. "Where can this GitHub App be installed?": "Only on this account".
10. "Create GitHub App". Note the App ID and Client ID on the resulting page.

### By hand: generate the private key [S5]

1. In the App's settings (Developer settings, GitHub Apps, "Edit"), under key pairs click "New key" ("Generate a private key").
2. "You will see a private key in PEM format downloaded to your computer." GitHub "only stores the public portion of the key", so this download is the only copy.
3. Move it straight into the broker's secret store. "You should not hard-code your private key in your app, even if your code is stored in a private repository."
4. Optional check: compare the SHA-256 fingerprint shown in the UI with one computed locally from the PEM.

### By hand: install on selected repositories [S27]

1. App settings, "Install App", then "Install" next to the account.
2. Choose "Only select repositories" and pick them from "Select repositories".
3. "Install". The installation ID is in the resulting URL and available from the API (below).

### By hand: create a fine-grained PAT [S8]

1. "Settings", "Developer settings", "Personal access tokens", "Fine-grained tokens", "Generate new token".
2. Name, expiration, optional description.
3. "Resource owner": the user or one organization. Add a justification if the org requires approval.
4. "Repository access": pick "Only select repositories" and the repos.
5. "Permissions": minimum needed.
6. "Generate token". Copy it now. If the org requires approval the token is pending until an owner approves it. [S9]

### Can App registration be automated?

Only partly. The **manifest flow** preconfigures everything, but a person must still click in a browser: you POST a `manifest` form field to `https://github.com/settings/apps/new` (or `https://github.com/organizations/ORGANIZATION/settings/apps/new`), and "When the person clicks **Create GitHub App**, GitHub redirects back to the `redirect_url`" with a temporary code. The server then calls `POST /app-manifests/{code}/conversions`: "The response will include the `id` (GitHub App ID), `pem` (private key), and `webhook_secret`." "You must complete all three steps in the GitHub App Manifest flow within one hour." Manifest fields include `name`, `url`, `hook_attributes`, `redirect_url`, `public`, `default_permissions`, `default_events`. [S38]

So: registration needs one human click; the private key can then arrive by API without ever being downloaded by a person. Installing the App on repositories via API without a browser: **not confirmed**.

### Minting tokens (fully automatable)

**1. Generate the JWT.** Claims: `iat` (set "60 seconds in the past"), `exp` ("no more than 10 minutes into the future"), `iss` (the app's client ID or app ID; "Use of the client ID is recommended."), signed with RS256. [S4] GitHub's own Bash example:

```bash
#!/usr/bin/env bash

client_id=$1 # Client ID as first argument
pem=$( cat $2 ) # file path of the private key as second argument

now=$(date +%s)
iat=$((${now} - 60)) # Issues 60 seconds in the past
exp=$((${now} + 600)) # Expires 10 minutes in the future

b64enc() { openssl base64 | tr -d '=' | tr '/+' '_-' | tr -d '\n'; }

header_json='{
    "typ":"JWT",
    "alg":"RS256"
}'
# Header encode
header=$( echo -n "${header_json}" | b64enc )

payload_json="{
    \"iat\":${iat},
    \"exp\":${exp},
    \"iss\":\"${client_id}\"
}"
# Payload encode
payload=$( echo -n "${payload_json}" | b64enc )

# Signature
header_payload="${header}"."${payload}"
signature=$(
    openssl dgst -sha256 -sign <(echo -n "${pem}") \
    <(echo -n "${header_payload}") | b64enc
)

# Create JWT
JWT="${header_payload}"."${signature}"
printf '%s\n' "JWT: $JWT"
```

**2. Find the installation ID.** `GET /repos/{owner}/{repo}/installation` ("Enables an authenticated GitHub App to find the repository's installation information.") or `GET /orgs/{org}/installation`. [S1]

```bash
curl --request GET \
  --url "https://api.github.com/repos/OWNER/REPO/installation" \
  --header "Accept: application/vnd.github+json" \
  --header "Authorization: Bearer $JWT" \
  --header "X-GitHub-Api-Version: 2026-03-10"
```

**3. Mint a narrowed token.** Header lines are from GitHub's example [S2]; the body is the narrowing described in section 2 [S1].

```bash
curl --request POST \
  --url "https://api.github.com/app/installations/INSTALLATION_ID/access_tokens" \
  --header "Accept: application/vnd.github+json" \
  --header "Authorization: Bearer $JWT" \
  --header "X-GitHub-Api-Version: 2026-03-10" \
  --data '{"repositories":["repo-a"],"permissions":{"contents":"read","metadata":"read","pull_requests":"read","issues":"read"}}'
```

Expect `201` with `token`, `expires_at`, `permissions`, `repository_selection`. [S1]

**4. Revoke at session end.**

```bash
curl --request DELETE \
  --url "https://api.github.com/installation/token" \
  --header "Accept: application/vnd.github+json" \
  --header "Authorization: Bearer $INSTALLATION_TOKEN" \
  --header "X-GitHub-Api-Version: 2026-03-10"
```

(Endpoint from [S28]; the curl wrapper follows the header pattern of the documented examples.)

### Can fine-grained PATs be created via the API?

**Not confirmed, and nothing found.** The PAT documentation describes only the web UI, plus URL query parameters that pre-fill the creation form (for example `expires_in`). [S8] The only PAT-related REST endpoints found are organisation-side review endpoints (list, approve/deny requests, revoke access), and "Only GitHub Apps can use this endpoint." None creates a token. [S39] Treat PAT creation as a manual, human step.

---

## 5. Rotate, revoke, audit

### Rotate and revoke

| Thing | How | Source |
|---|---|---|
| App private key | "You can create up to 25 private keys for an app." "You should use multiple keys in order to rotate keys without downtime in the event of a key compromise." Add the new key, switch the broker, then "Delete" the old one. The only key cannot be deleted until a replacement exists. Keys never expire on their own. | [S5] |
| One installation token | `DELETE /installation/token`, authenticated with that token. | [S28] |
| All access for an installation, temporarily | Suspend. UI: App settings, "Configure", "Suspend" (reverse with "Unsuspend"). API: `PUT /app/installations/{installation_id}/suspended`: "When a GitHub App is suspended, the app's access to the GitHub API or webhook events is blocked for that account." | [S40][S1] |
| All access for an installation, permanently | "Uninstall" in the UI, or `DELETE /app/installations/{installation_id}` ("Uninstalls a GitHub App on a user, organization, or enterprise account."). | [S40][S1] |
| Narrow which repos the App can reach | App settings, "Configure", "Repository access", "Only select repositories", "Save". | [S40] |
| A PAT (owner) | Settings, Developer settings, Personal access tokens, "Delete". Side effect: "If you delete a personal access token that was used to create a deploy key, the deploy key will also be deleted." | [S8] |
| A fine-grained PAT's access to an org (org owner) | Org "Settings", "Personal access tokens", "Active tokens", select, "Revoke". "Organization owners can only view and revoke fine-grained personal access tokens in this UI." Caveat: "When a fine-grained personal access token is revoked, SSH keys created by the token will continue to work." | [S41] |
| Classic PATs' access to an org | Cannot be reviewed individually; "any personal access token (classic) can access organization resources until the token expires" unless the org restricts classic PATs by policy. | [S41][S9] |
| A leaked token you do not own | Credential revocation API: `POST /credentials/revoke`, unauthenticated ("Any authenticated requests will return a 403."), "limited to only 60 unauthenticated requests per hour and a max of 1000 tokens per API request." Supported: `ghp_`, `github_pat_`, `gho_`, `ghu_`, `ghr_`. **Installation tokens (`ghs_`) are not in the supported list**; use `DELETE /installation/token` for those. | [S42] |
| Automatic revocation | Expiry date reached; unused for one year (OAuth and PATs); token "pushed to a public repository or public gist"; submitted to the revocation API; OAuth "limit of ten tokens that are issued per user/application/scope combination". | [S43] |

### Audit

**Organization audit log.** "The audit log lists events triggered by activities that affect your organization within the last 180 days." "Only owners can access an organization's audit log." Search qualifiers include `operation`, `repo`, `actor`, `action`, `created`, `country`. Export as JSON or CSV. [S44]

Events that matter here: [S45]

- App lifecycle: `integration.create`, `integration.destroy`, `integration.update`, `integration.suspend`, `integration.revoke_tokens`, `integration.revoke_all_tokens`, `integration.remove_client_secret`.
- Installation: `integration_installation.create` ("A GitHub App was installed."), `.destroy`, `.repositories_added`, `.repositories_removed`, `.suspend`, `.unsuspend`, `.version_updated` ("Permissions for a GitHub App were updated.").
- Fine-grained PATs: `personal_access_token.request_created`, `.access_granted`, `.access_revoked`, `.request_denied`, `.expiration_limit_set`, and the policy toggles.
- Keys: `public_key.create` / `.delete` (covers deploy keys too).
- Guard rails: `protected_branch.*` (including `protected_branch.policy_override` and `protected_branch.rejected_ref_update`), `repository_ruleset.create/update/destroy`, `environment.*protection_rule`.
- **An event for the creation of an installation access token: not confirmed.** None appeared in the portions of the event list read (the page is very long and its last section was not read).

**Token-identifying fields.** Audit events carry `hashed_token` ("SHA-256 hash of the token used for authentication."), `programmatic_access_type` ("Type of authentication used.") and `token_scopes`. Covered: personal access tokens, OAuth tokens, GitHub Apps "as an app installation or on behalf of a user", deploy keys and SSH keys (the last two in public preview). [S46]

Searching by token: compute `echo -n TOKEN | openssl dgst -sha256 -binary | base64`, then search the audit log for `hashed_token:"VALUE"`, or call `https://api.github.com/orgs/{org}/audit-log` with `phrase=hashed_token:"ESCAPED_HASH"`. "Searches on GitHub and via the REST API do not return Git events"; export to see those. [S46] This means the broker can log the SHA-256 of every token it mints and later tie audit events back to a session.

**Plan limits.**

- The fields page states no plan requirement in its text. [S46] But: "Organizations that use GitHub Enterprise Cloud can interact with the audit log using the GraphQL API and REST API." [S44] So the web-UI search by `hashed_token` on non-Enterprise plans is **not confirmed**; the API route needs Enterprise Cloud.
- Git events (`git.clone`, `git.fetch`, `git.push`) are not in the web interface; they come via REST API, streaming or export, with 7-day retention. [S45]
- **API request events** (`api.request`: "An API request was made to an endpoint for the enterprise, or an enterprise owned resource.") exist only in the Enterprise audit log, only when "Enable API Request Events" is switched on, and only via **audit log streaming**. Even then, "Not all API requests are included in the audit log stream after this feature is enabled." Streaming destinations: Amazon S3, Azure Blob Storage, Azure Event Hubs, Datadog, Google Cloud Storage, Splunk. [S47][S48]
- Consequence for a non-Enterprise org: GitHub will not give you a per-request record of what a read-only token read. The broker's own log of what it minted, for whom, and with which scope is the audit trail.

**User security log.** "The security log lists all actions performed within the last 90 days." Settings, "Archives", "Security log". Categories include `oauth_access`, `oauth_authorization`, `personal_access_token` ("Contains activities related to fine-grained personal access tokens."), `public_key`. [S49]

**PAT "last used" display:** **not confirmed** on the pages read.

---

## 6. CLI and MCP server an agent would use

### `gh` CLI

Environment variables (from `gh help environment`): [S19]

- `GH_TOKEN`, `GITHUB_TOKEN` "(in order of precedence)": "an authentication token that will be used when a command targets `github.com`, a subdomain of `ghe.com`, or `github.localhost`." "Setting this avoids being prompted to authenticate and takes precedence over previously stored credentials."
- `GH_ENTERPRISE_TOKEN`, `GITHUB_ENTERPRISE_TOKEN` "(in order of precedence)": for "a GitHub Enterprise Server host".
- `GH_HOST`: hostname when it "cannot be inferred from the context of a local Git repository."
- `GH_REPO`: "the GitHub repository in the `[HOST/]OWNER/REPO` format for commands that otherwise operate on a local repository."
- `GH_CONFIG_DIR`: where gh stores config; point it at a per-session directory so sessions never share stored credentials.
- `GH_PROMPT_DISABLED`: "set to any value to disable interactive prompting in the terminal."

So the broker injects the session token as `GH_TOKEN` and never runs `gh auth login`. Because the env var "takes precedence over previously stored credentials", a human's logged-in `gh` on the same machine is not used while `GH_TOKEN` is set; it *is* used the moment the variable is absent, so also set `GH_CONFIG_DIR` to an empty per-session directory. `gh auth login --with-token` expects a classic PAT with "repo", "read:org", "gist"; for anything else the manual recommends the env var. [S20]

### Git over HTTPS

- Installation token: `git clone https://x-access-token:TOKEN@github.com/owner/repo.git`, with "the installation access token as the HTTP password." Needs the Contents permission. [S3] Putting the token in the remote URL writes it to `.git/config`; prefer a credential helper.
- `gh auth setup-git` "configures `git` to use GitHub CLI as a credential helper" for all authenticated hosts, or one host with `--hostname` (add `--force` for a host gh does not know). [S50] With `GH_TOKEN` set, this keeps the token out of the repo config. Whether `gh auth setup-git` succeeds when the only authentication is the `GH_TOKEN` env var: **not confirmed** (the manual says it fails "if none exist" without saying whether env tokens count).
- GitHub's general advice: "we recommend you use GitHub CLI or Git Credential Manager (GCM) to remember your credentials". [S51]
- `GIT_ASKPASS`: a Git feature, not described in the GitHub docs read; **not confirmed** from vendor docs.
- A one-hour token means long-lived clones need the helper to fetch a fresh token from the broker; a token baked into a URL goes stale ("Installation access tokens expire after 1 hour, and so need to be re-generated, typically on-demand using code." [S11]).

### Official GitHub MCP server (`github/github-mcp-server`)

**Remote:** `https://api.githubcopilot.com/mcp/`. "The remote GitHub MCP server uses one-click OAuth authentication by default"; "you can also manually configure it to use a personal access token (PAT)" sent as `"Authorization": "Bearer ..."`. "If you use a PAT, the MCP server will have access to the scopes granted by the PAT". [S23][S52]

**Local:** Docker image `ghcr.io/github/github-mcp-server`, or the `github-mcp-server stdio` binary. [S52]

```
docker run -i --rm \
  -e GITHUB_PERSONAL_ACCESS_TOKEN=<your-token> \
  ghcr.io/github/github-mcp-server
```

`GITHUB_PERSONAL_ACCESS_TOKEN` "takes precedence over OAuth." [S52]

**Configuration switches** [S22][S53]

| Option | Local flag / env var | Remote header (or URL path) |
|---|---|---|
| Read-only | `--read-only` / `GITHUB_READ_ONLY` (Docker: `-e GITHUB_READ_ONLY=1`) | `X-MCP-Readonly` (or `/readonly` suffix) |
| Toolsets | `--toolsets` / `GITHUB_TOOLSETS` | `X-MCP-Toolsets` (or `/x/{toolset}`, single toolset only) |
| Individual tools | `--tools` / `GITHUB_TOOLS` | `X-MCP-Tools` |
| Excluded tools | `--exclude-tools` / `GITHUB_EXCLUDE_TOOLS` | `X-MCP-Exclude-Tools` |
| Lockdown | `--lockdown-mode` / `GITHUB_LOCKDOWN_MODE` | `X-MCP-Lockdown` |
| Enterprise host | `--gh-host` / `GITHUB_HOST` | n/a (GHES has no remote hosting) |

Read-only mode: "When active, this mode will disable all tools that are not read-only even if they were requested"; it is a "strict security filter that takes precedence over any other configuration." [S22] Default toolsets: `context`, `repos`, `issues`, `pull_requests`, `users`; `all` enables everything. [S52] Lockdown is described as "a best-effort content filter, not a security boundary." [S53]

**Read-only mode is a tool filter in the server, not a property of the credential.** Give a read-only session both: `GITHUB_READ_ONLY=1` *and* a read-only token. The token is the enforcement; the flag just stops the model seeing tools that would fail.

**Does it accept a GitHub App installation token?**

- *Documented:* the local stdio server has a **GitHub App mode** in which it holds the private key itself: it "signs a short-lived JWT with the app's private key, exchanges it for an installation access token" and refreshes it. Settings: `--app-id` / `GITHUB_APP_ID`, `--app-installation-id` / `GITHUB_APP_INSTALLATION_ID`, `--app-private-key-path` / `GITHUB_APP_PRIVATE_KEY_PATH`, or `GITHUB_APP_PRIVATE_KEY`. It "is not available for the `http` command." The doc itself warns: "The private key can mint tokens for every repository and permission granted to the installation." [S18] **This mode puts the App key inside the agent's process, and the doc shows no way to narrow repos or permissions, so it defeats the broker design. Do not use it for agent sessions.**
- *Not confirmed:* passing a broker-minted `ghs_` token in `GITHUB_PERSONAL_ACCESS_TOKEN`, or as the Bearer token to the remote server. No page read says this is supported. The nearest statement is in the server configuration doc: classic PATs (`ghp_`) get tools "filtered at startup based on token scopes", and for "Other tokens: No filtering—all tools shown, API enforces permissions." [S22] That implies non-classic tokens are passed through to the API, but installation tokens are not named. Test it before depending on it; some user-centred tools (anything that needs "the authenticated user") would be expected to fail with an installation identity, which is also **not confirmed**.

---

## Sources

All read 2026-12-12.

- [S1] https://docs.github.com/en/rest/apps/apps
- [S2] https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app
- [S3] https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-as-a-github-app-installation
- [S4] https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app
- [S5] https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/managing-private-keys-for-github-apps
- [S6] https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-authentication-to-github
- [S7] https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens
- [S8] https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- [S9] https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization
- [S10] https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
- [S11] https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys
- [S12] https://docs.github.com/en/actions/concepts/security/github_token
- [S13] https://docs.github.com/en/actions/concepts/security/openid-connect
- [S14] https://docs.github.com/en/actions/reference/security/oidc
- [S15] https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app
- [S16] https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps
- [S17] https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api
- [S18] https://github.com/github/github-mcp-server/blob/main/docs/github-app-auth.md
- [S19] https://cli.github.com/manual/gh_help_environment
- [S20] https://cli.github.com/manual/gh_auth_login
- [S21] https://docs.github.com/en/graphql/guides/forming-calls-with-graphql
- [S22] https://github.com/github/github-mcp-server/blob/main/docs/server-configuration.md
- [S23] https://docs.github.com/en/copilot/how-tos/provide-context/use-mcp/set-up-the-github-mcp-server
- [S24] https://docs.github.com/en/packages/learn-github-packages/about-permissions-for-github-packages
- [S25] https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app
- [S26] https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps
- [S27] https://docs.github.com/en/apps/using-github-apps/installing-your-own-github-app
- [S28] https://docs.github.com/en/rest/apps/installations
- [S29] https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api
- [S30] https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens
- [S31] https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps
- [S32] https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets
- [S33] https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
- [S34] https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository
- [S35] https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
- [S36] https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
- [S37] https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/best-practices-for-creating-a-github-app
- [S38] https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest
- [S39] https://docs.github.com/en/rest/orgs/personal-access-tokens
- [S40] https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps
- [S41] https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/reviewing-and-revoking-personal-access-tokens-in-your-organization
- [S42] https://docs.github.com/en/rest/credentials/revoke
- [S43] https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation
- [S44] https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/reviewing-the-audit-log-for-your-organization
- [S45] https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/audit-log-events-for-your-organization
- [S46] https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/identifying-audit-log-events-performed-by-an-access-token
- [S47] https://docs.github.com/en/enterprise-cloud@latest/admin/monitoring-activity-in-your-enterprise/reviewing-audit-logs-for-your-enterprise/streaming-the-audit-log-for-your-enterprise
- [S48] https://docs.github.com/en/enterprise-cloud@latest/admin/monitoring-activity-in-your-enterprise/reviewing-audit-logs-for-your-enterprise/audit-log-events-for-your-enterprise
- [S49] https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/reviewing-your-security-log
- [S50] https://cli.github.com/manual/gh_auth_setup-git
- [S51] https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git
- [S52] https://github.com/github/github-mcp-server/blob/main/README.md
- [S53] https://github.com/github/github-mcp-server/blob/main/docs/remote-server.md

### Reading caveats

- Pages were read through a fetch tool that summarises and caps verbatim quotes at about 125 characters, so three items in the fine-grained PAT limitations list are truncated mid-sentence (marked above). Re-read [S8] directly before quoting that list anywhere formal.
- [S45] and [S48] are very long; the last ~58,000 characters of [S45] and most of [S48] were not read. Absence of an event in this document is not proof it does not exist.
- Step 2 of "generate the private key" paraphrases the UI; the button label returned by the fetch was "New key" in one phrasing and "Generate a private key" is the label from older docs. Trust what the UI shows.
