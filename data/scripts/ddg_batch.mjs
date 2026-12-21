// DuckDuckGo HTML batch search: node data/scripts/ddg_batch.mjs "q1" "q2" ...
import fs from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function decode(s) { return s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ').trim(); }
async function ddg(q) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch('https://html.duckduckgo.com/html/', { method: 'POST', headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'q=' + encodeURIComponent(q) + '&kl=in-en' });
      if (r.status === 202 || r.status === 429 || r.status === 403) { await sleep(6000 * (attempt + 1)); continue; }
      const t = await r.text();
      const res = [...t.matchAll(/<a rel="nofollow" class="result__a" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)].slice(0, 5).map((m) => {
        let url = m[1]; try { url = decodeURIComponent(url); } catch { /* keep */ }
        return { url, title: decode(m[2]), snippet: decode(m[3]) };
      });
      if (res.length) return res;
      await sleep(4000);
    } catch (e) { await sleep(4000); }
  }
  return [];
}
const queries = process.argv.slice(2);
const outFile = 'data/raw/ddg_results.json';
let store = {};
try { store = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch { /* new */ }
for (const q of queries) {
  const res = await ddg(q);
  store[q] = res;
  console.log(`\n### ${q} [${res.length}]`);
  for (const x of res.slice(0, 3)) console.log(`• ${x.title}\n  ${x.snippet.slice(0, 260)}`);
  await sleep(2500);
}
fs.writeFileSync(outFile, JSON.stringify(store, null, 1));
