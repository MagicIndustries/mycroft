# Secrets backends: Infisical and Vaultwarden/Bitwarden

Research for the secrets-provider seam. Every claim below was read from the cited page on **2026-12-12**. "Not confirmed" means the official source did not say, or said something inconsistent.

Versions seen on 2026-12-12:

| Thing | Version | Source |
|---|---|---|
| `@infisical/sdk` (npm) | 5.3.1, published 2026-11-13, Node >= 20, ISC | https://registry.npmjs.org/@infisical/sdk |
| Infisical server | v0.167.26, released 2026-12-11 | https://api.github.com/repos/Infisical/infisical/releases/latest |
| Vaultwarden | 1.37.5, released 2026-11-01 | https://api.github.com/repos/dani-garcia/vaultwarden/releases/latest |
| `@bitwarden/cli` (npm, the `bw` binary) | 2026.11.2, published 2026-12-11 | https://registry.npmjs.org/@bitwarden/cli |
| `@bitwarden/sdk-napi` (Secrets Manager Node bindings) | 1.0.0, published 2024-09-30, described as beta | https://registry.npmjs.org/@bitwarden/sdk-napi |

## Summary

- **Infisical fits the seam directly.** A machine identity logs in with a client id and secret, and the Node SDK has one call each for get, create, update, delete and list.
- **Vaultwarden does not implement Bitwarden Secrets Manager or machine accounts, and its maintainers say it will not.** The only workable unattended route is the `bw` CLI (or `bw serve`) logged in as a dedicated user, which needs that user's master password on the server.
- **Recommended interface:** five methods (`create`, `read`, `update`, `delete`, `check`) over an adapter-minted opaque reference, plus advertised optional capabilities. Details in the last section.

---

## 1. Infisical (self-hosted)

### 1.1 Unattended authentication

Infisical calls a non-human principal a *machine identity*. Universal Auth is the platform-agnostic method: a **Client ID** and **Client Secret** are exchanged for a short-lived access token.
Source: https://infisical.com/docs/documentation/platform/identities/universal-auth

| Item | Detail |
|---|---|
| Login | `POST /api/v1/auth/universal-auth/login`, JSON body `clientId`, `clientSecret`, optional `organizationSlug` |
| Login response | `accessToken`, `expiresIn`, `accessTokenMaxTTL`, `tokenType: "Bearer"` |
| Renew | `POST /api/v1/auth/universal-auth/renew` with the access token |
| Access Token TTL | "default is 30 days" in the configuration list. The same page's login note says "the default TTL is `7200` seconds". **The two statements conflict; read `expiresIn` from the login response rather than assuming either.** |
| Access Token Max TTL | "default is 30 days"; the total time a token can be renewed for, counted from first issue |
| Access Token Period | Optional, default `0`. If set, the token is renewable indefinitely for that period and TTL / Max TTL are ignored |
| Max number of uses | Default `0` (unlimited) for both the access token and the client secret |
| Client Secret TTL | Default `0` (never expires) |
| Trusted IPs | Restricting the client secret or access token to IP ranges is a paid feature (enterprise licence when self-hosted) |

Sources: https://infisical.com/docs/documentation/platform/identities/universal-auth and https://infisical.com/docs/api-reference/endpoints/universal-auth/login

The Node SDK **does not renew the token by itself**. The docs say: "The SDK doesn't renew the access token on its own." The adapter has to call `client.auth().universalAuth.renew()` before `expiresIn` elapses, and log in again once Max TTL is reached.
Source: https://infisical.com/docs/sdks/languages/node/client

Other machine-identity methods exist (the SDK page documents AWS IAM auth and a raw access token); Universal Auth is the one that works anywhere.

### 1.2 How a secret is addressed

A secret is identified by four parts: **`projectId`** + **`environment`** (the slug, such as `dev`) + **`secretPath`** (a folder, default `/`) + **`secretName`**. There is also a `type` of `shared` (default) or `personal`.
Source: https://infisical.com/docs/api-reference/endpoints/secrets/read

A secret also has an `id` (UUID) in responses, but the documented read, update and delete calls address it by name, not by id. The name can be changed (`newSecretName`), so a reference built from the name breaks if someone renames the secret in the Infisical UI.

