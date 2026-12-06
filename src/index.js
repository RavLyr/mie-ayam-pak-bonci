// Worker entry: /api/* goes to the API router, everything else to static assets.

import { handleApi } from './api.js';
import { applySecurityHeaders } from './http.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApi(request, env);
    }

    const response = await env.ASSETS.fetch(request);
    return applySecurityHeaders(response, url);
  }
};
