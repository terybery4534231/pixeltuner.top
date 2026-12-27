// == Jump Power Slider (PixlTuner Mod) ==
(function () {
  if (window.__pbt_jump_mod) return;
  window.__pbt_jump_mod = true;

  const MOD_ID = 'jump_power';
  const KEY = 'pbt_set_' + MOD_ID + '_power';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  let player = null;
  let origJump = null;
  let hooked = false;
  let lastJumpTime = 0;

  function findPlayer() {
    const names = ['player', 'character', 'avatar', 'localPlayer', 'me', 'entity', 'hero', 'pawn', 'brick'];
    for (const n of names) {
      const o = window[n];
      if (o && typeof o === 'object' && (o.jumpPower !== undefined || o.jumpForce !== undefined || o.jumpSpeed !== undefined || o.jump !== undefined || o.velocity || o.vy !== undefined)) {
        return o;
      }
    }
    for (const k of Object.keys(window)) {
      try {
        const o = window[k];
        if (!o || typeof o !== 'object') continue;
        if (o.jumpPower !== undefined || o.jumpForce !== undefined) return o;
        if (o.vy !== undefined || o.velocity?.y !== undefined) return o;
      } catch {}
    }
    return null;
  }

  function applyDirect(v) {
    if (!player) return false;
    const props = ['jumpPower', 'jumpForce', 'jumpSpeed', 'jumpVel', 'jumpHeight', 'jump'];
    for (const p of props) {
      if (typeof player[p] === 'number') {
        if (origJump === null) origJump = player[p];
        player[p] = origJump * v;
        return true;
      }
    }
    return false;
  }

  function boostVertical() {
    if (!player || mult === 1) return;
    const now = performance.now();
    if (now - lastJumpTime < 40) return;
    lastJumpTime = now;

    const targets = [];
    if (player.velocity) targets.push(player.velocity);
    if (player.vel) targets.push(player.vel);
    if (player.v) targets.push(player.v);
    targets.push(player);

    for (const o of targets) {
      if (!o) continue;
      if (typeof o.y === 'number' && !('x' in o)) {
        o.y *= mult;
        return;
      }
      if (typeof o.vy === 'number') { o.vy *= mult; return; }
      if (typeof o.yVel === 'number') { o.yVel *= mult; return; }
    }
  }

  function apply(m) {
    mult = parseFloat(m) || DEFAULT;
    if (!player) player = findPlayer();
    if (!player) return;

    if (applyDirect(mult)) return;

    if (!hooked) {
      hooked = true;

      const scheduleBoost = () => {
        boostVertical();
        setTimeout(boostVertical, 20);
        setTimeout(boostVertical, 60);
      };

      window.addEventListener('keydown', e => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          scheduleBoost();
        }
      }, true);

      const jb = document.getElementById('jumpBtn');
      if (jb) {
        jb.addEventListener('pointerdown', scheduleBoost, true);
        jb.addEventListener('touchstart', scheduleBoost, { capture: true, passive: true });
      }

      // Also catch programmatic jump requests if game exposes one
      ['jump', 'doJump', 'tryJump'].forEach(fn => {
        if (typeof window[fn] === 'function' && !window[fn].__pbt_wrapped) {
          const orig = window[fn];
          const wrapped = function () {
            const r = orig.apply(this, arguments);
            scheduleBoost();
            return r;
          };
          wrapped.__pbt_wrapped = true;
          window[fn] = wrapped;
        }
      });
    }
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'power') {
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
    if (player && origJump !== null) {
      const props = ['jumpPower', 'jumpForce', 'jumpSpeed', 'jumpVel', 'jumpHeight', 'jump'];
      for (const p of props) {
        if (typeof player[p] === 'number') player[p] = origJump;
      }
    }
    delete window.__pbt_jump_mod;
  };
})();