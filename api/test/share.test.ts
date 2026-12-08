import type { EventPublic } from '@badmintonsmash/shared';
import { describe, expect, it } from 'vitest';
import { renderShareHtml, shareMeta } from '../src/share/og';

const template = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="description" content="build-time blurb" />
    <meta property="og:title" content="BadmintonSmash" />
    <title>BadmintonSmash</title>
    <script type="module" src="/assets/index-abc.js"></script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

const event: EventPublic = {
  eventId: 'ev_123456',
  hostId: 'h1',
  hostDisplayName: 'Wei <W>',
  title: 'Thursday "drop-in" & fun',
  venue: { name: 'Richmond Oval' },
  startsAt: '2026-12-11T03:00:00Z',
  endsAt: '2026-12-11T05:00:00Z',
  timezone: 'America/Vancouver',
  capacity: 12,
  visibility: 'link',
  status: 'open',
  fee: { mode: 'settle_after', currency: 'CAD' },
  confirmedCount: 9,
  waitlistCount: 0,
  version: 3,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
} as EventPublic;

const opts = { appWebUrl: 'https://smash.test/', imageUrl: 'https://smash.test/og-image.jpg' };

describe('share page meta', () => {
  it('describes the session bilingually with spots left and the host', () => {
    const m = shareMeta(event, opts);
    expect(m.title).toBe('Thursday "drop-in" & fun · Richmond Oval');
    expect(m.description).toContain('还剩 3 位 / 3 spots left');
    expect(m.description).toContain('主办 Wei <W>');
    expect(m.url).toBe('https://smash.test/e/ev_123456');
  });

  it('reports full, closed and cancelled states', () => {
    expect(shareMeta({ ...event, confirmedCount: 12, waitlistCount: 2 }, opts).description).toContain('已满，候补 2 人 / Full, 2 waitlisted');
    expect(shareMeta({ ...event, status: 'closed' }, opts).description).toContain('Sign-ups closed');
    expect(shareMeta({ ...event, status: 'cancelled' }, opts).description).toContain('Cancelled');
  });

  it('injects escaped tags into the SPA shell and replaces build-time ones', () => {
    const html = renderShareHtml(template, event, opts);
    expect(html).toContain('<title>Thursday &quot;drop-in&quot; &amp; fun · Richmond Oval</title>');
    expect(html).not.toContain('build-time blurb');
    expect(html).not.toContain('<title>BadmintonSmash</title>');
    expect(html.match(/property="og:title"/g)).toHaveLength(1);
    expect(html).toContain('<meta property="og:url" content="https://smash.test/e/ev_123456" />');
    expect(html).toContain('<meta property="og:image" content="https://smash.test/og-image.jpg" />');
    expect(html).toContain('content="');
    expect(html).toContain('主办 Wei &lt;W&gt;');
    expect(html).toContain('<script type="module" src="/assets/index-abc.js"></script>');
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<img src="https://smash.test/og-image.jpg"');
  });

  it('returns the template untouched when there is no event', () => {
    expect(renderShareHtml(template, undefined, opts)).toBe(template);
  });

  it('shows the corrected Vancouver time and the fee after it', () => {
    const base = shareMeta(event, opts).description;
    expect(base).toContain('20:00');
    expect(base).not.toContain('19:00');
    expect(base).not.toContain('$');
    const est = shareMeta({ ...event, fee: { mode: 'settle_after', currency: 'CAD', estimateCents: 1200 } }, opts).description;
    expect(est).toContain('约 $12.00/人');
    expect(est.indexOf('20:00')).toBeLessThan(est.indexOf('$12.00'));
    expect(est.indexOf('$12.00')).toBeLessThan(est.indexOf('还剩'));
    expect(shareMeta({ ...event, fee: { mode: 'fixed', currency: 'CAD', fixedAmountCents: 1500 } }, opts).description).toContain('$15.00/人');
    expect(shareMeta({ ...event, fee: { mode: 'settle_after', currency: 'CAD', estimateCents: 1200 }, settledPerPlayerCents: 1040 }, opts).description).toContain('人均 $10.40');
  });
});
