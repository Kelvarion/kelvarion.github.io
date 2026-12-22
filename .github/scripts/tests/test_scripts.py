import json, sys, tempfile, threading, time, unittest, pathlib, http.server
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import competitor_pricing_diff as cp
import indexnow_post_deploy as ix
import refresh_play_datasets as rd

PAGE = '''<html><head><title>Pricing</title><script>var x="$999";</script></head><body>
<h2>Core</h2><p>Good start</p><p>$29 /mo</p><h2>Connect</h2><p>$149 /mo</p><h2>Grow</h2><p>$199 /mo $112 /mo then $149/mo</p><p>$XX /mo</p></body></html>'''
PLANS = ['Core', 'Connect', 'Grow']

class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path == '/robots.txt':
            self.send_response(200); self.end_headers(); self.wfile.write(b'User-agent: *\nDisallow: /private\n'); return
        if self.path == '/forbidden': self.send_response(403); self.end_headers(); return
        if self.path == '/slow': time.sleep(3); self.send_response(200); self.end_headers(); return
        if self.path == '/challenge':
            self.send_response(200); self.end_headers(); self.wfile.write(b'<html>Just a moment...</html>'); return
        self.send_response(200); self.send_header('Content-Type', 'text/html'); self.end_headers(); self.wfile.write(PAGE.encode())

class Pricing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); cls.base = 'http://127.0.0.1:%d' % cls.srv.server_port
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
    @classmethod
    def tearDownClass(cls): cls.srv.shutdown()

    def test_extract_ignores_scripts_and_placeholders(self):
        r = cp.extract(PAGE, PLANS)
        self.assertEqual(r['figures'], ['29', '112', '149', '199'])
        self.assertEqual(r['tiers']['Core'], ['29']); self.assertEqual(r['tiers']['Connect'], ['149']); self.assertEqual(r['tiers']['Grow'], ['112', '149', '199'])
    def test_no_change_means_no_alert(self):
        a = cp.extract(PAGE, PLANS); self.assertEqual(cp.compare(a, cp.extract(PAGE, PLANS)), [])
    def test_price_hike_is_detected(self):
        old = cp.extract(PAGE, PLANS); new = cp.extract(PAGE.replace('$149 /mo</p><h2>Grow', '$159 /mo</p><h2>Grow'), PLANS)
        d = cp.compare(old, new); self.assertTrue(any('Connect' in x and '$149' in x and '$159' in x for x in d), d)
    def test_run_end_to_end_with_hike_and_update(self):
        tmp = pathlib.Path(tempfile.mkdtemp()) / 'b.json'
        v = {'Demo': {'url': self.base + '/ok', 'plans': PLANS}}
        self.assertEqual(cp.run(tmp, update=True, vendors=v, gap=0)[0], {}); self.assertTrue(tmp.exists())
        self.assertEqual(cp.run(tmp, vendors=v, gap=0)[0], {})
        base = json.loads(tmp.read_text()); base['Demo']['tiers']['Connect'] = ['139']; base['Demo']['figures'] = ['139', '29', '112', '199']; tmp.write_text(json.dumps(base))
        ch, _ = cp.run(tmp, vendors=v, gap=0); self.assertIn('Demo', ch)
    def test_403_timeout_challenge_and_robots_are_graceful(self):
        self.assertEqual(cp.fetch(self.base + '/forbidden')[0], 'blocked')
        self.assertEqual(cp.fetch(self.base + '/slow', timeout=1)[0], 'error')
        self.assertEqual(cp.fetch(self.base + '/challenge')[0], 'blocked')
        self.assertEqual(cp.fetch(self.base + '/private/page')[0], 'robots')
        self.assertEqual(cp.fetch(self.base + '/ok')[0], 'ok')
    def test_blocked_vendor_does_not_raise_an_alert(self):
        tmp = pathlib.Path(tempfile.mkdtemp()) / 'b.json'; tmp.write_text(json.dumps({'Demo': {'figures': ['1', '2', '3'], 'tiers': {}}}))
        ch, notes = cp.run(tmp, vendors={'Demo': {'url': self.base + '/forbidden', 'plans': []}}, gap=0)
        self.assertEqual(ch, {}); self.assertTrue(any('not checked' in n for n in notes))
    def test_play_refresher_stub_and_unchanged_run(self):
        d = pathlib.Path(tempfile.mkdtemp()); src = d / 's.json'; out = d / 'out'
        src.write_text(json.dumps({'ds': {'note': 'n', 'sources': []}, 'live': {'sources': [self.base + '/ok']}}))
        self.assertEqual(sorted(rd.refresh(src, out, gap=0)), ['ds', 'live'])
        self.assertEqual(json.loads((out / 'ds.json').read_text())['status'], 'stub')
        live = json.loads((out / 'live.json').read_text()); self.assertEqual(live['sources'][0]['title'], 'Pricing'); self.assertEqual(live['sources'][0]['status'], 200)
        self.assertEqual(rd.refresh(src, out, gap=0), [])
        src.write_text(json.dumps({'live': {'sources': [self.base + '/forbidden']}})); self.assertEqual(rd.refresh(src, out, gap=0), ['live'])
        self.assertEqual(json.loads((out / 'live.json').read_text())['sources'][0]['status'], 403)

class IndexNow(unittest.TestCase):
    def test_changed_files_become_sitemap_urls_only(self):
        sm = {'https://kelvarionworks.com/', 'https://kelvarionworks.com/about/', 'https://kelvarionworks.com/guides/a/'}
        files = ['index.html', 'about/index.html', 'guides/a/index.html', 'guides/b/index.html', 'ads.txt', 'assets/kw.css', 'about/index.html', '.github/scripts/x.py', 'privacy/index.html', '']
        self.assertEqual(ix.urls_from_files(files, sm), ['https://kelvarionworks.com/', 'https://kelvarionworks.com/about/', 'https://kelvarionworks.com/guides/a/'])
    def test_sitemap_parse(self):
        self.assertEqual(ix.sitemap_urls('<urlset><url><loc>https://x/a/</loc></url><url><loc>https://x/b/</loc></url></urlset>'), ['https://x/a/', 'https://x/b/'])

if __name__ == '__main__':
    unittest.main()
