/* Oxcorp Solar quotation generator: UI and state. */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let settings = clone(DEFAULT_SETTINGS);
let state = null;
let R = null;

/* ---------- state helpers ---------- */
function mergeSettings(stored) {
  const s = clone(DEFAULT_SETTINGS);
  if (!stored) return s;
  Object.assign(s, stored);
  s.brands = { ...DEFAULT_SETTINGS.brands, ...(stored.brands || {}) };
  s.structureTexts = { ...DEFAULT_SETTINGS.structureTexts, ...(stored.structureTexts || {}) };
  if (/^\[EDIT IN SETTINGS\]/.test(s.structureTexts['Rail Mounted'] || '')) s.structureTexts['Rail Mounted'] = '';
  const cat = stored.catalog || {};
  s.catalog = {
    inverter: Array.isArray(cat.inverter) ? cat.inverter : clone(DEFAULT_SETTINGS.catalog.inverter),
    battery: Array.isArray(cat.battery) ? cat.battery : clone(DEFAULT_SETTINGS.catalog.battery),
  };
  return s;
}

function presetPart(src) {
  const p = clone(DEFAULT_PRESET);
  if (!src) return p;
  return {
    system: { ...p.system, ...(src.system || {}) },
    items: (src.items || p.items).map((it) => {
      const def = DEFAULT_ITEMS.find((d) => d.id === it.id);
      return { ...(def ? clone(def) : {}), ...it, specs: { ...((def && def.specs) || {}), ...(it.specs || {}) } };
    }),
    discount: src.discount ?? p.discount,
    discountType: src.discountType || p.discountType,
    payments: src.payments || p.payments,
    notes: src.notes ?? p.notes,
  };
}

function freshQuote() {
  return {
    no: '', noAuto: true, claimed: '', date: toISO(new Date()), validityDays: 10,
    preparedBy: settings.preparedByList[0] || '',
  };
}

function newState(preset) {
  return {
    customer: { salutation: 'Mr.', name: '', site: '', phone: '' },
    quote: freshQuote(),
    presetName: '',
    ...presetPart(preset),
  };
}

function getPresetData() {
  const { system, items, discount, discountType, payments, notes } = clone(state);
  return { system, items, discount, discountType, payments, notes };
}

function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
function setPath(obj, path, val) {
  const ks = path.split('.');
  const last = ks.pop();
  const tgt = ks.reduce((o, k) => o[k], obj);
  tgt[last] = val;
}

let draftTimer = null;
function saveDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => Store.LS.set('oxq.draft', state), 300);
}

function toast(msg, kind = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show ' + kind;
  clearTimeout(t._h);
  t._h = setTimeout(() => (t.className = 'toast'), 3200);
}

