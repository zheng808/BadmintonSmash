/**
 * Server-rendered share page for /e/<id>: the SPA shell with <title> and Open Graph tags filled in
 * from the event, so a link pasted into WeChat, iMessage or WhatsApp previews as the session
 * rather than as "BadmintonSmash". Pure: no I/O, so it is unit-testable.
 */
import { formatCents, formatEventRange, spotsLeft, type EventPublic } from '@badmintonsmash/shared';

export interface ShareMeta {
  title: string;
  description: string;
  url: string;
  image: string;
}

export interface ShareHtmlOptions {
  appWebUrl: string;
  /** Absolute URL of the preview image (1200×630). */
  imageUrl: string;
  siteName?: string;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const trimSlash = (s: string) => s.replace(/\/+$/, '');

/** Title + description shown in the link card; bilingual because the groups are. */
export function shareMeta(event: Pick<EventPublic, 'eventId' | 'title' | 'startsAt' | 'endsAt' | 'timezone' | 'venue' | 'capacity' | 'confirmedCount' | 'waitlistCount' | 'status' | 'hostDisplayName' | 'fee' | 'settledPerPlayerCents'>, opts: ShareHtmlOptions): ShareMeta {
  const when = formatEventRange(event.startsAt, event.endsAt, event.timezone, 'zh-CN');
  const left = spotsLeft(event);
  const spots =
    event.status === 'cancelled' ? '已取消 / Cancelled'
    : event.status === 'completed' ? '已结束 / Finished'
    : event.status === 'closed' ? '报名已截止 / Sign-ups closed'
    : left > 0 ? `还剩 ${left} 位 / ${left} spot${left === 1 ? '' : 's'} left`
    : `已满${event.waitlistCount ? `，候补 ${event.waitlistCount} 人` : ''} / Full${event.waitlistCount ? `, ${event.waitlistCount} waitlisted` : ''}`;
  const money = (c: number) => formatCents(c, event.fee.currency);
  const fee =
    event.settledPerPlayerCents !== undefined ? `人均 ${money(event.settledPerPlayerCents)} / ${money(event.settledPerPlayerCents)} each`
    : event.fee.mode === 'fixed' && event.fee.fixedAmountCents !== undefined ? `${money(event.fee.fixedAmountCents)}/人 / per person`
    : event.fee.estimateCents !== undefined ? `约 ${money(event.fee.estimateCents)}/人 / est. per person`
    : undefined;
  return {
    title: `${event.title} · ${event.venue.name}`,
    description: `${when}${fee ? ` · ${fee}` : ''} · ${spots} · 主办 ${event.hostDisplayName}`,
    url: `${trimSlash(opts.appWebUrl)}/e/${event.eventId}`,
    image: opts.imageUrl,
  };
}

function metaTags(meta: ShareMeta, siteName: string): string {
  const tags = [
    ['name', 'description', meta.description],
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', siteName],
    ['property', 'og:title', meta.title],
    ['property', 'og:description', meta.description],
    ['property', 'og:url', meta.url],
    ['property', 'og:image', meta.image],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', meta.title],
    ['name', 'twitter:description', meta.description],
    ['name', 'twitter:image', meta.image],
  ] as const;
  return tags.map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escape(value)}" />`).join('\n    ');
}

/**
 * Injects the meta tags into the SPA's index.html. Replaces an existing <title> and
 * <meta name="description">, drops any build-time og:/twitter: tags, and keeps everything else so
 * the page still boots the app normally. Falls back to the template untouched when there is no
 * event (unknown id, draft), which the SPA then renders as "not found".
 */
export function renderShareHtml(template: string, event: Parameters<typeof shareMeta>[0] | undefined, opts: ShareHtmlOptions): string {
  if (!event) return template;
  const siteName = opts.siteName ?? 'BadmintonSmash';
  const meta = shareMeta(event, opts);
  let html = template
    .replace(/<meta\s+(?:name|property)="(?:description|og:[^"]*|twitter:[^"]*)"[^>]*>\s*/gi, '')
    .replace(/<title>[^<]*<\/title>/i, '');
  const block = `<title>${escape(meta.title)}</title>\n    ${metaTags(meta, siteName)}\n    <link rel="canonical" href="${escape(meta.url)}" />`;
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `    ${block}\n  </head>`) : `${block}\n${html}`;
  // A visible image in the body is what older WeChat clients pick for the card thumbnail.
  html = html.replace(/<div id="root"><\/div>/, `<div id="root"></div>\n    <img src="${escape(meta.image)}" alt="" width="1" height="1" style="position:absolute;left:-9999px" />`);
  return html;
}
