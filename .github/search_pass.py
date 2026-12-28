"""Search pass over the repository's own pages: what a search engine and a buyer coming from one would meet.
Read-only. Run: python -X utf8 .github/search_pass.py [--live] [--all]
Eleven checks, each with a count and at most 15 examples (--all prints every one). Checks 1, 3, 5, 6, 7 and 9 are
faults and make the exit code 1; the others are notes. --live also asks the site for every sitemap address, 8 at a time.
site_health.py stays the daily check of the live site (Roblox prices, key file, sound buttons); this one reads the files."""
import collections, concurrent.futures as cf, datetime, html, html.parser, json, os, pathlib, re, sys, urllib.parse as u, urllib.request
HOST = 'https://kelvarionworks.com'
UA = {'User-Agent': 'Mozilla/5.0 (compatible; site-check/1.0)'}
R = pathlib.Path(__file__).resolve().parent.parent
LIVE, ALL = '--live' in sys.argv, '--all' in sys.argv
FAULT = {1, 3, 5, 6, 7, 9}
NAMES = {1: 'sitemap addresses open and may be indexed', 2: 'indexable pages missing from the sitemap', 3: 'one canonical, naming the page itself',
         4: 'title and description', 5: 'one h1', 6: 'structured data agrees with the page', 7: 'inside links and anchors',
         8: 'selling pages with fewer than 2 inside links', 9: 'robots.txt and llms.txt', 10: 'images', 11: 'sitemap dates'}
SHOPS = ('gumroad.com/l/', 'itch.io', 'etsy.com/listing', 'buy.stripe.com', 'payhip', 'chromewebstore', 'addons.mozilla.org',
         'microsoftedge.microsoft.com', 'play.google.com')
# Judged by hand and left as they are: (check, page or start of a path): reason.
KEEP = {
    (2, 'google6685515d5d17d90a.html'): 'Search Console ownership file, no page for visitors',
    (5, 'play/cancel-the-subscription/index.html'): 'the game writes its h1 on the first screen (line 989)',
    (5, 'play/signal-and-static/index.html'): 'the game writes its h1 on the title screen (ui.js, id sp-title)',
}
hits, kept = collections.defaultdict(list), collections.Counter()
def hit(n, page, what):
    for (c, start), _ in KEEP.items():
        if c == n and page.startswith(start): kept[n] += 1; return
    hits[n].append('%s: %s' % (page, what))
def norm(x): return re.sub(r'\W+', ' ', html.unescape(x).replace('\u2019', "'").lower()).strip()

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
class Page(html.parser.HTMLParser):
    """One page: head tags, headings, ids, links (with 'shared' = inside header, nav, footer or offer bar), images, data blocks, text."""
    def __init__(self, rel, raw):
        super().__init__(convert_charrefs=True)
        self.rel, self.raw = rel, raw
        self.url = HOST + '/' + (rel[:-10] if rel.endswith('index.html') else rel)
        self.title, self.metas, self.canon, self.h1, self.ids = [], collections.defaultdict(list), [], [], set()
        self.links, self.imgs, self.ld, self.text, self.refs, self.base = [], [], [], [], [], None
        self.refresh, self.stack, self.buf = None, [], None
        self.feed(raw); self.close()
        self.visible = norm(' '.join(self.text)); self.plain = re.sub(r'\s+', ' ', ' '.join(self.text))
        robots = ' '.join(self.metas['robots'] + self.metas['googlebot']).lower()
        self.noindex = 'noindex' in robots or re.search(r'\bnone\b', robots) is not None
        self.selfcanon = self.canon in ([], [self.url])
        self.indexable = not self.noindex and self.refresh is None and self.selfcanon
    def within(self, *names): return any(t in names or 'kwbar' in c for t, c in self.stack)
    def handle_starttag(self, t, attrs):
        a = {k: (v or '') for k, v in attrs}; cls = a.get('class', '').split()
        if a.get('id'): self.ids.add(a['id'])
        if t == 'a' and a.get('name'): self.ids.add(a['name'])
        svg = any(x == 'svg' for x, _ in self.stack)
        if t == 'title' and not svg: self.title.append('')
        if t == 'meta':
            k = (a.get('name') or a.get('property') or '').lower()
            if k: self.metas[k].append(a.get('content', '').strip())
            if a.get('http-equiv', '').lower() == 'refresh': self.refresh = a.get('content', '')
        if t == 'link' and 'canonical' in a.get('rel', '').lower().split(): self.canon.append(a.get('href', ''))
        if t == 'h1': self.h1.append('')
        if t == 'a' and 'href' in a: self.links.append((a['href'].strip(), self.within('header', 'nav', 'footer'), self.getpos()[0]))
        for k in ('href', 'src', 'poster', 'data-src'):
            if a.get(k) and not svg: self.refs.append((a[k].strip(), self.getpos()[0]))
        for part in a.get('srcset', '').split(','):
            if part.strip(): self.refs.append((part.split()[0], self.getpos()[0]))
        if t == 'img': self.imgs.append((a, self.getpos()[0]))
        if t == 'script' and 'ld+json' in a.get('type', '').lower(): self.ld.append(['', self.getpos()[0]])
        if t not in VOID: self.stack.append((t, cls if t != 'script' or 'ld+json' not in a.get('type', '').lower() else ['ld']))
    def handle_startendtag(self, t, attrs):
        self.handle_starttag(t, attrs)
        if t not in VOID: self.stack.pop()
    def handle_endtag(self, t):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == t: del self.stack[i:]; break
    def handle_data(self, d):
        t, c = self.stack[-1] if self.stack else ('', [])
        if t == 'script':
            if c == ['ld']: self.ld[-1][0] += d
            return
        if t in ('style', 'template'): return
        if t == 'title':
            if self.title and not any(x == 'svg' for x, _ in self.stack): self.title[-1] += d
            return
        if any(x == 'h1' for x, _ in self.stack): self.h1[-1] += d
        self.text.append(d)

