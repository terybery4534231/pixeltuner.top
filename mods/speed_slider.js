// == Speed Slider (PixlTuner Mod v6) ==
// @version 6.0.0
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID = 'speed_slider';
  const KEY = 'pbt_set_' + MOD_ID + '_speed';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  let hooked = false;
  let capturedPlayer = null;

  function hookMoveInput() {
    const E = window.Engine;
    if (!E || typeof E.moveInput !== 'function') return;
    if (E.moveInput.__pbt_hooked) { hooked = true; return; }

    const orig = E.moveInput;
    const wrapped = function (dt, state) {
      if (!state || typeof state !== 'object' || mult === 1) {
        return orig.call(this, dt, state);
      }
      let sx, sy;
      try {
        sx = state.x; sy = state.y;
        if (typeof sx === 'number') state.x = sx * mult;
        if (typeof sy === 'number') state.y = sy * mult;
      } catch (e) {}
      try {
        return orig.call(this, dt, state);
      } finally {
        try {
          if (typeof sx === 'number') state.x = sx;
          if (typeof sy === 'number') state.y = sy;
        } catch (e) {}
      }
    };
    wrapped.__pbt_hooked = true;
    E.moveInput = wrapped;
    hooked = true;

    // Debug: log first call args so deep report can see structure
    if (!window.__pbt_speed_debug_args) {
      window.__pbt_speed_debug_args = true;
      const probeOrig = orig;
      setTimeout(() => {
        try {
          window.__pbt_speed_last_state = state;
        } catch (e) {}
      }, 100);
    }
  }

  // Capture player instance if Engine.Player is a constructor
  function hookPlayerCtor() {
    const E = window.Engine;
    if (!E || typeof E.Player !== 'function' || E.Player.__pbt_wrapped) return;
    const Orig = E.Player;
    try {
      const Wrapped = function (...args) {
        const inst = new Orig(...args);
        capturedPlayer = inst;
        window.__pbt_player = inst;
        return inst;
      };
      Wrapped.prototype = Orig.prototype;
      E.Player = Wrapped;
      E.Player.__pbt_wrapped = true;
    } catch (e) {}
  }

  const timer = setInterval(() => {
    hookMoveInput();
    hookPlayerCtor();
    if (hooked) clearInterval(timer);
  }, 50);

  // Fallback: if we captured player and it has a speed prop, scale directly too
  function applyDirectSpeed() {
    if (!capturedPlayer) return;
    const props = ['speed', 'walkSpeed', 'moveSpeed', 'maxSpeed'];
    for (const p of props) {
      if (typeof capturedPlayer[p] === 'number' && !capturedPlayer['__pbt_orig_' + p]) {
        capturedPlayer['__pbt_orig_' + p] = capturedPlayer[p];
      }
      if (capturedPlayer['__pbt_orig_' + p]) {
        capturedPlayer[p] = capturedPlayer['__pbt_orig_' + p] * mult;
      }
    }
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'speed') {
      mult = parseFloat(e.detail.value) || DEFAULT;
      applyDirectSpeed();
    }
  });

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    clearInterval(timer);
    if (capturedPlayer) {
      for (const p of ['speed', 'walkSpeed', 'moveSpeed', 'maxSpeed']) {
        if (capturedPlayer['__pbt_orig_' + p] !== undefined) {
          capturedPlayer[p] = capturedPlayer['__pbt_orig_' + p];
          delete capturedPlayer['__pbt_orig_' + p];
        }
      }
    }
    delete window.__pbt_speed_mod;
  };
})();