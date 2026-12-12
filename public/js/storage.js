/* Storage. Cloud mode: Cloudflare Pages Functions + KV (shared by all users).
   Local mode: browser localStorage (this device only). Local mode starts automatically if the API is not available. */

const Store = (() => {
  let mode = 'local';
  const LS = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  };

  async function api(path, opts = {}) {
    const res = await fetch('/api/' + path, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      credentials: 'same-origin',
    });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) throw new Error('API ' + res.status);
    return res.json();
  }

  async function init() {
    if (location.protocol === 'file:') { mode = 'local'; return mode; } // opened from the PC: no API
    try {
      const r = await api('presets?ping=1');
      if (r && r.ok) mode = 'cloud';
    } catch { mode = 'local'; }
    return mode;
  }

  /* Presets: [{name, savedBy, savedAt}] list, then load one by name. */
  async function listPresets() {
    if (mode === 'cloud') return (await api('presets')).presets;
    const all = LS.get('oxq.presets', {});
    return Object.keys(all).sort().map((name) => ({ name, savedBy: all[name].savedBy || '', savedAt: all[name].savedAt || '' }));
  }
  async function getPreset(name) {
    if (mode === 'cloud') return (await api('presets?name=' + encodeURIComponent(name))).data;
    const all = LS.get('oxq.presets', {});
    return all[name] ? all[name].data : null;
  }
  async function savePreset(name, data) {
    if (mode === 'cloud') return api('presets', { method: 'PUT', body: JSON.stringify({ name, data }) });
    const all = LS.get('oxq.presets', {});
    all[name] = { data, savedAt: new Date().toISOString(), savedBy: 'this device' };
    LS.set('oxq.presets', all);
    return { ok: true };
  }
  async function deletePreset(name) {
    if (mode === 'cloud') return api('presets?name=' + encodeURIComponent(name), { method: 'DELETE' });
    const all = LS.get('oxq.presets', {});
    delete all[name];
    LS.set('oxq.presets', all);
    return { ok: true };
  }

  /* Settings: company data, brand lists, structure texts. */
  async function getSettings() {
    if (mode === 'cloud') return (await api('settings')).settings;
    return LS.get('oxq.settings', null);
  }
  async function saveSettings(s) {
    if (mode === 'cloud') return api('settings', { method: 'PUT', body: JSON.stringify({ settings: s }) });
    LS.set('oxq.settings', s);
    return { ok: true };
  }

  /* Quotation serial per date (DDMMYY). peek = next free number, claim = take it. */
  async function peekSerial(day) {
    if (mode === 'cloud') return (await api('serial?date=' + day)).next;
    return (LS.get('oxq.serial', {})[day] || 0) + 1;
  }
  async function claimSerial(day) {
    if (mode === 'cloud') return (await api('serial', { method: 'POST', body: JSON.stringify({ date: day }) })).serial;
    const s = LS.get('oxq.serial', {});
    s[day] = (s[day] || 0) + 1;
    LS.set('oxq.serial', s);
    return s[day];
  }

  /* Quote history: one record per quotation number (a new PDF with the same number replaces it).
     meta = {quoteNo, customer, site, kw, net, at, by}; state = full form. */
  async function saveQuote(meta, state) {
    if (mode === 'cloud') return api('quotes', { method: 'PUT', body: JSON.stringify({ meta, state }) });
    const q = LS.get('oxq.quotes', {});
    q[meta.quoteNo] = { meta: { ...meta, by: 'this device' }, state };
    const keys = Object.keys(q).sort((a, b) => (q[b].meta.at || '').localeCompare(q[a].meta.at || ''));
    keys.slice(300).forEach((k) => delete q[k]);
    LS.set('oxq.quotes', q);
    return { ok: true };
  }
  async function listQuotes() {
    if (mode === 'cloud') return (await api('quotes')).quotes;
    const q = LS.get('oxq.quotes', {});
    return Object.values(q).map((r) => r.meta).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  }
  async function getQuote(no) {
    if (mode === 'cloud') return (await api('quotes?no=' + encodeURIComponent(no))).state;
    const q = LS.get('oxq.quotes', {});
    return q[no] ? q[no].state : null;
  }
  async function deleteQuote(no) {
    if (mode === 'cloud') return api('quotes?no=' + encodeURIComponent(no), { method: 'DELETE' });
    const q = LS.get('oxq.quotes', {});
    delete q[no];
    LS.set('oxq.quotes', q);
    return { ok: true };
  }

  return {
    init, get mode() { return mode; }, LS,
    listPresets, getPreset, savePreset, deletePreset, getSettings, saveSettings, peekSerial, claimSerial, saveQuote, listQuotes, getQuote, deleteQuote,
  };
})();
