# App Store Connect: credentials, scoping and least-privilege access

Research note for the credential broker design. Every source was read on **2026-12-12**; claims carry a tag such as [S2] that points at the numbered URL in "Sources" at the end. Where the vendor documentation is silent, or I could not load the page that would settle it, the text says **not confirmed**. Lines marked *Inference* are my reading of the docs, not a vendor statement.

Xcode is not installed on the machine this was researched from, so `xcrun altool --help`, `xcrun notarytool --help` and `xcodebuild -help` could not be run. Everything about those tools comes from Apple's web documentation only.

## Short answers

- **True read-only:** no role is read-only. Read-only is achieved per token: a JWT with a `scope` claim listing only `GET` requests [S2]. That only helps when the broker mints the JWT and the agent calls the REST API directly. Tools that take the `.p8` itself get the key's full role.
- **Short-lived:** yes for JWTs. 20 minutes maximum for most requests, and Apple suggests two minutes for a one-off request [S2]. The `.p8` key, app-specific passwords, certificates and APNs keys are all long-lived.
- **By hand:** the Account Holder requests API access once; an Account Holder or Admin generates each team key in the website and downloads the `.p8` (one download only) [S1][S3]. No key-creation API is documented.

---

## 1. Kinds of credential, and what each works with

### App Store Connect API keys

An API key has a public part Apple keeps and a private key you download as a file. You sign JWTs with the private key [S1]. Three values go with it: the private key file (`.p8`, named `AuthKey_<key id>.p8` [S9]), the **Key ID**, and for team keys the **Issuer ID** [S2].

| | Team key | Individual key |
|---|---|---|
| Access | "Access to all apps, with varying levels of access based on selected roles" [S1] | "Access and roles of the associated user" [S1] |
| App limits | "Team keys give access that's not isolated to a single app" [S1] | "individual key access is tied to the apps and permissions of the user" [S1] |
| Cannot do | — | "Individual keys aren't able to use Provisioning endpoints, access Sales and Finance, or `notaryTool`" [S1]. Sales and Finance endpoints "require a Team key" [S13] |
| JWT identity claim | `iss` = Issuer ID [S2] | `sub` = `user`; "Individual keys don't use the Issuer ID key `iss`, but do require the Subject key `sub`" [S2] |
| How many | "multiple API keys with any roles you choose" [S1] | "Each user can only have one active API key at a time" [S3] |

"App Store Connect API keys are unique to the App Store Connect API and you can't use them for other Apple services" [S1]. The one documented overlap is the notary service: "Use the same key to sign tokens for the notary service that you use for the App Store Connect API" [S12].

### The JWT

Header: `alg` `ES256`, `kid` the Key ID, `typ` `JWT`. Payload: `iss` (team) or `sub: "user"` (individual), `iat`, `exp`, `aud` = `appstoreconnect-v1`, and optional `scope` [S2]. Sent as `Authorization: Bearer <token>` [S2]. A token can be reused until it expires [S2].

### App-specific password with an Apple ID

A password generated at account.apple.com for one person's Apple Account, which must have two-factor authentication. Up to 25 active at once. All are revoked automatically when the main password changes [S14]. It is tied to a person, not a team, and has no role or scope of its own. What access it carries inside App Store Connect beyond upload and notarization: **not confirmed**.

### Separate secrets (not App Store Connect API credentials)

- **Signing certificates.** Development certificates "belong to individuals"; distribution certificates "belong to the team and only one type of each distribution certificate (with the exception of Developer ID certificates) is allowed per team" [S7]. Apple: "Do not share Apple Certificates outside of your organization" [S7]. The `.p12` export format is not described on the pages read: **not confirmed**.
- **Provisioning profiles.** Created in the developer account or via the API's Profiles endpoints [S6][S16]. A profile containing a revoked certificate becomes invalid [S8].
- **APNs keys.** A different `.p8`, created under Certificates, Identifiers & Profiles > Keys, with a 10-character Key ID, used with the Team ID as `iss` [S10][S11]. Can be Team Scoped or Topic Specific, and bound to Sandbox or Production [S10][S11]. Tokens must be refreshed "no more than once every 20 minutes and no less than once every 60 minutes" [S11]. An App Store Connect API key cannot stand in for an APNs key [S1].

### Which credential works with which tool

