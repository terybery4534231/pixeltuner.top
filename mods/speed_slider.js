// == Speed Slider (PixlTuner Mod v8) ==
// @version 8.0.0
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID = 'speed_slider';
  const KEY = 'pbt_set_' + MOD_ID + '_speed';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  const seenPlayers = new Set();

  function getPlayerHookManager() {
    if (window.__pbt_player_hook_mgr) return window.__pbt_player_hook_mgr;
    const M = {
      updates: [],
      spawns: [],
      hooked: false,
      addUpdate(fn) {
        if (!this.updates.includes(fn)) this.updates.push(fn);
        this.ensureHook();
        return () => {
          const i = this.updates.indexOf(fn);
          if (i >= 0) this.updates.splice(i, 1);
        };
      },
      addSpawn(fn) {
        if (!this.spawns.includes(fn)) this.spawns.push(fn);
        this.ensureHook();
        return () => {
          const i = this.spawns.indexOf(fn);
          if (i >= 0) this.spawns.splice(i, 1);
        };
      },
      ensureHook() {
        if (this.hooked) return true;
        const E = window.Engine;
        if (!E || !E.Player || !E.Player.prototype || typeof E.Player.prototype.update !== 'function') {
          if (!this._poll) {
            this._poll = setInterval(() => {
              if (this.ensureHook()) {
                clearInterval(this._poll);
                this._poll = null;
              }
            }, 30);
          }
          return false;
        }
        const proto = E.Player.prototype;
        if (proto.update.__pbt_multiplexed) {
          this.hooked = true;
          return true;
        }

        const origUpdate = proto.update;
        const origSpawn = typeof proto.spawn === 'function' ? proto.spawn : null;

        const wrapped = function (dt, move, jump) {
          const Mgr = window.__pbt_player_hook_mgr;
          if (Mgr && Mgr.updates.length) {
            for (let i = 0; i < Mgr.updates.length; i++) {
              try {
                const res = Mgr.updates[i].call(this, this, dt, move, jump);
                if (res) {
                  if (res.move) move = res.move;
                  if (typeof res.jump === 'boolean') jump = res.jump;
                }
              } catch (e) {
                console.error('[PixlTuner] player update hook failed:', e);
              }
            }
          }
          return origUpdate.call(this, dt, move, jump);
        };
        wrapped.__pbt_multiplexed = true;
        wrapped.__pbt_orig = origUpdate;
        proto.update = wrapped;

        if (origSpawn) {
          proto.spawn = function () {
            const Mgr = window.__pbt_player_hook_mgr;
            if (Mgr && Mgr.spawns.length) {
              for (let i = 0; i < Mgr.spawns.length; i++) {
                try { Mgr.spawns[i].call(this, this); } catch (e) {}
              }
            }
            return origSpawn.call(this);
          };
        }

        this.hooked = true;
        return true;
      }
    };
    window.__pbt_player_hook_mgr = M;
    M.ensureHook();
    return M;
  }

  const M = getPlayerHookManager();

  function onUpdate(player) {
    seenPlayers.add(player);
    if (player.__pbt_speed_base === undefined || player.__pbt_speed_base === null) {
      player.__pbt_speed_base = player.speed;
    }
    player.speed = player.__pbt_speed_base * mult;
  }

  function onSpawn(player) {
    player.__pbt_speed_base = null;
  }

  const unUpdate = M.addUpdate(onUpdate);
  const unSpawn = M.addSpawn(onSpawn);

  const onSetting = e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'speed') {
      mult = parseFloat(e.detail.value) || DEFAULT;
    }
  };
  window.addEventListener('pbt:settingchange', onSetting);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    unUpdate();
    unSpawn();
    window.removeEventListener('pbt:settingchange', onSetting);

    seenPlayers.forEach(p => {
      if (p && p.__pbt_speed_base !== undefined && p.__pbt_speed_base !== null) {
        p.speed = p.__pbt_speed_base;
        delete p.__pbt_speed_base;
      }
    });
    seenPlayers.clear();
    delete window.__pbt_speed_mod;
  };
})();