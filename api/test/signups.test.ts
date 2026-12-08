import { createNotifierHandler } from '../src/notify/notifier';
import { MemorySender } from '../src/notify/sender';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DAY, HOUR, call, createEvent, createTestContext, detail, fillEvent, join, user, users, type TestCtx } from './helpers';

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await createTestContext();
  await user(ctx, 'host');
});
afterAll(() => ctx.cleanup());

const positionOf = async (eventId: string, userId: string) => (await detail(ctx, eventId, userId)).me.position;

describe('join / waitlist', () => {
  it('AC-1: joins with a spot available and is confirmed', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 10); // host + 10 = 11
    await user(ctx, 'late1');
    ctx.publisher.clear();
    const r = await join(ctx, eventId, 'late1');
    expect(r.status).toBe(201);
    expect(r.body.signup.status).toBe('confirmed');
    expect(r.body.position).toBeUndefined();
    const d = await detail(ctx, eventId, 'late1');
    expect(d.event.confirmedCount).toBe(12);
    expect(d.me.signup?.status).toBe('confirmed');
    expect(d.me.canJoin).toBe(false);
    expect(d.me.cannotJoinReason).toMatch(/already/);
    expect(d.me.cannotJoinCode).toBe('already_signed_up');
    const published = ctx.publisher.ofType('signup.confirmed');
    expect(published).toHaveLength(1);
    expect(published[0]!.userIds).toEqual(['late1']);
    expect(published[0]!.dedupeKey).toMatch(/^signup\.confirmed:/);
  });

  it('AC-2: joins a full event and gets a waitlist position', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 11);
    const [w1, w2, w3] = await users(ctx, 'w', 3);
    expect((await join(ctx, eventId, w1!)).body.position).toBe(1);
    expect((await join(ctx, eventId, w2!)).body.position).toBe(2);
    const r = await join(ctx, eventId, w3!);
    expect(r.body.signup.status).toBe('waitlisted');
    expect(r.body.position).toBe(3);
    const d = await detail(ctx, eventId, w3!);
    expect(d.event.confirmedCount).toBe(12);
    expect(d.event.waitlistCount).toBe(3);
    expect(d.me.position).toBe(3);
    expect(d.roster.map((s) => s.status)).toEqual([...Array(12).fill('confirmed'), 'waitlisted', 'waitlisted', 'waitlisted']);
    expect(ctx.publisher.ofType('signup.waitlisted').some((e) => e.userIds[0] === w3)).toBe(true);
  });

  it('AC-3: 20 concurrent joins for the last spot -> exactly one confirmed, 19 waitlisted in order', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 10); // 11 confirmed
    const ids = await users(ctx, 'c', 20);
    const results = await Promise.all(ids.map((id) => join(ctx, eventId, id)));
    for (const r of results) expect(r.status, JSON.stringify(r.body)).toBe(201);
    const statuses = results.map((r) => r.body.signup.status);
    expect(statuses.filter((s) => s === 'confirmed')).toHaveLength(1);
    expect(statuses.filter((s) => s === 'waitlisted')).toHaveLength(19);
    const d = await detail(ctx, eventId, 'host');
    expect(d.event.confirmedCount).toBe(12);
    expect(d.event.waitlistCount).toBe(19);
    const waitlisted = d.roster.filter((s) => s.status === 'waitlisted');
    expect(waitlisted).toHaveLength(19);
    const positions = await Promise.all(waitlisted.map((s) => positionOf(eventId, s.userId)));
    expect([...positions].sort((a, b) => a! - b!)).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
    expect(new Set(waitlisted.map((s) => s.seq)).size).toBe(19);
  });

  it('rejects double joins, joins outside the window, and joins on closed events', async () => {
    const d = await createEvent(ctx, 'host', { capacity: 5, signupOpensAt: new Date(ctx.clock.now.getTime() + DAY).toISOString() });
    const id = d.event.eventId;
    await user(ctx, 'early');
    const tooEarly = await join(ctx, id, 'early');
    expect(tooEarly.status).toBe(409);
    expect(tooEarly.body.error.code).toBe('signup_window_closed');
    const view = await detail(ctx, id, 'early');
    expect(view.me.canJoin).toBe(false);
    expect(view.me.cannotJoinReason).toMatch(/not opened/);
    expect(view.me.cannotJoinCode).toBe('signup_not_open_yet');
    ctx.clock.advance(DAY + HOUR);
    expect((await join(ctx, id, 'early')).status).toBe(201);
    const twice = await join(ctx, id, 'early');
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('conflict');
    ctx.clock.advance(DAY); // past start
    await user(ctx, 'tardy');
    expect((await join(ctx, id, 'tardy')).body.error.code).toBe('signup_window_closed');
    ctx.clock.set('2026-11-18T18:00:00Z');
  });
});