/* ---------- small render helpers ---------- */
const opt = (v, label, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(label ?? v)}</option>`;
const field = (label, inner, cls = '') => `<label class="field ${cls}"><span>${label}</span>${inner}</label>`;
const inp = (path, val, attrs = '') => `<input data-path="${path}" value="${esc(val)}" ${attrs}>`;
const numInp = (path, val, attrs = '') => {
  const m = attrs.match(/class="([^"]*)"/);
  const rest = attrs.replace(/class="[^"]*"/, '');
  return `<input data-path="${path}" value="${esc(val)}" inputmode="decimal" class="num ${m ? m[1] : ''}" ${rest}>`;
};

/* ---------- render: customer & quotation ---------- */
function renderCustomer() {
  const c = state.customer, q = state.quote;
  $('#cardCustomer').innerHTML = `
    <h2>Customer &amp; quotation</h2>
    <div class="grid g4">
      ${field('Title', `<select data-path="customer.salutation">${SALUTATIONS.map((s) => opt(s, s || '(none)', s === c.salutation)).join('')}</select>`, 'w-s')}
      ${field('Customer name *', inp('customer.name', c.name, 'placeholder="Rizwan Taj" autocomplete="off"'), 'span2')}
      ${field('Contact no. (optional)', inp('customer.phone', c.phone, 'placeholder="03xx-xxxxxxx"'))}
      ${field('Site address *', inp('customer.site', c.site, 'placeholder="Quetta Town"'), 'span4')}
      ${field('Quotation no.', `<div class="inline">${inp('quote.no', q.no, 'id="quoteNo"')}
        <button class="btn sm ${q.noAuto ? 'on' : ''}" data-act="quoteNoAuto" title="Automatic number: DDMMYY + serial">Auto</button></div>`)}
      ${field('Date', `<input type="date" data-path="quote.date" value="${esc(q.date)}">`)}
      ${field('Validity (days)', numInp('quote.validityDays', q.validityDays))}
      ${field('Valid until', `<output data-out="validLong"></output>`)}
      ${field('Prepared by', `${inp('quote.preparedBy', q.preparedBy, 'list="preparedByList"')}
        <datalist id="preparedByList">${settings.preparedByList.map((p) => opt(p)).join('')}</datalist>`, 'span2')}
    </div>`;
}

/* ---------- render: system ---------- */
function mountingSelect() {
  const s = state.system;
  return `<select data-act="mounting">${settings.mountings.map((m) => opt(m, m, m === s.mounting)).join('')}${opt('__other', 'Other…', s.mounting === '__other')}</select>`;
}

function renderSystem() {
  const s = state.system;
  const mountOther = s.mounting === '__other';
  $('#cardSystem').innerHTML = `
    <h2>System</h2>
    <div class="grid g4">
      ${field('System type', `<div class="seg">${SYSTEM_TYPES.map((t) => `<button class="${s.type === t ? 'on' : ''}" data-act="sysType" data-v="${t}">${t}</button>`).join('')}</div>`)}
      ${field('Mounting structure', mountingSelect())}
      ${field('Panel watts (W)', numInp('system.panelW', s.panelW))}
      ${field('No. of panels', numInp('system.panelQty', s.panelQty))}
      ${mountOther ? field('Other mounting name', inp('system.mountingOther', s.mountingOther || '', 'placeholder="e.g. Tin shed"'), 'span4') : ''}
      <div class="capacity span4">
        <div><span>Total capacity</span><b data-out="capacityKW"></b></div>
        <div><span>Total watts</span><b data-out="totalW"></b></div>
        <div><span>Expected generation</span><b data-out="gen"></b></div>
      </div>
      ${field('System size in PDF (kW)', `${numInp('system.sizeOverride', s.sizeOverride, 'placeholder="auto"')}<small class="muted">Empty = auto: <b data-out="autoKW"></b></small>`)}
      ${field('Generation factor (units / kW / month)', numInp('system.genFactor', s.genFactor))}
    </div>`;
}

/* ---------- render: components ---------- */
function brandCell(it, i) {
  if (it.id === 'structure') {
    return `${mountingSelect()}${state.system.mounting === '__other'
      ? `<input data-path="system.mountingOther" value="${esc(state.system.mountingOther || '')}" placeholder="Mounting name" class="mt4">` : ''}`;
  }
  if (!it.brandKey) return '<span class="muted small">—</span>';
  const list = settings.brands[it.brandKey] || [];
  const isOther = it._brandOther || (it.brand && !list.includes(it.brand));
  return `<select data-act="brand" data-i="${i}">${list.map((b) => opt(b, b, !isOther && b === it.brand)).join('')}${opt('__other', 'Other…', isOther)}</select>
    ${isOther ? `<input data-path="items.${i}.brand" value="${esc(it.brand)}" placeholder="Brand name" class="mt4">` : ''}`;
}

function savedList(it, i) {
  const kind = it.id;
  const list = (settings.catalog && settings.catalog[kind]) || [];
  return `<div class="saved">
    ${field(`Saved ${kind === 'inverter' ? 'inverters' : 'batteries'}`, `<select data-act="catalogPick" data-i="${i}">${opt('', list.length ? '— select to fill —' : '— list is empty —')}${list.map((c, k) => opt(k, `${c.name} · Rs ${fmt(num(c.sell))}`)).join('')}</select>`)}
    <button class="btn sm" data-act="catalogSave" data-i="${i}" title="Save brand, size, rates and warranty of this row to the saved list">Save to list</button>
  </div>`;
}

function specCells(it, i) {
  if (it.id === 'inverter') {
    return `${savedList(it, i)}<div class="specs">
      ${field('Inverter kW', numInp(`items.${i}.specs.invKW`, it.specs.invKW), 'w-s')}
      ${field('Phase', `<select data-path="items.${i}.specs.phase">${PHASES.map((p) => opt(p, p, p === it.specs.phase)).join('')}</select>`)}
      ${field('Type', `<select data-path="items.${i}.specs.invKind">${opt('', 'Auto (system type)', !it.specs.invKind)}${INV_KINDS.map((k) => opt(k, k, k === it.specs.invKind)).join('')}</select>`)}
    </div>`;
  }
  if (it.id === 'battery') {
    return `${savedList(it, i)}<div class="specs">${field('Battery kWh', numInp(`items.${i}.specs.batKWh`, it.specs.batKWh, 'placeholder="e.g. 16"'), 'w-s')}</div>`;
  }
  return '';
}

function renderItems() {
  const forcedBattery = state.system.type === 'Hybrid';
  const rows = state.items.map((it, i) => {
    const locked = it.id === 'battery' && forcedBattery;
    const inc = locked || it.include;
    const rateUnit = it.mode === 'perWatt' ? 'Rs/W' : 'Rs/unit';
    return `
    <tbody class="item ${inc ? '' : 'off'}" data-i="${i}">
      <tr class="r1">
        <td class="c-inc" data-label="Include"><input type="checkbox" data-path="items.${i}.include" ${inc ? 'checked' : ''} ${locked ? 'disabled title="Hybrid system: battery is always included"' : ''}></td>
        <td class="c-label" data-label="Component"><input data-path="items.${i}.label" value="${esc(it.label)}" class="b"></td>
        <td class="c-brand" data-label="Brand / type">${brandCell(it, i)}</td>
        <td class="c-qty" data-label="Qty">${it.id === 'solar'
          ? `<output data-out="items.${i}.qtyShown"></output> <span class="muted small">${esc(it.unit)}</span>`
          : `<div class="inline">${numInp(`items.${i}.qty`, it.qty, 'class="xs"')}<select data-path="items.${i}.unit" class="xs">${UNITS.map((u) => opt(u, u, u === it.unit)).join('')}</select></div>`}</td>
        <td class="c-mode" data-label="Basis"><select data-act="mode" data-i="${i}">${opt('perWatt', 'Per W', it.mode === 'perWatt')}${opt('fixed', 'Fixed', it.mode === 'fixed')}</select></td>
        <td class="c-rate" data-label="Cost rate">${numInp(`items.${i}.cost`, it.cost)}<small class="muted">${rateUnit}</small></td>
        <td class="c-rate" data-label="Sell rate">${numInp(`items.${i}.sell`, it.sell)}<small class="muted">${rateUnit}</small></td>
        <td class="c-show" data-label="Show in PDF"><select data-act="display" data-i="${i}">${opt('price', 'Price', it.display === 'price')}${opt('included', 'Included…', it.display === 'included')}${opt('free', 'Free', it.display === 'free')}</select>
          ${it.display === 'included' ? `<input data-path="items.${i}.includedText" value="${esc(it.includedText || 'Included')}" class="mt4">` : ''}</td>
        <td class="c-amt" data-label="Cost (Rs)"><output data-out="items.${i}.costAmt"></output></td>
        <td class="c-amt" data-label="Sell (Rs)"><output data-out="items.${i}.sellAmt" class="b"></output></td>
        <td class="c-amt" data-label="Profit (Rs)"><output data-out="items.${i}.profit"></output></td>
        <td class="c-act" data-label="Move">
          <button class="icon" data-act="up" data-i="${i}" title="Move up">↑</button>
          <button class="icon" data-act="down" data-i="${i}" title="Move down">↓</button>
          ${DEFAULT_ITEMS.some((d) => d.id === it.id) ? '' : `<button class="icon danger" data-act="removeItem" data-i="${i}" title="Remove">✕</button>`}
        </td>
      </tr>
      <tr class="r2">
        <td class="c-pad"></td>
        <td colspan="6" class="c-desc">
          <div class="desc-wrap">
            <textarea data-desc="${i}" rows="2" placeholder="${it.id === 'structure' ? 'Type the structure description for this quote' : 'Description'}">${esc(it.desc ?? '')}</textarea>
            <div class="desc-meta">
              <span class="tag ${it.desc != null ? 'custom' : ''}">${it.desc != null ? 'Custom text' : 'Auto text'}</span>
              ${it.desc != null ? `<button class="link" data-act="descAuto" data-i="${i}">Back to auto</button>` : ''}
            </div>
          </div>
        </td>
        <td colspan="5" class="c-extra">
          ${field('Warranty', inp(`items.${i}.warranty`, it.warranty, 'placeholder="e.g. 10 years warranty"'))}
          ${specCells(it, i)}
        </td>
      </tr>
    </tbody>`;
  }).join('');

  $('#cardItems').innerHTML = `
    <div class="card-head"><h2>Components</h2>
      <span class="muted small">Per watt = rate × total panel watts · Fixed = rate × qty</span>
      <button class="btn sm" data-act="addItem">+ Add row</button></div>
    <div class="table-wrap">
      <table class="items">
        <thead><tr>
          <th class="c-inc"></th><th class="c-label">Component</th><th class="c-brand">Brand</th><th class="c-qty">Qty</th><th class="c-mode">Basis</th>
          <th class="c-rate">Cost rate</th><th class="c-rate">Sell rate</th><th class="c-show">Show in PDF</th>
          <th class="c-amt">Cost (Rs)</th><th class="c-amt">Sell (Rs)</th><th class="c-amt">Profit (Rs)</th><th class="c-act"></th>
        </tr></thead>
        ${rows}
        <tfoot><tr>
          <td colspan="8" class="r b c-totlabel">Total</td>
          <td class="c-amt" data-label="Cost total"><output data-out="costTotal"></output></td>
          <td class="c-amt b" data-label="Sell total"><output data-out="sellTotal"></output></td>
          <td class="c-amt" data-label="Profit"><output data-out="profitBeforeDiscount"></output></td><td class="c-pad"></td>
        </tr></tfoot>
      </table>
    </div>`;
  updateDescBoxes();
}

/* ---------- render: discount & payment ---------- */
function renderPayment() {
  $('#cardPayment').innerHTML = `
    <h2>Discount &amp; payment schedule</h2>
    <div class="grid g4">
      ${field('Discount type', `<div class="seg">
        <button class="${state.discountType !== 'pct' ? 'on' : ''}" data-act="discType" data-v="amount">Fixed (Rs)</button>
        <button class="${state.discountType === 'pct' ? 'on' : ''}" data-act="discType" data-v="pct">Percent (%)</button></div>`)}
      ${field(state.discountType === 'pct' ? 'Discount (%)' : 'Discount (Rs)', numInp('discount', state.discount))}
      ${field('Discount amount (Rs)', `<output data-out="discountShow"></output>`)}
      ${field('Net total (Rs)', `<output data-out="net" class="b"></output>`)}
    </div>
    <table class="pay">
      <thead><tr><th>#</th><th>Description</th><th class="r">%</th><th class="r">Amount (Rs)</th><th></th></tr></thead>
      <tbody>
        ${state.payments.map((p, i) => `<tr>
          <td>${i + 1}</td>
          <td><input data-path="payments.${i}.desc" value="${esc(p.desc)}"></td>
          <td class="r">${numInp(`payments.${i}.pct`, p.pct, 'class="pct"')}</td>
          <td class="r"><output data-out="payments.${i}.amount"></output></td>
          <td>${state.payments.length > 1 ? `<button class="icon danger" data-act="removePay" data-i="${i}">✕</button>` : ''}</td>
        </tr>`).join('')}
      </tbody>
    </table>
    <div class="row-between"><button class="btn sm" data-act="addPay">+ Add payment</button><span data-out="pctWarn" class="warn small"></span></div>`;
}

/* ---------- render: notes ---------- */
function renderNotes() {
  $('#cardNotes').innerHTML = `
    <div class="card-head"><h2>Notes (page 4)</h2>
      <span class="muted small">One note per line. <code>{validity}</code> = validity days.</span>
      <button class="btn sm ghost" data-act="notesDefault">Reset to default notes</button></div>
    <textarea data-path="notes" rows="14" class="notes">${esc(state.notes)}</textarea>`;
}

/* ---------- summary ---------- */
function renderSummary() {
  $('#summary').innerHTML = `
    <div class="sum-card">
      <div class="sum-title" data-out="title"></div>
      <div class="sum-sub" data-out="subline"></div>
      <div class="big"><span>Net total</span><b>Rs <output data-out="net"></output></b></div>
      <dl class="kv">
        <dt>Sell total</dt><dd data-out="sellTotal"></dd>
        <dt>Discount</dt><dd data-out="discount"></dd>
        <dt>Cost total</dt><dd data-out="costTotal"></dd>
        <dt>Net profit</dt><dd data-out="netProfit" class="b"></dd>
        <dt>Margin</dt><dd data-out="margin"></dd>
        <dt>Sell Rs/W</dt><dd data-out="perWattSell"></dd>
        <dt>Cost Rs/W</dt><dd data-out="perWattCost"></dd>
      </dl>
      <p class="muted small">Cost and profit are shown here only. The PDF shows selling prices only.</p>
      <ul class="warnings" id="warnings"></ul>
      <div class="sum-actions">
        <button class="btn" data-act="preview">Preview PDF</button>
        <button class="btn primary" data-act="generate">Generate PDF</button>
      </div>
    </div>`;
}

function renderAll() {
  renderCustomer(); renderSystem(); renderItems(); renderPayment(); renderNotes(); renderSummary();
  recalc();
}

/* ---------- recalculation (no re-render, keeps focus) ---------- */
function warningsList() {
  const w = [];
  if (!state.customer.name.trim()) w.push(['err', 'Enter the customer name.']);
  if (!state.customer.site.trim()) w.push(['warn', 'Site address is empty.']);
  if (!String(state.quote.no).trim()) w.push(['err', 'Quotation number is empty.']);
  if (!R.totalW) w.push(['err', 'Panel watts or number of panels is 0.']);
  R.items.filter((i) => i.included).forEach((it) => {
    if (/\[EDIT|\{\w+\}/.test(it.descText)) w.push(['warn', `${it.label}: description has text to complete.`]);
    if (!it.descText.trim()) w.push(['warn', `${it.label}: description is empty.`]);
    if (it.id === 'battery' && (it.specs.batKWh === '' || it.specs.batKWh == null)) w.push(['warn', 'Battery kWh is empty.']);
  });
  if (Math.abs(R.pctSum - 100) > 0.001) w.push(['warn', `Payment percentages total ${R.pctSum}%, not 100%.`]);
  return w;
}

function recalc() {
  R = compute(state, settings);
  const out = {
    totalW: `${fmt(R.totalW)} W`,
    capacityKW: `${R.autoKW} kW`,
    discountShow: fmt(R.discount),
    mNet: fmt(R.net), mKW: `${R.kwLabel} kW`,
    autoKW: `${R.autoKW} kW`,
    gen: `≈ ${fmt(R.gen)} units / month`,
    validLong: R.validLong,
    costTotal: fmt(R.costTotal), sellTotal: fmt(R.sellTotal), profitBeforeDiscount: fmt(R.profitBeforeDiscount),
    discount: R.discount ? `− ${fmt(R.discount)}${state.discountType === 'pct' ? ` (${trimNum(num(state.discount))}%)` : ''}` : '0',
    net: fmt(R.net), netProfit: fmt(R.netProfit), margin: R.margin.toFixed(1) + ' %',
    perWattSell: R.perWattSell.toFixed(2), perWattCost: R.perWattCost.toFixed(2),
    title: `${R.kwLabel}kW ${R.typeLabel} Solar Power System`,
    subline: `${num(state.system.panelQty)} × ${num(state.system.panelW)}W · ${R.mounting || '—'}`,
    pctWarn: Math.abs(R.pctSum - 100) > 0.001 ? `Total is ${R.pctSum}% (must be 100%)` : '',
  };
  R.items.forEach((it, i) => {
    out[`items.${i}.qtyShown`] = fmt(it.qtyShown);
    out[`items.${i}.costAmt`] = fmt(it.costAmt);
    out[`items.${i}.sellAmt`] = it.display === 'price' ? fmt(it.sellAmt) : it.shown;
    out[`items.${i}.profit`] = fmt(it.profit);
  });
  R.payments.forEach((p, i) => { out[`payments.${i}.amount`] = fmt(p.amount); });
  $$('[data-out]').forEach((el) => {
    const k = el.dataset.out;
    if (k in out) el.textContent = out[k];
  });
  $$('[data-out$=".profit"]').forEach((el) => el.classList.toggle('neg', el.textContent.trim().startsWith('-')));
  updateDescBoxes();
  const w = warningsList();
  const ul = $('#warnings');
  if (ul) ul.innerHTML = w.map(([k, t]) => `<li class="${k}">${esc(t)}</li>`).join('');
  saveDraft();
}

function updateDescBoxes() {
  if (!R) return;
  $$('textarea[data-desc]').forEach((ta) => {
    const i = +ta.dataset.desc;
    const it = state.items[i], ri = R.items[i];
    if (!it || !ri) return;
    if (it.desc == null && document.activeElement !== ta) ta.value = ri.descAuto;
    ta.style.height = 'auto';
    ta.style.height = Math.max(40, ta.scrollHeight + 2) + 'px';
  });
}

/* ---------- quotation number ---------- */
async function refreshAutoNo() {
  if (!state.quote.noAuto) return;
  const day = ddmmyy(parseISO(state.quote.date));
  try {
    const n = await Store.peekSerial(day);
    state.quote.no = day + n;
  } catch { state.quote.no = day + '1'; }
  const el = $('#quoteNo');
  if (el) el.value = state.quote.no;
  recalc();
}

async function claimNumberIfNeeded() {
  if (!state.quote.noAuto || (state.quote.claimed && state.quote.claimed === state.quote.no)) return;
  const day = ddmmyy(parseISO(state.quote.date));
  const n = await Store.claimSerial(day);
  state.quote.no = day + n;
  state.quote.claimed = state.quote.no;
  const el = $('#quoteNo');
  if (el) el.value = state.quote.no;
}

/* ---------- presets ---------- */
async function refreshPresetList(selectName) {
  const sel = $('#presetSel');
  try {
    const list = await Store.listPresets();
    sel.innerHTML = opt('', '— select preset —') + list.map((p) =>
      `<option value="${esc(p.name)}" title="${esc([p.savedBy, p.savedAt && new Date(p.savedAt).toLocaleString()].filter(Boolean).join(' · '))}">${esc(p.name)}</option>`).join('');
    sel.value = selectName ?? state.presetName ?? '';
  } catch (e) { toast('Could not read presets: ' + e.message, 'err'); }
  $('#presetInfo').textContent = state.presetName ? `Loaded: ${state.presetName}` : '';
}

function suggestedPresetName() {
  return `${R.kwLabel}kW ${R.mounting} ${R.typeLabel}`.replace(/\s+/g, ' ').trim();
}

const actions = {
  async presetLoad() {
    const name = $('#presetSel').value;
    if (!name) return toast('Select a preset first.');
    const data = await Store.getPreset(name);
    if (!data) return toast('Preset not found.', 'err');
    Object.assign(state, presetPart(data));
    state.presetName = name;
    renderAll();
    refreshPresetList(name);
    toast(`Preset "${name}" loaded.`);
  },
  async presetSave() {
    const name = state.presetName || $('#presetSel').value;
    if (!name) return actions.presetSaveAs();
    if (!confirm(`Overwrite preset "${name}" with the current values?`)) return;
    await Store.savePreset(name, getPresetData());
    state.presetName = name;
    refreshPresetList(name);
    toast(`Preset "${name}" saved.`);
  },
  async presetSaveAs() {
    const name = (prompt('Preset name:', suggestedPresetName()) || '').trim();
    if (!name) return;
    const list = await Store.listPresets();
    if (list.some((p) => p.name === name) && !confirm(`Preset "${name}" exists. Overwrite?`)) return;
    await Store.savePreset(name, getPresetData());
    state.presetName = name;
    refreshPresetList(name);
    toast(`Preset "${name}" saved.`);
  },
  async presetDelete() {
    const name = $('#presetSel').value;
    if (!name) return toast('Select a preset first.');
    if (!confirm(`Delete preset "${name}"?`)) return;
    await Store.deletePreset(name);
    if (state.presetName === name) state.presetName = '';
    refreshPresetList('');
    toast(`Preset "${name}" deleted.`);
  },
  presetDefaults() {
    if (!confirm('Reset system, components, discount, payment and notes to default values?')) return;
    Object.assign(state, presetPart(null));
    state.presetName = '';
    renderAll();
    refreshPresetList('');
  },
  async exportAll() {
    const list = await Store.listPresets();
    const presets = [];
    for (const p of list) presets.push({ name: p.name, data: await Store.getPreset(p.name) });
    const blob = new Blob([JSON.stringify({ app: 'oxcorp-quote', version: 1, exportedAt: new Date().toISOString(), settings, presets }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `oxcorp-presets-${toISO(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  },

  newQuote() {
    if (state.customer.name && !confirm('Start a new quote? Customer fields will be cleared. System and component values stay.')) return;
    state.customer = { salutation: 'Mr.', name: '', site: '', phone: '' };
    const keepBy = state.quote.preparedBy;
    state.quote = freshQuote();
    state.quote.preparedBy = keepBy || state.quote.preparedBy;
    renderAll();
    refreshAutoNo();
  },
  quoteNoAuto() {
    state.quote.noAuto = true;
    state.quote.claimed = '';
    renderCustomer();
    refreshAutoNo();
  },

  discType(el) {
    state.discountType = el.dataset.v;
    renderPayment(); recalc();
  },
  async catalogSave(el) {
    const it = state.items[+el.dataset.i];
    const kind = it.id;
    const sp = it.specs || {};
    const suggested = kind === 'inverter'
      ? `${it.brand} ${trimNum(sp.invKW)}kW ${sp.phase || ''}`.trim()
      : `${it.brand} ${sp.batKWh !== '' && sp.batKWh != null ? trimNum(sp.batKWh) + 'kWh' : ''}`.trim();
    if (it.mode !== 'fixed') return toast('Set Basis to "Fixed" first. The saved list keeps prices per unit.', 'err');
    const name = (prompt(`Name in the saved ${kind} list:`, suggested) || '').trim();
    if (!name) return;
    const entry = kind === 'inverter'
      ? { name, brand: it.brand, invKW: sp.invKW, phase: sp.phase, invKind: sp.invKind || '', cost: num(it.cost), sell: num(it.sell), warranty: it.warranty }
      : { name, brand: it.brand, batKWh: sp.batKWh, cost: num(it.cost), sell: num(it.sell), warranty: it.warranty };
    const list = settings.catalog[kind];
    const k = list.findIndex((c) => c.name === name);
    if (k >= 0 && !confirm(`"${name}" exists in the list. Replace it?`)) return;
    if (k >= 0) list[k] = entry; else list.push(entry);
    list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    try { await Store.saveSettings(settings); toast(`Saved "${name}" to the ${kind} list.`, 'ok'); } catch (e) { toast('Could not save: ' + e.message, 'err'); }
    renderItems(); recalc();
  },
  openPriceList() { openPriceList(); },
  sysType(el) {
    state.system.type = el.dataset.v;
    const bat = state.items.find((i) => i.id === 'battery');
    if (bat && state.system.type === 'On-Grid') bat.include = false;
    renderAll();
  },
  addItem() {
    state.items.push({
      id: 'custom' + Date.now(), label: 'New item', include: true, mode: 'fixed', qty: 1, unit: 'nos', cost: 0, sell: 0,
      display: 'price', tpl: '', desc: '', warranty: '',
    });
    renderItems(); recalc();
  },
  removeItem(el) { state.items.splice(+el.dataset.i, 1); renderItems(); recalc(); },
  up(el) { const i = +el.dataset.i; if (i > 0) { [state.items[i - 1], state.items[i]] = [state.items[i], state.items[i - 1]]; renderItems(); recalc(); } },
  down(el) { const i = +el.dataset.i; if (i < state.items.length - 1) { [state.items[i + 1], state.items[i]] = [state.items[i], state.items[i + 1]]; renderItems(); recalc(); } },
  descAuto(el) { state.items[+el.dataset.i].desc = null; renderItems(); recalc(); },
  addPay() { state.payments.push({ desc: '', pct: 0 }); renderPayment(); recalc(); },
  removePay(el) { state.payments.splice(+el.dataset.i, 1); renderPayment(); recalc(); },
  notesDefault() { if (confirm('Replace notes with the default 24 notes?')) { state.notes = DEFAULT_NOTES; renderNotes(); recalc(); } },

  async preview() {
    // Open the window now (during the tap/click). Phones block windows opened later.
    const win = window.open('', '_blank');
    await runPdf('open', win);
  },
  async generate() {
    await runPdf('download');
  },

  openSettings() { openSettings(); },
  openHistory() { openHistory(); },
};

