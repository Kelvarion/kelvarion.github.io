"""Daily site health check run by GitHub Actions (no local machine needed). Exit 1 on any problem.
Checks: robots.txt, every sitemap URL answers 200 with its own canonical tag and no noindex robots tag,
the IndexNow key file, Roblox prices against the store, and zero dead internal links or missing anchors in the repository's pages."""
import html, json, os, re, sys, time, pathlib, urllib.request, urllib.parse as u, concurrent.futures as cf
HOST = 'https://kelvarionworks.com'
UA = {'User-Agent': 'kelvarion-site-health/1.0'}
R = pathlib.Path(__file__).resolve().parent.parent
problems = []
def get(url):
    # One lost request is not a fault: a page is only called broken after three tries (run 52073959520, 2026-12-27).
    for wait in (3, 8, 0):
        res = fetch(url)
        if not (res[0] in (0, 429) or res[0] >= 500) or not wait: return res
        print('retry', url, res[0], res[2][:120]); time.sleep(wait)
def fetch(url):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30)
        return r.status, r.geturl(), r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, url, ''
    except Exception as e:
        return 0, url, str(e)
st, _, robots = get(HOST + '/robots.txt')
if st != 200: problems.append('robots.txt status %s' % st)
elif 'Sitemap:' not in robots: problems.append('robots.txt has no Sitemap line')
elif re.search(r'(?im)^user-agent:\s*\*\s*\n(?:.*\n)*?disallow:\s*/\s*$', robots): problems.append('robots.txt blocks everything')
st, _, sm = get(HOST + '/sitemap.xml')
urls = re.findall(r'<loc>([^<]+)</loc>', sm) if st == 200 else []
if st != 200 or len(urls) < 100: problems.append('sitemap.xml status %s, %d urls' % (st, len(urls)))
def page(url):
    st, final, b = get(url)
    out = []
    if st != 200: return ['%s status %s' % (url, st)]
    if final != url: out.append('%s redirects to %s' % (url, final))
    m = re.search(r'<link rel="canonical" href="([^"]+)"', b)
    if not m: out.append(url + ' has no canonical tag')
    elif m.group(1) != url: out.append('%s canonical is %s' % (url, m.group(1)))
    head = re.sub(r'(?s)<script.*?</script>|<style.*?</style>', '', b.split('</head>')[0])
    if re.search(r'(?i)<meta[^>]+name=["\']robots["\'][^>]*noindex', head): out.append(url + ' has noindex but is in the sitemap')
    return out
with cf.ThreadPoolExecutor(8) as ex:
    for res in ex.map(page, urls): problems += res
for key in R.glob('*.txt'):
    if re.fullmatch(r'[0-9a-f]{32}', key.stem):
        st, _, body = get('%s/%s' % (HOST, key.name))
        if st != 200 or body.strip() != key.stem: problems.append('IndexNow key file %s status %s' % (key.name, st))
pages = [p for p in R.rglob('*.html') if '.git' not in p.parts]
dead = []
for p in pages:
    s = re.sub(r'(?s)<script(?![^>]*ld\+json).*?</script>', '', p.read_text(encoding='utf-8', errors='replace'))
    base = HOST + '/' + p.relative_to(R).as_posix()
    for h in re.findall(r'(?:href|src|poster)="([^"]*)"', s):
        if h.startswith(('data:', 'mailto:', 'tel:', 'javascript:')): continue
        t = u.urlsplit(u.urljoin(base, h))
        if t.netloc not in ('kelvarionworks.com', 'kelvarion.github.io'): continue
        f = R / u.unquote(t.path).lstrip('/')
        if f.is_dir(): f = f / 'index.html'
        if not f.exists(): dead.append('%s -> %s' % (p.relative_to(R).as_posix(), h))
        elif t.fragment and f.suffix == '.html' and 'id="%s"' % t.fragment not in f.read_text(encoding='utf-8', errors='replace') and not t.fragment.startswith('page='):
            dead.append('%s -> %s (missing anchor)' % (p.relative_to(R).as_posix(), h))
