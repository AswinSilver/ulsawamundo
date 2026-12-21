// Lightweight Bing HTML result extractor (title + snippet + url). Usage: node data/scripts/web_search.mjs "query" [count]
const queries = process.argv.slice(2).filter((a) => !/^\d+$/.test(a));
function decode(s) {
  return s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}
for (const q of queries) {
  const u = 'https://www.bing.com/search?q=' + encodeURIComponent(q) + '&setlang=en-IN&cc=IN&count=10';
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Accept-Language': 'en-IN,en;q=0.9' } });
    const html = await r.text();
    const blocks = [...html.matchAll(/<li class="b_algo"[\s\S]*?<\/li>/g)].slice(0, 6);
    console.log(`\n### ${q} [${blocks.length}]`);
    for (const b of blocks) {
      const h = b[0];
      const title = (h.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) || [])[1] || '';
      const url = (h.match(/<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"/) || [])[1] || '';
      const snip = decode((h.match(/<p[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '');
      console.log(`• ${decode(title)}\n  ${snip.slice(0, 300)}\n  ${url.slice(0, 140)}`);
    }
  } catch (e) { console.log('ERR', q, String(e)); }
}
