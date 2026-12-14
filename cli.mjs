#!/usr/bin/env node
// Usage: node cli.mjs <modalIDR> <riskPct> <SYMBOL> <stopPct> [walletAddress]
// Example: node cli.mjs 10000000 1 SOL 8
import { tokenPricesIdr, walletValueIdr } from "./lib/data.mjs";
import { sizePosition, exposurePct, fmtIdr } from "./lib/risk.mjs";

const [capital, riskPct, symbol = "SOL", stopPct, wallet] = process.argv.slice(2);
if (!capital || !riskPct || !stopPct) {
  console.log("Usage: node cli.mjs <modalIDR> <riskPct> <SYMBOL> <stopPct> [walletAddress]");
  process.exit(1);
}
const prices = await tokenPricesIdr();
const t = prices.find((p) => p.symbol === symbol.toUpperCase());
if (!t) { console.error(`Token ${symbol} tidak dikenal. Pilihan: ${prices.map(p => p.symbol).join(", ")}`); process.exit(1); }

const plan = sizePosition({
  capitalIdr: Number(capital), riskPct: Number(riskPct),
  priceIdr: t.priceIdr, stopPct: Number(stopPct),
  change24h: t.change24h, change7d: t.change7d,
});

console.log(`🌇 Senja Jaga Posisi — ${t.symbol} @ ${fmtIdr(t.priceIdr)} (24j ${t.change24h.toFixed(2)}%, 7h ${t.change7d.toFixed(2)}%)`);
console.log(`Verdict: ${plan.verdict} — ${plan.verdictReason}`);
console.log(`Budget risiko (${riskPct}% modal): ${fmtIdr(plan.riskBudgetIdr)}`);
console.log(`Posisi aman: ${fmtIdr(plan.positionIdr)} (${plan.positionPctOfCapital.toFixed(1)}% modal) = ${plan.units.toFixed(6)} ${t.symbol}`);
console.log(`Stop: ${fmtIdr(plan.stopPriceIdr)} (-${stopPct}%) · rugi maks di stop: ${fmtIdr(plan.lossAtStopIdr)} · stop wajar min: ${plan.minStopPct.toFixed(1)}%`);
console.log("Tangga entry:");
for (const r of plan.ladder) console.log(`  ${r.weightPct}% di ${fmtIdr(r.priceIdr)} = ${fmtIdr(r.amountIdr)}`);
console.log(`Harga rata-rata tangga: ${fmtIdr(plan.blendedEntryIdr)}`);
console.log("Skenario:");
for (const s of plan.scenarios) console.log(`  ${s.label} (${s.movePct > 0 ? "+" : ""}${s.movePct.toFixed(1)}%): ${s.pnlIdr >= 0 ? "+" : "-"}${fmtIdr(Math.abs(s.pnlIdr))}`);

if (wallet) {
  const w = await walletValueIdr(wallet, prices);
  console.log(`Wallet (slot ${w.slot}): total ter-value ${fmtIdr(w.totalIdr)} · eksposur ${t.symbol} sekarang ${exposurePct(w.holdings, t.symbol, Number(capital)).toFixed(1)}% dari modal · ${w.unvaluedAccounts} akun token lain tidak di-value (jujur, tidak ditebak)`);
}
console.log("Data: CoinGecko (IDR) + Solana mainnet RPC read-only. Alat perencanaan, bukan saran keuangan.");
