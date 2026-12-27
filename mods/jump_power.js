// == Jump Power Slider (PixlTuner mod) ==
(function () {
  if (window.__pbt_jump_mod) return;
  window.__pbt_jump_mod = true;

  const MOD_ID  = 'jump_power';
  const KEY     = `pbt_set_${MOD_ID}_power`;
  const DEFAULT = 1;

  let player            = null;
  let originalJumpPower = null;
  let hookedJump        = false;

  function findPlayer() {
    const names = ['player', 'character', 'avatar', 'localPlayer', 'me', 'entity', 'hero', 'brick'];
    for (const n of names) {
      const o = window[n];
      if (o && typeof o === 'object' &&
         (o.velocity || o.position || o.jumpPower !== undefined || o.jumpForce !== undefined)) {
        return o;
      }
    }
    for (const k of Object.keys(window)) {
      try {
        const o = window[k];
        if (o && typeof o === 'object' && (o.velocity || o.jumpPower || o.jumpForce)) return o;
      } catch (e) {}
    }
    return null;
  }

  function apply(value) {
    if (!player) player = findPlayer();
    if (!player) return;

    const mult = parseFloat(value) || DEFAULT;

    // 1) direct jump property
    if (typeof player.jumpPower === 'number') {
      if (originalJumpPower === null) originalJumpPower = player.jumpPower;
      player.jumpPower = originalJumpPower * mult;
      return;
    }
    if (typeof player.jumpForce === 'number') {
      if (originalJumpPower === null) originalJumpPower = player.jumpForce;
      player.jumpForce = originalJumpPower * mult;
      return;
    }

    // 2) fallback: boost vertical velocity right after a jump
    if (!hookedJump) {
      hookedJump = true;

      const boost = () => {
        if (player && player.velocity && typeof player.velocity.y === 'number') {
          player.velocity.y *= mult;
        }
      };

      window.addEventListener('keydown', e => {
        if (e.code === 'Space') setTimeout(boost, 0);
      });

      const jb = document.getElementById('jumpBtn');
      if (jb) jb.addEventListener('pointerdown', () => setTimeout(boost, 0));
    }
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail.mod === MOD_ID && e.detail.key === 'power') apply(e.detail.value);
  });

  const initial = localStorage.getItem(KEY) || DEFAULT;
  const wait = setInterval(() => {
    player = findPlayer();
    if (player) { clearInterval(wait); apply(initial); }
  }, 500);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    clearInterval(wait);
    if (player && originalJumpPower !== null) {
      if (typeof player.jumpPower === 'number') player.jumpPower = originalJumpPower;
      if (typeof player.jumpForce === 'number') player.jumpForce = originalJumpPower;
    }
    delete window.__pbt_jump_mod;
  };
})();