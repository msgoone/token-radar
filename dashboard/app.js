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
      'Deposit $150 USDC into {n} on {c} as collateral. Cost: $150 of capital and about $1 of gas. Time: 10 minutes.',
      'Borrow $60 of stablecoin against the deposit and repay it within a week. Cost: about $2 of gas. Time: 5 minutes to borrow, 5 minutes to repay.',
      'Hold the position for 4+ weeks and top it up if the protocol TVL keeps growing. Cost: no fee to hold. Time: 4+ weeks.',
      'Use the app once a week for 10 minutes so the activity reads as real usage, not a one-off. Cost: about $1 of gas a week. Time: 10 minutes a week.',
      'Screenshot every position and track points; exit fast if the team announces a token. Cost: free. Time: 5 minutes.'],
    Dexs: [
      'Swap $100 into the pool token on {n} on {c}. Cost: $100 of capital and about $1 of gas. Time: 5 minutes.',
      'Add $200 of liquidity to the busiest pair and hold it 4+ weeks. Cost: $200 of capital and about $2 of gas. Time: 10 minutes to add.',
      'Trade the pair once a week in small size ($20-50) to keep volume steady. Cost: about $1 of gas a week. Time: 5 minutes a week.',
      'Vote or stake LP receipts if {n} offers it, and record the transaction hashes. Cost: about $1 of gas. Time: 10 minutes.',
      'Withdraw slowly after 6 weeks and keep the receipts until any airdrop snapshot is announced. Cost: about $2 of gas. Time: 10 minutes.'],
    RWA: [
      'Buy $200 of the tokenised asset on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
      'Hold the position at least 30 days; RWA rewards favour holders, not flippers. Cost: no fee to hold. Time: 30+ days.',
      'Reinvest any yield weekly back into the same vault. Cost: about $1 of gas per claim. Time: 5 minutes a week.',
      'Join the protocol Discord or forum and complete any identity check early. Cost: free. Time: 20 minutes.',
      'Keep proof of holding; if a token is announced, claim within the first 48 hours. Cost: no fee to check. Time: 10 minutes.'],
    Yield: [
      'Deposit $200 into the highest-APY vault on {n} on {c}. Cost: $200 of capital and about $1 of gas. Time: 10 minutes.',
      'Compound the yield weekly: claim and re-deposit. Cost: about $1 of gas each time. Time: 5 minutes a week.',
      'Split the deposit across two vaults after 2 weeks to spread smart-contract risk. Cost: about $2 of gas. Time: 10 minutes.',
      'Hold for 6+ weeks; short stays rarely clear airdrop minimums. Cost: no fee to hold. Time: 6+ weeks.',
      'Track the vault APY and TVL weekly; move out if TVL falls 30% in a week. Cost: free. Time: 5 minutes a week.'],
    'Risk Curators': [
      'Deposit $200 USDC into a {n} vault on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
      'Pick the curator vault with the longest track record, not the highest APY. Cost: free. Time: 15 minutes of reading.',
      'Leave the deposit untouched for 6+ weeks; curator points reward patience. Cost: no fee to hold. Time: 6+ weeks.',
      'Check the vault strategy update monthly and re-allocate if it changes. Cost: about $2 of gas if you move. Time: 10 minutes a month.',
      'Save every deposit receipt; curators snapshot early depositors first. Cost: free. Time: 5 minutes.'],
    'Onchain Capital Allocator': [
      'Allocate $200 to a {n} vault on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
      'Read the allocator strategy note before depositing. Cost: free. Time: 10 minutes.',
      'Hold the allocation for 6+ weeks; rebalancing is the allocator job, not yours. Cost: no fee to hold. Time: 6+ weeks.',
      'Add a second allocation after 3 weeks if the first vault TVL is still growing. Cost: $100 of capital and about $2 of gas. Time: 10 minutes.',
      'Keep the deposit receipts; allocator airdrops usually weight early capital. Cost: free. Time: 5 minutes.'],
    'Basis Trading': [
      'Deposit $200 USDC into {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Open a small delta-neutral position and hold it through one funding cycle. Cost: about $2 of gas. Time: 1 week.',
      'Check the funding rate twice a week; close if it turns negative for 3 days. Cost: free. Time: 5 minutes a check.',
      'Roll the position monthly rather than closing it, to keep the history unbroken. Cost: about $2 of gas. Time: 10 minutes a month.',
      'Record entry and exit prices; basis traders are judged on consistency, not size. Cost: free. Time: 5 minutes.'],
    CeDeFi: [
      'Create the {n} account and finish any KYC early. Cost: free. Time: 20-30 minutes.',
      'Deposit $200 and use one CeDeFi product on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
      'Hold the deposit 30+ days; CeDeFi points accrue daily on balance. Cost: no fee to hold. Time: 30+ days.',
      'Use a second product (earn or trade) in week 2 to broaden the footprint. Cost: about $2 of gas. Time: 15 minutes.',
      'Withdraw a small test amount first to confirm the off-ramp works, then the rest. Cost: about $1 of gas. Time: 10 minutes.'],
    'Collateral Markets': [
      'Post $200 of collateral on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
      'Borrow less than 40% of the collateral value to stay safe from liquidation. Cost: about $2 of gas. Time: 10 minutes.',
      'Keep the health factor above 2.0; check it weekly. Cost: free. Time: 5 minutes a week.',
      'Hold the position 6+ weeks; collateral markets reward long-lived loans. Cost: no fee to hold. Time: 6+ weeks.',
      'Repay in full before any announced snapshot, then re-open if farming continues. Cost: about $2 of gas. Time: 10 minutes.'],
    Restaking: [
      'Restake $200 of ETH or LST into {n} on {c}. Cost: $200 of capital and about $3 of gas. Time: 15 minutes.',
      'Delegate to an operator with 99%+ uptime, not the largest one. Cost: free. Time: 15 minutes of research.',
      'Hold the restake for 8+ weeks; restaking points compound with time. Cost: no fee to hold. Time: 8+ weeks.',
      'Claim and re-restake rewards monthly. Cost: about $3 of gas per claim. Time: 10 minutes a month.',
      'Watch for slashing events weekly; move operators if one is slashed. Cost: about $3 of gas if you move. Time: 5 minutes a week.'],
    Chain: [
      'Bridge $100 to {n}. Cost: $100 of capital and about $3 of bridge fees. Time: 20 minutes.',
      'Make 2-3 transactions a week on the chain: swaps, mints or votes. Cost: about $0.50 per transaction. Time: 10 minutes a week.',
      'Use 3+ different apps on the chain over 4 weeks to look like a real user. Cost: about $1 per app. Time: 15 minutes a week.',
      'Hold a small balance on the chain for 30+ days; empty wallets get filtered. Cost: no fee to hold. Time: 30+ days.',
      'Keep the seed phrase offline and the transaction history exported. Cost: free. Time: 5 minutes.'],
    Payments: [
      'Send $100 through {n} on {c} to a second wallet you control. Cost: $100 of capital and under $1 of fees. Time: 5 minutes.',
      'Repeat a payment weekly for 4+ weeks; payment airdrops weight repeat use. Cost: under $1 of fees a week. Time: 5 minutes a week.',
      'Use the payment feature for a real purchase once, not only self-transfers. Cost: the purchase price. Time: 10 minutes.',
      'Keep receipts of every payment with dates and amounts. Cost: free. Time: 5 minutes.',
      'Hold a balance in the app for 30 days; dormant accounts rarely qualify. Cost: no fee to hold. Time: 30 days.'],
    CDP: [
      'Lock $200 of collateral to mint stablecoins on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
      'Mint at most 40% of the collateral value to keep the position safe. Cost: about $2 of gas. Time: 10 minutes.',
      'Hold the CDP open for 6+ weeks and check the ratio weekly. Cost: free. Time: 5 minutes a week.',
      'Use the minted stablecoins in a low-risk pool instead of leaving them idle. Cost: about $1 of gas. Time: 10 minutes.',
      'Close the CDP only after any snapshot; reopening resets your history. Cost: about $2 of gas. Time: 10 minutes.'],
    'Stablecoin Wrapper': [
      'Wrap $200 into the {n} stablecoin on {c}. Cost: $200 of capital and about $1 of gas. Time: 5 minutes.',
      'Hold the wrapped balance for 30+ days; wrappers reward sticky liquidity. Cost: no fee to hold. Time: 30+ days.',
      'Use the wrapped coin in one DeFi pool to add a second activity signal. Cost: about $1 of gas. Time: 10 minutes.',
      'Unwrap a small test amount first to confirm the exit works. Cost: about $1 of gas. Time: 5 minutes.',
      'Keep the wrap receipts; wrapper airdrops snapshot holders, not traders. Cost: free. Time: 5 minutes.'],
    Insurance: [
      'Buy $100 of cover on {n} on {c}. Cost: about $2 of premium and 15 minutes of your time. Time: 15 minutes.',
      'Hold the cover for its full term (30-90 days) instead of cancelling early. Cost: no fee to hold. Time: 30-90 days.',
      'Cover a position you actually hold, so the claim path is real. Cost: the premium you already paid. Time: 10 minutes.',
      'Renew the cover once before expiry to show repeat demand. Cost: about $2 of premium. Time: 10 minutes.',
      'Save the policy document and transaction hash for any claim. Cost: free. Time: 5 minutes.'],
    'Governance Incentives': [
      'Deposit $200 into {n} on {c} to earn governance points. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Vote on at least 2 proposals in the first month. Cost: free. Time: 10 minutes per vote.',
      'Hold the deposit 6+ weeks; governance rewards weight voting plus time. Cost: no fee to hold. Time: 6+ weeks.',
      'Delegate votes if you cannot follow every proposal, and record it. Cost: free. Time: 10 minutes.',
      'Stay active in the forum once a week; silent wallets get less weight. Cost: free. Time: 10 minutes a week.'],
    'Staking Pool': [
      'Stake $200 in the {n} pool on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Choose a pool with 99%+ uptime and a fee under 5%. Cost: free. Time: 15 minutes of research.',
      'Hold the stake for 8+ weeks; pool points compound with time held. Cost: no fee to hold. Time: 8+ weeks.',
      'Claim and re-stake rewards monthly. Cost: about $1 of gas per claim. Time: 10 minutes a month.',
      'Move pools only if uptime drops below 98% for two weeks running. Cost: about $2 of gas. Time: 10 minutes.'],
    Derivatives: [
      'Deposit $200 USDC as margin on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Open a small position (under 3x leverage) and hold it through one funding cycle. Cost: about $2 of gas. Time: 1 week.',
      'Trade once a week in small size ($20-50); derivatives points weight consistency over size. Cost: about $1 of gas a week. Time: 5 minutes a week.',
      'Never risk more than 10% of the deposit on one trade; keep a stop-loss on every position. Cost: free. Time: 5 minutes per trade.',
      'Record entry, exit and funding paid; close before any announced snapshot, then reopen. Cost: free. Time: 5 minutes.'],
    Farm: [
      'Deposit $200 into the highest-APY farm on {n} on {c}. Cost: $200 of capital and about $1 of gas. Time: 10 minutes.',
      'Compound the farm yield weekly: claim and re-deposit. Cost: about $1 of gas each time. Time: 5 minutes a week.',
      'Split the deposit across two farms after 2 weeks to spread smart-contract risk. Cost: about $2 of gas. Time: 10 minutes.',
      'Hold for 6+ weeks; short farm stays rarely clear airdrop minimums. Cost: no fee to hold. Time: 6+ weeks.',
      'Track the farm APY and TVL weekly; move out if TVL falls 30% in a week. Cost: free. Time: 5 minutes a week.'],
    'Yield Aggregator': [
      'Deposit $200 into the top vault on {n} on {c}. Cost: $200 of capital and about $1 of gas. Time: 10 minutes.',
      'Let the aggregator auto-compound for 4+ weeks; check the strategy weekly. Cost: about $1 of gas per harvest. Time: 5 minutes a week.',
      'Split the deposit across two strategies after 2 weeks to spread risk. Cost: about $2 of gas. Time: 10 minutes.',
      'Hold for 6+ weeks; aggregator points weight time held, not deposit size. Cost: no fee to hold. Time: 6+ weeks.',
      'Track the vault APY and TVL weekly; move out if TVL falls 30% in a week. Cost: free. Time: 5 minutes a week.'],
    'Prediction Market': [
      'Deposit $100 USDC into {n} on {c} for trading. Cost: $100 of capital and about $1 of gas. Time: 10 minutes.',
      'Place 2-3 small bets a week ($10-20 each) on markets you follow. Cost: about $0.50 of fees per bet. Time: 10 minutes a week.',
      'Hold one longer-dated position for 4+ weeks; markets reward patient traders. Cost: no fee to hold. Time: 4+ weeks.',
      'Provide liquidity to one market pool if {n} offers it. Cost: $50 of capital and about $1 of gas. Time: 10 minutes.',
      'Save every trade receipt; claim any market rewards within 48 hours of an announcement. Cost: free. Time: 5 minutes.'],
    'Liquidity Manager': [
      'Deposit $200 into a {n} managed pool on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Pick the pool with the longest track record, not the highest APY. Cost: free. Time: 15 minutes of research.',
      'Leave the deposit for 6+ weeks; the manager rebalances, you hold. Cost: no fee to hold. Time: 6+ weeks.',
      'Check the rebalance log monthly and move only if the strategy changes. Cost: about $2 of gas if you move. Time: 10 minutes a month.',
      'Keep the deposit receipts; managed pools snapshot early depositors first. Cost: free. Time: 5 minutes.'],
    'Anchor BTC': [
      'Deposit $200 of BTC into {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Hold the anchored BTC position for 6+ weeks; anchor rewards weight time held. Cost: no fee to hold. Time: 6+ weeks.',
      'Use the anchored balance in one low-risk pool to add a second signal. Cost: about $1 of gas. Time: 10 minutes.',
      'Check the peg weekly; exit if it drifts more than 1% for a week. Cost: about $2 of gas if you exit. Time: 5 minutes a week.',
      'Save every deposit receipt; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.'],
    'Decentralized BTC': [
      'Deposit $200 of BTC into {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Hold the position for 6+ weeks; decentralised BTC products reward patience. Cost: no fee to hold. Time: 6+ weeks.',
      'Use the BTC balance in one lending pool to add a second activity signal. Cost: about $1 of gas. Time: 10 minutes.',
      'Verify the custody proof monthly and move if the proof lapses. Cost: free. Time: 10 minutes a month.',
      'Keep the deposit receipts; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.'],
    'Dual-Token Stablecoin': [
      'Mint $200 of the {n} stablecoin on {c} with collateral. Cost: $200 of collateral and about $2 of gas. Time: 15 minutes.',
      'Hold the stablecoin for 30+ days; dual-token designs reward sticky supply. Cost: no fee to hold. Time: 30+ days.',
      'Use the stablecoin in one low-risk pool instead of leaving it idle. Cost: about $1 of gas. Time: 10 minutes.',
      'Check the peg weekly; redeem if it slips more than 1% for a week. Cost: about $2 of gas if you redeem. Time: 5 minutes a week.',
      'Save every mint receipt; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.'],
    Indexes: [
      'Buy $200 of the {n} index token on {c}. Cost: $200 of capital and about $1 of gas. Time: 10 minutes.',
      'Hold the index for 6+ weeks; index rewards weight time held, not trading. Cost: no fee to hold. Time: 6+ weeks.',
      'Rebalance with the index once a month instead of trading daily. Cost: about $1 of gas. Time: 10 minutes a month.',
      'Track the index composition weekly; exit if a top holding is removed. Cost: about $1 of gas if you exit. Time: 5 minutes a week.',
      'Keep the purchase receipt; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.'],
    'Interest Rate Derivatives': [
      'Deposit $200 USDC as margin on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Open a small rate position and hold it through one rate cycle. Cost: about $2 of gas. Time: 1 week.',
      'Trade once a week in small size ($20-50); rate markets weight consistency. Cost: about $1 of gas a week. Time: 5 minutes a week.',
      'Never risk more than 10% of the deposit on one position. Cost: free. Time: 5 minutes per trade.',
      'Record entry, exit and funding paid; close before any snapshot, then reopen. Cost: free. Time: 5 minutes.'],
    'Leveraged Farming': [
      'Deposit $200 into the {n} leveraged farm on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
      'Keep leverage under 2x; leveraged farms liquidate fast in a dip. Cost: free. Time: 10 minutes to set the limit.',
      'Hold the farm for 4+ weeks and check the health ratio twice a week. Cost: free. Time: 5 minutes a check.',
      'Harvest and re-deposit yield weekly. Cost: about $1 of gas each time. Time: 5 minutes a week.',
      'Exit fast if the farm TVL falls 30% in a week; keep the receipts. Cost: about $2 of gas. Time: 10 minutes.'],
    'Uncollateralized Lending': [
      'Open a $100 credit line on {n} on {c} after any identity check. Cost: free to open. Time: 20 minutes.',
      'Borrow $50 and repay it within a week to build a repayment record. Cost: about $2 of gas. Time: 10 minutes.',
      'Borrow and repay weekly for 4+ weeks; lenders weight repayment history. Cost: about $2 of gas a week. Time: 10 minutes a week.',
      'Never borrow more than you can repay in a week; missed payments end the record. Cost: free. Time: 5 minutes a week.',
      'Save every repayment receipt; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.'],
    'Crypto Card Issuer': [
      'Order the {n} card and finish identity verification early. Cost: free or about $10 for the card. Time: 20 minutes.',
      'Spend $100 through the card in the first month on real purchases. Cost: the purchases themselves. Time: 10 minutes a week.',
      'Keep a $100 balance in the card app for 30+ days. Cost: no fee to hold. Time: 30 days.',
      'Use the card weekly for 4+ weeks; card rewards weight repeat spending. Cost: no fee per spend. Time: 5 minutes a week.',
      'Save every card statement; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.']
  };
  var GENERIC = [
    'Use {n} on {c} with $150. Cost: $150 of capital and about $2 of gas. Time: 15 minutes.',
    'Repeat the core action once a week for 4+ weeks so the activity reads as real. Cost: about $1 of gas a week. Time: 10 minutes a week.',
    'Hold a balance in the protocol for 30+ days; one-off visits rarely qualify. Cost: no fee to hold. Time: 30+ days.',
    'Complete any profile, quest or social task the protocol offers. Cost: free. Time: 20 minutes.',
    'Save every transaction hash and screenshot; claim within 48 hours of any announcement. Cost: free. Time: 5 minutes.'];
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
    $('dModel').textContent = fmtTvl(r.tvl) + ' × ' + r.mult + ' (snapshot median) × ' +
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