describe('leave / promote', () => {
  it('AC-4: leaving promotes the earliest waitlisted player and re-sequences', async () => {
    const { eventId, players } = await fillEvent(ctx, 'host', 12, 11);
    const [a, b] = await users(ctx, 'q', 2);
    await join(ctx, eventId, a!);
    await join(ctx, eventId, b!);
    ctx.publisher.clear();
    const leaver = players[0]!;
    const r = await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/me`, { user: leaver });
    expect(r.status).toBe(200);
    expect(r.body.signup.status).toBe('cancelled');
    expect(r.body.signup.lateCancel).toBeUndefined();
    const d = await detail(ctx, eventId, 'host');
    expect(d.event.confirmedCount).toBe(12);
    expect(d.event.waitlistCount).toBe(1);
    expect(d.roster.find((s) => s.userId === a)?.status).toBe('confirmed');
    expect(await positionOf(eventId, b!)).toBe(1);
    const promoted = ctx.publisher.ofType('signup.promoted');
    expect(promoted).toHaveLength(1);
    expect(promoted[0]!.userIds).toEqual([a]);
    expect(d.roster.some((s) => s.userId === leaver)).toBe(false);
  });

  it('AC-5: increasing capacity promotes in order', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 11);
    const [a, b, c] = await users(ctx, 'k', 3);
    for (const id of [a, b, c]) await join(ctx, eventId, id!);
    const r = await call(ctx, 'PATCH', `/v1/events/${eventId}`, { user: 'host', body: { capacity: 14 } });
    expect(r.status).toBe(200);
    expect(r.body.event.confirmedCount).toBe(14);
    expect(r.body.event.waitlistCount).toBe(1);
    const byId = Object.fromEntries(r.body.roster.map((s: { userId: string; status: string }) => [s.userId, s.status]));
    expect(byId[a!]).toBe('confirmed');
    expect(byId[b!]).toBe('confirmed');
    expect(byId[c!]).toBe('waitlisted');
    expect(await positionOf(eventId, c!)).toBe(1);
  });

  it('leaving the waitlist does not promote; leaving when not signed up is 409', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 11);
    const [a, b] = await users(ctx, 'm', 2);
    await join(ctx, eventId, a!);
    await join(ctx, eventId, b!);
    ctx.publisher.clear();
    expect((await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/me`, { user: a })).status).toBe(200);
    const d = await detail(ctx, eventId, 'host');
    expect(d.event.waitlistCount).toBe(1);
    expect(d.event.confirmedCount).toBe(12);
    expect(await positionOf(eventId, b!)).toBe(1);
    expect(ctx.publisher.ofType('signup.promoted')).toHaveLength(0);
    expect((await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/me`, { user: a })).status).toBe(409);
  });

  it('rejoining goes to the back of the queue', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 11);
    const [a, b] = await users(ctx, 'z', 2);
    await join(ctx, eventId, a!);
    await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/me`, { user: a });
    const afterLeave = await detail(ctx, eventId, a!);
    expect(afterLeave.me.signup?.status).toBe('cancelled');
    expect(afterLeave.me.canJoin).toBe(true);
    expect(afterLeave.me.cannotJoinCode).toBeUndefined();
    expect(afterLeave.me.position).toBeUndefined();
    await join(ctx, eventId, b!);
    ctx.clock.advance(1000);
    const again = await join(ctx, eventId, a!);
    expect(again.status).toBe(201);
    expect(again.body.position).toBe(2);
    expect(await positionOf(eventId, b!)).toBe(1);
  });

  it('flags late cancels against the deadline', async () => {
    const d = await createEvent(ctx, 'host', { capacity: 5, cancelDeadlineHours: 24 });
    const id = d.event.eventId;
    const [p] = await users(ctx, 'l', 1);
    await join(ctx, id, p!);
    ctx.clock.advance(DAY + 2 * HOUR); // 22 h before start
    const r = await call(ctx, 'DELETE', `/v1/events/${id}/signups/me`, { user: p });
    expect(r.body.signup.lateCancel).toBe(true);
    ctx.clock.set('2026-11-18T18:00:00Z');
  });
});

