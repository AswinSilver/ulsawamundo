// Fetch notable Hindu temples & Christian churches in Kerala from Wikidata via the QLever SPARQL endpoint.
// Output: data/raw/wikidata/institutions.json
import fs from 'node:fs';

const Q = `PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX schema: <http://schema.org/>
PREFIX wikibase: <http://wikiba.se/ontology#>
SELECT ?item ?label ?desc ?coord ?kind ?image ?website ?denomLabel ?religionLabel ?adminLabel ?sitelinks WHERE {
  { ?item wdt:P31/wdt:P279* wd:Q842402. BIND("temple" AS ?kind) }
  UNION
  { ?item wdt:P31/wdt:P279* wd:Q16970. BIND("church" AS ?kind) }
  UNION
  { ?item wdt:P31/wdt:P279* wd:Q2977. BIND("church" AS ?kind) }
  ?item wdt:P131* wd:Q1186; wdt:P625 ?coord.
  OPTIONAL { ?item rdfs:label ?label. FILTER(lang(?label)="en") }
  OPTIONAL { ?item schema:description ?desc. FILTER(lang(?desc)="en") }
  OPTIONAL { ?item wdt:P18 ?image. }
  OPTIONAL { ?item wdt:P856 ?website. }
  OPTIONAL { ?item wdt:P140 ?religion. ?religion rdfs:label ?religionLabel. FILTER(lang(?religionLabel)="en") }
  OPTIONAL { ?item wdt:P411 ?denom. ?denom rdfs:label ?denomLabel. FILTER(lang(?denomLabel)="en") }
  OPTIONAL { ?item wdt:P131 ?admin. ?admin rdfs:label ?adminLabel. FILTER(lang(?adminLabel)="en") }
  OPTIONAL { ?item wikibase:sitelinks ?sitelinks }
}`;
const url = 'https://qlever.cs.uni-freiburg.de/api/wikidata?query=' + encodeURIComponent(Q);
const t = Date.now();
const r = await fetch(url, { headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'UlsavamKerala/1.0 (community festival atlas)' } });
if (!r.ok) { console.error('HTTP', r.status, (await r.text()).slice(0, 300)); process.exit(1); }
const js = await r.json();
const rows = js.results.bindings.map(b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
fs.writeFileSync('data/raw/wikidata/institutions_raw.json', JSON.stringify(rows, null, 1));
// Group by item
const byItem = new Map();
for (const row of rows) {
  const id = row.item.split('/').pop();
  if (!byItem.has(id)) byItem.set(id, { qid: id, kind: row.kind, label: row.label || null, desc: row.desc || null, coord: row.coord, images: new Set(), websites: new Set(), denoms: new Set(), religions: new Set(), admins: new Set(), sitelinks: Number(row.sitelinks || 0) });
  const x = byItem.get(id);
  if (row.image) x.images.add(row.image);
  if (row.website) x.websites.add(row.website);
  if (row.denomLabel) x.denoms.add(row.denomLabel);
  if (row.religionLabel) x.religions.add(row.religionLabel);
  if (row.adminLabel) x.admins.add(row.adminLabel);
  if (row.sitelinks) x.sitelinks = Math.max(x.sitelinks, Number(row.sitelinks));
  if (!x.label && row.label) x.label = row.label;
  if (!x.desc && row.desc) x.desc = row.desc;
}
const out = [...byItem.values()].map(x => ({ ...x, images: [...x.images], websites: [...x.websites], denoms: [...x.denoms], religions: [...x.religions], admins: [...x.admins] }));
fs.writeFileSync('data/raw/wikidata/institutions.json', JSON.stringify(out, null, 1));
const counts = out.reduce((a, x) => (a[x.kind] = (a[x.kind] || 0) + 1, a), {});
console.log('rows', rows.length, 'unique', out.length, counts, 'with image', out.filter(x => x.images.length).length, 'with desc', out.filter(x => x.desc).length, 'took', ((Date.now() - t) / 1000).toFixed(1) + 's');
