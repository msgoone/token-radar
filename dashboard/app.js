// Token Radar dashboard: sortable, filterable board + detail view.
// Data comes from data.js (window.RADAR), written by main.ts. Farm steps
// render here from the same per-category templates main.ts uses for
// board.json, so the page and the board always agree.
(function () {
  var D = window.RADAR;
  var meta = D.meta;
  // rows: [slug, name, category, chain, tvl, change7d, listedAt, implied, watch, mult, growth, age]
  var rows = D.rows.map(function (r, i) {
    return { slug: r[0], name: r[1], category: r[2] || '—', chain: r[3] || '—',
      tvl: r[4], chg: r[5], listed: r[6], implied: r[7], watch: r[8] === 1,
      mult: r[9], growth: r[10], age: r[11], rank: i + 1 };
  });
  var $ = function (id) { return document.getElementById(id); };
  var fmt$ = function (n) { return '$' + n.toLocaleString('en-US'); };
  var fmtTvl = function (n) { return n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : '$' + (n / 1e6).toFixed(1) + 'M'; };

  var TEMPLATES = {
    Lending: [
      'Deposit $100-500 USDC into {n} on {c} as collateral (gas about $0.50-2, 10 minutes of your time).',
      'Borrow 30-50% of the deposit in a stablecoin and repay it within a week (another $1-3 of gas).',
      'Hold the position for 4+ weeks and top it up if the protocol TVL keeps growing.',
      'Use the app once a week for 10 minutes so the activity reads as real usage, not a one-off.',
      'Screenshot every position and track points; exit fast if the team announces a token.'],
    Dexs: [
      'Swap $50-200 into the pool token on {n} ({c} gas about $0.50-2, 5 minutes).',
      'Add $100-300 of liquidity to the busiest pair and hold it 4+ weeks (fees earn while you wait).',
      'Trade the pair once a week in small size ($20-50) to keep volume steady.',
      'Vote or stake LP receipts if {n} offers it; record the transaction hashes.',
      'Withdraw slowly after 6 weeks; keep the receipts until any airdrop snapshot is announced.'],
    RWA: [
      'Buy $100-500 of the tokenised asset on {n} on {c} (gas about $1-3, 15 minutes).',
      'Hold the position at least 30 days; RWA rewards favour holders, not flippers.',
      'Reinvest any yield weekly back into the same vault ($1-2 gas per claim).',
      'Join the protocol Discord or forum and complete any identity check early (free, 20 minutes).',
      'Keep proof of holding; if a token is announced, claim within the first 48 hours.'],
    Yield: [
      'Deposit $100-400 into the highest-APY vault on {n} ({c} gas about $0.50-2, 10 minutes).',
      'Compound the yield weekly: claim and re-deposit ($1-2 gas each time).',
      'Split the deposit across two vaults after 2 weeks to spread smart-contract risk.',
      'Hold for 6+ weeks; short stays rarely clear airdrop minimums.',
      'Track the vault APY and TVL weekly; move out if TVL falls 30% in a week.'],
    'Risk Curators': [
      'Deposit $100-500 USDC into a {n} vault on {c} (gas about $1-3, 15 minutes).',
      'Pick the curator vault with the longest track record, not the highest APY.',
      'Leave the deposit untouched for 6+ weeks; curator points reward patience.',
      'Check the vault strategy update monthly (10 minutes) and re-allocate if it changes.',
      'Save every deposit receipt; curators snapshot early depositors first.'],
    'Onchain Capital Allocator': [
      'Allocate $100-500 to a {n} vault on {c} (gas about $1-3, 15 minutes).',
      'Read the allocator strategy note before depositing (10 minutes, free).',
      'Hold the allocation for 6+ weeks; rebalancing is the allocator job, not yours.',
      'Add a second allocation after 3 weeks if the first vault TVL is still growing.',
      'Keep the deposit receipts; allocator airdrops usually weight early capital.'],
    'Basis Trading': [
      'Deposit $100-300 USDC into {n} on {c} (gas about $1-3, 10 minutes).',
      'Open a small delta-neutral position and hold it through one funding cycle (1 week).',
      'Check the funding rate twice a week (5 minutes); close if it turns negative for 3 days.',
      'Roll the position monthly rather than closing it, to keep the history unbroken.',
      'Record entry and exit prices; basis traders are judged on consistency, not size.'],
    CeDeFi: [
      'Create the {n} account and finish any KYC early (free, 20-30 minutes).',
      'Deposit $100-500 and use one CeDeFi product on {c} (gas about $1-3).',
      'Hold the deposit 30+ days; CeDeFi points accrue daily on balance.',
      'Use a second product (earn or trade) in week 2 to broaden the footprint.',
      'Withdraw a small test amount first to confirm the off-ramp works, then the rest.'],
    'Collateral Markets': [
      'Post $100-500 of collateral on {n} on {c} (gas about $1-3, 15 minutes).',
      'Borrow less than 40% of the collateral value to stay safe from liquidation.',
      'Keep the health factor above 2.0; check it weekly (5 minutes).',
      'Hold the position 6+ weeks; collateral markets reward long-lived loans.',
      'Repay in full before any announced snapshot, then re-open if farming continues.'],
    Restaking: [
      'Restake $100-500 of ETH or LST into {n} on {c} (gas about $2-5, 15 minutes).',
      'Delegate to an operator with 99%+ uptime, not the largest one.',
      'Hold the restake for 8+ weeks; restaking points compound with time.',
      'Claim and re-restake rewards monthly ($2-4 gas per claim).',
      'Watch for slashing events weekly; move operators if one is slashed.'],
    Chain: [
      'Bridge $50-200 to {n} ({c} bridge fee about $2-5, 20 minutes).',
      'Make 2-3 transactions a week on the chain: swaps, mints or votes ($0.10-1 each).',
      'Use 3+ different apps on the chain over 4 weeks to look like a real user.',
      'Hold a small balance on the chain for 30+ days; empty wallets get filtered.',
      'Keep the seed phrase offline and the transaction history exported.'],
    Payments: [
      'Send $50-200 through {n} on {c} to a second wallet you control (fee under $1, 5 minutes).',
      'Repeat a payment weekly for 4+ weeks; payment airdrops weight repeat use.',
      'Use the payment feature for a real purchase once, not only self-transfers.',
      'Keep receipts of every payment with dates and amounts.',
      'Hold a balance in the app for 30 days; dormant accounts rarely qualify.'],
    CDP: [
      'Lock $100-500 of collateral to mint stablecoins on {n} on {c} (gas about $1-3, 15 minutes).',
      'Mint at most 40% of the collateral value to keep the position safe.',
      'Hold the CDP open for 6+ weeks and check the ratio weekly (5 minutes).',
      'Use the minted stablecoins in a low-risk pool instead of leaving them idle.',
      'Close the CDP only after any snapshot; reopening resets your history.'],
    'Stablecoin Wrapper': [
      'Wrap $100-500 into the {n} stablecoin on {c} (gas about $0.50-2, 5 minutes).',
      'Hold the wrapped balance for 30+ days; wrappers reward sticky liquidity.',
      'Use the wrapped coin in one DeFi pool to add a second activity signal.',
      'Unwrap a small test amount first to confirm the exit works.',
      'Keep the wrap receipts; wrapper airdrops snapshot holders, not traders.'],
    Insurance: [
      'Buy $50-200 of cover on {n} on {c} (premium about 1-3% of cover, 15 minutes).',
      'Hold the cover for its full term (30-90 days) instead of cancelling early.',
      'Cover a position you actually hold, so the claim path is real.',
      'Renew the cover once before expiry to show repeat demand.',
      'Save the policy document and transaction hash for any claim.'],
    'Governance Incentives': [
      'Deposit $100-300 into {n} on {c} to earn governance points (gas about $1-3, 10 minutes).',
      'Vote on at least 2 proposals in the first month (free, 10 minutes each).',
      'Hold the deposit 6+ weeks; governance rewards weight voting plus time.',
      'Delegate votes if you cannot follow every proposal, and record it.',
      'Stay active in the forum once a week; silent wallets get less weight.'],
    'Staking Pool': [
      'Stake $100-500 in the {n} pool on {c} (gas about $1-3, 10 minutes).',
      'Choose a pool with 99%+ uptime and a fee under 5%.',
      'Hold the stake for 8+ weeks; pool points compound with time held.',
      'Claim and re-stake rewards monthly ($1-2 gas per claim).',
      'Move pools only if uptime drops below 98% for two weeks running.'],
    CEX: [
      'Create a {n} account and finish identity verification early (free, 20-30 minutes).',
      'Deposit $100-500 and make one spot trade a week for 4+ weeks (fees about $0.50-2 per trade).',
      'Hold a balance on the exchange for 30+ days; empty accounts rarely qualify for exchange rewards.',
      'Try one extra product in week 2 — earn, futures testnet or launchpool (fees under $2).',
      'Save every deposit and trade receipt; if a token is announced, claim within the first 48 hours.'],
    'Liquid Staking': [
      'Stake $100-500 of ETH through {n} on {c} (gas about $2-5, 15 minutes).',
      'Hold the liquid staking token for 8+ weeks instead of selling it; points reward time held.',
      'Use the staking token in one DeFi pool to add a second activity signal ($1-3 gas).',
      'Claim and re-stake rewards monthly ($2-4 gas per claim).',
      'Track the staking APR weekly; move only if it drops 20% below competing pools for two weeks.'],
    Bridge: [
      'Bridge $50-200 through {n} to {c} (bridge fee about $2-5, 20 minutes).',
      'Bridge back a smaller amount in week 2 to show two-way use ($2-5 fee).',
      'Use the destination chain app once a week for 4+ weeks so the bridge looks like real usage.',
      'Bridge 3+ different assets over a month instead of one token repeated.',
      'Save every bridge transaction hash; bridge airdrops snapshot repeat users, not one-offs.'],
    'Canonical Bridge': [
      'Bridge $50-200 through the official {n} bridge to {c} (fee about $2-5, 20 minutes).',
      'Keep the bridged assets on the destination chain for 30+ days; instant round-trips get filtered.',
      'Use 2+ apps on the destination chain weekly for 4 weeks ($0.10-1 per transaction).',
      'Bridge a second asset in week 3 to broaden the footprint ($2-5 fee).',
      'Export the bridge history; canonical bridges reward early and patient users first.'],
    Derivatives: [
      'Deposit $100-300 USDC as margin on {n} on {c} (gas about $1-3, 10 minutes).',
      'Open a small position (under 3x leverage) and hold it through one funding cycle (1 week).',
      'Trade once a week in small size ($20-50); derivatives points weight consistency over size.',
      'Never risk more than 10% of the deposit on one trade; keep a stop-loss on every position.',
      'Record entry, exit and funding paid; close before any announced snapshot, then reopen.'],
    'Cross Chain Bridge': [
      'Bridge $50-200 across chains with {n} on {c} (fee about $2-5, 20 minutes).',
      'Use 2+ different source chains over a month to show real cross-chain use.',
      'Bridge back a smaller amount in week 2 ($2-5 fee) instead of one-way traffic.',
      'Use the destination chain app weekly for 4 weeks ($0.10-1 per transaction).',
      'Save every bridge receipt; cross-chain airdrops weight repeat routers, not single trips.'],
    'Restaked BTC': [
      'Restake $100-500 of BTC or BTC LST into {n} on {c} (gas about $2-5, 15 minutes).',
      'Delegate to an operator with 99%+ uptime, not the largest one.',
      'Hold the restake for 8+ weeks; restaking points compound with time.',
      'Claim and re-restake rewards monthly ($2-4 gas per claim).',
      'Watch for slashing events weekly; move operators if one is slashed.'],
    Farm: [
      'Deposit $100-400 into the highest-APY farm on {n} ({c} gas about $0.50-2, 10 minutes).',
      'Compound the farm yield weekly: claim and re-deposit ($1-2 gas each time).',
      'Split the deposit across two farms after 2 weeks to spread smart-contract risk.',
      'Hold for 6+ weeks; short farm stays rarely clear airdrop minimums.',
      'Track the farm APY and TVL weekly; move out if TVL falls 30% in a week.']
  };
  var GENERIC = [
    'Use {n} on {c} with $100-500 (gas about $1-3, 10-15 minutes of your time).',
    'Repeat the core action once a week for 4+ weeks so the activity reads as real.',
    'Hold a balance in the protocol for 30+ days; one-off visits rarely qualify.',
    'Complete any profile, quest or social task the protocol offers (free, 20 minutes).',
    'Save every transaction hash and screenshot; claim within 48 hours of any announcement.'];
  function steps(r) {
    return (TEMPLATES[r.category] || GENERIC).map(function (s) {
      return s.split('{n}').join(r.name).split('{c}').join(r.chain);
    });
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function barRow(name, pct, val, cls) {
    return '<div class="bar-row"><span class="nm">' + esc(name) + '</span>' +
      '<span class="bar-track"><span class="bar-fill ' + cls + '" style="width:' + pct.toFixed(1) + '%"></span></span>' +
      '<span class="vl">' + val + '</span></div>';
  }

  // Header counts (total implied lives in the hero band, said once).
  $('counts').innerHTML = [
    ['Watchlist', meta.watchlist_total], ['Pre-token', meta.no_token_total],
    ['Protocols', meta.protocols_total], ['Board rows', meta.board_rows],
    ['Snapshot', meta.as_of]
  ].map(function (c) { return '<div><dt>' + c[0] + '</dt><dd>' + c[1] + '</dd></div>'; }).join('');
  $('liveCount').textContent = meta.with_token_total + '';

  // Hero band: the one number the eye lands on, plus top-5 ranked bars.
  var top1 = rows[0];
  $('heroRows').textContent = meta.board_rows;
  $('heroTotal').textContent = '$' + (meta.total_implied_usd / 1e9).toFixed(2) + 'B';
  $('heroTop').innerHTML = '#1 <b>' + esc(top1.name) + '</b> — ' + fmt$(top1.implied) +
    ' · ' + meta.watchlist_total + ' on the watchlist';
  $('topBars').innerHTML = rows.slice(0, 5).map(function (r) {
    return barRow(r.name, r.implied / rows[0].implied * 100, fmtTvl(r.implied), '');
  }).join('');

  // Board by category: donut (top 6 + Other) + legend.
  var CAT_COLORS = ['#f5a623', '#3fce8f', '#5b8def', '#2bc8b7', '#a78bfa', '#f07f3c', '#93a3c4'];
  var catCount = {};
  rows.forEach(function (r) { catCount[r.category] = (catCount[r.category] || 0) + 1; });
  var catList = Object.keys(catCount).map(function (c) { return [c, catCount[c]]; })
    .sort(function (a, b) { return b[1] - a[1]; });
  var topCats = catList.slice(0, 6);
  var otherN = catList.slice(6).reduce(function (a, c) { return a + c[1]; }, 0);
  if (otherN > 0) topCats.push(['Other', otherN]);
  var CIRC = 2 * Math.PI * 50, off = 0;
  $('donut').innerHTML = topCats.map(function (c, i) {
    var frac = c[1] / rows.length, len = frac * CIRC;
    var s = '<circle cx="60" cy="60" r="50" fill="none" stroke="' + CAT_COLORS[i] +
      '" stroke-width="22" stroke-dasharray="' + len.toFixed(1) + ' ' + (CIRC - len).toFixed(1) +
      '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 60 60)" />';
    off += len;
    return s;
  }).join('');
  $('donutLegend').innerHTML = topCats.map(function (c, i) {
    return '<li><span class="sw" style="background:' + CAT_COLORS[i] + '"></span>' +
      esc(c[0]) + '<span class="n">' + c[1] + '</span></li>';
  }).join('');

  // Fastest growers: signed bars on a log scale (one outlier is +4448%),
  // top 5 by 7-day change (change_7d is percent). Values shown are exact.
  var movers = rows.filter(function (r) { return r.chg != null; })
    .sort(function (a, b) { return b.chg - a.chg; }).slice(0, 5);
  var maxLog = Math.log10(1 + Math.max.apply(null, movers.map(function (r) { return Math.abs(r.chg); }))) || 1;
  $('movers').innerHTML = movers.map(function (r) {
    return barRow(r.name, Math.log10(1 + Math.abs(r.chg)) / maxLog * 100,
      (r.chg >= 0 ? '▲ +' : '▼ ') + Math.abs(r.chg).toFixed(1) + '%', r.chg >= 0 ? 'g' : 'r');
  }).join('');

  // Watchlist by category: ranked bars.
  var wCount = {};
  rows.forEach(function (r) { if (r.watch) wCount[r.category] = (wCount[r.category] || 0) + 1; });
  var wList = Object.keys(wCount).map(function (c) { return [c, wCount[c]]; })
    .sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
  var wMax = wList.length ? wList[0][1] : 1;
  $('watchBars').innerHTML = wList.map(function (c) {
    return barRow(c[0], c[1] / wMax * 100, c[1] + ' on watch', '');
  }).join('');

  // Filter selects.
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (cats.indexOf(r.category) < 0) cats.push(r.category);
    if (chains.indexOf(r.chain) < 0) chains.push(r.chain);
  });
  cats.sort().forEach(function (c) { $('cat').add(new Option(c, c)); });
  chains.sort().forEach(function (c) { $('chain').add(new Option(c, c)); });

  var sortKey = 'rank', sortDir = 1, selected = null;
  function filtered() {
    var q = $('q').value.trim().toLowerCase(), cat = $('cat').value,
        ch = $('chain').value, min = +$('minTvl').value || 0;
    var list = rows.filter(function (r) {
      return (!q || r.name.toLowerCase().indexOf(q) >= 0 || r.slug.indexOf(q) >= 0) &&
        (!cat || r.category === cat) && (!ch || r.chain === ch) && r.tvl >= min;
    });
    list.sort(function (a, b) {
      var x = a[sortKey], y = b[sortKey];
      if (typeof x === 'string') return sortDir * x.localeCompare(y);
      return sortDir * (x - y);
    });
    return list;
  }
  function render() {
    var list = filtered();
    $('empty').hidden = list.length > 0;
    $('rows').innerHTML = list.map(function (r) {
      var chg = r.chg == null ? '—' : (r.chg >= 0 ? '▲ +' : '▼ ') + Math.abs(r.chg).toFixed(1) + '%';
      var cls = r.chg == null ? '' : (r.chg >= 0 ? 'up' : 'down');
      return '<tr data-slug="' + r.slug + '"' + (selected === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '</td><td>' + r.name + '</td><td>' + r.category + '</td>' +
        '<td>' + r.chain + '</td><td class="num">' + fmtTvl(r.tvl) + '</td>' +
        '<td class="num ' + cls + '">' + chg + '</td>' +
        '<td class="num"><span class="imp"><span>' + fmt$(r.implied) + '</span>' +
        '<span class="bar-track"><span class="bar-fill" style="width:' + (r.implied / rows[0].implied * 100).toFixed(1) + '%"></span></span></span></td>' +
        '<td>' + (r.watch ? '<span class="badge">WATCH</span>' : '') +
        (r.chg != null && r.chg >= 20 ? ' <span class="chip">SURGING</span>' : '') + '</td></tr>';
    }).join('');
  }
  function showDetail(slug) {
    var r = rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return;
    selected = slug;
    $('dName').textContent = '#' + r.rank + ' ' + r.name;
    $('dStatus').textContent = 'Token: none recorded · ' + r.category + ' · ' + r.chain +
      (r.watch ? ' · On the watchlist' : '');
    $('dFacts').innerHTML = [
      ['TVL', fmtTvl(r.tvl)], ['7-day change', r.chg == null ? 'not reported' : (r.chg >= 0 ? '+' : '') + r.chg.toFixed(2) + '%'],
      ['Listed', r.listed || 'unknown'], ['Implied value', fmt$(r.implied)]
    ].map(function (f) { return '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>'; }).join('');
    $('dModel').textContent = fmtTvl(r.tvl) + ' × ' + r.mult + ' (sector) × ' +
      r.growth.toFixed(2) + ' (growth) × ' + r.age.toFixed(2) + ' (age) = ' + fmt$(r.implied);
    $('dSteps').innerHTML = steps(r).map(function (s) { return '<li>' + s + '</li>'; }).join('');
    $('detail').hidden = false;
    render();
  }
  $('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr');
    if (tr) showDetail(tr.getAttribute('data-slug'));
  });
  $('close').addEventListener('click', function () { $('detail').hidden = true; selected = null; render(); });
  document.querySelectorAll('th[data-k]').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-k');
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
      render();
    });
  });
  ['q', 'cat', 'chain', 'minTvl'].forEach(function (id) {
    $(id).addEventListener('input', render);
    $(id).addEventListener('change', render);
  });
  $('reset').addEventListener('click', function () {
    $('q').value = ''; $('cat').value = ''; $('chain').value = ''; $('minTvl').value = 0; render();
  });

  // ?shot= presets for screenshots: board | detail | filtered.
  var shot = new URLSearchParams(location.search).get('shot');
  if (shot === 'detail') showDetail(rows[0].slug);
  if (shot === 'filtered') { $('cat').value = 'RWA'; render(); }
  render();
})();
