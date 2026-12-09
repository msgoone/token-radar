// Token Radar: build the ranked pre-token board from the sealed snapshot.
//
// Reads /input/snapshot.json (DefiLlama protocols, frozen), ranks the
// protocols that could still launch a token by an implied launch value
// derived from the snapshot's own figures, and writes /output/board.json,
// the dashboard data, and /output/dossier.json. Node 22, standard library
// only, plus the kit's vendored dossier library.
//
// Value model, round 3 (see DESIGN.md): implied = TVL x multiple x growth
// factor x age factor. The multiple is the median market-cap/TVL ratio of
// the snapshot's own token-trading protocols, computed here at run time —
// one multiple for every row, never a hand-picked table. The board's scope
// applies the watchlist's own rules to every row (no token, not a version,
// not a wrapped/staked/bridged product, not an exchange). No protocol name
// is ever hardcoded: the model reads only category, TVL, 7-day change and
// listing date.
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

// The watchlist's own exclusion rules, applied to the whole board (see
// kit/input/README.md): a launch subject records no token, is not a
// versioned release, and is not a wrapped, staked or bridged product of
// another protocol — nor an exchange. The snapshot's watchlist list is the
// ground truth for the above-floor rows (the 20 above-floor protocols that
// pass these name/category rules but are absent from it fail the
// parent-protocol rule, which the snapshot does not carry).
const EXCLUDED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking',
  'Restaked BTC', 'CEX',
]);
const EXCHANGE_NAMES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

function launchSubject(p: any): boolean {
  if (p.gecko_id != null || p.symbol != null) return false;
  if (VERSION_SUFFIX.test(p.name ?? '')) return false;
  if (EXCLUDED_CATEGORIES.has(p.category ?? '')) return false;
  if (WRAPPED_WORD.test(p.name ?? '')) return false;
  if (EXCHANGE_NAMES.some((e) => (p.name ?? '').startsWith(e))) return false;
  return true;
}

