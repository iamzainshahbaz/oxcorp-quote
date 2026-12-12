/* Calculations. Same logic as the reference xlsx:
   per-watt items: amount = total panel watts × rate
   fixed items:    amount = qty × rate
   profit = sell − cost; total = sum; net = total − discount */

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const trimNum = (n) => String(Math.round(num(n) * 100) / 100);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function parseISO(s) {
  const [y, m, d] = String(s || '').split('-').map(Number);
  return y ? new Date(y, m - 1, d) : new Date();
}
function toISO(dt) {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
const fmtShort = (dt) => `${MONTHS[dt.getMonth()].slice(0, 3)} ${String(dt.getDate()).padStart(2, '0')}, ${dt.getFullYear()}`;
const fmtLong = (dt) => `${MONTHS[dt.getMonth()]} ${String(dt.getDate()).padStart(2, '0')}, ${dt.getFullYear()}`;
const ddmmyy = (dt) => `${String(dt.getDate()).padStart(2, '0')}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getFullYear()).slice(2)}`;

/* Amount in words, Pakistani system (crore / lac / thousand). */
const ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE',
  'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
function twoDigits(n) {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
}
function amountInWords(amount) {
  let n = Math.round(Math.abs(amount));
  if (n === 0) return 'ZERO RUPEES ONLY.';
  const parts = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lac = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  const hundred = Math.floor(n / 100); n %= 100;
  if (crore) parts.push((crore >= 100 ? amountInWords(crore).replace(' RUPEES ONLY.', '') : twoDigits(crore)) + ' CRORE');
  if (lac) parts.push(twoDigits(lac) + ' LAC');
  if (thousand) parts.push(twoDigits(thousand) + ' THOUSAND');
  if (hundred) parts.push(ONES[hundred] + ' HUNDRED');
  if (n) parts.push((parts.length ? 'AND ' : '') + twoDigits(n));
  return parts.join(' ') + ' RUPEES ONLY.';
}

/* Empty size values stay as {token} so the app can warn. Other empty values become ''. */
const KEEP_IF_EMPTY = ['invKW', 'batKWh', 'panelW'];
function fillTpl(tpl, vars) {
  return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => {
    if (vars[k] === undefined) return m;
    if (vars[k] === '' && KEEP_IF_EMPTY.includes(k)) return m;
    return vars[k];
  });
}

function itemIncluded(item, state) {
  if (item.id === 'battery' && state.system.type === 'Hybrid') return true;
  return !!item.include;
}