| Tool | Team API key | Individual API key | Pre-minted JWT | Apple ID + app-specific password |
|---|---|---|---|---|
| App Store Connect REST API | Yes [S2] | Yes, except Provisioning and Sales/Finance [S1] | Yes, this is the native form [S2] | No (JWT required [S5]) |
| Notary REST API | Yes [S12] | No ("or `notaryTool`" [S1]); for the REST API itself **not confirmed** | Yes [S12] | Not documented |
| `xcrun altool` (upload/validate) | `--apiKey` + `--apiIssuer` [S9] | **not confirmed** (the guide says `--apiIssuer` is required with `--apiKey` [S9]) | Not documented | `-u` / `-p` [S9] |
| `xcrun notarytool` | `--key`, `--key-id`, `--issuer` [S15] | No [S1] | Not documented | `--apple-id`, `--team-id`, `--password` [S15][S17] |
| Transporter CLI (`iTMSTransporter`) | `-apiKey` + `-apiIssuer` [S18] | **not confirmed** | `-jwt` [S18] | `-u` / `-p`; app-specific password required with two-factor [S18] |
| Transporter macOS app | **not confirmed** (help page not loaded) | **not confirmed** | **not confirmed** | **not confirmed** |
| `xcodebuild` (`-authenticationKeyPath`, `-authenticationKeyID`, `-authenticationKeyIssuerID`) | **not confirmed** from Apple web documentation. No documentation page was found; the flags appear only in forum posts quoting `xcodebuild -help`. Verify with `xcodebuild -help` on a machine with Xcode | **not confirmed** | **not confirmed** | **not confirmed** |
| fastlane | Yes: `app_store_connect_api_key`, or `api_key_path` / `api_key` on actions [S19][S20][S21] | Yes: `issuer_id` "should be nil if the key is individual API key" [S20]; cannot do provisioning [S19] | Not documented | Upload of the binary only [S22] |
| EAS Submit | Yes [S23] | Yes, "works only with Expo Submit and Expo Metadata" [S23] | Not documented | Yes [S23] |

Notes on the table:

- Apple's help says of Transporter: "You can use the same JWTs that you use for the API to upload your binary" [S4].
- fastlane's API key support by tool: pilot, deliver, sigh, cert, match, precheck, download_dsyms, app_store_build_number yes; produce and pem no [S19]. "It is highly recommended to create a Team Key, as it is required for any provisioning-related API access" [S19].
- An app-specific password in fastlane works only for `upload_to_app_store`/`deliver` and `upload_to_testflight`/`pilot`/`testflight` binary uploads; metadata changes and distributing to testers need another method [S22].
- `altool` can no longer notarize: "the Apple notary service no longer supports `altool` from November 1, 2023" [S17]. The "Using altool" guide itself is version 1.3 with a 2022 copyright, and marks `--upload-app` as deprecated in favour of `--upload-package` [S9].

---

## 2. Scoping

### Roles

"The roles that apply to keys are the same roles that apply to users on your team" [S1]. The user roles are Account Holder, Admin, Finance, App Manager, Developer, Marketing, Sales and Customer Support [S24]. The API's `UserRole` type also lists additional permissions: Access to Reports (marked deprecated), Create Apps, Cloud Managed Developer ID, Cloud Managed App Distribution, Generate Individual Keys [S25].

**Exactly which roles the "Access" menu offers when generating a team key: not confirmed.** Neither the developer documentation [S1] nor App Store Connect Help [S3] lists them. Account Holder is a single person's role, so it is presumably not offered (*Inference*). A developer-forum user report says Customer Support is not offered for team keys; that is not vendor documentation.

Once generated, "you can't edit its name or access level. If you need to make changes, revoke the key and generate a new one" [S3].

### What each role can do

From Apple's role matrix for users [S6]. "CIP" means the user must also be granted access to Certificates, Identifiers & Profiles. Whether a *team key* with the App Manager or Developer role has that CIP grant is **not confirmed**. fastlane's docs state that "The 'Developer' role will allow builds to be uploaded but will not allow updating of build information and testers" [S21].

