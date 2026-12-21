const fs = require('fs');
const d = JSON.parse(fs.readFileSync('data/raw/wikidata/institutions.json','utf8'));
const byDesc = d.filter(x => x.desc).sort((a,b)=>b.sitelinks-a.sitelinks).slice(0, 25);
for (const x of byDesc) console.log(x.qid, x.kind, '|', x.label, '|', x.coord, '|', x.desc, '| img', x.images.length, '| sl', x.sitelinks, '|', x.adminLabel, '|', x.denoms.join(','));
console.log('--- sample without desc');
for (const x of d.filter(x => !x.desc).slice(0, 8)) console.log(x.qid, x.kind, x.label, x.coord, x.images.length);
const withImgs = d.filter(x => x.images.length);
console.log('images total', withImgs.length, 'sample', withImgs[0].images[0]);