### 1.3 Node SDK calls

Package `@infisical/sdk` 5.3.1. Sources: the pages under https://infisical.com/docs/sdks/languages/node/ (`client`, `secrets/get-secret`, `secrets/create-secret`, `secrets/update-secret`, `secrets/delete-secret`, `secrets/list-secrets`).

```typescript
import { InfisicalSDK } from "@infisical/sdk";

const client = new InfisicalSDK({ siteUrl: "<your-instance-url>" });
await client.auth().universalAuth.login({ clientId, clientSecret });
await client.auth().universalAuth.renew();   // the SDK never does this itself

// get — returns the Secret (secretKey, secretValue, version, id, ...)
await client.secrets().getSecret({ projectId, environment, secretName, secretPath, version });

// create — returns { secret }
await client.secrets().createSecret(secretName, { projectId, environment, secretPath, secretValue, secretComment });

// update — returns { secret }; fields not passed are left alone
await client.secrets().updateSecret(secretName, { projectId, environment, secretPath, secretValue, newSecretName });

// delete — returns { secret } with the values it had
await client.secrets().deleteSecret(secretName, { projectId, environment, secretPath });

// list — returns { secrets, imports }
await client.secrets().listSecrets({ projectId, environment, secretPath, recursive, viewSecretValue });
```

Two behaviours the adapter must handle:

- **Approval policies turn a write into a change request.** For create, update and delete, if the folder has an approval policy, "Infisical opens a change request instead" and returns it in `approval`; `secret` is then `undefined`, and "The TypeScript types of the SDK don't include `approval`." A write can therefore succeed at the HTTP level without the value being stored.
- **Secret references are expanded by default** (`expandSecretReferences: true`). A stored value containing `${...}` comes back altered unless the adapter passes `false`.

### 1.4 REST endpoints

The current API is **v4**; the v3 secrets endpoints are listed as deprecated. All take a bearer access token.

| Operation | Endpoint | Addressing |
|---|---|---|
| List | `GET /api/v4/secrets` | query: `projectId`, `environment`, `secretPath`, `recursive`, `viewSecretValue`, `expandSecretReferences`, `includeImports`, `tagSlugs`, `metadataFilter` |
| Get | `GET /api/v4/secrets/{secretName}` | query: `projectId` (required), `environment`, `secretPath` (default `/`), `version`, `type`, `viewSecretValue`, `expandSecretReferences`, `includeImports` |
| Create | `POST /api/v4/secrets/{secretName}` | JSON body: `projectId`, `environment`, `secretPath`, `secretValue`, `secretComment`, `secretMetadata` |
| Update | `PATCH /api/v4/secrets/{secretName}` | JSON body, same addressing |
| Delete | `DELETE /api/v4/secrets/{secretName}` | JSON body, same addressing |
| Bulk | `POST` / `PATCH` / `DELETE /api/v4/secrets/batch` | |

Sources: https://infisical.com/docs/api-reference/endpoints/secrets/read (and `/list`, `/create`, `/update`, `/delete` beside it); deprecation notes in https://infisical.com/docs/_llms/reference/api/secrets-management.txt. OpenAPI spec: https://app.infisical.com/api/docs/json

### 1.5 Features and licensing

The docs mark paid features page by page. The pricing page describes Cloud plans and says only that "The core platform is MIT licensed and free to self-host"; it does not give a self-hosted feature matrix. Where the two disagree, that is noted.

