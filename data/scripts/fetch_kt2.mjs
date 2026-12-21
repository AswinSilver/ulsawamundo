import fs from 'node:fs';
const urls = ['https://www.keralatourism.org/event-calendar/', 'https://www.keralatourism.org/event/pooram/', 'https://www.keralatourism.org/event/feasts/', 'https://www.keralatourism.org/event/traditional-festivals/'];
for (const u of urls) {
  const name = u.replace('https://www.keralatourism.org/', '').replace(/\W+/g, '_');
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 UlsavamKerala/1.0' } });
  const html = await r.text();
  fs.writeFileSync(`data/raw/kt_${name}.html`, html);
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, '\n').split('\n').map(s => s.trim()).filter(Boolean);
  const monthRe = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/i;
  const hits = [];
  for (let i = 0; i < text.length; i++) {
    if (monthRe.test(text[i]) && /\d{1,2}/.test(text[i])) hits.push(text.slice(Math.max(0, i - 1), i + 2).join(' | ').slice(0, 220));
  }
  console.log('===', u, 'status', r.status, 'len', html.length, 'text lines', text.length, 'date hits', hits.length);
  // look for JSON APIs in html
  const apiHits = [...new Set([...html.matchAll(/["']([^"']*(?:api|ajax|event)[^"']*\.(?:json|php)[^"']*)["']/gi)].map(m => m[1]))].slice(0, 10);
  console.log('api-ish', apiHits);
  console.log(hits.slice(0, 6).join('\n'));
  const idx = text.findIndex(t => /Festival Highlights|Upcoming|Calendar/i.test(t));
  if (name.includes('calendar')) console.log('sample text:', text.slice(0, 40).join(' / ').slice(0, 900));
}