describe('fixed fee', () => {
  it('sets the amount at confirmation and promotion, rewrites unpaid on fee change', async () => {
    const d = await createEvent(ctx, 'host', { capacity: 2, fee: { mode: 'fixed', currency: 'CAD', fixedAmountCents: 1500 } });
    const id = d.event.eventId;
    expect(d.me.signup).toMatchObject({ amountOwedCents: 1500, paymentStatus: 'paid', paidAt: expect.any(String) }); // host: auto-settled
    const [a, b] = await users(ctx, 'f', 2);
    const ra = await join(ctx, id, a!);
    expect(ra.body.signup).toMatchObject({ amountOwedCents: 1500, paymentStatus: 'unpaid' });
    const rb = await join(ctx, id, b!);
    expect(rb.body.signup.amountOwedCents).toBeUndefined();
    await call(ctx, 'DELETE', `/v1/events/${id}/signups/me`, { user: a });
    const after = await detail(ctx, id, 'host');
    expect(after.roster.find((s) => s.userId === b)).toMatchObject({ status: 'confirmed', amountOwedCents: 1500, paymentStatus: 'unpaid' });
    await call(ctx, 'PATCH', `/v1/events/${id}/signups/${b}`, { user: 'host', body: { paymentStatus: 'paid' } });
    const changed = await call(ctx, 'PATCH', `/v1/events/${id}`, { user: 'host', body: { fee: { mode: 'fixed', currency: 'CAD', fixedAmountCents: 1800 } } });
    expect(changed.status).toBe(200);
    const rows = Object.fromEntries(changed.body.roster.map((s: { userId: string }) => [s.userId, s]));
    expect(rows['host']).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 1500 }); // paid rows keep their recorded amount
    expect(rows[b!].amountOwedCents).toBe(1500);
    // The host may still flip their own row (e.g. to track a share they really owe someone).
    const hostPays = await call(ctx, 'PATCH', `/v1/events/${id}/signups/host`, { user: 'host', body: { paymentStatus: 'unpaid' } });
    expect(hostPays.body.signup).toMatchObject({ paymentStatus: 'unpaid', amountOwedCents: 1500 });
    expect(hostPays.body.signup.paidAt).toBeUndefined();
    const toSettle = await call(ctx, 'PATCH', `/v1/events/${id}`, { user: 'host', body: { fee: { mode: 'settle_after', currency: 'CAD' } } });
    const rows2 = Object.fromEntries(toSettle.body.roster.map((s: { userId: string }) => [s.userId, s]));
    expect(rows2['host'].amountOwedCents).toBeUndefined();
    expect(rows2['host'].paymentStatus).toBeUndefined();
    expect(rows2[b!].paymentStatus).toBe('paid');
  });
});

describe('host self-signup', () => {
  it('a host promoted from their own waitlist is auto-settled on a fixed-fee event', async () => {
    const d = await createEvent(ctx, 'host', { capacity: 1, hostIsPlaying: false, fee: { mode: 'fixed', currency: 'CAD', fixedAmountCents: 900 } });
    const id = d.event.eventId;
    const [p] = await users(ctx, 'hw', 1);
    expect((await join(ctx, id, p!)).body.signup).toMatchObject({ status: 'confirmed', amountOwedCents: 900, paymentStatus: 'unpaid' });
    const hostJoin = await join(ctx, id, 'host');
    expect(hostJoin.body.signup.status).toBe('waitlisted');
    expect(hostJoin.body.signup.paymentStatus).toBeUndefined();
    await call(ctx, 'DELETE', `/v1/events/${id}/signups/me`, { user: p });
    const after = await detail(ctx, id, 'host');
    expect(after.me.signup).toMatchObject({ status: 'confirmed', paymentStatus: 'paid', amountOwedCents: 900, paidAt: expect.any(String) });
    expect(after.event.confirmedCount).toBe(1);
  });
});

