// Worker entry: /api/* goes to the API router, /media/* is served from
// R2 (with static-asset fallback), everything else to static assets.

import { handleApi } from './api.js';
import { getContactSettings, getMediaSettings, getSettings } from './db.js';
import { getPublicConfig } from './config.js';
import { applySecurityHeaders } from './http.js';
import { serveMedia } from './media.js';
import { runSchedule } from './schedule.js';
import { escapeHtml, renderStructuredData } from './seo.js';

const SEO_MARKER = '<!--seo:jsonld-->';
const FOOTER_ADDRESS_TAG = '<p id="footer-address" class="footer-note"></p>';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isRead = request.method === 'GET' || request.method === 'HEAD';

    // One canonical origin (ADR-0016): workers.dev is a duplicate host, and
    // /index.html is a duplicate homepage.
    if (env.SITE_URL && isRead && url.hostname.endsWith('.workers.dev')) {
      return redirect(env.SITE_URL + url.pathname + url.search);
    }

    if (isRead && url.pathname === '/index.html') {
      return redirect(`${url.origin}/${url.search}`);
    }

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

    if (request.method === 'GET' && url.pathname === '/') {
      return renderHome(request, env, url);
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

function redirect(location) {
  return new Response(null, {
    status: 301,
    headers: { Location: location }
  });
}

// Homepage JSON-LD and the footer address follow /kelola edits, so the HTML
// is assembled per request from D1 contact/media settings (ADR-0016).
async function renderHome(request, env, url) {
  const response = await env.ASSETS.fetch(request);
  const contentType = response.headers.get('Content-Type') || '';
  if (!response.ok || !contentType.includes('text/html')) {
    return applySecurityHeaders(response, url);
  }

  const html = await response.text();
  let body = html;

  try {
    const [contact, media] = await Promise.all([
      getContactSettings(env.DB),
      getMediaSettings(env.DB)
    ]);
    const config = getPublicConfig(env, contact, media);

    if (body.includes(SEO_MARKER)) {
      body = body.replace(SEO_MARKER, () => renderStructuredData(config, media));
    }

    // JS fills the same paragraph on load; this covers non-JS crawlers.
    if (config.stallAddressConfigured && body.includes(FOOTER_ADDRESS_TAG)) {
      body = body.replace(
        FOOTER_ADDRESS_TAG,
        () =>
          `<p id="footer-address" class="footer-note">${escapeHtml(config.stallAddress)}</p>`
      );
    }
  } catch {
    // A D1 hiccup still serves the static page, just without structured data.
    body = body.replace(SEO_MARKER, '');
  }

  const headers = new Headers(response.headers);
  headers.delete('Content-Length');
  headers.delete('ETag');
  headers.set('Cache-Control', 'no-cache');
  const modified = new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
  return applySecurityHeaders(modified, url);
}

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
