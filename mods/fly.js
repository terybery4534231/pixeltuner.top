// == Fly (PixlTuner Mod v2 - mobile friendly) ==
// @version 2.0.0
(function () {
  if (window.__pbt_fly_mod) return;
  window.__pbt_fly_mod = true;

  const MOD_ID = 'fly';
  const FLY_SPEED = 34;
  const POS_KEY = 'pbt_fly_ui_pos';

  let flying = false;
  let manualVertical = 0; // 1 = up, -1 = down, 0 = hover
  let lastPlayer = null;
  let baseGravity = undefined;

  let uiWrap = null;
  let toggleBtn = null;
  let vertWrap = null;
  let upBtn = null;
  let downBtn = null;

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

  function onUpdate(player, dt, move, jump) {
    lastPlayer = player;

    if (flying) {
      if (baseGravity === undefined) baseGravity = player.gravity;
      player.gravity = 0;

      const keys = (window.Engine && window.Engine.keys) || {};
      let v = manualVertical;

      if (keys.Space || keys.ArrowUp) v = 1;
      else if (keys.KeyC) v = -1;

      player.vel.y = v * FLY_SPEED;

      // Suppress ground jump while flying
      return { jump: false };
    }

    if (baseGravity !== undefined) {
      player.gravity = baseGravity;
      baseGravity = undefined;
    }
  }

  function onSpawn() {
    // Let the next flying frame re-capture whatever gravity spawn() sets
    baseGravity = undefined;
  }

  const unUpdate = M.addUpdate(onUpdate);
  const unSpawn = M.addSpawn(onSpawn);

  function toggleFly() {
    flying = !flying;
    manualVertical = 0;

    if (flying) {
      if (lastPlayer && baseGravity === undefined) {
        baseGravity = lastPlayer.gravity;
      }
    } else {
      if (lastPlayer && baseGravity !== undefined) {
        lastPlayer.gravity = baseGravity;
        lastPlayer.vel.y = 0;
        baseGravity = undefined;
      }
    }
    updateUI();
  }

  function makeRoundBtn(txt, title) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = txt;
    b.title = title;
    b.style.cssText = `
      width: 46px; height: 46px; border-radius: 50%;
      background: rgba(20,22,24,.82); color: #4ade80;
      border: 2px solid #333; padding: 0;
      font-size: 16px; font-weight: 700; font-family: inherit;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,.5);
      touch-action: none; user-select: none; -webkit-tap-highlight-color: transparent;
    `;
    b.addEventListener('contextmenu', e => e.preventDefault());
    return b;
  }

  function attachHoldBtn(btn, dir) {
    const down = e => {
      e.preventDefault();
      e.stopPropagation();
      manualVertical = dir;
      try { btn.setPointerCapture(e.pointerId); } catch {}
      updateUI();
    };
    const up = e => {
      e.preventDefault();
      e.stopPropagation();
      if (manualVertical === dir) manualVertical = 0;
      try { btn.releasePointerCapture(e.pointerId); } catch {}
      updateUI();
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', () => {
      if (manualVertical === dir) {
        manualVertical = 0;
        updateUI();
      }
    });
  }

  function attachDragToggle(btn) {
    let drag = null;

    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      const r = uiWrap.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        sx: e.clientX,
        sy: e.clientY,
        ox: r.left,
        oy: r.top,
        moved: false
      };
      try { btn.setPointerCapture(e.pointerId); } catch {}
    });

    btn.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
      if (drag.moved) {
        const nx = Math.max(0, Math.min(window.innerWidth - uiWrap.offsetWidth, drag.ox + dx));
        const ny = Math.max(0, Math.min(window.innerHeight - uiWrap.offsetHeight, drag.oy + dy));
        uiWrap.style.left = nx + 'px';
        uiWrap.style.top = ny + 'px';
        uiWrap.style.bottom = 'auto';
        uiWrap.style.right = 'auto';
      }
    });

    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const wasMoved = drag.moved;
      drag = null;
      try { btn.releasePointerCapture(e.pointerId); } catch {}

      if (wasMoved) {
        const r = uiWrap.getBoundingClientRect();
        try {
          localStorage.setItem(POS_KEY, JSON.stringify({ left: r.left, top: r.top }));
        } catch {}
      } else if (e.type === 'pointerup') {
        toggleFly();
      }
    };

    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
  }

  function updateUI() {
    if (!uiWrap) return;
    toggleBtn.textContent = flying ? '🛬' : '🕊';
    toggleBtn.style.background = flying ? 'rgba(74,222,128,.92)' : 'rgba(20,22,24,.82)';
    toggleBtn.style.color = flying ? '#062e14' : '#4ade80';
    toggleBtn.style.borderColor = flying ? '#4ade80' : '#333';

    vertWrap.style.display = flying ? 'flex' : 'none';

    upBtn.style.background = manualVertical === 1 ? 'rgba(74,222,128,.92)' : 'rgba(20,22,24,.82)';
    upBtn.style.color = manualVertical === 1 ? '#062e14' : '#4ade80';

    downBtn.style.background = manualVertical === -1 ? 'rgba(74,222,128,.92)' : 'rgba(20,22,24,.82)';
    downBtn.style.color = manualVertical === -1 ? '#062e14' : '#4ade80';
  }

  function initUI() {
    if (!document.body) {
      setTimeout(initUI, 100);
      return;
    }
    if (document.getElementById('pbt-fly-ui')) return;

    uiWrap = document.createElement('div');
    uiWrap.id = 'pbt-fly-ui';
    uiWrap.style.cssText = `
      position: fixed; z-index: 2147483645;
      display: flex; flex-direction: column; align-items: center; gap: 6px;
      user-select: none; touch-action: none;
      font-family: ui-monospace, Menlo, Consolas, monospace;
    `;

    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch {}
    if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
      uiWrap.style.left = saved.left + 'px';
      uiWrap.style.top = saved.top + 'px';
    } else {
      const touch = document.body.classList.contains('touch') ||
        (window.matchMedia && matchMedia('(pointer: coarse)').matches);
      uiWrap.style.left = '14px';
      if (touch) uiWrap.style.bottom = '190px';
      else uiWrap.style.bottom = '90px';
    }

    vertWrap = document.createElement('div');
    vertWrap.style.cssText = 'display:none; flex-direction:column; gap:6px; align-items:center;';

    upBtn = makeRoundBtn('▲', 'Hold to go up');
    downBtn = makeRoundBtn('▼', 'Hold to go down');
    attachHoldBtn(upBtn, 1);
    attachHoldBtn(downBtn, -1);

    vertWrap.append(upBtn, downBtn);

    toggleBtn = makeRoundBtn('🕊', 'Toggle Fly (desktop: F)');
    toggleBtn.style.fontSize = '20px';
    attachDragToggle(toggleBtn);

    uiWrap.append(vertWrap, toggleBtn);
    document.body.appendChild(uiWrap);
    updateUI();
  }

  // Desktop keyboard toggle (does nothing while typing in chat)
  const keyHandler = function (e) {
    if (e.repeat) return;
    const tg = e.target;
    if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)) return;
    if (e.code === 'KeyF') {
      e.preventDefault();
      toggleFly();
    }
  };
  window.addEventListener('keydown', keyHandler, true);

  initUI();

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    unUpdate();
    unSpawn();
    window.removeEventListener('keydown', keyHandler, true);

    if (lastPlayer && baseGravity !== undefined) {
      lastPlayer.gravity = baseGravity;
      lastPlayer.vel.y = 0;
      baseGravity = undefined;
    }

    flying = false;
    manualVertical = 0;

    if (uiWrap && uiWrap.parentNode) uiWrap.parentNode.removeChild(uiWrap);
    uiWrap = null;
    toggleBtn = null;
    vertWrap = null;
    upBtn = null;
    downBtn = null;

    delete window.__pbt_fly_mod;
  };
})();