# Exact names, because GitHub Pages tells capitals apart and a Windows disk does not.
FILES = {p.relative_to(R).as_posix() for p in R.rglob('*') if p.is_file() and '.git' not in p.relative_to(R).parts}
P = {r: Page(r, (R / r).read_text(encoding='utf-8', errors='replace')) for r in sorted(FILES) if r.endswith('.html')}
def target(url):
    """Address on this site -> (file name in the repository or None, fragment); (False, '') for other hosts."""
    t = u.urlsplit(url)
    if t.scheme not in ('http', 'https') or t.netloc not in ('kelvarionworks.com', 'www.kelvarionworks.com'): return False, ''
    f = u.unquote(t.path).lstrip('/')
    for cand in ([f + 'index.html'] if f == '' or f.endswith('/') else [f, f + '/index.html', f + '.html']):
        if cand in FILES: return cand, u.unquote(t.fragment)
    return None, u.unquote(t.fragment)

# 1 and 11: the sitemap
sm = (R / 'sitemap.xml').read_text(encoding='utf-8')
entries = [(re.search(r'<loc>\s*([^<]+?)\s*</loc>', x), re.search(r'<lastmod>\s*([^<]*?)\s*</lastmod>', x)) for x in re.findall(r'(?s)<url>(.*?)</url>', sm)]
urls = [html.unescape(m.group(1)) for m, _ in entries if m]
robots = (R / 'robots.txt').read_text(encoding='utf-8')
blocked, agent, rules = [], [], False
for line in robots.splitlines():
    k, _, v = line.split('#')[0].partition(':'); k, v = k.strip().lower(), v.strip()
    if k == 'user-agent':
        if rules: agent, rules = [], False  # a new group starts
        agent.append(v.lower())
    elif k in ('allow', 'disallow'):
        rules = True
        if v and k == 'disallow' and '*' in agent: blocked.append(v)
def is_blocked(url): return any(re.match(re.escape(b).replace(r'\*', '.*').replace(r'\$', '$'), u.urlsplit(url).path) for b in blocked)
for url, n in collections.Counter(urls).items():
    if n > 1: hit(1, url, 'listed %d times' % n)
for url in urls:
    f, _ = target(url)
    if not f: hit(1, url, 'no file for this address'); continue
    if is_blocked(url): hit(1, url, 'blocked by robots.txt')
    if f in P:
        p = P[f]
        if p.noindex: hit(1, url, 'has noindex')
        if p.refresh is not None: hit(1, url, 'forwards to ' + p.refresh)
        if p.url != url: hit(1, url, 'the page lives at ' + p.url)
