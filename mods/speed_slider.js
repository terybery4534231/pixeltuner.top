// == Speed Slider (PixlTuner Mod v7) ==
// @version 7.0.0
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID = 'speed_slider';
  const KEY = 'pbt_set_' + MOD_ID + '_speed';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;

  function hookPlayerPrototype(Engine) {
    if (!Engine || !Engine.Player || !Engine.Player.prototype) return false;
    const proto = Engine.Player.prototype;
    if (proto.__pbt_speed_hooked) return true;
    if (typeof proto.update !== 'function' || typeof proto.spawn !== 'function') return false;

    proto.__pbt_speed_hooked = true;
    proto.__pbt_speed_orig_update = proto.update;
    proto.__pbt_speed_orig_spawn = proto.spawn;

    proto.update = function (dt, move, jump) {
      if (!window.__pbt_speed_player) window.__pbt_speed_player = this;

      // Capture baseline from spawn (or first update)
      if (this.__pbt_speed_base === null || this.__pbt_speed_base === undefined) {
        this.__pbt_speed_base = this.speed;
      }
      this.speed = this.__pbt_speed_base * mult;

      return proto.__pbt_speed_orig_update.call(this, dt, move, jump);
    };

    proto.spawn = function () {
      // spawn() resets this.speed from map settings → force re-capture on next update
      this.__pbt_speed_base = null;
      return proto.__pbt_speed_orig_spawn.call(this);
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
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'speed') {
      mult = parseFloat(e.detail.value) || DEFAULT;
    }
  });

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    try {
      const proto = window.Engine?.Player?.prototype;
      if (proto?.__pbt_speed_hooked) {
        // Reset the live player's speed before restoring the original
        const p = window.__pbt_speed_player;
        if (p && p.__pbt_speed_base !== null && p.__pbt_speed_base !== undefined) {
          p.speed = p.__pbt_speed_base;
        }
        proto.update = proto.__pbt_speed_orig_update;
        proto.spawn  = proto.__pbt_speed_orig_spawn;
        delete proto.__pbt_speed_hooked;
        delete proto.__pbt_speed_orig_update;
        delete proto.__pbt_speed_orig_spawn;
      }
    } catch (e) {}
    delete window.__pbt_speed_mod;
  };
})();