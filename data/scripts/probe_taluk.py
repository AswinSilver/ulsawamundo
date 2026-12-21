import json, sys, collections
sys.stdout.reconfigure(encoding="utf-8")
gj = json.load(open("data/raw/geo/taluk.geojson", encoding="utf-8"))
print("features", len(gj["features"]))
print("props sample", gj["features"][0]["properties"])
keys = collections.Counter()
for f in gj["features"]:
    for k in f["properties"]:
        keys[k] += 1
print("keys", keys)
types = collections.Counter(f["geometry"]["type"] for f in gj["features"])
print("types", types)
for f in gj["features"][:6]:
    print({k: f["properties"][k] for k in f["properties"]})
# count by district if property present
for k in gj["features"][0]["properties"]:
    if "dist" in k.lower():
        c = collections.Counter(f["properties"].get(k) for f in gj["features"])
        print("by", k, len(c), c.most_common(20))
names = [f["properties"].get("TALUK") or f["properties"].get("name") for f in gj["features"]]
print("names", names[:80])
