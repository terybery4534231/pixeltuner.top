// == Speed Slider (PixlTuner mod) ==
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID  = 'speed_slider';
  const KEY     = `pbt_set_${MOD_ID}_speed`;
  const DEFAULT = 1;

  let player        = null;
  let originalSpeed = null;

  function findPlayer() {
    const names = ['player', 'character', 'avatar', 'localPlayer', 'me', 'entity', 'hero', 'brick'];
    for (const n of names) {
      const o = window[n];
      if (o && typeof o === 'object' && (o.velocity || o.position || o.speed !== undefined)) return o;
    }
    for (const k of Object.keys(window)) {
      try {
        const o = window[k];
        if (o && typeof o === 'object' && o.velocity && typeof o.velocity === 'object') return o;
      } catch (e) {}
    }
    return null;
  }

  function apply(value) {
    if (!player) player = findPlayer();
    if (!player) return;

    const mult = parseFloat(value) || DEFAULT;

    // 1) direct speed property
    if (typeof player.speed === 'number') {
      if (originalSpeed === null) originalSpeed = player.speed;
      player.speed = originalSpeed * mult;
      return;
    }

    // 2) fallback: scale horizontal velocity every frame
    if (player.velocity && !player.__pbt_speed_hooked) {
      player.__pbt_speed_hooked = true;
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = function (cb) {
        return raf.call(window, function (t) {
          cb(t);
          if (player && player.velocity && mult !== 1) {
            if (typeof player.velocity.x === 'number') player.velocity.x *= mult;
            if (typeof player.velocity.z === 'number') player.velocity.z *= mult;
          }
        });
      };
    }
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail.mod === MOD_ID && e.detail.key === 'speed') apply(e.detail.value);
  });

  const initial = localStorage.getItem(KEY) || DEFAULT;
  const wait = setInterval(() => {
    player = findPlayer();
    if (player) { clearInterval(wait); apply(initial); }
  }, 500);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    clearInterval(wait);
    if (player && originalSpeed !== null && typeof player.speed === 'number') {
      player.speed = originalSpeed;
    }
    delete window.__pbt_speed_mod;
  };
})();