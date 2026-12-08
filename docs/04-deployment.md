# BadmintonSmash — Deployment Runbook

| | |
|---|---|
| Status | Current as of 2026-12-07 (dev environment live at https://badmintonsmash.ca) |
| Audience | Whoever deploys by hand from a laptop with the AWS CLI configured |
| Companion docs | [02-system-design.md](02-system-design.md) §10–11, [05-architecture-diagrams.md](05-architecture-diagrams.md) §2 |

## 1. What gets deployed, and how

| Piece | Lives in | Deployed by | When to run it |
|---|---|---|---|
| API Lambdas (http, notifier, housekeeping), HTTP API, queue, alarms | `Smash-<env>-Backend` stack | `cdk deploy Smash-<env>-Backend` | any change under `api/` or `shared/` |
| DynamoDB table, Cognito pool, hosted domain, Google IdP | `Smash-<env>-Persistence` stack | `cdk deploy Smash-<env>-Persistence` | rarely; auth or table settings |
| S3 bucket, CloudFront, share-page Lambda, custom domain records | `Smash-<env>-Web` stack | `cdk deploy Smash-<env>-Web` | infra changes under `infra/lib/web-stack.ts` or `api/src/lambda/share.ts` |
| Web app bundle (the live site, Vite) | S3 bucket of the Web stack | `web/deploy.sh <env>` | any change under `web/` |
| Expo web export (alternative bundle, not published today) | same bucket | `scripts/deploy-web.sh <env>` | only if the Expo build is chosen for the web |
| iOS / Android apps | App Store / Play | `eas build`, `eas submit` | store releases |

Two bundles cannot share one bucket: publish either the Vite site **or** the Expo export, never both. Today the Vite site is live.

Environments are `dev` and `prod`, prefixing every stack and resource name. Only `dev` exists today, and the custom domain points at it.

## 2. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | 22 (`.nvmrc`) | `node --version` |
| npm | 10+ | `npm --version` |
| AWS CLI v2 with credentials for account `242803616154` | 2.x | `aws sts get-caller-identity` |
| Docker runtime for DynamoDB Local (tests), or skip with `MEMORY_STORE=1` | any | `docker ps` (on this Mac: Colima, see §9) |
| EAS CLI (store builds only) | latest | `npm i -g eas-cli` |

Region is always `us-west-2`; pass `-c region=` only if you ever change it.

## 3. One-time setup (already done for dev, listed so prod can copy it)

1. **CDK bootstrap** (once per account/region, default qualifier): `npx cdk bootstrap aws://242803616154/us-west-2`.
2. **Domain**: registered at Porkbun; Route 53 hosted zone `Z073630733ML7IGTA64Y6` for `badmintonsmash.ca`; nameservers set at Porkbun to the four `awsdns` servers of that zone.
3. **CloudFront certificate** in `us-east-1` (CloudFront only accepts that region): `arn:aws:acm:us-east-1:242803616154:certificate/f2715406-6f6f-46e8-b6a7-3f252527456e`, covers the apex and `www`, validated by DNS records in the zone.
4. **Google OAuth client** (Google Cloud Console → Google Auth Platform → Clients → Web application) with authorized redirect URI `https://badmintonsmash-dev-6154.auth.us-west-2.amazoncognito.com/oauth2/idpresponse`; its id and secret stored in Secrets Manager as `smash/dev/google` (`{"clientId":"...","clientSecret":"..."}`).
5. **SES sender** `lizheng808@gmail.com` verified in SES (the account is still in the SES sandbox: only verified recipients get email).
6. **Google Maps key** restricted to the Places API, with `https://badmintonsmash.ca/*` and `https://www.badmintonsmash.ca/*` as allowed referrers; passed to the web build as `GOOGLE_MAPS_KEY`.

## 4. The standard release, by hand

Run everything from the repo root unless a step says otherwise.

### Step 0 — verify locally (2 minutes)

```bash
npm ci                      # only after dependency changes
npm run typecheck           # every workspace
DYNAMODB_ENDPOINT=http://localhost:8001 AWS_REGION=us-west-2 AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local npm test
# no Docker? run the API tests in memory instead:
MEMORY_STORE=1 npm test -w api
```

Expected today: shared 29, api 96, infra 16 tests passing. Do not deploy a red tree.

### Step 1 — deploy the stacks

The flags below are the **dev** environment's identity. Pass all of them every time; dropping one changes or removes a live resource (for example, omitting `cognitoDomainPrefix` replaces the Cognito hosted domain and breaks Google sign-in; omitting `googleSecretName` removes the Google identity provider).

```bash
cd infra
export AWS_REGION=us-west-2
FLAGS=(-c env=dev
  -c cognitoDomainPrefix=badmintonsmash-dev-6154
  -c senderEmail=lizheng808@gmail.com
  -c alarmEmail=lizheng808@gmail.com
  -c cognitoSesEmail=true
  -c googleSecretName=smash/dev/google
  -c domain=badmintonsmash.ca
  -c hostedZoneId=Z073630733ML7IGTA64Y6
  -c hostedZoneName=badmintonsmash.ca
  -c certificateArn=arn:aws:acm:us-east-1:242803616154:certificate/f2715406-6f6f-46e8-b6a7-3f252527456e
  -c additionalDomains=www.badmintonsmash.ca)

npx cdk diff 'Smash-dev-*' "${FLAGS[@]}"                       # review first; "no changes" is normal for untouched stacks

# API-only change (most releases): Backend only, about 2 minutes
npx cdk deploy Smash-dev-Backend --exclusively --require-approval never "${FLAGS[@]}"

# Infra change touching several stacks: let CDK order them (Web → Persistence → Backend), 5–10 minutes
npx cdk deploy 'Smash-dev-*' --require-approval never "${FLAGS[@]}"
cd ..
```

`--exclusively` deploys only the named stack; without it CDK also walks dependencies (harmless, they report "no changes").

### Step 2 — publish the web app

```bash
export AWS_REGION=us-west-2
GOOGLE_MAPS_KEY='<the Places API key>' scripts/pull-env.sh dev   # writes web/.env.dev and client/.env.dev from stack outputs
web/deploy.sh dev                                                # vite build, s3 sync --delete, CloudFront invalidation
```

Re-run `pull-env.sh` whenever stack outputs change (API URL, pool, Cognito domain, web URL). The env files are generated and git-ignored.

### Step 3 — smoke checks (1 minute)

```bash
curl -s https://zfi5ykfuq7.execute-api.us-west-2.amazonaws.com/v1/health          # {"ok":true,...}
curl -s -o /dev/null -w '%{http_code}\n' https://badmintonsmash.ca/                # 200
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://dugt1bg3jfc3u.cloudfront.net/   # 301 → https://badmintonsmash.ca/
curl -s -X POST https://zfi5ykfuq7.execute-api.us-west-2.amazonaws.com/v1/public/guest -H 'content-type: application/json' -d '{}'   # 400 validation (endpoint alive)
```

Then, on a phone: open a session link signed out, join with a nickname, see yourself on the roster, cancel. If your resolver still shows a block page for the domain (Shaw filtered DNS), test on mobile data.

### Optional — publish the Expo web export instead of the Vite site

```bash
scripts/pull-env.sh dev          # client/.env.dev
scripts/deploy-web.sh dev        # expo export --platform web, s3 sync, invalidation
```

Only one of the two bundles can be live; switching back means re-running `web/deploy.sh dev`.

## 5. Mobile builds (Expo, EAS)

```bash
cd client
eas build --profile preview --platform all      # internal distribution (TestFlight / APK)
eas build --profile production --platform all   # store builds; autoIncrement is on
eas submit --platform ios
```

Profiles are in `client/eas.json`; all set `EXPO_PUBLIC_DEV_AUTH=0`. Set the `EXPO_PUBLIC_*` values for the target environment in the profile `env` or as EAS secrets before building (same values as `client/.env.<env>`). Google sign-in on native still needs `@aws-amplify/rtn-web-browser`; Apple sign-in is required before the iOS store release.

## 6. GitHub Actions

- `ci.yml` runs on every push and pull request: typecheck, tests (DynamoDB Local service container), `cdk synth` for dev and prod. No AWS credentials involved.
- `deploy.yml` is **manual** (`workflow_dispatch`, choose `dev` or `prod`) and needs the `Smash-Bootstrap` stack (GitHub OIDC role) plus repository variables: `AWS_ACCOUNT_ID`, `AWS_REGION`, `SENDER_EMAIL`, `ALARM_EMAIL`, `COGNITO_DOMAIN_PREFIX`, `GOOGLE_SECRET_NAME`, `COGNITO_SES_EMAIL`, `WEB_DOMAIN`, `HOSTED_ZONE_ID`, `HOSTED_ZONE_NAME`, `CERTIFICATE_ARN`, `ADDITIONAL_DOMAINS`. Neither the role nor the variables exist yet, so pushes cannot deploy anything today. To enable it: `cd infra && npx cdk deploy Smash-Bootstrap -c githubRepo=zheng808/BadmintonSmash`, then set the variables to the dev values above and run the workflow for `dev` once while watching it.

## 7. Creating prod (first time)

Owner decisions so far: nickname-first, no SES setup for prod initially, Google optional; suggested sender `lizheng808+prod@gmail.com` to avoid clashing with the dev identity.

1. Pick the prod web host name (for example the apex `badmintonsmash.ca` for prod and `dev.badmintonsmash.ca` for dev, which means moving dev off the apex first) and request a `us-east-1` certificate for it; validate via the existing zone.
2. Verify the prod sender in SES (or omit `cognitoSesEmail` and accept Cognito's 50 emails/day until SES is ready).
3. Create `smash/prod/google` only if Google sign-in is wanted at launch; its redirect URI uses the prod Cognito prefix.
4. Deploy: `npx cdk deploy 'Smash-prod-*' --require-approval never -c env=prod -c cognitoDomainPrefix=badmintonsmash-prod-6154 -c senderEmail=lizheng808+prod@gmail.com -c alarmEmail=... -c domain=... -c hostedZoneId=Z073630733ML7IGTA64Y6 -c hostedZoneName=badmintonsmash.ca -c certificateArn=... [-c googleSecretName=smash/prod/google -c cognitoSesEmail=true]`.
5. `GOOGLE_MAPS_KEY=... scripts/pull-env.sh prod && web/deploy.sh prod`, add the prod host to the Maps key referrers, smoke-check as in §4 step 3.
6. Request SES production access before inviting real users who attach emails.

Record the prod flags here once chosen; they must be repeated on every prod deploy.

## 8. Rollback

- **API**: check out the previous good commit for `api/` and `shared/` (`git checkout <sha> -- api shared`) and redeploy the Backend stack with the usual flags. Always go through `cdk deploy`; never update Lambda code directly, or CloudFormation drifts from reality.
- **Web**: `git checkout <sha> -- web && web/deploy.sh dev`.
- **Data**: the table has point-in-time recovery (35 days). Restore creates a new table; point the Backend at it with `-c tableName=<restored>` and redeploy.

## 9. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `UPDATE_ROLLBACK_FAILED` on a stack | a resource could not be rolled back (seen once with a stage per-route setting referencing a route) | `aws cloudformation continue-update-rollback --stack-name <stack> --resources-to-skip <LogicalId>`, then fix the ordering in code and redeploy |
| Web stack fails with "Cannot delete export ... in use" | another stack imports a value the stack stopped exporting | keep the export alive (`this.exportValue(...)`, already done for the CloudFront domain), deploy, then remove |
| Google button missing after a deploy | `GoogleSignIn` output `disabled` because `googleSecretName` was omitted | redeploy Persistence with the flag |
| `redirect_uri_mismatch` from Google | Cognito domain changed (prefix flag omitted) or the Google client lacks the `idpresponse` URI | redeploy with `cognitoDomainPrefix`, fix the URI in Google Cloud Console |
| Page loads but every API call fails | page served from an origin not in the API CORS list | only `https://badmintonsmash.ca` is allowed; old `cloudfront.net` and `www` now 301 to it |
| Blank page right after a web publish | stale HTML shell pointing at deleted asset files | fixed (share Lambda re-reads `index.html`); if it recurs, invalidate `/*` again |
| Domain shows a block page on Shaw/Rogers Wi-Fi | Cisco Umbrella "newly seen domain" category on the ISP's filtered DNS | clears by itself in days; dispute at talosintelligence.com if not; test on mobile data |
| One-time codes not arriving | SES sandbox (only verified recipients) or Cognito default sender cap | verify the tester address, request SES production access |
| Tests fail with "DynamoDB Local not reachable" | container not running | `docker compose up -d dynamodb` (port 8000) or run with `DYNAMODB_ENDPOINT=http://localhost:8001` for the long-running Colima container; or `MEMORY_STORE=1` |
| Docker Desktop refuses commands on this Mac | org sign-in required | use Colima: `colima start`, `DOCKER_HOST=unix://$HOME/.colima/default/docker.sock DOCKER_CONFIG=$HOME/claudetmp/dockercfg docker ...` |

Logs: CloudWatch log groups `/aws/lambda/Smash-dev-http`, `-notifier`, `-housekeeping`, `-share`; filter by the `x-request-id` header from any API response. Alarms email `lizheng808@gmail.com` (SNS topic `Smash-dev-alarms`). Dead letters: queue `Smash-dev-notifications-dlq`.

## 10. Reference

**Live dev outputs**

| Output | Value |
|---|---|
| Web | https://badmintonsmash.ca (CloudFront `E2EQLPZDVR2J3E`, bucket `smash-dev-web-242803616154-us-west-2`) |
| API | https://zfi5ykfuq7.execute-api.us-west-2.amazonaws.com/v1 |
| Cognito pool / client | `us-west-2_fkM4lGUZ8` / `29hijhntjlr7ijgnlo603ebev8`; hosted domain `badmintonsmash-dev-6154.auth.us-west-2.amazoncognito.com` |
| Table | `smash-dev` |
| Queue | `Smash-dev-notifications` (+ `-dlq`) |

**CDK context keys**

| Key | Required | Purpose |
|---|---|---|
| `env` | yes | `dev` or `prod` |
| `cognitoDomainPrefix` | yes once set | hosted-UI domain prefix; changing it breaks the Google redirect URI |
| `senderEmail` | prod yes, dev warns | SES sender identity for notifications and (with `cognitoSesEmail=true`) one-time codes |
| `alarmEmail` | no | alarm subscriber |
| `cognitoSesEmail` | no | `true` after the sender is verified |
| `googleSecretName` | no | enables Google sign-in from a Secrets Manager secret |
| `domain`, `hostedZoneId`, `hostedZoneName`, `certificateArn`, `additionalDomains` | with a custom domain | CloudFront aliases, Route 53 records, us-east-1 certificate |
| `allowedOrigins` | no | extra CORS/OAuth origins (dev adds localhost ports automatically) |
| `tableName` | no | point Backend at a restored table |
| `region` | no | default `us-west-2` |

Environment files written by `scripts/pull-env.sh`: `client/.env.<env>` (`EXPO_PUBLIC_*`) and `web/.env.<env>` (`VITE_*`), both git-ignored.

## 11. Teardown

```bash
cd infra && npx cdk destroy 'Smash-dev-*' "${FLAGS[@]}"
```

Persistence resources (table, user pool) are `RETAIN`: delete them manually if you really want them gone, and remember the hosted zone and the certificate are outside CDK.
