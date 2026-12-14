import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { tokenPricesIdr, walletValueIdr } from "./lib/data.mjs";
import { sizePosition, exposurePct } from "./lib/risk.mjs";

const PORT = process.env.PORT || 8789;
let cache = { at: 0, prices: null };
async function prices() {
  if (Date.now() - cache.at < 60_000 && cache.prices) return cache.prices;
  cache = { at: Date.now(), prices: await tokenPricesIdr() };
  return cache.prices;
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/api/plan") {
      const all = await prices();
      const t = all.find((p) => p.symbol === (url.searchParams.get("symbol") || "SOL")) || all[0];
      const capitalIdr = Number(url.searchParams.get("capital") || 10_000_000);
      const plan = sizePosition({
        capitalIdr,
        riskPct: Number(url.searchParams.get("risk") || 1),
        priceIdr: t.priceIdr,
        stopPct: Number(url.searchParams.get("stop") || 8),
        change24h: t.change24h, change7d: t.change7d,
      });
      let wallet = null;
      const addr = url.searchParams.get("wallet");
      if (addr) {
        const w = await walletValueIdr(addr, all);
        wallet = { ...w, exposurePct: exposurePct(w.holdings, t.symbol, capitalIdr) };
      }
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ token: t, tokens: all.map((p) => p.symbol), plan, wallet }));
    }
    const html = await readFile(new URL("./public/index.html", import.meta.url));
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  } catch (e) {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: String(e.message || e) }));
  }
}).listen(PORT, () => console.log(`Senja Jaga Posisi http://localhost:${PORT}`));
