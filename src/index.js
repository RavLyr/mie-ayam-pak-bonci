// Worker entry: /api/* goes to the API router, /media/* is served from
// R2 (with static-asset fallback), everything else to static assets.

import { handleApi } from './api.js';
import { applySecurityHeaders } from './http.js';
import { serveMedia } from './media.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApi(request, env);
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
  }
};