today = datetime.datetime.now(datetime.timezone.utc).date() + datetime.timedelta(days=1)  # a day of grace for time zones
for m, d in entries:
    try:
        if not d: raise ValueError('no lastmod')
        if datetime.date.fromisoformat(d.group(1)[:10]) > today: hit(11, m.group(1), 'lastmod in the future ' + d.group(1))
    except ValueError as e: hit(11, m.group(1) if m else '?', 'lastmod not valid: %s' % e)

# 2 to 5: the head of every page that may be indexed
inmap, titles, descs = set(urls), collections.defaultdict(list), collections.defaultdict(list)
idx = [p for p in P.values() if p.indexable]
for p in P.values():
    if p.noindex or p.refresh is not None: continue
    if p.url not in inmap: hit(2, p.rel, 'may be indexed and is not in the sitemap')
    if (3, p.rel) in KEEP or p.rel.startswith('google') and not p.canon: continue
    if len(p.canon) != 1: hit(3, p.rel, '%d canonical tags' % len(p.canon))
    elif p.canon[0] != p.url: hit(3, p.rel, 'canonical names ' + p.canon[0])
for p in idx:
    if p.rel.startswith('google'): continue
    title, desc = re.sub(r'\s+', ' ', ''.join(p.title)).strip(), p.metas['description']
    if len(p.title) != 1 or not title: hit(4, p.rel, '%d titles' % len(p.title))
    elif len(title) > 65: hit(4, p.rel, 'title %d characters: %s' % (len(title), title))
    titles[title].append(p.rel)
    if len(desc) != 1 or not desc[0]: hit(4, p.rel, '%d descriptions' % len(desc))
    elif not 50 <= len(desc[0]) <= 170: hit(4, p.rel, 'description %d characters' % len(desc[0]))
    if desc: descs[desc[0]].append(p.rel)
    if len(p.h1) != 1: hit(5, p.rel, '%d h1: %s' % (len(p.h1), ' | '.join(x.strip()[:60] for x in p.h1)))
    elif not p.h1[0].strip() and not re.search(r'(?s)<h1\b[^>]*>.*?alt="[^"]+".*?</h1>', p.raw): hit(5, p.rel, 'empty h1')
for name, group in (('title', titles), ('description', descs)):
    for text, rels in group.items():
        if len(rels) > 1: hit(4, rels[0], 'same %s as %s: %s' % (name, ', '.join(rels[1:]), text[:90]))

# 6: structured data against the visible text
def nodes(o):
    if isinstance(o, dict):
        yield o
        for v in o.values(): yield from nodes(v)
    elif isinstance(o, list):
        for v in o: yield from nodes(v)
def types(o): t = o.get('@type', ''); return set(t if isinstance(t, list) else [t])
def words(x): return {w[:5] for w in norm(x).split() if len(w) > 3 or w.isdigit()} - {'free', 'with', 'your', 'from', 'that', 'this', 'kelva'}
def head(p): return ' '.join(p.title + p.h1)
def named(o, p):
    """Is this name the page's own wording? Exact, or most of its words in the title and heading (of the page it links to, if any);
    for a service or product among several, most of its words anywhere on the page."""
    if norm(o['name']) in p.visible: return True
    want, f = words(o['name']), target(str(o.get('url', '')))[0]
    if not want: return False
    if len(want & words(head(P[f] if f in P else p))) >= len(want) / 2: return True
    return bool(types(o) & {'Service', 'Product'}) and len(want & words(p.plain)) >= len(want) * .75
