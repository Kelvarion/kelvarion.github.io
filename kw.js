// Cookieless page and click counter for kelvarionworks.com. See /privacy/.
// Usage: window.kwTrack('quote_started') or window.kwTrack('event_name', 'short label'). Never pass anything a visitor typed.
(function () {
  var endpoint = 'https://c.kelvarionworks.com/e';
  var nav = navigator;
  var off = location.hostname !== 'kelvarionworks.com' && location.hostname !== 'kelvarion-previews.pages.dev';
  try {
    var q = new URLSearchParams(location.search);
    // The owner can stop counting their own visits with ?kw=off (and undo it with ?kw=on).
    if (q.get('kw') === 'off') localStorage.setItem('kw_off', '1');
    if (q.get('kw') === 'on') localStorage.removeItem('kw_off');
    off = off || localStorage.getItem('kw_off') === '1';
  } catch (e) {}
  off = off || nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
  // Our own T3 Code preview tabs are not visitors: send nothing.
  off = off || /T3Code/i.test(nav.userAgent || '');

  var source = '';
  try {
    var params = new URLSearchParams(location.search);
    source = params.get('utm_source') || params.get('ref') || '';
    if (!source && document.referrer) {
      var host = new URL(document.referrer).hostname;
      if (host !== location.hostname) source = host;
    }
    source = source.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 60);
  } catch (e) {}
  // Keep the visit's source for later pages in the same tab (cleared when the tab closes; never stored when counting is off).
  try {
    if (!off) {
      if (source) sessionStorage.setItem('kw_src', source);
      else source = (sessionStorage.getItem('kw_src') || '').slice(0, 60);
    }
  } catch (e) {}

  function track(name, meta) {
    if (off || !nav.sendBeacon) return;
    var label = meta == null ? '' : typeof meta === 'string' ? meta : JSON.stringify(meta);
    // Path only: query strings and fragments are never sent.
    nav.sendBeacon(endpoint, JSON.stringify({ e: String(name), p: location.pathname, s: source, m: label.slice(0, 80) }));
  }
  window.kwTrack = track;

  var outbound = {
    'chromewebstore.google.com': ['store_click', 'chrome'],
    'microsoftedge.microsoft.com': ['store_click', 'edge'],
    'addons.mozilla.org': ['store_click', 'firefox'],
    'www.etsy.com': ['etsy_click', ''],
    'kelvarion.etsy.com': ['etsy_click', ''],
    'create.roblox.com': ['roblox_click', ''],
    'www.roblox.com': ['roblox_click', ''],
    'roblox.com': ['roblox_click', ''],
    'payhip.com': ['payhip_click', ''],
    'ko-fi.com': ['kofi_click', ''],
    'www.ko-fi.com': ['kofi_click', ''],
    'buy.stripe.com': ['stripe_click', ''],
    'www.fiverr.com': ['fiverr_click', ''],
    'fiverr.com': ['fiverr_click', ''],
    'discord.gg': ['discord_click', ''],
    'discord.com': ['discord_click', ''],
    'www.discord.com': ['discord_click', ''],
  };
  function onClick(ev) {
    if (!ev.target || !ev.target.closest) return;
    var marked = ev.target.closest('[data-track]');
    if (marked) return track(marked.getAttribute('data-track'), marked.getAttribute('data-track-meta'));
    var a = ev.target.closest('a[href]');
    if (!a) return;
    // mailto: links have no hostname; count them here (links with their own data-track are counted above).
    if (a.protocol === 'mailto:') return track('mailto_click', '');
    if (!a.hostname) return;
    var hit = outbound[a.hostname] || (/(^|\.)gumroad\.com$/.test(a.hostname) ? ['gumroad_click', ''] : /(^|\.)itch\.io$/.test(a.hostname) ? ['itch_click', ''] : null);
    if (hit) track(hit[0], hit[1]);
  }
  document.addEventListener('submit', function (ev) { var f = ev.target; if (f && f.classList && f.classList.contains('kwf')) track('form_submit', f.getAttribute('data-track-meta') || location.pathname); }, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('auxclick', function (ev) { if (ev.button === 1) onClick(ev); }, true);

  // Campaign tags (utm_campaign, utm_medium, utm_content) ride on the landing pageview only, as one short label. Nothing else from the address is sent.
  var label = '';
  try {
    var qs = new URLSearchParams(location.search);
    var camp = qs.get('utm_campaign');
    if (camp) {
      var cl = function (v) { return (v || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24); };
      label = 'c:' + cl(camp) + ' m:' + cl(qs.get('utm_medium')) + ' u:' + cl(qs.get('utm_content'));
    }
  } catch (e) {}
  track('pageview', label);
})();

// Header menu: open the Products list in the mobile drawer, close it on outside click or Escape.
(function () {
  var d = document.querySelector('.nav .dd'), t = document.getElementById('nvt');
  if (!d || !window.matchMedia) return;
  var m = matchMedia('(max-width:860px)');
  function sync() { d.open = m.matches; }
  sync();
  if (m.addEventListener) m.addEventListener('change', sync);
  document.addEventListener('click', function (e) { if (!m.matches && d.open && !d.contains(e.target)) d.open = false; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!m.matches) d.open = false; if (t) t.checked = false; } });
})();

// Request source tag: a visitor who arrives with utm_source (and utm_campaign) keeps that short tag for the tab, and it
// travels with the request they send: as a visible last line in prefilled mail, and in the free-text answer of the
// on-page request form. Never stored or added when Do Not Track / Global Privacy Control is on.
(function () {
  var nav = navigator, ref = '';
  if (nav.doNotTrack === '1' || nav.globalPrivacyControl === true) return;
  try {
    var q = new URLSearchParams(location.search);
    var c = function (v) { return (v || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24); };
    var s = c(q.get('utm_source')), g = c(q.get('utm_campaign'));
    if (s) { ref = s + (g ? '/' + g : ''); sessionStorage.setItem('kw_ref', ref); }
    else ref = (sessionStorage.getItem('kw_ref') || '').slice(0, 50);
  } catch (e) {}
  if (!ref) return;
  var line = 'Link tag (you can delete this line): ' + ref;
  document.querySelectorAll('a[href^="mailto:"]').forEach(function (a) {
    var h = a.getAttribute('href');
    if (h.indexOf('body=') < 0 || h.indexOf('Link%20tag') >= 0) return;
    a.setAttribute('href', h + '%0A%0A' + encodeURIComponent(line));
  });
  document.querySelectorAll('form.kwf').forEach(function (f) {
    var t = f.querySelector('textarea'), n = f.querySelector('.kwf-n');
    if (n) n.textContent += ' We also save the short tag of the link you came from (' + ref + ').';
    f.addEventListener('submit', function () {
      if (!t) return;
      var before = t.value;
      t.value = (before ? before + '\n\n' : '') + '[link tag: ' + ref + ']';
      setTimeout(function () { t.value = before; }, 0);
    });
  });
})();
