// Worker entry: /api/* goes to the API router, /media/* is served from
// R2 (with static-asset fallback), everything else to static assets.

import { handleApi } from './api.js';
import { getSettings } from './db.js';
import { applySecurityHeaders } from './http.js';
import { serveMedia } from './media.js';
import { runSchedule } from './schedule.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApi(request, env);
    }

    if (url.pathname === '/favicon') {
      return serveFavicon(request, env, url);
    }

    if (url.pathname.startsWith('/media/')) {
      const key = decodeURIComponent(url.pathname.slice('/media/'.length));
      if (key && !key.includes('..') && !key.includes('\\')) {
        const media = await serveMedia(request, env, key);
        if (media) return media;
      }
      // Fall through to static assets: placeholder photos live there.
      const response = await env.ASSETS.fetch(request);
      return applySecurityHeaders(response, url);
    }

    const response = await env.ASSETS.fetch(request);
    return applySecurityHeaders(response, url);
  },

  // Cron triggers: 03:00 UTC opens, 10:00 UTC closes (10:00 and 17:00 WIB).
  // See src/schedule.js and ADR-0015.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      runSchedule(env, event.cron, new Date(event.scheduledTime))
        .then((result) => {
          console.log('schedule', event.cron, JSON.stringify(result));
        })
        .catch((problem) => {
          console.error('schedule_error', event.cron, problem && problem.message);
        })
    );
  }
};

// GET /favicon points at the operator-uploaded logo when one exists, and
// at the static PB monogram otherwise. The redirect is not cached so a new
// upload shows up on the next page load; the versioned media URL it points
// to is immutable and cacheable.
async function serveFavicon(request, env, url) {
  let logoUrl = null;
  try {
    const stored = await getSettings(env.DB, ['logo_url']);
    logoUrl = stored.logo_url || null;
  } catch {
    logoUrl = null;
  }

  if (logoUrl && /^\/media\/[a-z0-9][a-z0-9._-]*$/i.test(logoUrl)) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: logoUrl,
        'Cache-Control': 'no-cache'
      }
    });
  }

  const assetUrl = new URL('/assets/favicon.svg', url);
  const response = await env.ASSETS.fetch(new Request(assetUrl.toString()));
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-cache');
  const fallback = new Response(response.body, {
    status: response.status,
    headers
  });
  return applySecurityHeaders(fallback, url);
}
