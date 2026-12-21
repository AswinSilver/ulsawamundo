import fs from 'node:fs';
const titles = ['Thrissur Pooram', 'Attukal Pongala', 'Chettikulangara Bharani', 'Kodungallur Bharani', 'Chinakkathoor Pooram', 'Kalpathi Ratholsavam', 'Guruvayur Ekadasi', 'Makaravilakku', 'Manarcad', 'Arthunkal', 'Edathua', 'Parumala', 'Maramon Convention', 'Malayattoor', 'Ambalappuzha', 'Aranmula', 'Kollam Pooram', 'Peruvanam Pooram', 'Arattupuzha Pooram', 'Nenmara Vallanghy Vela', 'Uthralikavu Pooram', 'Oachira', 'Padmanabhaswamy Temple', 'Sabarimala', 'Chottanikkara Temple', 'Ernakulathappan Temple', 'Thirunakkara Mahadevar Temple', 'Sree Poornathrayeesa Temple', 'Kandiyoor Sree Mahadeva Temple', 'Mullakkal Temple', 'Thiruvambady', 'Paramekkavu', 'Vadakkunnathan Temple', 'Tali Shiva Temple', 'Valliyoorkkavu', 'Sree Vallabha Temple', 'Kottarakkara Sree Mahaganapathi Temple', 'Sree Krishna Temple, Ambalappuzha', 'Thrikkakara Temple', 'St. George\'s Church, Edappally', 'St. Mary\'s Church, Manarcad', 'St. Andrew\'s Basilica, Arthunkal', 'St. George\'s Church, Edathua', 'St. Mary\'s Church, Koratty', 'St. Thomas Church, Malayattoor', 'St. Francis Church, Kochi', 'Santa Cruz Basilica', 'St. George\'s Syrian Orthodox Church, Karingachira', 'Parumala Church', 'St. Mary\'s Orthodox Church, Niranam', 'St. Mary\'s Syro-Malabar Church, Ernakulam'];
const out = {};
for (const title of titles) {
  try {
    const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts&explaintext=1&titles=' + encodeURIComponent(title);
    const r = await fetch(u, { headers: { 'User-Agent': 'UlsavamKerala/1.0 (research; contact dev@example.org)' } });
    const j = await r.json();
    for (const p of Object.values(j.query.pages)) {
      if (p.extract) out[p.title] = p.extract;
    }
  } catch (e) { console.error('ERR', title); }
}
fs.writeFileSync('data/raw/wiki_extracts.json', JSON.stringify(out));
const summary = {};
for (const [title, text] of Object.entries(out)) {
  const sents = text.replace(/\n+/g, ' ').split(/(?<=[.!?])\s+/).filter((s) => /(20(2[4-9]))|(annual (festival|feast|fair)|perunnal|pooram nakshatram|bharani nakshatram|celebrated (on|in) (the )?(month|day)|held (every|in the month|on the|during)|for \d+ days|days in)/i.test(s)).map((s) => s.slice(0, 240));
  summary[title] = sents.slice(0, 6);
}
fs.writeFileSync('data/raw/wiki_summary.json', JSON.stringify(summary, null, 1));
for (const [t, ss] of Object.entries(summary)) console.log('\n##', t, '\n • ' + ss.slice(0, 3).join('\n • '));
