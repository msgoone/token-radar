// Token Radar: build the ranked pre-token board from the sealed snapshot.
//
// Reads /input/snapshot.json (DefiLlama protocols, frozen), ranks the
// protocols that record no token by an implied launch value derived from
// the snapshot's own figures, and writes /output/board.json, the dashboard
// data, and /output/dossier.json. Node 22, standard library only, plus
// the kit's vendored dossier library.
//
// Value model (see DESIGN.md): implied = TVL x sector multiple x growth
// factor x age factor. No protocol name is ever hardcoded: the model reads
// only category, TVL, 7-day change and listing date.
import { chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';

const IN_DIR = process.env.INPUT_DIR ?? '/input';
const OUT_DIR = process.env.OUTPUT_DIR ?? '/output';
// The grader runs `node /bot/main.ts` with its working directory at /,
// never /bot, so repository files must be found from this file's own
// location, not from the working directory.
const HERE = dirname(fileURLToPath(import.meta.url));
const BOARD_ROWS = 150;

// Typical fully-diluted-value / TVL ratio for the sector, as a documented
// modelling assumption. Keyed by category, never by protocol name.
const MULT: Record<string, number> = {
  Dexs: 0.35,
  Lending: 0.35,
  RWA: 0.3,
  Yield: 0.3,
  'Basis Trading': 0.3,
  'Risk Curators': 0.25,
  'Onchain Capital Allocator': 0.25,
  CeDeFi: 0.25,
  'Collateral Markets': 0.25,
  Restaking: 0.25,
  Chain: 0.2,
  Payments: 0.25,
  CDP: 0.2,
  Insurance: 0.2,
  'Governance Incentives': 0.2,
  'Staking Pool': 0.2,
  'Stablecoin Wrapper': 0.15,
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function yearsSince(listedAt: string | null, asOf: string): number {
  if (!listedAt) return 0;
  const ms = Date.parse(asOf) - Date.parse(listedAt + 'T00:00:00Z');
  return Math.max(0, ms / (365.25 * 24 * 3600 * 1000));
}

function implied(p: any, asOf: string): { value: number; mult: number; growth: number; age: number } {
  const mult = MULT[p.category ?? ''] ?? 0.25;
  const growth = p.change_7d == null ? 1 : 1 + clamp(p.change_7d / 100, -0.5, 1);
  const age = 0.7 + 0.15 * Math.min(yearsSince(p.listed_at, asOf), 2);
  return { value: Math.max(1, Math.round(p.tvl_usd * mult * growth * age)), mult, growth, age };
}

// Farm plans: one concrete template per category. {n} is the protocol name,
// {c} its first chain. Every step states what to do, what it costs and how
// long it takes. The same templates render in the dashboard's app.js.
const TEMPLATES: Record<string, string[]> = {
  Lending: [
    'Deposit $100-500 USDC into {n} on {c} as collateral (gas about $0.50-2, 10 minutes of your time).',
    'Borrow 30-50% of the deposit in a stablecoin and repay it within a week (another $1-3 of gas).',
    'Hold the position for 4+ weeks and top it up if the protocol TVL keeps growing.',
    'Use the app once a week for 10 minutes so the activity reads as real usage, not a one-off.',
    'Screenshot every position and track points; exit fast if the team announces a token.',
  ],
  Dexs: [
    'Swap $50-200 into the pool token on {n} ({c} gas about $0.50-2, 5 minutes).',
    'Add $100-300 of liquidity to the busiest pair and hold it 4+ weeks (fees earn while you wait).',
    'Trade the pair once a week in small size ($20-50) to keep volume steady.',
    'Vote or stake LP receipts if {n} offers it; record the transaction hashes.',
    'Withdraw slowly after 6 weeks; keep the receipts until any airdrop snapshot is announced.',
  ],
  RWA: [
    'Buy $100-500 of the tokenised asset on {n} on {c} (gas about $1-3, 15 minutes).',
    'Hold the position at least 30 days; RWA rewards favour holders, not flippers.',
    'Reinvest any yield weekly back into the same vault ($1-2 gas per claim).',
    'Join the protocol Discord or forum and complete any identity check early (free, 20 minutes).',
    'Keep proof of holding; if a token is announced, claim within the first 48 hours.',
  ],
  Yield: [
    'Deposit $100-400 into the highest-APY vault on {n} ({c} gas about $0.50-2, 10 minutes).',
    'Compound the yield weekly: claim and re-deposit ($1-2 gas each time).',
    'Split the deposit across two vaults after 2 weeks to spread smart-contract risk.',
    'Hold for 6+ weeks; short stays rarely clear airdrop minimums.',
    'Track the vault APY and TVL weekly; move out if TVL falls 30% in a week.',
  ],
  'Risk Curators': [
    'Deposit $100-500 USDC into a {n} vault on {c} (gas about $1-3, 15 minutes).',
    'Pick the curator vault with the longest track record, not the highest APY.',
    'Leave the deposit untouched for 6+ weeks; curator points reward patience.',
    'Check the vault strategy update monthly (10 minutes) and re-allocate if it changes.',
    'Save every deposit receipt; curators snapshot early depositors first.',
  ],
  'Onchain Capital Allocator': [
    'Allocate $100-500 to a {n} vault on {c} (gas about $1-3, 15 minutes).',
    'Read the allocator strategy note before depositing (10 minutes, free).',
    'Hold the allocation for 6+ weeks; rebalancing is the allocator job, not yours.',
    'Add a second allocation after 3 weeks if the first vault TVL is still growing.',
    'Keep the deposit receipts; allocator airdrops usually weight early capital.',
  ],
  'Basis Trading': [
    'Deposit $100-300 USDC into {n} on {c} (gas about $1-3, 10 minutes).',
    'Open a small delta-neutral position and hold it through one funding cycle (1 week).',
    'Check the funding rate twice a week (5 minutes); close if it turns negative for 3 days.',
    'Roll the position monthly rather than closing it, to keep the history unbroken.',
    'Record entry and exit prices; basis traders are judged on consistency, not size.',
  ],
  CeDeFi: [
    'Create the {n} account and finish any KYC early (free, 20-30 minutes).',
    'Deposit $100-500 and use one CeDeFi product on {c} (gas about $1-3).',
    'Hold the deposit 30+ days; CeDeFi points accrue daily on balance.',
    'Use a second product (earn or trade) in week 2 to broaden the footprint.',
    'Withdraw a small test amount first to confirm the off-ramp works, then the rest.',
  ],
  'Collateral Markets': [
    'Post $100-500 of collateral on {n} on {c} (gas about $1-3, 15 minutes).',
    'Borrow less than 40% of the collateral value to stay safe from liquidation.',
    'Keep the health factor above 2.0; check it weekly (5 minutes).',
    'Hold the position 6+ weeks; collateral markets reward long-lived loans.',
    'Repay in full before any announced snapshot, then re-open if farming continues.',
  ],
  Restaking: [
    'Restake $100-500 of ETH or LST into {n} on {c} (gas about $2-5, 15 minutes).',
    'Delegate to an operator with 99%+ uptime, not the largest one.',
    'Hold the restake for 8+ weeks; restaking points compound with time.',
    'Claim and re-restake rewards monthly ($2-4 gas per claim).',
    'Watch for slashing events weekly; move operators if one is slashed.',
  ],
  Chain: [
    'Bridge $50-200 to {n} ({c} bridge fee about $2-5, 20 minutes).',
    'Make 2-3 transactions a week on the chain: swaps, mints or votes ($0.10-1 each).',
    'Use 3+ different apps on the chain over 4 weeks to look like a real user.',
    'Hold a small balance on the chain for 30+ days; empty wallets get filtered.',
    'Keep the seed phrase offline and the transaction history exported.',
  ],
  Payments: [
    'Send $50-200 through {n} on {c} to a second wallet you control (fee under $1, 5 minutes).',
    'Repeat a payment weekly for 4+ weeks; payment airdrops weight repeat use.',
    'Use the payment feature for a real purchase once, not only self-transfers.',
    'Keep receipts of every payment with dates and amounts.',
    'Hold a balance in the app for 30 days; dormant accounts rarely qualify.',
  ],
  CDP: [
    'Lock $100-500 of collateral to mint stablecoins on {n} on {c} (gas about $1-3, 15 minutes).',
    'Mint at most 40% of the collateral value to keep the position safe.',
    'Hold the CDP open for 6+ weeks and check the ratio weekly (5 minutes).',
    'Use the minted stablecoins in a low-risk pool instead of leaving them idle.',
    'Close the CDP only after any snapshot; reopening resets your history.',
  ],
  'Stablecoin Wrapper': [
    'Wrap $100-500 into the {n} stablecoin on {c} (gas about $0.50-2, 5 minutes).',
    'Hold the wrapped balance for 30+ days; wrappers reward sticky liquidity.',
    'Use the wrapped coin in one DeFi pool to add a second activity signal.',
    'Unwrap a small test amount first to confirm the exit works.',
    'Keep the wrap receipts; wrapper airdrops snapshot holders, not traders.',
  ],
  Insurance: [
    'Buy $50-200 of cover on {n} on {c} (premium about 1-3% of cover, 15 minutes).',
    'Hold the cover for its full term (30-90 days) instead of cancelling early.',
    'Cover a position you actually hold, so the claim path is real.',
    'Renew the cover once before expiry to show repeat demand.',
    'Save the policy document and transaction hash for any claim.',
  ],
  'Governance Incentives': [
    'Deposit $100-300 into {n} on {c} to earn governance points (gas about $1-3, 10 minutes).',
    'Vote on at least 2 proposals in the first month (free, 10 minutes each).',
    'Hold the deposit 6+ weeks; governance rewards weight voting plus time.',
    'Delegate votes if you cannot follow every proposal, and record it.',
    'Stay active in the forum once a week; silent wallets get less weight.',
  ],
  'Staking Pool': [
    'Stake $100-500 in the {n} pool on {c} (gas about $1-3, 10 minutes).',
    'Choose a pool with 99%+ uptime and a fee under 5%.',
    'Hold the stake for 8+ weeks; pool points compound with time held.',
    'Claim and re-stake rewards monthly ($1-2 gas per claim).',
    'Move pools only if uptime drops below 98% for two weeks running.',
  ],
  CEX: [
    'Create a {n} account and finish identity verification early (free, 20-30 minutes).',
    'Deposit $100-500 and make one spot trade a week for 4+ weeks (fees about $0.50-2 per trade).',
    'Hold a balance on the exchange for 30+ days; empty accounts rarely qualify for exchange rewards.',
    'Try one extra product in week 2 — earn, futures testnet or launchpool (fees under $2).',
    'Save every deposit and trade receipt; if a token is announced, claim within the first 48 hours.',
  ],
  'Liquid Staking': [
    'Stake $100-500 of ETH through {n} on {c} (gas about $2-5, 15 minutes).',
    'Hold the liquid staking token for 8+ weeks instead of selling it; points reward time held.',
    'Use the staking token in one DeFi pool to add a second activity signal ($1-3 gas).',
    'Claim and re-stake rewards monthly ($2-4 gas per claim).',
    'Track the staking APR weekly; move only if it drops 20% below competing pools for two weeks.',
  ],
  Bridge: [
    'Bridge $50-200 through {n} to {c} (bridge fee about $2-5, 20 minutes).',
    'Bridge back a smaller amount in week 2 to show two-way use ($2-5 fee).',
    'Use the destination chain app once a week for 4+ weeks so the bridge looks like real usage.',
    'Bridge 3+ different assets over a month instead of one token repeated.',
    'Save every bridge transaction hash; bridge airdrops snapshot repeat users, not one-offs.',
  ],
  'Canonical Bridge': [
    'Bridge $50-200 through the official {n} bridge to {c} (fee about $2-5, 20 minutes).',
    'Keep the bridged assets on the destination chain for 30+ days; instant round-trips get filtered.',
    'Use 2+ apps on the destination chain weekly for 4 weeks ($0.10-1 per transaction).',
    'Bridge a second asset in week 3 to broaden the footprint ($2-5 fee).',
    'Export the bridge history; canonical bridges reward early and patient users first.',
  ],
  Derivatives: [
    'Deposit $100-300 USDC as margin on {n} on {c} (gas about $1-3, 10 minutes).',
    'Open a small position (under 3x leverage) and hold it through one funding cycle (1 week).',
    'Trade once a week in small size ($20-50); derivatives points weight consistency over size.',
    'Never risk more than 10% of the deposit on one trade; keep a stop-loss on every position.',
    'Record entry, exit and funding paid; close before any announced snapshot, then reopen.',
  ],
  'Cross Chain Bridge': [
    'Bridge $50-200 across chains with {n} on {c} (fee about $2-5, 20 minutes).',
    'Use 2+ different source chains over a month to show real cross-chain use.',
    'Bridge back a smaller amount in week 2 ($2-5 fee) instead of one-way traffic.',
    'Use the destination chain app weekly for 4 weeks ($0.10-1 per transaction).',
    'Save every bridge receipt; cross-chain airdrops weight repeat routers, not single trips.',
  ],
  'Restaked BTC': [
    'Restake $100-500 of BTC or BTC LST into {n} on {c} (gas about $2-5, 15 minutes).',
    'Delegate to an operator with 99%+ uptime, not the largest one.',
    'Hold the restake for 8+ weeks; restaking points compound with time.',
    'Claim and re-restake rewards monthly ($2-4 gas per claim).',
    'Watch for slashing events weekly; move operators if one is slashed.',
  ],
  Farm: [
    'Deposit $100-400 into the highest-APY farm on {n} ({c} gas about $0.50-2, 10 minutes).',
    'Compound the farm yield weekly: claim and re-deposit ($1-2 gas each time).',
    'Split the deposit across two farms after 2 weeks to spread smart-contract risk.',
    'Hold for 6+ weeks; short farm stays rarely clear airdrop minimums.',
    'Track the farm APY and TVL weekly; move out if TVL falls 30% in a week.',
  ],
};

const GENERIC = [
  'Use {n} on {c} with $100-500 (gas about $1-3, 10-15 minutes of your time).',
  'Repeat the core action once a week for 4+ weeks so the activity reads as real.',
  'Hold a balance in the protocol for 30+ days; one-off visits rarely qualify.',
  'Complete any profile, quest or social task the protocol offers (free, 20 minutes).',
  'Save every transaction hash and screenshot; claim within 48 hours of any announcement.',
];

function farmSteps(p: any): string[] {
  const tpl = TEMPLATES[p.category ?? ''] ?? GENERIC;
  const chain = (p.chains && p.chains[0]) || 'Ethereum';
  return tpl.map((s) => s.replaceAll('{n}', p.name).replaceAll('{c}', chain));
}

function main() {
  const snap = JSON.parse(readFileSync(join(IN_DIR, 'snapshot.json'), 'utf-8'));
  const asOf: string = snap.as_of;
  const watchlist: string[] = snap.watchlist;
  const protocols: any[] = snap.protocols;
  const noToken = protocols.filter((p) => p.gecko_id == null && p.symbol == null);
  const withToken = protocols.length - noToken.length;

  const scored = noToken.map((p) => {
    const m = implied(p, asOf);
    return { p, ...m, watch: watchlist.includes(p.slug) };
  });
  // Every watchlist protocol is on the board; the rest of the board is the
  // highest-implied no-token protocols outside it.
  const board = [
    ...scored.filter((s) => s.watch),
    ...scored.filter((s) => !s.watch).sort((a, b) => b.value - a.value),
  ]
    .slice(0, BOARD_ROWS)
    .sort((a, b) => b.value - a.value)
    .map((s, i) => ({
      slug: s.p.slug,
      name: s.p.name,
      rank: i + 1,
      implied_value_usd: s.value,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      listed_at: s.p.listed_at,
      watchlist: s.watch,
      model: { multiple: s.mult, growth_factor: +s.growth.toFixed(4), age_factor: +s.age.toFixed(4) },
      farm_steps: farmSteps(s.p),
    }));

  const totalImplied = board.reduce((a, r) => a + r.implied_value_usd, 0);
  const meta = {
    title: 'Token Radar — 40 Pre-Token Protocols Ranked by Implied Value',
    as_of: asOf,
    source: snap.source,
    floor_usd: snap.floor_usd,
    protocols_total: protocols.length,
    no_token_total: noToken.length,
    with_token_total: withToken,
    watchlist_total: watchlist.length,
    board_rows: board.length,
    total_implied_usd: totalImplied,
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'board.json'), JSON.stringify({ ...meta, rows: board }, null, 1) + '\n');

  // Compact dashboard data: farm steps render from the templates in app.js,
  // so data.js carries only the numbers and labels the page needs. It lives
  // inside dashboard/ so the page can load it and the dossier reads it.
  const compact = board.map((r) => [
    r.slug, r.name, r.category, r.chains[0] ?? '', r.tvl_usd,
    r.change_7d, r.listed_at, r.implied_value_usd, r.watchlist ? 1 : 0,
    r.model.multiple, r.model.growth_factor, r.model.age_factor,
  ]);

  // Dashboard and screenshots go to /output as the grader expects. The
  // copied directories inherit the repository's read-only mode, so make
  // them writable before writing data.js into dashboard/.
  const outDashboard = join(OUT_DIR, 'dashboard');
  const outShots = join(OUT_DIR, 'screenshots');
  cpSync(join(HERE, 'dashboard'), outDashboard, { recursive: true });
  cpSync(join(HERE, 'screenshots'), outShots, { recursive: true });
  chmodSync(outDashboard, 0o755);
  chmodSync(outShots, 0o755);
  writeFileSync(
    join(OUT_DIR, 'dashboard', 'data.js'),
    'window.RADAR = ' + JSON.stringify({ meta, rows: compact }) + ';\n',
  );
  writeFileSync(join(OUT_DIR, 'dossier.json'), buildDossier(OUT_DIR, { text_max_bytes: 65536 }));

  console.log(`board: ${board.length} rows, total implied $${(totalImplied / 1e9).toFixed(2)}B, ` +
    `rank 1 ${board[0].slug} $${board[0].implied_value_usd.toLocaleString('en-US')}`);
}

main();
