// == Fling Ring (PixlTuner Mod) ==
// @version 1.0.0
(function () {
  if (window.__pbt_fling_mod) return;
  window.__pbt_fling_mod = true;

  const MOD_ID        = 'fling_ring';
  const RING_RADIUS   = 6;
  const RING_HEIGHT   = 2;
  const ANGULAR_SPEED = 12;   // rad/s → tangent speed ≈ 72 studs/s
  const SPRING_KP     = 20;
  const SEARCH_RADIUS = 25;
  const MAX_BODIES    = 16;
  const RESCAN_MS     = 3000;
  const POS_KEY       = 'pbt_fling_ui_pos';

  let active = false;
  let lastPlayer = null;
  let bodies = [];
  let discovered = new Set();
  let lastScan = 0;
  let warned = false;

  // ===== shared player hook manager =====
  function getPlayerHookManager() {
    if (window.__pbt_player_hook_mgr) return window.__pbt_player_hook_mgr;
    const M = {
      updates: [], spawns: [], hooked: false,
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
              if (this.ensureHook()) { clearInterval(this._poll); this._poll = null; }
            }, 30);
          }
          return false;
        }
        const proto = E.Player.prototype;
        if (proto.update.__pbt_multiplexed) { this.hooked = true; return true; }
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
              } catch (e) { console.error('[PixlTuner] hook err', e); }
            }
          }
          return origUpdate.call(this, dt, move, jump);
        };
        wrapped.__pbt_multiplexed = true;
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

  // ===== body detection & IO =====
  function vec3(o) {
    if (!o || typeof o !== 'object') return null;
    if (typeof o.x === 'number' && typeof o.y === 'number' && typeof o.z === 'number') {
      return { get: () => [o.x, o.y, o.z], set: (x, y, z) => { o.x = x; o.y = y; o.z = z; } };
    }
    if (Array.isArray(o) && o.length >= 3 && typeof o[0] === 'number') {
      return { get: () => [o[0], o[1], o[2]], set: (x, y, z) => { o[0] = x; o[1] = y; o[2] = z; } };
    }
    return null;
  }

  function getBodyIO(b) {
    if (!b || typeof b !== 'object') return null;
    try {
      // Pattern A: b.pos / b.vel  or  b.position / b.velocity
      const posA = b.pos || b.position;
      const velA = b.vel || b.velocity;
      if (posA && velA) {
        const pv = vec3(posA);
        const vv = vec3(velA);
        if (pv && vv) {
          return { getPos: () => pv.get(), setVel: (x, y, z) => vv.set(x, y, z) };
        }
      }
      // Pattern B: b.p.p (position array) + b.p.v (velocity array)
      if (b.p && typeof b.p === 'object') {
        const p = b.p;
        if (Array.isArray(p.p) && p.p.length >= 3) {
          const pv = vec3(p.p);
          const vv = Array.isArray(p.v) && p.v.length >= 3 ? vec3(p.v) : null;
          if (pv) {
            return {
              getPos: () => pv.get(),
              setVel: vv ? (x, y, z) => vv.set(x, y, z) : null,
            };
          }
        }
      }
    } catch {}
    return null;
  }

  function isBody(o, player) {
    if (!o || typeof o !== 'object') return false;
    if (o === player) return false;
    if (typeof Node !== 'undefined' && o instanceof Node) return false;
    const io = getBodyIO(o);
    return io !== null && io.setVel !== null;
  }

  function findBodies(player) {
    const found = new Set();
    if (!player) return found;
    const roots = [];
    if (player.world) roots.push(player.world);
    if (window.Physics) roots.push(window.Physics);

    const seen = new Set();
    const queue = roots.map(o => ({ o, depth: 0 }));
    let steps = 0;

    while (queue.length && steps < 8000) {
      const { o, depth } = queue.shift();
      steps++;
      if (!o || typeof o !== 'object' || seen.has(o)) continue;
      seen.add(o);
      if (isBody(o, player)) found.add(o);
      if (depth >= 4) continue;
      let keys;
      try { keys = Object.keys(o); } catch { continue; }
      for (const k of keys.slice(0, 60)) {
        let v;
        try { v = o[k]; } catch { continue; }
        if (!v || typeof v !== 'object' || v === player || (typeof Node !== 'undefined' && v instanceof Node)) continue;
        queue.push({ o: v, depth: depth + 1 });
      }
    }
    return found;
  }

  function rescan(player) {
    if (!player) return;
    const found = findBodies(player);
    for (const b of found) discovered.add(b);
    lastScan = performance.now();
    updateStatus();
  }

  // ===== ring logic =====
  function buildRing(player) {
    const center = vec3(player.pos || player.position);
    if (!center) return [];
    const [cx, cy, cz] = center.get();
    const nearby = [];
    for (const b of discovered) {
      const io = getBodyIO(b);
      if (!io) continue;
      const [bx, by, bz] = io.getPos();
      const dist = Math.hypot(bx - cx, by - cy, bz - cz);
      if (dist <= SEARCH_RADIUS) nearby.push({ b, dist });
    }
    nearby.sort((a, b) => a.dist - b.dist);
    return nearby.slice(0, MAX_BODIES).map(x => x.b);
  }

  function orbitStep(player, dt) {
    if (!bodies.length) return;
    const center = vec3(player.pos || player.position);
    if (!center) return;
    const [cx, cy, cz] = center.get();

    const ringY = cy + RING_HEIGHT;
    const step = (Math.PI * 2) / bodies.length;
    const baseAngle = (performance.now() / 1000) * ANGULAR_SPEED;

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const io = getBodyIO(b);
      if (!io || !io.setVel) continue;
      const [bx, by, bz] = io.getPos();

      const angle = baseAngle + i * step;
      const cos = Math.cos(angle), sin = Math.sin(angle);

      const targetX = cx + cos * RING_RADIUS;
      const targetZ = cz + sin * RING_RADIUS;

      // Tangential velocity + spring pull toward ring target
      const tangentX = -sin * ANGULAR_SPEED * RING_RADIUS;
      const tangentZ =  cos * ANGULAR_SPEED * RING_RADIUS;

      io.setVel(
        tangentX + (targetX - bx) * SPRING_KP,
        (ringY - by) * SPRING_KP,
        tangentZ + (targetZ - bz) * SPRING_KP
      );
    }
  }

  function onUpdate(player, dt) {
    lastPlayer = player;
    if (!active) return;
    if (!dt || dt <= 0) return;

    const center = vec3(player.pos || player.position);
    if (!center) return;
    const [cx, cy, cz] = center.get();

    // Initial build
    if (!bodies.length) {
      rescan(player);
      bodies = buildRing(player);
      updateStatus();
    }

    // Periodic rescan for new nearby bodies
    if (performance.now() - lastScan > RESCAN_MS) {
      rescan(player);

      // Add newly found bodies without shuffling the ring
      if (bodies.length < MAX_BODIES) {
        const candidates = [];
        for (const b of discovered) {
          if (bodies.includes(b)) continue;
          const io = getBodyIO(b);
          if (!io) continue;
          const [bx, by, bz] = io.getPos();
          const dist = Math.hypot(bx - cx, by - cy, bz - cz);
          if (dist <= SEARCH_RADIUS) candidates.push({ b, dist });
        }
        candidates.sort((a, b) => a.dist - b.dist);
        for (const c of candidates) {
          if (bodies.length >= MAX_BODIES) break;
          bodies.push(c.b);
        }
      }

      // Drop far-away bodies
      for (let i = bodies.length - 1; i >= 0; i--) {
        const b = bodies[i];
        const io = getBodyIO(b);
        if (!io) { bodies.splice(i, 1); continue; }
        const [bx, by, bz] = io.getPos();
        const dist = Math.hypot(bx - cx, by - cy, bz - cz);
        if (dist > SEARCH_RADIUS * 1.5) bodies.splice(i, 1);
      }
      updateStatus();
    }

    if (bodies.length) orbitStep(player, dt);

    // Diagnostic once
    if (!warned && active && !bodies.length && performance.now() - lastScan > 2000) {
      warned = true;
      console.warn('[PixlTuner] Fling Ring: no physics bodies found. world keys:',
        player.world ? Object.keys(player.world) : 'no player.world');
    }
  }

  const unUpdate = M.addUpdate(onUpdate);

  function onSpawn() {
    bodies = [];
    discovered.clear();
    lastScan = 0;
    warned = false;
  }
  const unSpawn = M.addSpawn(onSpawn);

  // ===== UI =====
  let uiWrap = null, toggleBtn = null, statusText = null;
  let dragState = null;

  function createUI() {
    if (!document.body) return setTimeout(createUI, 100);
    if (document.getElementById('pbt-fling-ui')) return;

    uiWrap = document.createElement('div');
    uiWrap.id = 'pbt-fling-ui';
    uiWrap.style.cssText = `
      position: fixed; z-index: 2147483644;
      display: flex; flex-direction: column; align-items: center; gap: 4px;
      user-select: none; touch-action: none;
      font-family: ui-monospace, Menlo, Consolas, monospace;
    `;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch {}
    if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
      uiWrap.style.left = saved.left + 'px';
      uiWrap.style.top = saved.top + 'px';
    } else {
      uiWrap.style.left = '14px';
      uiWrap.style.bottom = '300px';
    }

    toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.textContent = '💫';
    toggleBtn.title = 'Toggle Fling Ring (G)';
    toggleBtn.style.cssText = `
      width: 46px; height: 46px; border-radius: 50%;
      background: rgba(20,22,24,.82); color: #4ade80;
      border: 2px solid #333; padding: 0; font-size: 20px;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,.5);
      touch-action: none; -webkit-tap-highlight-color: transparent;
    `;
    toggleBtn.addEventListener('contextmenu', e => e.preventDefault());

    toggleBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      const r = uiWrap.getBoundingClientRect();
      dragState = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
      try { toggleBtn.setPointerCapture(e.pointerId); } catch {}
    });
    toggleBtn.addEventListener('pointermove', e => {
      if (!dragState || e.pointerId !== dragState.id) return;
      const dx = e.clientX - dragState.sx;
      const dy = e.clientY - dragState.sy;
      if (!dragState.moved && Math.abs(dx) + Math.abs(dy) > 6) dragState.moved = true;
      if (dragState.moved) {
        uiWrap.style.left = Math.max(0, Math.min(window.innerWidth - uiWrap.offsetWidth, dragState.ox + dx)) + 'px';
        uiWrap.style.top  = Math.max(0, Math.min(window.innerHeight - uiWrap.offsetHeight, dragState.oy + dy)) + 'px';
        uiWrap.style.bottom = 'auto';
      }
    });
    const endDrag = e => {
      if (!dragState || e.pointerId !== dragState.id) return;
      const wasMoved = dragState.moved;
      dragState = null;
      try { toggleBtn.releasePointerCapture(e.pointerId); } catch {}
      if (wasMoved) {
        const r = uiWrap.getBoundingClientRect();
        try { localStorage.setItem(POS_KEY, JSON.stringify({ left: r.left, top: r.top })); } catch {}
      } else if (e.type === 'pointerup') {
        toggle();
      }
    };
    toggleBtn.addEventListener('pointerup', endDrag);
    toggleBtn.addEventListener('pointercancel', endDrag);

    statusText = document.createElement('div');
    statusText.style.cssText = `
      font-size: 9px; color: #888; text-align: center;
      background: rgba(20,22,24,.7); padding: 2px 6px; border-radius: 8px;
      white-space: nowrap; min-height: 12px;
    `;
    statusText.textContent = '';

    uiWrap.append(toggleBtn, statusText);
    document.body.appendChild(uiWrap);
  }

  function updateUI() {
    if (!toggleBtn) return;
    toggleBtn.style.background = active ? 'rgba(74,222,128,.92)' : 'rgba(20,22,24,.82)';
    toggleBtn.style.color = active ? '#062e14' : '#4ade80';
    toggleBtn.style.borderColor = active ? '#4ade80' : '#333';
  }

  function updateStatus() {
    if (!statusText) return;
    if (!active) { statusText.textContent = ''; return; }
    statusText.textContent = `ring ${bodies.length} · pool ${discovered.size}`;
  }

  function toggle() {
    active = !active;
    bodies = [];
    if (active && lastPlayer) {
      rescan(lastPlayer);
      bodies = buildRing(lastPlayer);
      warned = false;
    }
    updateUI();
    updateStatus();
  }

  const keyHandler = e => {
    if (e.repeat) return;
    const tg = e.target;
    if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    if (e.code === 'KeyG') {
      e.preventDefault();
      toggle();
    }
  };
  window.addEventListener('keydown', keyHandler, true);

  createUI();

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    unUpdate();
    unSpawn();
    window.removeEventListener('keydown', keyHandler, true);
    active = false;
    bodies = [];
    discovered.clear();
    if (uiWrap && uiWrap.parentNode) uiWrap.parentNode.removeChild(uiWrap);
    uiWrap = null; toggleBtn = null; statusText = null; dragState = null;
    delete window.__pbt_fling_mod;
  };
})();