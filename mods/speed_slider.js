// == Speed Slider (PixlTuner Mod) ==
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID = 'speed_slider';
  const KEY = 'pbt_set_' + MOD_ID + '_speed';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  let player = null;
  let origSpeed = null;
  let rafHooked = false;
  let lastPos = null;

  function findPlayer() {
    const names = ['player', 'character', 'avatar', 'localPlayer', 'me', 'entity', 'hero', 'pawn', 'brick'];
    for (const n of names) {
      const o = window[n];
      if (o && typeof o === 'object' && (o.speed !== undefined || o.velocity || o.vel || o.position || o.pos || o.x !== undefined)) {
        return o;
      }
    }
    for (const k of Object.keys(window)) {
      try {
        const o = window[k];
        if (!o || typeof o !== 'object') continue;
        if (o.speed !== undefined && typeof o.speed === 'number') return o;
        if (o.velocity && typeof o.velocity === 'object') return o;
        if (o.vx !== undefined && o.vy !== undefined) return o;
        if (o.position && o.position.x !== undefined && o.y !== undefined) return o;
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

  function apply(m) {
    mult = parseFloat(m) || DEFAULT;
    if (!player) player = findPlayer();
    if (!player) return;

    if (applyDirect(mult)) return;

    // Fallback: safe position-delta speed scaling (does not compound velocity)
    if (!rafHooked) {
      rafHooked = true;
      const origRaf = window.requestAnimationFrame;
      window.requestAnimationFrame = function (cb) {
        return origRaf.call(window, function (t) {
          const before = readPos(player);
          cb(t);
          if (before && mult !== 1) {
            const after = readPos(player);
            if (after) {
              const dx = (after.x - before.x) * (mult - 1);
              const dy = (after.y - before.y) * (mult - 1);
              const dz = (after.z - before.z) * (mult - 1);
              writeDelta(player, dx, dy, dz);
            }
          }
        });
      };
    }
  }

  function readPos(p) {
    if (!p) return null;
    const o = p.position || p.pos || p;
    if (typeof o.x === 'number' && typeof o.y === 'number') {
      return { x: o.x, y: o.y, z: typeof o.z === 'number' ? o.z : 0 };
    }
    return null;
  }

  function writeDelta(p, dx, dy, dz) {
    const o = p.position || p.pos || p;
    if (typeof o.x === 'number') o.x += dx;
    if (typeof o.z === 'number') o.z += dz;
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'speed') {
      apply(e.detail.value);
    }
  });

  const wait = setInterval(() => {
    player = findPlayer();
    if (player) {
      clearInterval(wait);
      apply(mult);
    }
  }, 400);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    clearInterval(wait);
    if (player && origSpeed !== null) {
      const props = ['speed', 'moveSpeed', 'walkSpeed', 'runSpeed', 'maxSpeed', 'velMax'];
      for (const p of props) {
        if (typeof player[p] === 'number') player[p] = origSpeed;
      }
    }
    delete window.__pbt_speed_mod;
  };
})();