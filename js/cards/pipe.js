/* Storm drain pipe sizing: Manning capacity, normal depth and self-cleansing velocity (FHWA HEC-22 Ch. 7). */
FST.card({
  id: 'pipe', tab: 'drain',
  title: 'Storm drain pipe',
  intro: 'For a design flow and pipe slope, gives the smallest standard pipe that keeps the flow below the crown, with its capacity, depth and velocity, and checks the HEC-22 self-cleansing velocity.',
  cites: ['hec22m'],
  defaults: () => ({ Q: 6, S: 1.0, up: 0, minD: 15 }),
  fields(c, s, set) {
    const u = c.ui;
    const sizes = c.C.pipe.sizes.map((d) => ({ value: d, label: `${d} in` }));
    return [
      u.range({ label: 'Design flow in this run', min: 0.1, max: 150, step: 0.1, value: s.Q, unit: 'cfs', onChange: (v) => set('Q', v) }),
      u.range({ label: 'Pipe slope', min: 0.1, max: 10, step: 0.05, value: s.S, unit: '%', onChange: (v) => set('S', v) }),
      u.select({ label: 'Minimum pipe diameter', value: s.minD, options: sizes, onChange: (v) => set('minD', +v), hint: 'Set by the agency (15 or 18 in is common for storm drains).' }),
      u.select({ label: 'Largest pipe entering upstream', value: s.up, options: [{ value: 0, label: 'None (first run)' }, ...sizes], onChange: (v) => set('up', +v), hint: 'Do not reduce the pipe size downstream.' })
    ];
  },
  evaluate(c, s) {
    const { f, ui, C } = c;
    const P = C.pipe, R = [];
    const S = s.S / 100;
    const minD = Math.max(s.minD, s.up || 0);
    const D = f.pipeSize(s.Q, S, P.manningN, minD);
    if (D == null) {
      R.push(ui.note(`No standard size up to ${P.sizes[P.sizes.length - 1]} in carries ${ui.fmt(s.Q, 1)} cfs at ${ui.pct(S * 100)} — use a box culvert, parallel pipes or a steeper slope`, ['hec22m']));
    }
    const Dd = D ?? P.sizes[P.sizes.length - 1];
    const full = f.pipeFull(Dd, S, P.manningN);
    const dep = f.pipeDepth(Dd, S, P.manningN, s.Q);
    if (D != null) {
      R.push(ui.val('Pipe diameter', `${D} in`, ['hec22m'],
        `Smallest standard size ≥ ${minD} in${s.up && s.up >= s.minD ? ' (no downsizing from the upstream pipe)' : ''} whose full-flow capacity carries the design flow.`));
      R.push(ui.val('Full-flow capacity', `${ui.fmt(full.Q, 2)} cfs`, ['hec22m'], `Manning n = ${P.manningN} (concrete pipe), S = ${ui.pct(S * 100)}. Full-flow velocity ${ui.fmt(full.V, 1)} ft/s.`));
      if (!dep.surcharged) R.push(ui.val('Normal depth and velocity at the design flow', `${Math.round(dep.ratio * 100)}% of diameter, ${ui.fmt(dep.V, 1)} ft/s`, ['hec22m'], 'Confirm with a hydraulic grade line analysis including junction losses and tailwater.'));
    }
    const vOk = full.V >= P.minVelocity;
    R.push(ui.val('Self-cleansing velocity check (full flow)', vOk ? `${ui.fmt(full.V, 1)} ft/s ≥ ${P.minVelocity} ft/s` : `${ui.fmt(full.V, 1)} ft/s — below ${P.minVelocity} ft/s`, ['hec22m'],
      vOk ? null : 'Steepen the pipe where possible to limit sediment deposits.'));

    // ---- Diagram: pipe section + cover sketch ----
    const W = 640, H = 260;
    const g = ui.svg(W, H, 'Storm pipe section and capacity',
      `${Dd}-inch pipe at ${ui.fmt(S * 100, 2)}% carrying ${s.Q} cfs; capacity ${full.Q.toFixed(1)} cfs. ${dep.surcharged ? 'Surcharged.' : `Flow depth ${Math.round(dep.ratio * 100)}% of diameter.`} `);
    const cx = 140, cy = 140, r = 80;
    g.add('circle', { cx, cy, r, class: 'pipe' });
    const ratio = dep.surcharged ? 1 : dep.ratio;
    const yW = cy + r - 2 * r * ratio;
    if (ratio >= 0.999) g.add('circle', { cx, cy, r: r - 2, class: 'water' });
    else {
      const half = Math.sqrt(Math.max(r * r - (yW - cy) * (yW - cy), 0));
      const large = ratio > 0.5 ? 1 : 0;
      g.add('path', { d: `M${cx - half},${yW} A${r},${r} 0 ${large} 0 ${cx + half},${yW} Z`, class: 'water' });
    }
    g.text(cx, cy - r - 14, `${Dd} in · ${dep.surcharged ? 'surcharged' : Math.round(ratio * 100) + '% full'}`, 't t-b', { 'text-anchor': 'middle' });
    g.text(cx, cy + r + 22, `Q ${ui.fmt(s.Q, 1)} of ${ui.fmt(full.Q, 1)} cfs`, 't t-sm', { 'text-anchor': 'middle' });
    // Capacity of neighbouring standard sizes at this slope, against the design flow.
    const idx = P.sizes.indexOf(Dd), pick = P.sizes.slice(Math.max(0, idx - 2), idx + 2);
    const caps = pick.map((d) => [d, f.pipeFull(d, S, P.manningN).Q]);
    const qMax = Math.max(s.Q, ...caps.map((x) => x[1])) * 1.1;
    const bx0 = 330, bx1 = 600, by = 50, bh = 30;
    const BX = (q) => bx0 + (q / qMax) * (bx1 - bx0);
    g.text(bx0 - 10, 30, 'Full-flow capacity at this slope (cfs)', 't t-b');
    caps.forEach(([d, q], k) => {
      const y = by + k * (bh + 14);
      g.text(bx0 - 8, y + 20, `${d} in`, 't t-sm', { 'text-anchor': 'end' });
      g.rect(bx0, y, BX(q) - bx0, bh, d === Dd ? 'ok-fill' : 'pave-2');
      g.text(BX(q) + 4, y + 20, ui.fmt(q, 1), 't t-sm');
    });
    const yEnd = by + caps.length * (bh + 14);
    g.line(BX(s.Q), by - 8, BX(s.Q), yEnd, 'req');
    g.text(BX(s.Q), yEnd + 14, `Design ${ui.fmt(s.Q, 1)} cfs`, 't t-sm', { 'text-anchor': 'middle' });

    return {
      svg: g,
      legend: ui.legend([['water', 'Design flow'], ['req', 'Design flow on the capacity chart']]),
      results: R,
      basis: [
        ['Sizing', `Smallest standard RCP size (${P.sizes.join(', ')} in) whose Manning full-flow capacity Q = (1.49/n)·A·R^(2/3)·S^(1/2) ≥ the design flow, n = ${P.manningN}. Normal depth found by iteration on the circular section.`],
        ['Velocity', `HEC-22 Ch. 7: a minimum velocity of about ${P.minVelocity} ft/s at full flow keeps storm drains self-cleansing.`],
        ['Limits', 'A single-run normal-depth sizing. Minimum size, cover, material and design frequency are agency criteria. The full design still needs a hydraulic grade line analysis with junction losses and tailwater (HEC-22 Ch. 7).']
      ]
    };
  }
});