async function runPdf(action, win) {
  const errs = warningsList().filter(([k]) => k === 'err');
  if (errs.length) { if (win) win.close(); toast(errs.map((e) => e[1]).join(' '), 'err'); return; }
  const btns = $$('[data-act="generate"],[data-act="preview"]');
  btns.forEach((b) => (b.disabled = true));
  try {
    if (action === 'download') await claimNumberIfNeeded();
    R = compute(state, settings);
    await makePdf(state, settings, R, action, win);
    if (action === 'download') {
      await Store.saveQuote({
        quoteNo: state.quote.no, customer: [state.customer.salutation, state.customer.name].filter(Boolean).join(' '),
        site: state.customer.site, kw: R.kwLabel, type: R.typeLabel, net: R.net, at: new Date().toISOString(),
      }, clone(state));
      toast(`PDF created: ${state.quote.no}`, 'ok');
    }
    recalc();
  } catch (e) {
    console.error(e);
    if (win) win.close();
    toast('PDF error: ' + e.message, 'err');
  } finally {
    btns.forEach((b) => (b.disabled = false));
  }
}

/* ---------- saved price list (inverters, batteries) ---------- */
function applyCatalog(i, k) {
  const it = state.items[i];
  const c = settings.catalog[it.id][k];
  if (!c) return;
  it.brand = c.brand || '';
  const list = settings.brands[it.brandKey] || [];
  it._brandOther = !!it.brand && !list.includes(it.brand);
  it.mode = 'fixed';
  it.cost = c.cost; it.sell = c.sell;
  if (c.warranty != null) it.warranty = c.warranty;
  it.specs = it.specs || {};
  if (it.id === 'inverter') Object.assign(it.specs, { invKW: c.invKW, phase: c.phase || 'Single Phase', invKind: c.invKind || '' });
  else it.specs.batKWh = c.batKWh ?? '';
  it.desc = null;
  if (it.id === 'battery') it.include = true;
  renderItems(); recalc();
  toast(`Filled from saved list: ${c.name}`);
}

