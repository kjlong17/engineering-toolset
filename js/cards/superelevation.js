/* Superelevation runoff and tangent runout (AASHTO GB §3.3.8, Eq. 3-23 and 3-24; TDOT RDG §2-101.01). */
FST.card({
  id: 'superelevation', tab: 'align',
  title: 'Superelevation runoff',
  intro: 'For a design speed, superelevation rate and the lanes rotated, gives the AASHTO superelevation runoff and tangent runout lengths, where the transition starts and ends relative to the PC, and the minimum tangent between reverse curves.',
  cites: ['gbSe', 'rdg10101'],
  defaults: (c) => ({ V: c.cls.designSpeed, e: Math.round(c.cls.emax * 100), w: 12, n1: 1, eNC: 2, p: 67 }),
  fields(c, s, set) {
    const u = c.ui, emax = Math.round(c.cls.emax * 100);
    if (s.e > emax) s.e = emax;
    const eOpts = [];
    for (let e = 2; e <= emax; e += 1) eOpts.push({ value: e, label: `${e}%` });
    return [
      u.range({ label: 'Design speed', min: 15, max: 70, step: 5, value: s.V, unit: 'mph', onChange: (v) => set('V', v) }),
      u.select({ label: 'Design superelevation rate (eD)', options: eOpts, value: s.e, onChange: (v) => set('e', +v),
        hint: `Up to the TDOT maximum for ${c.cls.setting} projects, ${emax}% (RDG §2-101.01). For the rate at a given radius, use the GB §3.3 tables or TDOT RD18-SE drawings.` }),
      u.range({ label: 'Normal cross slope (eNC)', min: 1, max: 3, step: 0.5, value: s.eNC, unit: '%', onChange: (v) => set('eNC', v) }),
      u.range({ label: 'Lane width (w)', min: 10, max: 12, step: 0.5, value: s.w, unit: 'ft', onChange: (v) => set('w', v) }),
      u.segmented({ label: 'Lanes rotated (n1)', value: s.n1, onChange: (v) => set('n1', +v), options: [
        { value: 1, label: '1' }, { value: 1.5, label: '1.5' }, { value: 2, label: '2' }, { value: 2.5, label: '2.5' }, { value: 3, label: '3' }],
        hint: 'Lanes between the axis of rotation and the edge being rotated. A two-lane road rotated about the centerline is 1; a four-lane undivided road is 2.' }),
      u.range({ label: 'Portion of runoff on the tangent', min: 60, max: 80, step: 1, value: s.p, unit: '%', onChange: (v) => set('p', v), hint: 'AASHTO: 60–80% for a simple curve without a spiral; two-thirds is common. Use the agency\'s split where it has one.' })
    ];
  },
  evaluate(c, s) {
    const { f, ui, C } = c;
    const R = [];
    const r = f.runoff(s.V, s.w, s.n1, s.e, s.eNC);
    const Lr = Math.ceil(r.Lr - 1e-9), Lt = Math.ceil(r.Lt - 1e-9);
    const p = s.p / 100;
    const onTan = Math.round(p * Lr), onCurve = Lr - onTan;

    R.push(ui.val('Superelevation runoff (Lr)', ui.ft(Lr), ['gbSe'],
      `Lr = (w·n1)·eD·bw / Δ = (${s.w} × ${s.n1}) × ${s.e} × ${r.bw.toFixed(2)} / ${r.delta} = ${ui.fmt(r.Lr, 1)} ft.`));
    R.push(ui.val('Tangent runout (Lt)', ui.ft(Lt), ['gbSe'], `Lt = (eNC / eD)·Lr = (${s.eNC} / ${s.e}) × ${ui.fmt(r.Lr, 1)} = ${ui.fmt(r.Lt, 1)} ft.`));
    R.push(ui.val('Total transition, normal crown to full superelevation', ui.ft(Lt + Lr), ['gbSe']));
    R.push(ui.val('Maximum relative gradient (Δ)', `${r.delta}% (1:${Math.round(100 / r.delta)})`, ['gbSe'], `Edge of pavement relative to the axis of rotation at ${s.V} mph.`));
    R.push(ui.val('Adjustment for lanes rotated (bw)', r.bw.toFixed(2), ['gbSe'], 'bw = [1 + 0.5(n1 − 1)] / n1.'));
    R.push(ui.val('Runoff on the tangent / on the curve', `${ui.ft(onTan)} / ${ui.ft(onCurve)}`, ['gbSe'],
      `Start of tangent runout ${ui.ft(Lt + onTan)} before the PC; normal crown removed (level outside lane) ${ui.ft(onTan)} before the PC; full superelevation ${ui.ft(onCurve)} past the PC.`));
    R.push(ui.val('Minimum tangent between reverse curves (both at this rate)', ui.ft(2 * onTan), ['gbSe'],
      'The tangent portions of both runoffs, with no normal-crown section between. Where the tangent is shorter, the runoff of one curve must start on the other curve.'));
    if (s.V >= C.spiral.speed && s.e >= C.spiral.e * 100) R.push(ui.info(`TDOT recommends spiral curves at ${C.spiral.speed} mph and above with ${Math.round(C.spiral.e * 100)}% superelevation or more; the runoff then runs along the spiral`, ['rdg10101']));
    R.push(ui.info('TDOT projects: use the RD18-SE superelevation details and RD18-LR minimum runoff lengths, and show a superelevation diagram on the profile sheet', ['rdg10101']));

    // ---- Diagram: superelevation diagram (cross slope of each edge, rotation about the centerline) ----
    const W = 640, H = 260, x0 = 60, x1 = 610, yMid = 130;
    const half = s.w * s.n1;
    const total = Lt + Lr, span = total + Math.max(onCurve, 40) + 40;
    const X = (d) => x0 + (d / span) * (x1 - x0);
    const scale = 90 / Math.max(s.e, s.eNC); // px per percent
    const Y = (pct) => yMid - pct * scale;
    const outside = [[0, -s.eNC], [Lt, 0], [Lt + Lr, s.e], [span, s.e]];
    const tEq = Lt + (s.eNC / s.e) * Lr; // outside edge reaches +eNC
    const inside = [[0, -s.eNC], [Math.min(tEq, Lt + Lr), -s.eNC], [Lt + Lr, -s.e], [span, -s.e]];
    const g = ui.svg(W, H, 'Superelevation diagram',
      `Tangent runout ${Lt} feet and runoff ${Lr} feet. The outside edge rises from −${s.eNC}% to +${s.e}%; the inside edge holds −${s.eNC}% until the section is planar, then rotates to −${s.e}%. The PC is ${onTan} feet into the runoff.`);
    g.line(x0, yMid, x1, yMid, 'dim');
    g.text(x0 - 6, yMid + 4, '0%', 't t-sm', { 'text-anchor': 'end' });
    g.path('M' + outside.map(([d, e]) => `${X(d).toFixed(1)},${Y(e).toFixed(1)}`).join(' L'), 'ok');
    g.path('M' + inside.map(([d, e]) => `${X(d).toFixed(1)},${Y(e).toFixed(1)}`).join(' L'), 'bad');
    g.text(X(span) - 4, Y(s.e) - 6, `Outside edge +${s.e}%`, 't t-sm', { 'text-anchor': 'end' });
    g.text(X(span) - 4, Y(-s.e) + 14, `Inside edge −${s.e}%`, 't t-sm', { 'text-anchor': 'end' });
    for (const [d, lab] of [[0, 'Start'], [Lt, 'Level'], [Lt + onTan, 'PC'], [Lt + Lr, 'Full e']]) {
      g.line(X(d), 28, X(d), H - 44, 'sight');
      g.text(X(d), 22, lab, 't t-sm t-b', { 'text-anchor': 'middle' });
    }
    g.dimH(X(0), X(Lt), H - 30, `Lt ${Lt} ft`);
    g.dimH(X(Lt), X(Lt + Lr), H - 30, `Lr ${Lr} ft`);
    g.text(x0, H - 6, `Rotation about the centerline · ${s.n1} lane${s.n1 === 1 ? '' : 's'} rotated (${half} ft)`, 't t-sm');

    return {
      svg: g,
      legend: ui.legend([['ok', 'Outside edge'], ['bad', 'Inside edge'], ['sight', 'Key points']]),
      results: R,
      basis: [
        ['Runoff', 'AASHTO GB Eq. 3-23: Lr = (w·n1)·eD·bw / Δ, with w the lane width, n1 the lanes rotated, eD the design superelevation (%), bw = [1 + 0.5(n1 − 1)]/n1 and Δ the maximum relative gradient for the design speed (0.78% at 15 mph to 0.40% at 70 mph). Lengths are rounded up to the next foot.'],
        ['Runout', 'AASHTO GB Eq. 3-24: Lt = (eNC/eD)·Lr, so the outside edge rises at the same rate through runout and runoff.'],
        ['Location', 'For a simple curve, 60–80% of the runoff is on the tangent (AASHTO GB §3.3.8). With a spiral, the runoff is placed along the spiral.'],
        ['TDOT', `RDG §2-101.01: maximum desired superelevation ${Math.round(C.emax.urban * 100)}% urban, ${Math.round(C.emax.rural * 100)}% rural; RD18-SE and RD18-LR drawings give TDOT rates and minimum runoff lengths; spirals recommended at ${C.spiral.speed} mph and above with e ≥ ${Math.round(C.spiral.e * 100)}%.`]
      ]
    };
  }
});
