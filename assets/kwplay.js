// Google Play callout slots (Ruling 214). A slot is <div class="kwplay" data-kwplay="quoteyard" hidden></div>.
// Nothing shows until the app has a public Play URL below. To go live, set the two url values and ship.
// Clicks are counted by /kw.js through data-track (play_store_click, with the app key as the label).
(function () {
  var PLAY = {
    quoteyard: { name: 'Quoteyard', pkg: 'com.enngames.fieldbill', url: 'https://play.google.com/store/apps/details?id=com.enngames.fieldbill' },
    homeledger: { name: 'HomeLedger', pkg: 'com.enngames.homeledger', url: 'https://play.google.com/store/apps/details?id=com.enngames.homeledger' },
    // Game cards on /games/ (Ruling 266). A line here replaces the default pay-once text.
    candlewake: { name: 'Candlewake Canals', pkg: 'com.kelvarion.candlewakecanals', url: '', line: 'Also on Android. Free, no ads.' },
    signalandstatic: { name: 'Signal & Static', pkg: 'com.enngames.signalandstatic', url: 'https://play.google.com/store/apps/details?id=com.enngames.signalandstatic', line: 'Also on Android. Free, no ads.' },
    lastsignal: { name: 'Last Signal', pkg: 'com.enngames.lastsignal', url: 'https://play.google.com/store/apps/details?id=com.enngames.lastsignal', line: 'Now on Android. Free.' }
  };
  var slots = document.querySelectorAll('[data-kwplay]');
  for (var i = 0; i < slots.length; i++) {
    var key = slots[i].getAttribute('data-kwplay');
    var app = PLAY[key];
    if (!app || !/^https:\/\/play\.google\.com\/store\/apps\/details\?id=[A-Za-z0-9_.]+$/.test(app.url)) continue;
    var p = document.createElement('p');
    p.className = 'kwplay-h';
    p.textContent = app.line || 'Use offline on Android. Pay once, no monthly subscription.';
    var q = document.createElement('p');
    var a = document.createElement('a');
    a.href = app.url;
    a.rel = 'noopener';
    a.setAttribute('data-track', 'play_store_click');
    a.setAttribute('data-track-meta', key);
    a.textContent = 'Get ' + app.name + ' on Google Play';
    q.appendChild(a);
    slots[i].appendChild(p);
    slots[i].appendChild(q);
    slots[i].hidden = false;
  }
})();