function openPriceList() {
  const d = $('#dlgPrices');
  const cat = clone(settings.catalog);
  const brandOpts = (key, val) => `<input list="dl_${key}" value="${esc(val || '')}" data-f="brand">`;
  const invRow = (c, k) => `<tr data-k="${k}">
      <td data-label="Name"><input value="${esc(c.name)}" data-f="name"></td>
      <td data-label="Brand">${brandOpts('inverter', c.brand)}</td>
      <td data-label="kW"><input value="${esc(c.invKW)}" data-f="invKW" class="num" inputmode="decimal"></td>
      <td data-label="Phase"><select data-f="phase">${PHASES.map((p) => opt(p, p, p === c.phase)).join('')}</select></td>
      <td data-label="Type"><select data-f="invKind">${opt('', 'Auto', !c.invKind)}${INV_KINDS.map((x) => opt(x, x, x === c.invKind)).join('')}</select></td>
      <td data-label="Cost (Rs)"><input value="${esc(c.cost)}" data-f="cost" class="num" inputmode="decimal"></td>
      <td data-label="Sell (Rs)"><input value="${esc(c.sell)}" data-f="sell" class="num" inputmode="decimal"></td>
      <td data-label="Warranty"><input value="${esc(c.warranty || '')}" data-f="warranty"></td>
      <td><button class="icon danger" data-del="inverter" data-k="${k}" title="Delete">✕</button></td></tr>`;
  const batRow = (c, k) => `<tr data-k="${k}">
      <td data-label="Name"><input value="${esc(c.name)}" data-f="name"></td>
      <td data-label="Brand">${brandOpts('battery', c.brand)}</td>
      <td data-label="kWh"><input value="${esc(c.batKWh)}" data-f="batKWh" class="num" inputmode="decimal"></td>
      <td data-label="Cost (Rs)"><input value="${esc(c.cost)}" data-f="cost" class="num" inputmode="decimal"></td>
      <td data-label="Sell (Rs)"><input value="${esc(c.sell)}" data-f="sell" class="num" inputmode="decimal"></td>
      <td data-label="Warranty"><input value="${esc(c.warranty || '')}" data-f="warranty"></td>
      <td><button class="icon danger" data-del="battery" data-k="${k}" title="Delete">✕</button></td></tr>`;
  const draw = () => {
    d.innerHTML = `
    <div class="dlg-body">
      <h2>Saved price list <span class="muted small">(shared)</span></h2>
      <p class="muted small">Select an entry in the Inverter or Battery row to fill brand, size, cost, sell price and warranty. Prices are per unit.</p>
      <datalist id="dl_inverter">${(settings.brands.inverter || []).map((b) => opt(b)).join('')}</datalist>
      <datalist id="dl_battery">${(settings.brands.battery || []).map((b) => opt(b)).join('')}</datalist>
      <h3>Inverters</h3>
      <div class="table-wrap"><table class="pay plist" data-kind="inverter">
        <thead><tr><th>Name</th><th>Brand</th><th>kW</th><th>Phase</th><th>Type</th><th class="r">Cost</th><th class="r">Sell</th><th>Warranty</th><th></th></tr></thead>
        <tbody>${cat.inverter.map(invRow).join('')}</tbody></table></div>
      <button class="btn sm" data-add="inverter">+ Add inverter</button>
      <h3>Batteries</h3>
      <div class="table-wrap"><table class="pay plist" data-kind="battery">
        <thead><tr><th>Name</th><th>Brand</th><th>kWh</th><th class="r">Cost</th><th class="r">Sell</th><th>Warranty</th><th></th></tr></thead>
        <tbody>${cat.battery.map(batRow).join('')}</tbody></table></div>
      <button class="btn sm" data-add="battery">+ Add battery</button>
      <div class="dlg-actions">
        <button class="btn ghost" data-pl="cancel">Cancel</button>
        <button class="btn primary" data-pl="save">Save list</button>
      </div>
    </div>`;
  };
  const readBack = () => {
    ['inverter', 'battery'].forEach((kind) => {
      $$(`table[data-kind="${kind}"] tbody tr`, d).forEach((tr) => {
        const c = cat[kind][+tr.dataset.k];
        $$('[data-f]', tr).forEach((el) => { c[el.dataset.f] = el.value; });
        ['cost', 'sell'].forEach((f) => (c[f] = num(c[f])));
      });
    });
  };
  draw();
  d.showModal();
  d.onclick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.add) {
      readBack();
      cat[t.dataset.add].push(t.dataset.add === 'inverter'
        ? { name: '', brand: '', invKW: '', phase: 'Single Phase', invKind: '', cost: 0, sell: 0, warranty: '5 Year Replacement Warranty as per company' }
        : { name: '', brand: '', batKWh: '', cost: 0, sell: 0, warranty: '5 Year Replacement Warranty as per company' });
      draw();
      $$(`table[data-kind="${t.dataset.add}"] tbody tr:last-child input`, d)[0]?.focus();
    } else if (t.dataset.del) {
      readBack();
      cat[t.dataset.del].splice(+t.dataset.k, 1);
      draw();
    } else if (t.dataset.pl === 'cancel') {
      d.close();
    } else if (t.dataset.pl === 'save') {
      readBack();
      ['inverter', 'battery'].forEach((kind) => {
        cat[kind] = cat[kind].filter((c) => c.brand || c.name).map((c) => ({
          ...c,
          name: c.name || (kind === 'inverter' ? `${c.brand} ${c.invKW}kW ${c.phase}` : `${c.brand} ${c.batKWh}kWh`).trim(),
        }));
        const byName = new Map();
        cat[kind].forEach((c) => byName.set(c.name, c)); // same name twice: keep the last
        cat[kind] = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      });
      const ns = { ...clone(settings), catalog: cat };
      try {
        await Store.saveSettings(ns);
        settings = mergeSettings(ns);
        d.close();
        renderItems(); recalc();
        toast('Price list saved.', 'ok');
      } catch (err) { toast('Could not save: ' + err.message, 'err'); }
    }
  };
}

