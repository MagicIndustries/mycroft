# Google Play (Play Console / Google Play Developer API): credentials and access

All sources are vendor documentation read on 2026-12-12. Source tags like [S1] refer to the list at the end.
"Not confirmed" means the vendor documentation I read does not say, or I could not find a page that says.

Short version:

- The API has **one OAuth scope** and no read-only scope. What a credential may do is decided entirely by the **Play Console permissions** granted to the identity (a service account email or a human's Google account).
- Read-only is therefore achieved with a **separate service account that only holds view permissions**, not with a narrower token.
- Short-lived is possible: the broker can hold no JSON key and mint 1-hour access tokens by impersonating a service account.

---

## 1. Kinds of credential and what each works with

### 1.1 Google Cloud service account

- The Google Play Developer API (also called the Android Publisher API, service name `androidpublisher.googleapis.com`) is accessed "with an OAuth client or a service account. In most cases, you should use a service account". [S1]
- The service account lives in a Google Cloud project. It gets Play access by being invited, by email address, on the Play Console **Users and permissions** page. [S1]
- "Service accounts must be used in a secure environment, such as your server." [S1]
- A service account can authenticate in two ways:
  - **JSON key file** (a long-lived private key). "By default, service account keys never expire." A service account can have up to 10 keys. [S9]
  - **Short-lived access token** obtained by impersonation, with no key at all (1.3 below).
- Works with: the REST API directly, Google client libraries, fastlane `supply`, EAS Submit (section 6).

### 1.2 OAuth client for a human user

- "The OAuth Client ID should be used if you need to access the API on behalf of an individual user." [S1]
- "A user's actions are limited to those permitted via the Users and permissions page on the Google Play Console." [S1]
- Flow: authorization code, then a refresh token, then access tokens; the example token response shows `"expires_in": 3600`. The lifetime of the refresh token is not stated on the page (not confirmed). [S2]
- Requires configuring the OAuth consent screen first. [S1]
- This is a long-lived refresh token tied to a person. It is a poor fit for a broker; listed for completeness.

### 1.3 Short-lived access tokens by service account impersonation

- The Service Account Credentials API method `serviceAccounts.generateAccessToken` "generates an OAuth 2.0 access token for a service account":
  `POST https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/PRIV_SA:generateAccessToken` with a JSON body containing `scope` (a list) and `lifetime`. [S6]
- The caller needs the Service Account Token Creator role (`roles/iam.serviceAccountTokenCreator`) on the target service account. That role contains the `iam.serviceAccounts.getAccessToken` permission. [S6] [S15]
- gcloud equivalent: `gcloud auth print-access-token --impersonate-service-account=PRIV_SA`. [S6]
- **Scope caveat.** The documented request example uses the `cloud-platform` scope, and the `gcloud auth print-access-token` reference lists only a `--lifetime` flag, no scope flag. [S6] [S14] The Play API pages name `https://www.googleapis.com/auth/androidpublisher` as the required scope. [S3] [S4]
  - Asking `generateAccessToken` for the `androidpublisher` scope in the `scope` field is the obvious route, but no vendor page I read shows that exact combination: **not confirmed**.
  - Whether a token printed by `gcloud auth print-access-token --impersonate-service-account` is accepted by the Play API: **not confirmed**. Prefer the REST call, where the scope is explicit, and test it.
- "Service account access tokens can't be revoked and stay valid until they expire." [S13]

### 1.4 Workload identity federation

- Lets a workload outside Google Cloud exchange an external identity token for Google credentials, with no service account key. It can either be granted access directly or impersonate a service account. [S12]
- "Although most Google Cloud APIs support Workload Identity Federation, some APIs have limitations. As an alternative, you can use service account impersonation." [S12]
- Play Console grants access to an email address (section 2), so federation would be used to impersonate a service account that has been invited. Whether the Play API accepts a directly federated identity: **not confirmed**.
- fastlane documents Workload Identity Federation (for GitHub Actions) as one of its two authentication methods for Play. [S18]

### 1.5 The OAuth scope

- The Google OAuth scopes list shows exactly one scope for "Google Play Android Developer API, v3": `https://www.googleapis.com/auth/androidpublisher` - "View and manage your Google Play Developer account". [S5]
- **There is no read-only scope for this API.** [S5] The `users` and `grants` methods require the same scope. [S3] [S4]
- A different API, the Google Play Developer Reporting API (v1beta1), has its own scope `https://www.googleapis.com/auth/playdeveloperreporting` - "See metrics and data about the apps in your Google Play Developer account". [S5] That is metrics only, not the publishing API.

### 1.6 Signing keys are separate secrets

These are not API credentials and no Play API token contains them.

- **Upload key**: "You use this key to sign your app bundle before uploading it to the Play Console. Google uses it to verify your identity. If compromised or lost, Google can reset it for you." [S8]
- **App signing key**: "Google uses this key to sign the final APKs delivered to users' devices. You can have Google generate this key, or you can provide your own. This key cannot be reset if you manage it yourself and lose it." [S8]
- "For maximum security, your upload key and app signing key should be different." [S8]
- "To configure Play App Signing, you must have admin permission." [S8]
- Consequence for a broker: an agent that builds and uploads needs the upload keystore (and its passwords) as well as an API token. Hold it as a separate secret from the Play credential. Losing or leaking it is recoverable through an upload key reset request in Play Console. [S8]

---

## 2. Scoping

### 2.1 Where permissions are set

- Permissions are set per user (a service account counts as a user, by email) in Play Console **Users and permissions**. [S1] [S7]
- "Account permissions: Apply to all apps in your developer account. App permissions: Apply only to the selected app." [S7]
- "Some permissions are exclusively available to app-level or account-level users." [S7]
- Permission groups exist: a named set of app and account permissions applied to several users, with its own optional expiry date. [S7]

### 2.2 Permission names (exact, from the current help page [S7])

"Level" is what the help page states. Where the page gives no restriction, the permission appears under both the app and account sections; I mark those "either".

| Permission | Level | What it allows |
|---|---|---|
| Admin (all permissions) | either | Invite users, manage permissions of other users, remove users, plus all other permissions. "App-level admins cannot remove users with global access." A global admin "can also change access expiration dates and review changes made in Play Console using the Activity log." |
| View app information (read-only) | app only | "Read-only access to all app information, including associated Google Play Games Services projects, but not financial data." |
| View app quality information (read-only) | either | "Read-only access to app-level Android vitals and pre-launch reports, as well as basic information about artifacts, tracks, and releases." Cannot edit or change anything. |
| View app information and download bulk reports (read-only) | account only | Read-only access to all app information for all apps, not financial data; download bulk reports. Account-level equivalent of "View app information (read-only)". |
| Edit and delete draft apps | app only | Edit and delete existing draft apps. "Does not allow users to start rolling out a release." |
| Create, edit, and delete draft apps | account only | Create new draft apps; edit and delete drafts. Cannot publish. Creating apps also needs "View app information and download bulk reports (read-only)". |
| Manage policy declarations | either | "Edit and submit policy declarations - for example, the Data safety section and permission declarations." |
| View financial data | app only | View financial and sales reports; "Access to the Purchases API". |
| View financial data, orders, and cancellation data survey responses | account only | Financial reports, sales reports, orders; Purchases API; download cancellation survey responses. |
| Manage orders and subscriptions | either | View orders, refund orders, cancel subscriptions. No aggregate financial reports. |
| Register and manage package names for Android developer verification | either | Register, manage and delete package names and keys for Android developer verification. |
| Release to production, exclude devices, and use Play App Signing | either | "Create, edit, and roll out releases to production. Unpublish and republish apps. Exclude devices in the device catalog. Use Play App Signing to sign APKs." |
| Release apps to testing tracks | either | "Upload draft apps. Create, edit, and roll out releases to testing tracks." Unpublish/republish apps previously published to a testing track; upload `.obb` files; edit release notes for apps not active in production; upload APKs for internal sharing. "Does not allow users to publish apps to production on Google Play." |
| Manage testing tracks and edit tester lists | either | "Change testing configurations for internal, open, and closed tracks. Manage tester lists and associated users." No production publishing. |
| Manage store presence | either | Edit store listing text and graphics, store listing experiments, pricing, in-app products, pricing templates, distribution settings and content ratings, promotions, saved device filters, promotional content. Cannot exclude devices. |
| Reply to reviews | either | Reply to reviews; change contact details used in suggested replies. Users without it can still view ratings and reviews. |
| Create and publish private apps to your organization | (Managed Google Play) | Create, edit and publish private apps for an organization. Does not allow managing internal testing tracks or publishing public apps. |
| Edit Google Play Games Services projects | account only | Edit Play Games Services projects for all apps. |
| Publish Google Play Games Services projects | account only | Publish, unpublish and republish Play Games Services projects. |

Notes on names:

- The developer "Getting started" page spells the billing permission "View financial data, orders, and cancellation survey responses" (no second "data"). The help page spells it "View financial data, orders, and cancellation data survey responses". [S1] [S7]
- For Google Play Billing APIs the developer page says you must grant that permission plus "Manage orders and subscriptions". [S1]
- The API enums (section 4.3) include deep link and connected-app permissions (`CAN_MANAGE_DEEPLINKS`, `CAN_VIEW_CONNECTED_APPS_GLOBAL`, `CAN_EDIT_CONNECTED_APPS_GLOBAL`) that the help page does not describe. Expo's setup guide says Play Console auto-selects "Manage deep links" alongside release permissions. [S3] [S4] [S21]

### 2.3 Roles above permissions

- **Account owner**: "Has full access to Play Console." Only person who can link a payments profile and edit the Payments profile page. [S7]
- **Admin**: has "Admin (all permissions)"; "Can be granted access to all apps or specific apps"; can invite and remove users. [S7]
- **User**: customised access; "Cannot invite users or edit permissions." [S7]

### 2.4 Access expiry date

- When adding a user you can tick "Set access expiry date". "If you do not select an access expiry date, the user has ongoing access indefinitely." [S7]
- The expiry can be changed later per user, or extended in bulk by the account owner. [S7]
- The API exposes this as `User.expirationTime` (RFC 3339 timestamp) and the access state `ACCESS_EXPIRED`. [S3]
- Whether the expiry date behaves the same for a service account "user" as for a human: the help page does not mention service accounts at all. **Not confirmed.**
- Invitations expire if not accepted within 30 days. [S7] Whether a service account needs to "accept" an invitation: **not confirmed**.

### 2.5 What cannot be scoped

- **No read-only OAuth scope.** One scope only. [S5]
- **No per-track permission finer than testing vs production.** The help page offers "Release apps to testing tracks" (all testing tracks: internal, closed, open) and "Release to production...". There is no permission that allows internal testing but denies open testing. [S7] (The absence is my reading of the full permission list, not a sentence on the page.)
- **No per-API-method scoping.** Permissions are Play Console feature areas, not API methods. A mapping from each API method to the permission it needs is not on the pages I read: **not confirmed**.
- **Account-only permissions cannot be limited to one app**, for example bulk report download, creating draft apps, and the account-level financial permission. [S7]
- **Propagation delay.** The API reference warns: "Permission changes may take up to 48 hours to propagate." [S3] So a Play Console permission change is not a fast switch.

### 2.6 Service account key expiry and key creation controls (Google Cloud side)

- Default: keys never expire. [S9]
- Organization policy `constraints/iam.serviceAccountKeyExpiryHours` sets an expiry for newly created keys. Allowed values: `1h`, `8h`, `24h`, `168h`, `336h`, `720h`, `1440h`, `2160h`. It "does not apply to existing keys". [S11] [S10]
- Google advises against expiring keys for production workloads because an expired key can cause an outage. [S10]
- `iam.managed.disableServiceAccountKeyCreation` (legacy name `iam.disableServiceAccountKeyCreation`) blocks creating user-managed keys in affected projects. `iam.managed.disableServiceAccountKeyUpload` blocks uploading public keys. [S11]
- These are organization policies. They need a Google Cloud organization; whether they can be applied to a project with no organization: **not confirmed**.

### 2.7 Access token lifetime

- "By default, the maximum lifetime of an access token is 1 hour (3,600 seconds). However, you can extend the maximum lifetime to 12 hours (43,200 seconds)" by adding the service account to an organization policy with `constraints/iam.allowServiceAccountCredentialLifetimeExtension`. [S11]
- A shorter lifetime can be requested in the `lifetime` field (the docs example uses `300s`). [S6]
- gcloud: `--lifetime` on `gcloud auth print-access-token` can "reduce the lifetime or extend it up to 43200 seconds" and "is for service account impersonation only". [S14] (An older sentence on another page says the CLI does not support setting a lifetime [S6] [S11]; the command reference is the more specific source.)
- Tokens cannot be revoked before expiry. [S13]

---

## 3. Recommended credentials for three tiers

Use one service account per tier, each invited separately in Play Console, each with app-level permissions for only the apps it needs. The broker holds no JSON keys. It holds `roles/iam.serviceAccountTokenCreator` on each service account and mints a token per session with `generateAccessToken`, lifetime 1 hour or less (section 1.3; test the scope caveat there first).

Because the token itself cannot be narrowed (one scope), the tier is the service account. Never hand a tier (b) or (c) token to a read-only session.

### Tier (a): read-only investigation

- Service account, for example `play-read@PROJECT.iam.gserviceaccount.com`.
- Play Console, per app: **View app information (read-only)**.
  - Narrower alternative if only vitals, artifacts, tracks and releases are needed: **View app quality information (read-only)**.
  - Account-wide alternative: **View app information and download bulk reports (read-only)**.
- Add **View financial data** (app) only if the session must read sales data or call the Purchases API. Keep it off by default. [S7]
- Reviews can be viewed without "Reply to reviews". [S7]

### Tier (b): limited write - upload a build, release to internal/closed testing

- Service account, for example `play-test-release@...`.
- Play Console, per app: **View app information (read-only)** + **Release apps to testing tracks**.
- Add **Manage testing tracks and edit tester lists** only if the agent must change tester lists or track configuration.
- Do not grant "Release to production, exclude devices, and use Play App Signing".
- Limit that cannot be removed: this permission also covers the open testing track, which is public. [S7] Guard that in the broker or with human approval.
- The session also needs the upload keystore to sign the bundle (section 1.6), unless a separate build step signs it.
- Exactly which permissions each tool needs for an upload is tool-specific. Expo's guide lists a wider set including production release (section 6); whether EAS Submit works with only the tier (b) set is **not confirmed**. fastlane says you "may want to ... leave out some of the Releases permissions such as Release to production". [S18]

### Tier (c): production release / admin

- Service account, for example `play-prod-release@...`, issued only on explicit approval, shortest lifetime practical.
- Play Console, per app: tier (b) permissions + **Release to production, exclude devices, and use Play App Signing**; add **Manage store presence** if listings or pricing are changed in the same step.
- Keep **Admin (all permissions)** off service accounts if possible. It includes inviting users and changing permissions. If the broker must manage Play users by API (section 4.3), use a fourth, separate admin service account for that alone.
- Money-moving permissions (**Manage orders and subscriptions**: refunds, cancellations) belong on their own service account, not bundled with release.

---

## 4. Creating the credentials

### 4.1 By hand (human)

From the developer "Getting started" page [S1], with the key step from the Cloud docs [S9]:

1. Create a Google Cloud project in the Google Cloud Console (skip if one exists).
2. Enable the API: open the Google Play Developer API page in the Cloud Console and click **Enable**.
3. Cloud Console > **Service Accounts** > **Create service account**, follow the steps. Copy its email address.
4. Optional, only if a key file is really needed: on the service account, **Manage keys** > **Add key** > **Create new key** > **JSON**. [S18] [S21] Skip this for the impersonation pattern.
5. Play Console > **Users & Permissions** > **Invite new users**.
6. Paste the service account email, then "grant the necessary rights to perform actions" under App permissions and/or Account permissions. Optionally set an access expiry date. [S1] [S7]
7. Click **Invite user**.

The old linking step is gone. The page opens with: "Note: You no longer need to link your developer account to a Google Cloud Project in order to access the Google Play Developer API." [S1] The same page still uses the URL of "the API access page" (`.../console/developers/<id>/api-access`) as an example of where to read your Developer ID. Whether that page still exists in the console today: **not confirmed**.

The Developer ID (needed for the `users`/`grants` API) is the long number in the URL of almost any Play Console page. [S1]

### 4.2 gcloud commands (Google Cloud side)

```sh
# enable the API in the project
gcloud services enable androidpublisher.googleapis.com --project=PROJECT_ID            # [S16], service name from [S3]

# one service account per tier
gcloud iam service-accounts create play-read \
  --description="Play read-only" --display-name="Play read-only"                      # [S15]

# let the broker identity mint tokens for it (no key needed)
gcloud iam service-accounts add-iam-policy-binding \
  play-read@PROJECT_ID.iam.gserviceaccount.com \
  --member="serviceAccount:BROKER_SA@PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/iam.serviceAccountTokenCreator"                                       # [S6]

# mint a token (see scope caveat in 1.3)
gcloud auth print-access-token \
  --impersonate-service-account=play-read@PROJECT_ID.iam.gserviceaccount.com          # [S6]

# only if a key file is unavoidable
gcloud iam service-accounts keys create KEY_FILE \
  --iam-account=play-read@PROJECT_ID.iam.gserviceaccount.com                          # [S9]
```

The broker's `--member` can be `user:...` for a human or `serviceAccount:...` for a workload; both forms appear in the docs. [S6]

### 4.3 Can the Play Console grant be done by API? Yes

The Android Publisher API has `users` and `grants` resources. [S3] [S4] [S17] All require the `androidpublisher` scope.

**users** (account-level access) [S17] [S3]

| Method | HTTP |
|---|---|
| `users.create` | `POST /androidpublisher/v3/{parent=developers/*}/users` |
| `users.list` | `GET /androidpublisher/v3/{parent=developers/*}/users` |
| `users.patch` | `PATCH /androidpublisher/v3/{user.name=developers/*/users/*}` |
| `users.delete` | `DELETE /androidpublisher/v3/{name=developers/*/users/*}` |

`User` fields: `name` (`developers/{developer}/users/{email}`), `email`, `accessState` (`INVITED`, `INVITATION_EXPIRED`, `ACCESS_GRANTED`, `ACCESS_EXPIRED`), `expirationTime`, `partial`, `developerAccountPermissions[]`, `grants[]`. [S3]

`DeveloperLevelPermission` values [S3]:

- `CAN_VIEW_NON_FINANCIAL_DATA_GLOBAL` - view app information and download bulk reports (read-only)
- `CAN_VIEW_APP_QUALITY_GLOBAL` - view app quality information for all apps
- `CAN_VIEW_FINANCIAL_DATA_GLOBAL` - view financial data, orders, cancellation survey responses
- `CAN_MANAGE_PERMISSIONS_GLOBAL` - admin (all permissions)
- `CAN_MANAGE_PUBLIC_APKS_GLOBAL` - release to production, exclude devices, use Play App Signing
- `CAN_MANAGE_TRACK_APKS_GLOBAL` - release apps to testing tracks
- `CAN_MANAGE_TRACK_USERS_GLOBAL` - manage testing tracks and edit tester lists
- `CAN_MANAGE_PUBLIC_LISTING_GLOBAL` - manage store presence
- `CAN_MANAGE_DRAFT_APPS_GLOBAL` - create, edit, delete draft apps
- `CAN_MANAGE_ORDERS_GLOBAL` - manage orders and subscriptions
- `CAN_MANAGE_APP_CONTENT_GLOBAL` - manage policy pages
- `CAN_REPLY_TO_REVIEWS_GLOBAL` - reply to reviews
- `CAN_CREATE_MANAGED_PLAY_APPS_GLOBAL` - create and publish private apps
- `CAN_EDIT_GAMES_GLOBAL`, `CAN_PUBLISH_GAMES_GLOBAL` - Play Games Services projects
- `CAN_MANAGE_DEEPLINKS_GLOBAL` - manage deep link setup
- `CAN_VIEW_CONNECTED_APPS_GLOBAL`, `CAN_EDIT_CONNECTED_APPS_GLOBAL` - connected apps
- Deprecated: `CAN_SEE_ALL_APPS` (use `CAN_VIEW_NON_FINANCIAL_DATA_GLOBAL`), `CAN_CHANGE_MANAGED_PLAY_SETTING_GLOBAL`

**grants** (per-app access) [S17] [S4]

| Method | HTTP |
|---|---|
| `grants.create` | `POST /androidpublisher/v3/{parent=developers/*/users/*}/grants` |
| `grants.patch` | `PATCH /androidpublisher/v3/{grant.name=developers/*/users/*/grants/*}` |
| `grants.delete` | `DELETE /androidpublisher/v3/{name=developers/*/users/*/grants/*}` |

`Grant` fields: `name`, `packageName`, `appLevelPermissions[]`. [S4]

`AppLevelPermission` values [S4]:

- `CAN_VIEW_NON_FINANCIAL_DATA` - view app information (read-only)
- `CAN_VIEW_APP_QUALITY` - view app quality data (vitals, crashes)
- `CAN_VIEW_FINANCIAL_DATA` - view financial data
- `CAN_MANAGE_PERMISSIONS` - admin (all permissions)
- `CAN_MANAGE_PUBLIC_APKS` - release to production, exclude devices, use Play App Signing
- `CAN_MANAGE_TRACK_APKS` - release apps to testing tracks
- `CAN_MANAGE_TRACK_USERS` - manage testing tracks and edit tester lists
- `CAN_MANAGE_PUBLIC_LISTING` - manage store presence
- `CAN_MANAGE_DRAFT_APPS` - edit and delete draft apps
- `CAN_MANAGE_ORDERS` - manage orders and subscriptions
- `CAN_MANAGE_APP_CONTENT` - manage policy pages
- `CAN_REPLY_TO_REVIEWS` - reply to reviews
- `CAN_MANAGE_DEEPLINKS` - manage deep link setup
- Deprecated: `CAN_ACCESS_APP` (use `CAN_VIEW_NON_FINANCIAL_DATA`)

Caveats:

- "Permission changes may take up to 48 hours to propagate." [S3]
- `User.partial` is true when the caller cannot see all of a user's permissions (for example the caller does not manage all apps, or the user is the account owner); such users cannot be fully managed through the API. [S3]
- Which Play permission the caller needs to use `users`/`grants` (presumably admin) is not stated on the pages I read: **not confirmed**. The first admin identity has to be invited by a human in Play Console either way.

---

## 5. Rotate, revoke, audit

### 5.1 Rotate and revoke

| Action | How | Effect |
|---|---|---|
| Disable a key | `gcloud iam service-accounts keys disable KEY_ID --iam-account=SA --project=PROJECT_ID` | Key can no longer authenticate; can be re-enabled. "Disabling a service account key does not revoke short-lived credentials that were issued based on the key." [S19] |
| Delete a key | `gcloud iam service-accounts keys delete KEY_ID --iam-account=SA` | Permanent. Rotation is create new, switch, delete old. [S9] [S10] |
| Disable the service account | `gcloud iam service-accounts disable SA` | "applications will no longer have access to Google Cloud resources through that service account"; re-enable with `gcloud iam service-accounts enable`. This is the documented way to cut off already-issued short-lived tokens. [S20] [S19] |
| Delete the service account | `gcloud iam service-accounts delete SA` | Can be undeleted within 30 days, then gone for good. Google recommends disabling first. [S22] |
| Remove token-minting right | remove the `roles/iam.serviceAccountTokenCreator` binding | Broker can mint no new tokens. Tokens already issued stay valid until expiry. [S13] |
| Remove from Play | Play Console > Users and permissions > the user > **Remove user**; or `users.delete` / `grants.delete` by API | Removes Play access regardless of the Google Cloud side. [S7] [S17] Note the up-to-48-hour propagation warning. [S3] |
| Let access lapse | set the access expiry date in Play Console, or `User.expirationTime` | Access state becomes `ACCESS_EXPIRED`. [S7] [S3] |

- An issued access token cannot be revoked; it lives until it expires (1 hour by default). [S13] To stop a live token fast, disable the service account. [S19]
- Whether disabling the service account in Google Cloud immediately stops Play API calls with an already-issued token: the Cloud docs speak about "Google Cloud resources"; the Play API is not named. **Not confirmed.**
- Upload key rotation is separate: request an upload key reset in Play Console. [S8]

### 5.2 Audit: Google Cloud

- Key and account changes are Admin Activity audit logs. `CreateServiceAccountKey`, `DeleteServiceAccountKey`, `DisableServiceAccountKey`, `EnableServiceAccountKey`, `UploadServiceAccountKey` and `DisableServiceAccount` are listed under permission type `ADMIN_WRITE`, and "Methods that require an IAM permission with the type property value of ADMIN_WRITE generate Admin Activity audit logs." [S23]
  - Filter example: `protoPayload.methodName="google.iam.admin.v1.CreateServiceAccountKey"`. [S23]
- Token generation needs Data Access logs switched on: "IAM can generate audit logs when principals create short-lived credentials. To receive these audit logs, you must enable IAM audit logs for Data Access activity." [S24]
  - Each entry then records `protoPayload.authenticationInfo.principalEmail` (who minted the token) and `resource.labels.email_id` (the service account); method name `GenerateAccessToken`; log name `.../logs/cloudaudit.googleapis.com%2Fdata_access`. [S24]
- These logs show that a token was minted, not what it was used for in Play. Whether the Android Publisher API writes Cloud Audit Logs for calls made with the token: **not confirmed**.

### 5.3 Audit: Play Console Activity log

- "Using the Activity log, account owners can see changes made to Play Console by account users. The Activity log records information for the lifetime of the developer account." [S25]
- Who can see it: the account owner [S25]; and an admin whose Admin permission is "set to global" can "review changes made in Play Console using the Activity log". [S7] App-level admins are not given this.
- What each entry records: App, Item (page and section, "includes publishing and status changes"), Change (details), User (email address of the user that made the change), Date/Time. [S25]
- Up to 200 changes shown by default; filter by "App / developer account" and "Changed item". [S25]
- Whether changes made through the API by a service account appear in the Activity log under the service account's email: **not confirmed** (the page does not mention the API or service accounts).
- Whether the Activity log can be read by API or exported: **not confirmed**. No such resource is in the API reference resource list. [S17]
- It records changes. A log of read access: **not confirmed**.

---

## 6. CLI / MCP an agent would use, and environment variables

### 6.1 Official Play CLI

- **None found.** The developer documentation describes REST and client libraries only [S1] [S17]; a web search on 2026-12-12 returned only third-party command-line tools. Absence of an official CLI is not stated by Google, so strictly: **not confirmed**, none found.

### 6.2 fastlane `supply` / `upload_to_play_store` (third-party, widely used)

- Options: `json_key` - "The path to a Google credentials JSON file (Application Default, Workload Identity, or Service Account)"; `json_key_data` - "The raw content of a Google credentials JSON file (...)". [S18]
- Environment variables: `SUPPLY_JSON_KEY` (for `json_key`) and `SUPPLY_JSON_KEY_DATA` (for `json_key_data`); also `SUPPLY_PACKAGE_NAME`, `SUPPLY_TRACK`, `SUPPLY_VALIDATE_ONLY`. These names are in fastlane's source file, not spelled out on the docs page, which only says `fastlane action supply` lists the environment variables. [S26] [S18]
- `Appfile`: `json_key_file("path/to/your/play-store-credentials.json")`. [S18]
- Tracks: "production, beta, alpha, internal". [S18]
- Check a credential: `fastlane run validate_play_store_json_key json_key:/path/to/file.json`. [S18]
- fastlane's own advice is "We recommend Admin (all permissions)", with the option to leave out production release. [S18] That is broader than this document recommends.
- Because `json_key` accepts Application Default and Workload Identity credential files, a keyless setup is documented. Whether fastlane accepts a bare pre-minted access token: **not confirmed**.

### 6.3 EAS Submit (Expo)

- `eas.json` > `submit.<profile>.android.serviceAccountKeyPath`: "Path to the JSON file with Google Service Account Key used to authenticate with Google Play. The path can include environment variables, such as `$GOOGLE_SERVICE_ACCOUNT_KEY_PATH` ... If you omit this field, Expo Submit uses the key that is assigned to your app on Expo servers." [S27]
- Other options: `track` (production, beta, alpha, internal), `releaseStatus` (completed, draft, halted, inProgress), `rollout`. [S27]
- "Expo Services stores the key on your Expo account" when uploaded through the dashboard or `eas credentials`. [S28] That puts a long-lived key with a third party; a broker that wants to hold the credential itself should use `serviceAccountKeyPath` with a local file instead.
- EAS Submit is documented with a service account key only. Using it with a short-lived token or impersonation: **not confirmed**.
- Expo's setup guide tells you to grant: View app information (read-only), Edit and delete draft apps, Release to production..., Release apps to testing tracks, Manage testing tracks and edit tester lists, Manage store presence; and says Admin, financial data, orders and reply-to-reviews are not needed. [S21]

### 6.4 Gradle Play Publisher

- Third-party Gradle plugin. Mentioned only as such; not covered by vendor documentation read here.

### 6.5 Google client libraries and gcloud

- `GOOGLE_APPLICATION_CREDENTIALS`: path to a credential JSON file for Application Default Credentials. The file can be a service account key or a credential configuration file for Workload/Workforce Identity Federation. [S29]
- `gcloud auth application-default login --impersonate-service-account=SA --scopes=...` writes a local ADC file that impersonates a service account, with scopes you choose. [S29] This is the documented way to get client libraries to use impersonation with a specific scope.
- gcloud properties, each overridable by an environment variable of the form `CLOUDSDK_CATEGORY_PROPERTY` [S30]:
  - `auth/impersonate_service_account` -> `CLOUDSDK_AUTH_IMPERSONATE_SERVICE_ACCOUNT`: "all API requests will be made as the given service account ... without needing to create, download, or activate a key".
  - `auth/access_token_file` -> `CLOUDSDK_AUTH_ACCESS_TOKEN_FILE`: "A file path to read the access token. Use this property to authenticate gcloud with an access token."
  - The two full variable names follow from the documented naming rule; the page does not print them in full.
- gcloud has no Play commands; it only helps mint tokens and manage the service account. (No Play command group found in the pages read; not confirmed as a formal statement.)

### 6.6 Official MCP server

- **None found.** Google's own list of MCP servers (`github.com/google/mcp` README) has no entry mentioning Play. [S31] A web search on 2026-12-12 found only community MCP servers that wrap the Android Publisher API with a service account.

### 6.7 What a broker hands to a session

- Simplest keyless shape: the broker calls `generateAccessToken` for the tier's service account and gives the session a bearer token (for direct REST calls) that dies within the hour.
- Tools that insist on a JSON file (fastlane, EAS Submit) need either a key file or an ADC/Workload Identity credential file; a raw access token is not documented as an input for either (see 6.2, 6.3).

---

## Sources

All read 2026-12-12.

- [S1] https://developers.google.com/android-publisher/getting_started
- [S2] https://developers.google.com/android-publisher/authorization
- [S3] https://developers.google.com/android-publisher/api-ref/rest/v3/users (and https://developers.google.com/android-publisher/api-ref/rest/v3/users/create for path and scope)
- [S4] https://developers.google.com/android-publisher/api-ref/rest/v3/grants (and https://developers.google.com/android-publisher/api-ref/rest/v3/grants/create for path and scope)
- [S5] https://developers.google.com/identity/protocols/oauth2/scopes
- [S6] https://cloud.google.com/iam/docs/create-short-lived-credentials-direct
- [S7] https://support.google.com/googleplay/android-developer/answer/9844686?hl=en
- [S8] https://support.google.com/googleplay/android-developer/answer/9842756?hl=en
- [S9] https://cloud.google.com/iam/docs/keys-create-delete
- [S10] https://cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys
- [S11] https://cloud.google.com/resource-manager/docs/organization-policy/restricting-service-accounts
- [S12] https://cloud.google.com/iam/docs/workload-identity-federation
- [S13] https://cloud.google.com/docs/authentication/token-types
- [S14] https://cloud.google.com/sdk/gcloud/reference/auth/print-access-token
- [S15] https://cloud.google.com/iam/docs/service-accounts-create
- [S16] https://cloud.google.com/sdk/gcloud/reference/services/enable
- [S17] https://developers.google.com/android-publisher/api-ref/rest
- [S18] https://docs.fastlane.tools/actions/upload_to_play_store/
- [S19] https://cloud.google.com/iam/docs/keys-disable-enable
- [S20] https://cloud.google.com/iam/docs/service-accounts-disable-enable
- [S21] https://github.com/expo/fyi/blob/main/creating-google-service-account.md (the guide docs.expo.dev links to as "Creating a Google Service Account key")
- [S22] https://cloud.google.com/iam/docs/service-accounts-delete-undelete
- [S23] https://cloud.google.com/iam/docs/audit-logging
- [S24] https://cloud.google.com/iam/docs/audit-logging/examples-service-accounts
- [S25] https://support.google.com/googleplay/android-developer/answer/6053184?hl=en
- [S26] https://github.com/fastlane/fastlane/blob/master/supply/lib/supply/options.rb (fastlane source, for environment variable names only)
- [S27] https://docs.expo.dev/eas/json/
- [S28] https://docs.expo.dev/submit/android/
- [S29] https://cloud.google.com/docs/authentication/application-default-credentials
- [S30] https://cloud.google.com/sdk/gcloud/reference/config
- [S31] https://github.com/google/mcp (README)
- Also read for track names: https://developers.google.com/android-publisher/tracks
