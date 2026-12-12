/* Default values. Taken from "for Quotation Making reference.xlsx" and the sample quotation PDF.
   All values can be changed in the app. Presets keep changed values. */

const DEFAULT_SETTINGS = {
  company: 'Oxcorp Solar',
  whatsapp: '0347-2556048',
  tagline: 'Engineered for trust. Powered by the sun.',
  coverSubtitle: 'A solar power solution tailored to your roof capacity and energy needs.',
  preparedByList: ['Ammad Bin Khalid'],
  brands: {
    solar: ['Jinko', 'Longi', 'Aiko', 'Canadian'],
    inverter: ['Inverex', 'Solis', 'Goodwe', 'Growatt', 'Coretech', 'Solax', 'Itel'],
    battery: ['Dyness', 'Soluna', 'Sunwoda', 'Pylontech', 'Inverex', 'Itel'],
  },
  mountings: ['Elevated', 'Ground Mounted', 'Rail Mounted'],
  /* Saved price list (shared). Select an entry in the Inverter / Battery row to fill brand, size, rates, warranty. */
  catalog: {
    inverter: [
      { name: 'Goodwe 12kW Single Phase', brand: 'Goodwe', invKW: 12, phase: 'Single Phase', invKind: '', cost: 540000, sell: 545000,
        warranty: '5 Year Replacement Warranty as per company' },
    ],
    battery: [
      { name: 'Dyness', brand: 'Dyness', batKWh: '', cost: 230000, sell: 235000,
        warranty: '5 Year Replacement Warranty as per company' },
    ],
  },
  structureTexts: {
    'Elevated':
      'Special Elevated girder fabricated structure pole 4” dia in 2mm (14 gauge), girder base 4”x2.5” jsi, base plate 10”x10” in 6mm, supports 1”x2” (16 gauge) gi nut bolt for solar plate, ss t-z section for plate clamp, with walkway & ladder complete structure coat with red oxide & epoxy color',
    'Ground Mounted':
      'Ground mounted GI based L2 pre-fabricated and lightweight stands having ten (10) years of warranty with aluminum clamps resistant to rust and corrosion. Fitted on envicrete blocks with rawal bolts. Blocks epoxied to the ground with special sticking adhesive',
    'Rail Mounted': '', // empty = type the description in each quote
  },
};

const DEFAULT_NOTES = [
  'Validity of the quote is up to {validity} days.',
  'The quotation is designed with the supposed length of DC Cable to be not more than 60m.',
  'The quotation is designed with the assumption that the panel room is within 10m of inverter.',
  'Selectors and distribution box is already installed by the client.',
  'All the Inverters and AC DC Combiner Boxes will be installed in the Room that is situated as directed by the POC. Client will designate the exact location/wall for the mounting of the above-mentioned electrical items.',
  'DC/AC ratio is considered between 1.0 - 1.30.',
  'AC Cable length from Combiner to Customer’s LT Panel is taken as 20 meters. Any additional lengths (if required) will be charged additionally to the client.',
  'Cable Tray will be used for laying the AC cables.',
  'It is assumed that termination bus bar present in LT room is capable to withstand the solar termination main breaker current. Client will have to provide a provision for it or extend the bus bar capacity for solar or any modification in existing LT panel/cable, if required.',
  'Measurements taken from Google Earth and actual measurements on site can vary. Any such variation during detailed designing will be charged as per actual.',
  'Shortest possible cable route is assumed till termination point. Any addition in the lengths will be charged as per actual.',
  'Detailed understanding of plant, protection coordination and grid operation will be carried out after order placement, if required. Any findings which lead to addition of scope of system design will be charged accordingly.',
  'Termination Point is considered under the roof in the respective Building. Client will provide space for termination of Power cable from Inverter to Customer’s LT Panel. Any modification in existing panel will be in client’s scope.',
  'Additional bus bar (Breaker Cu Links) for terminating solar power with existing breaker (if required) will be in client’s scope.',
  'System on different buildings will be terminated in the main Building’s DB.',
  'Safe access to the roof will be provided by client.',
  'Walkways and Safety guardrails will be in the client’s scope of work.',
  'K.E meter installation is approx 3.5 Months',
  'Any matter related to looping in the K-Electric meter shall be borne by owner.',
  'Zero export device is not included in this quotation',
  'Lightning arrestor boring is separate not included in this quote.',
  'No GST/SST',
  'Net Metering Paid order will be charged separately as per NEPRA PKR 1/Watt Above 25kw',
  'Bidirectional Meter charges of K.E (60000-70000) Approx site condition',
].join('\n');

