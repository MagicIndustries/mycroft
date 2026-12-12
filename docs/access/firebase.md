# Firebase: credentials and least-privilege access for a broker

All facts below were read from vendor documentation on **2026-12-12**. Source tags like `[S7]` point to the numbered list in "Sources" at the end. Text in double quotes is quoted from the page. Pages were read through a fetch tool that summarises; quotes are short and were requested verbatim, but check the page before relying on exact wording. "Not confirmed" means the docs I read were silent or the page could not be read; it does not mean "no".

Short version:

- Firebase access control is Google Cloud IAM. Roles are granted to a principal on the **project**. There is a real read-only tier (`roles/firebase.viewer` and narrower viewer roles), but "read-only" includes reading production data.
- Short-lived credentials exist: a broker can mint a 1-hour access token for a service account by impersonation, with no key file stored anywhere.
- A human must create the service accounts, grant the roles, and grant the broker's identity the right to impersonate them.

---

## 1. What kinds of credential exist

| Credential | What it is | Works with | Lifetime |
|---|---|---|---|
| Human Google account | Interactive browser login | Firebase CLI (`firebase login`), gcloud, Firebase MCP server, consoles | Until logout |
| `firebase login:ci` refresh token / `FIREBASE_TOKEN` | Refresh token for a human account | Firebase CLI, fastlane plugin (`firebase_cli_token`) | Until revoked. **Deprecated.** |
| Service account JSON key | Private key file for a service account | Anything using Application Default Credentials (ADC) through `GOOGLE_APPLICATION_CREDENTIALS`: Firebase CLI, Admin SDK, fastlane plugin, gcloud | Never expires by default |
| Admin SDK service account (`firebase-adminsdk-…`) | A service account Firebase creates for you | Admin SDK; any tool, if you make a key for it | Same as any service account |
| Short-lived access token by impersonation | OAuth 2.0 access token minted for a service account | gcloud; Google REST APIs. Firebase CLI: not confirmed | 1 hour default, 12 hours max with org policy |
| Workload identity federation | External identity (AWS, OIDC, etc.) exchanged for a short-lived Google token | ADC-based tools through a credential configuration file | Short-lived; exact duration not stated |
| Firebase API key | Project/app identifier | Client SDKs | Not a secret (see below) |
| `google-services.json` / `GoogleService-Info.plist` | App config file | Client apps | Not a secret (see below) |

### Human Google account

- `firebase login`: "Log into Firebase using your Google account". "This command connects your local machine to Firebase and grants you access to your Firebase projects." It needs a browser; `--no-localhost` is for remote machines. `firebase login:add`, `login:list`, `login:use EMAIL_ADDRESS` manage several accounts. `firebase logout` signs out. [S6]
- gcloud uses its own login. `core/account` is the "Account gcloud should use for authentication." [S21]
- The human's access is whatever IAM roles that account holds on the project. Nothing narrows it per session.

### `firebase login:ci` and `FIREBASE_TOKEN` (deprecated)

- The CLI reference marks `login:ci` "Deprecated. Instead, use Application Default Credentials with a Google Cloud service account (`GOOGLE_APPLICATION_CREDENTIALS`)." [S6]
- On `FIREBASE_TOKEN`: "Alternatively, you can authenticate using `FIREBASE_TOKEN`. This is less secure than Application Default Credentials and is no longer recommended." [S6]
- How it works: `firebase login:ci` will "Print a new refresh token. The current CLI session will not be affected." Then either "Store the token as the environment variable `FIREBASE_TOKEN`" or "Run all `firebase` commands with the `--token TOKEN` flag". Precedence: "flag, environment variable, desired Firebase project." [S6]
- The token still works per the docs read today, but it carries the full access of the human who created it and does not expire by itself. A broker should not issue it.

### Service account JSON keys (`GOOGLE_APPLICATION_CREDENTIALS`)

- Firebase CLI: "We recommend that you authenticate using Application Default Credentials when using the CLI with CI systems." "The Firebase CLI will detect and use Application Default Credentials if they're set." [S6]
- ADC looks in this order: "`GOOGLE_APPLICATION_CREDENTIALS` environment variable", then "A credential file created by using the `gcloud auth application-default login` command" (`$HOME/.config/gcloud/application_default_credentials.json` on Linux/macOS), then "The attached service account, returned by the metadata server". [S19]
- `GOOGLE_APPLICATION_CREDENTIALS` can point to three kinds of file: a Workforce Identity Federation credential configuration, a Workload Identity Federation credential configuration, or a service account key. [S19]
- "By default, service account keys never expire." A service account can have up to 10 keys. [S13]
- Google's own position: "Service account keys create a security risk and are not recommended." "Unlike the other credential file types, compromised service account keys can be used by a bad actor without any additional information." [S19] "it's best to consider the use of service account keys as an exception rather than the norm." [S25]
- Organizations created on or after May 3, 2024 have key creation blocked by default (`iam.disableServiceAccountKeyCreation`). [S13][S16]

### The Admin SDK service account (`firebase-adminsdk-…`)

- Name: `firebase-adminsdk-random5char@PROJECT_ID.iam.gserviceaccount.com`. Purpose: "To provide credentials for the Firebase Admin SDK". "Added at the time of creating a Firebase project / adding Firebase services to an existing Google Cloud project". [S8]
- A key for it is generated in the Firebase console: Settings > Service accounts > "Generate New Private Key", then "Generate Key". [S7]
- **Default role: not confirmed.** Neither the Admin SDK setup page [S7] nor the Firebase service accounts overview [S8] names the role this account holds. The IAM role reference does list a role titled "Firebase Admin SDK Administrator Service Agent" (`roles/firebase.sdkAdminServiceAgent`), described as "Read and write access to Firebase products available in the Admin SDK" [S9], and its name strongly suggests it is the one. Check on the real project with `gcloud projects get-iam-policy PROJECT_ID`.
- Whatever the binding, treat this account as write-level across the data products (Firestore, Auth, Realtime Database, Storage, messaging). Never hand its key to an agent.

