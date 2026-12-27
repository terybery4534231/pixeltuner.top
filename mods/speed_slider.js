// == Speed Slider (PixlTuner Mod v3) ==
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID = 'speed_slider';
  const KEY = 'pbt_set_' + MOD_ID + '_speed';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  let player = null;
  let origSpeed = null;
  let directSpeedProp = null;
  let lastPos = null;

  function getPosRef(p) {
    if (!p) return null;
    try {
      if (p.position && typeof p.position === 'object' && typeof p.position.x === 'number') return p.position;
      if (p.pos && typeof p.pos === 'object' && typeof p.pos.x === 'number') return p.pos;
      if (p.mesh && p.mesh.position && typeof p.mesh.position.x === 'number') return p.mesh.position;
      if (typeof p.x === 'number' && typeof p.y === 'number') return p;
      if (p.body && p.body.position && typeof p.body.position.x === 'number') return p.body.position;
    } catch {}
    return null;
  }

  function scoreObj(o) {
    if (!o || typeof o !== 'object') return -1;
    let s = 0;
    try {
      if (o.isPlayer || o.isLocalPlayer || o.isCharacter) s += 100;
      if (o.userData && (o.userData.isPlayer || o.userData.player || o.userData.local)) s += 100;
      const name = (o.name || o.userData?.name || o.id || '').toString().toLowerCase();
      if (/(player|local|avatar|character|hero|pawn)/.test(name)) s += 50;
      if (getPosRef(o)) s += 10;
      if (o.velocity || o.vel || typeof o.vx === 'number' || typeof o.vy === 'number') s += 15;
      if (typeof o.speed === 'number' || typeof o.jumpPower === 'number' || typeof o.jumpForce === 'number') s += 20;
      // prefer objects with actual numeric y too
      const pos = getPosRef(o);
      if (pos && typeof pos.y === 'number') s += 5;
    } catch {}
    return s;
  }

  function scanDeep() {
    let best = null, bestScore = -1;
    const seen = new Set();
    const queue = [{ o: window, depth: 0 }];
    let steps = 0;

    while (queue.length && steps < 800) {
      const { o, depth } = queue.shift();
      steps++;
      if (!o || typeof o !== 'object' || seen.has(o)) continue;
      seen.add(o);

      const sc = scoreObj(o);
      if (sc > bestScore) { bestScore = sc; best = o; }

      if (depth >= 2) continue;
      let keys;
      try { keys = Object.keys(o); } catch { continue; }
      for (let i = 0; i < Math.min(keys.length, 60); i++) {
        const k = keys[i];
        if (k === 'window' || k === 'document' || k === 'location' || k === 'navigator' || k === 'localStorage' || k === 'sessionStorage') continue;
        let v;
        try { v = o[k]; } catch { continue; }
        if (v && typeof v === 'object' && !(v instanceof Node) && !(v instanceof Window)) {
          queue.push({ o: v, depth: depth + 1 });
        }
      }
    }
    return bestScore > 5 ? best : null;
  }

  function findPlayer() {
    const names = ['player', 'localPlayer', 'character', 'avatar', 'me', 'entity', 'hero', 'pawn', 'brick', 'game', 'engine'];
    for (const n of names) {
      const o = window[n];
      if (o && typeof o === 'object') {
        const sc = scoreObj(o);
        if (sc > 5) return o;
      }
    }

    // candidates captured by early hooks
    const cands = window.__pbt_candidates || [];
    let best = null, bestScore = -1;
    for (const o of cands) {
      const sc = scoreObj(o);
      if (sc > bestScore) { bestScore = sc; best = o; }
    }
    if (best && bestScore > 5) return best;

    // deep scan
    const deep = scanDeep();
    if (deep) return deep;

    // check canvas / #game custom props
    const el = document.querySelector('#game canvas') || document.getElementById('game');
    if (el) {
      for (const k of Object.keys(el)) {
        try {
          const v = el[k];
          if (v && typeof v === 'object' && scoreObj(v) > 5) return v;
        } catch {}
      }
    }

    return null;
  }

  function applyDirect(v) {
    if (!player) return false;
    const props = ['speed', 'moveSpeed', 'walkSpeed', 'runSpeed', 'maxSpeed', 'velMax'];
    for (const p of props) {
      if (typeof player[p] === 'number') {
        if (origSpeed === null) { origSpeed = player[p]; directSpeedProp = p; }
        player[p] = origSpeed * v;
        return true;
      }
    }
    return false;
  }

  function afterFrame() {
    if (!player) {
      player = findPlayer();
      if (!player) return;
    }

    const pos = getPosRef(player);
    if (!pos) return;

    const cur = { x: pos.x, z: (typeof pos.z === 'number' ? pos.z : 0) };
    if (!lastPos) { lastPos = cur; return; }

    const dx = cur.x - lastPos.x;
    const dz = cur.z - lastPos.z;
    lastPos = cur;

    if (mult === 1) return;
    if (!isFinite(dx) || !isFinite(dz)) return;
    // ignore teleport / respawn / large jumps
    if (Math.abs(dx) > 8 || Math.abs(dz) > 8) return;

    const extraX = dx * (mult - 1);
    const extraZ = dz * (mult - 1);

    pos.x += extraX;
    if (typeof pos.z === 'number') pos.z += extraZ;
  }

  function apply(v) {
    mult = parseFloat(v) || DEFAULT;
    if (!player) player = findPlayer();

    if (player && applyDirect(mult)) {
      // direct speed prop scaled; no horizontal delta needed, but harmless
      return;
    }
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'speed') {
      apply(e.detail.value);
    }
  });

  // Register post-frame hook
  if (Array.isArray(window.__pbt_postFrame)) {
    if (!window.__pbt_postFrame.includes(afterFrame)) window.__pbt_postFrame.push(afterFrame);
  } else {
    // fallback: wrap RAF if old hub
    window.__pbt_postFrame = [afterFrame];
    const origRaf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = function (cb) {
      return origRaf(function (t) {
        const r = cb(t);
        afterFrame();
        return r;
      });
    };
  }

  // initial attempt + periodic find in case player spawns later
  apply(mult);
  const findTimer = setInterval(() => {
    if (!player) {
      player = findPlayer();
      if (player) apply(mult);
    }
  }, 1000);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    clearInterval(findTimer);
    try {
      const i = window.__pbt_postFrame?.indexOf(afterFrame);
      if (i >= 0) window.__pbt_postFrame.splice(i, 1);
    } catch {}
    if (player && origSpeed !== null && directSpeedProp && typeof player[directSpeedProp] === 'number') {
      player[directSpeedProp] = origSpeed;
    }
    delete window.__pbt_speed_mod;
  };
})();