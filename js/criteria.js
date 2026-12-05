/*
 * Criteria registry — every design value the tools use lives here, with its source.
 * UI and formula code must not hard-code design values; read them from FST.criteria.
 *
 * Sources: AASHTO Green Book (7th ed., 2018) design equations and constants; FHWA HEC-22 and
 * the MUTCD (11th ed.); TDOT Roadway Design Guidelines Ch. 2, Highway System Access Manual
 * Vol. 3 and Standard Drawings S-CZ-1 / S-PL-1. Values with `verify: true` were read from TDOT
 * drawings via text extraction and must be checked against the drawing sheets (see About tab).
 */
window.FST = window.FST || {};

FST.sources = {
  gb: {
    short: 'AASHTO GB 7th',
    name: 'AASHTO, A Policy on Geometric Design of Highways and Streets ("Green Book")',
    edition: '7th edition, 2018',
    url: 'https://store.transportation.org/',
    note: 'Copyrighted. This tool computes values from the published design equations and constants and cites the section; AASHTO tables are not reproduced.'
  },
  rdg: {
    short: 'AASHTO RDG',
    name: 'AASHTO Roadside Design Guide',
    edition: '4th edition, 2011',
    url: 'https://store.transportation.org/',
    note: 'Copyrighted. Values shown are as adapted and published by TDOT.'
  },
  mutcd: {
    short: 'MUTCD 11th',
    name: 'FHWA Manual on Uniform Traffic Control Devices',
    edition: '11th edition, December 2023',
    url: 'https://mutcd.fhwa.dot.gov/'
  },
  hec22: {
    short: 'FHWA HEC-22',
    name: 'FHWA Hydraulic Engineering Circular No. 22, Urban Drainage Design Manual (FHWA-NHI-10-009)',
    edition: '3rd edition, 2009 (revised 2013)',
    url: 'https://www.fhwa.dot.gov/engineering/hydraulics/library_listing.cfm'
  },
  hsam: {
    short: 'TDOT HSAM Vol. 3',
    name: 'TDOT Highway System Access Manual, Volume 3: Geometric Design Criteria',
    edition: 'April 2026',
    url: 'https://www.tn.gov/content/dam/tn/tdot/traffic-engineering/TDOT%20HSAM%20Vol%203%20Design%20Criteria%20042026%20PDF.pdf'
  },
  tdotRdg: {
    short: 'TDOT RDG Ch. 2',
    name: 'TDOT Roadway Design Guidelines, Chapter 2 — Geometric Design Criteria',
    edition: 'Rev. 07/31/2026',
    url: 'https://www.tn.gov/tdot/state-engineering-technical-training/production-support/design-standards/design-guidelines2.html'
  },
  scz1: {
    short: 'TDOT S-CZ-1',
    name: 'TDOT Standard Drawing S-CZ-1, Clear Zone Criteria (adapted from AASHTO RDG 2011 Tables 3.1 and 3.2)',
    edition: 'Rev. 06-28-2019',
    url: 'https://www.tn.gov/content/dam/tn/tdot/engineering-production-support/documents/standard-drawings/roadway-standard-drawings/current/safety-design-and-fences/clear-zone-and-safety-plans/SCZ1.pdf'
  },
  spl1: {
    short: 'TDOT S-PL-1',
    name: 'TDOT Standard Drawing S-PL-1, Safety Plan — Length of Need for Barrier',
    edition: 'Rev. 03-01-2023',
    url: 'https://www.tn.gov/content/dam/tn/tdot/engineering-production-support/documents/standard-drawings/roadway-standard-drawings/current/safety-design-and-fences/clear-zone-and-safety-plans/SPL1.pdf'
  }
};

/* Project context: setting and functional class set the default design speed and the
   TDOT / HEC-22 criteria that depend on class. Default speeds are starting points only. */
FST.context = {
  settings: [{ id: 'urban', label: 'Urban' }, { id: 'rural', label: 'Rural' }],
  classes: [{ id: 'arterial', label: 'Arterial' }, { id: 'collector', label: 'Collector' }, { id: 'local', label: 'Local road or street' }],
  defaultSpeed: { urban: { arterial: 45, collector: 35, local: 25 }, rural: { arterial: 60, collector: 50, local: 40 } },
  speeds: [15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70]
};

