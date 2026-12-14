/* Small fetch wrapper for the Zest server. Sends the session cookie and the
 * X-Zest header the server requires on every change (CSRF guard). */
(function () {
  async function call(method, url, body, opts = {}) {
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      keepalive: !!opts.keepalive,
      headers: { 'X-Zest': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch {}
    if (res.status === 401 && opts.authCheck !== false && window.Api.onUnauthorized) window.Api.onUnauthorized();
    if (!res.ok) { const err = new Error(data.error || `Request failed (${res.status})`); err.status = res.status; throw err; }
    return data;
  }
  window.Api = {
    get: (u, o) => call('GET', u, null, o),
    post: (u, b, o) => call('POST', u, b || {}, o),
    put: (u, b, o) => call('PUT', u, b, o),
    patch: (u, b, o) => call('PATCH', u, b, o),
    onUnauthorized: null,
  };
})();
