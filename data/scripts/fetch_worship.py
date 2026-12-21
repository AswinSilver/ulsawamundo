import json, sys, time, urllib.parse, urllib.request
sys.stdout.reconfigure(encoding="utf-8")
UA = {"User-Agent": "ulsavam-kerala/1.0 (community festival atlas; educational)"}
q = '[out:json][timeout:170];(nwr["amenity"="place_of_worship"]["religion"~"^(hindu|christian)$"]["name"](8.18,74.80,12.85,77.55););out center;'
eps = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
for attempt in range(2):
    for ep in eps:
        t = time.time()
        try:
            req = urllib.request.Request(ep, data=urllib.parse.urlencode({"data": q}).encode(), headers=UA)
            with urllib.request.urlopen(req, timeout=240) as r:
                d = r.read()
            js = json.loads(d)
            open("data/raw/osm/worship.json", "wb").write(d)
            print("OK", ep.split("/")[2], len(d), len(js.get("elements", [])), round(time.time() - t, 1), "s", flush=True)
            sys.exit(0)
        except Exception as e:
            print("ERR", ep.split("/")[2], repr(e)[:100], round(time.time() - t, 1), flush=True)
            time.sleep(4)
    time.sleep(10)
print("FAILED")