function compute(state, settings) {
  const sys = state.system;
  const panelW = num(sys.panelW);
  const panelQty = num(sys.panelQty);
  const totalW = panelW * panelQty;
  const autoKW = Math.round(totalW / 10) / 100; // 2 decimals
  const kw = sys.sizeOverride !== '' && sys.sizeOverride != null && num(sys.sizeOverride) > 0 ? num(sys.sizeOverride) : autoKW;
  const kwLabel = trimNum(kw);
  const mounting = sys.mounting === '__other' ? (sys.mountingOther || '') : sys.mounting;
  const structureText = sys.mounting === '__other' ? (sys.mountingOtherText || '') : (settings.structureTexts[sys.mounting] || '');

  const inv = state.items.find((i) => i.id === 'inverter');
  const bat = state.items.find((i) => i.id === 'battery');
  const invKind = (inv && inv.specs && inv.specs.invKind) || (sys.type === 'Hybrid' ? 'Hybrid' : 'On-Grid');

  let costTotal = 0, sellTotal = 0;
  const items = state.items.map((it) => {
    const included = itemIncluded(it, state);
    const qty = it.id === 'solar' ? panelQty : num(it.qty);
    const base = it.mode === 'perWatt' ? totalW : qty;
    const costAmt = Math.round(base * num(it.cost));
    let sellAmt = Math.round(base * num(it.sell));
    if (it.display !== 'price') sellAmt = 0;
    const vars = {
      brand: it.brand || '',
      panelW: trimNum(panelW),
      invKW: it.specs ? trimNum(it.specs.invKW) : '',
      phase: it.specs ? it.specs.phase || '' : '',
      invKind,
      batKWh: it.specs && it.specs.batKWh !== '' ? trimNum(it.specs.batKWh) : '',
      structure: structureText,
      mounting,
      kw: kwLabel,
    };
    const descAuto = fillTpl(it.tpl, vars);
    const descText = it.desc != null ? it.desc : descAuto;
    if (included) { costTotal += costAmt; sellTotal += sellAmt; }
    let shown;
    if (it.display === 'included') shown = it.includedText || 'Included';
    else if (it.display === 'free') shown = 'Free';
    else shown = fmt(sellAmt);
    return { ...it, included, qtyShown: qty, costAmt, sellAmt, profit: sellAmt - costAmt, descAuto, descText, shown };
  });

  const dval = num(state.discount);
  const isPct = state.discountType === 'pct';
  const discount = isPct ? Math.round((sellTotal * dval) / 100) : dval;
  const discountLabel = isPct ? `DISCOUNT (${trimNum(dval)}%)` : 'DISCOUNT';
  const net = sellTotal - discount;
  const netProfit = net - costTotal;
  const margin = net > 0 ? (netProfit / net) * 100 : 0;

  const payRows = state.payments.filter((p) => p.desc || num(p.pct));
  let used = 0;
  const payments = payRows.map((p, i) => {
    const amt = i === payRows.length - 1 ? net - used : Math.round((net * num(p.pct)) / 100);
    used += amt;
    return { desc: p.desc, pct: num(p.pct), amount: amt };
  });
  const pctSum = payRows.reduce((s, p) => s + num(p.pct), 0);

  const genRaw = kw * num(sys.genFactor);
  const gen = genRaw >= 100 ? Math.round(genRaw / 10) * 10 : Math.round(genRaw);

  const date = parseISO(state.quote.date);
  const validUntil = new Date(date);
  validUntil.setDate(validUntil.getDate() + num(state.quote.validityDays));

  const typeLabel = sys.type === 'Hybrid' ? 'Hybrid' : 'On-Grid';
  const batIncluded = bat ? itemIncluded(bat, state) : false;
  const batItem = items.find((i) => i.id === 'battery');
  const invItem = items.find((i) => i.id === 'inverter');

  return {
    totalW, autoKW, kw, kwLabel, mounting, structureText, invKind, typeLabel,
    title: `${kwLabel}kW ${typeLabel}`,
    items, costTotal, sellTotal, discount, discountLabel, discountPct: sellTotal ? (discount / sellTotal) * 100 : 0, net, netProfit, profitBeforeDiscount: sellTotal - costTotal,
    margin, perWattSell: totalW ? net / totalW : 0, perWattCost: totalW ? costTotal / totalW : 0,
    payments, pctSum, gen, words: amountInWords(net),
    date, validUntil, dateShort: fmtShort(date), validLong: fmtLong(validUntil),
    batIncluded,
    specRows: [
      ['Solar panels', `${trimNum(panelQty)} x ${(items.find((i) => i.id === 'solar') || {}).brand || ''}, ${trimNum(panelW)}W each`],
      ['Total capacity', `${kwLabel} kW`],
      ['Mounting structure', mounting],
      ['Inverter', invItem && invItem.included ? `${invItem.brand} ${trimNum(invItem.specs.invKW)}kW ${invItem.specs.phase}` : ''],
      ...(batIncluded && batItem
        ? [['Battery', `${batItem.brand} ${batItem.specs.batKWh !== '' ? trimNum(batItem.specs.batKWh) + 'kWh' : ''}`.trim()]]
        : []),
      ['Expected generation', `About ${fmt(gen)} units per month in favorable conditions`],
    ],
  };
}

if (typeof module !== 'undefined') module.exports = { compute, amountInWords, num, fmt, ddmmyy, parseISO, toISO };
