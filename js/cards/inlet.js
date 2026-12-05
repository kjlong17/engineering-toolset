/* Inlet spacing on grade: curb-opening inlets (HEC-22 §4.4 Eq. 4-22, 4-23; spacing per §4.5 and the rational method). */
FST.card({
  id: 'inlet', tab: 'drain',
  title: 'Inlet spacing on grade',
  intro: 'For the allowable spread, gutter geometry and the runoff from the pavement and roadside draining to the gutter, gives the distance to the first inlet, the curb-opening inlet efficiency and carryover, and the spacing of the following inlets (FHWA HEC-22).',
  cites: ['hec22spacing', 'hec22inlet', 'hec22', 'hec22rat'],
  defaults: () => ({ T: 8, SL: 1.0, Sx: 2.0, n: 0.016, Cr: 0.8, i: 6.0, Wd: 40, L: 10, count: 6 }),
  fields(c, s, set) {
    const u = c.ui;
    return [
      u.range({ label: 'Allowable spread (T)', min: 2, max: 20, step: 0.5, value: s.T, unit: 'ft', onChange: (v) => set('T', v), hint: 'From the Gutter spread card for the road class, speed and location.' }),
      u.range({ label: 'Longitudinal (gutter) slope', min: 0.3, max: 10, step: 0.1, value: s.SL, unit: '%', onChange: (v) => set('SL', v) }),
      u.range({ label: 'Pavement cross slope', min: 1, max: 5, step: 0.1, value: s.Sx, unit: '%', onChange: (v) => set('Sx', v) }),
      u.select({ label: "Manning's n (pavement)", value: s.n, onChange: (v) => set('n', +v), options: [{ value: 0.013, label: '0.013 — smooth concrete' }, { value: 0.016, label: '0.016 — asphalt (HEC-22 typical)' }] }),
      u.group('Runoff to the gutter (rational method)',
        u.range({ label: 'Width draining to the gutter (W)', min: 10, max: 200, step: 1, value: s.Wd, unit: 'ft', onChange: (v) => set('Wd', v), hint: 'Pavement from the crown to the curb plus any roadside area draining to the gutter.' }),
        u.range({ label: 'Weighted runoff coefficient (C)', min: 0.2, max: 0.95, step: 0.01, value: s.Cr, unit: '', onChange: (v) => set('Cr', v), hint: 'About 0.9 for pavement alone; lower when grass or lots drain to the gutter.' }),
        u.range({ label: 'Rainfall intensity (i)', min: 0.5, max: 12, step: 0.1, value: s.i, unit: 'in/h', onChange: (v) => set('i', v), hint: 'For the design frequency at the time of concentration (often the 5-minute minimum for pavement).' })),
      u.select({ label: 'Curb-opening length (L)', value: s.L, onChange: (v) => set('L', +v), options: [5, 10, 15, 20, 25, 30].map((x) => ({ value: x, label: `${x} ft` })), hint: 'Undepressed curb opening on a uniform cross slope.' }),
      u.range({ label: 'Inlets to list', min: 2, max: 12, step: 1, value: s.count, unit: '', onChange: (v) => set('count', v) })
    ];
  },
  evaluate(c, s) {
    const { f, ui } = c;
    const R = [];
    const SL = s.SL / 100, Sx = s.Sx / 100;
    const QT = f.gutterCapacity(s.T, s.n, Sx, SL);
    const L1 = f.lengthForFlow(QT, s.Cr, s.i, s.Wd);
    const inl = f.curbInlet(QT, SL, Sx, s.n, s.L);
    const dL = f.lengthForFlow(inl.Qi, s.Cr, s.i, s.Wd); // runoff that restores the gutter flow to QT

    R.push(ui.val('Gutter flow at the allowable spread (QT)', `${ui.fmt(QT, 2)} cfs`, ['hec22'], `Spread ${s.T} ft, SL ${s.SL}%, Sx ${s.Sx}%, n ${s.n}.`));
    R.push(ui.val('Distance from the high point to the first inlet', ui.ft(Math.floor(L1)), ['hec22spacing', 'hec22rat'],
      `L = 43,560·QT / (C·i·W) = 43,560 × ${ui.fmt(QT, 2)} / (${s.Cr} × ${s.i} × ${s.Wd}) = ${ui.fmt(L1, 1)} ft, rounded down.`));
    R.push(ui.val('Curb-opening length for total interception (LT)', ui.ft(inl.LT, 1), ['hec22inlet'],
      `LT = 0.6·Q^0.42·SL^0.3·[1/(n·Sx)]^0.6 at Q = ${ui.fmt(QT, 2)} cfs.`));
    R.push(ui.val(`Efficiency of a ${s.L} ft curb opening (E)`, `${Math.round(inl.E * 100)}%`, ['hec22inlet'],
      inl.E >= 1 ? 'The opening is at least LT long and intercepts all the gutter flow.' : `E = 1 − (1 − L/LT)^1.8 = 1 − (1 − ${s.L}/${ui.fmt(inl.LT, 1)})^1.8.`));
    R.push(ui.val('Intercepted / carryover flow at each inlet', `${ui.fmt(inl.Qi, 2)} / ${ui.fmt(inl.Qb, 2)} cfs`, ['hec22inlet']));
    R.push(ui.val('Spacing of the following inlets', ui.ft(Math.floor(dL)), ['hec22spacing'],
      `Each inlet sees QT = carryover + new runoff, so the spacing returns the intercepted flow: 43,560 × ${ui.fmt(inl.Qi, 2)} / (${s.Cr} × ${s.i} × ${s.Wd}) = ${ui.fmt(dL, 1)} ft, rounded down.`));
    const stations = [];
    let x = Math.floor(L1);
    for (let k = 0; k < s.count; k++) { stations.push(x); x += Math.floor(dL); }
    R.push(ui.val('Inlet locations from the high point', stations.map((v) => `${ui.fmt(v)} ft`).join(' · '), ['hec22spacing']));
    if (inl.E < 0.5) R.push(ui.note(`A ${s.L} ft opening catches only ${Math.round(inl.E * 100)}% here — consider a longer or depressed opening, a grate or combination inlet, or reduce the spread`, ['hec22inlet']));
    R.push(ui.info('Also place inlets upstream of intersections, crosswalks and superelevation transitions where flow would cross the road, at sag points (with flanking inlets on depressed sags), and at the end of the run so no carryover passes the last inlet', ['hec22spacing']));
    R.push(ui.info('Constant intensity is used for every inlet; recompute i for the longer time of concentration at later inlets if needed', ['hec22rat']));

    // ---- Diagram: gutter flow along the run ----
    const W = 640, H = 250, x0 = 50, x1 = 610, yb = 190, yt = 40;
    const span = stations[stations.length - 1] + Math.max(dL * 0.5, 20);
    const X = (d) => x0 + (d / span) * (x1 - x0);
    const Y = (q) => yb - (q / (QT * 1.15)) * (yb - yt);
    const g = ui.svg(W, H, 'Gutter flow along the run with inlet locations',
      `Flow builds from the high point to ${QT.toFixed(2)} cfs at the first inlet, ${Math.floor(L1)} feet away; each inlet intercepts ${Math.round(inl.E * 100)}% and the next is ${Math.floor(dL)} feet on.`);
    g.line(x0, yb, x1, yb, 'edge');
    g.line(x0, Y(QT), x1, Y(QT), 'req');
    g.text(x1, Y(QT) - 6, `QT ${ui.fmt(QT, 2)} cfs (allowable spread)`, 't t-sm', { 'text-anchor': 'end' });
    const pts = [[0, 0]];
    for (const st of stations) { pts.push([st, QT]); pts.push([st, inl.Qb]); }
    pts.push([span, inl.Qb + (QT - inl.Qb) * ((span - stations[stations.length - 1]) / dL)]);
    g.add('path', { d: 'M' + pts.map(([d, q]) => `${X(d).toFixed(1)},${Y(q).toFixed(1)}`).join(' L') + ` L${X(span)},${yb} L${X(0)},${yb} Z`, class: 'water' });
    stations.forEach((st, k) => {
      g.rect(X(st) - 4, yb + 2, 8, 10, 'hazard');
      if (k < 4 || k === stations.length - 1) g.text(X(st), yb + 26, `${ui.fmt(st)}`, 't t-sm', { 'text-anchor': 'middle' });
    });
    g.text(x0, yb + 26, 'High pt', 't t-sm', { 'text-anchor': 'middle' });
    g.dimH(X(0), X(stations[0]), 26, `First inlet ${ui.fmt(stations[0])} ft`);
    if (stations.length > 1) g.dimH(X(stations[0]), X(stations[1]), yb + 46, `Spacing ${ui.fmt(Math.floor(dL))} ft`);
    g.text(x0 - 6, Y(0) + 4, '0', 't t-sm', { 'text-anchor': 'end' });

    return {
      svg: g,
      legend: ui.legend([['water', 'Gutter flow'], ['req', 'Flow at allowable spread'], ['hazard', 'Inlet']]),
      results: R,
      basis: [
        ['Flow at the spread', 'HEC-22 Eq. 4-2: QT = (0.56/n)·Sx^1.67·SL^0.5·T^2.67 for a uniform cross-slope gutter.'],
        ['First inlet', 'HEC-22 §4.5: the drainage length whose rational-method runoff Q = C·i·(L·W/43,560) equals QT.'],
        ['Curb-opening inlet', 'HEC-22 Eq. 4-22: LT = 0.6·Q^0.42·SL^0.3·[1/(n·Sx)]^0.6 (US units); Eq. 4-23: E = 1 − (1 − L/LT)^1.8 for L < LT. Undepressed opening on a uniform cross slope; depressed openings, grates and combination inlets intercept more.'],
        ['Following inlets', 'With the same C, i and W, each inlet receives the carryover plus new runoff up to QT, so the spacing is the length that generates the intercepted flow E·QT.']
      ]
    };
  }
});
