# Credentials for smaller services

For each service: the credential types, whether a read-only or scoped credential exists and how to create it, and how to revoke. Every claim was read from the cited page on **2026-12-12**. "Not confirmed" means the official page read did not say.

| Service | Read-only credential possible? |
|---|---|
| Jira Cloud | Yes — API token with scopes, or OAuth with `read:` scopes |
| ClickUp | No — tokens carry the user's access; only workspace selection on OAuth |
| Klaviyo | Yes — Read-Only or Custom private key |
| Mailchimp Marketing | No — a key grants full account access, bounded by the creating user's role |
| Mailchimp Transactional | Partly — a key can be limited to chosen endpoints and IPs; no read-only switch |
| Mixpanel | Partly — a service account takes a role; the lowest (Consumer) is not strictly read-only |
| Shopify | Yes — pick only `read_*` Admin API scopes |
| OpenAI | Yes — "Read only" or "Restricted" project key |
| Google Gemini | No — restrictions limit which API and which callers, not read versus write |

---

## Jira Cloud

- **Types:** API token (unscoped), API token with scopes, OAuth 2.0 (3LO).
- **API token:** https://id.atlassian.com/manage-profile/security/api-tokens > **Create API token** > name > expiry. "Token expiration is 1 to 365 days"; the default is one year. Used as HTTP basic auth, email plus token.
- **Scoped token (the read-only route):** same page > **Create API token with scopes** > name > expiry > choose the app (Jira or Confluence) > choose scopes > **Create**. Shown once.
- **Scoped tokens use a different base URL:** `https://api.atlassian.com/ex/jira/{cloudId}`, not the site URL.
- **OAuth 2.0 (3LO):** developer.atlassian.com > profile icon > **Developer console** > **Create** > **OAuth 2.0 integration**; set a callback URL under Authorization and add scopes under Permissions.
- **Read-only scopes:** classic `read:jira-work` (read project and issue data, search) and `read:jira-user`. Write is `write:jira-work`; admin is `manage:jira-project` and `manage:jira-configuration`. Granular scopes such as `read:issue:jira` exist; Atlassian says to use them "only when you can't use classic scopes".
- **OAuth refresh:** add `offline_access` to get a rotating refresh token; it expires after 90 days without use.
- **Whether an unscoped token carries all of the user's permissions:** not confirmed from the page read.
- **CLI/API to create tokens:** not confirmed.
- **Revoke:** same API tokens page > **Revoke** beside the token, or **Revoke all API tokens**. "When you revoke a token it no longer works and we permanently remove it from your account." For OAuth, an admin can uninstall the app; the steps for a user to withdraw consent are not confirmed.

Sources: https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/ , https://developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/ , https://developer.atlassian.com/cloud/jira/platform/scopes-for-oauth-2-3LO-and-forge-apps/

## ClickUp

- **Types:** personal API token, OAuth app (authorization-code grant).
- **Personal token:** avatar (upper right) > **Settings** > **Apps** > **API Token** > **Generate**. Begins `pk_`. "Personal tokens never expire." Sent as the raw `Authorization` header, with no `Bearer`.
- **OAuth app:** Settings > **Apps** > **Create new app** > name and redirect URL; gives a `client_id` and `secret`. "Only Workspace owners or admins can create OAuth apps."
- **OAuth endpoints:** authorize at `https://app.clickup.com/api`; exchange at `https://api.clickup.com/api/v2/oauth/token`. "The access token currently does not expire. This is subject to change."
- **Read-only or scoped:** none documented. The page describes no OAuth scopes. The only limit is which Workspaces the user authorizes.
- **Practical way to narrow access (my inference, not from the docs):** create the token as a dedicated user with a restricted role or guest access.
- **Revoke:** personal token — **Regenerate** on the same screen replaces it. Revoking an OAuth grant: not confirmed (the help-centre page returned 403).

Source: https://developer.clickup.com/docs/authentication

## Klaviyo

- **Types:** private API key (server-side `/api` endpoints, begins `pk_`), public key / site ID (six characters, client-side, safe to share), OAuth (for tech partners and app builders).
- **Create a private key:** organization name (bottom left) > **Settings** > **API keys** > **Create Private API Key** > name > choose access > **Create**. Needs the Owner, Admin or Manager role. Shown once.
- **Access choices:** **Read-Only Key**, **Full Access Key**, or **Custom Key**, where each API scope is set to No access, Read access or Read/write access ("Select access for at least 1 scope").
- **Read-only:** yes — pick Read-Only, or Custom with Read on only the scopes needed.
- **Scopes cannot be changed later:** "you cannot edit a private API key after it's been created." Create a new key (there is a clone option) and delete the old one.
- **CLI/API to create keys:** not confirmed.
- **Revoke:** the API keys list has a menu beside each key with **Delete**. The exact steps were not spelled out on the pages read.