/* Item fields:
   id, label (component name), include, mode ('perWatt' = rate × total panel watts | 'fixed' = rate × qty),
   qty, unit, cost, sell (rate), display ('price' | 'included' | 'free'), includedText,
   brandKey (brand list in settings) + brand, tpl (auto description), desc (null = auto, else custom text),
   warranty, specs (inverter / battery values) */
const DEFAULT_ITEMS = [
  { id: 'solar', label: 'Solar', include: true, mode: 'perWatt', qty: 16, unit: 'nos', cost: 37.8, sell: 39,
    display: 'price', brandKey: 'solar', brand: 'Jinko',
    tpl: '{brand} {panelW}W Mono-perc bi-facial A Grade Solar Panels', desc: null, warranty: '20 years warranty' },
  { id: 'inverter', label: 'Inverter', include: true, mode: 'fixed', qty: 1, unit: 'nos', cost: 540000, sell: 545000,
    display: 'price', brandKey: 'inverter', brand: 'Goodwe',
    tpl: '{brand} {invKW}KW {phase} {invKind} Solar Inverter', desc: null,
    warranty: '5 Year Replacement Warranty as per company',
    specs: { invKW: 12, phase: 'Single Phase', invKind: '' } },
  { id: 'battery', label: 'Battery', include: true, mode: 'fixed', qty: 1, unit: 'nos', cost: 230000, sell: 235000,
    display: 'price', brandKey: 'battery', brand: 'Dyness',
    tpl: '{brand} {batKWh}kWh Li-ion Battery', desc: null,
    warranty: '5 Year Replacement Warranty as per company', specs: { batKWh: '' } },
  { id: 'structure', label: 'Structure', include: true, mode: 'perWatt', qty: 1, unit: 'job', cost: 21, sell: 23,
    display: 'price', tpl: '{structure}', desc: null, warranty: '' },
  { id: 'wiring', label: 'Wiring', include: true, mode: 'perWatt', qty: 1, unit: 'job', cost: 12, sell: 14,
    display: 'price',
    tpl: 'DC PAKISTAN/FAST cables 4mm /6mm, Ac Pakistan cable 4 Core, Ac SPD Schneider, DC SPD Schneider, AC 4 Pole Chint DC 2 Pole Chint Breaker',
    desc: null, warranty: '' },
  { id: 'accessories', label: 'Accessories', include: true, mode: 'fixed', qty: 1, unit: 'job', cost: 0, sell: 0,
    display: 'included', includedText: 'Included in Wiring',
    tpl: 'Distribution Box PVC Junoon/Reliable, Nut bolts, Jehad/Orient Duct, Flexible pipes, Pak Arab PVC pipe, Mid-point End point clips, cable ties, tapes, etc.',
    desc: null, warranty: '' },
  { id: 'fire', label: 'Fire and Safety', include: true, mode: 'fixed', qty: 1, unit: 'nos', cost: 0, sell: 0,
    display: 'free', tpl: '2 Fire Balls, Fire extinguisher spray, Installation', desc: null, warranty: '' },
  { id: 'installation', label: 'Installation', include: true, mode: 'perWatt', qty: 1, unit: 'job', cost: 2.5, sell: 5,
    display: 'price', tpl: 'Installation, Commissioning, Transportation, loading and unloading', desc: null, warranty: '' },
  { id: 'earthing', label: 'DC Earthing', include: true, mode: 'fixed', qty: 1, unit: 'nos', cost: 25000, sell: 30000,
    display: 'price',
    tpl: 'High Tensile Strength Copper rod, Electrical enhancement material 12mm Grounding copper cable, Insulators with earthing box (less than 5 ohms)',
    desc: null, warranty: '' },
];

const DEFAULT_PRESET = {
  system: { type: 'Hybrid', mounting: 'Elevated', panelW: 645, panelQty: 26, sizeOverride: '', genFactor: 80 },
  items: DEFAULT_ITEMS,
  discount: 0,
  discountType: 'amount', // 'amount' (Rs) or 'pct' (% of sell total)
  payments: [
    { desc: 'Signing of Contract', pct: 80 },
    { desc: '1 day after Installation and Commissioning', pct: 20 },
  ],
  notes: DEFAULT_NOTES,
};

const SALUTATIONS = ['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Engr.', 'M/s', ''];
const SYSTEM_TYPES = ['Hybrid', 'On-Grid'];
const PHASES = ['Single Phase', 'Three Phase'];
const INV_KINDS = ['Hybrid', 'On-Grid', 'Off-Grid'];
const UNITS = ['nos', 'job', 'set', 'm', 'lot'];
