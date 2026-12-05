/*
 * Pure calculation functions. Each cites its source; constants come from FST.criteria.
 * Units: feet, mph, percent grades unless noted.
 */
window.FST = window.FST || {};
FST.f = (function () {
  const C = FST.criteria;
  const ceilTo = (x, step) => Math.ceil(x / step - 1e-9) * step;

  /* AASHTO GB 7th §3.2.2, Eq. 3-2 and 3-3. G = grade in percent (negative = downgrade). */
  function ssd(V, G = 0) {
    const t = C.gb.prt, a = C.gb.decel;
    const brake = (V * V) / (30 * (a / 32.2 + G / 100));
    return 1.47 * V * t + brake;
  }
  /* Design value: computed SSD on level grade, rounded up to the next 5 ft (GB practice). */
  const ssdDesign = (V, G = 0) => ceilTo(ssd(V, G), 5);

  /* GB §3.4.6: K for S < L. Crest uses h1 = 3.5 ft, h2 = 2.0 ft; sag uses headlight 2 ft, 1° beam. */
  const kCrest = (S) => (S * S) / C.gb.kCrestDen;
  const kSag = (S) => (S * S) / (400 + 3.5 * S);
  const kComfort = (V) => (V * V) / 46.5;
  /* GB design K: calculated K shown to one decimal, then rounded up to a whole number. */
  const kDesign = (k) => Math.ceil(Math.round(k * 10) / 10 - 1e-9);

  /* Required curve length for sight distance S, algebraic difference A (%). */
  function lengthRequired(type, S, A) {
    if (A <= 0) return 0;
    if (type === 'crest') {
      const L1 = (A * S * S) / C.gb.kCrestDen;
      if (L1 >= S) return L1;
      return Math.max(0, 2 * S - C.gb.kCrestDen / A);
    }
    const L1 = (A * S * S) / (400 + 3.5 * S);
    if (L1 >= S) return L1;
    return Math.max(0, 2 * S - (400 + 3.5 * S) / A);
  }

  /* Vertical curve geometry. Grades in %, stations in ft. */
  function vcurve(g1, g2, L, pviSta = 1000, pviElev = 100) {
    const A = g2 - g1;
    const pvcSta = pviSta - L / 2, pvtSta = pviSta + L / 2;
    const pvcElev = pviElev - (g1 / 100) * (L / 2);
    const pvtElev = pviElev + (g2 / 100) * (L / 2);
    const elevAt = (x) => pvcElev + (g1 / 100) * x + (A / (200 * L)) * x * x;
    let turning = null;
    if (A !== 0) {
      const x = (-g1 * L) / A;
      if (x > 0 && x < L) turning = { sta: pvcSta + x, elev: elevAt(x), x };
    }
    return { A, absA: Math.abs(A), type: A < 0 ? 'crest' : 'sag', K: Math.abs(A) > 0 ? L / Math.abs(A) : Infinity,
      pvcSta, pvtSta, pvcElev, pvtElev, pviSta, pviElev, elevAt, turning };
  }

  /* GB §3.3, Eq. 3-8: R = V² / 15(e + f). e and f in ft/ft. */
  function fFor(V) {
    const t = C.gb.fLowSpeed;
    const keys = Object.keys(t).map(Number).sort((a, b) => a - b);
    if (V <= keys[0]) return t[keys[0]];
    if (V >= keys[keys.length - 1]) return t[keys[keys.length - 1]];
    for (let i = 0; i < keys.length - 1; i++) {
      if (V >= keys[i] && V <= keys[i + 1]) {
        const r = (V - keys[i]) / (keys[i + 1] - keys[i]);
        return t[keys[i]] + r * (t[keys[i + 1]] - t[keys[i]]);
      }
    }
  }
  const rmin = (V, e) => (V * V) / (15 * (e + fFor(V)));

  /* Simple circular curve elements (GB §3.3; standard route-surveying relations). R in ft, delta in degrees. */
  function hcurve(R, delta) {
    const d = (delta * Math.PI) / 180;
    return { T: R * Math.tan(d / 2), L: R * d, E: R * (1 / Math.cos(d / 2) - 1), M: R * (1 - Math.cos(d / 2)), LC: 2 * R * Math.sin(d / 2) };
  }

  /* GB §3.3.12, Eq. 3-37: horizontal sightline offset (ft). Angle in degrees. */
  function hso(R, S) {
    const arg = (28.65 * S) / R;
    if (arg >= 180) return R; // sight distance longer than half circle — not meaningful
    return R * (1 - Math.cos((arg * Math.PI) / 180));
  }

  /* GB §9.5.3, Eq. 9-1: ISD = 1.47 V tg. */
  function isd(caseId, veh, V, extraLanes = 0, approachGrade = 0) {
    const c = C.gb.isd[caseId];
    let tg = c[veh] + extraLanes * c.perLane[veh];
    // Upgrade on the minor-road approach steeper than 3% adds time (GB §9.5.3 adjustment).
    if (approachGrade > 3 && c.gradePerPct) tg += (approachGrade - 3) * c.gradePerPct;
    return { tg, isd: 1.47 * V * tg, design: ceilTo(1.47 * V * tg, 5) };
  }

  /* Lane transition / merging taper (ft): L = WS²/60 below 45 mph, L = WS at 45 mph and above
     (MUTCD lane reduction transitions; TDOT RDG Ch. 2 Fig. 2-9). */
  const taper = (W, S) => (S < 45 ? (W * S * S) / 60 : W * S);

  /* GB §3.3.8 superelevation runoff, Eq. 3-23 and 3-24.
     w lane width (ft), n1 lanes rotated, eD design superelevation (%), eNC normal cross slope (%).
     bw = [1 + 0.5(n1 − 1)] / n1 adjusts for the number of lanes rotated. Δ = maximum relative gradient (%). */
  function relGradient(V) {
    const t = C.gb.relGradient, keys = Object.keys(t).map(Number).sort((a, b) => a - b);
    const k = keys.find((x) => V <= x) ?? keys[keys.length - 1];
    return t[k];
  }
  function runoff(V, w, n1, eD, eNC = 2) {
    const bw = (1 + 0.5 * (n1 - 1)) / n1;
    const delta = relGradient(V);
    const Lr = (w * n1 * eD * bw) / delta;
    const Lt = eD > 0 ? (eNC / eD) * Lr : 0;
    return { Lr, Lt, bw, delta };
  }
  /* TDOT HSAM Fig. 3-21 bay taper: L = WS/3, between 8:1 and 15:1. */
  function bayTaper(W, S) {
    const raw = (W * S) / 3;
    const min = C.hsam.bayRateMin * W, max = C.hsam.bayRateMax * W;
    return { raw, length: Math.min(Math.max(raw, min), max), min, max };
  }
  /* TDOT HSAM Fig. 3-22 lane drop: X = 750 + d (MUTCD Condition A). */
  function laneDrop(S) {
    const d = C.mutcdCondA[S];
    return d == null ? null : { d, X: C.laneDropBase + d };
  }

  /* TDOT HSAM Table 3-12, rounded up to the next tabulated row and column (conservative). */
  function storageUnsig(leftVol, oppVol) {
    const h = C.hsam;
    const ri = h.storageVols.findIndex((v) => leftVol <= v);
    const ci = h.storageOpp.findIndex((v) => oppVol <= v);
    if (ri < 0 || ci < 0) return null;
    return { length: h.storage[ri][ci], rowVol: h.storageVols[ri], colVol: h.storageOpp[ci] };
  }
  /* GB §9.7.2: signalized storage ≈ 2 × average arrivals per cycle × vehicle length. */
  function storageSig(leftVol, cycle, factor = 2) {
    const perCycle = (leftVol * cycle) / 3600;
    return { perCycle, length: ceilTo(factor * perCycle * C.hsam.vehLength, 25) };
  }
  const decel = (S) => C.hsam.decel[S] ?? null;

  /* HEC-22 uniform gutter (Izzard): Q = (Ku/n) Sx^1.67 SL^0.5 T^2.67 → T. Slopes ft/ft. */
  function spread(Q, n, Sx, SL) {
    if (Q <= 0) return 0;
    return Math.pow((Q * n) / (C.hec22.ku * Math.pow(Sx, 1.67) * Math.sqrt(SL)), 0.375);
  }

  /* HEC-22 uniform gutter capacity at spread T (ft): Q = (Ku/n) Sx^1.67 SL^0.5 T^2.67. Slopes ft/ft.
     T is raised to 8/3 (the 2.67 HEC-22 prints) so this is the exact inverse of spread(), which uses 0.375 = 3/8. */
  const gutterCapacity = (T, n, Sx, SL) => (C.hec22.ku / n) * Math.pow(Sx, 1.67) * Math.sqrt(SL) * Math.pow(T, 8 / 3);

  /* Manning full-flow capacity for a circular pipe. D in inches, S in ft/ft. */
  function pipeFull(Din, S, n) {
    const D = Din / 12, A = (Math.PI * D * D) / 4, R = D / 4;
    const Q = (1.49 / n) * A * Math.pow(R, 2 / 3) * Math.sqrt(S);
    return { Q, V: Q / A, A };
  }
  /* Normal depth ratio y/D in a circular pipe by bisection (Q ≤ ~1.07 Qfull). */
  function pipeDepth(Din, S, n, Q) {
    const D = Din / 12;
    const flow = (y) => {
      const th = 2 * Math.acos(1 - (2 * y) / D);
      const A = ((D * D) / 8) * (th - Math.sin(th));
      const P = (D * th) / 2;
      return { Q: (1.49 / n) * A * Math.pow(A / P, 2 / 3) * Math.sqrt(S), A };
    };
    // Maximum discharge occurs near y/D = 0.938
    const qmax = flow(0.938 * D).Q;
    if (Q > qmax) return { ratio: null, surcharged: true, qmax };
    let lo = 1e-4 * D, hi = 0.938 * D;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (flow(mid).Q < Q) lo = mid; else hi = mid;
    }
    const y = (lo + hi) / 2, f = flow(y);
    return { ratio: y / D, depth: y, V: Q / f.A, surcharged: false, qmax };
  }

  /* Smallest standard pipe size (in) not below minDia whose Manning full-flow capacity carries Q (cfs),
     so the design flow stays below the crown (HEC-22 Ch. 7 open-channel design). Returns null if no listed size works. */
  function pipeSize(Q, S, n, minDia, sizes = C.pipe.sizes) {
    for (const D of sizes) if (D >= minDia && pipeFull(D, S, n).Q >= Q) return D;
    return null;
  }

  /* HEC-22 Table 3-1 design frequency and allowable spread for a class, speed and location. */
  function hec22Design(fc, V, sag, highAdt) {
    const t = C.hec22Design;
    if (fc === 'local') return sag ? t.local.sag : highAdt ? t.local.highAdt : t.local.lowAdt;
    if (sag) return t[fc].sag;
    return V < t.speedBreak ? t[fc].low : t[fc].high;
  }

  /* HEC-22 §4.4: undepressed curb-opening inlet on grade. Length for total interception
     LT = 0.6·Q^0.42·SL^0.3·(1/(n·Sx))^0.6 (Eq. 4-22); efficiency E = 1 − (1 − L/LT)^1.8 (Eq. 4-23). */
  function curbInlet(Q, SL, Sx, n, L) {
    const h = C.hec22;
    const LT = h.kuCurb * Math.pow(Q, 0.42) * Math.pow(SL, 0.3) * Math.pow(1 / (n * Sx), 0.6);
    const E = L >= LT ? 1 : 1 - Math.pow(1 - L / LT, h.curbExp);
    return { LT, E, Qi: E * Q, Qb: (1 - E) * Q };
  }
  /* HEC-22 §4.5: length of pavement (ft) whose runoff Q = C·i·A equals a flow q (cfs), for a drainage width W (ft). */
  const lengthForFlow = (q, Cr, i, W) => (q * C.hec22.sqftPerAcre) / (Cr * i * W);

  /* Clear zone lookup (TDOT S-CZ-1 Table A). slope: 'f6' | 'f4'. */
  function speedBand(V) {
    if (V <= 40) return '40';
    if (V <= 50) return '45-50';
    if (V <= 55) return '55';
    if (V <= 60) return '60';
    return '65-70';
  }
  function clearZone(V, adt, slope) {
    const cz = C.clearZone.table[speedBand(V)][adt][slope];
    if (!cz) return { low: null, high: null, band: speedBand(V), untabulated: true };
    return { low: cz[0], high: cz[1], band: speedBand(V) };
  }
  /* TDOT RDG Figure 2-7: fill height (ft) at which barrier is considered for a slope of 1:H (H:V = H).
     Returns Infinity for 3:1 and flatter (never in the zone). Linear between digitized points. */
  function embankmentHeight(H) {
    const vh = 1 / H, pts = C.embankmentCurve;
    if (vh <= pts[pts.length - 1][1] + 1e-9) return Infinity;
    if (vh >= pts[0][1]) return pts[0][0];
    for (let i = 0; i < pts.length - 1; i++) {
      const [h1, v1] = pts[i], [h2, v2] = pts[i + 1];
      if (vh <= v1 && vh >= v2) return h1 + (h2 - h1) * (v1 - vh) / (v1 - v2);
    }
    return Infinity;
  }
  /* TDOT S-CZ-1 Table B: Kcz for the outside of curves; R rounded down to the next tabulated radius. */
  function kcz(V, R) {
    if (!R || R > 2950) return 1.0;
    const k = C.kcz;
    const si = k.speeds.findIndex((s) => V <= s);
    const col = si < 0 ? k.speeds.length - 1 : si;
    let row = k.rows[k.rows.length - 1];
    for (const r of k.rows) { if (R >= r[0]) { row = r; break; } }
    const val = row[1][col];
    return val == null ? 1.5 : val;
  }
  /* TDOT S-PL-1 Table B runout length. adtIdx: 0..3. Speed rounded up to the next tabulated row. */
  function runout(V, adtIdx) {
    const rows = C.runout.rows;
    const speeds = Object.keys(rows).map(Number).sort((a, b) => a - b);
    const s = speeds.find((x) => V <= x) ?? speeds[speeds.length - 1];
    return { LR: rows[s][adtIdx], speed: s };
  }
  /* TDOT S-PL-1 / AASHTO RDG §5.6.4 parallel barrier: LON = (LA − L2) / (LA / LR). */
  function lon(LA, L2, LR) {
    if (LA <= L2) return 0;
    return (LA - L2) / (LA / LR);
  }

  return { ssd, ssdDesign, kCrest, kSag, kComfort, kDesign, lengthRequired, vcurve, fFor, rmin, hcurve, hso, isd,
    taper, relGradient, runoff, hec22Design, curbInlet, lengthForFlow, bayTaper, laneDrop, storageUnsig, storageSig, decel, spread, gutterCapacity, pipeFull, pipeDepth, pipeSize,
    speedBand, clearZone, embankmentHeight, kcz, runout, lon, ceilTo };
})();