Sources: https://developers.klaviyo.com/en/docs/authenticate_ , https://help.klaviyo.com/hc/en-us/articles/7423954176283

## Mailchimp

- **Types:** Marketing API key, Transactional (Mandrill) API key. (OAuth 2 for the Marketing API exists for apps acting for other accounts; not read here.)
- **Marketing key:** profile icon > **Profile** > **Extras** > **API keys** > **Create A Key** > name > **Generate Key**. Shown once.
- **Marketing key scope:** none. "API keys grant full access to your Mailchimp account." The only limit: "The role of the user who generated the API key determines access to each endpoint."
- **Marketing read-only:** not possible on the key itself. Narrowest option is a key generated by a user with a low role.
- **Marketing expiry:** "any new API key you generate will expire 1 year after its creation date", for keys created on or after 2026-06-22.
- **Marketing revoke:** Profile > Extras > API keys > **Revoke** > type REVOKE. "Once you've revoked an API key, it can't be reactivated." Removing a user's account access also removes the keys they generated.
- **Transactional key:** in the Transactional app, **Settings** (mandrillapp.com/settings) > API Keys > **+ New API Key** > description. Shown once. By default it "provides full account access".
- **Transactional restrictions:** "API keys can be limited by IP address" and "API keys can be limited to call any given endpoint"; both are edited on the key in Settings. A **Test Key** checkbox makes a key that works only in test mode and sends no real mail.
- **Transactional read-only:** no single switch. Approximate it by allowing only the read endpoints on the key.
- **Transactional revoke:** deleting a key in Settings is implied (the docs mention an "accidentally deleted API key"), but the steps are not confirmed.

Sources: https://mailchimp.com/help/about-api-keys/ , https://mailchimp.com/developer/transactional/guides/quick-start/ , https://mailchimp.com/developer/transactional/docs/fundamentals/

## Mixpanel

- **Types:** service account (username plus secret, HTTP basic auth). Project tokens and API secrets also exist but were not read here.
- **What it is:** a non-human user for scripts and back-end services, belonging to one organization, with a role per project or workspace.
- **Create (organization level):** **Organization settings** > **Service Accounts** tab; choose a role and the projects.
- **Create (project level):** **Project settings**; the account gets the organization member role automatically.
- **Who can:** "You must have Owner or Admin permissions to manage a project's Service Accounts."
- **Roles:** Owner, Admin, Analyst, Consumer. Consumer is the most restricted, but it can still create reports and Boards, so **no role is strictly read-only**. A Consumer service account cannot manage users or project settings.
- **Expiry:** none by default; an expiry date can be set at creation, after which requests "will not be authorized".
- **Secret:** shown once.
- **Test call:** `curl https://mixpanel.com/api/app/me --user "<username>:<secret>"`.
- **API to create or delete service accounts:** not confirmed.
- **Revoke:** delete the service account. Organization level "will immediately revoke access to all projects"; project level revokes that project only.

Sources: https://docs.mixpanel.com/reference/service-accounts , https://docs.mixpanel.com/docs/orgs-and-projects/roles-and-permissions

## Shopify

- **Types:** custom app with Admin API access scopes. Since **2026-01-01** custom apps are created in the **Dev Dashboard**; apps made in the store admin before that date are "legacy custom apps".
- **Create:** https://dev.shopify.com/dashboard/ > **Apps** > **Create app** > **Start from Dev Dashboard** > name > **Create**. Needs the App developer role.
- **Set scopes:** on the app's **Versions** page fill in **Scopes**, then **Release**. With the CLI, the `scopes` field under `[access_scopes]` in `shopify.app.toml`.
- **Install:** **Install app** on the app's Installs card, choose the store, **Install**.
- **Credentials:** app **Settings** > **Client ID** and **Client secret**.
- **Token:** exchange the client id and secret with the **client credentials grant** (for a "server-side app acting on stores in your own Shopify organization"). "Tokens expire after 24 hours" (`expires_in` 86399). Do not send a `scope` parameter; the token carries what the store granted. The exact token URL was not on the page read: not confirmed.
- **Read-only:** yes. Scopes come in pairs: "`read_orders` provides read access and `write_orders` provides read and write access." Declare only `read_*` scopes (for example `read_products`, `read_orders`). `read_all_orders` extends order history beyond 60 days and may need Shopify approval.
- **Changing scopes:** release a new version with the new scopes and approve it on the store.
- **Legacy apps:** how their static Admin API token is revealed or rotated was not on the pages read: not confirmed.
- **Revoke:** uninstall the app from the store (no tokens can be issued until it is installed again), or rotate the client secret. Steps to rotate the secret: not confirmed.

