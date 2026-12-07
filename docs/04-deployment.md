# BadmintonSmash — Deployment Runbook

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 22.x | `.nvmrc` in repo root |
| npm | 10+ | workspaces |
| AWS CLI | 2.x | credentials for the target account |
| Docker | any | DynamoDB Local for API tests and local dev |
| EAS CLI | latest | only for store builds (`npm i -g eas-cli`) |

AWS region defaults to `us-west-2`. Override with `-c region=<region>` on CDK commands or `AWS_REGION` for scripts.

## One-time account setup

```bash
# 1. Bootstrap CDK in the account/region (once; default qualifier)
npx cdk bootstrap aws://<account-id>/us-west-2

# 2. Create the GitHub OIDC deploy role (once)
cd infra && npx cdk deploy Smash-Bootstrap -c githubRepo=zheng808/BadmintonSmash
```

## Deploy an environment

```bash
npm ci

# Infra (CDK orders the stacks: Web → Persistence → Backend, because the web URL
# feeds Cognito callback URLs and API CORS)
cd infra
npx cdk deploy 'Smash-dev-*' -c env=dev -c senderEmail=you@example.com -c alarmEmail=you@example.com --require-approval never

# Pull stack outputs into the client env file
cd .. && scripts/pull-env.sh dev          # writes client/.env.dev

# Web bundle: expo export with the env file sourced, s3 sync, CloudFront invalidation
scripts/deploy-web.sh dev
```

Prod is the same with `env=prod`. For a custom domain add `-c domain=smash.example.com -c hostedZoneId=Z... -c hostedZoneName=example.com`; outside us-east-1 also create the ACM certificate in us-east-1 manually and pass `-c certificateArn=` (CloudFront only accepts us-east-1 certificates).

## Share page and guest sign-up

Nothing extra to configure; two things to know after a deploy:

- The Web stack now includes `Smash-<env>-share`, a Lambda behind the CloudFront `/e/*` behaviour that serves `index.html` with per-event Open Graph tags (EVT-15). It reads the event table by name (`smash-<env>`, or `-c tableName=`) and `index.html` from the web bucket, so deploy the web bundle (`web/deploy.sh <env>`) before expecting previews. The preview image is `web/public/og-image.jpg`, copied to the bucket root by the Vite build; the Expo web export does not include it.
- The API Lambda gained `cognito-idp:AdminCreateUser` and `AdminSetUserPassword` for guest accounts (ACC-12), and the HTTP API has a `POST /v1/public/guest` route with its own throttle. Guests are real pool users named `guest-<uuid>@guest.badmintonsmash.invalid`; they count toward Cognito MAU (free to 10,000 on ESSENTIALS).

## Custom domain for the web app

The AWS account is on the Free Tier plan, which cannot register domains through Route 53, so the domain is bought at an outside registrar (Cloudflare Registrar, Namecheap, or a CIRA registrar for `.ca`). After that, two ways to run DNS:

**Option A (recommended): Route 53 hosted zone, everything automated by CDK ($0.50/month)**

```bash
# 1. Create the zone and point the registrar's nameservers at it (4 NS records shown by this command)
aws route53 create-hosted-zone --name example.ca --caller-reference "$(date +%s)" \
  --query 'DelegationSet.NameServers' --output text

# 2. CloudFront certificates must live in us-east-1; request one there with DNS validation
aws acm request-certificate --region us-east-1 --domain-name play.example.ca \
  --validation-method DNS --query CertificateArn --output text
# add the CNAME it asks for to the zone (aws acm describe-certificate ... shows it), wait for ISSUED

# 3. Deploy with the domain; the Web stack adds the alias records and the CloudFront alternate name
cd infra && npx cdk deploy 'Smash-dev-*' -c env=dev ...usual flags... \
  -c domain=play.example.ca -c hostedZoneId=Z... -c hostedZoneName=example.ca -c certificateArn=arn:aws:acm:us-east-1:...
```

**Option B: keep DNS at the registrar or Cloudflare (free, two manual records)**

Same certificate request in us-east-1, but you add the ACM validation CNAME and a CNAME `play.example.ca → <DistributionDomainName>` at the registrar yourself (Cloudflare: proxy status "DNS only"). Deploy with `-c domain=play.example.ca -c certificateArn=...` and no hosted-zone flags.

**After the domain is live, in this order**

1. Deploy `Smash-<env>-Persistence` and `Smash-<env>-Backend` again with the same flags: the web URL feeds the Cognito app-client callback URLs and the API CORS list.
2. `scripts/pull-env.sh <env>` then republish the web bundle, so the OAuth redirect and share links use the new URL.
3. Google OAuth needs no change (its redirect URI is the Cognito domain), but existing guests keep their accounts only if the site is served from the same origin as before, so publish the domain before inviting real users.
4. Google Maps: add `https://badmintonsmash.ca/*` (and `www`) to the Places API key's website restrictions in Google Cloud Console, or the venue picker stops working on the new origin.

