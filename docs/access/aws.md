# AWS access for agent sessions

Researched from vendor documentation on 2026-12-12. Every source tag such as [S3] points to the "Sources" list at the end; every page there was read on 2026-12-12. "Not confirmed" means the docs were silent or the page text could not be checked; nothing here is filled in from memory. Example account id `111122223333`, bucket, distribution and role names are placeholders.

Short version:

- The broker holds ONE long-lived IAM user access key whose only use is `sts:AssumeRole` into per-purpose roles. Agents never see that key; they get temporary role credentials (15 minutes to 12 hours) narrowed again by a session policy.
- True read-only is possible, but the popular `ReadOnlyAccess` managed policy reads S3 objects, DynamoDB items, logs and SSM parameters. Use `ViewOnlyAccess` plus an explicit list when "look but do not read data" is meant.
- Temporary credentials cannot be revoked one by one. You can deny a whole role's older sessions, or deny by source identity / session name, or wait for expiry. Keep sessions short.
- Two things force a long-lived secret: the broker's own access key (unless IAM Roles Anywhere is used), and SES SMTP, which does not accept temporary credentials.

---

## 1. Kinds of credential and what each works with

| Credential | What it is | Lifetime | Works with |
|---|---|---|---|
| IAM user access key (`AKIA...` + secret) | Long-term credential for an IAM user. "Access keys are long-term credentials for an IAM user or the AWS account root user." [S1] | Until deleted. Max two per user; secret shown only at creation. [S1] | AWS CLI, SDKs, raw API, OpenTofu. Also the source for SES SMTP passwords. [S1][S30] |
| STS temporary credentials from `AssumeRole` (`ASIA...` + secret + session token) | Role session. Callable by an IAM user or an existing role session. [S10] | 900 s minimum, up to the role's max session duration (1 to 12 h); default 3600 s. [S2] | Any AWS API, except it "cannot call the AWS STS `GetFederationToken` or `GetSessionToken`". [S2] |
| `GetSessionToken` | Temporary copy of an IAM user's own permissions; supports MFA; no session policy. [S10] | IAM user: 15 min to 36 h, default 12 h. [S10] | "Cannot call IAM API operations unless MFA information is included with the request." [S10] |
| `GetFederationToken` | Temporary credentials for an IAM user, narrowed by a mandatory session policy; no MFA. [S10][S3] | IAM user: 15 min to 36 h, default 12 h. [S10] | Cannot call IAM via CLI/API; cannot call STS except `GetCallerIdentity`, `GetDelegatedAccessToken`, `GetScopedCredentials`. [S10] |
| `GetScopedCredentials` (newer STS API) | "Returns a set of temporary security credentials that are scoped down from the caller's existing temporary security credentials." Only callable with temporary credentials; not on the STS global endpoint. [S11] | 1 s up to the remaining lifetime of the calling session. [S10][S11] | Same APIs as the parent session, minus whatever the scope-down policy removes. Needs `sts:GetScopedCredentials`. [S12] |
| IAM Identity Center (SSO) session | A human signs in through a browser; the CLI caches a token and fetches role credentials for a "permission set". [S23][S25] | Permission-set session 1 to 12 h (default 1 h); portal session default 8 h, max 90 days. [S24][S25] | AWS CLI v2 and SDKs via `sso_session` profiles. [S23] |
| Console sign-in credentials (`aws login`) | Browser OAuth flow that gives the CLI temporary credentials from a console sign-in. Needs CLI 2.32.0+ and the `SignInLocalDevelopmentAccess` managed policy. [S22] | Refreshed "for up to 12 hours". [S22] | AWS CLI, SDKs, PowerShell tools; OpenTofu from v1.12. [S22][S40] |
| IAM Roles Anywhere | An X.509 certificate from your own CA (registered as a "trust anchor") is exchanged for temporary role credentials, for "workloads ... that run outside of AWS". [S27] | 900 s to 43200 s; capped by the profile and the role. [S28][S29] | Anything that honours `credential_process` (the `aws_signing_helper credential-process` command). [S28] |
| EC2 key pair (SSH key) | "A key pair, consisting of a public key and a private key ... to prove your identity when connecting to an Amazon EC2 instance." EC2 keeps the public key; the private key is downloadable once. RSA 2048 or ED25519. [S42][S43] | No expiry stated in the docs (not confirmed either way). Removal means editing `.ssh/authorized_keys` on the instance by hand. [S44] | `ssh` only. It is not an AWS API credential and IAM cannot scope or revoke it. [S44] |
| SES SMTP credentials | SMTP user name = the IAM access key id; password derived from the secret key. [S30] | As long as the IAM access key lives. | SES SMTP endpoint only. "The SES SMTP interface doesn't support SMTP credentials that have been generated from temporary security credentials." [S30] |

Relevance of Roles Anywhere: it is the only documented way found to remove the broker's long-lived access key when the broker runs outside AWS. The cost is running a CA. Note the role-chaining cap in section 2: a broker that itself holds role credentials can only hand out 1-hour sessions.

---

## 2. What can be scoped, and what cannot

### The base pattern

One IAM user (the broker identity) with no permissions except assuming named roles. One role per purpose: read-only, deploy-to-test, production. Each role has two policies: "a role trust policy that specifies *who* can assume the role, and a permissions policy that specifies *what* can be done with the role." [S2]

Things to know about the pattern:

- **Same-account shortcut.** In one account, either the user's policy allows `sts:AssumeRole`, or the role's trust policy names the user directly. "When a resource-based policy grants access to a principal in the same account, no additional identity-based policy is required." [S2] So if the trust policy names the broker user, deleting the user's own policy does not cut access. Remove the trust statement (or the user) instead.
- **User-to-role is not chaining.** "Role chaining is when you use a role to assume a second role." [S9] A broker IAM user assuming a role gets up to the role's max duration. A broker that holds role credentials (Roles Anywhere, SSO, instance profile) is chaining and is capped at one hour.

### Trust policy conditions

| Control | What it does | Source |
|---|---|---|
| `Principal` | Names the account, user or role allowed to assume. | [S2] |
| `sts:ExternalId` | Extra string the caller must pass. Meant for third-party (cross-account) access, to prevent the confused-deputy problem. "AWS does not treat the external ID as a secret"; anyone who can view the role can read it. 2 to 1224 characters. | [S13][S2] |
| `aws:MultiFactorAuthPresent` | Requires `SerialNumber` + `TokenCode` (a six-digit TOTP) on the `AssumeRole` call. Example: `"Condition": {"Bool": {"aws:MultiFactorAuthPresent": "true"}}`. A non-interactive broker cannot satisfy this alone, which makes it a usable "human must approve" gate for the production role. | [S2][S14] |
| `aws:MultiFactorAuthAge` | Limits how old the MFA authentication may be; absent if MFA was not used. | [S14] |
| `sts:RoleSessionName` | Forces a naming pattern for the session, for example `"StringLike": {"sts:RoleSessionName": "prefix-${aws:username}"}`. 2 to 64 characters, pattern `[\w+=,.@-]*`. | [S15][S2] |
| `sts:SourceIdentity` + `sts:SetSourceIdentity` | Forces the caller to set a source identity and limits its value. The trust policy must allow `sts:SetSourceIdentity` as well as `sts:AssumeRole`. | [S5] |
| `sts:TagSession`, `aws:RequestTag/<key>`, `sts:TransitiveTagKeys` | Allows, requires or limits session tags. | [S6] |