GOODS = {'Product', 'SoftwareApplication', 'WebApplication', 'MobileApplication', 'VideoGame', 'Service'}
def money(text): return {float(x.replace(',', '')) for x in re.findall(r'(?:\$|USD\s?)\s?(\d[\d,]*(?:\.\d+)?)', text)} | {float(x) for x in re.findall(r'(\d+(?:\.\d+)?)\s?(?:USD|dollars)', text)}
for p in P.values():
    if p.noindex or p.refresh is not None: continue
    shown = money(p.plain)
    for raw, line in p.ld:
        try: data = json.loads(raw)
        except ValueError as e: hit(6, p.rel, 'line %d does not parse: %s' % (line, e)); continue
        for o in nodes(data):
            t = types(o)
            if t & GOODS and o.get('name'):
                if not named(o, p): hit(6, p.rel, 'line %d name "%s" is not what the page calls it: "%s"' % (line, o['name'], ' '.join(p.h1).strip()[:80]))
            if 'Product' in t and not {'offers', 'review', 'aggregateRating'} & set(o):
                hit(6, p.rel, 'line %d Product without an offer (search engines report it as an error): %s' % (line, o.get('name')))
            if t & {'Offer', 'AggregateOffer'}:
                for k in ('price', 'lowPrice', 'highPrice'):
                    if k not in o: continue
                    try: v = float(str(o[k]).replace(',', ''))
                    except ValueError: hit(6, p.rel, 'line %d %s "%s" is not a number' % (line, k, o[k])); continue
                    if v == 0:
                        if not (re.search(r'(?i)\bfree\b|\$0\b|no cost', p.plain)): hit(6, p.rel, 'line %d says price 0, the page does not say free' % line)
                    elif v not in shown: hit(6, p.rel, 'line %d says %s %s, the page shows %s' % (line, k, o[k], ', '.join('$%g' % x for x in sorted(shown)) or 'no price'))
                if o.get('priceCurrency', 'USD') != 'USD' and o['priceCurrency'] not in p.plain: hit(6, p.rel, 'line %d currency %s' % (line, o['priceCurrency']))
                if 'price' in o and 'priceCurrency' not in o: hit(6, p.rel, 'line %d price without currency' % line)
                if str(o.get('priceValidUntil', '9999')) < str(today): hit(6, p.rel, 'line %d priceValidUntil %s is past' % (line, o['priceValidUntil']))
                off = re.search(r'(?i)sold out|out of stock|not on sale|not for sale|no longer sold|off sale|coming soon|not yet available|not available at the moment', p.plain)
                if off and 'InStock' in str(o.get('availability')): hit(6, p.rel, 'line %d says InStock, the page says "%s"' % (line, p.plain[max(0, off.start() - 50):off.end() + 30]))
                if re.search('OutOfStock|Discontinued|SoldOut|PreOrder', str(o.get('availability'))) and not off and not re.search(r'(?i)pre-?order|open testing|closed test', p.plain):
                    hit(6, p.rel, 'line %d says %s, the page does not' % (line, o['availability']))
            for k in ('aggregateRating', 'review', 'reviews'):
                if k in o:
                    v = o[k].get('ratingValue') if isinstance(o[k], dict) else None
                    if v is None or str(v) not in p.plain: hit(6, p.rel, 'line %d has %s that the page does not show' % (line, k))
            if 'Question' in t and norm(o.get('name', '')) not in p.visible: hit(6, p.rel, 'line %d question not on the page: %s' % (line, o.get('name')))

# 7: links, files and anchors, exact capitals; 8: links into the selling pages
into = collections.defaultdict(set)
for p in P.values():
    seen = set()
    for h, line in p.refs:
        if h in seen or not h or h.startswith(('data:', 'mailto:', 'tel:', 'javascript:', 'sms:', 'blob:', 'about:')) or '${' in h or "'+" in h: continue
        seen.add(h)
        try: f, frag = target(u.urljoin(p.url, h))
        except ValueError: hit(7, p.rel, 'line %d not an address: %s' % (line, h)); continue
        if f is False: continue
        if f is None: hit(7, p.rel, 'line %d no file: %s' % (line, h)); continue
        if f in P and frag and frag not in ('top',) and not frag.startswith((':~:', 'page=')) and frag not in P[f].ids and not re.search(r'''id=\\?["']?%s\b''' % re.escape(frag), P[f].raw):
            hit(7, p.rel, 'line %d no anchor: %s' % (line, h))
        if f in P and P[f].refresh is not None and p.refresh is None: hit(7, p.rel, 'line %d leads to a page that forwards: %s' % (line, h))
        path = u.urlsplit(u.urljoin(p.url, h)).path
        if f in P and f.endswith('/index.html') and not path.endswith(('/', '.html')): hit(7, p.rel, 'line %d misses the last slash (one extra redirect): %s' % (line, h))
    if p.indexable:
        for h, shared, _ in p.links:
            if shared: continue
            try: f, _ = target(u.urljoin(p.url, h))
            except ValueError: continue
            if f and f != p.rel: into[f].add(p.rel)
