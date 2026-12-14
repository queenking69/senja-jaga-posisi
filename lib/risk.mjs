// Pure risk math for Senja Jaga Posisi. No I/O — fully unit-tested.
// All money in IDR. Spot only: position can never exceed capital (no leverage).

export const fmtIdr = (n) =>
  "Rp" + Math.round(n).toLocaleString("id-ID");

/**
 * Suggested minimum stop distance (%) from the token's real recent moves.
 * A stop tighter than normal daily noise gets shaken out; we estimate daily
 * noise as max(|24h move|, |7d move| / sqrt(7)) and ask for 1.5x that,
 * floored at 2% and capped at 35%.
 */
export function suggestedStopPct(change24h, change7d) {
  const dailyNoise = Math.max(Math.abs(change24h || 0), Math.abs(change7d || 0) / Math.sqrt(7));
  return Math.min(35, Math.max(2, dailyNoise * 1.5));
}

/**
 * Size a spot position so that hitting the stop loses at most riskPct of capital.
 * @returns plan with positionIdr, units, riskIdr, capped flag, ladder, scenarios, verdict
 */
export function sizePosition({ capitalIdr, riskPct, priceIdr, stopPct, change24h = 0, change7d = 0 }) {
  if (!(capitalIdr > 0)) throw new Error("capitalIdr must be > 0");
  if (!(riskPct > 0 && riskPct <= 100)) throw new Error("riskPct must be in (0, 100]");
  if (!(priceIdr > 0)) throw new Error("priceIdr must be > 0");
  if (!(stopPct > 0 && stopPct < 100)) throw new Error("stopPct must be in (0, 100)");

  const riskBudgetIdr = (capitalIdr * riskPct) / 100;
  const uncappedIdr = riskBudgetIdr / (stopPct / 100);
  const capped = uncappedIdr > capitalIdr;
  const positionIdr = Math.min(uncappedIdr, capitalIdr);
  const units = positionIdr / priceIdr;
  const stopPriceIdr = priceIdr * (1 - stopPct / 100);
  const lossAtStopIdr = positionIdr * (stopPct / 100);
  const minStopPct = suggestedStopPct(change24h, change7d);
  const stopTooTight = stopPct < minStopPct;
  const wildToken = minStopPct >= 20;

  // Staged-entry ladder: 50% now, 30% at -3%, 20% at -6% (only if above stop).
  const rungs = [
    { weight: 0.5, dipPct: 0 },
    { weight: 0.3, dipPct: 3 },
    { weight: 0.2, dipPct: 6 },
  ].filter((r) => r.dipPct < stopPct);
  const wSum = rungs.reduce((s, r) => s + r.weight, 0);
  const ladder = rungs.map((r) => ({
    weightPct: Math.round((r.weight / wSum) * 100),
    priceIdr: priceIdr * (1 - r.dipPct / 100),
    amountIdr: (positionIdr * r.weight) / wSum,
  }));
  const blendedEntryIdr = ladder.reduce(
    (s, r) => s + (r.amountIdr / positionIdr) * r.priceIdr, 0
  );

  const scenarios = [-stopPct, stopPct, stopPct * 2, stopPct * 3].map((movePct, i) => ({
    label: i === 0 ? "Kena stop" : `+${i}R`,
    movePct,
    pnlIdr: (positionIdr * movePct) / 100,
    priceIdr: priceIdr * (1 + movePct / 100),
  }));

  let verdict, verdictReason;
  if (wildToken) {
    verdict = "JANGAN DULU";
    verdictReason = `Gerak harian token ini terlalu liar (stop wajar ≥ ${minStopPct.toFixed(1)}%). Uang posisi bisa habis oleh noise, bukan oleh tesis kamu.`;
  } else if (stopTooTight) {
    verdict = "STOP TERLALU RAPAT";
    verdictReason = `Stop ${stopPct}% lebih rapat dari noise harian token ini. Lebarkan ke ≥ ${minStopPct.toFixed(1)}% atau kecilkan posisi.`;
  } else if (capped) {
    verdict = "POSISI MENTOK MODAL";
    verdictReason = "Ukuran ideal melebihi modal (spot, tanpa leverage). Posisi dibatasi 100% modal, risiko aktual di bawah budget.";
  } else {
    verdict = "AMAN";
    verdictReason = "Ukuran posisi sesuai budget risiko dan stop di luar noise harian.";
  }

  return {
    capitalIdr, riskPct, priceIdr, stopPct,
    riskBudgetIdr, positionIdr, positionPctOfCapital: (positionIdr / capitalIdr) * 100,
    units, stopPriceIdr, lossAtStopIdr, capped,
    minStopPct, stopTooTight, wildToken,
    ladder, blendedEntryIdr, scenarios, verdict, verdictReason,
  };
}

/** How much of capital is already exposed to one symbol (read-only wallet). */
export function exposurePct(holdings, symbol, capitalIdr) {
  if (!(capitalIdr > 0)) return 0;
  const h = (holdings || []).find((x) => x.symbol === symbol);
  return h ? (h.valueIdr / capitalIdr) * 100 : 0;
}
