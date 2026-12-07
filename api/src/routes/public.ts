import { CreateGuestInput, PublicEventsQuery } from '@badmintonsmash/shared';
import { Hono } from 'hono';
import { sourceIp, type AppEnv } from '../auth';
import type { Deps } from '../deps';
import { createGuest } from '../domain/guest';
import { getPublicEvent, listPublicEvents } from '../domain/queries';
import { parseBody, parseQuery } from '../validate';

export function publicRoutes(deps: Deps) {
  const r = new Hono<AppEnv>();
  r.get('/events', async (c) => c.json(await listPublicEvents(deps, parseQuery(c, PublicEventsQuery))));
  r.get('/events/:eventId', async (c) => c.json(await getPublicEvent(deps, c.req.param('eventId'))));
  // Unauthenticated by design: this is how a first-time visitor becomes a user (ACC-12).
  r.post('/guest', async (c) => c.json(await createGuest(deps, await parseBody(c, CreateGuestInput), sourceIp(c)), 201));
  return r;
}