FST.criteria = {
  /* TDOT RDG Ch. 2 §2-101.01: maximum desired superelevation rate; spirals recommended at ≥ 50 mph with e ≥ 3%. */
  emax: { urban: 0.04, rural: 0.08 },
  spiral: { speed: 50, e: 0.03 },

  /* FHWA HEC-22 Table 3-1: suggested minimum design frequency (years) and allowable spread.
     spread: 'half' = ½ driving lane, 'shoulder' = shoulder, 'shoulder3' = shoulder + 3 ft. */
  hec22Design: {
    arterial:  { low: { years: 10, spread: 'shoulder3' }, high: { years: 10, spread: 'shoulder' }, sag: { years: 50, spread: 'shoulder3' } },
    collector: { low: { years: 10, spread: 'half' },      high: { years: 10, spread: 'shoulder' }, sag: { years: 10, spread: 'half' } },
    local:     { lowAdt: { years: 5, spread: 'half' },    highAdt: { years: 10, spread: 'half' },  sag: { years: 10, spread: 'half' } },
    speedBreak: 45
  },

  /* Storm drain pipe: standard RCP diameters (ASTM C76), Manning n for concrete pipe (HEC-22),
     minimum full-flow velocity for self-cleansing (HEC-22). Minimum diameter is an agency choice. */
  pipe: { manningN: 0.013, minVelocity: 3.0, defaultMinDia: 15,
    sizes: [12, 15, 18, 21, 24, 27, 30, 36, 42, 48, 54, 60, 66, 72] },

  /* AASHTO Green Book 7th ed. design constants (equations cited, tables not reproduced) */
  gb: {
    prt: 2.5, decel: 11.2,                 // §3.2.2 SSD
    h1: 3.5, h2: 2.0, headlight: 2.0, beam: 1.0, // §3.4.6 vertical curves
    kCrestDen: 2158,                         // 200(√h1+√h2)²
    // §3.3.6 maximum side friction f for design (high-speed / Method 5 values); used at all speeds,
    // which is conservative for low-speed urban streets where AASHTO allows higher f.
    fLowSpeed: { 15: 0.32, 20: 0.27, 25: 0.23, 30: 0.20, 35: 0.18, 40: 0.16, 45: 0.15, 50: 0.14, 55: 0.13, 60: 0.12, 65: 0.11, 70: 0.10 },
    ncSlope: -0.02,
    // §9.5.3 intersection sight distance time gaps (s), by case and design vehicle
    isd: {
      B1: { P: 7.5, SU: 9.5, WB: 11.5, perLane: { P: 0.5, SU: 0.7, WB: 0.7 }, gradePerPct: 0.2, label: 'Case B1 — Left turn from stop' },
      B2: { P: 6.5, SU: 8.5, WB: 10.5, perLane: { P: 0, SU: 0, WB: 0 }, gradePerPct: 0.1, label: 'Case B2 — Right turn from stop' },
      B3: { P: 6.5, SU: 8.5, WB: 10.5, perLane: { P: 0.5, SU: 0.7, WB: 0.7 }, gradePerPct: 0.1, label: 'Case B3 — Crossing from stop' },
      F:  { P: 5.5, SU: 6.5, WB: 7.5, perLane: { P: 0.5, SU: 0.7, WB: 0.7 }, gradePerPct: 0, label: 'Case F — Left turn from major road' }
    },
    isdDecisionPoint: 14.5, isdDecisionPointDesirable: 18,
    isdEye: 3.5, isdObject: 3.5,           // §9.5.3 driver eye and object heights (ft)
    // §3.3.8 maximum relative gradient Δ (%) for superelevation runoff, by design speed (equivalent slopes 1:128 to 1:286)
    relGradient: { 15: 0.78, 20: 0.74, 25: 0.70, 30: 0.66, 35: 0.62, 40: 0.58, 45: 0.54, 50: 0.50, 55: 0.47, 60: 0.45, 65: 0.43, 70: 0.40 },
    runoffOnTangent: [0.6, 0.8],           // §3.3.8: 60–80% of runoff on the tangent for a simple curve
    compoundRatio: 1.5                      // §3.3: flatter radius ≤ 1.5 × sharper radius
  },

  /* TDOT HSAM Vol. 3 (April 2026) turn lanes */
  hsam: {
    decel: { 20: 70, 25: 105, 30: 150, 35: 205, 40: 265, 45: 340, 50: 415, 55: 505, 60: 600, 65: 700, 70: 815 },
    storageVols: [40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300],
    storageOpp: [200, 400, 600, 800, 1000],
    storage: [
      [50, 50, 50, 50, 50], [50, 50, 50, 50, 50], [50, 50, 50, 50, 75], [50, 50, 50, 75, 75],
      [50, 50, 75, 75, 100], [50, 50, 75, 100, 125], [50, 75, 75, 100, 150], [50, 75, 75, 125, 150],
      [50, 75, 100, 125, 200], [75, 75, 100, 150, 225], [75, 75, 125, 150, 275], [75, 100, 125, 175, 325],
      [75, 100, 125, 200, 400], [75, 100, 150, 225, 525]
    ],
    minStorageUrban: 50, minStorageRural: 100,
    sigLeftConsider: 100, sigDualLeft: 300, sigRight: 300, sigRightThruPerLane: 300, unsigRightLowSpeed: 300,
    bayRateMin: 8, bayRateMax: 15, vehLength: 25
  },
  /* MUTCD 11th ed. Table 2C-3 Condition A advance placement (ft), used for lane drop d */
  mutcdCondA: { 20: 225, 25: 325, 30: 460, 35: 565, 40: 670, 45: 775, 50: 885, 55: 990, 60: 1100, 65: 1200, 70: 1250 },
  laneDropBase: 750,

  /* TDOT S-CZ-1 Table A clear zone (ft) [low, high], as reproduced in TDOT RDG Ch. 2 Figure 2-5 (Rev. 07/31/26), checked cell by cell.
     5:1–4:1 foreslopes at 60 mph and above carry circled note 9 instead of a distance in both S-CZ-1 and Figure 2-5: null here. */
  clearZone: {
    verify: false,
    speeds: ['40', '45-50', '55', '60', '65-70'],
    adt: ['<750', '750-1500', '1500-6000', '>6000'],
    // foreslope columns: 'f6' (6:1 or flatter), 'f4' (5:1 to 4:1); 3:1 is non-recoverable
    table: {
      '40':    { '<750': { f6: [7, 10], f4: [7, 10] },   '750-1500': { f6: [10, 12], f4: [12, 14] }, '1500-6000': { f6: [12, 14], f4: [14, 16] }, '>6000': { f6: [14, 16], f4: [16, 18] } },
      '45-50': { '<750': { f6: [10, 12], f4: [12, 14] }, '750-1500': { f6: [14, 16], f4: [16, 20] }, '1500-6000': { f6: [16, 18], f4: [20, 26] }, '>6000': { f6: [20, 22], f4: [24, 28] } },
      '55':    { '<750': { f6: [12, 14], f4: [14, 18] }, '750-1500': { f6: [16, 18], f4: [20, 24] }, '1500-6000': { f6: [20, 22], f4: [24, 30] }, '>6000': { f6: [22, 24], f4: [26, 32] } },
      '60':    { '<750': { f6: [16, 18], f4: null },     '750-1500': { f6: [20, 24], f4: null },     '1500-6000': { f6: [26, 30], f4: null },     '>6000': { f6: [30, 32], f4: null } },
      '65-70': { '<750': { f6: [18, 20], f4: null },     '750-1500': { f6: [24, 26], f4: null },     '1500-6000': { f6: [28, 32], f4: null },     '>6000': { f6: [30, 34], f4: null } }
    },
    lowSpeedOffsetMin: 4, lowSpeedOffsetEnhanced: 6
  },
  /* TDOT S-CZ-1 Table B curve correction Kcz — verify against drawing graphic */
  kcz: {
    verify: true,
    speeds: [40, 45, 50, 55, 60, 65, 70],
    rows: [
      [2950, [1.1, 1.1, 1.1, 1.2, 1.2, 1.2, 1.3]], [2300, [1.1, 1.1, 1.2, 1.2, 1.2, 1.3, 1.3]],
      [1970, [1.1, 1.2, 1.2, 1.2, 1.3, 1.3, 1.4]], [1640, [1.1, 1.2, 1.2, 1.2, 1.3, 1.4, 1.5]],
      [1475, [1.2, 1.2, 1.2, 1.3, 1.3, 1.4, 1.5]], [1315, [1.2, 1.2, 1.2, 1.3, 1.3, 1.4, null]],
      [1150, [1.2, 1.2, 1.3, 1.3, 1.4, 1.5, null]], [985, [1.2, 1.2, 1.3, 1.4, 1.5, null, null]],
      [820, [1.2, 1.3, 1.4, 1.5, null, null, null]], [660, [1.3, 1.4, 1.5, null, null, null, null]],
      [495, [1.4, 1.5, null, null, null, null, null]], [330, [1.5, null, null, null, null, null, null]]
    ]
  },
  /* TDOT S-PL-1 Table B runout length LR (ft) by ADT [>10000, 5000-10000, 1000-5000, <1000] */
  runout: {
    verifyRows: [20, 25, 35],
    adt: ['>10000', '5000-10000', '1000-5000', '<1000'],
    rows: { 70: [360, 330, 290, 250], 65: [330, 290, 250, 225], 60: [300, 250, 210, 200], 55: [265, 220, 185, 175],
      50: [230, 190, 160, 150], 45: [195, 160, 135, 125], 40: [160, 130, 110, 100], 35: [135, 110, 95, 85],
      30: [110, 90, 80, 70], 25: [85, 70, 60, 50], 20: [60, 50, 35, 25] }
  },
  lonMinSpeed: 30,
  barrierLowSpeedPosted: 35,             // TDOT RDG §2-302.05
  criticalFillExemption: { length: 100, drop: 10 },  // TDOT RDG §2-302.05
  /* TDOT RDG Ch. 2 Figure 2-7, Comparative Barrier Consideration for Embankments: boundary of the
     "barrier considered" zone as [fill height ft, slope V/H], read from the figure at 2-ft/0.01 resolution.
     Flat at 3:1 (V/H 0.333) from about 17 ft up. Approximate: check borderline cases on the figure. */
  embankmentCurve: [[3.0, 0.70], [4.2, 0.60], [6.2, 0.505], [8.2, 0.423], [10.9, 0.368], [13.5, 0.341], [17.3, 0.334]],

  /* HEC-22: gutter flow Ku (US), curb-opening length for total interception Ku (US), Eq. 4-2 and 4-22 */
  hec22: { ku: 0.56, nPavement: 0.016, kuCurb: 0.6, curbExp: 1.8, sqftPerAcre: 43560 }
};

