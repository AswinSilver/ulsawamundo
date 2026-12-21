// Usage: node data/scripts/news_read.mjs "query" [index]
// Resolves the Nth Google News RSS item and prints readable article text / date lines.
const q = process.argv[2];
const idx = Number(process.argv[3] || 0);
const u = 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + (process.env.NEWS_WINDOW ? ' ' + process.env.NEWS_WINDOW : '')) + '&hl=en-IN&gl=IN&ceid=IN:en';
const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
const xml = await r.text();
const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => ({
  title: (m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '',
  link: (m[1].match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '',
  date: (m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '',
  desc: (m[1].match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '',
}));
console.log('items:', items.map((x, i) => `${i}: ${x.title} [${x.date.slice(0, 16)}]`).join('\n'));
const it = items[idx];
if (!it) process.exit(0);
console.log('desc:', it.desc.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').slice(0, 400));
let url = it.link;
// Try to follow redirects
try {
  const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36' } });
  console.log('status', res.status, 'final', res.url.slice(0, 160));
  const html = await res.text();
  console.log('len', html.length);
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, '\n').split('\n').map((s) => s.trim()).filter((s) => s.length > 25);
  const dateLines = text.filter((s) => /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(s) && /\d{1,2}/.test(s)).slice(0, 12);
  console.log(dateLines.join('\n---\n').slice(0, 2500));
} catch (e) { console.log('fetch err', String(e)); }
