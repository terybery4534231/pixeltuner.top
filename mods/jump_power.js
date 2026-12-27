// == Jump Power Slider (PixlTuner Mod v2) ==
(function () {
  if (window.__pbt_jump_mod) return;
  window.__pbt_jump_mod = true;

  const MOD_ID = 'jump_power';
  const KEY = 'pbt_set_' + MOD_ID + '_power';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  let player = null;
  let origJump = null;
  let turboHooked = false;

  function findPlayer() {
    const names = ['player', 'character', 'avatar', 'localPlayer', 'me', 'entity', 'hero', 'pawn', 'brick'];
    for (const n of names) {
      const o = window[n];
      if (o && typeof o === 'object' && (o.jumpPower !== undefined || o.jumpForce !== undefined || o.vy !== undefined || o.velocity)) return o;
    }
    for (const k of Object.keys(window)) {
      try {
        const o = window[k];
        if (!o || typeof o !== 'object') continue;
        if (o.jumpPower !== undefined || o.jumpForce !== undefined) return o;
        if (o.velocity && typeof o.velocity.y === 'number') return o;
        if (typeof o.vy === 'number') return o;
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

  function findJumpRefs() {
    const refs = window.__pbt_listener_refs || [];
    return refs.filter(r => {
      if (!r || typeof r.fn !== 'function') return false;
      if (r.target === '#jumpBtn') return true;
      if (r.type === 'keydown' && /space|jump|arrowup|keyw/i.test(r.code || '')) return true;
      return false;
    });
  }

  function fireJumpRef(ref) {
    try {
      const fakeEv = {
        type: ref.type,
        code: 'Space',
        key: ' ',
        preventDefault() {},
        stopPropagation() {},
        target: ref.el,
        currentTarget: ref.el
      };
      ref.fn.call(ref.el, fakeEv);
    } catch {}
  }

  function installTurbo() {
    if (turboHooked) return;
    turboHooked = true;

    const triggerTurbo = () => {
      if (mult <= 1.01) return;
      const refs = findJumpRefs();
      if (!refs.length) return;
      const times = Math.min(20, Math.round((mult - 1) * 12) + 2);
      let i = 0;
      const iv = setInterval(() => {
        refs.forEach(fireJumpRef);
        if (++i >= times) clearInterval(iv);
      }, 25);
    };

    window.addEventListener('keydown', e => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') triggerTurbo();
    }, true);

    const jb = document.getElementById('jumpBtn');
    if (jb) {
      jb.addEventListener('pointerdown', triggerTurbo, true);
      jb.addEventListener('touchstart', triggerTurbo, { capture: true, passive: true });
    }
  }

  function apply(v) {
    mult = parseFloat(v) || DEFAULT;
    if (!player) player = findPlayer();

    if (player && applyDirect(mult)) return;

    if (mult > 1.01) installTurbo();
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'power') {
      apply(e.detail.value);
    }
  });

  apply(mult);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    if (player && origJump !== null) {
      const props = ['jumpPower', 'jumpForce', 'jumpSpeed', 'jumpVel', 'jumpHeight', 'jump'];
      for (const p of props) {
        if (typeof player[p] === 'number') player[p] = origJump;
      }
    }
    delete window.__pbt_jump_mod;
  };
})();