| Capability | Admin | App Manager | Developer | Marketing | Customer Support | Sales | Finance |
|---|---|---|---|---|---|---|---|
| Upload builds | Yes | Needs CIP | Needs CIP | — | — | — | — |
| Manage TestFlight builds | Yes | Yes | Read-only | Read-only | — | — | — |
| Manage external TestFlight groups and add builds | Yes | Yes | Read-only | Read-only | — | — | — |
| Manage internal TestFlight groups and add builds | Yes | Yes | Yes | Yes | — | — | — |
| Create app versions | Yes | Yes | — | Yes | — | — | — |
| Submit apps (for review) | Yes | Yes | — | — | — | — | — |
| Edit App Store details (metadata) | Yes | Yes | — | Yes | Yes | — | — |
| Edit app pricing and availability | Yes | Yes | — | Read-only | — | — | — |
| Respond to App Review | Yes | Yes | Read-only | Read-only | — | — | — |
| View ratings and reviews | Yes | Yes | Yes | Yes | Yes | — | — |
| Respond to customer reviews | Yes | — | — | — | Yes | — | — |
| Create app records | Yes | Yes | Needs "create apps" grant | Needs "create apps" grant | — | — | — |
| Remove and restore apps | Yes | — | — | — | — | — | — |
| Manage Users and Access | Yes | Limited | — | — | — | — | — |
| Generate API keys | Yes | — | — | — | — | — | — |
| Manage webhooks | Yes | Yes | — | — | — | — | — |
| Create/revoke development certificates | Yes | Needs CIP | Needs CIP | — | — | — | — |
| Create/revoke distribution certificates | Yes | Needs CIP | — | — | — | — | — |
| Create Developer ID certificates | — (Account Holder only) | — | — | — | — | — | — |
| Create/delete distribution provisioning profiles | Yes | Needs CIP | — | — | — | — | — |
| Create development provisioning profiles | Yes | Needs CIP | Xcode automatic signing only | — | — | — | — |
| Download provisioning profiles | Yes | Needs CIP | Needs CIP | — | — | — | — |
| Register App IDs / add device UDIDs | Yes | Needs CIP | Xcode automatic signing only | — | — | — | — |
| Create keys (APNs etc.) | Yes | Needs CIP | — | — | — | — | — |
| Notarize software | Yes | Yes | Yes | — | — | — | — |
| Use Xcode Cloud | Yes | Yes | Read access only | — | — | — | — |
| View app analytics, sales and trends | Yes | — | — | — | — | Yes | Yes |
| View sales and trends reports | Yes | — | — | — | — | Needs reports access | Yes |
| View payments and financial reports | Yes | — | — | — | — | — | Yes |
| Manage Business | Yes | — | — | — | — | — | Yes |

Account Holder has every row. Only the Account Holder can accept legal agreements, renew membership, transfer apps, create Developer ID certificates, and request access to the App Store Connect API [S6][S24].

Note that Apple's separate page on creating APNs-type keys says "Required role: Account Holder or Admin" [S10], which is stricter than the matrix row "Create keys" above. The two pages disagree; treat it as Admin-only until tested.

### Can a key be limited to one app?

- **Team keys: no.** "Team API keys are applied across all apps, so app access can't be limited for an API key" [S3]. "Team API keys can access all apps, regardless of their role" [S1].
- **Individual keys: only through the user.** They carry "the access and roles of the associated user" and are "tied to the apps and permissions of the user" [S1]. *Inference:* a dedicated App Store Connect user restricted to one app, with one individual key, is the only documented route to a per-app credential. It costs one user account per app scope (one active individual key per user [S3]) and loses Provisioning, Sales/Finance and notarytool [S1]. Admin and Finance users cannot be app-limited ("Access can't be limited to certain apps" [S6]).

### Is any role truly read-only?

No. Every role has at least one write capability in the matrix except **Sales**, which only views analytics and sales data [S6] and so sees nothing about builds, TestFlight or app metadata. Developer is "read-only" on several rows but can still upload builds, manage internal TestFlight groups and create in-app purchases [S6]. Read-only access to app and build data has to be imposed by the JWT `scope` claim.

### JWT lifetime

- "Tokens that expire more than 20 minutes into the future are not valid except for resources listed in" the long-lived section [S2]. Lifetime is `exp` minus `iat` [S2].
- Apple's guidance: "an appropriate lifetime for a token you use for a one-off request is two minutes"; 20 minutes for a long-running process, and "consider generating a new token periodically ... instead of issuing tokens with longer lifetimes" [S2].
- **Exception, up to six months**, only if all three hold: "The token defines a scope. The scope only includes GET requests. The resources in the scope allow long-lived tokens." The listed resources are: build actions, build runs, git references, issues, macOS versions, products, providers, power and performance metrics and logs, pull requests, repositories, test results, workflows, Xcode versions [S2]. These are mostly Xcode Cloud resources.

### The JWT `scope` claim