Current dev setup (2026-12-07): domain `badmintonsmash.ca`, hosted zone `Z073630733ML7IGTA64Y6`, certificate `arn:aws:acm:us-east-1:242803616154:certificate/f2715406-6f6f-46e8-b6a7-3f252527456e` (apex + www), deploy with `-c additionalDomains=www.badmintonsmash.ca` as well.

**New-domain filtering (seen 2026-12-07):** Shaw/Rogers resolvers (64.59.144.93, 64.59.150.139) answered `badmintonsmash.ca` with 146.112.61.110, the Cisco Umbrella block page, while Google, Cloudflare and OpenDNS's public resolvers returned CloudFront. That is the "newly seen domain" category on Shaw's filtered DNS; it normally clears by itself within days. If it persists, file a categorization dispute at https://talosintelligence.com/reputation_center (domain owner) and re-check with `dig +short A badmintonsmash.ca @64.59.144.93`.

Optional later: `api.example.ca` for the API (API Gateway custom domain, certificate in us-west-2) and `auth.example.ca` for the Cognito hosted domain (certificate in us-east-1); both change nothing functionally.

## Google sign-in (optional but P0 for prod)

1. In Google Cloud Console create an OAuth client (Web application). Authorized redirect URI: `https://<CognitoDomain>/oauth2/idpresponse`, where `CognitoDomain` is the Backend stack output. The prefix comes from `-c cognitoDomainPrefix=`; the live dev environment uses `badmintonsmash-dev-6154` (so the URI is `https://badmintonsmash-dev-6154.auth.us-west-2.amazoncognito.com/oauth2/idpresponse`). Pass the same prefix on every deploy of that environment, otherwise CloudFormation replaces the domain and the Google client's URI stops matching.
2. Store the credentials in Secrets Manager and pass the secret name as CDK context:

```bash
aws secretsmanager create-secret --name smash/prod/google \
  --secret-string '{"clientId":"<id>.apps.googleusercontent.com","clientSecret":"<secret>"}'
npx cdk deploy 'Smash-prod-*' -c env=prod -c googleSecretName=smash/prod/google ...
```

3. `scripts/pull-env.sh` writes `EXPO_PUBLIC_OAUTH_DOMAIN` so the client shows the Google button. Inside WeChat's in-app browser the button is hidden by design (Google blocks webviews).

WeChat login (P1) needs a verified WeChat Open Platform account and the OIDC shim described in the system design; it is not part of this runbook yet.

## Email (SES)

1. The Backend stack creates an SES email identity for `-c senderEmail=`. Click the verification link that AWS sends.
2. New accounts are in the **SES sandbox**: mail only reaches verified addresses. Verify tester addresses in the SES console, or request production access (SES console → Account dashboard → Request production access; usually approved within a day).
3. Once the sender is verified, redeploy with `-c cognitoSesEmail=true` so Cognito sends one-time codes through SES. Without it Cognito uses its default sender, which is capped at 50 emails per day per account.
4. For a custom domain, switch to a domain identity (`-c senderDomain=`) so DKIM and SPF are set up by CDK via Route 53.

## Local development

```bash
docker compose up -d dynamodb            # DynamoDB Local on :8000
npm run dev -w api              # Hono on http://localhost:3000, creates the table if missing
npm run dev -w client               # Expo dev server; press w for web, i for iOS simulator
```

The local API accepts `x-dev-user: <id>` instead of a JWT when `DEV_AUTH=1`. The client uses it when `EXPO_PUBLIC_DEV_AUTH=1`.

## Mobile builds

```bash
cd client
eas build --profile preview --platform all      # internal distribution
eas build --profile production --platform all   # store builds
eas submit --platform ios
```

Bundle identifiers, scheme and store metadata are in `app.config.ts`. Set `EXPO_PUBLIC_*` values per profile in `eas.json`.

## CI/CD

- `ci.yml`: typecheck, lint, tests (DynamoDB Local service container), `cdk synth` for both envs.
- `deploy.yml`: on push to `main`, assumes the OIDC role and runs the deploy steps above for prod; on push to `develop` for dev.
- Required GitHub secrets: none for AWS (OIDC). Repository variables: `AWS_ACCOUNT_ID`, `AWS_REGION`, `SENDER_EMAIL`.

## Operations

- Alarms email the address given by `-c alarmEmail=`. Confirm the SNS subscription once.
- Logs: CloudWatch log groups `/aws/lambda/Smash-<env>-api`, `-notifier`, `-housekeeping`. Filter by `requestId` from the `x-request-id` response header.
- DLQ: `Smash-<env>-notifications-dlq`. Inspect messages, fix, then redrive from the SQS console.
- Backups: DynamoDB point-in-time recovery (35 days). Restore creates a new table; point the Backend stack at it with `-c tableName=`.

## Teardown

```bash
cd infra && npx cdk destroy 'Smash-dev-*' -c env=dev
```

Persistence resources are `RETAIN`; delete the table and user pool manually if you really want them gone.