### Short-lived access tokens by impersonation

- "Impersonating a service account lets an authenticated principal access whatever the service account can access." [S11]
- Required: "To impersonate a service account, you need the `iam.serviceAccounts.getAccessToken` permission", which is in "the Service Account Token Creator role (`roles/iam.serviceAccountTokenCreator`)". [S11]
- API: "The Service Account Credentials API's `serviceAccounts.generateAccessToken` method generates an OAuth 2.0 access token for a service account." [S10]
- gcloud: `gcloud auth print-access-token --impersonate-service-account=PRIV_SA` [S10]. Per command: "the `--impersonate-service-account` flag". As a default: `gcloud config set auth/impersonate_service_account SERVICE_ACCT_EMAIL`. For ADC: `gcloud auth application-default login --impersonate-service-account SERVICE_ACCT_EMAIL`. [S12]
- Lifetime: "By default, the maximum token lifetime is 1 hour (3,600 seconds)." It can be extended "to 12 hours (43,200 seconds)" by listing the service account in an org policy with `constraints/iam.allowServiceAccountCredentialLifetimeExtension`. [S10][S16]
- `gcloud auth print-access-token --lifetime=LIFETIME`: "you can use this flag to reduce the lifetime or extend it up to 43200 seconds (12 hours)"; "this flag is for service account impersonation only". [S22] (The org policy page says the gcloud CLI does not support setting a lifetime [S16]; the two pages disagree. The gcloud reference is the more specific one.)
- Why prefer it: "Using service account impersonation lets you avoid using" service account keys, "which create additional security risk". [S11]
- Impersonated ADC files work with client libraries in C#, Go, Java, Node.js and Python, but are "not supported by all of the authentication libraries." [S12] Whether the Firebase CLI accepts an impersonated ADC file, or a bare access token: **not confirmed** (the CLI docs do not say).
- Revoking one issued access token before it expires: **not confirmed.** The key-disable page says that to revoke short-lived credentials you must disable or delete the service account itself. [S15]

### Workload identity federation

- "Workload Identity Federation lets you grant on-premises or multicloud workloads access to Google Cloud resources by using federated identities instead of service account keys." It "eliminates the maintenance and security burden associated with service account keys." [S18]
- Providers named: AWS, Microsoft Entra ID, GitHub, GitLab, Kubernetes clusters, Okta, AD FS, Terraform, X.509 client certificates, and any IdP supporting OIDC or SAML 2.0. [S18]
- Mechanism: "You provide a credential from your IdP to the Security Token Service, which verifies the identity on the credential, and then returns a federated token in exchange." Access is then either direct on resources (recommended by the page) or through a service account, which needs `roles/iam.workloadIdentityUser`. [S18]
- It is used through ADC by pointing `GOOGLE_APPLICATION_CREDENTIALS` at a credential configuration file. [S19]
- Token duration: not stated on the page ("short-lived OAuth 2.0 access token"). [S18]
- This only helps if the broker runs somewhere with its own identity provider. On a laptop or home server with no IdP, impersonation from a human or broker account is the practical route.

### Firebase API keys: are they secrets? No.

- "API keys for Firebase services are OK to include in code or checked-in config files." They "do not need to be treated as secrets, and it's safe to include them in your code or configuration files." [S4]
- "API keys for Firebase services only identify your Firebase project and app to those services." They "are not used to control access to backend resources". "None of the Firebase-related APIs use an API key as authorization for calling the API." [S4]
- "Authorization is handled through Google Cloud IAM permissions, Firebase Security Rules, and Firebase App Check." "protection of covered APIs is by Firebase App Check --- not by keeping your Firebase API key secret." "Don't rely only on restricting and/or obscuring your API keys." [S4]
- Restrictions: "All Firebase-provisioned API keys are automatically restricted to" Firebase-related APIs. "For all API keys in your project, it's critical that you apply appropriate API restrictions". "Use your Firebase-provisioned API keys only for Firebase-related APIs." [S4]

Exceptions the docs name, which **are** secrets:

- Keys for non-Firebase APIs: "If your app uses any other APIs (for example, the Places API for Maps or the Gemini Developer API), use a separate API key and restrict it to the applicable API." "This is critically important if the API is for a billable Google Cloud service." The Gemini Developer API key "should never be included in your code or configuration files. It must be protected from public exposure." [S4]
- FCM server keys: "FCM server keys (used by the legacy FCM HTTP API) are sensitive and must be kept secret." [S5]
- Service account keys: "service account private keys (used by the Firebase Admin SDK) are sensitive and must be kept secret." [S5]

### Config files: are they secrets? No.

- `google-services.json` (Android) and `GoogleService-Info.plist` (Apple) associate "an app with a specific Firebase project and its resources". [S3]
- "The content of the Firebase config file or object is considered public, including the app's platform-specific ID … and values that are specific to your Firebase project, like the API Key, project ID, Realtime Database URL, and Cloud Storage bucket name." Protection comes from Security Rules: "use Firebase Security Rules to protect your data and files". [S3]
- One caveat, not about secrecy: "For open source projects, we generally do not recommend including the app's Firebase config file or object in source control because, in most cases, your users should create their own Firebase projects". [S3]
- For the broker: these files need no vaulting. An agent can read them freely. They give no IAM access.