- `scope` is "A list of operations you want App Store Connect to allow for this token; for example, `GET /v1/apps/123`" and is optional [S2].
- "The scope claim is an array of strings, each representing a request. Each scope entry includes: The HTTP `GET` method; The URL path, for example, `/v1/apps` or `/v1/ciWorkflows/1234`; The optional URL query string, for example, `?filter[platform]=IOS`" [S2].
- "App Store Connect rejects a token with a scope claim if none of the scope entries match the attempted request" [S2].
- "The order of query parameters isn't important. Additionally, App Store Connect ignores the following query parameters when it checks the scope: `limit`, `cursor`, and `sort`" [S2].
- With the example scope `GET /v1/apps?filter[platform]=IOS`, the token "only allows you to fetch a list of iOS apps ... if you use the `filter[platform]=IOS` query parameter" [S2]. So a query string in a scope entry is matched, not just the path.
- "You can use a JWT without a `scope` for any request as long as the role of the API key allows it" [S2].
- Purpose, in Apple's words: "If you unintentionally share a token with an unauthorized party, a limited scope reduces the requests that a potential attacker can make" [S2].

This is the mechanism the broker should build on: hold the `.p8`, and hand an agent a JWT that lists the exact `GET` requests it asked for and expires in a few minutes. A scope entry naming a specific resource id (`GET /v1/apps/123`) is the only documented per-app restriction on a team key.

### What cannot be scoped

- **Non-GET operations.** The documentation describes scope entries only with the `GET` method [S2]. Whether a scope entry such as `POST /v1/...` is accepted is **not confirmed**. Plan on write tokens being unscoped: limited only by the key's role and the 20-minute lifetime.
- **Wildcards or path prefixes in scope entries: not confirmed.** The docs show only exact paths [S2].
- **The key itself.** Role is fixed at creation [S3]; a team key always reaches all apps [S3]; a key has no expiry date in the docs (**not confirmed** either way) and stays valid until revoked [S26].
- **Anything a tool signs for itself.** `altool`, `notarytool`, fastlane and EAS take the `.p8` (or its path) and mint their own tokens [S9][S15][S19][S23], so the agent holds the full key and no scope applies. The documented exception is Transporter's `-jwt`, which takes a token the broker minted [S18]. *Inference:* an upload is not a `GET`, so a Transporter upload token would be unscoped but could still be very short-lived; whether an upload completes inside one token's 20-minute lifetime is **not confirmed**.
- **Notary API tokens.** Scope support on the notary service is **not confirmed**; the doc only says to expire tokens after "for example, 20 minutes" [S12].
- **App-specific passwords.** No role, no scope, no expiry; valid until revoked or the Apple Account password changes [S14].
- **Signing certificates, provisioning profiles, APNs keys.** These are not governed by API key roles at all. APNs keys have their own limits: Team Scoped or Topic Specific, and Sandbox or Production [S10][S11].

---

## 3. Recommended credentials per tier

The broker should hold `.p8` files and never hand one to an agent when a minted JWT will do.

### (a) Read-only investigation

- **Key:** one team key with the **Developer** role (lowest role that can see builds and TestFlight state; read-only on several TestFlight and App Review rows [S6]). Held by the broker only.
- **Token:** broker mints a JWT with `scope` listing only the `GET` requests needed, lifetime about two minutes for one-off calls, never more than 20 [S2]. Pin resource ids in the path where possible (`GET /v1/apps/<id>`).
- **Reports:** sales and finance downloads need a team key [S13] with Sales or Finance (or Admin) [S6]. Use a second, separate team key with the **Sales** role, again handing out GET-scoped JWTs. Which role the reports endpoints demand per endpoint is **not confirmed**.
- **Not suitable:** an app-specific password (cannot be read-only), or giving the agent the `.p8`.
- **Caveat:** a Developer key is still write-capable if the `.p8` leaks. Read-only holds only as long as the agent sees tokens, not the key.

### (b) Limited write: upload a build to TestFlight

- **Key:** a second team key with the **Developer** role. Developer can upload builds and manage internal TestFlight groups, but cannot submit for review, edit App Store metadata or manage external groups [S6]. Released only on approval.
- **Preferred delivery:** broker mints a short unscoped JWT and the agent runs Transporter with `-jwt` [S18][S4], so the agent never holds the key.
- **If the tool needs the key file** (fastlane, EAS Submit, `altool`): give the `.p8` for the duration of the job in a private directory, then remove it. Accept that for that window the agent has the full Developer role across all apps [S3]. If that is too broad, use a dedicated single-app user's **individual key** (*Inference* from [S1][S3]); fastlane and EAS both support individual keys for submission [S20][S23].
- **If testers or build info must be updated after upload:** fastlane says that needs **App Manager** or Admin [S21]. That moves the job to tier (c).
- **Signing is separate.** The build must already be signed; the distribution certificate and profile are their own secrets with their own approval.