Sources: https://help.shopify.com/en/manual/apps/app-types/custom-apps , https://shopify.dev/docs/apps/build/dev-dashboard/create-apps-using-dev-dashboard , https://shopify.dev/docs/api/usage/access-scopes , https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/client-credentials-grant

## OpenAI

- **Types:** project API key owned by a user, project service-account key, and an organization **admin key** for the administration API.
- **Create:** organization settings > select the project > **API Keys** > **+ Create new secret key**.
- **Permission levels:** **All** ("Full permissions. This is the default."), **Restricted** (each resource set to None, Read or Write), **Read only** ("Read permissions for all endpoints.").
- **Read-only:** yes — choose Read only, or Restricted with Read on just the resources needed.
- **Editing:** permissions can be changed later with the edit icon beside the key.
- **Service-account keys:** the creation dialog does not offer permissions; set them afterwards in the project's API Keys page. By default such a key "can read and write all API resources in its project".
- **API, with an admin key (`Authorization: Bearer $OPENAI_ADMIN_KEY`):**
  - `GET /organization/projects/{project_id}/api_keys` — list
  - `GET /organization/projects/{project_id}/api_keys/{api_key_id}` — retrieve
  - `DELETE /organization/projects/{project_id}/api_keys/{api_key_id}` — delete
  - `POST /organization/projects/{project_id}/service_accounts` — creates a service account and "By default, this also returns an unredacted API key"
  - `DELETE /organization/projects/{project_id}/service_accounts/{service_account_id}`
- **Creating a user-owned key by API, or setting permissions by API:** not confirmed (no create endpoint on the page read).
- **Revoke:** delete the key in the project's API Keys page, or call the delete endpoint above.

Sources: https://help.openai.com/en/articles/8867743-assign-api-key-permissions , https://developers.openai.com/api/reference/resources/organization/subresources/projects/subresources/api_keys , https://developers.openai.com/api/reference/resources/organization/subresources/projects/subresources/service_accounts

## Google Gemini API

- **Types:** API key, in two kinds — **auth keys** and **standard keys**. Every key belongs to a Google Cloud project.
- **Create:** Google AI Studio > API Keys page (aistudio.google.com/apikey) > **Create API key**. "Starting May 28, 2026, all new API keys created in Google AI Studio are automatically created as auth keys."
- **Auth keys:** bound to a service account and restricted to the Generative Language API by default.
- **Standard keys must be restricted:** the Gemini API rejects requests from unrestricted standard keys, and from 2026-05-07 blocks unrestricted keys that have been dormant for a long time (shown as "Blocked").
- **Restrict in AI Studio:** API Keys page > key labelled Unrestricted > **Add restrictions** > **Restrict to Gemini API only** > **Restrict key**. Needs `apikeys.keys.update`.
- **Restrict in Cloud console:** **Credentials** > the key > **API restrictions** > **Restrict key**; and **Application restrictions** > **IP addresses** or **Websites**. Only one application-restriction type at a time.
- **CLI:**
  - `gcloud services api-keys create --display-name=NAME --api-target=service=generativelanguage.googleapis.com`
  - `gcloud services api-keys update KEY_ID --allowed-ips="1.2.3.4"`
  - `gcloud services api-keys list`
- **Read-only:** no. Restrictions limit which API the key reaches and which callers may use it. There is no read-versus-write setting.
- **Revoke:** rotate in the Cloud console (key details > **Rotate key**, then **Delete the previous key**), or disable or delete the key. A deleted key can be restored for 30 days with `gcloud services api-keys undelete KEY_ID`. The `gcloud` delete command was not on the page read: not confirmed.

Sources: https://aistudio.google.com/docs/api-key (redirected from https://ai.google.dev/gemini-api/docs/api-key ), https://docs.cloud.google.com/docs/authentication/api-keys