---

## 2. Scoping

### The unit of scoping is the project

- "Using Firebase IAM, you assign roles (and their inherent permissions) to your project members." Members can be users, groups or service accounts. [S1]
- "Access changes, such as assigning a role or denying a permission, may take several minutes to take effect across all systems." [S1]

### Basic roles

| Role ID | Docs' description |
|---|---|
| `roles/viewer` | "Permissions for read-only actions, such as viewing (but not modifying) existing resources or data." |
| `roles/editor` | "All the Viewer role permissions, plus permissions for actions that modify state". It "contains permissions to create and delete resources for most Firebase products and services." |
| `roles/owner` | Editor plus managing roles and permissions, billing, and deleting or restoring the project. |

[S2] Basic roles cover every Google Cloud service in the project, not only Firebase, and cannot carry IAM Conditions (see below). Avoid them for agents.

### Predefined Firebase roles

Firebase-level [S26]:

| Role ID | Description |
|---|---|
| `roles/firebase.admin` | "Full read/write access to all Firebase services". Includes all the category admin roles plus project update/delete, app create/delete, billing plan update. |
| `roles/firebase.viewer` | "Read-only access to all Firebase services". Includes the analytics, develop, quality and growth viewer roles and `cloudtestservice.testViewer`. |

Product-category [S27]:

| Role ID | Covers |
|---|---|
| `roles/firebase.analyticsAdmin` / `roles/firebase.analyticsViewer` | Google Analytics |
| `roles/firebase.developAdmin` / `roles/firebase.developViewer` | Analytics, App Check, App Hosting, Authentication, Realtime Database, Cloud Firestore, Cloud Storage for Firebase, Hosting, Cloud Functions for Firebase, Firebase ML, SQL Connect |
| `roles/firebase.qualityAdmin` / `roles/firebase.qualityViewer` | Analytics, App Distribution, Crashlytics, Performance Monitoring. "Access to Test Lab is not included". |
| `roles/firebase.growthAdmin` / `roles/firebase.growthViewer` | Analytics, A/B Testing, messaging campaigns, Cloud Messaging, In-App Messaging, Remote Config, Dynamic Links |

Product-level (each has the description "Full read/write access to … resources" or "Read-only access to … resources") [S28]:

| Product | Admin | Viewer |
|---|---|---|
| App Distribution | `roles/firebaseappdistro.admin` | `roles/firebaseappdistro.viewer` |
| Crashlytics | `roles/firebasecrashlytics.admin` | `roles/firebasecrashlytics.viewer` |
| Authentication | `roles/firebaseauth.admin` | `roles/firebaseauth.viewer` |
| Hosting | `roles/firebasehosting.admin` | `roles/firebasehosting.viewer` |
| App Hosting | `roles/firebaseapphosting.admin`, `roles/firebaseapphosting.developer` | `roles/firebaseapphosting.viewer` |
| Realtime Database | `roles/firebasedatabase.admin` | `roles/firebasedatabase.viewer` |
| Remote Config | `roles/cloudconfig.admin` | `roles/cloudconfig.viewer` |
| Cloud Messaging API | `roles/firebasecloudmessaging.admin` (includes sending messages) | `roles/firebasecloudmessaging.viewer` |
| Cloud Messaging (service editor) | `roles/cloudmessaging.editor` | |
| Messaging campaigns | `roles/firebasemessagingcampaigns.admin` | `roles/firebasemessagingcampaigns.viewer` |
| Performance Monitoring | `roles/firebaseperformance.admin` | `roles/firebaseperformance.viewer` |
| App Check | `roles/firebaseappcheck.admin` | `roles/firebaseappcheck.viewer` |
| A/B Testing (beta) | `roles/firebaseabt.admin` | `roles/firebaseabt.viewer` |
| Firebase ML (beta) | `roles/firebaseml.admin` | `roles/firebaseml.viewer` |
| AI Logic | `roles/firebasevertexai.admin` | `roles/firebasevertexai.viewer` |

Notes:

- `roles/cloudmessaging.admin` does **not** appear in the docs read. The documented IDs are `roles/firebasecloudmessaging.admin` and `roles/cloudmessaging.editor`; `roles/firebasenotifications.admin` / `.viewer` are listed as deprecated. [S28]
- Firestore, Cloud Storage and Cloud Functions roles are not on the Firebase page; it points to Google Cloud docs. [S28] Firestore's are: `roles/datastore.viewer` ("Read access to all Firestore resources."), `roles/datastore.user` ("Read/write access to data in a Firestore database."), `roles/datastore.owner` ("Full access to Firestore."), `roles/datastore.importExportAdmin`, `roles/datastore.indexAdmin`. [S29]
- Product-level roles can only be assigned in the Google Cloud console (or gcloud), not the Firebase console. The Firebase console assigns basic roles, Firebase Admin/Viewer, and the product-category roles. [S1][S28]
- "The Firebase console doesn't list project members that are service accounts." View them in IAM & Admin > IAM. [S1]

### "Viewer" reads production data

- `roles/viewer` is described as covering "viewing (but not modifying) existing resources or data". [S2]
- `roles/firebase.viewer` is "Read-only access to all Firebase services". [S26] The IAM permission reference for that role was reported to include `datastore.entities.get` and `.list` (Firestore documents), `firebaseauth.users.get` (user records), `storage.objects.get` and `.list` (stored files), `firebasedatabase.instances.get`, `firebasecrashlytics.data.get`, `cloudconfig.configs.get`, `cloudfunctions.functions.get` and `logging.logEntries.list`. [S9] That check was made by the summarising tool against a long page; confirm with `gcloud iam roles describe roles/firebase.viewer` before relying on it.
- So a "read-only" agent with `roles/firebase.viewer` can very likely read end-user records and files. If that matters, use the narrow viewer roles below instead.

