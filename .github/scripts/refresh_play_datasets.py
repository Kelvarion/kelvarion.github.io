"""Zero-token refresher for the public reference data behind the /play/ web toys.
Sources live in .github/data/play-dataset-sources.json (dataset name -> list of public pages). For each dataset this writes
play/data/<name>.json holding, per source page, its title, HTTP status and a hash of its visible text. The file is rewritten only when
one of those changed, so a quiet week makes no commit. It never invents figures: curated numbers for a toy are added to that toy's own
data file by a person. A dataset with no sources yet is written as a stub.
usage: python3 .github/scripts/refresh_play_datasets.py [--only NAME]"""
import json, re, sys, hashlib, html, time, pathlib, datetime, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[2]
SOURCES = ROOT / '.github' / 'data' / 'play-dataset-sources.json'
OUT = ROOT / 'play' / 'data'
UA = 'SiteDatasetRefresh/1.0 (weekly check of public reference pages)'

def snapshot(url, fetcher=None):
    try:
        if fetcher: return fetcher(url)
        r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=25)
        page = r.read(3_000_000).decode('utf-8', 'replace'); status = r.status
    except urllib.error.HTTPError as e:
        return {'url': url, 'status': e.code, 'title': None, 'text_sha256': None}
    except Exception as e:
        return {'url': url, 'status': 0, 'title': None, 'text_sha256': None, 'error': type(e).__name__}
    m = re.search(r'(?is)<title[^>]*>(.*?)</title>', page)
    text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'(?s)<script.*?</script>|<style.*?</style>', ' ', page)))).strip()
    return {'url': url, 'status': status, 'title': re.sub(r'\s+', ' ', html.unescape(m.group(1))).strip() if m else None, 'text_sha256': hashlib.sha256(text.encode()).hexdigest()}

def build(name, spec, fetcher=None):
    return {'dataset': name, 'schema_version': 1, 'status': 'stub' if not spec.get('sources') else 'sources tracked',
            'note': spec.get('note', ''), 'sources': [snapshot(u, fetcher) for u in spec.get('sources', [])]}

def same(a, b):
    strip = lambda d: {k: v for k, v in d.items() if k != 'fetched_at'}
    return strip(a) == strip(b)

def refresh(sources_path=SOURCES, out_dir=OUT, only=None, fetcher=None, gap=2.0):
    spec = json.loads(pathlib.Path(sources_path).read_text(encoding='utf-8'))
    out_dir = pathlib.Path(out_dir); out_dir.mkdir(parents=True, exist_ok=True)
    changed, first = [], True
    for name, s in spec.items():
        if only and name != only: continue
        if not first and s.get('sources'): time.sleep(gap)
        first = False
        new = build(name, s, fetcher)
        f = out_dir / (name + '.json')
        old = json.loads(f.read_text(encoding='utf-8')) if f.exists() else None
        if old is None or not same(old, new):
            new['fetched_at'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
            f.write_text(json.dumps(new, indent=1) + '\n', encoding='utf-8'); changed.append(name)
    return changed

if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    c = refresh(only=only)
    print('datasets written:', c or 'none (no change)')