### Attribution: three labels, different strengths

- **Role session name.** Appears in the session ARN (`arn:aws:sts::<acct>:assumed-role/<role>/<session-name>`) and in CloudTrail. It can change at each hop of a role chain. [S2][S4]
- **Source identity.** 2 to 256 characters, cannot start with `aws:`. "The source identity value can't be changed after it is set", it "persists across chained role sessions", and it shows in CloudTrail on every later action. A role that requires source identity cannot be switched to in the console. AWS does not check the value: "you must ensure that you can control how those values are provided." For the broker this means the broker, not the agent, must be the one calling `AssumeRole`. [S5][S2]
- **Session tags.** Up to 50 tags, keys up to 128 characters, values up to 256. Visible in CloudTrail and usable in policies as `aws:PrincipalTag/<key>`. Passing tags needs `sts:TagSession` in the trust policy. Tags marked transitive follow a role chain. [S6][S2]

### Session policies: narrowing one role per session

`AssumeRole` accepts `Policy` (one inline JSON document) and `PolicyArns` (managed policies in the role's account). [S2]

- **They only intersect.** "The resulting session's permissions are the intersection of the role's identity-based policy and the session policies. ... You cannot use session policies to grant more permissions than those allowed by the identity-based policy of the role that is being assumed." [S2]
- **Size limits.** "You can provide up to 10 managed policy ARNs", and "the plaintext that you use for both inline and managed session policies can't exceed 2,048 characters." [S2] Session policies and session tags also add to the session token, which has its own size limit; the call fails with `PackedPolicyTooLarge` and you "might receive this error even though you meet the individual session policy and session tag limits". Watch `SessionTokenUtilization` in the response. No numeric token limit is published (not confirmed). [S2][S8]
- **The hole.** If a resource-based policy (for example a bucket policy) names the *session* ARN as principal, those permissions "are not limited by the session policy". The same applies to a same-account resource policy with `"Principal": "*"`. [S3] A session policy is therefore not a hard ceiling where bucket or key policies are open.
- **Whether the session policy text is logged in CloudTrail:** not confirmed. [S49]

`GetScopedCredentials` is the stricter alternative for narrowing credentials you already hold: the scope-down policy (1 to 2048 characters, up to 3 layers per session) must explicitly allow every action, even where a same-account resource policy would otherwise grant it. "An action is allowed only if every layer permits it." [S3][S11][S12]

### Duration

| Limit | Value | Source |
|---|---|---|
| `DurationSeconds` on `AssumeRole` | Minimum 900, maximum 43200, default 3600. A value above the role's setting makes the call fail. | [S2] |
| Role `MaxSessionDuration` | 1 hour to 12 hours; default 1 hour. Changes apply to the next assumption only. | [S7] |
| Role chaining | "Role chaining limits your AWS Management Console, AWS CLI or AWS API role session to a maximum of one hour. It applies regardless of the maximum session duration configured for individual roles." | [S9] |
| A condition key that caps `DurationSeconds` for `AssumeRole` | Not confirmed. `sts:DurationSeconds` exists but is documented for `GetWebIdentityToken` and `GetScopedCredentials`. The practical cap is the role's `MaxSessionDuration`. | [S15][S12] |
| Role "sign-in duration" | A separate setting (1 hour to 90 days) for OAuth-based flows such as `aws login`; it does not affect ordinary STS sessions. | [S7] |

### Permissions boundaries

A managed policy attached to a user or role as a ceiling: "it limits the user's permissions but does not provide permissions on its own", and "the effective permissions are the intersection of both policy types". [S16] With a session policy, the result is "the intersection of the session policy, the permissions boundary, and the identity-based policy". [S3] The `iam:PermissionsBoundary` condition key lets you allow someone to create users or roles only if a given boundary is attached, which is how a deploy role can be allowed to create roles without being able to escalate. [S16]

Limit: a boundary "does not limit permissions granted by a resource-based policy that specifies the ARN of the resulting session". [S3]

### What cannot be scoped

- **An access key has no expiry and no scope of its own.** It carries whatever the user has. [S1]
- **Temporary credentials cannot be shortened or individually cancelled after issue.** "Temporary security credentials are valid until they expire." You can only change or deny the permissions behind them. [S17]
- **Nothing below 15 minutes from `AssumeRole`.** Only `GetScopedCredentials` goes lower (1 second). [S2][S11]
- **Some actions have no resource-level scoping.** `s3:ListAllMyBuckets` is granted on `"Resource": "*"` in AWS's own examples; `ec2:DescribeInstances` likewise. [S33][S45] A formal statement that `s3:ListAllMyBuckets` cannot be resource-scoped: not confirmed. [S34]
- **Read access is not one thing.** `ReadOnlyAccess` reads data, not only configuration (section 3). [S19]
- **SSH keys in `authorized_keys`** are outside IAM entirely. [S44]
- **SES SMTP** cannot use temporary credentials. [S30]
- **SSH and port-forwarding sessions through Session Manager cannot be content-logged.** [S47]

---

## 3. Recommended credentials for three tiers

### Managed policies by name

| Policy | ARN | What it really allows |
|---|---|---|
| `ViewOnlyAccess` | `arn:aws:iam::aws:policy/job-function/ViewOnlyAccess` | "View resources and basic metadata across all AWS services." S3 actions are only `s3:ListAllMyBuckets`, `s3:ListBucket`, `s3:ListMultiRegionAccessPoints`: it can list object names but has no `s3:Get*`. No DynamoDB item reads, no `logs:Get*`/`FilterLogEvents`, no `ssm:GetParameter`. [S20] |
| `ReadOnlyAccess` | `arn:aws:iam::aws:policy/ReadOnlyAccess` | "Read-only access to AWS services and resources", including data: `s3:Get*`, `dynamodb:Get*`/`Query`/`Scan`, `logs:Get*`/`FilterLogEvents`/`StartQuery`, `ssm:Get*` (parameter values), `sqs:Receive*`, `kinesis:Get*`, `lambda:Get*`, `ecr:BatchGet*`, `codecommit:GitPull`, `athena:GetQueryResults`, `ec2:Get*`. It does NOT include `secretsmanager:GetSecretValue` or `kms:Decrypt`. No Deny statements. AWS's own warning: "This user will also have access to read data in storage services like Amazon S3 buckets and Amazon DynamoDB tables." [S19][S18] |
| `SecurityAudit` | `arn:aws:iam::aws:policy/SecurityAudit` | "Read security configuration metadata." S3 bucket and access-point configuration, ACLs and tags, but no `s3:GetObject`. [S21] |
| `PowerUserAccess` | `arn:aws:iam::aws:policy/PowerUserAccess` | Everything except `iam:*`, `organizations:*`, `account:*` (with a few read exceptions). [S18] |
| `AdministratorAccess` | `arn:aws:iam::aws:policy/AdministratorAccess` | `"Action": "*"` on `"Resource": "*"`. [S18] |

Note that with `ReadOnlyAccess`, `ssm:Get*` reads Parameter Store values. Whether SecureString values decrypt depends on the KMS key policy, which the docs read here do not settle (not confirmed).

### (a) Read-only, for investigation

- Role `agent-readonly`, max session 1 hour.
- Attach `ViewOnlyAccess`. Add a small customer policy for the specific data the agent is meant to read (named log groups, one bucket prefix).
- Use `ReadOnlyAccess` only when the human accepts that the agent can read every object, table item, log line and parameter in the account.
- Use `SecurityAudit` for a configuration review.
- Issue with a session policy naming the one bucket or log group in question when the task is narrow.

### (b) Limited write, for routine work (deploy to a test environment)

- Role `agent-deploy-test`, max session 1 hour, permissions built from the JSON below: only the test buckets, only the test distribution, only the test state key.
- Attach a permissions boundary so the role cannot be widened by an inline edit without also changing the boundary. [S16]
- Issued only after approval; `sourceIdentity` carries the approval or session id.

### (c) Full/admin or production

- Role `agent-prod`, max session 1 hour, trust policy requires MFA so a human must type a TOTP code per issue. [S14]
- Prefer a production-specific least-privilege policy over `AdministratorAccess`. If admin is unavoidable, `PowerUserAccess` at least blocks IAM changes. [S18]
- Always pass a session policy narrowing to the task; revoke the role's sessions when the task ends (section 5).

### Example policies

**S3, specific buckets (read-only, one prefix)**. `s3:ListBucket` is granted on the bucket ARN, object actions on `bucket/*`. Pattern from AWS's example. [S33]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::example-site-test",
      "Condition": { "StringLike": { "s3:prefix": ["releases/*"] } }
    },
    {
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::example-site-test/releases/*"
    }
  ]
}
```

**S3, deploy to one bucket (write).** [S33]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket", "s3:GetBucketLocation"],
      "Resource": "arn:aws:s3:::example-site-test"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::example-site-test/*"
    }
  ]
}
```

**CloudFront, invalidate one distribution.** `cloudfront:CreateInvalidation` is a Write action; `GetInvalidation` is Read; `ListInvalidations` is List. All take the distribution as resource. The ARN format below (`arn:aws:cloudfront::<account>:distribution/<id>`, no Region) came from a summarised read of the reference page, not verbatim text, so test it. [S35]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudfront:CreateInvalidation",
        "cloudfront:GetInvalidation",
        "cloudfront:ListInvalidations"
      ],
      "Resource": "arn:aws:cloudfront::111122223333:distribution/E1EXAMPLE12345"
    }
  ]
}
```

**SES sending, one identity, one From address, one recipient domain.** Condition keys: `ses:FromAddress`, `ses:FromDisplayName`, `ses:Recipients` (To, CC and BCC), `ses:FeedbackAddress` (Return-Path), `ses:ApiVersion`. Identity ARNs may be used in `Resource`. SES API v2 `SendEmail` maps to `ses:SendEmail`, `ses:SendRawEmail` and `ses:SendTemplatedEmail`. [S31][S32][S36]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["ses:SendEmail", "ses:SendRawEmail"],
      "Resource": "arn:aws:ses:us-east-1:111122223333:identity/example.com",
      "Condition": {
        "StringEquals": { "ses:FromAddress": "noreply@example.com" },
        "ForAllValues:StringLike": { "ses:Recipients": ["*@example.com"] }
      }
    }
  ]
}
```

Notes: `StringLike` is case sensitive. [S31] If a configuration set is used, its ARN must be in `Resource` too (it is a listed resource type). [S36] The identity ARN format is from a summarised read; test it. For SMTP, the IAM user needs `ses:SendRawEmail` at minimum, and must be a long-lived IAM user. [S31][S30]

**EC2 hosts over SSH.** See section 6 for the two policies (EC2 Instance Connect, Session Manager). Both replace a standing private key with an IAM-authorised, logged action.

**OpenTofu state, S3 backend.** OpenTofu documents these exact permissions. [S40]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::example-tofu-state"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::example-tofu-state/test/terraform.tfstate"
    }
  ]
}
```

- "OpenTofu may also need" `s3:PutObjectTagging` on the key. [S40]
- Non-default workspaces store state at `/<workspace_key_prefix>/<workspace_name>/<key>`; the prefix defaults to `env:`. Add those paths to the policy. [S40]
- With `kms_key_id`, add `kms:Encrypt`, `kms:Decrypt` and `kms:GenerateDataKey` on that key. [S40]

**Locking, DynamoDB table** (`dynamodb_table`; the table needs a partition key named `LockID` of type String; without it "state locking will be disabled"). [S40]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:DescribeTable",
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:DeleteItem"
      ],
      "Resource": "arn:aws:dynamodb:*:*:table/example-tofu-locks"
    }
  ]
}
```

**Locking, S3 native (`use_lockfile = true`).** OpenTofu supports it: "The preferred one is a native S3 locking via conditional writes with If-None-Match header. This can be enabled by setting use_lockfile=true." It arrived in OpenTofu 1.10. [S40][S41] Both mechanisms can be set together, and then the lock counts only when both are held. DynamoDB locking is not deprecated: "Both S3 and DynamoDB locking mechanisms are fully supported". [S40]

- The lock object is stored "right next to its related state object" in the same bucket. Its exact name or suffix: not confirmed (the string `tflock` does not appear on the opentofu.org pages checked). [S40][S41]
- Extra S3 permissions for the lock object: docs silent. Because the lock is a separate object, a policy scoped to the exact state key will presumably not cover it. This is an inference: run a plan once, look at the object name in the bucket, then add Get/Put/Delete for it.
- A read-only role that can run `tofu plan`: not confirmed from docs. By inference it needs `s3:ListBucket` + `s3:GetObject` on the state, and either lock write permissions or running with locking turned off.

---

## 4. Creating it

### Console, by hand

**Policies** (one per tier). IAM console > "Policies" > "Create policy" > in "Policy editor" choose "JSON" > paste > "Next" > on "Review and create" enter "Policy Name" > "Create policy". [S52]

**Roles** (one per tier). IAM console > "Roles" > "Create role" > role type "Custom trust policy" > paste the trust policy > "Next" > select permissions policies > optionally open "Permissions boundary" and choose "Use a permissions boundary to control the maximum role permissions" > "Next" > enter "Role name" (cannot be changed later) > "Create role". [S51] Then open the role > "Edit" in the "Summary" section > "Maximum session duration" > "Save changes". [S7]

**Broker user.** Create an IAM user and skip "Enable console access – optional". Attach only the assume-role policy. [S50] Exact button labels for the create-user wizard: not confirmed (the page read did not show them).

**Access key.** Open the user > "Security credentials" > "Access keys" section > "Create access key" > on "Access key best practices & alternatives" choose "Other" > "Next" > "Create access key" > "Download .csv file" (the only chance to save the secret) > "Done". [S53] These labels are from the self-service page; the admin-on-behalf-of-user page was not read (not confirmed that labels are identical).

### AWS CLI, given an admin credential

Command and option names confirmed against the CLI reference. [S54][S55]

```bash
ACCT=111122223333

# 1. Broker user: no console access, no permissions yet.
aws iam create-user --user-name agent-broker

# 2. Trust policy shared by the non-production roles.
cat > trust.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "BrokerMayAssumeAndLabel",
      "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::111122223333:user/agent-broker" },
      "Action": ["sts:AssumeRole", "sts:SetSourceIdentity"],
      "Condition": {
        "StringLike": {
          "sts:RoleSessionName": "agent-*",
          "sts:SourceIdentity": "run-*"
        }
      }
    }
  ]
}
EOF

# 3. Roles. --max-session-duration takes 3600 to 43200.
aws iam create-role --role-name agent-readonly \
  --assume-role-policy-document file://trust.json \
  --max-session-duration 3600 \
  --description "Agent sessions: investigation, no writes"

aws iam create-role --role-name agent-deploy-test \
  --assume-role-policy-document file://trust.json \
  --max-session-duration 3600 \
  --permissions-boundary arn:aws:iam::$ACCT:policy/agent-boundary

# 4. Permissions.
aws iam attach-role-policy --role-name agent-readonly \
  --policy-arn arn:aws:iam::aws:policy/job-function/ViewOnlyAccess

aws iam create-policy --policy-name agent-deploy-test \
  --policy-document file://deploy-test.json
aws iam attach-role-policy --role-name agent-deploy-test \
  --policy-arn arn:aws:iam::$ACCT:policy/agent-deploy-test
# Or inline, deleted with the role:
aws iam put-role-policy --role-name agent-deploy-test \
  --policy-name state-access --policy-document file://tofu-state.json

# 5. Production role: same shape, trust policy adds the MFA condition
#    "Bool": {"aws:MultiFactorAuthPresent": "true"}.
aws iam create-role --role-name agent-prod \
  --assume-role-policy-document file://trust-mfa.json \
  --max-session-duration 3600

# 6. The broker user's only permission.
cat > broker.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["sts:AssumeRole", "sts:SetSourceIdentity"],
      "Resource": [
        "arn:aws:iam::111122223333:role/agent-readonly",
        "arn:aws:iam::111122223333:role/agent-deploy-test",
        "arn:aws:iam::111122223333:role/agent-prod"
      ]
    }
  ]
}
EOF
aws iam put-user-policy --user-name agent-broker \
  --policy-name assume-agent-roles --policy-document file://broker.json

# 7. The one long-lived secret. Output holds AccessKeyId and SecretAccessKey;
#    the secret is not retrievable again.
aws iam create-access-key --user-name agent-broker

# Later changes.
aws iam update-assume-role-policy --role-name agent-readonly --policy-document file://trust.json
aws iam update-role --role-name agent-readonly --max-session-duration 3600
```

The trust policy follows AWS's own examples (user principal, `sts:AssumeRole` + `sts:SetSourceIdentity`, conditions on `sts:SourceIdentity` and `sts:RoleSessionName`), but this exact combination was assembled here, not copied. Test that an assume call without `--source-identity` is refused. [S5][S15] To pass session tags as well, add `sts:TagSession` in a separate statement as AWS's example does. [S6]

**Issuing a session (what the broker runs per agent session).** Options confirmed: `--role-arn`, `--role-session-name`, `--policy-arns`, `--policy`, `--duration-seconds`, `--tags`, `--transitive-tag-keys`, `--external-id`, `--serial-number`, `--token-code`, `--source-identity`. [S55]

```bash
aws sts assume-role \
  --role-arn arn:aws:iam::111122223333:role/agent-readonly \
  --role-session-name agent-4f2a \
  --source-identity run-2026-12-12-4f2a \
  --duration-seconds 900 \
  --policy file://session-policy.json
# Production adds: --serial-number arn:aws:iam::111122223333:mfa/agent-broker --token-code 123456
```

Output: `Credentials.AccessKeyId`, `Credentials.SecretAccessKey`, `Credentials.SessionToken`, `Credentials.Expiration`, plus `AssumedRoleUser`, `SourceIdentity`, `SessionTokenUtilization`. [S55] `aws sts get-caller-identity` needs no permissions and returns `UserId`, `Account`, `Arn`, so an agent can always check who it is. [S55]

### `credential_process`

A setting in the shared config file that names "an external command that the SDK or tool runs on your behalf". [S57] This is the natural seam for the broker: the agent's profile runs a broker client, and no secret is written to the agent's disk.

The process must print this JSON to stdout. [S56][S57]

```json
{
  "Version": 1,
  "AccessKeyId": "ASIA...",
  "SecretAccessKey": "...",
  "SessionToken": "...",
  "Expiration": "2026-12-12T15:04:05Z"
}
```

- `Version` "must be set to `1`". `Expiration` is an ISO 8601 / RFC 3339 timestamp. `AccountId` is an optional extra field. The pages give no explicit required/optional list for the other keys. [S56][S57]
- Refresh: "If the `Expiration` key is not present in the tool's output, the CLI assumes that the credentials are long-term credentials that do not refresh. Otherwise the credentials are considered temporary credentials and are refreshed automatically by rerunning the `credential_process` command before they expire." [S56]
- Caching: "The AWS CLI does *not* cache external process credentials the way it does assume-role credentials. If caching is required, you must implement it in the external process." The SDK page says the same. So the broker client is called on every CLI invocation and must cache or be fast. [S56][S57]
- Errors: return a non-zero exit code. Do "not write any secret information to `StdErr`". [S56]
- Paths: no `~` and no environment variables; give the full path; double-quote any element containing a space. [S56]
- Who honours it: AWS CLI v2 and the SDKs for C++, Go, Java, JavaScript, Kotlin, .NET, PHP, Python (Boto3), Ruby, Rust, Swift, and Tools for PowerShell. [S57]
- OpenTofu: not confirmed. The S3 backend page never mentions `credential_process`; it says only that the backend "is designed to be compatible with all of AWS CLI's various authentication options" while warning that it "relies on the AWS SDK rather than on AWS CLI directly". The documented-safe route for OpenTofu is environment variables or a named profile. [S40]
- An environment variable that sets a credential process without a config file: not confirmed. [S57]

Example profile:

```ini
[profile agent-readonly]
region = us-east-1
credential_process = /usr/local/bin/broker-aws-creds --tier readonly --session 4f2a
```

For comparison, the CLI's built-in assume-role profile (`role_arn` + `source_profile`, with `role_session_name`, `duration_seconds`, `external_id`, `mfa_serial`) caches role credentials in `~/.aws/cli/cache` and refreshes them itself, but it needs the long-lived key on the same machine, which is what the broker is meant to avoid. [S58][S59]

### IAM Identity Center as the alternative

- A **permission set** is "a template ... that defines a collection of one or more IAM policies"; assigning it makes Identity Center create matching IAM roles in each account. [S25]
- Console: IAM Identity Center > "Permission sets" > "Create permission set" > "Predefined permission set" or "Custom permission set" > set "Session duration" > "Create". Then "AWS accounts" > select account > "Assign users or groups". Needs an Organization instance. [S26]
- Session duration: default 1 hour, minimum 1 hour, maximum 12 hours. [S24]
- CLI: `aws configure sso` (prompts for session name, start URL, region, scopes), then `aws sso login --profile <name>`; `--use-device-code` for device authorisation; `aws sso logout`. The token is cached in `~/.aws/sso/cache`. [S23]

```ini
[profile dev]
sso_session = my-sso
sso_account_id = 111122223333
sso_role_name = SampleRole

[sso-session my-sso]
sso_region = us-east-1
sso_start_url = https://my-sso-portal.awsapps.com/start
```

- **Fit for non-interactive agents: poor.** Login opens a browser (or shows a URL and code), and "if your IAM Identity Center credentials expire, you must explicitly renew them by logging in". [S23] It suits the human operator. A broker could take the role credentials a human's SSO session yields and hand out narrowed copies, but those are role sessions, so any onward `AssumeRole` is chained and capped at one hour. [S9] The minimum 1-hour permission-set duration is also longer than the 15 minutes `AssumeRole` allows. [S24][S2]
- Roles made from permission sets cannot be edited in IAM, including for revocation. [S4]

---

## 5. Rotation, revocation and audit

### Rotating the broker's access key

A user may hold two keys, which is what makes rotation without downtime possible. [S1] Steps from the docs: [S60][S54]

```bash
aws iam create-access-key --user-name agent-broker          # second key, both active
# switch the broker to the new key
aws iam get-access-key-last-used --access-key-id AKIAOLD... # confirm the old key is idle
aws iam update-access-key --user-name agent-broker --access-key-id AKIAOLD... --status Inactive
# wait; reactivate with --status Active if something breaks
aws iam delete-access-key --user-name agent-broker --access-key-id AKIAOLD...
```

A recommended rotation interval in days: not confirmed. The page says to update keys "when needed, such as when an employee leaves your company". [S60] A deactivated key still counts toward the two-key limit. [S53]

### Revoking role sessions

**There is no "revoke this one credential" call.** "Temporary security credentials are valid until they expire." What you can do is remove the permissions behind them, and "permissions assigned to temporary security credentials are evaluated each time they are used". [S17]

1. **All sessions of a role issued before now.** Console: role > "Revoke sessions" tab > "Revoke active sessions". IAM attaches an inline policy named `AWSRevokeOlderSessions` that denies everything to sessions issued before that moment (plus roughly 30 seconds for propagation). New sessions are unaffected. Requires `iam:PutRolePolicy` on the role. Cannot be done for service-linked roles. [S4]

   The same by CLI, with a time of your choice: [S4]

   ```bash
   aws iam put-role-policy --role-name agent-deploy-test \
     --policy-name AWSRevokeOlderSessions \
     --policy-document '{
       "Version": "2012-10-17",
       "Statement": {
         "Effect": "Deny", "Action": "*", "Resource": "*",
         "Condition": { "DateLessThan": { "aws:TokenIssueTime": "2026-12-12T10:00:00Z" } }
       }
     }'
   ```

2. **One agent session, leaving others alone.** Add a Deny to the role's policy keyed on `aws:SourceIdentity` (set by the broker, unchangeable) or on `aws:userid` equal to `<role-id>:<session-name>`. [S17]

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Deny", "Action": "*", "Resource": "*",
         "Condition": { "StringLike": { "aws:SourceIdentity": ["run-2026-12-12-4f2a"] } }
       }
     ]
   }
   ```

   This is the per-session kill switch, and it is why the broker should give every session a unique source identity. Role inline policies are limited to 10,240 characters in total, so old deny entries must be pruned once the sessions have expired. [S8]

3. **Everything.** Attach `AWSDenyAll` or edit the role policy; changes apply to credentials already issued. [S17]

Caveats: policy changes "might take a few minutes" to take effect; if a resource-based policy grants the principal access, add a deny there too. [S17] The CLI keeps assumed-role credentials in `~/.aws/cli/cache` until they expire; clear it after revoking. [S4]

Identity Center sessions are revoked in Identity Center, not IAM: delete the user's active session, remove assignments, and keep a deny SCP "for at least 12 hours", because existing IAM role sessions end "within 12 hours or less". [S26][S25]

### Where usage shows up

**CloudTrail management events** (control-plane calls) are logged by default. Event history gives "the past 90 days of management events in an AWS Region" at no charge. [S48][S61]

**Data events are not.** "By default, trails and event data stores do not log data events. Additional charges apply for data events." Event history "only shows management events". [S62][S61]

| Activity | Category | Logged by default? | Source |
|---|---|---|---|
| S3 bucket-level calls (`CreateBucket`, `PutBucketPolicy`, ...) | Management | Yes | [S63] |
| S3 `GetObject`, `PutObject`, `DeleteObject` | Data | No | [S62][S63] |
| SES `SendEmail`, `SendRawEmail` | Data | No | [S64] |
| SES sending via SMTP | n/a | Never: "not logged to CloudTrail events" | [S64] |
| `AssumeRole` and other IAM/STS calls | Management | Yes: "CloudTrail logs all authenticated API requests to IAM and AWS STS API operations." | [S49] |
| Session Manager `StartSession` etc. | API calls captured by CloudTrail | Yes | [S47] |

So an agent reading or overwriting S3 objects leaves no CloudTrail record unless a trail with S3 data events has been set up for those buckets.

**What an `AssumeRole` record holds.** Request: `roleArn`, `roleSessionName`, `sourceIdentity`, `durationSeconds`, tags, MFA serial. Response: the new `accessKeyId`, `expiration`, `assumedRoleUser`, everything "except secretAccessKey". Cross-account calls are logged in both accounts. Calls to the global STS endpoint land in US East (N. Virginia). [S49]

**What later actions carry in `userIdentity`:** `type: AssumedRole`; `arn` ending in `/<role>/<session-name>`; `principalId` of the form `<role-id>:<session-name>`; `sessionContext.sessionIssuer` (the role); `sessionContext.sourceIdentity`; `sessionContext.attributes.creationDate` and `mfaAuthenticated`. `accessKeyId` "might not be present". [S65][S5]

**Looking up.** `aws cloudtrail lookup-events --lookup-attributes AttributeKey=Username,AttributeValue=agent-4f2a`. Keys available: `EventId`, `EventName`, `ReadOnly`, `Username`, `ResourceType`, `ResourceName`, `EventSource`, `AccessKeyId`; one attribute per call; last 90 days; two requests per second. [S54]

**IAM last-accessed information** (role or user > "Access Advisor" tab). Shows when each service was last used, kept for at least 400 days, appearing within four hours, and counting failed attempts too. Action-level detail exists only for management actions: "not available for any data plane event." Useful for trimming a role, not for forensics. [S66][S3]

**Access key last used:** `aws iam get-access-key-last-used --access-key-id ...`. [S54]

---

## 6. Tools an agent uses, and how they get credentials

### AWS CLI v2 and SDKs

Credential lookup order in the CLI: command-line options, environment variables, assume role, assume role with web identity, IAM Identity Center, credentials file, custom process (`credential_process`), configuration file, container credentials, EC2 instance profile. [S67] Environment variables override the config file; command-line parameters override both. [S68]

| Variable | Meaning | Source |
|---|---|---|
| `AWS_ACCESS_KEY_ID` | Access key id. | [S68] |
| `AWS_SECRET_ACCESS_KEY` | Secret key for it. | [S68] |
| `AWS_SESSION_TOKEN` | Session token, "required if you are using temporary security credentials". | [S68] |
| `AWS_PROFILE` | Named profile to use. | [S68] |
| `AWS_REGION` | Region; the SDK-compatible variable. | [S68] |
| `AWS_DEFAULT_REGION` | Default Region for the CLI. | [S68] |
| `AWS_CONFIG_FILE` | Path of the config file (default `~/.aws/config`). | [S68] |
| `AWS_SHARED_CREDENTIALS_FILE` | Path of the credentials file (default `~/.aws/credentials`). | [S68] |
| `AWS_ROLE_ARN`, `AWS_ROLE_SESSION_NAME`, `AWS_WEB_IDENTITY_TOKEN_FILE` | Web-identity role assumption only; `AWS_ROLE_ARN` is "an IAM role with a web identity provider". It does not trigger a plain `AssumeRole`. | [S68] |
| `AWS_EC2_METADATA_DISABLED` | Turns off instance-metadata lookups. | [S68] |
| `AWS_CA_BUNDLE`, `AWS_ENDPOINT_URL` | TLS bundle; endpoint override. | [S68] |
| `AWS_CREDENTIAL_EXPIRATION` | Not confirmed (not on the page). | [S68] |

Two ways to hand an agent its session: export the three `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_SESSION_TOKEN` variables (simple, but static, so the session dies at expiry), or point `AWS_CONFIG_FILE` + `AWS_PROFILE` at a per-session config whose profile uses `credential_process` (refreshes on its own, and nothing secret sits on disk). Because environment variables rank above profiles, do not set both.

### OpenTofu

The S3 backend reads `AWS_PROFILE`, `AWS_DEFAULT_REGION` / `AWS_REGION`, `AWS_SHARED_CREDENTIALS_FILE`, and treats `access_key` / `secret_key` / `token` like `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_SESSION_TOKEN`. For the config file path it documents `AWS_SHARED_CONFIG_FILE`; `AWS_CONFIG_FILE` does not appear on the page. [S40]

It can assume a role itself through an `assume_role` block: `role_arn`, `duration`, `external_id`, `policy`, `policy_arns`, `session_name`, `tags`, `transitive_tag_keys`. No `source_identity` argument is documented, so a role whose trust policy demands source identity must be assumed by the broker, not by OpenTofu. [S40] Advice from the page: a backend block "should ideally contain only the region, bucket, and key arguments". [S40]

### Official MCP servers

- **AWS MCP Server (managed, remote).** "A managed server that gives agents access to AWS through the Model Context Protocol." Documentation search works without authentication; API calls use "your existing IAM credentials", and "CloudTrail logs all API calls". Endpoint form `https://aws-mcp.us-east-1.api.aws/mcp`. [S69][S70]
  - Auth option A, OAuth: browser sign-in; needs managed policy `AWSMCPSignInOAuthAccessPolicy`. Interactive. [S70]
  - Auth option B, SigV4: a local proxy (`uvx mcp-proxy-for-aws-cli@latest <endpoint>`) signs requests with whatever credentials the profile or environment provides (`--profile` or `AWS_PROFILE`; `AWS_REGION` passed as metadata). This is the option that fits broker-issued credentials. [S70][S72]
  - It "does not define its own IAM actions"; the downstream service authorises the call under your normal policies. It adds two condition keys, `aws:ViaAWSMCPService` (Boolean) and `aws:CalledViaAWSMCP` (String), so a policy can deny writes made through MCP. [S71]
  - Read-only: use a read-only role, and/or the proxy's `--read-only` flag ("Disable tools which may require write permissions"). The flag hides tools; IAM is the control. [S72]
  - Status: the awslabs README still says "(in preview)" while the AWS docs describe the preview in the past tense. An explicit general-availability statement: not confirmed. [S73][S71]
- **AWS API MCP Server (`awslabs.aws-api-mcp-server`, local).** Runs with `uvx awslabs.aws-api-mcp-server@latest`. Credentials: `AWS_API_MCP_PROFILE_NAME` (recommended), otherwise boto3's default chain, including `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_SESSION_TOKEN`; `AWS_REGION` (falls back to `us-east-1`). `AWS_PROFILE` is not in its variable table. Safety switches: `READ_OPERATIONS_ONLY=true` and `REQUIRE_MUTATION_CONSENT`. Its own warnings: "IAM permissions remain the primary security control" and "some AWS read only operations can still return AWS credentials or sensitive information". Its README says it "is superseded by the official AWS MCP server". [S74]
- **Others in `awslabs/mcp`:** AWS Knowledge MCP Server (remote, docs only), AWS Documentation MCP Server, CloudWatch and CloudTrail servers. The IAM and Cloud Control API servers are marked deprecated. The repository says the "Agent Toolkit for AWS" is its successor. [S73]

### Reaching EC2 hosts without a standing SSH key

**EC2 Instance Connect.** The caller pushes a one-time public key through the API: it is placed in instance metadata "where it remains for 60 seconds", and the SSH connection must be opened within that window. An established connection "persists until the SSH session is terminated", so the 60 seconds limits the key, not the session. [S45][S46]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "ec2-instance-connect:SendSSHPublicKey",
      "Resource": "arn:aws:ec2:us-east-1:111122223333:instance/i-1234567890abcdef0",
      "Condition": { "StringEquals": { "ec2:osuser": "ec2-user" } }
    },
    {
      "Effect": "Allow",
      "Action": ["ec2:DescribeInstances", "ec2:DescribeVpcs"],
      "Resource": "*"
    }
  ]
}
```

- `ec2:osuser` "specifies the name of the OS user that can push the public key to an instance" (`ec2-user` on Amazon Linux, `ubuntu` on Ubuntu). [S45]
- Scope by instance ARN or by tag (`"Resource": "arn:aws:ec2:<region>:<acct>:instance/*"` with `aws:ResourceTag/<key>`). Without scoping, the principal "can connect to all EC2 instances". The Describe statement can be dropped for SSH-client-only use. [S45]
- Commands (CLI v2 required): `aws ec2-instance-connect send-ssh-public-key --instance-id ... --instance-os-user ... --availability-zone ... --ssh-public-key file://my_key.pub`, or the one-step `aws ec2-instance-connect ssh --instance-id ...` (`--connection-type auto|direct|eice`). [S46]
- Needs the EC2 Instance Connect package on the instance and inbound port 22 from the caller. Which AMIs ship it: not confirmed. [S46]
- Session content is not recorded by AWS; the `SendSSHPublicKey` API call is what shows in the audit trail (stated generally for authenticated API calls; the specific event was not checked, not confirmed). [S49]

**EC2 Instance Connect Endpoint**, for instances with private addresses only: [S75]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "EC2InstanceConnect",
      "Effect": "Allow",
      "Action": "ec2-instance-connect:OpenTunnel",
      "Resource": "arn:aws:ec2:us-east-1:111122223333:instance-connect-endpoint/eice-123456789abcdef",
      "Condition": {
        "NumericEquals": { "ec2-instance-connect:remotePort": "22" },
        "IpAddress": { "ec2-instance-connect:privateIpAddress": "10.0.1.0/31" },
        "NumericLessThanEquals": { "ec2-instance-connect:maxTunnelDuration": "3600" }
      }
    },
    {
      "Sid": "SSHPublicKey",
      "Effect": "Allow",
      "Action": "ec2-instance-connect:SendSSHPublicKey",
      "Resource": "*",
      "Condition": { "StringEquals": { "ec2:osuser": "ec2-user" } }
    },
    {
      "Sid": "Describe",
      "Effect": "Allow",
      "Action": ["ec2:DescribeInstances", "ec2:DescribeInstanceConnectEndpoints"],
      "Resource": "*"
    }
  ]
}
```

`maxTunnelDuration` ranges from 1 to 3,600 seconds (default 3,600), and "the connection is disconnected after the specified duration", which gives a hard session cap that plain Instance Connect lacks. [S75] Whether a public IP is needed: not confirmed (the page speaks only of private addresses).

**SSM Session Manager.** No inbound ports and no bastion; the instance needs SSM Agent and outbound HTTPS to the `ssm`, `ssmmessages` and `ec2messages` endpoints. [S76][S47] The instance-profile policy for EC2 (`AmazonSSMManagedInstanceCore`, "to enable AWS Systems Manager service core functionality") is confirmed as a policy, but the page stating it is the one required for an EC2 instance profile was not read (not confirmed). [S18][S76]

Shell session on named instances, with control of only your own sessions: [S77]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["ssm:StartSession", "ssm:SendCommand"],
      "Resource": [
        "arn:aws:ec2:us-east-1:111122223333:instance/i-02573cafcfEXAMPLE",
        "arn:aws:ssm:us-east-1:111122223333:document/SSM-SessionManagerRunShell"
      ]
    },
    {
      "Effect": "Allow",
      "Action": ["ssm:TerminateSession", "ssm:ResumeSession", "ssmmessages:OpenDataChannel"],
      "Resource": "arn:aws:ssm:*:*:session/*",
      "Condition": {
        "StringEquals": { "ssm:resourceTag/aws:ssmmessages:session-id": "${aws:userid}" }
      }
    }
  ]
}
```

- Tag scoping: `"Resource": "arn:aws:ec2:<region>:<acct>:instance/*"` with `"Condition": {"StringLike": {"ssm:resourceTag/<Key>": ["<Value>"]}}`. [S78]
- Listing the document ARN matters: it controls which kind of session may be started. The `ssm:SessionDocumentAccessCheck` condition key: not confirmed (not on the pages read). [S77][S78]
- Add `kms:GenerateDataKey` on the session-encryption key if one is configured. [S77]

SSH over Session Manager (`ssh`, `scp`, `rsync` and tools that need them): [S47]

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "ssm:StartSession",
      "Resource": [
        "arn:aws:ec2:us-east-1:111122223333:instance/i-02573cafcfEXAMPLE",
        "arn:aws:ssm:*:*:document/AWS-StartSSHSession"
      ]
    },
    {
      "Effect": "Allow",
      "Action": "ssmmessages:OpenDataChannel",
      "Resource": "arn:aws:ssm:*:*:session/*",
      "Condition": {
        "StringEquals": { "ssm:resourceTag/aws:ssmmessages:session-id": "${aws:userid}" }
      }
    }
  ]
}
```

```
# ~/.ssh/config
Host i-* mi-*
    ProxyCommand sh -c "aws ssm start-session --target %h --document-name AWS-StartSSHSession --parameters 'portNumber=%p'"
    User ec2-user
```

- This still needs an SSH key "already associated with the managed node". It removes the open port, not the key. To remove the key as well, pair it with EC2 Instance Connect: push a 60-second key, then connect through the tunnel. The pairing is an inference from the two documented mechanisms; neither page describes it. [S47][S45]
- Needs Session Manager plugin 1.1.23.0+ locally. Agent version on the node: 2.3.672.0+ per the SSH page, 3.0.222.0+ per the prerequisites page; use the higher. [S47][S76]
- To forbid SSH tunnelling for a role, deny `ssm:StartSession` on `arn:aws:ssm:*:*:document/AWS-StartSSHSession`. [S47]

**Session logging.** Session Manager can "store session log data" in an S3 bucket or "send session log data to a CloudWatch Logs log group at the end of your sessions". [S79] That the logs contain the commands and their output is stated on the overview page ("log details about commands run during sessions") but not on the two destination pages; exact content not confirmed. [S80][S79] The hard limit: "Logging isn't available for Session Manager sessions that connect through port forwarding or SSH", because Session Manager "only serves as a tunnel". [S47] If a record of what the agent typed is required, use plain shell sessions (`SSM-SessionManagerRunShell`) and deny `AWS-StartSSHSession`.

| | Standing SSH key | EC2 Instance Connect | Session Manager shell | SSH over Session Manager |
|---|---|---|---|---|
| Secret that outlives the task | Yes | No (60 s key) | No | Yes (SSH key), unless paired with Instance Connect |
| IAM-scoped per instance / tag | No | Yes | Yes | Yes |
| Inbound port 22 | Yes | Yes (or via Endpoint) | No | No |
| Hard time cap | No | Only via Endpoint (`maxTunnelDuration`) | Not confirmed | Not confirmed |
| Session content logged | No | No | Yes, if configured | No |

---

## Not confirmed (collected)

1. Exact name/suffix of the OpenTofu S3 lock object, and the S3 permissions needed for it.
2. Whether OpenTofu's S3 backend honours `credential_process` and IAM Identity Center profiles (general compatibility statement only); `AWS_CONFIG_FILE` (page documents `AWS_SHARED_CONFIG_FILE`); `assume_role.source_identity`.
3. Minimum permissions for a read-only `tofu plan`.
4. A numeric limit for the STS session token size.
5. A condition key that caps `DurationSeconds` for `AssumeRole`.
6. Whether session policies passed to `AssumeRole` appear in CloudTrail.
7. A recommended access-key rotation interval.
8. Whether EC2 key pairs expire (docs do not say they do).
9. That `s3:ListAllMyBuckets` cannot be resource-scoped (examples use `*`); the verbatim CloudFront distribution and SES identity ARN formats.
10. `ssm:SessionDocumentAccessCheck`; the exact contents of Session Manager session logs; `AmazonSSMManagedInstanceCore` as the required EC2 instance-profile policy; a time cap on Session Manager sessions.
11. Which AMIs ship EC2 Instance Connect; whether an Instance Connect Endpoint needs a public IP; the CloudTrail event for `SendSSHPublicKey`.
12. Console button labels for the create-user wizard and for creating a key on another user's behalf.
13. General-availability status of the managed AWS MCP Server.
14. `AWS_CREDENTIAL_EXPIRATION`; an environment-variable form of `credential_process`.
15. Whether `ReadOnlyAccess` can decrypt SecureString parameters (depends on KMS key policy).
16. The verbatim descriptions of the `sts:` condition keys (read from a summarised page tail); the `AWSReservedSSO_` role naming; default session duration of an IAM Roles Anywhere profile.

---

## Sources

All read 2026-12-12.

- [S1] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_access-keys.html
- [S2] https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRole.html
- [S3] https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies.html
- [S4] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_revoke-sessions.html
- [S5] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_control-access_monitor.html
- [S6] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_session-tags.html
- [S7] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_update-role-settings.html
- [S8] https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html
- [S9] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html
- [S10] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_sts-comparison.html
- [S11] https://docs.aws.amazon.com/STS/latest/APIReference/API_GetScopedCredentials.html
- [S12] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_control-access_getscopedcredentials.html
- [S13] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_common-scenarios_third-party.html
- [S14] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa_configure-api-require.html
- [S15] https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_iam-condition-keys.html
- [S16] https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_boundaries.html
- [S17] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_control-access_disable-perms.html
- [S18] https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_job-functions.html ; https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AdministratorAccess.html ; https://docs.aws.amazon.com/aws-managed-policy/latest/reference/PowerUserAccess.html ; https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AmazonSSMManagedInstanceCore.html
- [S19] https://docs.aws.amazon.com/aws-managed-policy/latest/reference/ReadOnlyAccess.html
- [S20] https://docs.aws.amazon.com/aws-managed-policy/latest/reference/ViewOnlyAccess.html
- [S21] https://docs.aws.amazon.com/aws-managed-policy/latest/reference/SecurityAudit.html
- [S22] https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html
- [S23] https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html
- [S24] https://docs.aws.amazon.com/singlesignon/latest/userguide/howtosessionduration.html
- [S25] https://docs.aws.amazon.com/singlesignon/latest/userguide/permissionsetsconcept.html ; https://docs.aws.amazon.com/singlesignon/latest/userguide/authconcept.html
- [S26] https://docs.aws.amazon.com/singlesignon/latest/userguide/howtocreatepermissionset.html ; https://docs.aws.amazon.com/singlesignon/latest/userguide/useraccess.html (and its linked assign-users and revoke-user-permissions pages)
- [S27] https://docs.aws.amazon.com/rolesanywhere/latest/userguide/introduction.html
- [S28] https://docs.aws.amazon.com/rolesanywhere/latest/userguide/credential-helper.html
- [S29] https://docs.aws.amazon.com/rolesanywhere/latest/userguide/authentication-create-session.html
- [S30] https://docs.aws.amazon.com/ses/latest/dg/smtp-credentials.html
- [S31] https://docs.aws.amazon.com/ses/latest/dg/control-user-access.html
- [S32] https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazonsimpleemailservicev2.html
- [S33] https://docs.aws.amazon.com/AmazonS3/latest/userguide/example-policies-s3.html
- [S34] https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazons3.html
- [S35] https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazoncloudfront.html
- [S36] https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazonses.html
- [S37] https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazondynamodb.html
- [S40] https://opentofu.org/docs/language/settings/backends/s3/
- [S41] https://opentofu.org/docs/v1.10/intro/whats-new/
- [S42] https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-key-pairs.html
- [S43] https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/create-key-pairs.html
- [S44] https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/replacing-key-pair.html
- [S45] https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-connect-configure-IAM-role.html
- [S46] https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/connect-linux-inst-eic.html ; https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-connect-methods.html ; https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-connect-prerequisites.html
- [S47] https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-getting-started-enable-ssh-connections.html ; https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-auditing.html
- [S48] https://docs.aws.amazon.com/awscloudtrail/latest/userguide/logging-management-events-with-cloudtrail.html
- [S49] https://docs.aws.amazon.com/IAM/latest/UserGuide/cloudtrail-integration.html
- [S50] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_users_create.html
- [S51] https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create_for-custom.html
- [S52] https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_create-console.html
- [S53] https://docs.aws.amazon.com/IAM/latest/UserGuide/access-key-self-managed.html
- [S54] https://docs.aws.amazon.com/cli/latest/reference/iam/ (create-user, create-role, put-role-policy, attach-role-policy, put-user-policy, create-policy, update-assume-role-policy, update-role, create-access-key, update-access-key, delete-access-key, list-access-keys, get-access-key-last-used) ; https://docs.aws.amazon.com/cli/latest/reference/cloudtrail/lookup-events.html
- [S55] https://docs.aws.amazon.com/cli/latest/reference/sts/assume-role.html ; https://docs.aws.amazon.com/cli/latest/reference/sts/get-caller-identity.html
- [S56] https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sourcing-external.html
- [S57] https://docs.aws.amazon.com/sdkref/latest/guide/feature-process-credentials.html
- [S58] https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-role.html
- [S59] https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-files.html
- [S60] https://docs.aws.amazon.com/IAM/latest/UserGuide/id-credentials-access-keys-update.html
- [S61] https://docs.aws.amazon.com/awscloudtrail/latest/userguide/view-cloudtrail-events.html
- [S62] https://docs.aws.amazon.com/awscloudtrail/latest/userguide/logging-data-events-with-cloudtrail.html
- [S63] https://docs.aws.amazon.com/AmazonS3/latest/userguide/cloudtrail-logging-s3-info.html
- [S64] https://docs.aws.amazon.com/ses/latest/dg/logging-using-cloudtrail.html
- [S65] https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-event-reference-user-identity.html
- [S66] https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_last-accessed.html
- [S67] https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-authentication.html
- [S68] https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-envvars.html
- [S69] https://docs.aws.amazon.com/agent-toolkit/latest/userguide/mcp-server.html
- [S70] https://docs.aws.amazon.com/agent-toolkit/latest/userguide/getting-started-aws-mcp-server.html
- [S71] https://docs.aws.amazon.com/agent-toolkit/latest/userguide/security_iam_service-with-iam.html ; https://docs.aws.amazon.com/agent-toolkit/latest/userguide/security_iam_id-based-policy-examples.html
- [S72] https://github.com/aws/mcp-proxy-for-aws
- [S73] https://github.com/awslabs/mcp
- [S74] https://github.com/awslabs/mcp/blob/main/src/aws-api-mcp-server/README.md
- [S75] https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/permissions-for-ec2-instance-connect-endpoint.html
- [S76] https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-prerequisites.html
- [S77] https://docs.aws.amazon.com/systems-manager/latest/userguide/getting-started-restrict-access-quickstart.html
- [S78] https://docs.aws.amazon.com/systems-manager/latest/userguide/getting-started-restrict-access-examples.html
- [S79] https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-logging-s3.html ; https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-logging-cloudwatch-logs.html
- [S80] https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-logging.html