def sells(p): return p.indexable and any(any(s in h for s in SHOPS) for h, shared, _ in p.links if not shared)
shop = [p for p in P.values() if sells(p)]
for p in sorted(shop, key=lambda p: len(into[p.rel])):
    if len(into[p.rel]) < 2 and p.rel != 'index.html': hit(8, p.rel, '%d inside links%s' % (len(into[p.rel]), ' (%s)' % ', '.join(into[p.rel]) if into[p.rel] else ''))

# 9: robots.txt and llms*.txt
if HOST + '/sitemap.xml' not in re.findall(r'(?im)^sitemap:\s*(\S+)', robots): hit(9, 'robots.txt', 'does not name the sitemap')
for b in blocked:
    if b == '/': hit(9, 'robots.txt', 'blocks everything')
for name in ['robots.txt'] + sorted(f for f in FILES if re.fullmatch(r'llms[\w-]*\.txt', f)):
    for n, line in enumerate((R / name).read_text(encoding='utf-8').splitlines(), 1):
        found = [x.rstrip('.,;:)') for x in re.findall(r'https?://[^\s<>\]")]+', line)]
        for x in found:
            f, frag = target(x)
            if f is False or x.endswith('sitemap.xml'): continue
            if f is None: hit(9, name, 'line %d no file: %s' % (n, x)); continue
            if f in P and not P[f].indexable: hit(9, name, 'line %d page may not be indexed: %s' % (n, x))
            elif f in P and P[f].url != x.split('#')[0].split('?')[0]: hit(9, name, 'line %d not the canonical address: %s' % (n, x))
            if f in P and frag and frag not in P[f].ids: hit(9, name, 'line %d no anchor: %s' % (n, x))
            if f in P and len(found) == 1:
                for v in sorted(money(line) - money(P[f].plain + ' ' + ' '.join(P[f].metas['description']))): hit(9, name, 'line %d says $%g, %s does not' % (n, v, x))

# 10: images on the selling pages; the share picture on every indexable page
for p in idx:
    for x in p.metas['og:image'] + p.metas['twitter:image']:
        if not x.startswith('https://'): hit(10, p.rel, 'share picture is not an absolute address: ' + x)
        elif target(x)[0] is None: hit(10, p.rel, 'share picture has no file: ' + x)
for p in shop:
    if not p.metas['og:image']: hit(10, p.rel, 'no share picture (og:image)')
    noalt = [n for a, n in p.imgs if 'alt' not in a]; nosize = [n for a, n in p.imgs if not (a.get('width') and a.get('height')) and a.get('src')]
    if noalt: hit(10, p.rel, 'img without alt, lines %s' % noalt[:6])
    if nosize: hit(10, p.rel, 'img without width and height, lines %s' % nosize[:6])

# 1 with --live: every sitemap address answers 200 itself and names itself
class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a): return None
opener = urllib.request.build_opener(Stay)
def ask(url):
    for attempt in range(3):
        try:
            r = opener.open(urllib.request.Request(url, headers=UA), timeout=30)
            return url, r.status, r.headers.get('X-Robots-Tag') or '', r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429: return url, e.code, e.headers.get('Location') or '', ''
            last = e.code
        except Exception as e: last = '%s' % e
    return url, last, '', ''
if LIVE:
    with cf.ThreadPoolExecutor(8) as ex:
        for url, st, extra, body in ex.map(ask, urls):
            if st != 200: hit(1, url, 'live answer %s %s' % (st, extra)); continue
            if 'noindex' in extra: hit(1, url, 'live header ' + extra)
            if url.endswith(('/', '.html')):
                q = Page(target(url)[0] or 'index.html', body)
                if q.canon != [url]: hit(1, url, 'live canonical %s' % q.canon)
                if q.noindex: hit(1, url, 'live page has noindex')

print('pages %d | may be indexed %d | sitemap %d | selling pages %d%s' % (len(P), len(idx), len(urls), len(shop), ' | live' if LIVE else ''))
for n in sorted(NAMES):
    print('\n%d. %s: %d %s%s' % (n, NAMES[n], len(hits[n]), 'faults' if n in FAULT else 'notes', ', %d left as judged' % kept[n] if kept[n] else ''))
    for x in hits[n][:None if ALL else 15]: print('   - ' + x)
bad = sum(len(hits[n]) for n in FAULT)
print('\nfaults %d | notes %d' % (bad, sum(len(v) for k, v in hits.items() if k not in FAULT)))
sys.exit(1 if bad else 0)
