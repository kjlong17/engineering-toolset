/* Gutter spread: HEC-22 Table 3-1 design frequency and allowable spread, gutter capacity at that spread, spread for a flow (HEC-22 §4.3). */
FST.card({
  id: 'gutter', tab: 'drain',
  title: 'Gutter spread and design frequency',
  intro: 'Gives the FHWA HEC-22 design frequency and allowable spread for the road class, speed and location, the gutter capacity at that spread, and the spread for a design flow.',
  cites: ['hec22t31', 'hec22', 'hec22rat', 'rdg10103'],
  defaults: (c) => ({ V: c.cls.designSpeed, sag: false, highAdt: true, Q: 2.0, SL: 1.0, Sx: 2.0, n: 0.016, gutterW: 2, lane: 12,
    side: c.cls.setting === 'rural' || c.cls.designSpeed >= 45 ? 'shoulder' : 'none', sideW: c.cls.setting === 'rural' || c.cls.designSpeed >= 45 ? 8 : 0,
    useRat: false, Cc: 0.5, i: 6.0, A: 2 }),
  fields(c, s, set) {
    const u = c.ui;
    return [
      u.range({ label: 'Design speed', min: 15, max: 70, step: 5, value: s.V, unit: 'mph', onChange: (v) => set('V', v) }),
      u.segmented({ label: 'Location', value: String(s.sag), onChange: (v) => set('sag', v === 'true'), options: [{ value: 'false', label: 'On grade' }, { value: 'true', label: 'Sag point' }] }),
      c.cls.group === 'local' ? u.segmented({ label: 'Local street traffic', value: String(s.highAdt), onChange: (v) => set('highAdt', v === 'true'), options: [{ value: 'false', label: 'Low ADT' }, { value: 'true', label: 'High ADT' }] }) : null,
      u.toggle({ label: 'Compute flow with the rational method (Q = CiA)', checked: s.useRat, onChange: (v) => set('useRat', v, { rebuild: true }) }),
      s.useRat ? u.group('Rational method',
        u.select({ label: 'Runoff coefficient C', value: s.Cc, onChange: (v) => set('Cc', +v), options: [
          { value: 0.3, label: '0.30 — lawns, parks' }, { value: 0.5, label: '0.50 — single-family residential' }, { value: 0.7, label: '0.70 — multifamily / mixed' },
          { value: 0.85, label: '0.85 — commercial' }, { value: 0.95, label: '0.95 — pavement and roofs' }] }),
        u.range({ label: 'Rainfall intensity for the design frequency and Tc', min: 0.5, max: 12, step: 0.1, value: s.i, unit: 'in/h', onChange: (v) => set('i', v), hint: 'From NOAA Atlas 14 or the agency\'s IDF data.' }),
        u.range({ label: 'Drainage area to the inlet', min: 0.1, max: 50, step: 0.1, value: s.A, unit: 'ac', onChange: (v) => set('A', v) }))
        : u.range({ label: 'Gutter flow at the inlet', min: 0.1, max: 15, step: 0.1, value: s.Q, unit: 'cfs', onChange: (v) => set('Q', v) }),
      u.range({ label: 'Longitudinal (gutter) slope', min: 0.3, max: 10, step: 0.1, value: s.SL, unit: '%', onChange: (v) => set('SL', v) }),
      u.range({ label: 'Pavement cross slope', min: 1, max: 5, step: 0.1, value: s.Sx, unit: '%', onChange: (v) => set('Sx', v) }),
      u.select({ label: "Manning's n (pavement)", value: s.n, onChange: (v) => set('n', +v), options: [{ value: 0.013, label: '0.013 — smooth concrete' }, { value: 0.016, label: '0.016 — asphalt (HEC-22 typical)' }] }),
      u.range({ label: 'Gutter pan width', min: 0, max: 3, step: 0.5, value: s.gutterW, unit: 'ft', onChange: (v) => set('gutterW', v) }),
      u.select({ label: 'Lane next to the gutter', value: s.side, onChange: (v) => set('side', v, { rebuild: true }), options: [
        { value: 'none', label: 'Travel lane' }, { value: 'shoulder', label: 'Shoulder' }, { value: 'bike', label: 'Bike lane' }, { value: 'park', label: 'Parking lane' }] }),
      s.side !== 'none' ? u.range({ label: 'Width of that lane', min: 0, max: 12, step: 0.5, value: s.sideW, unit: 'ft', onChange: (v) => set('sideW', v) }) : null,
      u.range({ label: 'Travel lane width', min: 10, max: 12, step: 0.5, value: s.lane, unit: 'ft', onChange: (v) => set('lane', v) })
    ];
  },
  evaluate(c, s) {
    const { f, ui, cls } = c;
    const R = [];
    const d = f.hec22Design(cls.group, s.V, s.sag, s.highAdt);
    const shoulder = s.side === 'shoulder' ? s.sideW : 0;
    const usable = s.side === 'shoulder' || s.side === 'bike' ? s.sideW : 0;
    const allowed = d.spread === 'half' ? s.gutterW + usable + s.lane / 2 : d.spread === 'shoulder' ? s.gutterW + shoulder : s.gutterW + shoulder + 3;
    const spreadTxt = { half: 'gutter and shoulder or bike lane plus ½ of the driving lane', shoulder: 'the shoulder (with gutter)', shoulder3: 'the shoulder (with gutter) plus 3 ft' }[d.spread];
    const where = `${cls.group === 'local' ? `local street, ${s.highAdt ? 'high' : 'low'} ADT` : `${cls.group}, ${s.sag ? 'sag point' : s.V < 45 ? 'below 45 mph' : '45 mph or more'}`}${cls.group === 'local' && s.sag ? ', sag point' : ''}`;
    R.push(ui.val('Design frequency', `${d.years}-year`, ['hec22t31'], `HEC-22 suggested minimum for ${where}. The agency may require more.`));

    let Q = s.Q;
    if (s.useRat) {
      Q = s.Cc * s.i * s.A;
      R.push(ui.val('Design flow, rational method', `${ui.fmt(Q, 2)} cfs`, ['hec22rat'], `Q = CiA = ${s.Cc} × ${s.i} × ${s.A}.`));
    }
    const T = f.spread(Q, s.n, s.Sx / 100, s.SL / 100);
    const qAllow = allowed > 0 ? f.gutterCapacity(allowed, s.n, s.Sx / 100, s.SL / 100) : 0;
    R.push(ui.val('Allowable spread from face of curb', ui.ft(allowed, 1), ['hec22t31', 'rdg10103'], `Spread limited to ${spreadTxt}.`));
    if (d.spread !== 'half' && shoulder === 0) R.push(ui.note('HEC-22 limits spread to the shoulder here, but no shoulder is entered — on a curbed street without a shoulder, confirm the allowable spread with the agency', ['hec22t31']));
    R.push(ui.val('Gutter capacity at the allowable spread', `${ui.fmt(qAllow, 2)} cfs`, ['hec22'], `Place inlets so the ${d.years}-year gutter flow does not exceed this. Depth at curb ${ui.fmt(allowed * s.Sx / 100 * 12, 1)} in.`));
    R.push(ui.val(`Spread for ${ui.fmt(Q, 2)} cfs`, ui.ft(T, 1), ['hec22'], `Depth at curb ${ui.fmt(T * s.Sx / 100 * 12, 1)} in.${T > allowed ? ' Exceeds the allowable spread.' : ''}`));
    if (s.side === 'park') R.push(ui.note('Parking lane width is not counted toward the allowable spread here; confirm with the agency', ['hec22t31']));
    R.push(ui.info('Inlet spacing for this spread is on the Inlet spacing card', ['hec22spacing']));
    const lane = s.lane;

    // ---- Diagram: cross-section with spread ----
    const W = 640, H = 230, curbX = 590, y0 = 150, sc = Math.min(18, 540 / Math.max(allowed, T, 1) / 1.1);
    const g = ui.svg(W, H, 'Gutter cross-section with water spread',
      `Spread ${T.toFixed(1)} feet from the curb face for ${Q.toFixed(2)} cfs; allowable spread ${allowed.toFixed(1)} feet carries ${qAllow.toFixed(2)} cfs.`);
    const ex = 6; // vertical exaggeration of the cross slope
    const surf = (x) => y0 - (curbX - x) * (s.Sx / 100) * ex;
    g.add('path', { d: `M0,${surf(0)} L${curbX},${y0} L${curbX},${y0 + 30} L0,${y0 + 30} Z`, class: 'pave' });
    g.rect(curbX, y0 - 14, 30, 44, 'curb');
    const tx = curbX - T * sc;
    g.add('path', { d: `M${Math.max(tx, 0)},${surf(Math.max(tx, 0))} L${curbX},${y0} L${curbX},${surf(Math.max(tx, 0))} Z`, class: 'water' });
    const ax = curbX - allowed * sc;
    g.line(ax, 40, ax, y0 + 30, 'req');
    g.text(ax - 4, 36, `Allowable ${allowed.toFixed(1)} ft (${ui.fmt(qAllow, 2)} cfs)`, 't t-sm', { 'text-anchor': 'end' });
    // lane markings
    const gx = curbX - s.gutterW * sc, bx = gx - (s.side !== 'none' ? s.sideW : 0) * sc;
    g.line(gx, y0 + 30, gx, y0 + 40, 'edge');
    if (s.side !== 'none') { g.line(bx, surf(bx) - 2, bx, surf(bx) + 6, 'mark-solid'); g.text((bx + gx) / 2, y0 + 56, s.side === 'bike' ? 'Bike' : s.side === 'park' ? 'Parking' : 'Shoulder', 't t-sm', { 'text-anchor': 'middle' }); }
    g.text((bx + bx - lane * sc) / 2, y0 + 56, 'Travel lane', 't t-sm', { 'text-anchor': 'middle' });
    g.dimH(Math.max(tx, 4), curbX, y0 + 80, `Spread T = ${T.toFixed(1)} ft`);
    g.text(20, 24, `Q = ${ui.fmt(Q, 2)} cfs · SL = ${s.SL}% · Sx = ${s.Sx}% · n = ${s.n}`, 't t-b');
    g.text(W - 10, H - 6, 'Cross slope exaggerated', 't t-sm', { 'text-anchor': 'end' });

    return {
      svg: g,
      legend: ui.legend([['water', 'Gutter flow'], ['req', 'Allowable spread']]),
      results: R,
      basis: [
        ['Design frequency and spread', 'FHWA HEC-22 Table 3-1 (suggested minimums): high-volume, divided or bi-directional roads (arterials here) 10-year with spread to the shoulder + 3 ft below 45 mph and to the shoulder at 45 mph or more, 50-year at sag points; collectors 10-year with ½ driving lane below 45 mph and shoulder at 45 mph or more, 10-year at sags; local streets 5-year (low ADT) or 10-year (high ADT) with ½ driving lane. TDOT RDG §2-101.03 notes initial spread checks often use the full shoulder plus ½ travel lane.'],
        ['Spread and capacity', 'HEC-22 Eq. 4-2, uniform cross-slope gutter: Q = (0.56/n)·Sx^1.67·SL^0.5·T^2.67, solved for T (spread) or Q (capacity). A depressed or composite gutter carries more flow; these values are conservative for those sections.'],
        ['Hydrology', 'HEC-22 §3.2: rational method Q = CiA for small urban drainage areas. Intensity must come from approved IDF data for the design frequency and time of concentration.']
      ]
    };
  }
});
