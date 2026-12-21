import fs from 'node:fs';
const p = 'data/seed/festivals.curated.json';
const arr = JSON.parse(fs.readFileSync(p, 'utf8'));
const slugs = { 'Thrissur Pooram': 'thrissur-pooram', 'Attukal Pongala': 'attukal-pongala', 'Sabarimala Mandala Pooja': 'sabarimala-mandala-pooja', 'Makaravilakku': 'makaravilakku', 'Kalpathy Ratholsavam': 'kalpathy-ratholsavam', 'Manarcad Perunnal': 'manarcad-perunnal' };
for (const f of arr) f.slug = slugs[f.name];
fs.writeFileSync(p, JSON.stringify(arr, null, 2) + '\n');
console.log(arr.map(f => f.slug));