| Feature | What exists | Licence on self-hosted |
|---|---|---|
| Versioning | Every change to a secret is kept; read an old one with the `version` parameter | Docs page carries no paid notice. The Cloud pricing page lists secret versioning as absent from Free. **Not confirmed for free self-hosted.** |
| Point-in-time recovery (roll back a whole environment) | Yes | **Paid** — enterprise licence |
| Per-environment values | Built in: environment is part of the address | Free |
| Access policy on a path | Built-in roles (Admin, Member, Viewer, No Access) are "available on all plans, including free self-hosted". Granting a role on a single folder is folder-level access control. | Built-in roles free. **Folder-level access controls paid. Custom roles paid** (Enterprise plan). |
| Additional privileges / temporary access | Scoped, optionally time-bound privileges on top of a role | Docs pages carry no paid notice. Cloud pricing lists temporary access under Advanced. **Not confirmed for self-hosted.** |
| Audit log | Records actions in Infisical | **Paid** — "contact sales to purchase an Enterprise license". Streaming audit logs out is also paid. |
| Secret rotation | Scheduled rotation for databases and other providers | Docs overview carries no paid notice. Cloud pricing: not in Free, "public databases only" in Pro. **Not confirmed for self-hosted.** |
| Dynamic (short-lived) secrets | Leased credentials for PostgreSQL, MySQL, MSSQL, MongoDB Atlas and others; the SDK has create/renew/delete lease calls | **Paid** — "contact sales to purchase an Advanced license" |
| Webhooks on change | Per project, under Project Settings > Webhooks. Event `secrets.modified` fires on create, update or delete in the configured scope. Signed with `x-infisical-signature: t=<timestamp>;<signature>` (SHA256 with a shared key) | Docs page carries no paid notice |
| Approval workflows | Change requests for a folder | **Paid** — Enterprise |
| IP allowlisting of machine identities | Yes | **Paid** |

A licence is activated by setting `LICENSE_KEY` on the instance and restarting. If it expires, "Infisical keeps running, but Enterprise features stay off".

Sources: https://infisical.com/docs/documentation/platform/secret-versioning, https://infisical.com/docs/documentation/platform/pit-recovery, https://infisical.com/docs/documentation/platform/access-controls/role-based-access-controls, https://infisical.com/docs/documentation/platform/access-controls/folder-rbac, https://infisical.com/docs/documentation/platform/access-controls/additional-privileges, https://infisical.com/docs/documentation/platform/audit-logs, https://infisical.com/docs/documentation/platform/audit-log-streams/audit-log-streams, https://infisical.com/docs/documentation/platform/secret-rotation/overview, https://infisical.com/docs/documentation/platform/dynamic-secrets/overview, https://infisical.com/docs/documentation/platform/webhooks, https://infisical.com/docs/documentation/platform/pr-workflows, https://infisical.com/docs/self-hosting/ee, https://infisical.com/pricing

**Design consequence:** on a free self-hosted instance the app cannot rely on Infisical for the usage log or for per-path policy. The app's own metadata and usage log remain the source of truth, which matches the planned design.

### 1.6 `infisical run` — child-process injection

Infisical can inject secrets into a child process as environment variables. The command is now documented as:

```bash
infisical secrets-manager run --projectId=<project-id> --env=prod --path=/backend -- node server.js
```

The CLI reference lists the old `#run` anchor as moved to `#secrets-manager-run`. Whether the bare `infisical run` still works as an alias is **not confirmed**.

Documented behaviour:

- Fetches the secrets of one project, environment and one or more `--path` folders, and "starts your command with them set".
- With a machine identity it needs `--projectId` and a token from `--token`, `INFISICAL_UNIVERSAL_AUTH_ACCESS_TOKEN` or `INFISICAL_TOKEN`.
- `--watch` restarts the command when secrets change and is "Intended for local development".
- The separate `infisical agent` daemon authenticates as a machine identity and renders secrets into files.

Source: https://infisical.com/docs/cli/reference-agents (section `secrets-manager run`)