### (c) Full / production

- **Submit for App Review, edit metadata, external TestFlight:** team key with **App Manager** [S6]. Per-use approval, unscoped JWT, shortest workable lifetime.
- **Certificates and profiles via the API:** team key only (individual keys cannot use Provisioning endpoints [S1]). **Admin** is the role the matrix gives full certificate and profile rights without an extra grant; App Manager needs the CIP grant [S6], and whether a key can carry that grant is **not confirmed**. Developer ID certificates cannot be created by API at all: "You can only create Developer ID certificates for macOS through the Apple Developer website or Xcode" [S16], and only by the Account Holder [S6].
- **Users and access:** team key with **Admin** ("keys with the Admin role have broad permissions and can do things like create new users and delete users" [S1]).
- **Notarization:** team key (Developer or higher can notarize [S6]) via `notarytool` or the notary API [S12][S15].
- Keep the Admin key separate from the App Manager key, and expect to revoke and regenerate rather than edit [S3].

---

## 4. Creating credentials

### One-time: request API access

"To get started, the Account Holder must request access to the API in App Store Connect." Users and Access > Integrations > Request Access, agree to the terms, Submit. "Once submitted, your request is reviewed and approved on a case-by-case basis" [S3].

### Team key

Required role: Account Holder or Admin [S3] ("you must have an Admin account" [S1]).

1. Users and Access > **Integrations** tab > **App Store Connect API** in the left column [S1].
2. Select the **Team Keys** tab [S1].
3. Click **Generate API Key**, or the add (+) button if a key already exists [S1][S3].
4. Enter a name. "The name is for your reference only and isn't part of the key itself" [S1].
5. Under **Access**, select the role [S1].
6. Click **Generate** [S1].
7. Click **Download API Key** next to the new key. "The private key is available for download a single time." "The download link only appears if you haven't downloaded the private key. Apple doesn't keep a copy of the private key" [S1].
8. Copy the **Key ID** (hover next to the key, Copy Key ID) and the **Issuer ID** (top of the same page) [S2].

### Individual key

Required role: Account Holder, Admin, App Manager, Customer Support, Developer, or Marketing. "All App Store Connect users can generate and revoke API keys for individual use by default, unless an Admin or Account Holder has revoked this ability" [S3]. It depends on the **Generate Individual API Keys** permission, which an Admin can grant or remove under Users and Access > People > the user > Additional Resources [S1][S3].

1. Click your username (top right) > Edit Profile [S3].
2. Under Individual API Key, click Generate (the button is labelled "Generate Key" in Help [S3] and "Generate API Key" in the developer docs [S1]).
3. Download once; "API keys are private and can only be downloaded once" [S3].

### Can keys be created by CLI or API?

Apple's documentation describes key creation only through the App Store Connect website [S1][S3]. The API's topic list (App Store, TestFlight, Game Center, Provisioning, Xcode Cloud, Webhooks, Reporting, Users and Access, Alternative App Distribution) shows no resource for API keys [S5]. So: console-only as documented; that no undocumented endpoint exists is **not confirmed**.

One third-party note: Expo's docs say "When EAS CLI generates a key for you, it creates a team key" after you log in with your Apple Developer account [S23]. That is Expo's tool acting through an Apple ID login, not a documented Apple API.

### Certificates and profiles

- **Website:** Certificates, Identifiers & Profiles in the developer account. "You can create and revoke certificates using either Xcode or your developer account" [S7]. "Only the Account Holder or Admin role can create distribution certificates" [S7] (the matrix also allows App Manager with the CIP grant [S6]; the two pages differ).
- **API:** `POST /v1/certificates` creates a certificate from a certificate signing request; `GET /v1/certificates`, `GET /v1/certificates/{id}`, `PATCH /v1/certificates/{id}`, and `DELETE /v1/certificates/{id}` to revoke [S16]. Profiles have equivalent endpoints (`POST /v1/profiles`) under Provisioning [S5][S27]. These need a team key [S1]. The endpoint pages do not state which key roles are allowed (the 403 text is only "Request not authorized") [S27]: **not confirmed**; use the matrix in section 2 as the working assumption.
- **APNs keys:** website only as documented. Certificates, Identifiers & Profiles > Keys > add (+), name it, tick the service, configure environment and Team Scoped or Topic Specific, Confirm, Download. Required role Account Holder or Admin. The `.p8` can be downloaded once [S10]. An API for creating them is **not confirmed**.
- **App-specific password:** account.apple.com > Sign-In and Security > App-Specific Passwords > Generate [S14]. Website only, by the person who owns the Apple Account.

