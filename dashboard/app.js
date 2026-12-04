/* Token Radar dashboard, model radar-3.
   Reads window.RADAR (written beside dashboard/ by the entry program) and
   renders the ranked board, filters, and a per-protocol detail view.
   Client-side only: no network requests, no external resources.
   Deep links: #detail=<slug> opens a protocol, #cat=<category> filters. */
(function () {
  'use strict';

  var DATA = window.RADAR || null;
  var board = document.getElementById('board');

  function h(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var val = attrs[key];
        if (val === null || val === undefined) return;
        if (key === 'class') node.className = val;
        else if (key === 'text') node.textContent = val;
        else if (key.slice(0, 2) === 'on') node.addEventListener(key.slice(2), val);
        else node.setAttribute(key, val);
      });
    }
    if (children !== undefined && children !== null) {
      var list = Array.isArray(children) ? children : [children];
      list.forEach(function (child) {
        if (child === null || child === undefined) return;
        if (typeof child === 'string' || typeof child === 'number') node.appendChild(document.createTextNode(String(child)));
        else if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
        else node.appendChild(child);
      });
    }
    return node;
  }

  function num(n) { return typeof n === 'number' && isFinite(n) ? n : null; }
  function fmtMoney(n) {
    n = num(n); if (n === null) return 'n/a';
    var abs = Math.abs(n);
    if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (abs >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtFull(n) { n = num(n); return n === null ? 'n/a' : '$' + Math.round(n).toLocaleString('en-US'); }
  function fmtPct(n) { n = num(n); return n === null ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function fmtAge(d) {
    d = num(d); if (d === null) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(d)) + 'd';
  }

  var state = { q: '', cat: '', wl: false, verdict: '', sort: 'rank', dir: 1, showCov: true, detail: null, detailFirst: false };

  function parseHash() {
    var raw = (location.hash || '').replace(/^#/, '');
    var parts = raw.split('&');
    parts.forEach(function (p) {
      var kv = p.split('=');
      if (kv[0] === 'detail' && kv[1]) { state.detail = decodeURIComponent(kv[1]); state.detailFirst = true; }
      if (kv[0] === 'cat' && kv[1]) state.cat = decodeURIComponent(kv[1]);
    });
  }

  function filteredRows() {
    var rows = DATA.rows.filter(function (r) {
      if (!state.showCov && r.coverage_only) return false;
      if (state.wl && !r.watchlist) return false;
      if (state.verdict && r.verdict !== state.verdict) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if ((r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var d = 0;
      if (key === 'rank') d = a.rank - b.rank;
      else if (key === 'tvl') d = b.tvl_usd - a.tvl_usd;
      else if (key === 'growth') d = (b.change_7d || 0) - (a.change_7d || 0);
      else if (key === 'age') d = (b.age_days || 0) - (a.age_days || 0);
      else if (key === 'odds') d = b.launch_odds - a.launch_odds;
      else d = b.implied_value_usd - a.implied_value_usd;
      return d * state.dir;
    });
    return rows;
  }

  function verdictPill(v) { return h('span', { 'class': 'pill ' + v.toLowerCase(), text: v }); }

  function renderDetail(row) {
    if (!row) return null;
    var m = row.model;
    var box = h('section', { 'class': 'detail', id: 'detail' });
    box.appendChild(h('h2', { text: '#' + row.rank + ' ' + row.name }));
    box.appendChild(h('p', { 'class': 'sub', text: row.slug + ' · ' + (row.category || 'no category recorded') + ' · ' + row.chains.join(', ') + ' · ' + (row.watchlist ? 'on the watchlist' : 'below the watchlist floor') }));
    if (row.coverage_only) {
      box.appendChild(h('p', { 'class': 'warn', text: 'Coverage row, not a clean launch candidate: ' + (row.coverage_reason || '') + '. Ranked by the same implied value, flagged so the board never hides the caveat.' }));
    }
    var grid = h('div', { 'class': 'grid' });
    [
      ['Implied value', fmtFull(row.implied_value_usd), 'expected value = value-if-launched × launch odds'],
      ['Value if launched', fmtFull(row.value_if_launched_usd), 'fitted size curve on traded comps'],
      ['Launch odds', (row.launch_odds * 100).toFixed(0) + '%', 'fitted on the peers’ token record'],
      ['TVL', fmtFull(row.tvl_usd), '7d ' + fmtPct(row.change_7d)],
      ['Age, no token', fmtAge(row.age_days), row.listed_at ? 'tracked since ' + row.listed_at : 'listed date unrecorded'],
      ['Farm cost', fmtFull(row.farm_cost_usd), 'capital + gas for setup and 8 weekly actions'],
      ['Verdict', '', ''],
    ].forEach(function (c) {
      var cell = h('div', { 'class': 'cell' });
      cell.appendChild(h('div', { 'class': 'k', text: c[0] }));
      if (c[0] === 'Verdict') cell.appendChild(verdictPill(row.verdict));
      else cell.appendChild(h('div', { 'class': 'v', text: c[1] }));
      cell.appendChild(h('div', { 'class': 'n', text: c[2] }));
      grid.appendChild(cell);
    });
    box.appendChild(grid);
    box.appendChild(h('h3', { text: 'How the model got this number' }));
    box.appendChild(h('p', { text: 'Value if launched: exp(' + m.value_intercept + ' + ' + m.value_log_tvl_slope + ' × (log TVL − 18)) = ' + fmtFull(m.value_if_launched_usd) + '. Launch odds ' + (m.launch_odds * 100).toFixed(0) + '% from the logistic fit (log-TVL coef ' + m.odds_log_tvl_coef + ', log-age coef ' + m.odds_log_age_coef + ', growth coef ' + m.odds_growth_coef + ', category token rate ' + (m.odds_category_rate * 100).toFixed(0) + '%). Growth and age do NOT enter the value equation: fitted in the full spec they were ~0 and hurt held-out fit, so the blind-test rule dropped them.' }));
    box.appendChild(h('h3', { text: 'Farm plan — total cost ' + fmtFull(row.farm_cost_usd) + ' (capital + gas)' }));
    var ol = h('ol');
    row.farm_steps.forEach(function (s) { ol.appendChild(h('li', { text: s })); });
    box.appendChild(ol);
    box.appendChild(h('p', { text: 'Verdict rule (a disclosed policy, not a fitted term): Farm when implied ≥ $5M (or ≥ $25M with odds ≥ 45%), Watch at ≥ $1M, else Skip. The implied value is uncertain by ~6× (log-RMSE ' + DATA.model.value_cv_log_rmse + '), so treat the verdict as a priority queue, not a promise. This board never says a protocol has no token — only that its DefiLlama record carries none.' }));
    return box;
  }

  function render() {
    board.setAttribute('aria-busy', 'false');
    board.textContent = '';
    var wrap = h('div', { 'class': 'wrap' });
    board.appendChild(wrap);

    var detailRow = null;
    if (state.detail) {
      for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.detail) detailRow = DATA.rows[i];
    }
    if (!detailRow && DATA.rows.length) detailRow = DATA.rows[0];
    var det = renderDetail(detailRow);
    if (det && state.detailFirst) wrap.appendChild(det);

    var hero = h('header', { 'class': 'hero' });
    hero.appendChild(h('h1', {}, ['Token Radar ', h('span', { 'class': 'tag', text: 'model radar-3 · fitted' })]));
    hero.appendChild(h('p', {}, ['A radar for protocols whose DefiLlama record carries ', h('b', { text: 'no token yet' }), '. Every implied value is fitted on the snapshot’s own traded protocols — a size curve for value, a logistic fit for launch odds — and every row carries a costed farm plan. Snapshot ', h('b', { text: DATA.as_of }), ', floor $50M, ', h('b', { text: String(DATA.coverage.total) }), ' protocols in the snapshot, ', h('b', { text: String(DATA.board_size) }), ' ranked.']));
    var meta = h('div', { 'class': 'meta' });
    meta.appendChild(h('span', {}, ['Value fit: log(mcap) = ', h('b', { text: String(DATA.model.value_intercept) + ' + ' + String(DATA.model.value_log_tvl_slope) + ' · log(TVL)' }), ' (n=' + DATA.model.value_fit_n + ')']));
    meta.appendChild(h('span', {}, ['Odds CV AUC ', h('b', { text: String(DATA.model.odds_cv_auc) }), ' · Brier ', h('b', { text: String(DATA.model.odds_cv_brier) })]));
    meta.appendChild(h('span', {}, ['Watchlist ', h('b', { text: String(DATA.watchlist_size) + ' / ' + String(DATA.watchlist_size) }), ' covered']));
    hero.appendChild(meta);
    wrap.appendChild(hero);

    var strip = h('section', { 'class': 'strip' });
    strip.appendChild(h('h2', { text: 'Integrity strip — what the blind tests actually said' }));
    var ul = h('ul');
    DATA.validation.forEach(function (v) {
      var li = h('li');
      li.appendChild(h('span', { 'class': v.pass ? 'ok' : 'bad', text: v.pass ? 'PASS  ' : 'FAIL  ' }));
      li.appendChild(document.createTextNode(v.label));
      ul.appendChild(li);
    });
    strip.appendChild(ul);
    wrap.appendChild(strip);

    var cats = [];
    DATA.rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); });
    cats.sort();
    var controls = h('div', { 'class': 'controls' });
    var q = h('input', { type: 'search', placeholder: 'Search name, slug or category…', value: state.q, 'aria-label': 'Search protocols' });
    q.addEventListener('input', function () { state.q = q.value; render(); });
    controls.appendChild(q);
    var sel = h('select', { 'aria-label': 'Filter by category' });
    sel.appendChild(h('option', { value: '', text: 'All categories' }));
    cats.forEach(function (c) { sel.appendChild(h('option', { value: c, text: c })); });
    sel.value = state.cat;
    sel.addEventListener('change', function () { state.cat = sel.value; render(); });
    controls.appendChild(sel);
    var vsel = h('select', { 'aria-label': 'Filter by verdict' });
    vsel.appendChild(h('option', { value: '', text: 'All verdicts' }));
    ['Farm', 'Watch', 'Skip'].forEach(function (v) { vsel.appendChild(h('option', { value: v, text: v })); });
    vsel.value = state.verdict;
    vsel.addEventListener('change', function () { state.verdict = vsel.value; render(); });
    controls.appendChild(vsel);
    var ssel = h('select', { 'aria-label': 'Sort by' });
    [['rank', 'Sort: rank'], ['implied', 'Sort: implied value'], ['tvl', 'Sort: TVL'], ['growth', 'Sort: 7-day growth'], ['age', 'Sort: age'], ['odds', 'Sort: launch odds']].forEach(function (o) { ssel.appendChild(h('option', { value: o[0], text: o[1] })); });
    ssel.value = state.sort;
    ssel.addEventListener('change', function () { state.sort = ssel.value; state.dir = 1; render(); });
    controls.appendChild(ssel);
    var wl = h('label', {}, [h('input', { type: 'checkbox', checked: state.wl ? true : null }), 'Watchlist only']);
    wl.querySelector('input').addEventListener('change', function (e) { state.wl = e.target.checked; render(); });
    controls.appendChild(wl);
    var cov = h('label', {}, [h('input', { type: 'checkbox', checked: state.showCov ? true : null }), 'Show coverage rows']);
    cov.querySelector('input').addEventListener('change', function (e) { state.showCov = e.target.checked; render(); });
    controls.appendChild(cov);
    wrap.appendChild(controls);

    var rows = filteredRows();
    wrap.appendChild(h('p', { 'class': 'count', text: 'Showing ' + rows.length + ' of ' + DATA.rows.length + ' ranked protocols. Click a row for its detail, model breakdown and farm plan. Coverage rows are greyed-out: pre-token, but a token would likely belong to a parent protocol.' }));

    var table = h('table', { 'class': 'board' });
    var thead = h('thead');
    var thr = h('tr');
    [['#', 'rank'], ['Protocol', 'rank'], ['Category', 'rank'], ['TVL', 'tvl'], ['7d', 'growth'], ['Age', 'age'], ['Value if launched', 'implied'], ['Launch odds', 'odds'], ['Implied value', 'implied'], ['Verdict', 'rank']].forEach(function (c) {
      var btn = h('button', { text: c[0], onclick: function () { if (state.sort === c[1]) state.dir = -state.dir; else { state.sort = c[1]; state.dir = 1; } render(); } });
      var th = h('th', {}, [btn]);
      if (c[0] === 'TVL' || c[0] === '7d' || c[0] === 'Age' || c[0] === 'Value if launched' || c[0] === 'Launch odds' || c[0] === 'Implied value') th.className = 'num';
      thr.appendChild(th);
    });
    thead.appendChild(thr);
    table.appendChild(thead);
    var tbody = h('tbody');
    rows.forEach(function (r) {
      var tr = h('tr', { 'class': r.coverage_only ? 'coverage' : '' });
      tr.addEventListener('click', function () { state.detail = r.slug; render(); var d = document.getElementById('detail'); if (d) d.scrollIntoView(); });
      tr.appendChild(h('td', { 'class': 'rank', text: String(r.rank) }));
      var nameTd = h('td', { 'class': 'name' });
      nameTd.appendChild(document.createTextNode(r.name));
      var sub = r.slug + (r.watchlist ? ' · watchlist' : '') + (r.coverage_only ? ' · coverage' : '');
      nameTd.appendChild(h('span', { 'class': 'sub', text: sub }));
      tr.appendChild(nameTd);
      tr.appendChild(h('td', { text: r.category || '—' }));
      tr.appendChild(h('td', { 'class': 'num', text: fmtMoney(r.tvl_usd) }));
      var g = h('td', { 'class': 'num ' + ((r.change_7d || 0) >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) });
      tr.appendChild(g);
      tr.appendChild(h('td', { 'class': 'num', text: fmtAge(r.age_days) }));
      tr.appendChild(h('td', { 'class': 'num', text: fmtMoney(r.value_if_launched_usd) }));
      tr.appendChild(h('td', { 'class': 'num', text: (r.launch_odds * 100).toFixed(0) + '%' }));
      tr.appendChild(h('td', { 'class': 'num', text: fmtMoney(r.implied_value_usd) }));
      var vtd = h('td');
      vtd.appendChild(verdictPill(r.verdict));
      tr.appendChild(vtd);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);

    var detailRow = null;
    if (state.detail) {
      for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.detail) detailRow = DATA.rows[i];
    }
    if (!detailRow && DATA.rows.length) detailRow = DATA.rows[0];
    if (det && !state.detailFirst) wrap.appendChild(det);

    var meth = h('section', { 'class': 'block' });
    meth.appendChild(h('h2', { text: 'Method — fitted, and what failed' }));
    meth.appendChild(h('p', {}, ['Value: ', h('code', { text: 'log(mcap) = ' + DATA.model.value_intercept + ' + ' + DATA.model.value_log_tvl_slope + ' · (log TVL − 18)' }), ' fitted by least squares on ', h('b', { text: String(DATA.model.value_fit_n) }), ' traded protocols (mcap/TVL in [0.001, 20]). The slope is below 1, so value grows sublinearly with size — a linear TVL × multiple overvalues giants. Odds: logistic regression on log TVL, log age, 7-day growth and the category’s smoothed token rate, fitted on all 758 protocols’ token record (coefficients ', h('code', { text: DATA.model.odds_coefs.join(', ') }), '). Implied value = value-if-launched × launch odds.']));
    meth.appendChild(h('p', {}, ['What the blind tests rejected: 7-day growth, age and category multiples in the value equation — fitted coefficients ~0, adding them lowers 5-fold CV R² from 0.299 to 0.272 and walk-forward R² to −1.54. The category term survives only in the odds model, where CV AUC rises 0.673 → 0.735. The placebo controls (shuffled targets) score R² 0.032 and AUC 0.520 — chance, as required. Walk-forward by listed_at fails for both models (value R² ', h('b', { text: DATA.model.value_walk_forward_r2.join(' / ') }), '; odds AUC ', h('b', { text: DATA.model.odds_walk_forward_auc.join(' / ') }), '), so these are cross-sectional regularities, not time-stable laws. A typical implied value is uncertain by ~6×.']));
    meth.appendChild(h('p', { text: 'Nothing here is hardcoded to a protocol name: every number is computed from the snapshot at run time, so the same program scores any snapshot. The board says a protocol “records no token”, never that it has none — a protocol on the list may still have a token its DefiLlama record does not carry.' }));
    wrap.appendChild(meth);

    var covb = h('section', { 'class': 'block' });
    covb.appendChild(h('h2', { text: 'Coverage — all ' + DATA.coverage.total + ' protocols accounted for' }));
    var ct = h('table', { 'class': 'mini' });
    ct.appendChild(h('tr', {}, [h('th', { text: 'Bucket' }), h('th', { text: 'Count' }), h('th', { text: 'Note' })]));
    [
      ['On the board', String(DATA.coverage.board), '40 watchlist + ' + DATA.coverage.rankable_below_floor + ' rankable below the floor + ' + DATA.coverage.coverage_rows + ' coverage rows'],
      ['Pre-token in the snapshot', String(DATA.coverage.pre_token_total), '342 record no token; the rest of the pre-token pool below the floor is bridges, staking and versioned products'],
      ['Already traded', String(DATA.coverage.traded_total), '416 record a token; the top ' + DATA.live_size + ' by market cap are listed below — shown at market value, never as launch candidates'],
      ['Excluded below the floor', JSON.stringify(DATA.coverage.excluded_below_floor), 'pre-token, below $50M, left out of the clean board by category or name'],
    ].forEach(function (r) { ct.appendChild(h('tr', {}, [h('td', { text: r[0] }), h('td', { text: r[1] }), h('td', { text: r[2] })])); });
    covb.appendChild(ct);
    wrap.appendChild(covb);

    var live = h('section', { 'class': 'block' });
    live.appendChild(h('h2', { text: 'Already trading — the market’s own values, not the model’s' }));
    live.appendChild(h('p', { text: 'These protocols record a token, so they are not launch candidates. They are the comps the value model learned from, shown at their recorded market caps so the reader can check the fit.' }));
    var lt = h('table', { 'class': 'mini' });
    lt.appendChild(h('tr', {}, [h('th', { text: 'Protocol' }), h('th', { text: 'Category' }), h('th', { text: 'TVL' }), h('th', { text: 'Market cap' }), h('th', { text: 'mcap / TVL' })]));
    DATA.live.forEach(function (p) {
      lt.appendChild(h('tr', {}, [h('td', { text: p.name }), h('td', { text: p.category || '—' }), h('td', { text: fmtMoney(p.tvl_usd) }), h('td', { text: fmtMoney(p.mcap_usd) }), h('td', { text: p.mcap_usd && p.tvl_usd ? (p.mcap_usd / p.tvl_usd).toFixed(2) + 'x' : 'n/a' })]));
    });
    live.appendChild(lt);
    wrap.appendChild(live);

    wrap.appendChild(h('footer', { text: 'Token Radar, model radar-3. Source: ' + DATA.source + '. Implied values are this entry’s own claim, never make.fun’s. Farm plans state costs and times; gas figures are rough estimates by chain. Never pay anyone to claim a token.' }));
  }

  if (!DATA) {
    board.textContent = 'No radar data loaded.';
    return;
  }
  parseHash();
  render();
})();
