// == Character (PixlTuner Mod) ==
// @version 1.0.0
// Changes how YOUR character looks on YOUR screen only. Nothing is sent to the server.
(function () {
  if (window.__pbt_character) return;
  window.__pbt_character = true;

  const KEY = 'pbt_character';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}

  let player = null, applied = null, original = null, dirty = true, on = true;
  let button, panel, poll;

  function apply(p) {
    const E = window.Engine;
    if (!p.fig || !E.applyAvatar) return;
    if (!dirty && applied === p.fig) return;
    original = p.avatar || E.DEFAULT_AVATAR;
    let look = Object.assign({}, original, saved);
    if (E.cleanAvatar) look = E.cleanAvatar(look);
    E.applyAvatar(p.fig, look);
    applied = p.fig;
    dirty = false;
  }

  function hook() {
    const proto = window.Engine && window.Engine.Player && window.Engine.Player.prototype;
    if (!proto) return false;
    const next = proto.update;
    proto.update = function (...args) {
      if (on) {
        player = this;
        try { apply(this); } catch (e) { console.warn('[PixlTuner] character', e); on = false; }
      }
      return next.apply(this, args);
    };
    return true;
  }

  const toHex = v => typeof v === 'number' ? '#' + v.toString(16).padStart(6, '0') : v;

  function save() {
    dirty = true;
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {}
  }

  function row(label, input) {
    const l = document.createElement('label');
    l.style.cssText = 'display:flex;justify-content:space-between;gap:12px;align-items:center;margin:6px 0';
    l.append(label, input);
    panel.append(l);
  }

  // controls are built from the game's own default avatar, so they match its format
  function build() {
    const E = window.Engine;
    panel.textContent = '';
    for (const [k, def] of Object.entries(E.DEFAULT_AVATAR || {})) {
      const cur = saved[k] ?? (player && player.avatar && player.avatar[k]) ?? def;
      if (k === 'face' && E.faceNames) {
        const s = document.createElement('select');
        for (const n of E.faceNames()) s.add(new Option(n, n, false, n === cur));
        s.onchange = () => { saved[k] = s.value; save(); };
        row(k, s);
      } else if (typeof def === 'number' || /^#[0-9a-f]{6}$/i.test(def)) {
        const c = document.createElement('input');
        c.type = 'color';
        c.value = toHex(cur);
        c.oninput = () => { saved[k] = typeof def === 'number' ? parseInt(c.value.slice(1), 16) : c.value; save(); };
        row(k, c);
      }
    }
    if (!panel.children.length) panel.textContent = 'Unknown avatar format: ' + JSON.stringify(E.DEFAULT_AVATAR);
    const reset = document.createElement('button');
    reset.textContent = 'Reset look';
    reset.onclick = () => { saved = {}; save(); build(); };
    panel.append(reset);
  }

  function ui() {
    button = document.createElement('button');
    button.textContent = '🎨';
    button.style.cssText = 'position:fixed;left:14px;top:40%;z-index:2147483644;width:44px;height:44px;border-radius:50%;font-size:20px';
    panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;left:66px;top:20%;max-height:60%;overflow:auto;z-index:2147483644;background:#fff;color:#222;padding:10px;border-radius:8px;font:14px sans-serif;display:none';
    button.onclick = () => {
      const open = panel.style.display === 'none';
      if (open) build();
      panel.style.display = open ? 'block' : 'none';
    };
    document.body.append(button, panel);
  }

  poll = setInterval(() => {
    if (document.body && hook()) { clearInterval(poll); ui(); }
  }, 100);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup.character = function () {
    clearInterval(poll);
    on = false;
    if (applied && original) window.Engine.applyAvatar(applied, original);
    button?.remove();
    panel?.remove();
    delete window.__pbt_character;
  };
})();
