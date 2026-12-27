// == Speed Slider (PixlTuner Mod v2) ==
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID = 'speed_slider';
  const KEY = 'pbt_set_' + MOD_ID + '_speed';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  let player = null;
  let origSpeed = null;
  let timeScaleOn = false;

  // original timing refs
  const origNow = performance.now.bind(performance);
  const origRaf = window.requestAnimationFrame.bind(window);

  let vNow = origNow();
  let lastReal = origNow();

  function vTime() {
    const r = origNow();
    const dt = r - lastReal;
    lastReal = r;
    vNow += dt * mult;
    return vNow;
  }

  function installTimeScale() {
    if (timeScaleOn) return;
    timeScaleOn = true;

    try {
      Object.defineProperty(Performance.prototype, 'now', {
        configurable: true,
        writable: true,
        value: function () { return vTime(); }
      });
    } catch {}

    window.requestAnimationFrame = function (cb) {
      return origRaf(function () {
        return cb(vTime());
      });
    };
  }

  function uninstallTimeScale() {
    if (!timeScaleOn) return;
    timeScaleOn = false;
    try {
      Object.defineProperty(Performance.prototype, 'now', {
        configurable: true,
        writable: true,
        value: origNow
      });
    } catch {}
    window.requestAnimationFrame = origRaf;
  }

  function findPlayer() {
    const names = ['player', 'character', 'avatar', 'localPlayer', 'me', 'entity', 'hero', 'pawn', 'brick'];
    for (const n of names) {
      const o = window[n];
      if (o && typeof o === 'object' && (o.speed !== undefined || o.velocity || o.position || o.pos)) return o;
    }
    for (const k of Object.keys(window)) {
      try {
        const o = window[k];
        if (!o || typeof o !== 'object') continue;
        if (typeof o.speed === 'number') return o;
        if (o.velocity && typeof o.velocity === 'object') return o;
        if (o.position && typeof o.position.x === 'number') return o;
      } catch {}
    }
    return null;
  }

  function applyDirect(v) {
    if (!player) return false;
    const props = ['speed', 'moveSpeed', 'walkSpeed', 'runSpeed', 'maxSpeed', 'velMax'];
    for (const p of props) {
      if (typeof player[p] === 'number') {
        if (origSpeed === null) origSpeed = player[p];
        player[p] = origSpeed * v;
        return true;
      }
    }
    return false;
  }

  function apply(v) {
    mult = parseFloat(v) || DEFAULT;
    if (!player) player = findPlayer();

    if (player && applyDirect(mult)) {
      uninstallTimeScale();
      return;
    }

    if (mult === 1) {
      uninstallTimeScale();
    } else {
      installTimeScale();
    }
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'speed') {
      apply(e.detail.value);
    }
  });

  apply(mult);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    uninstallTimeScale();
    if (player && origSpeed !== null) {
      const props = ['speed', 'moveSpeed', 'walkSpeed', 'runSpeed', 'maxSpeed', 'velMax'];
      for (const p of props) {
        if (typeof player[p] === 'number') player[p] = origSpeed;
      }
    }
    delete window.__pbt_speed_mod;
  };
})();