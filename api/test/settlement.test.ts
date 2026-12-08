import type { Signup } from '@badmintonsmash/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DAY, HOUR, call, createEvent, createTestContext, detail, fillEvent, join, user, users, type TestCtx } from './helpers';

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await createTestContext();
  await user(ctx, 'host', 'alex@test.dev');
  await call(ctx, 'PUT', '/v1/me', { user: 'host', body: { displayName: 'Alex', paymentHandles: { etransfer: 'alex@test.dev', wechat: 'alex-wx' } } });
});
afterAll(() => ctx.cleanup());

const costs = { courtCostCents: 9600, shuttleCount: 9, shuttleUnitCostCents: 320 };

/** Host + `others` confirmed (the host pays a share like everyone else), event started. */
async function settledEvent(others = 11) {
  const { eventId, players } = await fillEvent(ctx, 'host', 12, others);
  ctx.clock.advance(2 * DAY + 3 * HOUR); // event has started
  return { eventId, players };
}

describe('settle after', () => {
  it('AC-7: splits $124.80 over 12 attended players and shows up in money views', async () => {
    const { eventId, players } = await settledEvent();
    ctx.publisher.clear();
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.settlement).toMatchObject({ totalCents: 12480, payerCount: 12, perPlayerCents: 1040, surplusCents: 0, version: 1, payers: 'attended' });
    expect(r.body.warnings).toEqual([]);
    const d = await detail(ctx, eventId, 'host');
    for (const s of d.roster) {
      if (s.userId === 'host') expect(s).toMatchObject({ amountOwedCents: 1040, paymentStatus: 'paid', paidAt: expect.any(String) }); // auto-settled
      else expect(s).toMatchObject({ amountOwedCents: 1040, paymentStatus: 'unpaid' });
    }
    expect(d.event.settlement?.finalizedAt).toBeDefined();
    expect(d.event.settledPerPlayerCents).toBe(1040);
    expect(d.event.settledAt).toBe(d.event.settlement?.finalizedAt);
    const pub = await call(ctx, 'GET', `/v1/public/events/${eventId}`);
    expect(pub.status).toBe(200);
    expect(pub.body).toMatchObject({ settledPerPlayerCents: 1040, settledAt: d.event.settledAt });
    expect(pub.body.settlement).toBeUndefined();
    expect(pub.body.roster).toBeUndefined();
    const hosting = await call(ctx, 'GET', '/v1/events?scope=hosting', { user: 'host' });
    expect(hosting.body.items.find((e: { eventId: string }) => e.eventId === eventId)).toMatchObject({ settledPerPlayerCents: 1040, settledAt: d.event.settledAt });
    expect(JSON.stringify(hosting.body)).not.toContain('"settlement"');

    const hostMoney = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    const mine = hostMoney.body.owedToMe.find((o: { eventId: string }) => o.eventId === eventId);
    expect(mine).toMatchObject({ outstandingCents: 11 * 1040, collectedCents: 0, waivedCents: 0, unpaidCount: 11, paidCount: 0, claimedCount: 0, currency: 'CAD' });
    expect(hostMoney.body.owed.find((o: { eventId: string }) => o.eventId === eventId)).toBeUndefined();
    const playerMoney = await call(ctx, 'GET', '/v1/me/money', { user: players[0] });
    expect(playerMoney.body.owed).toEqual([
      expect.objectContaining({ eventId, amountOwedCents: 1040, paymentStatus: 'unpaid', hostDisplayName: 'Alex', settledPerPlayerCents: 1040, paymentHandles: { etransfer: 'alex@test.dev', wechat: 'alex-wx' } }),
    ]);
    const fin = ctx.publisher.ofType('fee.finalized');
    expect(fin).toHaveLength(1);
    expect(fin[0]!.userIds).toHaveLength(11);
    expect(fin[0]!.userIds).not.toContain('host');
    expect((fin[0]!.payload as { amounts: Record<string, number> }).amounts[players[0]!]).toBe(1040);
    const past = await call(ctx, 'GET', '/v1/events?scope=past', { user: players[0] });
    expect(past.body.items.find((e: { eventId: string }) => e.eventId === eventId)).toMatchObject({ myAmountOwedCents: 1040, myPaymentStatus: 'unpaid' });
  });

  it('AC-8: a no-show is excluded and the rest pay $11.35', async () => {
    const { eventId, players } = await settledEvent();
    const noShow = players[5]!;
    await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${noShow}`, { user: 'host', body: { attended: false } });
    const preview = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/preview`, { user: 'host', body: costs });
    expect(preview.body).toMatchObject({ payerCount: 11, perPlayerCents: 1135 });
    expect(((await detail(ctx, eventId, 'host')).roster as Signup[])[0]!.amountOwedCents).toBeUndefined(); // preview wrote nothing
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    expect(r.body.settlement.perPlayerCents).toBe(1135);
    expect(r.body.settlement.surplusCents).toBe(1135 * 11 - 12480);
    const roster = (await detail(ctx, eventId, 'host')).roster as Signup[];
    expect(roster.find((s) => s.userId === noShow)!.amountOwedCents).toBeUndefined();
    expect(roster.filter((s) => s.amountOwedCents === 1135)).toHaveLength(11);
  });

  it('AC-9: marking paid moves money and emails a receipt', async () => {
    const { eventId, players } = await settledEvent();
    await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    const p = players[0]!;
    const claim = await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/me`, { user: p, body: { claimedPaid: true } });
    expect(claim.body.signup.claimedPaidAt).toBeDefined();
    const claimedEvt = ctx.publisher.ofType('payment.claimed').at(-1)!;
    expect(claimedEvt.userIds).toEqual(['host']);
    const pName = (await call(ctx, 'GET', '/v1/me', { user: p })).body.displayName;
    expect(claimedEvt.payload).toEqual({ playerId: p, playerName: pName, amountOwedCents: 1040 });
    const pending = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    expect(pending.body.owedToMe.find((o: { eventId: string }) => o.eventId === eventId)).toMatchObject({ unpaidCount: 11, claimedCount: 1, paidCount: 0 });
    // Non-hosts see payment status on the roster but never amounts or claim timestamps.
    const peerView = await detail(ctx, eventId, players[1]!);
    const peerRow = peerView.roster.find((s) => s.userId === p)!;
    expect(peerRow.paymentStatus).toBe('unpaid');
    expect(peerRow).not.toHaveProperty('amountOwedCents');
    expect(peerRow).not.toHaveProperty('claimedPaidAt');
    expect(peerRow).not.toHaveProperty('email');
    expect(JSON.stringify(peerView.roster)).not.toContain('claimedPaidAt');
    ctx.publisher.clear();
    const paid = await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${p}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(paid.body.signup).toMatchObject({ paymentStatus: 'paid', paidAt: expect.any(String) });
    expect(ctx.publisher.ofType('payment.recorded')).toEqual([expect.objectContaining({ userIds: [p] })]);
    const money = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    expect(money.body.owedToMe.find((o: { eventId: string }) => o.eventId === eventId)).toMatchObject({ collectedCents: 1040, outstandingCents: 10 * 1040, paidCount: 1, unpaidCount: 10, claimedCount: 0 });
    expect((await call(ctx, 'GET', '/v1/me/money', { user: p })).body.owed[0]).toMatchObject({ paymentStatus: 'paid', claimedPaidAt: expect.any(String) });
    // marking paid twice does not re-publish
    await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${p}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(ctx.publisher.ofType('payment.recorded')).toHaveLength(1);
  });

  it('a player marked paid before finalising keeps paid status and receives the computed share', async () => {
    const { eventId, players } = await settledEvent();
    const cash = players[4]!;
    const early = await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${cash}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(early.status).toBe(200);
    expect(early.body.signup.amountOwedCents).toBeUndefined();
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    expect(r.status).toBe(200);
    const cashName = (await call(ctx, 'GET', '/v1/me', { user: cash })).body.displayName;
    expect(r.body.warnings).toEqual([`${cashName} already marked paid; share is $10.40.`]);
    const rows = Object.fromEntries(((await detail(ctx, eventId, 'host')).roster as Signup[]).map((s) => [s.userId, s]));
    expect(rows[cash]).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 1040, paidAt: expect.any(String) });
    expect(rows[players[0]!]).toMatchObject({ paymentStatus: 'unpaid', amountOwedCents: 1040 });
    const money = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    expect(money.body.owedToMe.find((o: { eventId: string }) => o.eventId === eventId)).toMatchObject({ collectedCents: 1040, outstandingCents: 10 * 1040, paidCount: 1, unpaidCount: 10 });
    // The fee.finalized email still goes to everyone charged, including the already-paid player (but never the host).
    expect(ctx.publisher.ofType('fee.finalized').at(-1)!.userIds).toContain(cash);
    expect(ctx.publisher.ofType('fee.finalized').at(-1)!.userIds).not.toContain('host');
  });

  it('re-finalising keeps paid amounts, warns, and drops amounts for players no longer charged', async () => {
    const { eventId, players } = await settledEvent();
    await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    const paidPlayer = players[1]!;
    const waivedPlayer = players[2]!;
    await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${paidPlayer}`, { user: 'host', body: { paymentStatus: 'paid' } });
    await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${waivedPlayer}`, { user: 'host', body: { paymentStatus: 'waived' } });
    await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${players[3]}`, { user: 'host', body: { attended: false } });
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: { ...costs, otherCostCents: 500, otherLabel: 'parking' } });
    expect(r.status).toBe(200);
    expect(r.body.settlement.version).toBe(2);
    expect(r.body.settlement.totalCents).toBe(12980);
    expect(r.body.settlement.payerCount).toBe(11);
    expect(r.body.warnings).toHaveLength(1);
    expect(r.body.warnings[0]).toMatch(/already paid/);
    const rows = Object.fromEntries(((await detail(ctx, eventId, 'host')).roster as Signup[]).map((s) => [s.userId, s]));
    expect(rows[paidPlayer]).toMatchObject({ amountOwedCents: 1040, paymentStatus: 'paid' });
    expect(rows[waivedPlayer]).toMatchObject({ amountOwedCents: 1180, paymentStatus: 'waived' });
    expect(rows[players[3]!]!.amountOwedCents).toBeUndefined();
    expect(rows[players[0]!]).toMatchObject({ amountOwedCents: 1180, paymentStatus: 'unpaid' });
  });

  it('can charge late cancels and supports overrides', async () => {
    const { eventId, players } = await fillEvent(ctx, 'host', 12, 11, { cancelDeadlineHours: 24 });
    ctx.clock.advance(DAY + 2 * HOUR);
    const late = players[0]!;
    await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/me`, { user: late });
    ctx.clock.advance(DAY + 2 * HOUR);
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, {
      user: 'host', body: { ...costs, includeLateCancels: [late], overrides: { host: 0 } },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.settlement.payerCount).toBe(12);
    expect(r.body.settlement.amounts[late]).toBe(1040);
    expect(r.body.settlement.amounts['host']).toBe(0);
    expect(r.body.settlement.surplusCents).toBe(-1040);
    const money = await call(ctx, 'GET', '/v1/me/money', { user: late });
    expect(money.body.owed[0]).toMatchObject({ eventId, amountOwedCents: 1040 });
  });

  it('a host who waives their own row is left out of the split', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 11);
    const before = await detail(ctx, eventId, 'host');
    expect(before.me.signup?.paymentStatus).toBeUndefined(); // settle-after: no status until finalised
    const waive = await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/host`, { user: 'host', body: { paymentStatus: 'waived' } });
    expect(waive.body.signup).toMatchObject({ paymentStatus: 'waived' });
    expect(waive.body.signup.amountOwedCents).toBeUndefined();
    ctx.clock.advance(2 * DAY + 3 * HOUR);
    const preview = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/preview`, { user: 'host', body: costs });
    expect(preview.body).toMatchObject({ payerCount: 11, perPlayerCents: 1135 });
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.settlement).toMatchObject({ payerCount: 11, perPlayerCents: 1135 });
    expect(r.body.settlement.amounts['host']).toBeUndefined();
    expect(ctx.publisher.ofType('fee.finalized').at(-1)!.userIds).not.toContain('host');
    const rows = Object.fromEntries(((await detail(ctx, eventId, 'host')).roster as Signup[]).map((s) => [s.userId, s]));
    expect(rows['host']).toMatchObject({ paymentStatus: 'waived' });
    expect(rows['host']!.amountOwedCents).toBeUndefined();
    const money = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    expect(money.body.owedToMe.find((o: { eventId: string }) => o.eventId === eventId)).toMatchObject({
      unpaidCount: 11, outstandingCents: 11 * 1135, paidCount: 0, collectedCents: 0, waivedCents: 0, claimedCount: 0,
    });
    expect(money.body.owed.find((o: { eventId: string }) => o.eventId === eventId)).toBeUndefined();
  });

  it('the host pays a share by default and their row is auto-settled at finalise', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 11);
    ctx.clock.advance(2 * DAY + 3 * HOUR);
    const preview = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/preview`, { user: 'host', body: costs });
    expect(preview.body).toMatchObject({ payerCount: 12, perPlayerCents: 1040 });
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    expect(r.body.settlement).toMatchObject({ payerCount: 12, perPlayerCents: 1040 });
    expect(r.body.settlement.amounts['host']).toBe(1040);
    expect(r.body.warnings).toEqual([]);
    expect(ctx.publisher.ofType('fee.finalized').at(-1)!.userIds).not.toContain('host');
    const rows = Object.fromEntries(((await detail(ctx, eventId, 'host')).roster as Signup[]).map((s) => [s.userId, s]));
    expect(rows['host']).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 1040, paidAt: expect.any(String) });
    const money = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    expect(money.body.owedToMe.find((o: { eventId: string }) => o.eventId === eventId)).toMatchObject({ unpaidCount: 11, outstandingCents: 11 * 1040, collectedCents: 0, paidCount: 0 });
    expect(money.body.owed.find((o: { eventId: string }) => o.eventId === eventId)).toBeUndefined();
    // Re-finalising updates the host's auto-settled share silently (no "already paid" warning).
    const again = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: { ...costs, otherCostCents: 1200 } });
    expect(again.body.warnings).toEqual([]);
    expect(again.body.settlement.perPlayerCents).toBe(1140);
    const after = await detail(ctx, eventId, 'host');
    const rows2 = Object.fromEntries((after.roster as Signup[]).map((s) => [s.userId, s]));
    expect(rows2['host']).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 1140 });
    expect(after.event).toMatchObject({ settledPerPlayerCents: 1140, settledAt: again.body.settlement.finalizedAt });
    const pastList = await call(ctx, 'GET', '/v1/events?scope=past', { user: 'host' });
    expect(pastList.body.items.find((e: { eventId: string }) => e.eventId === eventId)?.settledPerPlayerCents).toBe(1140);
  });

  it('refuses to settle before start, with no payers, or on cancelled events', async () => {
    const { eventId, players } = await fillEvent(ctx, 'host', 12, 2);
    const early = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    expect(early.status).toBe(409);
    ctx.clock.advance(3 * DAY);
    for (const p of ['host', ...players]) await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${p}`, { user: 'host', body: { attended: false } });
    const none = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    expect(none.status).toBe(409);
    expect(none.body.error.message).toMatch(/No payers/);
    expect((await call(ctx, 'GET', `/v1/events/${eventId}/settlement`, { user: 'host' })).body).toBeNull();
    const d2 = await fillEvent(ctx, 'host', 12, 1);
    await call(ctx, 'POST', `/v1/events/${d2.eventId}/cancel`, { user: 'host' });
    expect((await call(ctx, 'POST', `/v1/events/${d2.eventId}/settlement/finalize`, { user: 'host', body: costs })).status).toBe(409);
  });

  it('lists money owed to me for fixed-fee and estimated events before finalising', async () => {
    const fixed = await createEvent(ctx, 'host', { capacity: 6, fee: { mode: 'fixed', currency: 'CAD', fixedAmountCents: 1500 } });
    const [a, b] = await users(ctx, 'mf', 2);
    await join(ctx, fixed.event.eventId, a!);
    await join(ctx, fixed.event.eventId, b!);
    await call(ctx, 'PATCH', `/v1/events/${fixed.event.eventId}/signups/${a}`, { user: 'host', body: { paymentStatus: 'paid' } });
    const est = await createEvent(ctx, 'host', {
      capacity: 6, fee: { mode: 'settle_after', currency: 'CAD', estimateCents: 1200 },
      startsAt: new Date(ctx.clock.now.getTime() + 4 * DAY).toISOString(), endsAt: new Date(ctx.clock.now.getTime() + 4 * DAY + HOUR).toISOString(),
    });
    const none = await createEvent(ctx, 'host', { capacity: 6 });
    const solo = await createEvent(ctx, 'host', { capacity: 2, fee: { mode: 'fixed', currency: 'CAD', fixedAmountCents: 1000 } });
    for (const id of [est.event.eventId, none.event.eventId]) {
      await join(ctx, id, a!);
      await join(ctx, id, b!);
    }
    await call(ctx, 'PATCH', `/v1/events/${est.event.eventId}/signups/me`, { user: a, body: { claimedPaid: true } });

    const money = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    const find = (id: string) => money.body.owedToMe.find((o: { eventId: string }) => o.eventId === id);
    expect(find(fixed.event.eventId)).toMatchObject({ collectedCents: 1500, outstandingCents: 1500, waivedCents: 0, paidCount: 1, unpaidCount: 1, claimedCount: 0, currency: 'CAD' });
    const bOwed = (await call(ctx, 'GET', '/v1/me/money', { user: b })).body.owed.find((o: { eventId: string }) => o.eventId === fixed.event.eventId);
    expect(bOwed).toMatchObject({ amountOwedCents: 1500, paymentStatus: 'unpaid' });
    expect(bOwed).not.toHaveProperty('settledPerPlayerCents'); // not finalised
    expect(find(est.event.eventId)).toMatchObject({ collectedCents: 0, outstandingCents: 2400, paidCount: 0, unpaidCount: 2, claimedCount: 1 });
    expect(find(none.event.eventId)).toBeUndefined();
    expect(find(solo.event.eventId)).toBeUndefined();
    const starts: string[] = money.body.owedToMe.map((o: { startsAt: string }) => o.startsAt);
    expect(starts).toEqual([...starts].sort().reverse());
    expect(money.body.owedToMe.indexOf(find(est.event.eventId))).toBeLessThan(money.body.owedToMe.indexOf(find(fixed.event.eventId)));
  });

  it('per-person mode: zero costs plus a per-player amount charges everyone that amount', async () => {
    const { eventId } = await fillEvent(ctx, 'host', 12, 10); // host + 10 = 11 payers
    ctx.clock.advance(2 * DAY + 3 * HOUR);
    const body = { courtCostCents: 0, shuttleCount: 0, shuttleUnitCostCents: 0, otherCostCents: 0, perPlayerOverrideCents: 2000, payers: 'attended' };
    const preview = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/preview`, { user: 'host', body });
    expect(preview.body).toMatchObject({ totalCents: 22000, payerCount: 11, perPlayerCents: 2000, surplusCents: 0 });
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.settlement).toMatchObject({ totalCents: 22000, payerCount: 11, perPlayerCents: 2000, surplusCents: 0 });
    expect(Object.values(r.body.settlement.amounts)).toEqual(Array(11).fill(2000));
    const d = await detail(ctx, eventId, 'host');
    expect(d.event.settledPerPlayerCents).toBe(2000);
    for (const s of d.roster as Signup[]) expect(s.amountOwedCents).toBe(2000);
  });

  it('a pre-paid estimate stays paid at finalise; sending it back to unpaid re-syncs the amount to the share', async () => {
    const { eventId, players } = await fillEvent(ctx, 'host', 12, 10, { fee: { mode: 'settle_after', currency: 'CAD', estimateCents: 1200 } }); // 11 payers
    const p = players[0]!;
    const prepaid = await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${p}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(prepaid.body.signup).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 1200 });
    ctx.clock.advance(2 * DAY + 3 * HOUR);
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: { courtCostCents: 22000, shuttleCount: 0, shuttleUnitCostCents: 0 } });
    expect(r.body.settlement.perPlayerCents).toBe(2000);
    const pName = (await call(ctx, 'GET', '/v1/me', { user: p })).body.displayName;
    expect(r.body.warnings).toEqual([`${pName} already paid $12.00; the new share is $20.00.`]);
    const rows = () => detail(ctx, eventId, 'host').then((d) => Object.fromEntries((d.roster as Signup[]).map((s) => [s.userId, s])));
    expect((await rows())[p]).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 1200 }); // no automatic reset
    const unpaid = await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${p}`, { user: 'host', body: { paymentStatus: 'unpaid' } });
    expect(unpaid.body.signup).toMatchObject({ paymentStatus: 'unpaid', amountOwedCents: 2000 });
    expect(unpaid.body.signup.paidAt).toBeUndefined();
    const paidAgain = await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${p}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(paidAgain.body.signup).toMatchObject({ paymentStatus: 'paid', amountOwedCents: 2000, paidAt: expect.any(String) });
    expect((await call(ctx, 'GET', '/v1/me/money', { user: p })).body.owed.find((o: { eventId: string }) => o.eventId === eventId)).toMatchObject({ amountOwedCents: 2000, paymentStatus: 'paid', settledPerPlayerCents: 2000 });
  });

  it('validates settlement input', async () => {
    const { eventId } = await settledEvent(1);
    const bad = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: { ...costs, shuttleCount: -1 } });
    expect(bad.status).toBe(400);
    const stored = await call(ctx, 'GET', `/v1/events/${eventId}/settlement`, { user: 'host' });
    expect(stored.body).toBeNull();
    await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, { user: 'host', body: costs });
    expect((await call(ctx, 'GET', `/v1/events/${eventId}/settlement`, { user: 'host' })).body).toMatchObject({ totalCents: 12480, version: 1 });
    const [other] = await users(ctx, 'o', 1);
    await join(ctx, eventId, other!).catch(() => undefined);
    expect((await call(ctx, 'GET', `/v1/events/${eventId}/settlement`, { user: other })).status).toBe(403);
  });
});

describe('late cancels on the host roster', () => {
  it('the host sees who left late (and anyone charged) so they can be included at settlement; players do not', async () => {
    const { eventId, players } = await fillEvent(ctx, 'host', 12, 4, { cancelDeadlineHours: 24 });
    const early = players[0]!;
    const late = players[1]!;
    await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/me`, { user: early }); // before the deadline: just gone
    ctx.clock.advance(DAY + 2 * HOUR);
    await call(ctx, 'DELETE', `/v1/events/${eventId}/signups/me`, { user: late });
    const hostView = await detail(ctx, eventId, 'host');
    const ids = hostView.roster.map((s) => s.userId);
    expect(ids).not.toContain(early);
    expect(ids).toContain(late);
    expect(ids.indexOf(late)).toBe(ids.length - 1); // appended after the active roster
    expect(hostView.roster.find((s) => s.userId === late)).toMatchObject({ status: 'cancelled', lateCancel: true });
    expect(hostView.event.confirmedCount).toBe(3);
    const playerView = await detail(ctx, eventId, players[2]!);
    expect(playerView.roster.map((s) => s.userId)).not.toContain(late);
    const pub = await call(ctx, 'GET', `/v1/events/${eventId}`, { user: players[2] });
    expect(pub.body.roster.every((s: { status: string }) => s.status === 'confirmed' || s.status === 'waitlisted')).toBe(true);

    ctx.clock.advance(DAY + 2 * HOUR);
    const r = await call(ctx, 'POST', `/v1/events/${eventId}/settlement/finalize`, {
      user: 'host', body: { ...costs, includeLateCancels: [late] },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.settlement.payerCount).toBe(4); // host + 2 remaining players + the late canceller
    const after = await detail(ctx, eventId, 'host');
    expect(after.roster.find((s) => s.userId === late)).toMatchObject({ status: 'cancelled', amountOwedCents: 3120, paymentStatus: 'unpaid' });
    const paid = await call(ctx, 'PATCH', `/v1/events/${eventId}/signups/${late}`, { user: 'host', body: { paymentStatus: 'paid' } });
    expect(paid.body.signup.paymentStatus).toBe('paid');
    const money = await call(ctx, 'GET', '/v1/me/money', { user: 'host' });
    expect(money.body.owedToMe.find((o: { eventId: string }) => o.eventId === eventId)).toMatchObject({ paidCount: 1, collectedCents: 3120, unpaidCount: 2 });
  });
});
