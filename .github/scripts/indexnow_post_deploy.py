"""After a GitHub Pages deploy: tell IndexNow (Bing, Yandex, Seznam, DuckDuckGo and others) about the pages that changed.
Reads the commits of the last 30 minutes, keeps the changed pages that are listed in sitemap.xml, checks each one answers 200 on the live
site (retrying while Pages finishes publishing), then posts them with the key file at the site root. No secrets are used.
usage: python3 .github/scripts/indexnow_post_deploy.py [--sitemap-all] [--dry-run]
(--sitemap-all submits every sitemap URL; --dry-run only lists the candidates)"""
import json, os, re, subprocess, sys, time, pathlib, urllib.request, concurrent.futures as cf
HOST = 'https://kelvarionworks.com'
ROOT = pathlib.Path(__file__).resolve().parents[2]
UA = {'User-Agent': 'site-indexnow-post-deploy/1.0'}

def sitemap_urls(text):
    return re.findall(r'<loc>([^<]+)</loc>', text)

def urls_from_files(files, in_sitemap):
    """Changed repository files -> live page URLs that are listed in the sitemap."""
    out = []
    for f in files:
        f = f.strip().replace('\\', '/')
        if f == 'index.html': url = HOST + '/'
        elif f.endswith('/index.html'): url = '%s/%s/' % (HOST, f[:-len('/index.html')])
        else: continue
        if url in in_sitemap and url not in out: out.append(url)
    return out

def changed_files(minutes=30, max_commits=20):
    n = subprocess.run(['git', 'rev-list', '--count', '--since=%d minutes ago' % minutes, 'HEAD'], capture_output=True, text=True, cwd=ROOT).stdout.strip()
    n = max(1, min(int(n or 1), max_commits))
    r = subprocess.run(['git', 'diff', '--name-only', 'HEAD~%d' % n, 'HEAD'], capture_output=True, text=True, cwd=ROOT)
    return r.stdout.split('\n') if r.returncode == 0 else []

def find_key():
    keys = [f for f in ROOT.glob('*.txt') if re.fullmatch(r'[0-9a-f]{32}', f.stem) and f.read_text().strip() == f.stem]
    assert len(keys) == 1, 'expected exactly one IndexNow key file at the site root, found %r' % keys
    return keys[0].stem

def live_ok(url, tries=4, wait=20):
    for i in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url + '?v=%d' % int(time.time()), headers=UA), timeout=30)
            if r.status == 200: return True
        except Exception:
            pass
        if i < tries - 1: time.sleep(wait)
    return False

def submit(urls, key):
    body = json.dumps({'host': HOST.split('//')[1], 'key': key, 'keyLocation': '%s/%s.txt' % (HOST, key), 'urlList': urls[:10000]}).encode()
    req = urllib.request.Request('https://api.indexnow.org/indexnow', data=body, headers={'Content-Type': 'application/json; charset=utf-8', **UA})
    try:
        return urllib.request.urlopen(req, timeout=30).status
    except urllib.error.HTTPError as e:
        return e.code

def main(argv):
    sm = sitemap_urls((ROOT / 'sitemap.xml').read_text(encoding='utf-8'))
    urls = sm if '--sitemap-all' in argv else urls_from_files(changed_files(), set(sm))
    lines = ['IndexNow after deploy: %d candidate page(s)' % len(urls)]
    if '--dry-run' in argv:
        print('\n'.join(lines + urls[:20])); return 0
    if urls:
        with cf.ThreadPoolExecutor(6) as ex: ok = list(ex.map(live_ok, urls))
        good = [u for u, k in zip(urls, ok) if k]
        lines += ['not live yet (skipped): ' + u for u, k in zip(urls, ok) if not k]
        code = submit(good, find_key()) if good else None
        lines.append('submitted %d url(s), IndexNow answered %s' % (len(good), code))
        failed = bool(good) and code not in (200, 202)
    else:
        failed = False
    print('\n'.join(lines))
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f: f.write('\n'.join('- ' + l for l in lines) + '\n')
    return 1 if failed else 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