### Custom roles

- "Fully customized roles that you create to tailor a set of permissions". [S1]
- "You can create custom roles for an entire organization, or for a specific project in that organization." "You cannot define custom roles at the folder level." "A custom role can contain only permissions that are supported in custom roles." [S24]
- "If you're creating a custom role, you must include each of the following permissions in your custom role" (the all-roles table, which includes `firebase.projects.get`). [S23]
- Create with `gcloud iam roles create ROLE_ID --project=PROJECT_ID --file=YAML_FILE_PATH`, or with `--title`, `--description`, `--permissions`, `--stage`. [S24]
- Use: a role narrower than `roles/firebaseappdistro.admin` (for example upload without tester management). The exact App Distribution permission names were not read; **not confirmed** which split is possible.

### IAM Conditions

- Time-bound grants are supported: "A conditional role binding can be used to grant time-bounded access to a resource, ensuring that a user can no longer access the resource after the specified expiry date and time." Expression form: `request.time < timestamp('2020-07-01T00:00:00.000Z')`. [S17] This gives a grant that stops working by itself.
- Whether the expired binding is also removed from the policy automatically: **not confirmed** (the page only says the grant "will expire"). Plan for the broker to remove stale bindings.
- "You cannot use conditions when you grant legacy basic roles, including Owner (roles/owner), Editor (roles/editor), and Viewer (roles/viewer)." [S14] The gcloud reference says the same: when a condition is given, "`--role` cannot be a basic role." [S20] So an expiring grant must use a predefined or custom role.
- Resource-name conditions: only some services recognise `resource.name` / `resource.type` / `resource.service`. The list read today includes `firestore.googleapis.com` (type `firestore.googleapis.com/Database`, name `projects/project-id/databases/database-id`) and `storage.googleapis.com` (buckets, folders, managed folders, objects). **No Firebase service** (`firebase.googleapis.com`, App Distribution, Hosting, Crashlytics, Authentication, Realtime Database) is on it. "Other services and resource types do not recognize resource attributes." [S30]
- Practical result: time conditions work on any non-basic Firebase role. Resource conditions can narrow Firestore to one database and Storage to one bucket or prefix, and nothing else in Firebase.

### Per-app limits

- Can a role be limited to one Firebase app (one Android or iOS app) inside a project? **Not confirmed, and nothing in the docs offers it.** The role pages describe access to "specific Firebase products", not apps [S28]; no Firebase resource type is available for resource conditions [S30]; roles are assigned to "project members" [S1].
- The only isolation boundary the docs support is the project. If a test app must be isolated from production, it needs its own Firebase project.

### Key expiry org policy

- `constraints/iam.serviceAccountKeyExpiryHours` lets you "specify the number of hours for which a newly created key is valid." Allowed values: `1h`, `8h`, `24h`, `168h`, `336h`, `720h`, `1440h`, `2160h`. "After this amount of time, the service account key expires, and you can no longer use it." [S16]
- "These constraints are not retroactive". It "can't be merged with a parent policy." It requires a Google Cloud organization. [S16]
- Google's key guidance warns: "In production, an expired service account key could cause an accidental outage." [S25]

### What cannot be scoped

1. Access to a single app within a project (not confirmed as possible; no mechanism documented).
2. Resource-level conditions for any Firebase-branded service; only Firestore databases and Cloud Storage objects qualify. [S30]
3. Basic roles cannot be time-limited or conditioned. [S14]
4. A `login:ci` token cannot be scoped at all; it is the human's whole access. [S6]
5. A service account key cannot be scoped below the service account's roles, and has no expiry unless the org policy is set. [S13][S16]
6. Viewer roles cannot be limited to "metadata only"; they read data. [S2][S9]

---

## 3. Recommended credentials, three tiers

Use one service account per tier. The broker holds no key files; it holds (or is) one identity with `roles/iam.serviceAccountTokenCreator` on each tier account, and mints a 1-hour token per agent session. The reasoning is the docs' own: impersonation "lets you avoid using" keys [S11], and keys are "an exception rather than the norm" [S25].

### (a) Read-only investigation

Service account, for example `agent-readonly@PROJECT_ID.iam.gserviceaccount.com`.

- Broad: `roles/firebase.viewer` ("Read-only access to all Firebase services"). [S26] Remember this reads data.
- Narrow, preferred when the task is known. Pick from:
  - `roles/firebasecrashlytics.viewer` (crash investigation)
  - `roles/firebaseappdistro.viewer` (list releases and testers)
  - `roles/firebase.qualityViewer` (Crashlytics, App Distribution, Performance, Analytics together)
  - `roles/firebasehosting.viewer`, `roles/cloudconfig.viewer`, `roles/firebaseperformance.viewer`
  - `roles/firebaseauth.viewer` (reads user records; personal data)
  - `roles/datastore.viewer` (reads all Firestore documents; personal data likely)
- Do not use `roles/viewer`: it spans all of Google Cloud and cannot take a condition. [S2][S14]

### (b) Limited write: upload a test build to App Distribution

Service account, for example `agent-appdistro@PROJECT_ID.iam.gserviceaccount.com`.