describe('host roster management', () => {
  it('removes a player (promoting the waitlist) and adds by email', async () => {
    const { eventId, players } = await fillEvent(ctx, 'host', 12, 11);
    const [w] = await users(ctx, 'rm', 1);
    await join(ctx, eventId, w!);
    ctx.publisher.clear();
    const victim = players[3]!;
    const r = await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/${victim}`, { user: 'host', body: { reason: 'No-show last week' } });
    expect(r.status).toBe(200);
    expect(r.body.signup.status).toBe('removed');
    const removed = ctx.publisher.ofType('signup.removed');
    expect(removed).toHaveLength(1);
    expect(removed[0]!.payload?.reason).toBe('No-show last week');
    expect(ctx.publisher.ofType('signup.promoted')[0]!.userIds).toEqual([w]);
    const d = await detail(ctx, eventId, 'host');
    expect(d.event.confirmedCount).toBe(12);
    expect(d.event.waitlistCount).toBe(0);

    // Removed players cannot let themselves back in; the host can.
    const rejoin = await join(ctx, eventId, victim);
    expect(rejoin.status).toBe(409);
    expect(rejoin.body.error).toMatchObject({ code: 'conflict', message: 'The organiser removed you from this session; ask them to add you back' });
    const victimView = await detail(ctx, eventId, victim);
    expect(victimView.me.canJoin).toBe(false);
    expect(victimView.me.cannotJoinReason).toBe('The organiser removed you from this session; ask them to add you back');
    expect(victimView.me.cannotJoinCode).toBe('removed');
    expect(victimView.me.signup?.status).toBe('removed');
    expect(victimView.me.position).toBeUndefined();

    await user(ctx, 'byemail', 'ByEmail@Test.dev');
    const added = await call(ctx, 'POST', `/v1/events/${eventId}/signups/add`, { user: 'host', body: { email: 'byemail@test.dev' } });
    expect(added.status).toBe(201);
    expect(added.body.signup.status).toBe('waitlisted');
    expect(added.body.position).toBe(1);
    expect((await call(ctx, 'POST', `/v1/events/${eventId}/signups/add`, { user: 'host', body: { email: 'nobody@test.dev' } })).status).toBe(404);
    expect((await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/${victim}`, { user: 'host' })).status).toBe(409);
    const readded = await call(ctx, 'POST', `/v1/events/${eventId}/signups/add`, { user: 'host', body: { email: `${victim}@test.dev` } });
    expect(readded.status, JSON.stringify(readded.body)).toBe(201);
    expect(readded.body.signup.status).toBe('waitlisted');
    expect(readded.body.position).toBe(2);
    // Players who left on their own can still rejoin.
    const leaver = players[5]!;
    await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/me`, { user: leaver });
    expect((await join(ctx, eventId, leaver)).status).toBe(201);
  });

  it('player notes, "I\'ve paid" before settlement, and host marking paid before settlement', async () => {
    const d = await createEvent(ctx, 'host', { capacity: 4 });
    const id = d.event.eventId;
    const [p, w] = await users(ctx, 'n', 2);
    await join(ctx, id, p!);
    const r = await call(ctx, 'PATCH', `/v1/events/${id}/signups/me`, { user: p, body: { note: 'bringing a tube' } });
    expect(r.body.signup.note).toBe('bringing a tube');

    // Claim with no amount known yet (settle-after, not finalised): allowed, one-time, notifies the host.
    ctx.publisher.clear();
    const claim = await call(ctx, 'PATCH', `/v1/events/${id}/signups/me`, { user: p, body: { claimedPaid: true } });
    expect(claim.status, JSON.stringify(claim.body)).toBe(200);
    expect(claim.body.signup.claimedPaidAt).toBeDefined();
    expect(claim.body.signup.amountOwedCents).toBeUndefined();
    const claimed = ctx.publisher.ofType('payment.claimed');
    expect(claimed).toHaveLength(1);
    expect(claimed[0]!.userIds).toEqual(['host']);
    expect(claimed[0]!.payload).toEqual({ playerId: p, playerName: (await call(ctx, 'GET', '/v1/me', { user: p })).body.displayName });
    expect(claimed[0]!.dedupeKey).toContain(`:${p}:`);
    ctx.clock.advance(60_000);
    const again = await call(ctx, 'PATCH', `/v1/events/${id}/signups/me`, { user: p, body: { claimedPaid: true } });
    expect(again.status).toBe(200);
    expect(again.body.signup.claimedPaidAt).toBe(claim.body.signup.claimedPaidAt);
    expect(ctx.publisher.ofType('payment.claimed')).toHaveLength(1);

    // Host marks paid before settlement with no fee info: status recorded, amount stays unknown.
    const attend = await call(ctx, 'PATCH', `/v1/events/${id}/signups/${p}`, { user: 'host', body: { attended: false } });
    expect(attend.body.signup.attended).toBe(false);
    const paid = await call(ctx, 'PATCH', `/v1/events/${id}/signups/${p}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(paid.status, JSON.stringify(paid.body)).toBe(200);
    expect(paid.body.signup).toMatchObject({ paymentStatus: 'paid', paidAt: expect.any(String) });
    expect(paid.body.signup.amountOwedCents).toBeUndefined();
    expect(ctx.publisher.ofType('payment.recorded')).toHaveLength(1);
    expect((await call(ctx, 'PATCH', `/v1/events/${id}/signups/me`, { user: p, body: { claimedPaid: true } })).status).toBe(409);
    const unpaid = await call(ctx, 'PATCH', `/v1/events/${id}/signups/${p}`, { user: 'host', body: { paymentStatus: 'unpaid' } });
    expect(unpaid.body.signup.paymentStatus).toBe('unpaid');
    expect(unpaid.body.signup.paidAt).toBeUndefined();

    // Waitlisted players cannot claim; the host's estimate fills the amount when marking paid.
    for (let i = 0; i < 3; i++) await join(ctx, id, (await users(ctx, `fill${i}`, 1))[0]!);
    const wl = await join(ctx, id, w!);
    expect(wl.body.signup.status).toBe('waitlisted');
    expect((await call(ctx, 'PATCH', `/v1/events/${id}/signups/me`, { user: w, body: { claimedPaid: true } })).status).toBe(409);
    const est = await createEvent(ctx, 'host', { capacity: 4, fee: { mode: 'settle_after', currency: 'CAD', estimateCents: 1200 } });
    await join(ctx, est.event.eventId, p!);
    const paidEst = await call(ctx, 'PATCH', `/v1/events/${est.event.eventId}/signups/${p}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(paidEst.body.signup).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 1200 });
    ctx.clock.set('2026-11-18T18:00:00Z');
  });
});

describe('host on their own roster', () => {
  it('can rejoin after removing themselves, even while sign-ups are closed, without an email', async () => {
    const d = await createEvent(ctx, 'host', { title: 'Host rejoin', capacity: 4 });
    const id = d.event.eventId;
    expect(d.roster.map((s) => s.userId)).toEqual(['host']);
    const gone = await call(ctx, 'DELETE', `/v1/events/${id}/signups/host`, { user: 'host', body: {} });
    expect(gone.status).toBe(200);
    expect((await detail(ctx, id, 'host')).roster).toHaveLength(0);
    await call(ctx, 'POST', `/v1/events/${id}/close`, { user: 'host' });
    ctx.publisher.clear();
    const back = await join(ctx, id, 'host');
    expect(back.status, JSON.stringify(back.body)).toBe(201);
    expect(back.body.signup.status).toBe('confirmed');
    expect(ctx.publisher.ofType('signup.confirmed')).toHaveLength(0);
    const after = await detail(ctx, id, 'host');
    expect(after.event.confirmedCount).toBe(1);
    expect(after.me.signup?.status).toBe('confirmed');
    // Still rejected for a cancelled event.
    await call(ctx, 'POST', `/v1/events/${id}/cancel`, { user: 'host', body: {} });
    await call(ctx, 'DELETE', `/v1/events/${id}/signups/host`, { user: 'host', body: {} }).catch(() => undefined);
    const d2 = await createEvent(ctx, 'host', { title: 'Host rejoin 2', hostIsPlaying: false });
    await call(ctx, 'POST', `/v1/events/${d2.event.eventId}/cancel`, { user: 'host', body: {} });
    expect((await join(ctx, d2.event.eventId, 'host')).status).toBe(409);
  });

  it('a host created as not playing can join later', async () => {
    const d = await createEvent(ctx, 'host', { title: 'Host later', hostIsPlaying: false });
    expect(d.roster).toHaveLength(0);
    expect(d.me.canJoin).toBe(true);
    const r = await join(ctx, d.event.eventId, 'host');
    expect(r.status).toBe(201);
  });
});

describe('host adds a friend by name', () => {
  it('takes a spot, waitlists when full, is promoted, settled, removable and never notified', async () => {
    const d = await createEvent(ctx, 'host', { capacity: 3 });
    const id = d.event.eventId;
    const [p] = await users(ctx, 'fr', 1);
    await join(ctx, id, p!);
    ctx.publisher.clear();
    const add = (name: string) => call(ctx, 'POST', `/v1/events/${id}/signups/add`, { user: 'host', body: { displayName: name } });
    const f1 = await add('  小明 ');
    expect(f1.status, JSON.stringify(f1.body)).toBe(201);
    expect(f1.body.signup).toMatchObject({ displayName: '小明', status: 'confirmed', addedByHost: true });
    expect(f1.body.signup.userId).toMatch(/^friend_[A-Za-z0-9_-]{10}$/);
    const f2 = await add('Bob');
    expect(f2.body.signup.status).toBe('waitlisted');
    expect(f2.body.position).toBe(1);
    expect(ctx.publisher.events).toHaveLength(0);
    expect(await ctx.deps.users.get(f1.body.signup.userId)).toBeUndefined();
    expect((await call(ctx, 'POST', `/v1/events/${id}/signups/add`, { user: p, body: { displayName: 'X' } })).status).toBe(403);
    expect((await add('')).status).toBe(400);

    const peer = await detail(ctx, id, p!);
    expect(peer.event).toMatchObject({ confirmedCount: 3, waitlistCount: 1 });
    expect(peer.roster.find((s) => s.userId === f1.body.signup.userId)).toMatchObject({ addedByHost: true, displayName: '小明' });

    // Promotion on a leave; the notifier skips the profile-less recipient without failing.
    await call(ctx, 'DELETE', `/v1/events/${id}/signups/me`, { user: p });
    const promoted = ctx.publisher.ofType('signup.promoted');
    expect(promoted.at(-1)!.userIds).toEqual([f2.body.signup.userId]);
    const sender = new MemorySender();
    const out = await createNotifierHandler(ctx.deps, sender)({ Records: [{ messageId: 'f1', body: JSON.stringify(promoted.at(-1)) }] } as never);
    expect(out.batchItemFailures).toEqual([]);
    expect(sender.sent).toHaveLength(0);

    // Attendance, payment, settlement and money views all treat the friend like a player.
    const att = await call(ctx, 'PATCH', `/v1/events/${id}/signups/${f2.body.signup.userId}`, { user: 'host', body: { attended: true } });
    expect(att.status).toBe(200);
    ctx.clock.advance(2 * DAY + 3 * HOUR);
    const fin = await call(ctx, 'POST', `/v1/events/${id}/settlement/finalize`, { user: 'host', body: { courtCostCents: 3000, shuttleCount: 0, shuttleUnitCostCents: 0 } });
    expect(fin.status, JSON.stringify(fin.body)).toBe(200);
    expect(fin.body.settlement).toMatchObject({ payerCount: 3, perPlayerCents: 1000 });
    expect(fin.body.settlement.amounts[f1.body.signup.userId]).toBe(1000);
    const paid = await call(ctx, 'PATCH', `/v1/events/${id}/signups/${f1.body.signup.userId}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(paid.body.signup).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 1000 });
    const money = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    expect(money.status).toBe(200);
    expect(money.body.owedToMe.find((o: { eventId: string }) => o.eventId === id)).toMatchObject({ paidCount: 1, unpaidCount: 1, collectedCents: 1000, outstandingCents: 1000 });
    const hostView = await detail(ctx, id, 'host');
    expect(hostView.roster.filter((s) => s.addedByHost)).toHaveLength(2);
    ctx.clock.set('2026-11-18T18:00:00Z');

    // Removable (on a fresh event that has not started).
    const d2 = await createEvent(ctx, 'host', { capacity: 3, fee: { mode: 'fixed', currency: 'CAD', fixedAmountCents: 800 } });
    const g = await call(ctx, 'POST', `/v1/events/${d2.event.eventId}/signups/add`, { user: 'host', body: { displayName: 'Guest' } });
    expect(g.body.signup).toMatchObject({ status: 'confirmed', amountOwedCents: 800, paymentStatus: 'unpaid' });
    const rm = await call(ctx, 'DELETE', `/v1/events/${d2.event.eventId}/signups/${g.body.signup.userId}`, { user: 'host', body: {} });
    expect(rm.body.signup.status).toBe('removed');
    expect((await detail(ctx, d2.event.eventId, 'host')).event.confirmedCount).toBe(1);
  });
});
