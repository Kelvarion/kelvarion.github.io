"""Weekly public pricing watch. Fetches the public pricing page of a few trade and invoice apps, reduces each to its plan names and dollar
figures, and compares with the committed baseline. Exit 1 (and a Step Summary table) only when a figure changed. Nothing else costs anything.
Polite by design: a generic client name, a 2 second gap, robots.txt honoured, and a 403, 429, 5xx, timeout or bot challenge is reported as
"not checked" and never worked around.
usage: python3 .github/scripts/competitor_pricing_diff.py [--update-baseline] [--baseline PATH]"""
import json, os, re, sys, time, html, pathlib, urllib.request, urllib.robotparser, urllib.parse
UA = 'SitePricingWatch/1.0 (weekly check of public pricing pages)'
GAP = 2.0
ROOT = pathlib.Path(__file__).resolve().parents[2]
BASELINE = ROOT / '.github' / 'data' / 'competitor-pricing-baseline.json'
VENDORS = {
    'Jobber': {'url': 'https://www.getjobber.com/pricing/', 'plans': ['Core', 'Connect', 'Grow', 'Plus']},
    'Sortly': {'url': 'https://www.sortly.com/pricing/', 'plans': ['Free', 'Advanced', 'Ultra', 'Enterprise', 'Premium']},
    'Housecall Pro': {'url': 'https://www.housecallpro.com/pricing/', 'plans': ['Basic', 'Essentials', 'MAX']},
    'Invoice Simple': {'url': 'https://www.invoicesimple.com/pricing-packages/', 'plans': ['Essentials', 'Plus', 'Pro', 'Premium', 'Unlimited']},
}
FIG = re.compile(r'\$\s?(\d[\d,]*(?:\.\d{2})?)')

def visible_text(page):
    page = re.sub(r'(?s)<script.*?</script>|<style.*?</style>|<noscript.*?</noscript>', ' ', page)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', page))).strip()

def norm(fig):
    v = fig.replace(',', '')
    return v[:-3] if v.endswith('.00') else v

def extract(page, plans):
    """-> {'figures': [sorted unique dollar amounts], 'tiers': {plan: [amounts shown after that plan name]}}"""
    t = visible_text(page)
    figures = sorted({norm(m.group(1)) for m in FIG.finditer(t)}, key=float)
    marks = sorted((m.start(), p) for p in plans for m in re.finditer(r'\b%s\b' % re.escape(p), t))
    tiers = {}
    for m in FIG.finditer(t):
        prev = [p for pos, p in marks if pos < m.start() and m.start() - pos < 250]
        if prev: tiers.setdefault(prev[-1], set()).add(norm(m.group(1)))
    return {'figures': figures, 'tiers': {k: sorted(v, key=float) for k, v in sorted(tiers.items())}}

def fetch(url, timeout=25):
    """-> ('ok', text) or ('blocked' | 'error' | 'robots', reason). Never retries around a refusal."""
    try:
        rp = urllib.robotparser.RobotFileParser()
        base = urllib.parse.urlsplit(url)
        rp.set_url('%s://%s/robots.txt' % (base.scheme, base.netloc))
        try: rp.read()
        except Exception: pass
        if rp.last_checked and not rp.can_fetch(UA, url): return 'robots', 'robots.txt does not allow this page'
        r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html'}), timeout=timeout)
        text = r.read(3_000_000).decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return ('blocked' if e.code in (401, 403, 429) else 'error'), 'HTTP %s' % e.code
    except Exception as e:
        return 'error', type(e).__name__
    if len(text) < 8000 and re.search(r'(?i)just a moment|captcha|access denied|are you a human|verify you are human', text):
        return 'blocked', 'bot challenge page'
    return 'ok', text

def compare(old, new):
    """Differences between two {'figures', 'tiers'} snapshots, as readable lines. Empty list means no price change."""
    out = []
    of, nf = set(old.get('figures', [])), set(new.get('figures', []))
    for tier in sorted(set(old.get('tiers', {})) | set(new.get('tiers', {}))):
        a, b = old.get('tiers', {}).get(tier, []), new.get('tiers', {}).get(tier, [])
        if a != b: out.append('%s: $%s -> $%s' % (tier, ', $'.join(a) or 'none', ', $'.join(b) or 'none'))
    if (of != nf) and not out: out.append('amounts changed: removed %s, added %s' % (sorted(of - nf, key=float), sorted(nf - of, key=float)))
    elif of != nf: out.append('all amounts on page: removed %s, added %s' % (sorted(of - nf, key=float), sorted(nf - of, key=float)))
    return out

def run(baseline_path=BASELINE, update=False, vendors=VENDORS, gap=GAP, fetcher=fetch):
    base = json.loads(pathlib.Path(baseline_path).read_text(encoding='utf-8')) if pathlib.Path(baseline_path).exists() else {}
    snap, changes, notes = {}, {}, []
    for i, (name, v) in enumerate(vendors.items()):
        if i: time.sleep(gap)
        status, data = fetcher(v['url'])
        if status != 'ok':
            notes.append('%s: not checked (%s, %s)' % (name, status, data)); continue
        cur = extract(data, v['plans'])
        if len(cur['figures']) < 3:
            notes.append('%s: not checked (page shows fewer than 3 prices, so it is not read as a pricing page)' % name); continue
        snap[name] = {'url': v['url'], **cur}
        if name in base and not update:
            d = compare(base[name], cur)
            if d: changes[name] = d
        elif name not in base:
            notes.append('%s: no baseline yet' % name)
    if update:
        merged = {**base, **snap}
        pathlib.Path(baseline_path).write_text(json.dumps(merged, indent=1, sort_keys=True) + '\n', encoding='utf-8')
        notes.append('baseline written for: ' + ', '.join(sorted(snap)))
    return changes, notes

def main(argv):
    path = BASELINE
    if '--baseline' in argv: path = pathlib.Path(argv[argv.index('--baseline') + 1])
    changes, notes = run(path, update='--update-baseline' in argv)
    lines = ['## Public pricing watch', '']
    if changes:
        lines += ['**Price change detected.**', ''] + ['- **%s**: %s' % (n, '; '.join(d)) for n, d in changes.items()]
    else:
        lines.append('No price change found.')
    lines += [''] + ['- ' + n for n in notes]
    text = '\n'.join(lines)
    print(text)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f: f.write(text + '\n')
    return 1 if changes else 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
