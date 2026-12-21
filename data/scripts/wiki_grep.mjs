import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('data/raw/wiki_extracts.json', 'utf8'));
console.log('pages', Object.keys(d).length, Object.keys(d).join(' | '));
for (const t of ['Thrissur Pooram', 'Attukal Pongala', 'Chettikulangara Bharani', 'Kodungallur Bharani', 'Kalpathi Ratholsavam', 'Guruvayur Ekadasi', 'Sabarimala', 'Manarcad', 'St. Andrew\'s Basilica, Arthunkal', 'Maramon Convention']) {
  const text = d[t] || '';
  console.log('\n##', t, 'len', text.length);
  const sents = text.split(/(?<=[.!?])\s+/).filter((s) => /festival|perunnal|feast|celebrat|pooram|pongala|bharani|ekadasi|ratholsavam|convention|makara|mandala/i.test(s) && /(20[2-3]\d|annual|year|month|held|celebrat|nakshat|nakshatram|day)/i.test(s)).slice(0, 5);
  console.log(sents.map((s) => s.slice(0, 300)).join('\n • '));
}