- Role: `roles/firebaseappdistro.admin`. This is the role the App Distribution docs prescribe for CI: create a service account and "Add the **Firebase App Distribution Admin** role." [S31]
- The docs' own warning about a key for this account: it "grants administrator access to App Distribution in your Firebase project." [S31] That includes tester and group management, not only upload. A narrower custom role: not confirmed.
- The docs also mention enabling the Firebase App Distribution API for apps created before September 20, 2019, and (per the page as summarised by search) that a project owner is needed to add roles to the service account. [S31]
- Grant on approval only, ideally with an expiry condition (section 4).

### (c) Full / admin / production

Separate service accounts per job, issued only on explicit approval.

- Hosting deploy: `roles/firebasehosting.admin` ("Full read/write access to Hosting resources"). [S28] The GitHub integration page says the CLI "Creates a service account in your Firebase project with permission to deploy to Firebase Hosting" but does not name the role [S32]; the exact minimum for `firebase deploy --only hosting` is **not confirmed**.
- Functions deploy: "Cloud Functions Admin" (`roles/cloudfunctions.admin`) plus "Service Account User" (`roles/iam.serviceAccountUser`); otherwise deployment is delegated to a project Owner, or "If you're deploying only non-HTTP functions, then a project Editor can deploy". [S23]
- Everything Firebase: `roles/firebase.admin`. [S26]
- Project administration (IAM, billing, deletion): `roles/owner`. [S2] Keep this with a human; do not give it to an agent's service account.

---

## 4. Creating the credentials

### By hand in the consoles

Create a service account (Google Cloud console) [S33]:

1. IAM & Admin > Service Accounts > Create service account; select the project.
2. Enter a name. The ID is generated; it cannot be changed later.
3. "Create and continue", choose the role (for example Firebase App Distribution Admin), "Continue".
4. Optionally fill "Service account users role" / "Service account admins role". "Done".
5. You need `roles/iam.serviceAccountCreator` on the project to do this.

Let the broker impersonate it (Google Cloud console) [S34]:

1. Service Accounts > click the account's email > Permissions tab > "Principals with access to this service account".
2. "Grant access", enter the broker's identity (user or service account).
3. "Select a role" > Service Account Token Creator. Optionally add a condition. "Save".

Add an expiry to a grant (Google Cloud console): IAM & Admin > IAM, edit the binding, add a condition in the Condition editor with `request.time < timestamp("2020-07-01T00:00:00.000Z")` adjusted to the date wanted. [S17]

Create a key, only if impersonation is not possible (Google Cloud console) [S13]:

1. Service Accounts > click the email > Keys tab.
2. "Add key" > "Create new key" > JSON > Create. The file downloads once.

Admin SDK account key (Firebase console) [S7]: Settings > Service accounts tab > "Generate New Private Key" > "Generate Key". "Securely store the JSON file containing the key." Avoid this for agents; see section 1.

Human members (Firebase console) [S1]: Settings > Users and permissions. It can assign "any of the basic roles (Owner, Editor, Viewer), the Firebase Admin/Viewer roles or any of the Firebase predefined product-category roles." You must be an Owner or hold `resourcemanager.projects.setIamPolicy`. Product-level roles and service accounts need the Google Cloud console. The exact click-by-click steps for this screen were not read.

### With gcloud

Create the service account [S33]:

```bash
gcloud iam service-accounts create agent-appdistro \
    --description="Agent: App Distribution upload" \
    --display-name="agent-appdistro" \
    --project=PROJECT_ID
```

Grant a project role [S33][S20]:

```bash
gcloud projects add-iam-policy-binding PROJECT_ID \
    --member="serviceAccount:agent-appdistro@PROJECT_ID.iam.gserviceaccount.com" \
    --role="roles/firebaseappdistro.admin"
```

Grant a role that expires [S20][S17]. `--condition` takes `expression` (required), `title` (required), `description` (optional), and cannot be used with a basic role:

```bash
gcloud projects add-iam-policy-binding PROJECT_ID \
    --member="serviceAccount:agent-appdistro@PROJECT_ID.iam.gserviceaccount.com" \
    --role="roles/firebaseappdistro.admin" \
    --condition='expression=request.time < timestamp("2026-12-13T00:00:00Z"),title=expires-2026-12-13,description=Approved for one day'
```

The gcloud reference's own example of this form was cut off in the fetch after `--condition='expression=request.time <`; the command above is assembled from the documented keys and the documented expression. If the expression contains a comma, use an alternative delimiter such as `^:^`. [S20] To add a binding with no condition to a policy that already has conditional bindings, pass `--condition=None`. [S20]

Let the broker impersonate the account [S34][S11]:

```bash
gcloud iam service-accounts add-iam-policy-binding \
    agent-appdistro@PROJECT_ID.iam.gserviceaccount.com \
    --member="user:BROKER_IDENTITY_EMAIL" \
    --role="roles/iam.serviceAccountTokenCreator"
```

Mint a short-lived token [S10][S22]:

```bash
gcloud auth print-access-token \
    --impersonate-service-account=agent-appdistro@PROJECT_ID.iam.gserviceaccount.com
# optional, impersonation only: --lifetime=900   (seconds; default 3600; above 3600 needs the org policy)
```

Or over REST: `serviceAccounts.generateAccessToken` on the Service Account Credentials API (`iamcredentials.googleapis.com`). [S10][S35] The request body fields (scope, lifetime, delegates) were not read; see the page.

Create a key, only if a tool cannot use anything else [S13]:

```bash
gcloud iam service-accounts keys create KEY_FILE \
    --iam-account=agent-appdistro@PROJECT_ID.iam.gserviceaccount.com