---

## 5. Rotation, revocation and audit

### API keys

- There is no rotate operation and no edit. Rotation is: generate a new key, switch over, revoke the old one [S3].
- **Revoking a team key** (Account Holder or Admin): Users and Access > Integrations > Team Keys > Edit > select keys > Revoke Key > confirm [S3]. (The developer doc still calls the tab "Keys" [S26].)
- **Revoking an individual key:** the owner from their profile, or an Admin from Individual Keys on the same page [S3][S26].
- **Permanent:** "Once you revoke an API key, you can't reinstate it" [S26].
- **Effect:** "A revoked API key denies access to the App Store Connect API on your organization's behalf" [S26]. The docs do not say how quickly this takes effect or whether a JWT already signed with the key stops working before its `exp`: **not confirmed**. Assume up to 20 minutes of residual validity until tested.
- **Visibility:** "Revoked keys are displayed for 30 days on the API Keys page under the Revoked heading" [S26][S3].
- **Expiry:** no automatic key expiry is mentioned anywhere in the docs read: **not confirmed**.

### Other secrets

- **Certificates:** Certificates, Identifiers & Profiles > Certificates > select > Revoke (Account Holder or Admin) [S8], or `DELETE /v1/certificates/{id}` [S16]. "Provisioning profiles that contain a revoked certificate become invalid" [S8].
- **APNs keys:** Keys > select > Revoke. "If you revoke a key, it becomes invalid and affects any services that use the key" [S28]. Apple advises closing existing HTTP/2 connections to APNs afterwards [S11].
- **App-specific passwords:** remove one or Revoke All at account.apple.com; all are revoked when the Apple Account password is changed or reset [S14].

### Audit

- **Last-used on keys: not confirmed.** Neither the developer docs [S1][S26] nor App Store Connect Help [S3] mentions a last-used field. A "Last Used" column is mentioned only in developer-forum user posts, which are not vendor documentation.
- **Activity or audit log of API calls: not confirmed.** No such log is described in the pages read. The API's Webhooks section covers "notifications from App Store about your apps and their statuses" [S5], not key usage.
- **Indirect signal:** every API response carries `X-Rate-Limit` with `user-hour-lim` and `user-hour-rem`, and "The limits apply to requests you send using the same API key" [S29]. *Inference:* an unexpected drop in `user-hour-rem` shows someone else is using the key, but it identifies nothing.
- **Consequence for the broker:** it must keep its own log of every JWT minted (key id, scope, lifetime, requesting session), because Apple's side gives no documented record. One key per tier also makes any Apple-side signal attributable to a tier.

---

## 6. CLIs, MCP, and what each reads

### `xcrun altool` (upload and validate) [S9]

- API key: `--apiKey <key id>` and `--apiIssuer <issuer id>`. "`--apiIssuer` is required if you specify `--apiKey`."
- Key file location: "you can specify the directory where your authentication key is located by using: The environment variable `$API_PRIVATE_KEYS_DIR`; A user default `API_PRIVATE_KEYS_DIR`, as specified by this command line option: `-API_PRIVATE_KEYS_DIR <directory>`."
- Default search paths: Apple's TN3147 says "`altool` uses the key ID to search for the key's `.p8` file. For example, it might find a key file at `~/.appstoreconnect/private_keys/AuthKey_T9GPZ92M7K.p8`" [S15]. The full ordered list for `altool` is **not confirmed** on the web; the same list is documented for Transporter (below).
- Apple ID: `-u <username>` and `-p <password>`. `-p @keychain:<item>` reads a keychain item; `-p @env:<VAR>` reads an environment variable; if `-p` is omitted the password "will be read from stdin". `--store-password-in-keychain-item <name>` saves one.
- Commands: `--validate-app`, `--upload-package` (needs `--apple-id`, `--bundle-id`, `--bundle-short-version-string`, `--bundle-version`, and `--asc-public-id` for multi-provider accounts), `--upload-app` (deprecated), `--list-apps`, `--list-providers`. `--output-format xml|json|normal`.
- `--auth-string` and individual-key use: **not confirmed** (not in the web guide; check `xcrun altool --help`).

### `xcrun notarytool` [S15][S17]

