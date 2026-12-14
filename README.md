# 🌇 Senja Jaga Posisi — IDR-first position sizing & risk guard for Solana traders

Built for **Long Tail: Trading & Financial Markets** (CoinGecko × Superteam, deadline 15 Dec 2026 23:59 UTC).

Most position-size calculators speak in dollars and abstract percentages. Indonesian retail traders think in rupiah: *"modal Rp10.000.000, saya rela rugi Rp100.000 di trade ini — berapa SOL boleh saya beli?"* Senja Jaga Posisi answers that, and checks the answer against the token's **real recent volatility** before saying it's safe.

![Dashboard](docs/screenshot-1.png)

## What it does
- **Risk-budget sizing (spot, no leverage):** position = risk budget ÷ stop distance, hard-capped at 100% of capital. Loss at stop can never exceed your stated budget.
- **Volatility-aware stop check:** suggested minimum stop = 1.5 × max(|24h move|, |7d move|/√7) from live CoinGecko data (floored 2%, capped 35%). Verdicts in plain Indonesian: **AMAN** (safe), **STOP TERLALU RAPAT** (stop inside daily noise — you'll get shaken out), **POSISI MENTOK MODAL** (ideal size exceeds capital), **JANGAN DULU** (token too wild for position money).
- **Staged-entry ladder:** 50% now / 30% at −3% / 20% at −6% (rungs past your stop are dropped), with blended average entry.
- **R-multiple scenarios:** PnL in rupiah at stop, +1R, +2R, +3R.
- **Optional read-only wallet exposure check:** paste a public Solana address to see your current exposure to that token as % of capital. Unpriced SPL accounts are counted and honestly reported, never guessed.

Demo video (30s): [docs/senja-jaga-posisi-demo.mp4](docs/senja-jaga-posisi-demo.mp4)

## Run it (zero dependencies, Node ≥ 18)
```bash
node server.mjs            # dashboard at http://localhost:8789
node cli.mjs 10000000 1 SOL 8            # modal Rp10jt, risiko 1%, stop 8%
node cli.mjs 10000000 1 SOL 8 <wallet>   # + read-only exposure check
node --test                # 10 unit tests for the risk math
```
No API key required. Set `COINGECKO_API_KEY` (see `.env.example`) to use a Demo/Analyst key for higher limits; keys are never committed.

## How CoinGecko API is used
Core data source: `GET /coins/markets?vs_currency=idr&ids=solana,usd-coin,jupiter-exchange-solana,bonk,pyth-network,raydium&price_change_percentage=24h,7d`. The IDR price sizes the position in the currency the user actually thinks in; the 24h/7d percentage changes estimate daily noise, set the suggested minimum stop, and drive the verdict. CoinGecko is attributed in the UI and CLI output.

## How Solana is used
Live Solana mainnet JSON-RPC, read-only: `getBalance` (SOL), `getTokenAccountsByOwner` (SPL holdings matched by mint for USDC/JUP/BONK/PYTH/RAY), and `getSlot` as freshness proof. The tokens sized are Solana-ecosystem tokens. Never asks for a seed/private key, never signs a transaction.

## Notes
- Built during the hackathon window (15 Dec 2026). This is a different project from our Analytics entry (Senja Scout, token health scores) and Consumer entry (Senja Tabungan, savings goals), per the one-project-per-track rule.
- A risk-planning tool, not financial advice. It deliberately shows the loss first.