/* Citation keys used by result rows and chips. */
FST.cites = {
  gbSsd: ['gb', '§3.2.2'], gbVc: ['gb', '§3.4.6'], gbHc: ['gb', '§3.3'], gbSe: ['gb', '§3.3.8'], gbHso: ['gb', '§3.3.12'],
  gbIsd: ['gb', '§9.5.3'], gbTurn: ['gb', '§9.7.2'],
  hsamTurn: ['hsam', 'Turning Lanes'], hsam311: ['hsam', 'Table 3-11'], hsam312: ['hsam', 'Table 3-12'],
  hsamTaper: ['hsam', 'Fig. 3-21'], hsamDrop: ['hsam', 'Fig. 3-22'],
  mutcdDrop: ['mutcd', 'Table 2C-3'], mutcdTaper: ['mutcd', 'lane reduction transitions (L = WS, WS²/60)'],
  rdg10101: ['tdotRdg', '§2-101.01'], rdg10103: ['tdotRdg', '§2-101.03'], rdg601: ['tdotRdg', '§2-601, Table 2-4'],
  rdg602: ['tdotRdg', '§2-602, Fig. 2-9'],
  rdg302: ['tdotRdg', '§2-302'], rdg30202: ['tdotRdg', '§2-302.02, Fig. 2-7'], rdg30203: ['tdotRdg', '§2-302.03'],
  rdg30205: ['tdotRdg', '§2-302.05'], rdg30206: ['tdotRdg', '§2-302.06'], rdg30207: ['tdotRdg', '§2-302.07, §2-303'],
  rdg20003: ['tdotRdg', '§2-200.03'], rdg20004: ['tdotRdg', '§2-200.04, Fig. 2-5'],
  scz1: ['scz1', 'Tables A–B'], spl1: ['spl1', 'Tables A–B'],
  hec22: ['hec22', '§4.3 gutter flow'], hec22t31: ['hec22', 'Table 3-1'], hec22rat: ['hec22', '§3.2 rational method'],
  hec22inlet: ['hec22', '§4.4 inlets on grade'], hec22spacing: ['hec22', '§4.5 inlet locations'], hec22m: ['hec22', 'Ch. 7 storm drains (Manning)']
};