- API key: `--key <path to .p8>`, `--key-id <key id>`, `--issuer <issuer uuid>`. "There's no need to supply your Apple ID because `notarytool` works that out based on the issuer." Team keys only [S1].
- Apple ID: `--apple-id`, `--team-id`, `--password <app-specific password>`.
- Keychain profile: `xcrun notarytool store-credentials <PROFILE> --apple-id ... --team-id ...` (prompts for the password), then `--keychain-profile <PROFILE>` on later commands. Stored in the data protection keychain unless `--keychain <file>` is given. "this technique also works with an App Store Connect API key. See the `notarytool` help for the details"; the exact `store-credentials` flags for a key are **not confirmed** from the web.
- Environment variables read by `notarytool`: **not confirmed**.
- Subcommands seen in the docs: `submit` (`--wait`, `--webhook`), `history`, `log`, `store-credentials`.

### Transporter CLI (`iTMSTransporter`) [S18]

- `-jwt <JWT>`: "You can use this option in place of the `-apiKey`/`-apiIssuer` pair." `-u`, `-p` and `-asc_provider` are not allowed with it.
- `-apiKey <key id>` with `-apiIssuer <issuer id>`. Transporter searches, in order: `<current directory>/private_keys`, `<user_home>/private_keys`, `<user_home>/.private_keys`, `<user_home>/.appstoreconnect/private_keys`, for `AuthKey_<apiKey value>.p8`.
- `-u <username>` and `-p <password>`; `-p @env:VAR` or `-p @file:/path.txt`. With two-factor authentication "you must create an app-specific password".
- Runs on macOS, Linux and Windows (`/usr/local/itms/bin/iTMSTransporter` on Linux).

### `xcodebuild`

`-allowProvisioningUpdates`, `-authenticationKeyPath`, `-authenticationKeyID`, `-authenticationKeyIssuerID`: **not confirmed** from official Apple web documentation. No documentation page describing them was found; they surface only in forum threads quoting the tool's own help. Run `xcodebuild -help` on a Mac with Xcode before relying on them.

### fastlane [S19][S20][S21][S22]

- Action `app_store_connect_api_key` parameters: `key_id`, `issuer_id` (nil for an individual key), `key_filepath`, `key_content`, `is_key_content_base64` (default `false`), `duration` (default `500`, maximum `1200` seconds), `in_house` (default `false`), `set_spaceship_token` (default `true`). It sets `lane_context[SharedValues::APP_STORE_CONNECT_API_KEY]`.
- JSON key file, passed as `api_key_path` (CLI `--api_key_path`): fields `key_id`, `issuer_id`, `key` (the `.p8` contents), optional `duration` and `in_house`. The hash form (`api_key`) uses `filepath` or `key`.
- Environment variable names for those parameters (`APP_STORE_CONNECT_API_KEY_KEY_ID`, `_ISSUER_ID`, `_KEY`, `_KEY_FILEPATH`, `APP_STORE_CONNECT_API_KEY_PATH`): **not confirmed**. The published docs pages have no environment-variable column; they say to run `fastlane action app_store_connect_api_key` to see the full documentation. The only one shown on the web is `ENV["APP_STORE_CONNECT_API_KEY"]` set to the key JSON in an example [S19].
- `FASTLANE_APPLE_APPLICATION_SPECIFIC_PASSWORD`: confirmed. `pilot`/`upload_to_testflight` use it "to upload a binary if both the `skip_waiting_for_build_processing` and `apple_id` options are set" [S21].
- `FASTLANE_SESSION` (pre-generated Apple ID session from `spaceauth`) and `SPACESHIP_2FA_SMS_DEFAULT_PHONE_NUMBER`: confirmed [S22]. Sessions last roughly a day to a month and are region-bound [S22].
- `FASTLANE_USER` / `FASTLANE_PASSWORD`: **not confirmed** on the pages read (the Apple ID is shown as the `username` parameter or `-u`).
- Hazard for a shared machine: "fastlane will temporarily save the upload credentials in `$HOME/.appstoreconnect/private_keys/`. Any other files in that directory will be deleted upon upload completion" [S21]. Do not let the broker store keys in that directory.
- Enterprise accounts: `in_house` must be set by hand because "The App Store Connect API does not yet have the ability to determine if the team is App Store or Enterprise" [S19].

### EAS Submit (Expo) [S23][S30][S31]

