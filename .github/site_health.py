"""Daily site health check run by GitHub Actions (no local machine needed). Exit 1 on any problem.
Checks: robots.txt, every sitemap URL answers 200 with its own canonical tag and no noindex robots tag,
the IndexNow key file, and zero dead internal links or missing anchors in the repository's pages."""
import re, sys, pathlib, urllib.request, urllib.parse as u, concurrent.futures as cf
HOST = 'https://kelvarionworks.com'
UA = {'User-Agent': 'kelvarion-site-health/1.0'}
R = pathlib.Path(__file__).resolve().parent.parent
problems = []
def get(url):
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
print('sitemap urls', len(urls), '| html pages', len(pages), '| dead links', len(dead), '| problems', len(problems))
for x in problems[:60]: print(' -', x)
sys.exit(1 if problems else 0)
