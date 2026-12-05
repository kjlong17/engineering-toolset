/* Turn lane warrants and length: TDOT HSAM Vol. 3 (with AASHTO GB §9.7.2 signalized storage). */
FST.card({
  id: 'turnlane', tab: 'int',
  title: 'Turn lane warrant and length',
  intro: 'Applies the TDOT Highway System Access Manual turn-lane warrants that can be read from volumes, then gives the lane dimensions: lane change and deceleration, storage, bay taper and approach taper.',
  cites: ['hsamTurn', 'hsam311', 'hsam312', 'hsamTaper', 'gbTurn', 'rdg602'],
  defaults: (c) => ({ turn: 'left', ctrl: 'unsig', V: Math.max(20, c.cls.designSpeed), constrained: false, vol: 100, opp: 400, cycle: 90, queue: 0,
    thru: 300, W: 12, Woff: 12 }),
  fields(c, s, set) {
    const u = c.ui;
    return [
      u.segmented({ label: 'Turn lane', value: s.turn, onChange: (v) => { s.Woff = v === 'left' ? 12 : 0; set('turn', v, { rebuild: true }); }, options: [{ value: 'left', label: 'Left turn' }, { value: 'right', label: 'Right turn' }] }),
      u.segmented({ label: 'Intersection control', value: s.ctrl, onChange: (v) => set('ctrl', v, { rebuild: true }), options: [{ value: 'unsig', label: 'Unsignalized' }, { value: 'sig', label: 'Signalized' }] }),
      u.range({ label: 'Through-movement design speed', min: 20, max: 70, step: 5, value: s.V, unit: 'mph', onChange: (v) => set('V', v) }),
      u.toggle({ label: 'Constrained site (use speed 10 mph lower for deceleration)', checked: s.constrained, onChange: (v) => set('constrained', v), hint: 'Allowed by TDOT HSAM when the full length is not practical. Agency approval needed.' }),
      u.range({ label: 'Turning volume (design hour)', min: 0, max: 600, step: 10, value: s.vol, unit: 'veh/h', onChange: (v) => set('vol', v) }),
      s.ctrl === 'unsig' && s.turn === 'left' ? u.range({ label: 'Opposing volume', min: 0, max: 1200, step: 10, value: s.opp, unit: 'veh/h', onChange: (v) => set('opp', v) }) : null,
      s.ctrl === 'sig' ? u.range({ label: 'Signal cycle length', min: 50, max: 180, step: 5, value: s.cycle, unit: 's', onChange: (v) => set('cycle', v) }) : null,
      s.ctrl === 'sig' ? u.range({ label: 'Queue from the traffic study (0 = estimate)', min: 0, max: 800, step: 25, value: s.queue, unit: 'ft', onChange: (v) => set('queue', v), hint: 'Use the 95th-percentile queue from the TIA when available.' }) : null,
      s.ctrl === 'sig' && s.turn === 'right' ? u.range({ label: 'Adjacent through volume per lane', min: 0, max: 1200, step: 10, value: s.thru, unit: 'veh/h/ln', onChange: (v) => set('thru', v) }) : null,
      u.range({ label: 'Turn lane width', min: 10, max: 14, step: 0.5, value: s.W, unit: 'ft', onChange: (v) => set('W', v) }),
      u.range({ label: 'Through-lane shift for approach taper (0 = none)', min: 0, max: 14, step: 0.5, value: s.Woff, unit: 'ft', onChange: (v) => set('Woff', v), hint: 'Lateral shift of the through lanes to make room for the turn lane.' })
    ];
  },
  evaluate(c, s) {
    const { f, ui, C } = c;
    const H = C.hsam, R = [];

    // ---- Warrant ----
    if (s.turn === 'left') {
      if (s.ctrl === 'sig') {
        if (s.vol > H.sigDualLeft) R.push(ui.val('Left turn lane', 'Dual left turn lanes to be considered', ['hsamTurn'], `Over ${H.sigDualLeft} left turns per hour at a signal; protected-only phasing.`));
        else if (s.vol > H.sigLeftConsider) R.push(ui.val('Left turn lane', 'Warranted', ['hsamTurn'], `Over ${H.sigLeftConsider} left turns per hour at a signal.`));
        else R.push(ui.val('Left turn lane', 'Not warranted by volume', ['hsamTurn'], `${H.sigLeftConsider} left turns per hour or fewer at a signal; may still be needed for safety or operations.`));
      } else {
        R.push(ui.val('Left turn lane', 'Check the volume warrant charts', ['hsamTurn'], 'TDOT HSAM Figures 3-15 to 3-17 (NCHRP Report 745) by through, left-turn and opposing volumes and speed. The charts are not computed here.'));
      }
    } else {
      if (s.ctrl === 'unsig' && s.V < 40) R.push(ui.val(`Right turn lane (below 40 mph, ${H.unsigRightLowSpeed} right turns/h)`, s.vol >= H.unsigRightLowSpeed ? 'Warranted' : 'Not warranted', ['hsamTurn']));
      if (s.ctrl === 'unsig' && s.V >= 40) R.push(ui.val('Right turn lane', 'Check the volume warrant charts', ['hsamTurn'], 'At 40 mph or more, use TDOT HSAM Figures 3-18 and 3-19 (NCHRP Report 457).'));
      if (s.ctrl === 'sig') R.push(ui.val(`Right turn lane (right > ${H.sigRight} veh/h and through > ${H.sigRightThruPerLane} veh/h/lane)`, s.vol > H.sigRight && s.thru > H.sigRightThruPerLane ? 'Warranted' : 'Not warranted', ['hsamTurn']));
    }

    // ---- Length ----
    const Vd = s.constrained ? Math.max(20, s.V - 10) : s.V;
    const D = f.decel(Vd);
    let storage, storageNote;
    if (s.ctrl === 'unsig' && s.turn === 'left') {
      const st = f.storageUnsig(Math.max(s.vol, 1), s.opp);
      if (st) { storage = st.length; storageNote = `Table 3-12 at ${st.rowVol} veh/h left, ${st.colVol} veh/h opposing (rounded up).`; }
      else { storage = null; storageNote = 'Volumes exceed Table 3-12 — storage must come from a queue analysis in the TIA.'; }
    } else if (s.ctrl === 'unsig') {
      storage = H.minStorageUrban; storageNote = 'Right-turn storage at unsignalized locations is by engineering judgment; urban minimum shown.';
    } else {
      const est = f.storageSig(s.vol, s.cycle);
      storage = Math.max(s.queue || est.length, H.minStorageUrban);
      storageNote = s.queue ? 'Queue from the traffic study.' : `Estimate: 2 × ${est.perCycle.toFixed(1)} vehicles per cycle × ${H.vehLength} ft. Replace with the TIA 95th-percentile queue.`;
    }
    if (storage != null) storage = Math.max(storage, H.minStorageUrban);
    const bay = f.bayTaper(s.W, s.V);
    const total = storage != null ? D + storage : null;
    const app = s.Woff > 0 ? f.taper(s.Woff, s.V) : 0;

    R.push(ui.val('Lane change and deceleration length (includes bay taper)', ui.ft(D), ['hsam311'], s.constrained ? `At ${Vd} mph (constrained site).` : null));
    if (storage != null) R.push(ui.val('Storage length', ui.ft(storage), ['hsam312'], storageNote));
    else R.push(ui.note('Storage length needs a queue analysis', ['hsam312'], storageNote));
    if (total != null) R.push(ui.val('Total turn lane length (bay taper + full-width lane)', ui.ft(total), ['hsam311', 'hsam312'], `${D} ft deceleration + ${storage} ft storage.`));
    R.push(ui.val('Bay taper', `${ui.ft(bay.length)} (${(bay.length / s.W).toFixed(1)}:1)`, ['hsamTaper'], `L = WS/3 = ${ui.fmt(bay.raw)} ft, held between 8:1 (${bay.min} ft) and 15:1 (${bay.max} ft). The bay taper counts toward the deceleration length.`));
    if (app) R.push(ui.val('Approach (redirect) taper', ui.ft(Math.ceil(app)), ['rdg602', 'hsamTaper'], `${s.V < 45 ? 'L = WS²/60' : 'L = WS'} with W = ${s.Woff} ft, S = ${s.V} mph. The departure taper may be no sharper than this rate.`));
    R.push(ui.info('Turn lane width follows the TDOT RD-CTS typical sections for the road (RDG §2-101.02); final dimensions are set by the traffic study and approved by the agency', ['hsamTurn']));

    // ---- Diagram: plan view, traffic moving left to right ----
    // u = offset from the turn-side edge of the through lanes (positive toward the turn lane).
    const W = 640, Hh = 262, top = s.turn === 'left';
    const segs = [app, bay.length, Math.max(D - bay.length, 0), storage || 0];
    const sum = segs.reduce((a, b) => a + b, 0) || 1;
    const x0 = 20, x1 = 620, sc = (x1 - x0) / sum;
    const xs = [x0]; segs.forEach((v) => xs.push(xs[xs.length - 1] + v * sc));
    const [xa0, xa1, xb1] = [xs[0], xs[1], xs[2]];
    const L = 26, Tw = (L * s.W) / 12, off = app ? (L * s.Woff) / 12 : 0;
    const base = top ? 124 : 160;
    const Y = (u) => (top ? base - u : base + u);
    const outer = Math.max(0, Tw - off);
    const g = ui.svg(W, Hh, `${top ? 'Left' : 'Right'} turn lane layout (plan, horizontal scale compressed)`,
      `Approach taper ${Math.round(app)} feet, bay taper ${Math.round(bay.length)} feet, deceleration ${D} feet including the bay taper, storage ${storage ?? 'unknown'} feet. Total ${total ?? 'unknown'} feet.`);
    // pavement outline
    g.add('path', { class: 'pave', d: `M0,${Y(0)} L${xa1},${Y(0)} L${xb1},${Y(outer)} L${W},${Y(outer)} L${W},${Y(-2 * L - off)} L${xa1},${Y(-2 * L - off)} L${xa0},${Y(-2 * L)} L0,${Y(-2 * L)} Z` });
    // turn lane
    g.add('path', { class: 'pave-2', d: `M${xa1},${Y(-off)} L${xb1},${Y(Tw - off)} L${x1},${Y(Tw - off)} L${x1},${Y(-off)} Z` });
    // through lane edge (shifts across the approach taper) and lane line
    g.path(`M0,${Y(0)} L${xa0},${Y(0)} L${xa1},${Y(-off)} L${W},${Y(-off)}`, top ? 'mark-solid' : 'edge');
    g.path(`M0,${Y(-L)} L${xa0},${Y(-L)} L${xa1},${Y(-L - off)} L${W},${Y(-L - off)}`, 'lane-line');
    // stop bar and queued vehicles
    g.line(x1, Y(-off), x1, Y(Tw - off), 'mark-solid');
    if (storage) {
      const n = Math.min(Math.floor(storage / H.vehLength), 24);
      const step = H.vehLength * sc, carW = Math.max(Math.min(step - 3, 22), 3);
      for (let i = 0; i < n; i++) g.add('rect', { x: x1 - 4 - (i + 1) * step + (step - carW), y: Y(Tw / 2 - off) - 6, width: carW, height: 12, rx: 2, class: 'car' });
    }
    g.text(x1 - 4, Y(-off - L / 2) + 4, 'Intersection →', 't t-sm', { 'text-anchor': 'end' });
    // total turn lane length (turn-lane side)
    if (total != null) {
      const pY = Y(outer + 26);
      g.dimH(xa1, x1, pY, `Turn lane ${total} ft`);
    }
    // required dimension chain (outer side)
    const labels = ['Approach taper', 'Bay taper', 'Decel.', 'Storage'];
    const dY = top ? Y(-2 * L - off) + 30 : Y(-2 * L - off) - 30;
    segs.forEach((v, i) => { if (v > 0) g.dimH(xs[i], xs[i + 1], dY + (top ? 1 : -1) * (i % 2) * 22, `${labels[i]} ${Math.round(v)}`); });
    g.text(x0, top ? 20 : Hh - 8, `Turn lane ${total ?? '—'} ft = deceleration ${D} (incl. bay taper) + storage ${storage ?? '—'}`, 't t-b');

    return {
      svg: g,
      legend: ui.legend([['pave', 'Pavement']]),
      results: R,
      basis: [
        ['Warrants', `TDOT HSAM Vol. 3, Turning Lanes: signalized left turns over ${H.sigLeftConsider} veh/h warrant a lane (dual lanes considered over ${H.sigDualLeft}); unsignalized right turns below 40 mph warrant a lane at ${H.unsigRightLowSpeed} veh/h; signalized right turns over ${H.sigRight} veh/h with over ${H.sigRightThruPerLane} veh/h/lane through. Other cases use the HSAM warrant charts.`],
        ['Deceleration', `TDOT HSAM Table 3-11 (from AASHTO GB 7th): lane change and deceleration by through design speed — ${Object.entries(H.decel).map(([k, v]) => `${k} mph ${v} ft`).join(', ')}.`],
        ['Storage', 'Unsignalized left: TDOT HSAM Table 3-12 by left-turn and opposing volume, 50 ft urban minimum. Signalized: from the TIA, or estimated as 2 × average arrivals per cycle (AASHTO GB §9.7.2).'],
        ['Tapers', 'Bay taper L = WS/3, 8:1 to 15:1 (HSAM Fig. 3-21). Approach taper L = WS²/60 below 45 mph, WS at 45 mph and above (TDOT RDG Fig. 2-9; MUTCD).']
      ]
    };
  }
});
