# Proposal: nickname-only "guest" access (no sign-in required)

| | |
|---|---|
| Status | ADOPTED 2026-12-07 (owner decision: guest by default; guests may host, with an attach-email nudge; push notifications stay P1). Implemented as ACC-12; see [06-auth-flows.md](06-auth-flows.md) §3b and [03-api-reference.md](03-api-reference.md). |
| Date | 2026-12-07 |
| Trigger | Owner asked whether users could skip login and just use a nickname, like 雪友拼车 (carpool.vctvisuals.ca) |

## 1. What the reference site does

From its client code: no accounts. Each device gets a local identity (`localStorage`), the person types a nickname and optionally a WeChat id or phone. Contact details are stored only as an irreversible hash, used to recognise the same person on a new device; an admin "merges" records that look like the same person. Owners edit their own posts from the device that created them; if the device is lost, "message the admin on WeChat and they fix it". Notifications are web push. Posts can be exported as an image for the WeChat group.

## 2. Why it fits our audience

- Zero friction inside WeChat's browser: no Google (blocked there), no one-time code email (SES sandbox, spam folders, older users).
- It mirrors the 接龙 habit: type your name, you're on the list.
- The host still needs continuity across devices and real notifications; those can stay optional.

## 3. Recommended design: guest by default, account optional

Reuse everything already built. A guest is a real Cognito user with a random secret the device keeps; the API, the JWT authorizer and the data model do not change.

```mermaid
sequenceDiagram
  autonumber
  participant U as First-time user
  participant A as App
  participant API as Lambda http
  participant P as Cognito user pool
  U->>A: open share link, tap 报名
  A->>U: ask for a nickname (昵称) only
  A->>API: POST /v1/guest { displayName }
  API->>P: AdminCreateUser guest-<id> (no email) + AdminSetUserPassword(random 32 chars, permanent)
  API-->>A: { username, password }
  A->>P: signIn(username, password) silently, store secret in SecureStore / localStorage
  P-->>A: Cognito tokens (same as any user)
  A->>API: PUT /v1/me { displayName } then POST /v1/events/{id}/signups
```

- **Identity**: the pool `sub`, exactly as today. Everything downstream (signups, money, host rights) keeps working.
- **Profile**: `email` becomes optional on guests; nickname is the only required field.
- **Upgrade ("attach an account")**: from Profile, add an email (one-time code) or Google; the API links it to the same pool user (`AdminUpdateUserAttributes` + verification, `AdminLinkProviderForUser` for Google). After that the person can sign in on another device and gets email notifications. Hosts are nudged to do this once.
- **Lost device without an upgrade**: the nickname and its history are gone, same as the reference site. Hosts can remove or re-add people, so a game is never blocked.
- **Notifications**: guests have no email, so waitlist promotion is visible only in the app or via a later push notification (P1). The share-link page already shows live status.
- **Abuse**: throttle `POST /v1/guest` (gateway stage limits plus a per-IP cap in the Lambda), create at most one guest per device, and let hosts remove anyone. Nicknames are not unique; the roster shows a small colour avatar per user so two "Alex" are distinguishable.
- **Cost**: Cognito counts guests as monthly active users; free up to 10,000 MAU on the current plan.

## 4. Alternatives considered

| Option | Why not first choice |
|---|---|
| Fully anonymous, no identity, nickname per signup | Anyone can remove anyone, no money tracking per person, no host control without secret links |
| Cognito identity pool unauthenticated identities + IAM-signed requests | Clean, but replaces the JWT authorizer and the user id scheme; more rework for the same user experience |
| Our own guest JWTs | Needs a custom authorizer and key management; the pool already does this job |

## 5. Effort

| Part | Work |
|---|---|
| API | `POST /v1/guest`, optional email on profiles, attach-email and link-Google endpoints, throttling (about a day) |
| Infra | Grants for AdminCreateUser, AdminSetUserPassword, AdminUpdateUserAttributes, AdminLinkProviderForUser; stage throttle on the guest route (small) |
| Expo client | First-run nickname screen, silent guest sign-in, "attach account" screen, nudge for hosts (about a day) |
| Vite web | Same, by its owner |
| Docs | Spec ACC-1/ACC-2 become "nickname first, account optional"; auth flows doc gains the guest sequence |

## 6. Decision needed

1. Adopt guest-by-default with optional account upgrade (recommended)?
2. Should hosting require an attached account, or may a pure guest host too? Recommended: guests may host, with a one-line nudge to attach an email so they keep control if the phone changes.
3. Keep push notifications as the P1 follow-up so guests get waitlist and fee updates without email?
