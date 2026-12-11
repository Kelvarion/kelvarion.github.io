// One business profile (name, phone, email, license, logo) for all the free tools.
// Saved only in this browser. Nothing here is ever sent anywhere.
(function (root) {
  "use strict";
  const KEY = "kelvarion.profile.v1";
  const FIELDS = ["biz", "phone", "email", "license"];
  // Where the tools kept these before there was a shared profile.
  const OLD = ["kelvarion.quote.v1", "kelvarion.changeorder.v1", "kelvarion.signoff.v1"];
  const MAX_TEXT = 4000;
  const MAX_LOGO = 300000;

  const empty = () => ({ biz: "", phone: "", email: "", license: "", logo: "" });
  const isLogo = (v) => typeof v === "string" && v.length <= MAX_LOGO && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);

  function parse(raw) {
    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return null;
      const out = empty();
      for (const f of FIELDS) if (typeof data[f] === "string" && data[f].length <= MAX_TEXT) out[f] = data[f];
      if (isLogo(data.logo)) out.logo = data.logo;
      return out;
    } catch {
      return null;
    }
  }

  function stored(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  const read = () => parse(stored(KEY));

  function write(profile) {
    try {
      localStorage.setItem(KEY, JSON.stringify(profile));
      return true;
    } catch {
      return false;
    }
  }

  // First run: gather whatever was already typed into any of the tools.
  function seed() {
    if (stored(KEY) !== null) return;
    const found = empty();
    for (const key of OLD) {
      const old = parse(stored(key));
      if (!old) continue;
      for (const f of FIELDS) found[f] ||= old[f];
    }
    if (FIELDS.some((f) => found[f])) write(found);
  }

  // The profile wins over whatever a tool saved with a particular job.
  function apply(state) {
    const profile = read();
    if (profile) for (const f of FIELDS) state[f] = profile[f];
    return state;
  }

  function set(field, value) {
    if (FIELDS.includes(field)) write({ ...(read() || empty()), [field]: value });
  }

  // A restored backup updates the profile, but its blanks never erase anything.
  function adopt(state) {
    for (const f of FIELDS) if (state[f]) set(f, state[f]);
  }

  // Shrinks a picked image so it fits comfortably in browser storage.
  async function shrink(file) {
    if (!/^image\/(png|jpeg)$/.test(file.type) || file.size > 8e6) throw new Error("type");
    const source = await new Promise((ok, fail) => {
      const reader = new FileReader();
      reader.onload = () => ok(reader.result);
      reader.onerror = fail;
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, 480 / image.naturalWidth, 240 / image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const pen = canvas.getContext("2d");
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    let out = canvas.toDataURL("image/png");
    if (out.length > MAX_LOGO) {
      // JPEG has no transparency, so paint the paper white first.
      pen.fillStyle = "#fff";
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      out = canvas.toDataURL("image/jpeg", 0.85);
    }
    if (!isLogo(out)) throw new Error("size");
    return out;
  }

  function drawLogo() {
    const logo = read()?.logo || "";
    for (const img of document.querySelectorAll("img.logo")) {
      img.hidden = !logo;
      if (logo) img.src = logo;
      else img.removeAttribute("src");
    }
    const remove = document.getElementById("logo-remove");
    if (remove) remove.hidden = !logo;
  }

  // Hooks up the logo controls and follows changes made in other tabs.
  function connect(changed) {
    const say = (text) => {
      const status = document.getElementById("status");
      if (status) status.textContent = text;
    };
    document.getElementById("logo")?.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      event.target.value = "";
      if (!file) return;
      let logo;
      try {
        logo = await shrink(file);
      } catch {
        return say("That picture could not be used. Pick a PNG or JPG file.");
      }
      if (!write({ ...(read() || empty()), logo })) return say("This browser is not saving the logo.");
      say("Logo saved in this browser.");
      drawLogo();
    });
    document.getElementById("logo-remove")?.addEventListener("click", () => {
      write({ ...(read() || empty()), logo: "" });
      say("Logo removed.");
      drawLogo();
    });
    root.addEventListener("storage", (event) => {
      if (event.key !== KEY) return;
      drawLogo();
      changed?.();
    });
    drawLogo();
  }

  // Shows a ready-to-send message and puts it on the clipboard. The visible box is
  // there to read before sending, and to copy by hand where the clipboard is blocked.
  async function copy(text, options = {}) {
    // Pages that analyse the contractor's own numbers (data-attribution on <body>) say where a pasted summary came from.
    // Documents and messages for a customer never carry it.
    if (!options.plain && document.body.hasAttribute("data-attribution") && !/kelvarionworks\.com/.test(text)) text = text.replace(/\s+$/, "") + "\nCalculated at kelvarionworks.com" + location.pathname;
    const box = document.getElementById("summary");
    const status = document.getElementById("copy-status");
    box.value = text;
    document.getElementById("summary-box").hidden = false;
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = "Copied. Paste it into a text to your customer.";
    } catch {
      box.focus();
      box.select();
      status.textContent = "Your browser blocked copying. Copy the text from the box below.";
    }
  }

  // Hides a summary once the job behind it has changed.
  function clearCopy(message = "") {
    const box = document.getElementById("summary-box");
    if (!box) return;
    box.hidden = true;
    document.getElementById("copy-status").textContent = message;
  }

  root.KelvarionProfile = { read, seed, apply, set, adopt, connect, copy, clearCopy };
})(globalThis);
