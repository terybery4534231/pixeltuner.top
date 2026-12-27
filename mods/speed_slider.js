// == Speed Slider (PixlTuner Mod v4) ==
// @version 4.0.0
(function () {
  if (window.__pbt_speed_mod) return;
  window.__pbt_speed_mod = true;

  const MOD_ID = 'speed_slider';
  const KEY = 'pbt_set_' + MOD_ID + '_speed';
  const DEFAULT = 1;

  let mult = parseFloat(localStorage.getItem(KEY) || DEFAULT) || DEFAULT;
  let player = null;
  let playerSource = '';
  let origSpeed = null;
  let directSpeedProp = null;
  let lastPos = null;
  let wrappedPhysics = false;

  function getLatestSelfPos() {
    try {
      const sends = window.__pbt_hooks?.wsSend || [];
      for (let i = sends.length - 1; i >= 0; i--) {
        const d = sends[i].data;
        if (d && d.includes('"type":"state"')) {
          const m = d.match(/"s":\[([^\]]+)\]/);
          if (m) {
            const arr = m[1].split(',').map(Number);
            if (arr.length >= 3 && arr.every(n => !Number.isNaN(n))) {
              return { x: arr[0], y: arr[1], z: arr[2], raw: arr };
            }
          }
        }
      }
    } catch {}
    return null;
  }

  function posOf(o) {
    if (!o || typeof o !== 'object') return null;
    try {
      if (o.position && typeof o.position.x === 'number') return o.position;
      if (o.pos && typeof o.pos.x === 'number') return o.pos;
      if (o.body && o.body.position && typeof o.body.position.x === 'number') return o.body.position;
      if (o.mesh && o.mesh.position && typeof o.mesh.position.x === 'number') return o.mesh.position;
      if (typeof o.x === 'number' && typeof o.y === 'number') return o;
    } catch {}
    return null;
  }

  function matchesSelfPos(o, selfPos) {
    if (!selfPos) return false;
    const p = posOf(o);
    if (!p) return false;
    const z = typeof p.z === 'number' ? p.z : 0;
    const y = p.y;
    // direct [x,y,z]
    if (Math.abs(p.x - selfPos.x) < 3 && Math.abs(y - selfPos.y) < 3 && Math.abs(z - selfPos.z) < 3) return true;
    // swapped y/z fallback
    if (Math.abs(p.x - selfPos.x) < 3 && Math.abs(y - selfPos.z) < 3 && Math.abs(z - selfPos.y) < 3) return true;
    return false;
  }

  function isThreeObject(o) {
    return !!(o && o.isObject3D);
  }

  function scoreCandidate(o, selfPos) {
    if (!o || typeof o !== 'object') return -1;
    if (typeof Node !== 'undefined' && o instanceof Node) return -1;
    if (o === window || o === document) return -1;

    let s = 0;
    try {
      if (o.dead !== undefined) s += 300;
      if (typeof o.hp === 'number' || typeof o.health === 'number') s += 200;
      if (o.isPlayer || o.isLocalPlayer || o.isCharacter) s += 300;
      if (o.userData && (o.userData.isPlayer || o.userData.player || o.userData.local)) s += 300;
      if (o.velocity || o.vel || typeof o.vx === 'number' || typeof o.vz === 'number') s += 80;
      if (selfPos && matchesSelfPos(o, selfPos)) s += 120;
      if (typeof o.speed === 'number' || typeof o.walkSpeed === 'number' || typeof o.moveSpeed === 'number') s += 100;

      if (isThreeObject(o)) {
        if (selfPos && matchesSelfPos(o, selfPos)) s += 40;
        else s -= 60;
      }
    } catch {}
    return s;
  }

  function scanPhysicsAndEngine() {
    const roots = [window.Physics, window.Engine].filter(Boolean);
    const selfPos = getLatestSelfPos();
    for (const root of roots) {
      const seen = new Set();
      const queue = [{ o: root, depth: 0 }];
      let steps = 0;
      while (queue.length && steps < 300) {
        const { o, depth } = queue.shift();
        steps++;
        if (!o || typeof o !== 'object' || seen.has(o)) continue;
        seen.add(o);
        if (scoreCandidate(o, selfPos) > 50) return o;
        if (depth >= 2) continue;
        let keys;
        try { keys = Object.keys(o); } catch { continue; }
        for (const k of keys.slice(0, 50)) {
          let v;
          try { v = o[k]; } catch { continue; }
          if (v && typeof v === 'object' && !(v instanceof Node)) queue.push({ o: v, depth: depth + 1 });
        }
      }
    }
    return null;
  }

  function findInCandidates() {
    const cands = window.__pbt_candidates || [];
    const selfPos = getLatestSelfPos();
    let best = null, bestScore = 0;
    for (const o of cands) {
      const sc = scoreCandidate(o, selfPos);
      if (sc > bestScore) { bestScore = sc; best = o; }
    }
    return bestScore > 40 ? best : null;
  }

  function tryFindPlayer() {
    if (player) return player;
    const selfPos = getLatestSelfPos();

    for (const cand of [window.player, window.localPlayer, window.me, window.character, window.avatar]) {
      if (cand && scoreCandidate(cand, selfPos) > 40) { player = cand; playerSource = 'global'; return player; }
    }

    let p = scanPhysicsAndEngine();
    if (p) { player = p; playerSource = 'Physics/Engine scan'; return player; }

    p = findInCandidates();
    if (p) { player = p; playerSource = 'candidates match'; return player; }

    try {
      const keys = Object.keys(window).slice(0, 400);
      for (const k of keys) {
        let v;
        try { v = window[k]; } catch { continue; }
        if (!v || typeof v !== 'object' || v instanceof Node) continue;
        if (scoreCandidate(v, selfPos) > 100) { player = v; playerSource = 'window.' + k; return player; }
      }
    } catch {}

    return null;
  }

  function wrapPhysicsHooks() {
    if (wrappedPhysics) return;
    wrappedPhysics = true;

    function inspectArg(arg, label) {
      try {
        if (!arg || typeof arg !== 'object') return;
        const selfPos = getLatestSelfPos();
        const sc = scoreCandidate(arg, selfPos);
        if (sc > 80) {
          player = arg;
          playerSource = label;
          applyCurrent();
        } else {
          for (const k of Object.keys(arg).slice(0, 20)) {
            const v = arg[k];
            if (v && typeof v === 'object' && scoreCandidate(v, selfPos) > 80) {
              player = v; playerSource = label + '.' + k; applyCurrent(); break;
            }
          }
        }
      } catch {}
    }

    try {
      if (typeof window.runOwnPhysics === 'function' && !window.runOwnPhysics.__pbt_wrapped) {
        const orig = window.runOwnPhysics;
        const wrapped = function () {
          inspectArg(this, 'runOwnPhysics.this');
          for (let i = 0; i < arguments.length; i++) inspectArg(arguments[i], 'runOwnPhysics.arg' + i);
          return orig.apply(this, arguments);
        };
        wrapped.__pbt_wrapped = true;
        window.runOwnPhysics = wrapped;
      }
    } catch {}

    for (const rootName of ['Physics', 'Engine']) {
      try {
        const root = window[rootName];
        if (!root || typeof root !== 'object') continue;
        for (const k of Object.keys(root)) {
          let fn;
          try { fn = root[k]; } catch { continue; }
          if (typeof fn === 'function' && !fn.__pbt_wrapped) {
            const orig = fn;
            const wrapped = function () {
              inspectArg(this, rootName + '.' + k + '.this');
              for (let i = 0; i < arguments.length; i++) inspectArg(arguments[i], rootName + '.' + k + '.arg' + i);
              return orig.apply(this, arguments);
            };
            wrapped.__pbt_wrapped = true;
            try { root[k] = wrapped; } catch {}
          }
        }
      } catch {}
    }
  }

  function applyDirect(v) {
    if (!player) return false;
    const props = ['speed', 'moveSpeed', 'walkSpeed', 'runSpeed', 'maxSpeed', 'velMax', 'moveSpeedWalk', 'walkSpeedCurrent'];
    for (const prop of props) {
      if (typeof player[prop] === 'number') {
        if (origSpeed === null) { origSpeed = player[prop]; directSpeedProp = prop; }
        player[prop] = origSpeed * v;
        return true;
      }
    }
    return false;
  }

  function afterFrame() {
    if (!player) {
      tryFindPlayer();
      if (!player) return;
    }
    const pos = posOf(player);
    if (!pos) return;

    const curX = pos.x;
    const curZ = typeof pos.z === 'number' ? pos.z : 0;
    if (!lastPos) { lastPos = { x: curX, z: curZ }; return; }

    const dx = curX - lastPos.x;
    const dz = curZ - lastPos.z;
    lastPos.x = curX; lastPos.z = curZ;

    if (mult === 1) return;
    if (!isFinite(dx) || !isFinite(dz)) return;
    if (Math.abs(dx) > 10 || Math.abs(dz) > 10) return;

    // Horizontal only — Y / gravity untouched
    pos.x += dx * (mult - 1);
    if (typeof pos.z === 'number') pos.z += dz * (mult - 1);
  }

  function applyCurrent() {
    if (!player) return;
    if (applyDirect(mult)) return;
  }

  function apply(v) {
    mult = parseFloat(v) || DEFAULT;
    if (!player) tryFindPlayer();
    applyCurrent();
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
      return origRaf(function (t) {
        const r = cb(t); afterFrame(); return r;
      });
    };
  }

  wrapPhysicsHooks();
  tryFindPlayer();
  applyCurrent();
  const findTimer = setInterval(() => {
    if (!player) { tryFindPlayer(); if (player) applyCurrent(); }
  }, 500);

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