import fs from 'node:fs';
const osm = JSON.parse(fs.readFileSync('data/raw/osm/worship.json', 'utf8'));
const wd = JSON.parse(fs.readFileSync('data/raw/wikidata/institutions.json', 'utf8'));
const kws = process.argv.slice(2);
for (const kw of kws) {
  const k = kw.toLowerCase();
  const a = osm.filter((x) => x.name.toLowerCase().includes(k)).slice(0, 3).map((x) => `OSM ${x.osm} ${x.religion} | ${x.name} | ${x.lat},${x.lon} | wd:${x.wikidata}`);
  const b = wd.filter((x) => (x.label || '').toLowerCase().includes(k)).slice(0, 3).map((x) => `WD ${x.qid} ${x.kind} | ${x.label} | ${x.coord} | img:${x.images.length} | ${(x.desc || '').slice(0, 60)}`);
  console.log(`\n### ${kw}  (osm ${osm.filter((x) => x.name.toLowerCase().includes(k)).length}, wd ${wd.filter((x) => (x.label || '').toLowerCase().includes(k)).length})`);
  console.log([...b, ...a].join('\n'));
}
