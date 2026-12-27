// == Jump Power Slider (PixlTuner Mod v2) ==
// @version 2.0.0
(function () {
  if (window.__pbt_jump_mod) return;
  window.__pbt_jump_mod = true;

  const MOD_ID = 'jump_power';
  const KEY = 'pbt_set_' + MOD_ID + '_power';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;

  function hookPlayerPrototype(Engine) {
    if (!Engine || !Engine.Player || !Engine.Player.prototype) return false;
    const proto = Engine.Player.prototype;
    if (proto.__pbt_jump_hooked) return true;
    if (typeof proto.update !== 'function' || typeof proto.spawn !== 'function') return false;

    proto.__pbt_jump_hooked = true;
    proto.__pbt_jump_orig_update = proto.update;
    proto.__pbt_jump_orig_spawn = proto.spawn;

    proto.update = function (dt, move, jump) {
      if (!window.__pbt_jump_player) window.__pbt_jump_player = this;

      if (this.__pbt_jump_base === null || this.__pbt_jump_base === undefined) {
        this.__pbt_jump_base = this.jump;
      }
      this.jump = this.__pbt_jump_base * mult;

      return proto.__pbt_jump_orig_update.call(this, dt, move, jump);
    };

    proto.spawn = function () {
      this.__pbt_jump_base = null;
      return proto.__pbt_jump_orig_spawn.call(this);
    };

    return true;
  }

  function tryHook() {
    return hookPlayerPrototype(window.Engine);
  }

  if (!tryHook()) {
    const timer = setInterval(() => { if (tryHook()) clearInterval(timer); }, 20);
    setTimeout(() => clearInterval(timer), 30000);
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'power') {
      mult = parseFloat(e.detail.value) || DEFAULT;
    }
  });

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    try {
      const proto = window.Engine?.Player?.prototype;
      if (proto?.__pbt_jump_hooked) {
        const p = window.__pbt_jump_player;
        if (p && p.__pbt_jump_base !== null && p.__pbt_jump_base !== undefined) {
          p.jump = p.__pbt_jump_base;
        }
        proto.update = proto.__pbt_jump_orig_update;
        proto.spawn  = proto.__pbt_jump_orig_spawn;
        delete proto.__pbt_jump_hooked;
        delete proto.__pbt_jump_orig_update;
        delete proto.__pbt_jump_orig_spawn;
      }
    } catch (e) {}
    delete window.__pbt_jump_mod;
  };
})();