// Request forms that go to our own Google Form. The page says "sent" only after an answer came back.
// Google's answer cannot be read from here, so the thank-you line also says what to do if nothing is heard.
(function () {
  "use strict";
  // Google's form takes an address with one @, a dot in the part after it and no spaces.
  var MAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/, OURS = "hello@kelvarionworks.com", WAIT = 30000;

  document.querySelectorAll("form.kwf").forEach(function (form) {
    var ok = form.querySelector(".kwf-ok"), button = form.querySelector("button"), label = button.textContent, busy = false;
    var note = document.createElement("p");
    note.className = "kwf-w";
    note.setAttribute("role", "status");
    note.style.cssText = "margin-top:14px;font-weight:700";
    ok.before(note);

    var mail = form.querySelector('input[type="email"]');
    function check() {
      var value = mail.value.trim();
      mail.setCustomValidity(value && !MAIL.test(value) ? "Type a full email address, such as name@example.com" : "");
    }
    if (mail) { mail.addEventListener("input", check); check(); }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (busy) return;
      busy = true;
      button.disabled = true;
      button.textContent = "Sending...";
      note.textContent = "Sending your request...";
      ok.hidden = true;

      var data = new URLSearchParams(new FormData(form)), text = form.querySelector("textarea");
      if (mail) data.set(mail.name, mail.value.trim());
      // Google's form wants every one of its questions answered; an optional field left blank sends this instead.
      form.querySelectorAll("[data-empty]").forEach(function (f) { if (!f.value.trim()) data.set(f.name, f.getAttribute("data-empty")); });
      // Ticked add-ons travel in the message. The visitor's own text stays as typed.
      var extras = [].map.call(form.querySelectorAll("input[data-addon]:checked"), function (c) { return c.getAttribute("data-addon"); });
      if (text && extras.length) data.set(text.name, (text.value ? text.value + "\n" : "") + extras.join("; "));

      var stop = new AbortController(), late = false, timer = setTimeout(function () { late = true; stop.abort(); }, WAIT);
      fetch(form.action, { method: "POST", mode: "no-cors", body: data, signal: stop.signal }).then(function () {
        note.textContent = "";
        button.textContent = label;
        ok.hidden = false;
        if (window.kwTrack) window.kwTrack(form.getAttribute("data-ev"), "on-page");
      }, function () {
        note.textContent = (late ? "No answer came back, so your request may not have gone out. " : "Your request did not go out. ") +
          "What you typed is still here. Check your connection and press the button again, or write to " + OURS + ".";
        button.textContent = label;
        button.disabled = busy = false;
      }).then(function () { clearTimeout(timer); });
    });
  });
})();