**Is it a better delivery path? No, not for secrets the app manages.** Reasoning (mine, not the docs'):

- The values are fixed when the process starts. A secret created or changed afterwards is invisible until a restart.
- Every injected value is visible to the whole process and to anything it spawns, so the app's "who may use it" rule cannot be enforced.
- No per-use record reaches the app's usage log.
- The built-in store and Vaultwarden have no equivalent, so it cannot sit behind the common seam.

It is a good fit for the server's **own bootstrap secrets**: the database URL, the built-in store's master key, and the Infisical client id and secret themselves.

---

## 2. Vaultwarden / Bitwarden

### 2.1 Does Vaultwarden support Secrets Manager and machine accounts? No

- The Vaultwarden README lists what is implemented: personal vault, Send, attachments, personal API key, organizations (collections, password sharing, member roles, groups, event logs, admin password reset, Directory Connector, policies), two-factor methods, emergency access. Secrets Manager is not in the list.
  Source: https://raw.githubusercontent.com/dani-garcia/vaultwarden/main/README.md
- Maintainer statement, 2025-01-28: "Vaultwarden does not support the secrets manager since this is a Bitwarden Licensed feature", and it "probably never will". On RBAC: "is not something we can support, like machine accounts for example."
  Source: https://github.com/dani-garcia/vaultwarden/discussions/5483
- Maintainer statements, 2026-07-23: "It's not on the roadmap and probably never will be due to licensing issues." and "From my point of view this would not get implemented into Vaultwarden."
  Source: https://github.com/dani-garcia/vaultwarden/discussions/7457
- The same 2025 thread suggests the route that does work: "maybe there is a way to use the Bitwarden CLI `serve` feature".

So the `bws` CLI, the Secrets Manager SDK and machine-account access tokens **cannot be pointed at Vaultwarden**.

### 2.2 The realistic options against Vaultwarden

All three options below use the ordinary password vault: a "secret" is a vault item (a login or a secure note), usually in an organization collection.

#### Option A — `bw` CLI with a personal API key plus master-password unlock

```bash
bw config server https://vault.example.internal
BW_CLIENTID=user.xxx BW_CLIENTSECRET=yyy bw login --apikey
export BW_SESSION="$(bw unlock --passwordenv BW_PASSWORD --raw)"

bw get item <id>
bw get template item | jq '...' | bw encode | bw create item
bw get item <id> | jq '...' | bw encode | bw edit item <id>
bw delete item <id> --permanent
bw list items --organizationid <org> --search <term>
bw sync
```

Source: https://bitwarden.com/help/cli/ (the `--raw` flag on `unlock` is **not confirmed** from the page read; the page shows unlock printing an `export BW_SESSION=...` line)

Facts from the docs:

- The API key logs the user in but **does not decrypt the vault**: "Your API key is **not a substitute for your master password.**" `unlock` is still required.
- The key is found at Settings > Security > Keys > View API key. `client_id` has the form `user.clientId`; "Rotate API Key" replaces the `client_secret` and ends sessions using the old one. Source: https://bitwarden.com/help/personal-api-key/
- `unlock` accepts `--passwordenv <VAR>` or `--passwordfile <path>`.
- Session keys "are valid until invalidated using `bw lock` or `bw logout`".
- `edit` "will perform a **replace** operation on the object".
- `delete` moves the item to Trash for 30 days unless `--permanent` is passed.
- `get` "can **only return one result**"; a search term matching several items is an error, so always address by item id.
- `sync` "only performs a pull from the server"; changes made elsewhere are not seen until it runs.

Drawbacks for an unattended server:

- **The master password of a real user account must be stored on the server** (environment variable or file). Anyone who gets it and the API key can decrypt everything that user can see.
- Each call spawns a Node CLI process; expect it to be slow and to need serialising. (Latency is **not measured** here.)
- The CLI keeps a local encrypted cache, so the adapter must run `bw sync` to see outside changes.
- There is no machine identity. The stand-in is a **dedicated user** that is a member of one organization with access to only the collection(s) the app owns. That scoping is a convention the operator sets up, not something the adapter can verify beyond listing what it can see.
- Whether a Vaultwarden release is compatible with the current `bw` release is not guaranteed by either project; the README says only that Vaultwarden is "compatible with official Bitwarden clients". Pin the CLI version.

#### Option B — `bw serve` (the Vault Management API)

`bw serve` "starts a local express web server" exposing the CLI's actions over HTTP. Default port **8087**, hostname **localhost**. Flags: `--port`, `--hostname`, `--disable-origin-protection`.
Source: https://bitwarden.com/help/cli/

Endpoints, from the spec embedded in https://bitwarden.com/help/vault-management-api/:

| Operation | Endpoint |
|---|---|
| Unlock | `POST /unlock` with `{"password": "<master password>"}` |
| Lock | `POST /lock` |
| Status | `GET /status` |
| Sync | `POST /sync` |
| List | `GET /list/object/items` |
| Get | `GET /object/item/{id}` (also `/object/password/{id}`, `/object/notes/{id}`, `/object/username/{id}`) |
| Create | `POST /object/item` |
| Update | `PUT /object/item/{id}` |
| Delete | `DELETE /object/item/{id}` |
| Restore | `POST /restore/item/{id}` |

Drawbacks:

- Same master-password requirement as option A: the adapter must post it to `/unlock`.
- **The published spec declares no authentication scheme for the local API.** The only protection described is that requests carrying an `Origin` header are blocked by default, and that `--hostname all` "will allow any machine on the network to make API requests". Any process on the host that can reach the port can read every item. Bind it to localhost or a Unix-private network namespace and treat the host as the trust boundary.
- It is a second long-running process to supervise, and it must be re-unlocked after every restart.
- It is faster than option A because the process stays up. (**Not measured.**)

#### Option C — the organization (Public) API

Not usable for this. The Bitwarden Public API manages members, collections, groups, event logs and policies, and the page states: "This API does not allow for management of individual vault items."
Source: https://bitwarden.com/help/public-api/

Vaultwarden implements it only in part: "This feature is partially added, but only to support the Bitwarden Directory Connector."
Source: https://github.com/dani-garcia/vaultwarden/wiki (Missing features)

### 2.3 If the server were official Bitwarden instead

For comparison only; none of this works on Vaultwarden.

- **Machine accounts** are non-human users granted **Can read** or **Can read, write** on projects. Source: https://bitwarden.com/help/machine-accounts/
- **Access tokens** are created under Machine accounts > Access tokens with a name and an expiry (default "Never"), shown once, and "cannot be retrieved". Revoking blocks new logins at once, but "a machine that has already authenticated may continue to retrieve and decrypt secrets for up to one hour". Used through `BWS_ACCESS_TOKEN` or `--access-token` with the `bws` CLI. Source: https://bitwarden.com/help/access-tokens/
- **SDK:** language wrappers exist for C++, C#, Go, Java, JavaScript, PHP, Python and Ruby. Source: https://bitwarden.com/help/secrets-manager-sdk/ . The Node package on npm is `@bitwarden/sdk-napi` 1.0.0, last published 2024-09-30. The exact method names for get/create/update/delete were **not confirmed** from the docs read.
- **Self-hosting:** "Enterprise organizations can self-host Bitwarden Secrets Manager", and it is "not supported for the Bitwarden unified self-hosted deployment option". Source: https://bitwarden.com/help/manage-your-secrets-org/

### 2.4 Vaultwarden features against the design list

| Feature | Vaultwarden via `bw` |
|---|---|
| Versioning | None for arbitrary values. (Login items keep a password history; using it as versioning is **not confirmed** and not recommended.) |
| Per-environment values | None. Model with one collection or one item per environment. |
| Access policy on a path | Collection membership of the dedicated user only. |
| Audit log | Organization event logs exist in Vaultwarden (README). They record the dedicated user, never the app's end user. |
| Rotation, dynamic secrets | None. |
| Webhook on change | None found. **Not confirmed.** |
| Soft delete | Yes: Trash for 30 days unless `--permanent`. |
| Licence | None needed; all of the above is in the open-source server. |

### 2.5 Verdict on Vaultwarden

Build it as a **second-class adapter**: plain store/fetch/delete of vault items through `bw serve` on localhost (or the CLI if a second daemon is unwanted), logged in as a dedicated single-collection user. Document plainly that it requires a master password at rest on the server and has no machine identity, no versioning and no change notification. Its real value is letting someone reuse a vault they already run, not being a secrets manager.

---

## 3. Recommended adapter interface

### 3.1 The shape

The backends disagree on who names a secret: Infisical addresses by a name the caller picks, Vaultwarden by an id the server assigns. So **the adapter mints the reference on create and the app stores it verbatim.** The app never builds or parses one.

```typescript
/** Opaque to the app. Minted by the adapter on create, stored by the app, passed back unchanged. */
type SecretRef = string;

interface SecretsProviderAdapter {
  readonly id: string;                       // "builtin" | "infisical" | "vaultwarden"
  readonly capabilities: SecretsCapabilities;

  /** Store a new value. `hint` is a stable app-side id the adapter may use to name the entry. */
  create(input: { value: string; hint: string }): Promise<SecretRef>;

  /** Fetch the current value. Throws SecretNotFound if the ref no longer resolves. */
  read(ref: SecretRef): Promise<{ value: string; version?: string }>;

  /** Replace the value. Returns the ref to store from now on (normally the same one). */
  update(ref: SecretRef, value: string): Promise<SecretRef>;

  /** Remove it. Deleting a ref that is already gone succeeds. */
  delete(ref: SecretRef): Promise<void>;

  /** Prove the backend is reachable and the credentials work, without touching any secret. */
  check(): Promise<{ ok: true } | { ok: false; reason: string }>;
}
```

Rules that make both backends fit:

- **Values are strings.** Binary is the app's concern (base64 before the seam). Maximum value size per backend is **not confirmed**; measure before relying on large values.
- **The ref is self-contained.** For Infisical, encode `projectId`, `environment`, `secretPath` and `secretName` into it, so changing the adapter's default project or path later does not orphan old refs. For Vaultwarden it is the item id. For the built-in store it is the row id.
- **The adapter picks the backend name from `hint`**, using an app-generated id rather than the human name. The human name lives only in app metadata and can be renamed freely.
- **`update` returns a ref** so a backend that must re-create an entry can do so.
- **A write that did not land is an error.** The Infisical adapter must throw a distinct `WritePendingApproval` when the response carries `approval` instead of `secret`; otherwise the app records a secret that does not exist.
- **Errors are typed:** `SecretNotFound`, `BackendUnavailable`, `BackendAuthFailed`, `WritePendingApproval`. The app's usage log records the outcome either way.
- **Read the value verbatim.** The Infisical adapter passes `expandSecretReferences: false`.
- **No `list` in the core.** The app already owns the catalogue. Listing is an optional capability used only to find orphans.

### 3.2 Optional capabilities

```typescript
interface SecretsCapabilities {
  list: boolean;                 // can enumerate the entries it owns (orphan detection)
  versions: boolean;             // read(ref, { version }) and list versions
  softDelete: boolean;           // delete is recoverable for a while
  changeNotifications: boolean;  // backend can tell the app a value changed outside it
  externalAudit: boolean;        // backend keeps its own access log
  rotation: boolean;             // backend can rotate the underlying credential
  dynamicLeases: boolean;        // backend can issue short-lived credentials
  pathPolicy: boolean;           // backend enforces its own access rules per path
  writesMayNeedApproval: boolean;
}
```

| Capability | Built-in | Infisical | Vaultwarden |
|---|---|---|---|
| `list` | yes | yes (`listSecrets`) | yes (`/list/object/items`) |
| `versions` | your choice | yes (`version` parameter); free self-hosted **not confirmed** | no |
| `softDelete` | your choice | no (point-in-time recovery is paid) | yes, 30 days in Trash |
| `changeNotifications` | n/a (app is the only writer) | yes, `secrets.modified` webhook | no |
| `externalAudit` | no (the app log is the audit) | only with a paid licence | organization event log, dedicated user only |
| `rotation` | no | yes; licence on self-hosted **not confirmed** | no |
| `dynamicLeases` | no | only with a paid Advanced licence | no |
| `pathPolicy` | no | built-in roles free; folder-level and custom roles paid | collection membership only |
| `writesMayNeedApproval` | no | yes if a paid approval policy is set | no |

Capabilities that depend on a licence should be **detected or configured, not hard-coded**: the Infisical adapter should report `dynamicLeases` and `externalAudit` as false unless the operator turns them on.

### 3.3 Things left out on purpose

- **Rotation and dynamic leases are not part of the core interface.** They are different operations (a lease has its own lifetime and revocation), only one backend has them, and they need a paid licence there. Add a separate `LeasingAdapter` interface later if it is wanted.
- **Environment injection (`infisical secrets-manager run`) is not a capability of the seam.** Use it, if at all, to start the server with its own bootstrap secrets.
