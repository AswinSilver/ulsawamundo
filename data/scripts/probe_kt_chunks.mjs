import fs from 'node:fs';
const h = fs.readFileSync('data/raw/kt_event_calendar_.html', 'utf8');
const srcs = [...new Set([...h.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]))].slice(0, 45);
const found = new Set();
for (const s of srcs) {
  try {
    const r = await fetch('https://www.keralatourism.org' + s, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const js = await r.text();
    const re1 = new RegExp('["\'`]([^"\'`]*(?:api/|ktadmin|eventcalendar|event-calendar|events\\?)[^"\'`]*)["\'`]', 'g');
    for (const m of js.matchAll(re1)) {
      const v = m[1];
      if (v.length < 160 && /api|event/i.test(v)) found.add(v);
    }
    const re2 = new RegExp('https?://[a-z0-9.\\-]+/[^"\'` <>)]{0,100}', 'gi');
    for (const m of js.matchAll(re2)) {
      if (/api|ktadmin|events/i.test(m[0])) found.add(m[0]);
    }
  } catch (e) { /* ignore */ }
}
console.log([...found].slice(0, 80).join('\n'));