/* ---------- settings dialog ---------- */
function openSettings() {
  const d = $('#dlgSettings');
  const s = settings;
  d.innerHTML = `
    <form method="dialog" class="dlg-body" id="settingsForm">
      <h2>Settings <span class="muted small">(shared by all users in cloud mode)</span></h2>
      <div class="grid g2">
        ${field('Company name', `<input name="company" value="${esc(s.company)}">`)}
        ${field('WhatsApp', `<input name="whatsapp" value="${esc(s.whatsapp)}">`)}
        ${field('Cover footer tagline', `<input name="tagline" value="${esc(s.tagline)}">`)}
        ${field('Cover subtitle', `<input name="coverSubtitle" value="${esc(s.coverSubtitle)}">`)}
        ${field('Prepared by (one name per line)', `<textarea name="preparedByList" rows="3">${esc(s.preparedByList.join('\n'))}</textarea>`)}
        ${field('Mounting types (one per line)', `<textarea name="mountings" rows="3">${esc(s.mountings.join('\n'))}</textarea>`)}
        ${field('Solar panel brands (comma separated)', `<input name="b_solar" value="${esc(s.brands.solar.join(', '))}">`)}
        ${field('Inverter brands', `<input name="b_inverter" value="${esc(s.brands.inverter.join(', '))}">`)}
        ${field('Battery brands', `<input name="b_battery" value="${esc(s.brands.battery.join(', '))}">`)}
      </div>
      <h3>Structure descriptions (used in the Structure row)</h3>
      ${s.mountings.map((m, i) => field(esc(m), `<textarea name="st_${i}" rows="3" placeholder="Empty = type the description in each quote">${esc(s.structureTexts[m] || '')}</textarea>`)).join('')}
      <p class="muted small">To add a mounting type: add the name above, save, then open Settings again to enter its description.</p>
      <div class="dlg-actions">
        <button class="btn ghost" value="cancel">Cancel</button>
        <button class="btn primary" value="save" id="settingsSave">Save settings</button>
      </div>
    </form>`;
  d.showModal();
  $('#settingsSave').onclick = async (ev) => {
    ev.preventDefault();
    const f = new FormData($('#settingsForm'));
    const lines = (v) => String(v || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const csv = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
    const ns = clone(settings);
    ['company', 'whatsapp', 'tagline', 'coverSubtitle'].forEach((k) => (ns[k] = f.get(k)));
    ns.preparedByList = lines(f.get('preparedByList'));
    ns.brands = { solar: csv(f.get('b_solar')), inverter: csv(f.get('b_inverter')), battery: csv(f.get('b_battery')) };
    const oldMountings = settings.mountings;
    oldMountings.forEach((m, i) => { ns.structureTexts[m] = f.get('st_' + i) ?? ns.structureTexts[m]; });
    ns.mountings = lines(f.get('mountings'));
    try {
      await Store.saveSettings(ns);
      settings = mergeSettings(ns);
      d.close();
      renderAll();
      toast('Settings saved.', 'ok');
    } catch (e) { toast('Could not save settings: ' + e.message, 'err'); }
  };
}

/* ---------- history dialog ---------- */
async function openHistory() {
  const d = $('#dlgHistory');
  d.innerHTML = `<div class="dlg-body"><h2>Quotation history</h2><p class="muted">Loading…</p></div>`;
  d.showModal();
  let list = [];
  try { list = await Store.listQuotes(); } catch (e) { toast('Could not read history: ' + e.message, 'err'); }
  d.innerHTML = `
    <div class="dlg-body">
      <div class="card-head"><h2>Quotation history</h2><input id="histFilter" placeholder="Search name, number, site…" class="grow"></div>
      <div class="table-wrap hist">
        <table class="pay">
          <thead><tr><th>Quotation no.</th><th>Customer</th><th>Site</th><th>System</th><th class="r">Net (Rs)</th><th>Created</th><th></th></tr></thead>
          <tbody>${list.length ? list.map((q) => `
            <tr data-search="${esc([q.quoteNo, q.customer, q.site].join(' ').toLowerCase())}">
              <td class="b">${esc(q.quoteNo)}</td><td>${esc(q.customer)}</td><td>${esc(q.site)}</td>
              <td>${esc(q.kw)}kW ${esc(q.type || '')}</td><td class="r">${fmt(q.net || 0)}</td>
              <td class="small">${q.at ? esc(new Date(q.at).toLocaleString()) : ''}${q.by && q.by !== 'unknown' ? `<br><span class="muted">${esc(q.by)}</span>` : ''}</td>
              <td class="nowrap">
                <button class="btn sm" data-h="open" data-no="${esc(q.quoteNo)}" title="Open with the same number (edit and generate again)">Open</button>
                <button class="btn sm ghost" data-h="copy" data-no="${esc(q.quoteNo)}" title="Copy as a new quote with a new number">Copy</button>
                <button class="icon danger" data-h="del" data-no="${esc(q.quoteNo)}" title="Delete">✕</button>
              </td>
            </tr>`).join('') : '<tr><td colspan="7" class="muted">No quotations yet.</td></tr>'}</tbody>
        </table>
      </div>
      <div class="dlg-actions"><button class="btn" id="histClose">Close</button></div>
    </div>`;
  $('#histClose').onclick = () => d.close();
  $('#histFilter').oninput = (e) => {
    const q = e.target.value.toLowerCase();
    $$('tr[data-search]', d).forEach((tr) => (tr.style.display = tr.dataset.search.includes(q) ? '' : 'none'));
  };
  d.onclick = async (e) => {
    const b = e.target.closest('[data-h]');
    if (!b) return;
    const no = b.dataset.no;
    if (b.dataset.h === 'del') {
      if (!confirm(`Delete quotation ${no} from history?`)) return;
      await Store.deleteQuote(no);
      openHistory();
      return;
    }
    const st = await Store.getQuote(no);
    if (!st) return toast('Quotation not found.', 'err');
    state = { ...newState(st), customer: st.customer, quote: st.quote, presetName: st.presetName || '' };
    if (b.dataset.h === 'copy') {
      state.quote = { ...freshQuote(), preparedBy: st.quote.preparedBy };
    }
    d.close();
    renderAll();
    if (b.dataset.h === 'copy') refreshAutoNo();
    toast(b.dataset.h === 'copy' ? `Copied ${no} as a new quote.` : `Opened ${no}.`);
  };
}

/* ---------- events ---------- */
function onInput(e) {
  const el = e.target;
  if (el.dataset.path) {
    const v = el.type === 'checkbox' ? el.checked : el.value;
    setPath(state, el.dataset.path, v);
    if (el.dataset.path === 'quote.no') state.quote.noAuto = false, $$('[data-act="quoteNoAuto"]').forEach((b) => b.classList.remove('on'));
    if (el.dataset.path === 'quote.date' && e.type === 'change') refreshAutoNo();
    if (el.type === 'checkbox' && el.dataset.path.endsWith('.include')) { el.closest('tbody').classList.toggle('off', !el.checked); }
    recalc();
  } else if (el.dataset.desc !== undefined) {
    state.items[+el.dataset.desc].desc = el.value;
    const meta = el.parentElement.querySelector('.desc-meta');
    if (meta && !meta.querySelector('.custom')) {
      meta.innerHTML = `<span class="tag custom">Custom text</span><button class="link" data-act="descAuto" data-i="${el.dataset.desc}">Back to auto</button>`;
    }
    recalc();
  }
}

document.addEventListener('input', onInput);
document.addEventListener('change', (e) => {
  const el = e.target;
  const act = el.dataset.act;
  if (act === 'brand') {
    const it = state.items[+el.dataset.i];
    if (el.value === '__other') { it._brandOther = true; it.brand = ''; } else { it._brandOther = false; it.brand = el.value; }
    renderItems(); recalc();
    if (el.value === '__other') $(`[data-path="items.${el.dataset.i}.brand"]`)?.focus();
  } else if (act === 'mounting') {
    state.system.mounting = el.value;
    const st = state.items.find((x) => x.id === 'structure');
    if (st) st.desc = null; // new mounting = its own description
    renderSystem(); renderItems(); recalc();
  } else if (act === 'catalogPick') {
    if (el.value === '') return;
    applyCatalog(+el.dataset.i, +el.value);
  } else if (act === 'mode') {
    // Keep the same amount when the basis changes: per W rate × total watts = fixed amount.
    const it = state.items[+el.dataset.i];
    const w = R ? R.totalW : 0;
    const base = el.value === 'fixed' ? w : 1 / (w || 1);
    const qty = Math.max(1, num(it.qty));
    if (w) {
      const conv = (v) => {
        const x = el.value === 'fixed' ? (num(v) * w) / qty : (num(v) * qty) / w;
        return el.value === 'fixed' ? Math.round(x) : Math.round(x * 10000) / 10000;
      };
      it.cost = conv(it.cost); it.sell = conv(it.sell);
    }
    void base;
    it.mode = el.value; renderItems(); recalc();
  } else if (act === 'display') {
    const it = state.items[+el.dataset.i];
    it.display = el.value;
    if (el.value === 'included' && !it.includedText) it.includedText = 'Included';
    renderItems(); recalc();
  } else if (el.dataset.path) {
    onInput(e);
  }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.tagName === 'SELECT') return;
  const fn = actions[b.dataset.act];
  if (fn) { e.preventDefault(); fn(b); }
});
$('#importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const presets = data.presets || [];
    if (!presets.length && !data.settings) throw new Error('No presets in file.');
    if (!confirm(`Import ${presets.length} preset(s)${data.settings ? ' and settings' : ''}? Presets with the same name are replaced.`)) return;
    for (const p of presets) await Store.savePreset(p.name, p.data);
    if (data.settings) { await Store.saveSettings(data.settings); settings = mergeSettings(data.settings); }
    renderAll();
    refreshPresetList();
    toast(`Imported ${presets.length} preset(s).`, 'ok');
  } catch (err) { toast('Import failed: ' + err.message, 'err'); }
});

/* ---------- start ---------- */
(async function init() {
  const mode = await Store.init();
  const badge = $('#storeBadge');
  badge.textContent = mode === 'cloud' ? '● Shared (cloud)' : '● This device only';
  badge.className = 'badge ' + mode;
  badge.title = mode === 'cloud'
    ? 'Presets, settings and history are saved on Cloudflare and shared by all users.'
    : 'Cloud storage is not available. Presets and history are saved in this browser only. Use Export / Import to move them.';
  try { settings = mergeSettings(await Store.getSettings()); } catch { settings = mergeSettings(null); }
  const draft = Store.LS.get('oxq.draft', null);
  state = draft ? { ...newState(draft), customer: draft.customer, quote: { ...freshQuote(), ...draft.quote }, presetName: draft.presetName || '' } : newState(null);
  renderAll();
  refreshPresetList();
  refreshAutoNo();
  loadPdfAssets().catch(() => {});
})();
