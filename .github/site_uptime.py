"""Hourly uptime check run by GitHub Actions. Plain GET requests only, nothing is posted, so no analytics event is created.
The Stripe payment links are deliberately not checked here (checked only when a link changes).
Each target is tried up to 3 times, 30 seconds apart, so one blip does not fail the run. Exit 1 if any target stays down."""
import sys, time, urllib.request
UA = {'User-Agent': 'kelvarion-site-uptime/1.0'}
H = 'https://kelvarionworks.com'
# (url, expected status, text that must be in the body)
TARGETS = [
    (H + '/', 200, 'Kelvarion'),
    (H + '/sitemap.xml', 200, '<urlset'),
    (H + '/trades/quote/', 200, 'estimate'),
    (H + '/trades/change-order/', 200, 'change order'),
    # The counter worker has no health route: a live worker answers GET / with 404 and the body "Not found".
    ('https://c.kelvarionworks.com/', 404, 'Not found'),
]
def fetch(url):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20)
        return r.status, r.read(400000).decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, e.read(2000).decode('utf-8', 'replace')
    except Exception as e:
        return 0, str(e)
down = []
for url, want, text in TARGETS:
    for attempt in range(3):
        st, body = fetch(url)
        ok = st == want and text.lower() in body.lower()
        if ok: break
        if attempt < 2: time.sleep(30)
    print('%s %s (status %s, wanted %s)' % ('ok  ' if ok else 'DOWN', url, st, want))
    if not ok: down.append(url)
sys.exit(1 if down else 0)
