# Proposal: play history, "played together" ties, and reminders

| | |
|---|---|
| Status | PROPOSED (brainstorm, awaiting owner decision on scope and phasing) |
| Date | 2026-12-07 |
| Trigger | Owner idea: players can see how many times they have played and how often they have played with each person in the group; remind players as the session approaches |

## Part A — Play history and "played together"

### What players would see

- **My record** (Profile): 已打 23 场 · 本月 4 场 · 最近 11月20日 · 主办 6 场.
- **常一起打的球友** (Profile): ranked list "小明 ×12 · Wei ×9 · 张伟 ×7", tap a name for the shared history (dates, venues).
- **On a roster**: a small "×5" tag next to people you have played with before; on the event page: "本场有 4 位你打过球的球友".
- **Player card** (tap an avatar): nickname, level, 一起打过 5 次 · 上次 11月20日 · 常去 Richmond Oval.
- **Host view** (host only): regulars list, attendance rate, no-show count. Useful for seating waitlists fairly; kept private to the host.
- **Streaks and milestones** (fun, cheap): "连续 4 周", "第 50 场", shown as a one-line badge in the record.

Scope: "within that group" — groups are not built yet (P1). First version scopes counts globally plus a per-host breakdown ("in Alex's sessions ×12"), which is what a group effectively is today; when Groups land the same counters gain a `groupId` dimension.

### How it is computed (fits the current data model)

Source of truth already exists: a `SIGNUP` with `status = confirmed` and `attended !== false` on an event that reached `completed`. Nothing new is asked of players; hosts already mark no-shows.

1. When an event completes (host taps 完成, or housekeeping auto-completes 24 h after the end), the API publishes `event.completed` with the attendee ids and stores an `attendeeSnapshot` on the event.
2. A small `stats` consumer (same notifications queue, new message type) updates:
   - `USER#<id> / STATS`: `playedCount`, `hostedCount`, `lastPlayedAt`, `byHost: { hostId: count }`, `byVenue`, `monthly: { "2026-12": n }`.
   - `USER#<A> / PLAYED_WITH#<B>` and the mirror `USER#<B> / PLAYED_WITH#<A>`: `count`, `firstAt`, `lastAt`, `byHost`. One partition query per user returns their whole network (bounded: a few hundred rows at most).
   - `EVENT#<id> / META.statsVersion` so reprocessing is idempotent; if attendance is edited after completion, the consumer diffs the new snapshot against the old one and decrements/increments only the changed pairs.
3. Reads: `GET /v1/me/stats` (record + top ties), `GET /v1/users/{id}/card?eventId=` (mutual count only, for the player card), roster responses gain `playedWithMeCount` per row (one batch read of `PLAYED_WITH#` rows for the viewer).

Costs: a 12-person session writes 12 stats rows + 132 pair rows (66 pairs × 2), all small; well inside the free tier at community scale.

### Privacy rules

- A count is visible only to the two people it concerns, and to the host of the sessions it came from.
- No public leaderboard by default; an opt-in "本群排行" can come with Groups.
- Guests count like everyone else; an attached email is not required.
- Deleting an account removes the user's rows and the mirrored pair rows.

### Later extensions

- **Games, not sessions**: once a court-rotation feature exists (P2), track doubles partners and opponents per game, win/loss optional.
- **Manual backfill**: let a host import past 接龙 lists (paste the text) to seed history.
- **Skill signal**: average level of people you play with, as an input to "balanced courts".

## Part B — Reminders as the session approaches

### Channels, honestly ranked for this audience

| Channel | Reaches guests (no email)? | Works inside WeChat? | Cost | Notes |
|---|---|---|---|---|
| **Add to calendar** (.ics / Google Calendar link offered at sign-up) | yes | yes | none | The phone's own calendar does the reminding. Highest value per effort. |
| **Host reminder text** (one-tap 复制提醒 into the WeChat group the day before) | yes | yes | none | Matches how groups already run; also lets the host nudge no-shows to 取消报名. |
| **In-app banner** on open ("明天 20:00 Richmond Oval · 12/12") | yes | yes | none | No delivery guarantee; cheap. |
| **Email** (SES, existing notifier) | only with attached email | n/a | ~free | Already have templates and prefs; sandbox until production access. |
| **Push, native apps** (Expo push) | yes, if they installed the app | n/a | ~free | Needs `expo-notifications` and store builds (P1). |
| **Web push** | partly | **no** (WeChat webview blocks it; iOS Safari needs home-screen install) | ~free | Android Chrome only in practice. |
| **SMS** (AWS End User Messaging) | needs phone numbers | yes | ~CAD 0.01–0.02 each | Requires collecting phones and sender registration; keep for later. |
| **WeChat template messages** | yes | yes | low | Needs the verified Service Account and WeChat login (ACC-9); best long-term channel. |

### Scheduling design (reuses what exists)

- The hourly **housekeeping** Lambda already scans open events. Add: for events starting in the next 24–25 h emit `event.reminder` (`kind = day_before`), and in the next 2–3 h emit `kind = soon`, for every confirmed participant and the host; waitlisted players get a lighter "你仍在候补第 n 位" note. The notifier's existing dedupe (`reminder:<kind>:<eventId>:<userId>`) guarantees once-only delivery even if the scan runs twice.
- If exact-minute timing is ever needed, switch to one EventBridge Scheduler one-time schedule per event (created on publish, deleted on cancel); not needed for a day-before reminder.
- Content: time with the zone, venue with a map link, who is coming (count and a few names), fee estimate, and the line "来不了？请在 App 取消报名，候补会自动补上" — the reminder is also the main tool against no-shows.
- Preferences: per-user toggles (`notificationPrefs.reminders`: email / push), per-event host toggle (`remindersEnabled`), quiet hours (no "soon" reminders between 22:00 and 08:00 local).
- Host side: the day-before reminder to the host includes a "复制提醒文本" button that produces the WeChat message (name list + 还剩/已满 + link).

### Phasing

| Phase | Contents | Effort |
|---|---|---|
| R1 | Add-to-calendar at sign-up (.ics download on web, native calendar intent on mobile), host "复制提醒文本", in-app upcoming banner | ~1 day |
| R2 | Email reminders via housekeeping scan (day before + 2 h), preferences, quiet hours | ~1 day |
| R3 | Native push with `expo-notifications`, device token storage, Android web push | ~2–3 days |
| R4 | WeChat template messages after ACC-9 (WeChat login) lands | depends on verification |
| H1 | Stats + played-with rows computed at completion, profile record, roster "×n" tags, player card | ~2 days |
| H2 | Host regulars/reliability view; group scope once Groups exist; milestones | ~1 day |

## Decisions needed

1. Build H1 and R1+R2 next, in that order, or reminders first?
2. Should no-shows count against a player anywhere visible to other players, or only to hosts? (Proposal: hosts only.)
3. Reminder defaults: day before at 18:00 local plus 2 h before? Host can switch either off per event.
4. Collect phone numbers for SMS later, or wait for WeChat messages?
