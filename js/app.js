/* App shell: global street classification, tabs, card rendering, disclaimer. */
window.FST = window.FST || {};
(function () {
  const { el } = FST.ui;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('fst:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('fst:' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };

  FST.tabs = [
    { id: 'align', label: 'Alignment' },
    { id: 'int', label: 'Intersections' },
    { id: 'road', label: 'Roadside safety' },
    { id: 'drain', label: 'Drainage' },
    { id: 'about', label: 'About & sources' }
  ];
  FST.cardDefs = [];
  FST.card = (def) => FST.cardDefs.push(def);

  const X = FST.context;
  const saved = store.get('ctx', null);
  const state = {
    setting: saved && X.settings.some((o) => o.id === saved.setting) ? saved.setting : 'urban',
    fc: saved && X.classes.some((o) => o.id === saved.fc) ? saved.fc : 'collector',
    V: saved && X.speeds.includes(saved.V) ? saved.V : null,
    tab: store.get('tab', 'align')
  };
  if (state.tab === 'xs') state.tab = 'align';
  if (state.V == null) state.V = X.defaultSpeed[state.setting][state.fc];
  /* Project context handed to every card as `cls` (kept under that name for the card API). */
  function context() {
    const setting = X.settings.find((o) => o.id === state.setting), fc = X.classes.find((o) => o.id === state.fc);
    return {
      setting: state.setting, group: state.fc, designSpeed: state.V,
      posted: Math.max(15, state.V - 5), // assumed starting value only; cards that use posted speed ask for it
      emax: FST.criteria.emax[state.setting],
      name: `${setting.label.toLowerCase()} ${fc.id === 'local' ? 'local street' : fc.label.toLowerCase()}`,
      lane: 12
    };
  }
  const ctx = () => ({ cls: context(), C: FST.criteria, f: FST.f, ui: FST.ui });

  /* ---------- Card rendering ---------- */
  /* Plain-text record of a card's design values, for calc notes and review comments. */
  function resultsText(def, list) {
    const c = ctx().cls;
    const lines = [`${def.title} (context: ${c.name}, ${c.designSpeed} mph design speed)`];
    for (const r of list) {
      const head = r.status === 'value' ? `${r.label}: ${r.value}` : `${r.status === 'note' ? 'Note' : 'Info'}: ${r.label}`;
      lines.push(`- ${head}`);
      if (r.detail) lines.push(`  ${r.detail}`);
      if (r.cite && r.cite.length) lines.push(`  [${r.cite.map(FST.ui.citeText).join('; ')}]`);
    }
    lines.push('', 'Civil Engineering Tools — engineering reference only; check every value against the cited source.');
    return lines.join('\n');
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back below */ }
    const ta = el('textarea', { class: 'sr-only', 'aria-hidden': 'true' }, text);
    document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove(); return ok;
  }

  function renderCard(def) {
    const s = def.defaults(ctx());
    const headId = 'h-' + def.id;
    const inputs = el('div', { class: 'inputs' });
    const viz = el('figure', { class: 'viz', tabindex: '0', 'aria-label': `${def.title} diagram` });
    const out = el('div', { class: 'out' });
    const basis = el('div', { class: 'basis-body' });
    /* One short announcement per change (the first design value), instead of re-reading the whole list. */
    const live = el('p', { class: 'sr-only', role: 'status' });
    let last = [], liveTimer = null;

    function announce() {
      clearTimeout(liveTimer);
      liveTimer = setTimeout(() => {
        const first = last.find((r) => r.status === 'value');
        live.textContent = first ? `${first.label}: ${first.value}` : '';
      }, 700);
    }
    function refresh(quiet) {
      const r = def.evaluate(ctx(), s);
      last = r.results;
      viz.replaceChildren(r.svg ? r.svg.root || r.svg : '', r.legend || '', r.caption ? el('figcaption', null, r.caption) : '');
      out.replaceChildren(FST.ui.results(r.results));
      basis.replaceChildren(...(r.basis || []).map(([k, v]) => el('div', { class: 'basis-row' }, el('dt', null, k), el('dd', null, v))));
      if (!quiet) announce();
    }
    function buildFields() {
      inputs.replaceChildren(...def.fields(ctx(), s, set).filter(Boolean));
    }
    function set(key, value, opts = {}) {
      s[key] = value;
      if (opts.rebuild) buildFields();
      refresh();
    }
    const copyBtn = el('button', { type: 'button', class: 'btn small ghost', 'aria-describedby': headId }, 'Copy values');
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(resultsText(def, last));
      copyBtn.textContent = ok ? 'Copied' : 'Copy failed';
      live.textContent = ok ? `${def.title} design values copied to the clipboard.` : 'Could not copy to the clipboard.';
      setTimeout(() => { copyBtn.textContent = 'Copy values'; }, 1800);
    });
    const resetBtn = el('button', { type: 'button', class: 'btn small ghost', 'aria-describedby': headId }, 'Reset');
    resetBtn.addEventListener('click', () => {
      for (const k of Object.keys(s)) delete s[k];
      Object.assign(s, def.defaults(ctx()));
      buildFields(); refresh(true);
      live.textContent = `${def.title} reset to the ${ctx().cls.name} defaults.`;
    });

    buildFields();
    refresh(true);
    return el('article', { class: 'card', id: 'card-' + def.id, 'aria-labelledby': headId },
      el('header', { class: 'card-head' },
        el('div', { class: 'card-title-row' },
          el('h2', { id: headId }, def.title),
          el('div', { class: 'card-tools' }, resetBtn, copyBtn)),
        el('p', { class: 'intro' }, def.intro),
        FST.ui.chips(def.cites)),
      el('div', { class: 'card-grid' }, inputs, viz),
      el('h3', { class: 'out-title' }, 'Design values'),
      out, live,
      el('details', { class: 'basis' }, el('summary', null, 'Basis — how this is computed'), el('dl', null, basis)));
  }

  /* Jump links at the top of a tab with more than one card. */
  function tabIndex(defs) {
    if (defs.length < 2) return null;
    return el('nav', { class: 'jump', 'aria-label': 'Tools on this tab' },
      el('span', { class: 'jump-label' }, 'On this tab:'),
      el('ul', null, defs.map((d) => el('li', null, el('a', { href: '#card-' + d.id, onclick: (e) => {
        e.preventDefault();
        const card = document.getElementById('card-' + d.id);
        card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        const h = card.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true });
      } }, d.title)))));
  }

  /* ---------- Tabs ---------- */
  function renderTabs() {
    const bar = document.getElementById('tabbar');
    bar.replaceChildren(...FST.tabs.map((t) => el('button', {
      type: 'button', role: 'tab', id: 'tab-' + t.id, 'aria-controls': 'panel-' + t.id,
      'aria-selected': String(t.id === state.tab), tabindex: t.id === state.tab ? '0' : '-1',
      onclick: () => selectTab(t.id)
    }, t.label)));
    bar.onkeydown = (e) => {
      const i = FST.tabs.findIndex((t) => t.id === state.tab);
      let j = null;
      if (e.key === 'ArrowRight') j = (i + 1) % FST.tabs.length;
      if (e.key === 'ArrowLeft') j = (i - 1 + FST.tabs.length) % FST.tabs.length;
      if (e.key === 'Home') j = 0;
      if (e.key === 'End') j = FST.tabs.length - 1;
      if (j != null) { e.preventDefault(); selectTab(FST.tabs[j].id); document.getElementById('tab-' + FST.tabs[j].id).focus(); }
    };
  }
  function selectTab(id) {
    state.tab = id; store.set('tab', id);
    for (const t of FST.tabs) {
      const b = document.getElementById('tab-' + t.id);
      b.setAttribute('aria-selected', String(t.id === id));
      b.tabIndex = t.id === id ? 0 : -1;
      document.getElementById('panel-' + t.id).hidden = t.id !== id;
    }
    const tab = document.getElementById('tab-' + id);
    if (tab && tab.scrollIntoView) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    updateTabFade();
  }
  /* Fade the tab bar's edge while more tabs are off screen (narrow screens). */
  function updateTabFade() {
    const bar = document.getElementById('tabbar');
    bar.classList.toggle('more-right', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 4);
    bar.classList.toggle('more-left', bar.scrollLeft > 4);
  }

  function renderPanels() {
    const main = document.getElementById('panels');
    main.replaceChildren(...FST.tabs.map((t) => {
      const p = el('section', { role: 'tabpanel', id: 'panel-' + t.id, 'aria-labelledby': 'tab-' + t.id, tabindex: '0', class: 'panel' });
      if (t.id === 'about') p.append(FST.about());
      else {
        const defs = FST.cardDefs.filter((d) => d.tab === t.id);
        const nav = tabIndex(defs);
        if (nav) p.append(nav);
        defs.forEach((d) => p.append(renderCard(d)));
      }
      p.hidden = t.id !== state.tab;
      return p;
    }));
  }

  function renderContext() {
    const c = ctx().cls;
    document.getElementById('ctx-emax').textContent = `${Math.round(c.emax * 100)}% (${c.setting})`;
    const d = FST.f.hec22Design(c.group, c.designSpeed, false, true);
    const spread = { half: '½ driving lane', shoulder: 'shoulder', shoulder3: 'shoulder + 3 ft' }[d.spread];
    document.getElementById('ctx-storm').textContent = `${d.years}-year, spread ${spread}`;
  }

  /* ---------- Init ---------- */
  function init() {
    const selSet = document.getElementById('ctx-setting'), selCls = document.getElementById('ctx-class'), selV = document.getElementById('ctx-speed-in');
    const fill = (sel, opts, val) => { for (const o of opts) { const op = el('option', { value: o.value }, o.label); if (String(o.value) === String(val)) op.selected = true; sel.append(op); } };
    fill(selSet, X.settings.map((o) => ({ value: o.id, label: o.label })), state.setting);
    fill(selCls, X.classes.map((o) => ({ value: o.id, label: o.label })), state.fc);
    fill(selV, X.speeds.map((v) => ({ value: v, label: `${v} mph` })), state.V);
    const apply = (msg) => {
      store.set('ctx', { setting: state.setting, fc: state.fc, V: state.V });
      renderContext(); renderPanels(); updateTabFade();
      document.getElementById('ctx-status').textContent = msg;
    };
    const resetSpeed = () => { state.V = X.defaultSpeed[state.setting][state.fc]; selV.value = String(state.V); };
    selSet.addEventListener('change', () => { state.setting = selSet.value; resetSpeed(); apply(`Setting ${selSet.selectedOptions[0].text}; design speed reset to ${state.V} mph. All tools updated.`); });
    selCls.addEventListener('change', () => { state.fc = selCls.value; resetSpeed(); apply(`Functional class ${selCls.selectedOptions[0].text}; design speed reset to ${state.V} mph. All tools updated.`); });
    selV.addEventListener('change', () => { state.V = +selV.value; apply(`Design speed ${state.V} mph. All tools updated.`); });
    renderContext(); renderTabs(); renderPanels();
    const bar = document.getElementById('tabbar');
    bar.addEventListener('scroll', updateTabFade, { passive: true });
    window.addEventListener('resize', updateTabFade);
    requestAnimationFrame(() => selectTab(state.tab));

    /* Theme: follows the system unless the user picks light or dark. */
    const themeBtn = document.getElementById('theme-toggle');
    const THEMES = ['auto', 'light', 'dark'];
    const LABEL = { auto: 'Theme: auto', light: 'Theme: light', dark: 'Theme: dark' };
    const applyTheme = (t) => {
      if (t === 'auto') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', t);
      themeBtn.textContent = LABEL[t];
    };
    let theme = store.get('theme', 'auto');
    applyTheme(theme);
    themeBtn.addEventListener('click', () => {
      theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
      store.set('theme', theme); applyTheme(theme);
    });

    const dlg = document.getElementById('disclaimer');
    document.getElementById('disclaimer-ok').addEventListener('click', () => { store.set('ack', 1); dlg.close(); });
    document.getElementById('disclaimer-open').addEventListener('click', () => dlg.showModal());
    if (!store.get('ack', 0) && dlg.showModal) dlg.showModal();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
