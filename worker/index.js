/* Cloudflare Worker: API for presets, settings, quotation serial numbers and history.
   Static files (public/) are served by Workers Static Assets. Only /api/* comes to this code.
   KV binding: QUOTE_KV (see wrangler.jsonc). */

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

/* Email of the signed-in user (set by Cloudflare Access). */
const userOf = (request) => request.headers.get('cf-access-authenticated-user-email') || 'unknown';

async function listAll(store, prefix) {
  const out = [];
  let cursor;
  do {
    const r = await store.list({ prefix, cursor });
    r.keys.forEach((k) => out.push({ key: k.name.slice(prefix.length), metadata: k.metadata || {} }));
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  return out;
}

/* GET ?ping=1 | GET (list) | GET ?name= | PUT {name,data} | DELETE ?name= */
async function presets(request, store, url) {
  const name = url.searchParams.get('name');
  switch (request.method) {
    case 'GET': {
      if (url.searchParams.get('ping')) return json({ ok: true, user: userOf(request) });
      if (name) {
        const data = await store.get('preset:' + name, 'json');
        return data ? json({ ok: true, data }) : json({ ok: false, error: 'not found' }, 404);
      }
      const presets = (await listAll(store, 'preset:')).map((k) => ({ name: k.key, ...k.metadata }));
      presets.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      return json({ ok: true, presets });
    }
    case 'PUT': {
      const body = await request.json();
      if (!body.name || typeof body.name !== 'string' || body.name.length > 120 || !body.data) {
        return json({ ok: false, error: 'name and data required' }, 400);
      }
      await store.put('preset:' + body.name, JSON.stringify(body.data), {
        metadata: { savedBy: userOf(request), savedAt: new Date().toISOString() },
      });
      return json({ ok: true });
    }
    case 'DELETE':
      if (!name) return json({ ok: false, error: 'name required' }, 400);
      await store.delete('preset:' + name);
      return json({ ok: true });
  }
  return json({ ok: false, error: 'method not allowed' }, 405);
}

/* GET | PUT {settings} */
async function settings(request, store) {
  if (request.method === 'GET') return json({ ok: true, settings: (await store.get('settings', 'json')) || null });
  if (request.method === 'PUT') {
    const body = await request.json();
    if (!body.settings || typeof body.settings !== 'object') return json({ ok: false, error: 'settings required' }, 400);
    await store.put('settings', JSON.stringify(body.settings));
    return json({ ok: true });
  }
  return json({ ok: false, error: 'method not allowed' }, 405);
}

/* Quotation number = DDMMYY + serial (example 1212261).
   GET ?date=DDMMYY -> {next} (does not take the number) | POST {date} -> {serial} (takes the number) */
async function serial(request, store, url) {
  const valid = (d) => /^\d{6}$/.test(d || '');
  if (request.method === 'GET') {
    const date = url.searchParams.get('date');
    if (!valid(date)) return json({ ok: false, error: 'date must be DDMMYY' }, 400);
    const cur = parseInt((await store.get('serial:' + date)) || '0', 10);
    return json({ ok: true, next: cur + 1 });
  }
  if (request.method === 'POST') {
    const { date } = await request.json();
    if (!valid(date)) return json({ ok: false, error: 'date must be DDMMYY' }, 400);
    const cur = parseInt((await store.get('serial:' + date)) || '0', 10);
    const next = cur + 1;
    await store.put('serial:' + date, String(next), { expirationTtl: 60 * 60 * 24 * 400 });
    return json({ ok: true, serial: next });
  }
  return json({ ok: false, error: 'method not allowed' }, 405);
}

/* History. GET (list) | GET ?no= | PUT {meta,state} | DELETE ?no= */
async function quotes(request, store, url) {
  const no = url.searchParams.get('no');
  switch (request.method) {
    case 'GET': {
      if (no) {
        const rec = await store.get('quote:' + no, 'json');
        return rec ? json({ ok: true, state: rec.state }) : json({ ok: false, error: 'not found' }, 404);
      }
      const list = (await listAll(store, 'quote:')).map((k) => ({ quoteNo: k.key, ...k.metadata }));
      list.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
      return json({ ok: true, quotes: list });
    }
    case 'PUT': {
      const { meta, state } = await request.json();
      if (!meta || !meta.quoteNo || !state) return json({ ok: false, error: 'meta.quoteNo and state required' }, 400);
      const m = {
        customer: String(meta.customer || '').slice(0, 80), site: String(meta.site || '').slice(0, 80),
        kw: meta.kw, type: meta.type, net: meta.net, at: meta.at || new Date().toISOString(), by: userOf(request),
      };
      await store.put('quote:' + meta.quoteNo, JSON.stringify({ meta: m, state }), { metadata: m });
      return json({ ok: true });
    }
    case 'DELETE':
      if (!no) return json({ ok: false, error: 'no required' }, 400);
      await store.delete('quote:' + no);
      return json({ ok: true });
  }
  return json({ ok: false, error: 'method not allowed' }, 405);
}

const ROUTES = { '/api/presets': presets, '/api/settings': settings, '/api/serial': serial, '/api/quotes': quotes };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const handler = ROUTES[url.pathname];
    if (!handler) {
      if (url.pathname.startsWith('/api/')) return json({ ok: false, error: 'not found' }, 404);
      return env.ASSETS.fetch(request);
    }
    if (!env.QUOTE_KV) return json({ ok: false, error: 'KV binding QUOTE_KV is missing. Check wrangler.jsonc.' }, 500);
    try {
      return await handler(request, env.QUOTE_KV, url);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 500);
    }
  },
};
