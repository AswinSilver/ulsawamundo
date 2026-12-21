import fs from 'node:fs';
const titles = ['Thrissur Pooram', 'Attukal Pongala', 'Chettikulangara Bharani', 'Kodungallur Bharani', 'Chinakkathoor Pooram', 'Kalpathi Ratholsavam', 'Guruvayur Ekadasi', 'Makaravilakku', 'Manarcad', 'Arthunkal', 'Edathua', 'Parumala', 'Maramon Convention', 'Malayattoor', 'Ambalappuzha', 'Aranmula', 'Kollam Pooram', 'Peruvanam Pooram', 'Arattupuzha Pooram', 'Nenmara Vallanghy Vela', 'Uthralikavu Pooram', 'Oachira', 'Padmanabhaswamy Temple', 'Sabarimala', 'Chottanikkara Temple', 'Ernakulathappan Temple', 'Thirunakkara Mahadevar Temple', 'Sree Poornathrayeesa Temple', 'Kandiyoor Sree Mahadeva Temple', 'Mullakkal Temple', 'Thiruvambady', 'Paramekkavu', 'Vadakkunnathan Temple', 'Thali Temple', 'Tali Shiva Temple', 'Valliyoorkkavu', 'Sree Vallabha Temple', 'Kottarakkara Sree Mahaganapathi Temple', 'Sree Krishna Temple, Ambalappuzha', 'Vettakkorumakan', 'Thrikkakara Temple', 'St. George\'s Church, Edappally', 'St. Mary\'s Church, Manarcad', 'St. Andrew\'s Basilica, Arthunkal', 'St. George\'s Church, Edathua', 'St. Mary\'s Church, Koratty', 'St. Thomas Church, Malayattoor', 'St. Francis Church, Kochi', 'Santa Cruz Basilica', 'St. George\'s Syrian Orthodox Church, Karingachira', 'Saint Thomas Christians'];
const out = {};
for (let i = 0; i < titles.length; i += 10) {
  const chunk = titles.slice(i, i + 10);
  const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts&explaintext=1&exlimit=10&titles=' + encodeURIComponent(chunk.join('|'));
  const r = await fetch(u, { headers: { 'User-Agent': 'UlsavamKerala/1.0 (research; contact dev@example.org)' } });
  const j = await r.json();
  for (const p of Object.values(j.query.pages)) {
    if (!p.extract) continue;
    out[p.title] = p.extract;
  }
}
fs.writeFileSync('data/raw/wiki_extracts.json', JSON.stringify(out));
for (const [title, text] of Object.entries(out)) {
  const lines = text.split(/\n+/).filter((l) => /20(2[4-9])|annual festival|celebrated (in|on)|held (in|on|every)|Pooram Nakshatram|Bharani nakshatram|Thiruvonam|Ekadasi/i.test(l)).map((l) => l.slice(0, 260));
  console.log('\n##', title, '|', lines.slice(0, 4).join(' // '));
}
