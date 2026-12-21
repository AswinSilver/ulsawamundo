import fs from 'node:fs';
const r = await fetch('https://www.keralatourism.org/event/', { headers: { 'User-Agent': 'Mozilla/5.0 UlsavamKerala/1.0' } });
const html = await r.text();
fs.writeFileSync('data/raw/keralatourism_event.html', html);
const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, '\n').split('\n').map(s => s.trim()).filter(Boolean);
const monthRe = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/i;
const hits = [];
for (let i = 0; i < text.length; i++) {
  if (monthRe.test(text[i]) || /^\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}$/.test(text[i]) || /\b20(26|27)\b/.test(text[i])) {
    hits.push(text.slice(Math.max(0, i - 2), i + 3).join(' | '));
  }
}
console.log('text lines', text.length, 'date-ish hits', hits.length);
console.log(hits.slice(0, 40).join('\n'));
const links = [...html.matchAll(/href="([^"]*(?:event|festival)[^"]*)"/gi)].map(m => m[1]);
console.log('link count', links.length, [...new Set(links)].slice(0, 30));
console.log('--- first 80 lines');
console.log(text.slice(0, 80).join('\n'));