```

Fails with "FAILED_PRECONDITION: Key creation is not allowed on this service account." where `iam.disableServiceAccountKeyCreation` is enforced. [S16]

---

## 5. Rotate, revoke, audit

### Revoke

| What | How | Source |
|---|---|---|
| Role binding | `gcloud projects remove-iam-policy-binding PROJECT_ID --member=… --role=…` (`--condition` to pick one conditional binding, `--all` to remove all for that member and role). Changes "may take several minutes". | [S36][S1] |
| Impersonation right | Remove the `roles/iam.serviceAccountTokenCreator` binding on the service account (console: Permissions tab). The matching `gcloud iam service-accounts remove-iam-policy-binding` command was not read. | [S34] |
| Service account key, permanently | `gcloud iam service-accounts keys delete KEY_ID --iam-account=SA_NAME@PROJECT_ID.iam.gserviceaccount.com`; console: Keys tab > Delete. List the keys first to get the ID. | [S13] |
| Service account key, reversibly | `gcloud iam service-accounts keys disable KEY_ID --iam-account=… --project=PROJECT_ID` (and `enable`). Not possible in the console. | [S15] |
| Whole service account | `gcloud iam service-accounts disable SA_NAME@PROJECT_ID.iam.gserviceaccount.com` (and `enable`). "applications will no longer have access to Google Cloud resources through that service account." | [S37] |
| Human CLI session | `firebase logout` | [S6] |
| `login:ci` token | `firebase logout --token TOKEN`, which will "immediately revoke access for the specified token", from any machine with the CLI. | [S6] |

Things to know:

- "Disabling a service account key does not revoke short-lived credentials that were issued based on the key." To revoke those, disable or delete the service account. [S15]
- "Removing a person's roles doesn't revoke keys they already downloaded." When someone leaves, "delete or rotate any service account keys they could access." [S5]
- Whether disabling a service account kills access tokens already issued by impersonation: the disable page does not mention tokens [S37]; the key-disable page implies it does [S15]. Treat as **not confirmed** and assume a leaked token is live for up to its lifetime (1 hour by default).

### Rotate

- Keys: "We recommend that you routinely rotate all keys that you manage". [S25] Rotation is create new key, switch, delete old key. A leaked key: "you must delete the key in IAM as quickly as possible"; removing it from the repository is "not sufficient". [S25]
- Impersonated tokens need no rotation; they expire.
- API keys: "By using separate, restricted API keys for non-Firebase APIs, you can rotate or replace the keys when necessary". [S4]

### Audit

- Cloud Audit Logs has four kinds: Admin Activity, Data Access, System Event, Policy Denied. [S38]
- "Admin Activity audit logs are always written; you can't configure, exclude, or disable them." [S38]
- "Except for BigQuery, Data Access audit logs are disabled by default"; "you must explicitly enable them." [S38] Enable in IAM & Admin > Audit Logs, per service, for `ADMIN_READ`, `DATA_READ`, `DATA_WRITE`. Volume "can be large" and may be charged. Reading them needs `roles/logging.privateLogViewer`; `roles/editor` is not enough. [S39]
- Consequence for a read-only agent: nothing it reads is logged unless Data Access logs are turned on for that service.
- Which Firebase services write audit logs:
  - Firebase Management (`firebase.googleapis.com`), confirmed by reading the page. Admin Activity: creating, updating, removing apps, `AddFirebase`, `UpdateFirebaseProject`, SHA certificate changes. Data Access (`ADMIN_READ`): `GetAndroidAppConfig`, `GetIosAppConfig`, `GetWebAppConfig`, `GetAdminSdkConfig`, `ListAndroidApps` and similar. [S40]
  - Realtime Database, App Check and Cloud Messaging have audit logging pages according to search results; their content was not read. [S41]
  - App Distribution, Crashlytics, Hosting, Authentication and the full list: **not confirmed.** The audit-logging index page did not return usable content.
- How impersonation appears: creating the token is logged with `"methodName": "GenerateAccessToken"` under `iamcredentials.googleapis.com`, with `protoPayload.authenticationInfo.principalEmail` as "The principal that created the short-lived credentials." These are Data Access logs: "To receive these audit logs, you must enable IAM audit logs for Data Access activity." [S35]
- When the impersonated account then acts, `principalEmail` is the service account and the real caller appears in `serviceAccountDelegationInfo` under `firstPartyPrincipal`; the entry "identifies the service account, as well as the user who is impersonating the service account." [S35] "most audit logs include both their identity and the identity of the service account they're impersonating." [S11]
- When a key is used, `protoPayload.authenticationInfo.serviceAccountKeyName` holds "The service account key that was used to request the OAuth 2.0 access token." Some services "do not log the service account key name." Key creation is logged as `google.iam.admin.v1.CreateServiceAccountKey`. [S35]
- Last-used: Activity Analyzer (Policy Intelligence) lets you "see when your service accounts and keys were last used to call a Google API". Command `gcloud policy-intelligence query-activity` with activity type `serviceAccountLastAuthentication` or `serviceAccountKeyLastAuthentication`. Needs `roles/policyanalyzer.activityAnalysisViewer` and the Policy Analyzer API. Limits: "The results might not include very recent authentication events"; only the `observationPeriod` is covered; disabled keys are not included. [S42]
- Broker design note: enable IAM Data Access logs on the project so every token mint is recorded, and have the broker keep its own record of which agent session received which token, because the Google log only shows the broker's identity as the first-party principal.

---

## 6. Which CLI or MCP server an agent would use

### firebase-tools (the Firebase CLI)

| Setting | Effect | Source |
|---|---|---|
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to a credential file; the CLI "will detect and use Application Default Credentials if they're set." Recommended for CI. | [S6] |
| `FIREBASE_TOKEN` | `login:ci` refresh token. "no longer recommended." | [S6] |
| `--token TOKEN` | Same token as a flag; takes precedence over the env var. | [S6] |
| `--project` | "You can override what's being used as the active project by passing the `--project` flag with any CLI command." | [S6] |

- Passing a bare short-lived access token to the CLI, or using an impersonated ADC file with it: **not confirmed** in the CLI docs. If neither works, the fallbacks are workload identity federation through `GOOGLE_APPLICATION_CREDENTIALS` [S19], or a key with a short org-policy expiry [S16]. This needs a hands-on test.

`firebase appdistribution:distribute` [S43]:

```bash
firebase appdistribution:distribute test.apk \
    --app 1:1234567890:android:0a1b2c3d4e5f67890 \
    --release-notes "Bug fixes and improvements" --testers-file testers.txt
