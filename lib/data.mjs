// Data layer: CoinGecko (IDR prices) + Solana JSON-RPC (wallet, read-only).
// No API key required (CoinGecko public API). Set COINGECKO_API_KEY to use a
// Demo/Analyst key for higher limits. Keys are never committed.

const CG_PUBLIC = "https://api.coingecko.com/api/v3";
const CG_PRO = "https://pro-api.coingecko.com/api/v3";
export const SOLANA_RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

// Savings-token choices offered in the UI (CoinGecko ids, all on Solana).
export const TOKENS = [
  { id: "solana", symbol: "SOL", mint: null },
  { id: "usd-coin", symbol: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  { id: "jupiter-exchange-solana", symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  { id: "bonk", symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { id: "pyth-network", symbol: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3" },
  { id: "raydium", symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R" },
];

async function cg(path) {
  const key = process.env.COINGECKO_API_KEY;
  const base = key ? CG_PRO : CG_PUBLIC;
  const headers = key ? { "x-cg-pro-api-key": key } : {};
  const res = await fetch(`${base}${path}`, { headers });
  if (!res.ok) throw new Error(`CoinGecko ${res.status} for ${path}`);
  return res.json();
}

/** Live IDR prices + 24h/7d change for the offered savings tokens. */
export async function tokenPricesIdr() {
  const ids = TOKENS.map((t) => t.id).join(",");
  const rows = await cg(
    `/coins/markets?vs_currency=idr&ids=${ids}&price_change_percentage=24h,7d`
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  return TOKENS.filter((t) => byId.has(t.id)).map((t) => {
    const r = byId.get(t.id);
    return {
      ...t,
      name: r.name,
      priceIdr: r.current_price,
      change24h: r.price_change_percentage_24h_in_currency ?? r.price_change_percentage_24h ?? 0,
      change7d: r.price_change_percentage_7d_in_currency ?? 0,
      marketCapIdr: r.market_cap,
      volume24hIdr: r.total_volume,
    };
  });
}

async function rpc(method, params) {
  const res = await fetch(SOLANA_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`Solana RPC ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`Solana RPC: ${data.error.message}`);
  return data.result;
}

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

/**
 * Read-only wallet snapshot valued in IDR for the tokens we price.
 * Holdings of other SPL tokens are counted but honestly reported unvalued.
 */
export async function walletValueIdr(address, prices) {
  const [balance, tokens, slot] = await Promise.all([
    rpc("getBalance", [address]),
    rpc("getTokenAccountsByOwner", [address, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed" }]),
    rpc("getSlot", []),
  ]);
  const priceByMint = new Map(prices.filter((p) => p.mint).map((p) => [p.mint, p]));
  const solPrice = prices.find((p) => p.id === "solana");
  const sol = (balance?.value ?? 0) / 1e9;
  const holdings = [];
  let unvaluedAccounts = 0;
  if (sol > 0 && solPrice) holdings.push({ symbol: "SOL", amount: sol, valueIdr: sol * solPrice.priceIdr });
  for (const acc of tokens?.value ?? []) {
    const info = acc.account?.data?.parsed?.info;
    const amount = info?.tokenAmount?.uiAmount ?? 0;
    if (!amount) continue;
    const priced = priceByMint.get(info.mint);
    if (priced) holdings.push({ symbol: priced.symbol, amount, valueIdr: amount * priced.priceIdr });
    else unvaluedAccounts++;
  }
  holdings.sort((a, b) => b.valueIdr - a.valueIdr);
  return {
    address, sol, slot, holdings, unvaluedAccounts,
    totalIdr: holdings.reduce((s, h) => s + h.valueIdr, 0),
  };
}
