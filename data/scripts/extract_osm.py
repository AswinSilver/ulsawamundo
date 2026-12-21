"""Extract named Hindu temples & Christian churches from the Kerala OSM extract.
Output: data/raw/osm/worship.json  (source: OpenStreetMap contributors, ODbL)
"""
import json, sys, time
import osmium

sys.stdout.reconfigure(encoding="utf-8")
SRC = ".runtime/kerala.osm.pbf"
OUT = "data/raw/osm/worship.json"
BBOX = (8.15, 74.75, 12.90, 77.60)  # minlat, minlon, maxlat, maxlon


def in_bbox(lat, lon):
    return BBOX[0] <= lat <= BBOX[2] and BBOX[1] <= lon <= BBOX[3]


class Handler(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.items = []
        self.way_refs = {}
        self.skipped_rels = 0

    def _extract(self, obj, lat, lon, kind):
        tags = obj.tags
        if tags.get("amenity") != "place_of_worship":
            return
        religion = (tags.get("religion") or "").lower()
        if religion not in ("hindu", "christian"):
            return
        name = (tags.get("name") or "").strip()
        if not name or len(name) < 2:
            return
        if not in_bbox(lat, lon):
            return
        out = {
            "osm": f"{kind}/{obj.id}",
            "name": name,
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "religion": religion,
            "denomination": tags.get("denomination") or "",
            "name_ml": tags.get("name:ml") or "",
            "website": tags.get("website") or tags.get("contact:website") or "",
            "phone": tags.get("phone") or tags.get("contact:phone") or "",
            "wikidata": tags.get("wikidata") or "",
            "wikipedia": tags.get("wikipedia") or "",
            "addr_city": tags.get("addr:city") or tags.get("addr:town") or tags.get("addr:village") or "",
            "addr_street": tags.get("addr:street") or "",
            "addr_postcode": tags.get("addr:postcode") or "",
            "building": tags.get("building") or "",
        }
        self.items.append(out)

    def node(self, n):
        if n.location.valid():
            self._extract(n, n.location.lat, n.location.lon, "node")

    def way(self, w):
        tags = w.tags
        if tags.get("amenity") != "place_of_worship":
            return
        try:
            lats, lons = [], []
            for nd in w.nodes:
                if nd.location.valid():
                    lats.append(nd.location.lat); lons.append(nd.location.lon)
            if not lats:
                return
            self._extract(w, sum(lats) / len(lats), sum(lons) / len(lons), "way")
        except Exception:
            pass

    def relation(self, r):
        tags = r.tags
        if tags.get("amenity") == "place_of_worship" and tags.get("type") == "multipolygon":
            self.skipped_rels += 1


t = time.time()
h = Handler()
h.apply_file(SRC, locations=True, idx="flex_mem")
json.dump(h.items, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
from collections import Counter
c = Counter((x["religion"], x["denomination"].lower() or "unspecified") for x in h.items)
print("extracted", len(h.items), "in", round(time.time() - t, 1), "s; skipped multipolygon relations:", h.skipped_rels)
for (rel, den), n in c.most_common(25):
    print(f"  {rel:10s} {den:28s} {n}")
