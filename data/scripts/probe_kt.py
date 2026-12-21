import re, sys
sys.stdout.reconfigure(encoding="utf-8")
h = open("data/raw/kt_event_calendar_.html", encoding="utf-8").read()
print(len(h))
for m in re.findall(r'<script[^>]+src="([^"]+)"', h)[:20]:
    print("SRC", m[:200])
for m in sorted(set(re.findall(r'https?://[a-z0-9.\-]+/[^"\' <>]+', h))):
    if any(k in m for k in ["api", "json", "event", "calendar"]) and "keralatourism.org" in m:
        print("URL", m[:200])
idx = h.find("Loading...")
print(repr(h[max(0, idx - 1200):idx + 300]))
for m in re.findall(r'["\'](/[^"\']*(?:api|event)[^"\']*)["\']', h)[:30]:
    print("PATH", m[:160])
