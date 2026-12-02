/* Token Radar dashboard.
   Reads window.RADAR (written beside dashboard/ by the entry program) and
   renders the ranked board, filters, and a per-protocol detail view.
   Client-side only: no network requests, no external resources. */
(function () {
  'use strict';

  var DATA = window.RADAR || null;
  var board = document.getElementById('board');

  /* ---------- small helpers ---------- */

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
        if (typeof child === 'string' || typeof child === 'number') {
          node.appendChild(document.createTextNode(String(child)));
        } else if (Array.isArray(child)) {
          child.forEach(function (c) { if (c) node.appendChild(c); });
        } else {
          node.appendChild(child);
        }
      });
    }
    return node;
  }

  function num(n) {
    return typeof n === 'number' && isFinite(n) ? n : null;
  }

  function fmtMoney(n) {
    n = num(n);
    if (n === null) return 'n/a';
    var abs = Math.abs(n);
    if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (abs >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }

  function fmtMoneyFull(n) {
    n = num(n);
    if (n === null) return 'n/a';
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function fmtPct(n) {
    n = num(n);
    if (n === null) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }

  function fmtMult(n) {
    n = num(n);
    if (n === null) return 'n/a';
    return 'x' + n.toFixed(3);
  }

  function fmtAge(days) {
    days = num(days);
    if (days === null) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  function fmtDate(iso) {
    return typeof iso === 'string' && iso ? iso : 'unknown';
  }

  function chainsLabel(chains, limit) {
    if (!Array.isArray(chains) || chains.length === 0) return 'no chain listed';
    var shown = chains.slice(0, limit || 2);
    var rest = chains.length - shown.length;
    return shown.join(', ') + (rest > 0 ? ' +' + rest + ' more' : '');
  }

  /* ---------- state ---------- */

  var state = {
    q: '',
    category: 'all',
    tab: 'all',          // 'all' | 'watchlist' | 'live'
    sort: 'implied',     // 'implied' | 'tvl' | 'change' | 'age'
    selected: null       // slug of the protocol in the detail view
  };

  function rows() {
    return Array.isArray(DATA.rows) ? DATA.rows : [];
  }

  function liveRows() {
    return Array.isArray(DATA.live) ? DATA.live : [];
  }

  function model() {
    return DATA.model || {};
  }

  function boardSize() {
    return num(DATA.board_size) || rows().length;
  }

  function watchlistSize() {
    if (num(DATA.watchlist_size) !== null) return DATA.watchlist_size;
    return rows().filter(function (r) { return r.watchlist; }).length;
  }

  function liveSize() {
    return num(DATA.live_size) || liveRows().length;
  }

  function totalImplied() {
    return rows().reduce(function (sum, r) {
      var v = num(r.implied_value_usd);
      return sum + (v === null ? 0 : v);
    }, 0);
  }

  function maxImplied() {
    var m = 0;
    rows().forEach(function (r) {
      var v = num(r.implied_value_usd);
      if (v !== null && v > m) m = v;
    });
    return m || 1;
  }

  /* ---------- the model, recomputed in-page ---------- */

  // The entry's own arithmetic, from the row's figures: implied value is TVL
  // times the category multiple times the growth, maturity and chain
  // multipliers. The page multiplies the same numbers the program wrote, so
  // the detail view visibly checks the board's figure.
  // The multipliers live under row.model (the program's model breakdown),
  // with a flat field as a fallback. Never read them off the row directly.
  function rowModel(row) { return (row && row.model) || {}; }
  function mult(row, key) {
    var m = rowModel(row);
    return num(m[key] !== undefined && m[key] !== null ? m[key] : row[key]);
  }
  function derivedChain(row) {
    var n = Array.isArray(row.chains) ? row.chains.length : 0;
    return 1 + 0.03 * Math.min(Math.max(n - 1, 0), 5);
  }
  function recomputeImplied(row) {
    var tvl = num(row.tvl_usd);
    var cat = mult(row, 'category_multiple');
    // Growth, maturity and chain are re-derived from the row's raw figures
    // (the stored multipliers are rounded to 4 decimals, so multiplying them
    // back does not reproduce the board's figure to the dollar).
    var growth = derivedGrowth(row).value;
    var maturity = derivedMaturity(row).value;
    var chain = derivedChain(row);
    if (tvl === null || cat === null || growth === null || maturity === null || chain === null) return null;
    return Math.round(tvl * cat * growth * maturity * chain);
  }

  // Derivation of the growth multiplier from the raw 7-day change, using the
  // model's own floor, cap and weight. Shown next to the stored multiplier
  // so the reader can see where it comes from.
  function derivedGrowth(row) {
    var m = model();
    var change = num(row.change_7d);
    if (change === null) change = 0;
    var floor = num(m.growth_floor); if (floor === null) floor = -50;
    var cap = num(m.growth_cap); if (cap === null) cap = 50;
    var weight = num(m.growth_weight); if (weight === null) weight = 1;
    var clamped = Math.min(cap, Math.max(floor, change));
    return { clamped: clamped, value: 1 + (clamped / 100) * weight, weight: weight };
  }

  function derivedMaturity(row) {
    var m = model();
    var age = num(row.age_days);
    if (age === null) age = num(m.unknown_age_days);
    if (age === null) age = 0;
    var floor = num(m.maturity_floor); if (floor === null) floor = 0.5;
    var range = num(m.maturity_range); if (range === null) range = 0.5;
    var days = num(m.maturity_days); if (days === null) days = 730;
    var capped = Math.min(Math.max(age, 0), days);
    return { ageUsed: age, capped: capped, value: floor + (capped / days) * range };
  }

  function categoryInfo(category) {
    var multiples = model().category_multiples || {};
    var entry = multiples[category] || null;
    if (entry) return { multiple: num(entry.multiple), sample: num(entry.sample_n) };
    return { multiple: num(model().global_multiple), sample: null };
  }

  /* ---------- filtering and sorting ---------- */

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var list = rows().filter(function (r) {
      if (state.tab === 'watchlist' && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'tvl') { av = num(a.tvl_usd); bv = num(b.tvl_usd); }
      else if (key === 'change') { av = num(a.change_7d); bv = num(b.change_7d); }
      else if (key === 'age') { av = num(a.age_days); bv = num(b.age_days); }
      else { av = num(a.implied_value_usd); bv = num(b.implied_value_usd); }
      if (av === null) av = -Infinity;
      if (bv === null) bv = -Infinity;
      if (av < bv) return 1;
      if (av > bv) return -1;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function allCategories() {
    var set = {};
    rows().concat(liveRows()).forEach(function (r) {
      set[r.category || 'Uncategorised'] = true;
    });
    return Object.keys(set).sort();
  }

  /* ---------- deep links ---------- */

  function readDeepLink() {
    var params = new URLSearchParams(window.location.search || '');
    var tab = params.get('tab');
    if (tab === 'watchlist' || tab === 'all' || tab === 'live') state.tab = tab;
    var cat = params.get('category');
    if (cat) state.category = cat;
    var proto = params.get('protocol');
    if (proto) state.selected = proto;
    var hash = (window.location.hash || '').replace(/^#/, '');
    if (hash.indexOf('detail-') === 0) state.selected = decodeURIComponent(hash.slice(7));
  }

  function syncHash() {
    var target = state.selected ? '#detail-' + encodeURIComponent(state.selected) : window.location.pathname + window.location.search;
    try {
      window.history.replaceState(null, '', target);
    } catch (e) { /* history unavailable; the view still renders */ }
  }

  /* ---------- sections ---------- */

  function masthead() {
    return h('header', { class: 'masthead' }, [
      h('div', { class: 'brand' }, [
        h('span', { class: 'dot', 'aria-hidden': 'true' }),
        h('span', { class: 'wordmark', text: 'Token Radar' })
      ]),
      h('div', { class: 'meta-line' }, [
        h('span', null, [h('b', { text: 'Snapshot ' }), fmtDate(DATA.as_of)]),
        h('span', null, [h('b', { text: 'Source ' }), 'DefiLlama protocol index']),
        h('span', null, [h('b', { text: 'Model ' }), String(DATA.model_version || 'radar-2')])
      ])
    ]);
  }

  function intro() {
    return h('section', { class: 'intro' }, [
      h('div', null, [
        h('h1', { text: 'Protocols with no token yet, ranked by implied value' }),
        h('p', { class: 'lede', text: 'Token Radar ranks protocols that record no token by what a token might be worth, if one ever launched. The board is scored from a single frozen snapshot — nothing here is live, and an implied value is a model, not a price.' })
      ]),
      h('div', { class: 'stat-grid' }, [
        h('div', { class: 'stat' }, [h('span', { text: 'Protocols on the board' }), h('b', { text: String(boardSize()) })]),
        h('div', { class: 'stat' }, [h('span', { text: 'On the watchlist' }), h('b', { text: String(watchlistSize()) + ' of ' + String(boardSize()) })]),
        h('div', { class: 'stat' }, [h('span', { text: 'Already trading (set aside)' }), h('b', { text: String(liveSize()) })]),
        h('div', { class: 'stat' }, [h('span', { text: 'Total implied value, board' }), h('b', { class: 'gold', text: fmtMoney(totalImplied()) })])
      ])
    ]);
  }

  function modelExplainer() {
    var m = model();
    var global = num(m.global_multiple);
    var catCount = Object.keys(m.category_multiples || {}).length;
    var formula = 'implied value = TVL x category multiple x growth multiplier x maturity multiplier x chain multiplier';
    return h('section', { class: 'model', 'aria-label': 'How implied value is computed' }, [
      h('h2', { text: 'How implied value is computed' }),
      h('p', { class: 'formula' }, [h('span', { class: 'gold', text: formula })]),
      h('p', { text: 'The category multiple is the median market-cap-to-TVL ratio of token-bearing protocols in the same category, computed from this snapshot. The growth multiplier rewards a rising 7-day TVL and penalises a falling one. The maturity multiplier grows with how long the protocol has run with no token. The chain multiplier adjusts for where the protocol lives. Every protocol is scored by the same function; no name is special-cased.' }),
      h('dl', null, [
        h('div', null, [h('dt', { text: 'Global multiple (all categories)' }), h('dd', { text: global === null ? 'n/a' : 'x' + global.toFixed(3) })]),
        h('div', null, [h('dt', { text: 'Categories with their own multiple' }), h('dd', { text: String(catCount) })]),
        h('div', null, [h('dt', { text: 'Growth weight' }), h('dd', { text: num(m.growth_weight) === null ? 'n/a' : String(m.growth_weight) })]),
        h('div', null, [h('dt', { text: 'Maturity window' }), h('dd', { text: num(m.maturity_days) === null ? 'n/a' : String(m.maturity_days) + ' days' })])
      ]),
      h('p', { class: 'disclaimer', text: "Implied value is this entry's own claim from the snapshot's figures. A protocol 'records no token' in DefiLlama's data — that is not proof it has none." })
    ]);
  }

  function controls() {
    var search = h('input', {
      type: 'search', id: 'search', placeholder: 'Search name, slug, category or chain',
      value: state.q, 'aria-label': 'Search the board'
    });
    search.addEventListener('input', function () { state.q = search.value; render(); });

    var select = h('select', { id: 'category', 'aria-label': 'Filter by category' }, [
      h('option', { value: 'all', text: 'All categories' })
    ].concat(allCategories().map(function (c) {
      var opt = h('option', { value: c, text: c });
      if (c === state.category) opt.selected = true;
      return opt;
    })));
    select.addEventListener('change', function () { state.category = select.value; render(); });

    var sort = h('select', { id: 'sort', 'aria-label': 'Sort the board' }, [
      h('option', { value: 'implied', text: 'Implied value' }),
      h('option', { value: 'tvl', text: 'TVL' }),
      h('option', { value: 'change', text: '7-day change' }),
      h('option', { value: 'age', text: 'Age' })
    ]);
    sort.value = state.sort;
    sort.addEventListener('change', function () { state.sort = sort.value; render(); });

    function tabButton(tab, label) {
      var btn = h('button', {
        type: 'button',
        'aria-pressed': state.tab === tab ? 'true' : 'false',
        text: label,
        onclick: function () { state.tab = tab; render(); }
      });
      return btn;
    }

    var shown = state.tab === 'live' ? liveRows().length : visibleRows().length;
    var countText = state.tab === 'live'
      ? shown + ' live-token protocols'
      : shown + ' of ' + boardSize() + ' protocols shown';

    return h('div', { class: 'controls' }, [
      h('div', { class: 'control' }, [h('label', { for: 'search', text: 'Search' }), search]),
      h('div', { class: 'control' }, [h('label', { for: 'category', text: 'Category' }), select]),
      h('div', { class: 'control' }, [h('label', { for: 'sort', text: 'Sort by' }), sort]),
      h('div', { class: 'control' }, [
        h('label', { text: 'Show' }),
        h('div', { class: 'tabs', role: 'group', 'aria-label': 'Board tabs' }, [
          tabButton('all', 'All ' + boardSize()),
          tabButton('watchlist', 'Watchlist only'),
          tabButton('live', 'Already trades')
        ])
      ]),
      h('span', { class: 'row-count', text: countText })
    ]);
  }

  function changeCell(change) {
    var v = num(change);
    if (v === null) return h('td', { class: 'num flat', text: 'n/a' });
    return h('td', { class: 'num ' + (v > 0 ? 'up' : v < 0 ? 'down' : 'flat'), text: fmtPct(v) });
  }

  function boardTable() {
    var list = visibleRows();
    if (list.length === 0) {
      return h('div', { class: 'panel' }, [
        h('div', { class: 'empty' }, [
          h('h2', { text: 'No protocol matches that filter' }),
          h('p', { text: 'Clear the search, pick another category, or switch tabs to see the board again.' }),
          h('button', {
            class: 'btn primary', type: 'button', text: 'Clear filters',
            onclick: function () { state.q = ''; state.category = 'all'; state.tab = 'all'; render(); }
          })
        ])
      ]);
    }
    var top = maxImplied();
    var tbody = h('tbody');
    list.forEach(function (r) {
      var pct = Math.max(2, Math.round((num(r.implied_value_usd) || 0) / top * 100));
      var tr = h('tr', {
        tabindex: '0',
        class: state.selected === r.slug ? 'selected' : null,
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); }
        }
      }, [
        h('td', { class: 'num rank-cell', text: String(num(r.rank) === null ? '—' : r.rank) }),
        h('td', null, [
          h('div', { class: 'proto' }, [
            h('b', { text: r.name || r.slug || 'Unnamed protocol' }),
            h('span', { class: 'slug', text: r.slug || '' })
          ])
        ]),
        h('td', { text: r.category || 'Uncategorised' }),
        h('td', { class: 'chains', text: chainsLabel(r.chains, 2) }),
        h('td', { class: 'num', text: fmtMoney(r.tvl_usd) }),
        changeCell(r.change_7d),
        h('td', { class: 'num', text: fmtAge(r.age_days) }),
        h('td', null, [
          h('div', { class: 'implied-cell' }, [
            h('div', { class: 'bar', 'aria-hidden': 'true' }, [h('i', { style: 'width:' + pct + '%' })]),
            h('span', { class: 'num', text: fmtMoney(r.implied_value_usd) })
          ])
        ]),
        h('td', null, [r.watchlist ? h('span', { class: 'badge watch', text: 'watchlist' }) : h('span', { class: 'badge', text: 'pre-token' })])
      ]);
      tbody.appendChild(tr);
    });
    return h('div', { class: 'panel' }, [
      h('div', { class: 'table-scroll' }, [
        h('table', null, [
          h('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model breakdown and farm plan.' }),
          h('thead', null, [h('tr', null, [
            h('th', { scope: 'col', text: 'Rank' }),
            h('th', { scope: 'col', text: 'Protocol' }),
            h('th', { scope: 'col', text: 'Category' }),
            h('th', { scope: 'col', text: 'Chains' }),
            h('th', { scope: 'col', text: 'TVL' }),
            h('th', { scope: 'col', text: '7d' }),
            h('th', { scope: 'col', text: 'Age' }),
            h('th', { scope: 'col', text: 'Implied value' }),
            h('th', { scope: 'col', text: 'Status' })
          ])]),
          tbody
        ])
      ])
    ]);
  }

  function liveTable() {
    var list = liveRows();
    if (list.length === 0) {
      return h('div', { class: 'panel' }, [
        h('div', { class: 'empty' }, [
          h('h2', { text: 'No live-token protocols in this snapshot' }),
          h('p', { text: 'The snapshot carries no protocol whose token already trades.' })
        ])
      ]);
    }
    var tbody = h('tbody');
    list.forEach(function (r) {
      tbody.appendChild(h('tr', null, [
        h('td', null, [h('span', { class: 'badge live', text: 'already trades' })]),
        h('td', null, [
          h('div', { class: 'proto' }, [
            h('b', { text: r.name || r.slug || 'Unnamed protocol' }),
            h('span', { class: 'slug', text: r.slug || '' })
          ])
        ]),
        h('td', { text: r.category || 'Uncategorised' }),
        h('td', { class: 'chains', text: chainsLabel(r.chains, 2) }),
        h('td', { class: 'num', text: fmtMoney(r.tvl_usd) }),
        h('td', { class: 'num', text: fmtMoney(r.mcap_usd) }),
        changeCell(r.change_7d)
      ]));
    });
    return h('div', { class: 'panel' }, [
      h('div', { class: 'table-scroll' }, [
        h('table', null, [
          h('caption', { text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          h('thead', null, [h('tr', null, [
            h('th', { scope: 'col', text: 'Token' }),
            h('th', { scope: 'col', text: 'Protocol' }),
            h('th', { scope: 'col', text: 'Category' }),
            h('th', { scope: 'col', text: 'Chains' }),
            h('th', { scope: 'col', text: 'TVL' }),
            h('th', { scope: 'col', text: 'Market cap' }),
            h('th', { scope: 'col', text: '7d' })
          ])]),
          tbody
        ])
      ])
    ]);
  }

  /* ---------- detail view ---------- */

  function openDetail(slug) {
    state.selected = slug;
    syncHash();
    render();
    var detail = document.getElementById('detail');
    if (detail && typeof detail.scrollIntoView === 'function') detail.scrollIntoView();
  }

  function closeDetail() {
    state.selected = null;
    syncHash();
    render();
  }

  function detailView() {
    var row = rows().filter(function (r) { return r.slug === state.selected; })[0];
    if (!row) {
      return h('section', { class: 'detail', id: 'detail' }, [
        h('div', { class: 'detail-top' }, [
          h('div', null, [
            h('h2', { text: 'Protocol not found' }),
            h('p', { class: 'sub', text: 'No protocol with slug "' + state.selected + '" is on this board.' })
          ]),
          h('button', { class: 'btn', type: 'button', text: 'Back to the board', onclick: closeDetail })
        ])
      ]);
    }

    var m = model();
    var cat = categoryInfo(row.category);
    var growth = derivedGrowth(row);
    var maturity = derivedMaturity(row);
    var recomputed = recomputeImplied(row);
    var stored = num(row.implied_value_usd);
    var match = recomputed !== null && stored !== null && recomputed === stored;
    var steps = Array.isArray(row.farm_steps) ? row.farm_steps : [];

    var facts = [
      ['Rank', num(row.rank) === null ? '—' : '#' + row.rank + ' of ' + boardSize()],
      ['TVL', fmtMoneyFull(row.tvl_usd)],
      ['7-day change', fmtPct(row.change_7d)],
      ['Listed', fmtDate(row.listed_at)],
      ['Age with no token', fmtAge(row.age_days)],
      ['Chains', Array.isArray(row.chains) && row.chains.length ? row.chains.join(', ') : 'no chain listed'],
      ['Category', row.category || 'Uncategorised'],
      ['Token status', 'records no token']
    ];

    var breakdown = [
      ['TVL', fmtMoneyFull(row.tvl_usd)],
      ['Category multiple (' + (row.category || 'Uncategorised') + ')' + (cat.sample !== null ? ' — median of ' + cat.sample + ' token-bearing protocols' : ' — global multiple'), fmtMult(mult(row, 'category_multiple'))],
      ['Growth multiplier — 7d ' + fmtPct(row.change_7d) + ', clamped to ' + growth.clamped.toFixed(2) + '%, weight ' + growth.weight, fmtMult(mult(row, 'growth_multiplier')) + ' (derived ' + fmtMult(growth.value) + ')'],
      ['Maturity multiplier — age ' + fmtAge(row.age_days) + ' (uses ' + maturity.ageUsed + ' days)', fmtMult(mult(row, 'maturity_multiplier')) + ' (derived ' + fmtMult(maturity.value) + ')'],
      ['Chain multiplier', fmtMult(mult(row, 'chain_multiplier')) + ' (derived ' + fmtMult(derivedChain(row)) + ')'],
      ['Recomputed implied value', recomputed === null ? 'n/a' : fmtMoneyFull(recomputed)],
      ['Implied value on the board', fmtMoneyFull(row.implied_value_usd)]
    ];

    var stepList;
    if (steps.length === 0) {
      stepList = h('p', { class: 'note', text: 'No farm plan was written for this protocol in the snapshot.' });
    } else {
      stepList = h('ol', { class: 'steps' }, steps.map(function (s) {
        return h('li', { text: String(s) });
      }));
    }

    return h('section', { class: 'detail', id: 'detail', 'aria-label': 'Protocol detail' }, [
      h('div', { class: 'detail-top' }, [
        h('div', null, [
          h('span', { class: 'crumb', text: 'Rank ' + (num(row.rank) === null ? '—' : row.rank) + ' of ' + boardSize() + (row.watchlist ? ' · on the watchlist' : '') }),
          h('h2', { text: row.name || row.slug || 'Unnamed protocol' }),
          h('p', { class: 'sub', text: (row.slug || '') + ' · ' + (row.category || 'Uncategorised') + ' · ' + chainsLabel(row.chains, 99) })
        ]),
        h('button', { class: 'btn', type: 'button', text: 'Back to the board', onclick: closeDetail })
      ]),
      h('div', { class: 'detail-grid' }, facts.map(function (f) {
        return h('div', { class: 'fact-box' }, [
          h('div', { class: 'k', text: f[0] }),
          h('div', { class: 'v' + (f[0] === 'Token status' ? ' gold' : ''), text: f[1] })
        ]);
      })),
      h('div', null, [
        h('h3', { text: 'Model breakdown — recomputed in this page' }),
        h('div', { class: 'breakdown' }, breakdown.map(function (b, i) {
          var last = i === breakdown.length - 1;
          return h('div', { class: 'rowline' + (last ? ' total' : ''), }, [
            h('span', { class: 'k', text: b[0] }),
            h('span', { class: 'v', text: b[1] })
          ]);
        })),
        h('p', { class: 'check ' + (match ? 'match' : 'mismatch'), text: match
          ? 'The page recomputes ' + fmtMoneyFull(recomputed) + ' from this row’s own figures — the same number the board carries.'
          : 'The page recomputes ' + (recomputed === null ? 'n/a' : fmtMoneyFull(recomputed)) + ' from this row’s figures, which does not match the board’s ' + fmtMoneyFull(stored) + '. Treat the board figure with care.' })
      ]),
      h('p', { class: 'note', text: 'This protocol records no token in DefiLlama’s data. That is not proof it has none — a token could exist that the snapshot does not record, and a token may never launch.' }),
      h('div', null, [
        h('h3', { text: 'Farm plan' }),
        h('p', { class: 'note', text: 'A generic plan for this category and size. Each step lists its cost and time. Nothing here is financial advice, and no step needs a seed phrase or a private key.' }),
        stepList
      ])
    ]);
  }

  /* ---------- footer ---------- */

  function pageFooter() {
    return h('footer', { class: 'page-foot' }, [
      h('p', null, [
        h('b', { text: 'Data source: ' }),
        'DefiLlama protocol snapshot as of ' + fmtDate(DATA.as_of) + ', sealed and frozen — not live. Figures are the snapshot’s own, dated ' + fmtDate(DATA.as_of) + '.'
      ]),
      h('p', null, [
        h('b', { text: 'Entry: ' }),
        'Token Radar, a make.fun bounty entry by Risman. Implied values are the entry’s own model, not a promise that any token will launch or be worth anything.'
      ]),
      h('p', null, [
        h('b', { text: 'No network: ' }),
        'This page makes no requests. Every figure it shows ships inside the data file beside it.'
      ])
    ]);
  }

  /* ---------- render ---------- */

  function render() {
    board.textContent = '';
    var shell = h('div', { class: 'wrap' });
    shell.appendChild(masthead());
    shell.appendChild(intro());
    shell.appendChild(modelExplainer());
    if (state.selected) {
      shell.appendChild(detailView());
    } else {
      shell.appendChild(controls());
      shell.appendChild(state.tab === 'live' ? liveTable() : boardTable());
    }
    shell.appendChild(pageFooter());
    board.appendChild(shell);
    board.setAttribute('aria-busy', 'false');
  }

  function missingData() {
    board.textContent = '';
    board.appendChild(h('div', { class: 'missing' }, [
      h('h1', { text: 'Token Radar' }),
      h('p', { text: 'The snapshot data did not load. This page reads its figures from the data file beside it, and that file is missing or empty — nothing is rendered rather than showing invented numbers.' })
    ]));
    board.setAttribute('aria-busy', 'false');
  }

  readDeepLink();
  if (DATA && (Array.isArray(DATA.rows) || Array.isArray(DATA.live))) {
    render();
  } else {
    missingData();
  }

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) closeDetail();
  });
})();
