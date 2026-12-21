// Probe Google News RSS for festival edition dates. Usage: node data/scripts/news_probe.mjs "Thrissur Pooram"
const args = process.argv.slice(2);
const queries = args.length ? args : ['Thrissur Pooram 2027 date', 'Attukal Pongala 2027 date'];
for (const q of queries) {
  const window = process.env.NEWS_WINDOW ? ` ${process.env.NEWS_WINDOW}` : '';
  const u = 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + window) + '&hl=en-IN&gl=IN&ceid=IN:en';
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 UlsavamKerala/1.0' } });
    const xml = await r.text();
    const limit = Number(process.env.NEWS_LIMIT || 8);
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, limit).map((m) => {
      const t = (m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
      const d = (m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
      const s = (m[1].match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '';
      if (process.env.NEWS_TITLES) return `- ${t.replace(/<!\[CDATA\[|\]\]>/g, '')} [${s.trim()}]`;
      return `- ${t.replace(/<!\[CDATA\[|\]\]>/g, '')} (${s.trim()}, ${d.slice(0, 16)})`;
    });
    console.log(`\n### ${q}  [${items.length}]`);
    console.log(items.join('\n'));
  } catch (e) { console.log('ERR', q, String(e)); }
}