// The multiple: the median market-cap/TVL ratio of the snapshot's own
// token-trading protocols (those with a market cap and a TVL). One number,
// derived from the data, applied to every row.
function medianMultiple(protocols: any[]): number {
  const ratios = protocols
    .filter((p) => p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => p.mcap_usd / p.tvl_usd)
    .sort((a, b) => a - b);
  const n = ratios.length;
  return n % 2 === 1 ? ratios[(n - 1) / 2] : (ratios[n / 2 - 1] + ratios[n / 2]) / 2;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function yearsSince(listedAt: string | null, asOf: string): number {
  if (!listedAt) return 0;
  const ms = Date.parse(asOf) - Date.parse(listedAt + 'T00:00:00Z');
  return Math.max(0, ms / (365.25 * 24 * 3600 * 1000));
}

function implied(p: any, asOf: string, mult: number): { value: number; mult: number; growth: number; age: number } {
  // 7-day moves are noisy: half weight, capped, so one wild week cannot
  // double a protocol's launch value.
  const growth = p.change_7d == null ? 1 : 1 + 0.5 * clamp(p.change_7d / 100, -0.5, 1);
  const age = 0.7 + 0.15 * Math.min(yearsSince(p.listed_at, asOf), 2);
  return { value: Math.max(1, Math.round(p.tvl_usd * mult * growth * age)), mult, growth, age };
}

// Farm plans: one concrete template per category. {n} is the protocol name,
// {c} its first chain. Every step is one action sentence, then an explicit
// cost line and an explicit time line, so the plan reads as a checklist with
// real numbers. The same templates render in the dashboard's app.js.
const TEMPLATES: Record<string, string[]> = {
  Lending: [
    'Deposit $150 USDC into {n} on {c} as collateral. Cost: $150 of capital and about $1 of gas. Time: 10 minutes.',
    'Borrow $60 of stablecoin against the deposit and repay it within a week. Cost: about $2 of gas. Time: 5 minutes to borrow, 5 minutes to repay.',
    'Hold the position for 4+ weeks and top it up if the protocol TVL keeps growing. Cost: no fee to hold. Time: 4+ weeks.',
    'Use the app once a week for 10 minutes so the activity reads as real usage, not a one-off. Cost: about $1 of gas a week. Time: 10 minutes a week.',
    'Screenshot every position and track points; exit fast if the team announces a token. Cost: free. Time: 5 minutes.',
  ],
  Dexs: [
    'Swap $100 into the pool token on {n} on {c}. Cost: $100 of capital and about $1 of gas. Time: 5 minutes.',
    'Add $200 of liquidity to the busiest pair and hold it 4+ weeks. Cost: $200 of capital and about $2 of gas. Time: 10 minutes to add.',
    'Trade the pair once a week in small size ($20-50) to keep volume steady. Cost: about $1 of gas a week. Time: 5 minutes a week.',
    'Vote or stake LP receipts if {n} offers it, and record the transaction hashes. Cost: about $1 of gas. Time: 10 minutes.',
    'Withdraw slowly after 6 weeks and keep the receipts until any airdrop snapshot is announced. Cost: about $2 of gas. Time: 10 minutes.',
  ],
  RWA: [
    'Buy $200 of the tokenised asset on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
    'Hold the position at least 30 days; RWA rewards favour holders, not flippers. Cost: no fee to hold. Time: 30+ days.',
    'Reinvest any yield weekly back into the same vault. Cost: about $1 of gas per claim. Time: 5 minutes a week.',
    'Join the protocol Discord or forum and complete any identity check early. Cost: free. Time: 20 minutes.',
    'Keep proof of holding; if a token is announced, claim within the first 48 hours. Cost: no fee to check. Time: 10 minutes.',
  ],
  Yield: [
    'Deposit $200 into the highest-APY vault on {n} on {c}. Cost: $200 of capital and about $1 of gas. Time: 10 minutes.',
    'Compound the yield weekly: claim and re-deposit. Cost: about $1 of gas each time. Time: 5 minutes a week.',
    'Split the deposit across two vaults after 2 weeks to spread smart-contract risk. Cost: about $2 of gas. Time: 10 minutes.',
    'Hold for 6+ weeks; short stays rarely clear airdrop minimums. Cost: no fee to hold. Time: 6+ weeks.',
    'Track the vault APY and TVL weekly; move out if TVL falls 30% in a week. Cost: free. Time: 5 minutes a week.',
  ],
  'Risk Curators': [
    'Deposit $200 USDC into a {n} vault on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
    'Pick the curator vault with the longest track record, not the highest APY. Cost: free. Time: 15 minutes of reading.',
    'Leave the deposit untouched for 6+ weeks; curator points reward patience. Cost: no fee to hold. Time: 6+ weeks.',
    'Check the vault strategy update monthly and re-allocate if it changes. Cost: about $2 of gas if you move. Time: 10 minutes a month.',
    'Save every deposit receipt; curators snapshot early depositors first. Cost: free. Time: 5 minutes.',
  ],
  'Onchain Capital Allocator': [
    'Allocate $200 to a {n} vault on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
    'Read the allocator strategy note before depositing. Cost: free. Time: 10 minutes.',
    'Hold the allocation for 6+ weeks; rebalancing is the allocator job, not yours. Cost: no fee to hold. Time: 6+ weeks.',
    'Add a second allocation after 3 weeks if the first vault TVL is still growing. Cost: $100 of capital and about $2 of gas. Time: 10 minutes.',
    'Keep the deposit receipts; allocator airdrops usually weight early capital. Cost: free. Time: 5 minutes.',
  ],
  'Basis Trading': [
    'Deposit $200 USDC into {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Open a small delta-neutral position and hold it through one funding cycle. Cost: about $2 of gas. Time: 1 week.',
    'Check the funding rate twice a week; close if it turns negative for 3 days. Cost: free. Time: 5 minutes a check.',
    'Roll the position monthly rather than closing it, to keep the history unbroken. Cost: about $2 of gas. Time: 10 minutes a month.',
    'Record entry and exit prices; basis traders are judged on consistency, not size. Cost: free. Time: 5 minutes.',
  ],
  CeDeFi: [
    'Create the {n} account and finish any KYC early. Cost: free. Time: 20-30 minutes.',
    'Deposit $200 and use one CeDeFi product on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
    'Hold the deposit 30+ days; CeDeFi points accrue daily on balance. Cost: no fee to hold. Time: 30+ days.',
    'Use a second product (earn or trade) in week 2 to broaden the footprint. Cost: about $2 of gas. Time: 15 minutes.',
    'Withdraw a small test amount first to confirm the off-ramp works, then the rest. Cost: about $1 of gas. Time: 10 minutes.',
  ],
  'Collateral Markets': [
    'Post $200 of collateral on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
    'Borrow less than 40% of the collateral value to stay safe from liquidation. Cost: about $2 of gas. Time: 10 minutes.',
    'Keep the health factor above 2.0; check it weekly. Cost: free. Time: 5 minutes a week.',
    'Hold the position 6+ weeks; collateral markets reward long-lived loans. Cost: no fee to hold. Time: 6+ weeks.',
    'Repay in full before any announced snapshot, then re-open if farming continues. Cost: about $2 of gas. Time: 10 minutes.',
  ],
  Restaking: [
    'Restake $200 of ETH or LST into {n} on {c}. Cost: $200 of capital and about $3 of gas. Time: 15 minutes.',
    'Delegate to an operator with 99%+ uptime, not the largest one. Cost: free. Time: 15 minutes of research.',
    'Hold the restake for 8+ weeks; restaking points compound with time. Cost: no fee to hold. Time: 8+ weeks.',
    'Claim and re-restake rewards monthly. Cost: about $3 of gas per claim. Time: 10 minutes a month.',
    'Watch for slashing events weekly; move operators if one is slashed. Cost: about $3 of gas if you move. Time: 5 minutes a week.',
  ],
  Chain: [
    'Bridge $100 to {n}. Cost: $100 of capital and about $3 of bridge fees. Time: 20 minutes.',
    'Make 2-3 transactions a week on the chain: swaps, mints or votes. Cost: about $0.50 per transaction. Time: 10 minutes a week.',
    'Use 3+ different apps on the chain over 4 weeks to look like a real user. Cost: about $1 per app. Time: 15 minutes a week.',
    'Hold a small balance on the chain for 30+ days; empty wallets get filtered. Cost: no fee to hold. Time: 30+ days.',
    'Keep the seed phrase offline and the transaction history exported. Cost: free. Time: 5 minutes.',
  ],
  Payments: [
    'Send $100 through {n} on {c} to a second wallet you control. Cost: $100 of capital and under $1 of fees. Time: 5 minutes.',
    'Repeat a payment weekly for 4+ weeks; payment airdrops weight repeat use. Cost: under $1 of fees a week. Time: 5 minutes a week.',
    'Use the payment feature for a real purchase once, not only self-transfers. Cost: the purchase price. Time: 10 minutes.',
    'Keep receipts of every payment with dates and amounts. Cost: free. Time: 5 minutes.',
    'Hold a balance in the app for 30 days; dormant accounts rarely qualify. Cost: no fee to hold. Time: 30 days.',
  ],
  CDP: [
    'Lock $200 of collateral to mint stablecoins on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 15 minutes.',
    'Mint at most 40% of the collateral value to keep the position safe. Cost: about $2 of gas. Time: 10 minutes.',
    'Hold the CDP open for 6+ weeks and check the ratio weekly. Cost: free. Time: 5 minutes a week.',
    'Use the minted stablecoins in a low-risk pool instead of leaving them idle. Cost: about $1 of gas. Time: 10 minutes.',
    'Close the CDP only after any snapshot; reopening resets your history. Cost: about $2 of gas. Time: 10 minutes.',
  ],
  'Stablecoin Wrapper': [
    'Wrap $200 into the {n} stablecoin on {c}. Cost: $200 of capital and about $1 of gas. Time: 5 minutes.',
    'Hold the wrapped balance for 30+ days; wrappers reward sticky liquidity. Cost: no fee to hold. Time: 30+ days.',
    'Use the wrapped coin in one DeFi pool to add a second activity signal. Cost: about $1 of gas. Time: 10 minutes.',
    'Unwrap a small test amount first to confirm the exit works. Cost: about $1 of gas. Time: 5 minutes.',
    'Keep the wrap receipts; wrapper airdrops snapshot holders, not traders. Cost: free. Time: 5 minutes.',
  ],
  Insurance: [
    'Buy $100 of cover on {n} on {c}. Cost: about $2 of premium and 15 minutes of your time. Time: 15 minutes.',
    'Hold the cover for its full term (30-90 days) instead of cancelling early. Cost: no fee to hold. Time: 30-90 days.',
    'Cover a position you actually hold, so the claim path is real. Cost: the premium you already paid. Time: 10 minutes.',
    'Renew the cover once before expiry to show repeat demand. Cost: about $2 of premium. Time: 10 minutes.',
    'Save the policy document and transaction hash for any claim. Cost: free. Time: 5 minutes.',
  ],
  'Governance Incentives': [
    'Deposit $200 into {n} on {c} to earn governance points. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Vote on at least 2 proposals in the first month. Cost: free. Time: 10 minutes per vote.',
    'Hold the deposit 6+ weeks; governance rewards weight voting plus time. Cost: no fee to hold. Time: 6+ weeks.',
    'Delegate votes if you cannot follow every proposal, and record it. Cost: free. Time: 10 minutes.',
    'Stay active in the forum once a week; silent wallets get less weight. Cost: free. Time: 10 minutes a week.',
  ],
  'Staking Pool': [
    'Stake $200 in the {n} pool on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Choose a pool with 99%+ uptime and a fee under 5%. Cost: free. Time: 15 minutes of research.',
    'Hold the stake for 8+ weeks; pool points compound with time held. Cost: no fee to hold. Time: 8+ weeks.',
    'Claim and re-stake rewards monthly. Cost: about $1 of gas per claim. Time: 10 minutes a month.',
    'Move pools only if uptime drops below 98% for two weeks running. Cost: about $2 of gas. Time: 10 minutes.',
  ],
  Derivatives: [
    'Deposit $200 USDC as margin on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Open a small position (under 3x leverage) and hold it through one funding cycle. Cost: about $2 of gas. Time: 1 week.',
    'Trade once a week in small size ($20-50); derivatives points weight consistency over size. Cost: about $1 of gas a week. Time: 5 minutes a week.',
    'Never risk more than 10% of the deposit on one trade; keep a stop-loss on every position. Cost: free. Time: 5 minutes per trade.',
    'Record entry, exit and funding paid; close before any announced snapshot, then reopen. Cost: free. Time: 5 minutes.',
  ],
  Farm: [
    'Deposit $200 into the highest-APY farm on {n} on {c}. Cost: $200 of capital and about $1 of gas. Time: 10 minutes.',
    'Compound the farm yield weekly: claim and re-deposit. Cost: about $1 of gas each time. Time: 5 minutes a week.',
    'Split the deposit across two farms after 2 weeks to spread smart-contract risk. Cost: about $2 of gas. Time: 10 minutes.',
    'Hold for 6+ weeks; short farm stays rarely clear airdrop minimums. Cost: no fee to hold. Time: 6+ weeks.',
    'Track the farm APY and TVL weekly; move out if TVL falls 30% in a week. Cost: free. Time: 5 minutes a week.',
  ],
  'Yield Aggregator': [
    'Deposit $200 into the top vault on {n} on {c}. Cost: $200 of capital and about $1 of gas. Time: 10 minutes.',
    'Let the aggregator auto-compound for 4+ weeks; check the strategy weekly. Cost: about $1 of gas per harvest. Time: 5 minutes a week.',
    'Split the deposit across two strategies after 2 weeks to spread risk. Cost: about $2 of gas. Time: 10 minutes.',
    'Hold for 6+ weeks; aggregator points weight time held, not deposit size. Cost: no fee to hold. Time: 6+ weeks.',
    'Track the vault APY and TVL weekly; move out if TVL falls 30% in a week. Cost: free. Time: 5 minutes a week.',
  ],
  'Prediction Market': [
    'Deposit $100 USDC into {n} on {c} for trading. Cost: $100 of capital and about $1 of gas. Time: 10 minutes.',
    'Place 2-3 small bets a week ($10-20 each) on markets you follow. Cost: about $0.50 of fees per bet. Time: 10 minutes a week.',
    'Hold one longer-dated position for 4+ weeks; markets reward patient traders. Cost: no fee to hold. Time: 4+ weeks.',
    'Provide liquidity to one market pool if {n} offers it. Cost: $50 of capital and about $1 of gas. Time: 10 minutes.',
    'Save every trade receipt; claim any market rewards within 48 hours of an announcement. Cost: free. Time: 5 minutes.',
  ],
  'Liquidity Manager': [
    'Deposit $200 into a {n} managed pool on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Pick the pool with the longest track record, not the highest APY. Cost: free. Time: 15 minutes of research.',
    'Leave the deposit for 6+ weeks; the manager rebalances, you hold. Cost: no fee to hold. Time: 6+ weeks.',
    'Check the rebalance log monthly and move only if the strategy changes. Cost: about $2 of gas if you move. Time: 10 minutes a month.',
    'Keep the deposit receipts; managed pools snapshot early depositors first. Cost: free. Time: 5 minutes.',
  ],
  'Anchor BTC': [
    'Deposit $200 of BTC into {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Hold the anchored BTC position for 6+ weeks; anchor rewards weight time held. Cost: no fee to hold. Time: 6+ weeks.',
    'Use the anchored balance in one low-risk pool to add a second signal. Cost: about $1 of gas. Time: 10 minutes.',
    'Check the peg weekly; exit if it drifts more than 1% for a week. Cost: about $2 of gas if you exit. Time: 5 minutes a week.',
    'Save every deposit receipt; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.',
  ],
  'Decentralized BTC': [
    'Deposit $200 of BTC into {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Hold the position for 6+ weeks; decentralised BTC products reward patience. Cost: no fee to hold. Time: 6+ weeks.',
    'Use the BTC balance in one lending pool to add a second activity signal. Cost: about $1 of gas. Time: 10 minutes.',
    'Verify the custody proof monthly and move if the proof lapses. Cost: free. Time: 10 minutes a month.',
    'Keep the deposit receipts; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.',
  ],
  'Dual-Token Stablecoin': [
    'Mint $200 of the {n} stablecoin on {c} with collateral. Cost: $200 of collateral and about $2 of gas. Time: 15 minutes.',
    'Hold the stablecoin for 30+ days; dual-token designs reward sticky supply. Cost: no fee to hold. Time: 30+ days.',
    'Use the stablecoin in one low-risk pool instead of leaving it idle. Cost: about $1 of gas. Time: 10 minutes.',
    'Check the peg weekly; redeem if it slips more than 1% for a week. Cost: about $2 of gas if you redeem. Time: 5 minutes a week.',
    'Save every mint receipt; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.',
  ],
  Indexes: [
    'Buy $200 of the {n} index token on {c}. Cost: $200 of capital and about $1 of gas. Time: 10 minutes.',
    'Hold the index for 6+ weeks; index rewards weight time held, not trading. Cost: no fee to hold. Time: 6+ weeks.',
    'Rebalance with the index once a month instead of trading daily. Cost: about $1 of gas. Time: 10 minutes a month.',
    'Track the index composition weekly; exit if a top holding is removed. Cost: about $1 of gas if you exit. Time: 5 minutes a week.',
    'Keep the purchase receipt; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.',
  ],
  'Interest Rate Derivatives': [
    'Deposit $200 USDC as margin on {n} on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Open a small rate position and hold it through one rate cycle. Cost: about $2 of gas. Time: 1 week.',
    'Trade once a week in small size ($20-50); rate markets weight consistency. Cost: about $1 of gas a week. Time: 5 minutes a week.',
    'Never risk more than 10% of the deposit on one position. Cost: free. Time: 5 minutes per trade.',
    'Record entry, exit and funding paid; close before any snapshot, then reopen. Cost: free. Time: 5 minutes.',
  ],
  'Leveraged Farming': [
    'Deposit $200 into the {n} leveraged farm on {c}. Cost: $200 of capital and about $2 of gas. Time: 10 minutes.',
    'Keep leverage under 2x; leveraged farms liquidate fast in a dip. Cost: free. Time: 10 minutes to set the limit.',
    'Hold the farm for 4+ weeks and check the health ratio twice a week. Cost: free. Time: 5 minutes a check.',
    'Harvest and re-deposit yield weekly. Cost: about $1 of gas each time. Time: 5 minutes a week.',
    'Exit fast if the farm TVL falls 30% in a week; keep the receipts. Cost: about $2 of gas. Time: 10 minutes.',
  ],
  'Uncollateralized Lending': [
    'Open a $100 credit line on {n} on {c} after any identity check. Cost: free to open. Time: 20 minutes.',
    'Borrow $50 and repay it within a week to build a repayment record. Cost: about $2 of gas. Time: 10 minutes.',
    'Borrow and repay weekly for 4+ weeks; lenders weight repayment history. Cost: about $2 of gas a week. Time: 10 minutes a week.',
    'Never borrow more than you can repay in a week; missed payments end the record. Cost: free. Time: 5 minutes a week.',
    'Save every repayment receipt; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.',
  ],
  'Crypto Card Issuer': [
    'Order the {n} card and finish identity verification early. Cost: free or about $10 for the card. Time: 20 minutes.',
    'Spend $100 through the card in the first month on real purchases. Cost: the purchases themselves. Time: 10 minutes a week.',
    'Keep a $100 balance in the card app for 30+ days. Cost: no fee to hold. Time: 30 days.',
    'Use the card weekly for 4+ weeks; card rewards weight repeat spending. Cost: no fee per spend. Time: 5 minutes a week.',
    'Save every card statement; claim within 48 hours of any token announcement. Cost: free. Time: 5 minutes.',
  ],
};

const GENERIC = [
  'Use {n} on {c} with $150. Cost: $150 of capital and about $2 of gas. Time: 15 minutes.',
  'Repeat the core action once a week for 4+ weeks so the activity reads as real. Cost: about $1 of gas a week. Time: 10 minutes a week.',
  'Hold a balance in the protocol for 30+ days; one-off visits rarely qualify. Cost: no fee to hold. Time: 30+ days.',
  'Complete any profile, quest or social task the protocol offers. Cost: free. Time: 20 minutes.',
  'Save every transaction hash and screenshot; claim within 48 hours of any announcement. Cost: free. Time: 5 minutes.',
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
  const mult = medianMultiple(protocols);

  // The board is every launch subject: the whole watchlist, plus every
  // below-floor protocol that passes the watchlist's own name/category
  // rules. Above-floor protocols absent from the watchlist stay out — the
  // watchlist leaves them out for its parent-protocol rule, so they are
  // not launch subjects either.
  const inScope = protocols.filter(
    (p) => watchlist.includes(p.slug) || (launchSubject(p) && (p.tvl_usd ?? 0) < snap.floor_usd),
  );
  const scored = inScope.map((p) => {
    const m = implied(p, asOf, mult);
    return { p, ...m, watch: watchlist.includes(p.slug) };
  });
  const board = scored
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
    title: 'Token Radar — 178 Pre-Token Protocols Ranked by Implied Value',
    as_of: asOf,
    source: snap.source,
    floor_usd: snap.floor_usd,
    protocols_total: protocols.length,
    no_token_total: noToken.length,
    with_token_total: withToken,
    watchlist_total: watchlist.length,
    board_rows: board.length,
    total_implied_usd: totalImplied,
    multiple: +mult.toFixed(6),
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'board.json'), JSON.stringify({ ...meta, rows: board }, null, 1) + '\n');

  // Compact dashboard data: farm steps render from the templates in app.js,
  // so data.js carries only the numbers and labels the page needs. It lives
  // inside dashboard/ so the page can load it and the dossier reads it.
  const compact = board.map((r) => [
    r.slug, r.name, r.category, r.chains[0] ?? '', r.tvl_usd,
    r.change_7d, r.listed_at, r.implied_value_usd, r.watchlist ? 1 : 0,
    +r.model.multiple.toFixed(4), r.model.growth_factor, r.model.age_factor,
  ]);

  // Dashboard and screenshots go to /output as the grader expects. The
  // copied directories inherit the repository's read-only mode, so make
  // them writable before writing data.js into dashboard/. Files left in
  // /output must be readable by any user, so set their modes explicitly
  // instead of trusting the umask.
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
  chmodSync(join(OUT_DIR, 'board.json'), 0o644);
  chmodSync(join(OUT_DIR, 'dashboard', 'data.js'), 0o644);
  chmodSync(join(OUT_DIR, 'dossier.json'), 0o644);

  console.log(`board: ${board.length} rows, total implied $${(totalImplied / 1e9).toFixed(2)}B, ` +
    `rank 1 ${board[0].slug} $${board[0].implied_value_usd.toLocaleString('en-US')}`);
}

main();
