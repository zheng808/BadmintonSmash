import type { SQSEvent, SQSRecord } from 'aws-lambda';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GUEST_EMAIL_DOMAIN } from '../src/directory';
import { GUEST_LIMIT_PER_IP } from '../src/domain/guest';
import { createNotifierHandler } from '../src/notify/notifier';
import { domainEvent } from '../src/notify/publisher';
import { MemorySender } from '../src/notify/sender';
import { HOUR, call, createEvent, createTestContext, detail, join, user, type TestCtx } from './helpers';

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(() => ctx.cleanup());

async function newGuest(displayName = 'Xiao Ming') {
  const r = await call(ctx, 'POST', '/v1/public/guest', { body: { displayName } });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body as { userId: string; username: string; password: string };
}

describe('guest accounts (ACC-12)', () => {
  it('creates a nickname-only user with a placeholder sign-in name and no email on the profile', async () => {
    const g = await newGuest('小明');
    expect(g.userId).toMatch(/^guest-/);
    expect(g.username.endsWith(`@${GUEST_EMAIL_DOMAIN}`)).toBe(true);
    expect(g.password.length).toBeGreaterThanOrEqual(32);
    expect(g.password).toMatch(/[A-Z]/);
    expect(g.password).toMatch(/[a-z]/);
    expect(g.password).toMatch(/[0-9]/);
    expect(ctx.directory.guestCredentials(g.userId)?.password).toBe(g.password);

    const me = await call(ctx, 'GET', '/v1/me', { user: g.userId });
    expect(me.status).toBe(200);
    expect(me.body.displayName).toBe('小明');
    expect(me.body.email).toBeUndefined();
    expect(me.body.notificationPrefs).toEqual({ emailNonEssential: true });
  });

  it('validates the nickname', async () => {
    expect((await call(ctx, 'POST', '/v1/public/guest', { body: { displayName: 'A' } })).status).toBe(400);
    expect((await call(ctx, 'POST', '/v1/public/guest', { body: { displayName: 'x'.repeat(41) } })).status).toBe(400);
    expect((await call(ctx, 'POST', '/v1/public/guest', { body: { displayName: 'Ok', email: 'a@b.c' } })).status).toBe(400);
  });

  it('can join, be listed on the roster and host an event like any user', async () => {
    await user(ctx, 'host1');
    const ev = await createEvent(ctx, 'host1', { capacity: 2 });
    const g = await newGuest('Guest Joiner');
    const r = await join(ctx, ev.event.eventId, g.userId);
    expect(r.status).toBe(201);
    expect(r.body.signup).toMatchObject({ status: 'confirmed', displayName: 'Guest Joiner' });
    const d = await detail(ctx, ev.event.eventId, 'host1');
    const row = d.roster.find((s) => s.userId === g.userId);
    expect(row).toMatchObject({ displayName: 'Guest Joiner' });
    expect((row as { email?: string }).email).toBeUndefined();

    const hosted = await createEvent(ctx, g.userId, { title: 'Guest hosted' });
    expect(hosted.event.hostDisplayName).toBe('Guest Joiner');
    expect(hosted.me.isHost).toBe(true);
  });

  it('is skipped by the notifier until an email is attached', async () => {
    await user(ctx, 'host2', 'host2@test.dev');
    const ev = await createEvent(ctx, 'host2', { capacity: 3 });
    const g = await newGuest('Quiet Guest');
    await join(ctx, ev.event.eventId, g.userId);
    const sender = new MemorySender();
    const handler = createNotifierHandler(ctx.deps, sender);
    const record = (body: unknown): SQSRecord =>
      ({ messageId: 'm-guest', receiptHandle: 'rh', body: JSON.stringify(body), attributes: {}, messageAttributes: {}, md5OfBody: '', eventSource: 'aws:sqs', eventSourceARN: 'arn', awsRegion: 'us-west-2' }) as unknown as SQSRecord;
    const sqs: SQSEvent = { Records: [record(domainEvent({ type: 'signup.confirmed', eventId: ev.event.eventId, userIds: [g.userId, 'host2'], eventVersion: 2, dedupeSuffix: 7, now: ctx.clock.now }))] };
    const out = await handler(sqs);
    expect(out.batchItemFailures).toEqual([]);
    expect(sender.sent.map((m) => m.to)).toEqual(['host2@test.dev']);
  });

  it('copies a verified email onto the profile via /me/sync-email, and refuses unverified ones', async () => {
    const g = await newGuest('Upgrader');
    expect((await call(ctx, 'POST', '/v1/me/sync-email', { user: g.userId })).status).toBe(409);
    ctx.directory.setEmail(g.userId, 'Upgrader@Test.dev', false);
    expect((await call(ctx, 'POST', '/v1/me/sync-email', { user: g.userId })).status).toBe(409);
    ctx.directory.setEmail(g.userId, 'upgrader@test.dev', true);
    const r = await call(ctx, 'POST', '/v1/me/sync-email', { user: g.userId });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.email).toBe('upgrader@test.dev');
    expect(r.body.displayName).toBe('Upgrader');
    expect((await call(ctx, 'GET', '/v1/me', { user: g.userId })).body.email).toBe('upgrader@test.dev');
    // Idempotent for regular users too.
    await user(ctx, 'regular', 'regular@test.dev');
    expect((await call(ctx, 'POST', '/v1/me/sync-email', { user: 'regular' })).body.email).toBe('regular@test.dev');
  });

  it('rate-limits guest creation per source IP and hour', async () => {
    ctx.clock.advance(HOUR); // fresh bucket, independent of the guests created above
    for (let i = 0; i < GUEST_LIMIT_PER_IP; i += 1) await newGuest(`Burst ${i}`);
    const blocked = await call(ctx, 'POST', '/v1/public/guest', { body: { displayName: 'One too many' } });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('rate_limited');
    ctx.clock.advance(HOUR);
    expect((await call(ctx, 'POST', '/v1/public/guest', { body: { displayName: 'Next hour' } })).status).toBe(201);
  });
});