- `eas.json` > `submit.<profile>.ios`: `ascApiKeyPath` (path to the `.p8`), `ascApiKeyIssuerId` (omit for an individual key), `ascApiKeyId`, `ascAppId`, `appleId`, `appleTeamId`. The three key fields may reference environment variables, e.g. `$ASC_API_KEY_PATH`, `$ASC_API_KEY_ISSUER_ID`, `$ASC_API_KEY_ID` [S30].
- App-specific password: `EXPO_APPLE_APP_SPECIFIC_PASSWORD`, with `appleId` in `eas.json` or `EXPO_APPLE_ID` [S23][S30].
- `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID`, `EXPO_ASC_ISSUER_ID`, `EXPO_APPLE_TEAM_ID`, `EXPO_APPLE_TEAM_TYPE`: documented for **`eas build`** on CI (repairing iOS credentials), and "This ASC API key must be a team key" [S31]. That `eas submit` reads these same variables is **not confirmed**.
- `EXPO_TOKEN`: the Expo account token, required for non-interactive runs [S23]. This is an Expo credential, separate from anything Apple.
- Default behaviour stores the key with Expo: without your own credentials, non-interactive submit "use[s] the key assigned to your app" [S23]. *Inference:* that puts the `.p8` on a third party's servers; for a broker, prefer the bring-your-own `ascApiKeyPath` route.
- Which role the key needs: the Expo page does not say: **not confirmed**.

### MCP

- **No official Apple MCP server for App Store Connect was found.** Search results were all third-party projects. Treat as none / **not confirmed**.
- Apple does ship an MCP server for **Xcode** (Xcode 26.3 and later): external agents connect with `xcrun mcpbridge`, after the user enables it under Xcode > Settings > Intelligence > Model Context Protocol [S32]. It gives access to the Xcode project and actions such as building. Whether it exposes any App Store Connect operation (upload, TestFlight) is **not confirmed**.

---

## Sources

All read 2026-12-12. Apple documentation pages were read through their JSON form (`https://developer.apple.com/tutorials/data/documentation/<path>.json`); the URLs below are the human-readable pages.

- [S1] https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api
- [S2] https://developer.apple.com/documentation/appstoreconnectapi/generating-tokens-for-api-requests
- [S3] https://developer.apple.com/help/app-store-connect/get-started/app-store-connect-api
- [S4] https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds
- [S5] https://developer.apple.com/documentation/appstoreconnectapi
- [S6] https://developer.apple.com/help/account/access/roles (also served at https://developer.apple.com/support/roles/)
- [S7] https://developer.apple.com/help/account/certificates/certificates-overview
- [S8] https://developer.apple.com/help/account/certificates/revoke-a-certificate
- [S9] https://help.apple.com/asc/appsaltool/ (topics "Validate and upload your app binary files with altool" and "Run other general commands")
- [S10] https://developer.apple.com/help/account/keys/create-a-private-key
- [S11] https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns
- [S12] https://developer.apple.com/documentation/notaryapi/submitting-software-for-notarization-over-the-web
- [S13] https://developer.apple.com/documentation/appstoreconnectapi/sales-and-finance
- [S14] https://support.apple.com/en-us/102654
- [S15] https://developer.apple.com/documentation/technotes/tn3147-migrating-to-the-latest-notarization-tool
- [S16] https://developer.apple.com/documentation/appstoreconnectapi/certificates
- [S17] https://developer.apple.com/documentation/security/customizing-the-notarization-workflow
- [S18] https://help.apple.com/itc/transporteruserguide/ (topics "Specify options and values", "App upload using API Key on Linux", "App upload using JWT on Linux")
- [S19] https://docs.fastlane.tools/app-store-connect-api/
- [S20] https://docs.fastlane.tools/actions/app_store_connect_api_key/
- [S21] https://docs.fastlane.tools/actions/upload_to_testflight/
- [S22] https://docs.fastlane.tools/getting-started/ios/authentication/
- [S23] https://docs.expo.dev/submit/ios/
- [S24] https://developer.apple.com/help/app-store-connect/reference/account-management/role-permissions
- [S25] https://developer.apple.com/documentation/appstoreconnectapi/userrole
- [S26] https://developer.apple.com/documentation/appstoreconnectapi/revoking-api-keys
- [S27] https://developer.apple.com/documentation/appstoreconnectapi/post-v1-profiles
- [S28] https://developer.apple.com/help/account/keys/revoke-edit-and-download-keys
- [S29] https://developer.apple.com/documentation/appstoreconnectapi/identifying-rate-limits
- [S30] https://docs.expo.dev/eas/json/
- [S31] https://docs.expo.dev/build/building-on-ci/
- [S32] https://developer.apple.com/documentation/xcode/giving-external-agents-access-to-xcode
