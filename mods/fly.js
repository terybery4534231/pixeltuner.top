// == Fly (PixlTuner Mod) ==
// @version 1.0.0
(function () {
  if (window.__pbt_fly_mod) return;
  window.__pbt_fly_mod = true;

  const MOD_ID     = 'fly';
  const FLY_SPEED  = 40;    // vertical velocity units/sec
  const TOGGLE_KEY = 'KeyF';
  const UP_KEY     = 'Space';
  const DOWN_KEY   = 'KeyC';  // Shift toggles shift-lock; C is free

  let isFlying = false;
  let indicator = null;

  function updateIndicator() {
    if (!isFlying) {
      if (indicator) { indicator.remove(); indicator = null; }
      return;
    }
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.id = 'pbt-fly-indicator';
      indicator.style.cssText = `
        position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%);
        z-index: 999999; background: rgba(20,22,24,.85); color: #4ade80;
        padding: 6px 12px; border-radius: 16px;
        font-family: ui-monospace, Menlo, Consolas, monospace;
        font-size: 11px; font-weight: 700; pointer-events: none;
        box-shadow: 0 4px 12px rgba(0,0,0,.5);
      `;
      indicator.textContent = '🕊 FLYING · Space=up · C=down · F=land';
      document.body.appendChild(indicator);
    }
  }

  function toggleFly() {
    isFlying = !isFlying;
    updateIndicator();
  }

  function hookPlayer(Engine) {
    if (!Engine || !Engine.Player || !Engine.Player.prototype) return false;
    const proto = Engine.Player.prototype;
    if (proto.__pbt_fly_hooked) return true;
    if (typeof proto.update !== 'function') return false;

    proto.__pbt_fly_hooked = true;
    proto.__pbt_fly_orig_update = proto.update;

    proto.update = function (dt, move, jump) {
      if (!window.__pbt_fly_player) window.__pbt_fly_player = this;
      const p = this;

      if (isFlying) {
        if (p.__pbt_fly_base_grav === undefined) p.__pbt_fly_base_grav = p.gravity;
        p.gravity = 0;
        jump = false;               // suppress the game's ground-jump

        // Horizontal boost during flight (2x move vector)
        if (move && typeof move.x === 'number') {
          move = { x: move.x * 2, z: move.z * 2, f: move.f, s: move.s };
        }

        // Vertical control
        const keys = Engine.keys || {};
        const up   = keys[UP_KEY];
        const down = keys[DOWN_KEY];
        if (up && !down)       p.vel.y =  FLY_SPEED;
        else if (down && !up)  p.vel.y = -FLY_SPEED;
        else                   p.vel.y = 0;
      } else if (p.__pbt_fly_base_grav !== undefined) {
        p.gravity = p.__pbt_fly_base_grav;
        delete p.__pbt_fly_base_grav;
      }

      return proto.__pbt_fly_orig_update.call(this, dt, move, jump);
    };

    return true;
  }

  if (!hookPlayer(window.Engine)) {
    const timer = setInterval(() => {
      if (hookPlayer(window.Engine)) clearInterval(timer);
    }, 20);
    setTimeout(() => clearInterval(timer), 30000);
  }

  // Keybind F
  const keyHandler = function (e) {
    if (e.repeat) return;
    const tg = e.target;
    if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    if (e.code === TOGGLE_KEY) {
      e.preventDefault();
      toggleFly();
    }
  };
  window.addEventListener('keydown', keyHandler, true);

  // Chat command :fly (Roblox-style)
  const chatHandler = function (e) {
    if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    const tg = e.target;
    if (!tg || tg.id !== 'chatInput') return;
    const val = (tg.value || '').trim().toLowerCase();
    if (val === ':fly' || val === '/fly') {
      e.preventDefault();
      e.stopImmediatePropagation();
      tg.value = '';
      toggleFly();
    }
  };
  document.addEventListener('keydown', chatHandler, true);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    window.removeEventListener('keydown', keyHandler, true);
    document.removeEventListener('keydown', chatHandler, true);
    const p = window.__pbt_fly_player;
    if (p && p.__pbt_fly_base_grav !== undefined) {
      p.gravity = p.__pbt_fly_base_grav;
      delete p.__pbt_fly_base_grav;
    }
    if (indicator) { indicator.remove(); indicator = null; }
    isFlying = false;
    try {
      const proto = window.Engine?.Player?.prototype;
      if (proto?.__pbt_fly_hooked) {
        proto.update = proto.__pbt_fly_orig_update;
        delete proto.__pbt_fly_hooked;
        delete proto.__pbt_fly_orig_update;
      }
    } catch (e) {}
    delete window.__pbt_fly_player;
    delete window.__pbt_fly_mod;
  };
})();