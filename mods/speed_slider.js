// == Speed Slider (PixlTuner Mod v5) ==
// @version 5.0.0
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID = 'speed_slider';
  const KEY = 'pbt_set_' + MOD_ID + '_speed';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  let curPlayer = null;
  let playerSource = '';
  let lastPos = null;
  const debugInfo = { source: '', keys: [], posType: '' };

  // Do NOT declare a variable called `player` in this file.
  // If the game declared top-level `let player`, bare `player` resolves to it.
  function getLexicalPlayer() {
    try {
      if (typeof player !== 'undefined' && player) return player;
    } catch (e) {}
    return null;
  }

  function getPosRef(o) {
    if (!o || typeof o !== 'object') return null;
    try {
      if (o.position && typeof o.position.x === 'number') return o.position;
      if (o.pos && typeof o.pos.x === 'number') return o.pos;
      if (o.mesh && o.mesh.position && typeof o.mesh.position.x === 'number') return o.mesh.position;
      if (o.body && o.body.position && typeof o.body.position.x === 'number') return o.body.position;
      if (typeof o.x === 'number' && typeof o.y === 'number') return o;
    } catch {}
    return null;
  }

  function scoreObj(o) {
    if (!o || typeof o !== 'object') return -1;
    if (typeof Node !== 'undefined' && o instanceof Node) return -1;
    if (o === window || o === document) return -1;
    let s = 0;
    try {
      if (o.dead !== undefined) s += 500;
      if (typeof o.hp === 'number' || typeof o.health === 'number') s += 300;
      if (o.isPlayer || o.isLocalPlayer || o.isCharacter) s += 500;
      if (o.userData && (o.userData.isPlayer || o.userData.player || o.userData.local)) s += 500;
      if (o.velocity || o.vel || typeof o.vx === 'number' || typeof o.vz === 'number') s += 100;
      if (typeof o.speed === 'number' || typeof o.walkSpeed === 'number' || typeof o.moveSpeed === 'number') s += 150;
      if (getPosRef(o)) s += 20;
    } catch {}
    return s;
  }

  function scanPhysicsEngine() {
    const roots = [window.Physics, window.Engine].filter(Boolean);
    for (const root of roots) {
      const seen = new Set();
      const q = [{ o: root, depth: 0 }];
      let steps = 0;
      while (q.length && steps < 200) {
        const { o, depth } = q.shift();
        steps++;
        if (!o || typeof o !== 'object' || seen.has(o)) continue;
        seen.add(o);
        if (scoreObj(o) > 100) return o;
        if (depth >= 2) continue;
        let ks; try { ks = Object.keys(o); } catch { continue; }
        for (const k of ks.slice(0, 40)) {
          let v; try { v = o[k]; } catch { continue; }
          if (v && typeof v === 'object' && !(v instanceof Node)) q.push({ o: v, depth: depth + 1 });
        }
      }
    }
    return null;
  }

  function scanCandidates() {
    const cands = window.__pbt_candidates || [];
    let best = null, bestScore = 0;
    for (const o of cands) {
      const s = scoreObj(o);
      if (s > bestScore) { bestScore = s; best = o; }
    }
    return bestScore > 100 ? best : null;
  }

  function findPlayer() {
    if (curPlayer) return curPlayer;

    let p = getLexicalPlayer();
    if (p) { curPlayer = p; playerSource = 'lexical player'; return curPlayer; }

    try {
      if (window.__pbt_getPlayer) {
        p = window.__pbt_getPlayer();
        if (p) { curPlayer = p; playerSource = '__pbt_getPlayer'; return curPlayer; }
      }
    } catch {}

    p = scanPhysicsEngine();
    if (p) { curPlayer = p; playerSource = 'Physics/Engine scan'; return curPlayer; }

    p = scanCandidates();
    if (p) { curPlayer = p; playerSource = 'candidates'; return curPlayer; }

    for (const n of ['player', 'localPlayer', 'me', 'character', 'avatar']) {
      try {
        if (window[n] && scoreObj(window[n]) > 100) {
          curPlayer = window[n]; playerSource = 'window.' + n; return curPlayer;
        }
      } catch {}
    }
    return null;
  }

  function afterFrame() {
    if (!curPlayer) {
      findPlayer();
      if (!curPlayer) return;
      lastPos = null;
      try {
        debugInfo.source = playerSource;
        debugInfo.keys = Object.keys(curPlayer).slice(0, 50);
        const pr = getPosRef(curPlayer);
        debugInfo.posType = pr ? `x=${pr.x},y=${pr.y},z=${pr.z}` : 'none';
        window.__pbt_speed_debug = debugInfo;
      } catch {}
    }

    const pos = getPosRef(curPlayer);
    if (!pos) return;

    const x = pos.x;
    const z = typeof pos.z === 'number' ? pos.z : 0;
    if (!lastPos) { lastPos = { x, z }; return; }

    const dx = x - lastPos.x;
    const dz = z - lastPos.z;
    lastPos.x = x;
    lastPos.z = z;

    if (mult === 1) return;
    if (!isFinite(dx) || !isFinite(dz)) return;
    if (Math.abs(dx) > 8 || Math.abs(dz) > 8) return;

    // Horizontal only — Y/gravity untouched
    pos.x += dx * (mult - 1);
    if (typeof pos.z === 'number') pos.z += dz * (mult - 1);
  }

  function apply(v) {
    mult = parseFloat(v) || DEFAULT;
    findPlayer();
  }

  window.addEventListener('pbt:settingchange', e => {
    if (e.detail?.mod === MOD_ID && e.detail?.key === 'speed') apply(e.detail.value);
  });

  if (Array.isArray(window.__pbt_postFrame)) {
    if (!window.__pbt_postFrame.includes(afterFrame)) window.__pbt_postFrame.push(afterFrame);
  } else {
    window.__pbt_postFrame = [afterFrame];
    const origRaf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = function (cb) {
      return origRaf(function (t) { const r = cb(t); afterFrame(); return r; });
    };
  }

  apply(mult);
  const t = setInterval(() => { if (!curPlayer) { findPlayer(); if (curPlayer) apply(mult); } }, 500);

  window.__pbtModCleanup = window.__pbtModCleanup || {};
  window.__pbtModCleanup[MOD_ID] = function () {
    clearInterval(t);
    try {
      const i = window.__pbt_postFrame?.indexOf(afterFrame);
      if (i >= 0) window.__pbt_postFrame.splice(i, 1);
    } catch {}
    delete window.__pbt_speed_mod;
  };
})();