if dead: problems.append('%d dead internal links, first: %s' % (len(dead), '; '.join(dead[:10])))
# Sound previews: a page with play buttons carries the script that plays them (the free-sounds page had none, W-494).
for p in R.glob('assets/sound-previews/*/index.html'):
    s = p.read_text(encoding='utf-8', errors='replace')
    if re.search(r'<button[^>]*data-src=', s) and not any('new Audio(' in x for x in re.findall(r'(?s)<script\b[^>]*>(.*?)</script>', s)):
        problems.append('%s has play buttons and no player script' % p.relative_to(R).as_posix())
# Roblox Creator Store: every price shown beside a product equals the store's price, and an item the
# store does not offer says so right after its link. One public request per id in a run (order webhub-42).
def plain(x): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip()
def store(asset):
    for attempt in range(3):
        st, _, body = get('https://apis.roblox.com/toolbox-service/v1/items/details?assetIds=' + asset)
        if st in (200, 404): break
        time.sleep(5)
    if st == 404: return False, None
    if st != 200: return None, None
    data = json.loads(body).get('data') or []
    fiat = (data[0].get('fiatProduct') or {}) if data else {}
    q = (fiat.get('purchasePrice') or {}).get('quantity') or {}
    price = '%.2f' % (int(q.get('significand', 0)) * 10 ** int(q.get('exponent', 0))) if q else None
    return bool(fiat.get('purchasable')), price
LINK = re.compile(r'(?s)<a\b[^>]*href="https://create\.roblox\.com/store/asset/(\d+)[^"]*"[^>]*>(.*?)</a>')
shop, faults = {}, []
for p in pages:
    s = re.sub(r'(?s)<script.*?</script>|<style.*?</style>', ' ', p.read_text(encoding='utf-8', errors='replace'))
    name = p.relative_to(R).as_posix()
    links = list(LINK.finditer(s))
    for m in links:
        a = m.group(1)
        if a not in shop:
            shop[a] = store(a); time.sleep(0.7)
        offered, price = shop[a]
        if offered is None: continue
        if not offered:
            if not re.search(r'(?i)not (on sale|available) at the moment', plain(m.group(2) + s[m.end():m.end() + 120])):
                faults.append('%s: item %s is not offered by the store and the link does not say so' % (name, a))
        else:
            for f in re.findall(r'\$(\d+(?:\.\d\d)?)', plain(m.group(2))):
                if '%.2f' % float(f) != price: faults.append('%s: link to %s says $%s, store charges $%s' % (name, a, f, price))
    for block in re.findall(r'(?s)<(?:article|aside)\b.*?</(?:article|aside)>', s):
        ids = {m.group(1) for m in LINK.finditer(block)}
        if len(ids) != 1: continue
        offered, price = shop.get(min(ids), (None, None))
        if not offered: continue
        for f in re.findall(r'\$(\d+(?:\.\d\d)?)', plain(block)):
            if '%.2f' % float(f) != price: faults.append('%s: box for %s says $%s, store charges $%s' % (name, min(ids), f, price))
unread = sorted(a for a, v in shop.items() if v[0] is None)
if unread: problems.append('Roblox store could not be read for ids %s' % ', '.join(unread))
faults = sorted(set(faults))
if faults: problems.append('%d Roblox price faults, first: %s' % (len(faults), '; '.join(faults[:10])))
print('roblox items', len(shop), '| price faults', len(faults))
print('sitemap urls', len(urls), '| html pages', len(pages), '| dead links', len(dead), '| problems', len(problems))
for x in problems[:60]: print(' -', x)
if os.environ.get('GITHUB_ACTIONS'):
    for x in problems[:10]: print('::error title=Site health::' + x.replace('%', '%25').replace('\n', ' ')[:900])
sys.exit(1 if problems else 0)
