/* Horizontal curve: minimum radius (AASHTO GB §3.3, TDOT emax), compound ratio, curve elements, sightline offset. */
FST.card({
  id: 'horizontal', tab: 'align',
  title: 'Horizontal curve',
  intro: 'For a design speed, superelevation rate and deflection, gives the AASHTO minimum radius, the curve elements and the clear sightline needed on the inside of the curve. The superelevation rate is limited to the TDOT maximum for the setting.',
  cites: ['gbHc', 'gbHso', 'rdg10101'],
  defaults: (c) => ({ V: c.cls.designSpeed, e: -2, delta: 40, R: 0, compound: false }),
  fields(c, s, set) {
    const u = c.ui, emax = Math.round(c.cls.emax * 100);
    const eOpts = [{ value: -2, label: 'Normal crown (−2%, adverse)' }, { value: 0, label: 'Flat (0%)' }];
    for (let e = 2; e <= emax; e += 1) eOpts.push({ value: e, label: `Superelevated ${e}%` });
    if (s.e > emax) s.e = emax;
    return [
      u.range({ label: 'Design speed', min: 15, max: 70, step: 5, value: s.V, unit: 'mph', onChange: (v) => set('V', v) }),
      u.select({ label: 'Superelevation through the curve (e)', options: eOpts, value: s.e, onChange: (v) => set('e', +v),
        hint: `TDOT maximum desired rate for ${c.cls.setting} projects: ${emax}% (RDG §2-101.01). Switch the setting above to use the other limit.` }),
      u.range({ label: 'Deflection angle (Δ)', min: 1, max: 120, step: 1, value: s.delta, unit: '°', onChange: (v) => set('delta', v) }),
      u.toggle({ label: 'Part of a compound curve', checked: s.compound, onChange: (v) => set('compound', v) }),
      u.range({ label: 'Design radius for curve elements (0 = minimum)', min: 0, max: 5000, step: 5, value: s.R, unit: 'ft', onChange: (v) => set('R', v), hint: 'A radius below the minimum is replaced by the minimum.' })
    ];
  },
  evaluate(c, s) {
    const { f, ui, C } = c;
    const R = [];
    const eVal = s.e / 100;
    const rMin = Math.ceil(f.rmin(s.V, eVal) - 1e-9);
    const Rd = Math.max(s.R || 0, rMin);

    R.push(ui.val('Minimum centerline radius', ui.ft(rMin), ['gbHc'],
      `R = V²/[15(e + f)] with e = ${eVal.toFixed(2)} and f = ${f.fFor(s.V).toFixed(2)} at ${s.V} mph.`));
    if (s.e > 0 && s.V >= C.spiral.speed && eVal >= C.spiral.e) R.push(ui.info(`TDOT recommends spiral curves at ${C.spiral.speed} mph and above with superelevation of ${Math.round(C.spiral.e * 100)}% or more; see the RD18-LR runoff tables`, ['rdg10101']));
    if (s.e > 0 && s.V >= 50) R.push(ui.note('For radii above the minimum, AASHTO distributes e and f by Method 5 — take e for the design radius from the GB §3.3 superelevation tables or TDOT RD18-SE drawings', ['gbHc', 'rdg10101']));
    if (s.e > 0) R.push(ui.info('Superelevation runoff and tangent runout lengths are on the Superelevation runoff card', ['gbSe']));
    if (s.compound) R.push(ui.val('Other radius of the compound curve', `${ui.fmt(Math.ceil(Rd / C.gb.compoundRatio))}–${ui.fmt(Math.floor(Rd * C.gb.compoundRatio))} ft`, ['gbHc'],
      `AASHTO: the flatter radius should not exceed ${C.gb.compoundRatio} times the sharper one. For a ${ui.ft(Rd)} radius, and never below the ${ui.ft(rMin)} minimum.`));

    const hc = f.hcurve(Rd, s.delta);
    R.push(ui.val('Curve elements', `R ${ui.fmt(Rd)} · T ${ui.fmt(hc.T, 2)} · L ${ui.fmt(hc.L, 2)} ft`, ['gbHc'],
      `External E = ${ui.fmt(hc.E, 2)} ft; middle ordinate M = ${ui.fmt(hc.M, 2)} ft; long chord LC = ${ui.fmt(hc.LC, 2)} ft.${s.R && s.R < rMin ? ' The entered radius is below the minimum, so the minimum is used.' : ''}`));
    const S = f.ssdDesign(s.V);
    const mReq = f.hso(Rd, S);
    R.push(ui.val('Horizontal sightline offset to keep clear', ui.ft(mReq, 1), ['gbHso', 'gbSsd'],
      `For SSD = ${S} ft on R = ${ui.fmt(Rd)} ft, measured from the centerline of the inside lane. Keep sight obstructions (walls, cut slopes, vegetation, buildings) out of this band.`));

    // ---- Diagram: plan view ----
    const W = 640, H = 300;
    const d = Math.min(Math.max(s.delta, 4), 150) * Math.PI / 180;
    const chordPx = 380;
    const Rpx = Math.min(chordPx / (2 * Math.sin(d / 2)), 1600);
    const scale = Rpx / Rd; // px per ft
    const cx = 320, cy = 70 + Rpx;
    const P = (th, r = Rpx) => [cx + r * Math.cos(th), cy - r * Math.sin(th)];
    const a0 = Math.PI / 2 + d / 2, a1 = Math.PI / 2 - d / 2;
    const g = ui.svg(W, H, 'Plan view of horizontal curve',
      `Curve of radius ${Rd} feet deflecting ${s.delta} degrees; minimum radius ${rMin} feet. Clear sightline band ${mReq.toFixed(1)} feet on the inside of the curve.`);
    const arcPath = (r) => { const p0 = P(a0, r), p1 = P(a1, r); return `M${p0[0]},${p0[1]} A${r},${r} 0 0 1 ${p1[0]},${p1[1]}`; };
    const tan = 120;
    const pc = P(a0), pt = P(a1);
    // Direction of travel along the arc is (sin θ, cos θ) in SVG coordinates.
    const back0 = [pc[0] - Math.sin(a0) * tan, pc[1] - Math.cos(a0) * tan];
    const fwd1 = [pt[0] + Math.sin(a1) * tan, pt[1] + Math.cos(a1) * tan];
    const mPx = Math.min(mReq * scale, Rpx * 0.9);
    g.add('path', { d: `${arcPath(Rpx)} L${P(a1, Rpx - mPx)[0]},${P(a1, Rpx - mPx)[1]} A${Rpx - mPx},${Rpx - mPx} 0 0 0 ${P(a0, Rpx - mPx)[0]},${P(a0, Rpx - mPx)[1]} Z`, class: 'tri' });
    g.path(arcPath(Rpx - mPx), 'req');
    g.path(`M${back0[0]},${back0[1]} L${pc[0]},${pc[1]}`, 'road');
    g.path(arcPath(Rpx), 'ok');
    g.path(`M${pt[0]},${pt[1]} L${fwd1[0]},${fwd1[1]}`, 'road');
    for (const [p, lab] of [[pc, 'PC'], [pt, 'PT']]) { g.add('circle', { cx: p[0], cy: p[1], r: 3.5, class: 'pt' }); g.text(p[0], p[1] - 10, lab, 't t-sm', { 'text-anchor': 'middle' }); }
    const top = P(Math.PI / 2);
    g.line(top[0], top[1], top[0], Math.min(cy, H - 30), 'dim');
    g.text(top[0] + 8, Math.min(cy, H - 30) - 4, cy > H - 30 ? `R = ${Rd} ft (to center, off sheet)` : `R = ${Rd} ft`, 't t-sm');
    g.text(20, 22, `R = ${Rd} ft (minimum ${rMin}) · Δ = ${s.delta}° · T = ${ui.fmt(hc.T, 1)} ft · L = ${ui.fmt(hc.L, 1)} ft`, 't t-b');
    g.text(20, 40, `Clear sightline band: ${mReq.toFixed(1)} ft`, 't t-sm');

    return {
      svg: g,
      legend: ui.legend([['ok', 'Design curve'], ['tri', 'Sightline band to keep clear'], ['req', 'Inside edge of band']]),
      results: R,
      basis: [
        ['Minimum radius', `AASHTO GB Eq. 3-8: R = V² / [15(e + f)]. Normal crown uses e = −0.02 (adverse crown). f is the AASHTO maximum side friction for design (Method 5 values), which is conservative for low-speed urban streets. TDOT RDG §2-101.01 limits e to ${Math.round(C.emax.urban * 100)}% on urban and ${Math.round(C.emax.rural * 100)}% on rural projects.`],
        ['Compound curves', `AASHTO GB §3.3: the ratio of the flatter to the sharper radius should not exceed ${C.gb.compoundRatio}.`],
        ['Curve elements', 'T = R·tan(Δ/2); L = R·Δ (radians); E = R[sec(Δ/2) − 1]; M = R[1 − cos(Δ/2)]; LC = 2R·sin(Δ/2).'],
        ['Sightline offset', 'AASHTO HSO = R[1 − cos(28.65·S/R)], with R to the centerline of the inside lane and S = stopping sight distance.']
      ]
    };
  }
});