```

Flags: `--app` (required, the Firebase App ID), `--token`, `--release-notes`, `--release-notes-file`, `--testers`, `--testers-file`, `--groups`, `--groups-file`, `--test-devices`, `--test-devices-file`, `--test-username`, `--test-password`, `--test-password-file`, `--test-username-resource`, `--test-password-resource`, `--test-non-blocking`, `--results-bucket`, `--debug`. For CI the page says "you can also authenticate with a service account or by using login:ci." [S43]

### gcloud

- Properties map to environment variables by the pattern `CLOUDSDK_SECTION_NAME_PROPERTY_NAME`; `CLOUDSDK_CORE_PROJECT` is given as an example. Environment variables take precedence over properties set with `gcloud config set`. [S44]
- `auth/impersonate_service_account`: "While set, all API requests will be made as the given service account … instead of the currently selected account." By the pattern this is `CLOUDSDK_AUTH_IMPERSONATE_SERVICE_ACCOUNT`; the variable name itself is not spelled out on the pages read. [S21][S44]
- `auth/access_token_file`: "A file path to read the access token. Use this property to authenticate gcloud with an access token." By the pattern, `CLOUDSDK_AUTH_ACCESS_TOKEN_FILE`; same caveat. [S21][S44] This is the natural way for a broker to hand an agent a token: write it to a file, set the variable, and the agent's gcloud has no other credential.
- `core/project`: "Project ID of the Cloud Platform project to operate on by default." `CLOUDSDK_CORE_PROJECT`. [S21][S44]
- `GOOGLE_OAUTH_ACCESS_TOKEN`: **not confirmed**; not mentioned on the gcloud pages read.

### fastlane `firebase_app_distribution` plugin

- "By default, the fastlane plugin looks for credentials from the Firebase CLI if no other authentication method is used." [S31]
- `service_credentials_file`: "The path to your Google service account json file." Or set `GOOGLE_APPLICATION_CREDENTIALS`. [S31][S45]
- `firebase_cli_token`: "A refresh token that's printed when you authenticate your CI environment with the Firebase CLI". [S31][S45]
- `FIREBASE_TOKEN` as an environment variable for the plugin: **not confirmed**; the fastlane pages read do not mention it, and carry no deprecation wording for `firebase_cli_token`.
- Other parameters: `app` (required), `android_artifact_type`, `android_artifact_path`, `ipa_path`, `release_notes` / `release_notes_file`, `testers` / `testers_file`, `groups` / `groups_file`, `debug`, plus the `test_*` parameters. [S31][S45]
- Service account role required: Firebase App Distribution Admin. [S31]

### The official Firebase MCP server

- Run: `npx -y firebase-tools@latest mcp`. It is "a local Model Context Protocol (MCP) server" over stdio. Claude Code: `claude mcp add firebase -- npx -y firebase-tools@latest mcp`. [S46]
- Authentication: "it runs locally in your environment using the same user credentials that authorize the Firebase CLI", which can be "a logged-in user or Application Default Credentials". [S46] So the broker controls its power only through the credential in its environment.
- Flags: `--dir ABSOLUTE_DIR_PATH` ("The absolute path of a directory containing `firebase.json`, to set a project context for the MCP server.") and `--only FEATURE_1,FEATURE_2` ("A comma-separated list of feature groups to activate."). Utility flags `--generate-tool-list`, `--generate-prompt-list`, `--generate-resource-list`. [S46]
- Feature groups: `apphosting`, `auth`, `core`, `crashlytics`, `dataconnect`, `developerknowledge`, `firestore`, `functions`, `messaging`, `realtimedatabase`, `remoteconfig`, `storage`. [S46]
- **Read-only mode: none documented.** `--only` selects groups, not read versus write. The groups mix both: `firestore` includes `firestore_delete_document` and `firestore_delete_database`; `core` includes `firebase_deploy`, `firebase_create_project`, `firebase_login`, `firebase_logout`; `messaging` is only `messaging_send_message`; `auth` includes `auth_update_user`. [S46]
- No App Distribution feature group is listed. [S46]
- To get read-only behaviour, run the server under the tier (a) service account so IAM refuses writes, restrict groups with `--only` (for example `--only crashlytics`), and block write tool names in the agent client's own tool permissions.

---

## Not confirmed (collected)

1. The default IAM role on the `firebase-adminsdk-…` service account (`roles/firebase.sdkAdminServiceAgent` exists and fits, but no page read states the binding).
2. Whether a role can be limited to one Firebase app within a project (no mechanism documented).
3. Whether the Firebase CLI accepts a bare access token or an impersonated ADC file.
4. Whether an already-issued impersonated access token can be revoked before expiry, and whether disabling the service account does it.
5. Whether an expired conditional binding is removed from the policy automatically.
6. Which Firebase services beyond Firebase Management write audit logs (App Distribution, Crashlytics, Hosting, Authentication not read; Realtime Database, App Check, Cloud Messaging pages exist per search only).
7. The content of the dedicated App Distribution "Authenticate with a service account" page (it returned no body); the role and steps were taken from the fastlane page and search summary instead.
8. The minimum role for `firebase deploy --only hosting` and the roles on the GitHub-integration service account.
9. App Distribution permission names for a custom role narrower than `roles/firebaseappdistro.admin`.
10. `roles/cloudmessaging.admin` (not in the docs; see the documented IDs in section 2).
11. `FIREBASE_TOKEN` as an env var for the fastlane plugin, and any deprecation of `firebase_cli_token`.
12. `GOOGLE_OAUTH_ACCESS_TOKEN` for gcloud; the literal names `CLOUDSDK_AUTH_IMPERSONATE_SERVICE_ACCOUNT` and `CLOUDSDK_AUTH_ACCESS_TOKEN_FILE` (derived from the documented naming pattern, not quoted).
13. The exact permission list of `roles/firebase.viewer` (data-read permissions reported by a summarising tool from a truncated page).
14. Workload identity federation token duration.
15. Click-by-click steps for the Firebase console's Users and permissions screen; the `generateAccessToken` request body; the `gcloud iam service-accounts remove-iam-policy-binding` command.
16. The complete gcloud example for `--condition` with an expiry (page example was cut off; the command in section 4 is assembled from documented parts).

---

## Sources

All read 2026-12-12.

- [S1] https://firebase.google.com/docs/projects/iam/overview
- [S2] https://firebase.google.com/docs/projects/iam/roles-basic
- [S3] https://firebase.google.com/docs/projects/learn-more
- [S4] https://firebase.google.com/docs/projects/api-keys
- [S5] https://firebase.google.com/support/guides/security-checklist
- [S6] https://firebase.google.com/docs/cli
- [S7] https://firebase.google.com/docs/admin/setup
- [S8] https://firebase.google.com/support/guides/service-accounts
- [S9] https://docs.cloud.google.com/iam/docs/roles-permissions/firebase
- [S10] https://docs.cloud.google.com/iam/docs/create-short-lived-credentials-direct
- [S11] https://docs.cloud.google.com/iam/docs/service-account-impersonation
- [S12] https://docs.cloud.google.com/docs/authentication/use-service-account-impersonation
- [S13] https://docs.cloud.google.com/iam/docs/keys-create-delete
- [S14] https://docs.cloud.google.com/iam/docs/conditions-overview
- [S15] https://docs.cloud.google.com/iam/docs/keys-disable-enable
- [S16] https://docs.cloud.google.com/resource-manager/docs/organization-policy/restricting-service-accounts
- [S17] https://docs.cloud.google.com/iam/docs/configuring-temporary-access
- [S18] https://docs.cloud.google.com/iam/docs/workload-identity-federation
- [S19] https://docs.cloud.google.com/docs/authentication/application-default-credentials
- [S20] https://docs.cloud.google.com/sdk/gcloud/reference/projects/add-iam-policy-binding
- [S21] https://docs.cloud.google.com/sdk/gcloud/reference/config/set
- [S22] https://docs.cloud.google.com/sdk/gcloud/reference/auth/print-access-token
- [S23] https://firebase.google.com/docs/projects/iam/permissions
- [S24] https://docs.cloud.google.com/iam/docs/creating-custom-roles
- [S25] https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys
- [S26] https://firebase.google.com/docs/projects/iam/roles-predefined-all-products
- [S27] https://firebase.google.com/docs/projects/iam/roles-predefined-category
- [S28] https://firebase.google.com/docs/projects/iam/roles-predefined-product (index: https://firebase.google.com/docs/projects/iam/roles-predefined)
- [S29] https://docs.cloud.google.com/firestore/native/docs/security/iam
- [S30] https://docs.cloud.google.com/iam/docs/conditions-resource-attributes (also https://docs.cloud.google.com/iam/docs/resource-types-with-conditional-roles)
- [S31] https://firebase.google.com/docs/app-distribution/ios/distribute-fastlane (the dedicated page https://firebase.google.com/docs/app-distribution/authenticate-service-account returned no body; its content is known only from a search-result summary)
- [S32] https://firebase.google.com/docs/hosting/github-integration
- [S33] https://docs.cloud.google.com/iam/docs/service-accounts-create
- [S34] https://docs.cloud.google.com/iam/docs/manage-access-service-accounts
- [S35] https://docs.cloud.google.com/iam/docs/audit-logging/examples-service-accounts
- [S36] https://docs.cloud.google.com/sdk/gcloud/reference/projects/remove-iam-policy-binding
- [S37] https://docs.cloud.google.com/iam/docs/service-accounts-disable-enable
- [S38] https://docs.cloud.google.com/logging/docs/audit
- [S39] https://docs.cloud.google.com/logging/docs/audit/configure-data-access
- [S40] https://firebase.google.com/docs/projects/cloud-audit-logs
- [S41] Search results only, pages not read: https://firebase.google.com/docs/database/cloud-audit-logs , https://firebase.google.com/support/guides/cloud-audit-logging/firebase-app-check , https://firebase.google.com/support/guides/cloud-audit-logging/firebase-cloud-messaging
- [S42] https://docs.cloud.google.com/policy-intelligence/docs/activity-analyzer-service-account-authentication
- [S43] https://firebase.google.com/docs/app-distribution/android/distribute-cli
- [S44] https://docs.cloud.google.com/sdk/docs/properties
- [S45] https://firebase.google.com/docs/app-distribution/android/distribute-fastlane
- [S46] https://firebase.google.com/docs/ai-assistance/mcp-server
