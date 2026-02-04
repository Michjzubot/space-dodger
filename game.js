(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const elScore = document.getElementById('score');
  const elBest = document.getElementById('best');
  const elLives = document.getElementById('lives');
  const elStatus = document.getElementById('status');
  const btnRestart = document.getElementById('btnRestart');
  const btnMute = document.getElementById('btnMute');

  const W = canvas.width;
  const H = canvas.height;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const storageKey = 'space_dodger_best_v1';
  let best = Number(localStorage.getItem(storageKey) || 0);
  elBest.textContent = String(best);

  // Simple sfx (optional)
  let muted = false;
  const audioCtx = (() => {
    try { return new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  })();
  function beep(freq = 440, dur = 0.04, type = 'sine', vol = 0.05) {
    if (muted || !audioCtx) return;
    const t0 = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t0);
    o.stop(t0 + dur);
  }

  const state = {
    running: false,
    gameOver: false,
    t: 0,
    lastTs: 0,
    score: 0,
    lives: 3,
    shake: 0,

    player: {
      x: W / 2,
      y: H - 90,
      vx: 0,
      speed: 380,
      r: 16,
      cooldown: 0,
    },

    bullets: [],
    rocks: [],
    sparks: [],

    spawn: {
      rockTimer: 0,
      rockEvery: 0.72,
      difficulty: 0,
    }
  };

  function reset() {
    state.running = false;
    state.gameOver = false;
    state.t = 0;
    state.lastTs = 0;
    state.score = 0;
    state.lives = 3;
    state.shake = 0;

    state.player.x = W / 2;
    state.player.y = H - 90;
    state.player.vx = 0;
    state.player.cooldown = 0;

    state.bullets.length = 0;
    state.rocks.length = 0;
    state.sparks.length = 0;

    state.spawn.rockTimer = 0;
    state.spawn.rockEvery = 0.72;
    state.spawn.difficulty = 0;

    elScore.textContent = '0';
    elLives.textContent = String(state.lives);
    elStatus.innerHTML = 'Press <b>Space</b> to start. Move with <b>← →</b> (or A/D). Shoot with <b>↑</b> (or W).';

    draw(0);
  }

  function start() {
    if (state.running) return;
    state.running = true;
    state.gameOver = false;
    elStatus.textContent = 'Dodge the rocks. Shoot to clear a path.';
    requestAnimationFrame(loop);
  }

  function end() {
    state.running = false;
    state.gameOver = true;
    best = Math.max(best, Math.floor(state.score));
    localStorage.setItem(storageKey, String(best));
    elBest.textContent = String(best);
    elStatus.innerHTML = `Game over. Score: <b>${Math.floor(state.score)}</b>. Press <b>Space</b> or Restart.`;
    beep(110, 0.10, 'sawtooth', 0.07);
    beep(70, 0.12, 'square', 0.05);
    draw(0);
  }

  function addSparks(x, y, n = 10, baseHue = 190) {
    for (let i = 0; i < n; i++) {
      state.sparks.push({
        x, y,
        vx: rand(-140, 140),
        vy: rand(-220, 60),
        life: rand(0.25, 0.55),
        t: 0,
        r: rand(1.5, 3.5),
        hue: baseHue + rand(-15, 15)
      });
    }
  }

  function spawnRock() {
    const size = rand(18, 52);
    const x = rand(size, W - size);
    const y = -size - 10;

    const fall = rand(180, 300) + state.spawn.difficulty * 28;
    const drift = rand(-60, 60);

    state.rocks.push({
      x, y,
      vx: drift,
      vy: fall,
      r: size,
      spin: rand(-2.2, 2.2),
      a: rand(0, Math.PI * 2),
      hp: Math.ceil(size / 16),
    });
  }

  function fire() {
    if (!state.running || state.gameOver) return;
    if (state.player.cooldown > 0) return;
    state.player.cooldown = 0.16;

    state.bullets.push({
      x: state.player.x,
      y: state.player.y - 18,
      vx: 0,
      vy: -720,
      r: 4,
      life: 1.4,
      t: 0,
    });

    addSparks(state.player.x, state.player.y - 18, 6, 180);
    beep(880, 0.03, 'triangle', 0.04);
  }

  // Input
  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (['ArrowLeft','ArrowRight','ArrowUp',' ','a','d','w','A','D','W'].includes(k)) e.preventDefault();

    keys.add(k);

    if (k === ' ' || k === 'Spacebar') {
      if (state.gameOver) reset();
      start();
    }
    if (k === 'ArrowUp' || k === 'w' || k === 'W') fire();
  }, { passive: false });

  window.addEventListener('keyup', (e) => keys.delete(e.key));

  // Touch: drag to move, tap to shoot
  let touchActive = false;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    touchActive = true;
    if (!state.running) start();
    // tap to shoot
    fire();
    moveFromPointer(e);
  });
  canvas.addEventListener('pointermove', (e) => { if (touchActive) moveFromPointer(e); });
  canvas.addEventListener('pointerup', () => { touchActive = false; });
  function moveFromPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (W / rect.width);
    state.player.x = clamp(px, 16, W - 16);
  }

  btnRestart.addEventListener('click', () => { reset(); start(); });
  btnMute.addEventListener('click', () => {
    muted = !muted;
    btnMute.textContent = muted ? 'Unmute' : 'Mute';
    if (!muted) beep(660, 0.03, 'sine', 0.03);
  });

  // Game loop
  function loop(ts) {
    if (!state.running) return;

    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.033, (ts - state.lastTs) / 1000);
    state.lastTs = ts;
    state.t += dt;

    update(dt);
    draw(dt);

    if (state.running) requestAnimationFrame(loop);
  }

  function update(dt) {
    // Difficulty ramps: spawn faster and rocks fall quicker
    state.spawn.difficulty = Math.min(18, state.t / 6);
    state.spawn.rockEvery = clamp(0.78 - state.spawn.difficulty * 0.02, 0.22, 0.78);

    // Player movement
    let dir = 0;
    if (keys.has('ArrowLeft') || keys.has('a') || keys.has('A')) dir -= 1;
    if (keys.has('ArrowRight') || keys.has('d') || keys.has('D')) dir += 1;

    state.player.vx = dir * state.player.speed;
    state.player.x = clamp(state.player.x + state.player.vx * dt, 16, W - 16);

    state.player.cooldown = Math.max(0, state.player.cooldown - dt);

    // Spawn rocks
    state.spawn.rockTimer -= dt;
    if (state.spawn.rockTimer <= 0) {
      spawnRock();
      state.spawn.rockTimer = state.spawn.rockEvery;
    }

    // Update bullets
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.t += dt;
      if (b.t > b.life || b.y < -40) state.bullets.splice(i, 1);
    }

    // Update sparks
    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const s = state.sparks[i];
      s.vy += 520 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.t += dt;
      if (s.t > s.life) state.sparks.splice(i, 1);
    }

    // Update rocks
    for (let i = state.rocks.length - 1; i >= 0; i--) {
      const r = state.rocks[i];
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.a += r.spin * dt;

      // bounce on walls
      if (r.x < r.r && r.vx < 0) r.vx *= -1;
      if (r.x > W - r.r && r.vx > 0) r.vx *= -1;

      // If passed bottom: lose life
      if (r.y - r.r > H + 20) {
        state.rocks.splice(i, 1);
        damage();
        continue;
      }

      // Bullet collisions
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        const dx = b.x - r.x;
        const dy = b.y - r.y;
        const rr = b.r + r.r;
        if (dx*dx + dy*dy <= rr*rr) {
          state.bullets.splice(j, 1);
          r.hp -= 1;
          addSparks(b.x, b.y, 10, 190);
          beep(520 + rand(-60,60), 0.025, 'square', 0.03);
          state.score += 6;
          if (r.hp <= 0) {
            addSparks(r.x, r.y, 22, 200);
            state.score += Math.round(r.r);
            state.rocks.splice(i, 1);
          }
          break;
        }
      }

      // Player collision
      const dxp = state.player.x - r.x;
      const dyp = state.player.y - r.y;
      const rrp = state.player.r + r.r * 0.86;
      if (dxp*dxp + dyp*dyp <= rrp*rrp) {
        // explode rock
        addSparks(r.x, r.y, 26, 340);
        state.rocks.splice(i, 1);
        damage();
      }
    }

    // Score: time survived
    state.score += 8 * dt;
    elScore.textContent = String(Math.floor(state.score));
  }

  function damage() {
    state.shake = 0.25;
    state.lives -= 1;
    elLives.textContent = String(state.lives);
    beep(160, 0.06, 'sawtooth', 0.06);

    if (state.lives <= 0) {
      end();
    }
  }

  function draw() {
    // camera shake
    const shake = state.shake;
    if (shake > 0) state.shake = Math.max(0, shake - 0.02);
    const sx = shake > 0 ? rand(-8, 8) * shake : 0;
    const sy = shake > 0 ? rand(-10, 10) * shake : 0;

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(sx, sy);

    // background stars
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, W, H);

    // simple parallax starfield based on time
    drawStars(42, 0.18, '#9fb3ff');
    drawStars(24, 0.35, '#7cf7ff');

    // player
    drawShip(state.player.x, state.player.y, state.t);

    // bullets
    for (const b of state.bullets) {
      ctx.beginPath();
      ctx.fillStyle = '#7cf7ff';
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // rocks
    for (const r of state.rocks) {
      drawRock(r);
    }

    // sparks
    for (const s of state.sparks) {
      const a = 1 - (s.t / s.life);
      ctx.fillStyle = `hsla(${s.hue} 90% 70% / ${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // vignette
    const g = ctx.createRadialGradient(W/2, H*0.2, 60, W/2, H/2, H*0.85);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.restore();

    // overlay text when not running
    if (!state.running && !state.gameOver) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '700 34px ui-sans-serif, system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('SPACE DODGER', W/2, H/2 - 12);
      ctx.font = '500 14px ui-sans-serif, system-ui';
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.fillText('Press Space · Move ← → · Shoot ↑', W/2, H/2 + 20);
      ctx.restore();
    }
  }

  function drawStars(n, speed, color) {
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const seed = i * 999.91;
      const x = (Math.sin(seed) * 0.5 + 0.5) * W;
      const y0 = (Math.cos(seed * 1.7) * 0.5 + 0.5) * H;
      const y = (y0 + (state.t * 220 * speed)) % (H + 8) - 4;
      const r = (Math.sin(seed * 3.1) * 0.5 + 0.5) * 1.7 + 0.3;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawShip(x, y, t) {
    const bob = Math.sin(t * 6) * 1.5;
    ctx.save();
    ctx.translate(x, y + bob);

    // glow
    const glow = ctx.createRadialGradient(0, 10, 4, 0, 10, 42);
    glow.addColorStop(0, 'rgba(124,247,255,0.24)');
    glow.addColorStop(1, 'rgba(124,247,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 18, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // ship body
    ctx.fillStyle = 'rgba(220,230,255,0.92)';
    ctx.strokeStyle = 'rgba(124,247,255,0.55)';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(16, 16);
    ctx.lineTo(0, 10);
    ctx.lineTo(-16, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // cockpit
    ctx.fillStyle = 'rgba(124,247,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(0, -2, 5.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // engine flame
    const flame = 8 + Math.sin(t * 18) * 3;
    ctx.fillStyle = 'rgba(255,90,122,0.75)';
    ctx.beginPath();
    ctx.moveTo(-6, 16);
    ctx.quadraticCurveTo(0, 16 + flame, 6, 16);
    ctx.quadraticCurveTo(0, 20, -6, 16);
    ctx.fill();

    ctx.restore();
  }

  function drawRock(r) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.a);

    // rocky shape
    ctx.fillStyle = 'rgba(195,205,255,0.18)';
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;

    ctx.beginPath();
    const k = 10;
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2;
      const wobble = 0.78 + 0.26 * Math.sin(a * 3 + r.r);
      const rad = r.r * wobble * (0.92 + 0.12 * Math.sin(a * 5));
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // cracks
    ctx.strokeStyle = 'rgba(124,247,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-r.r * 0.4, -r.r * 0.1);
    ctx.lineTo(r.r * 0.25, r.r * 0.15);
    ctx.lineTo(r.r * 0.05, r.r * 0.45);
    ctx.stroke();

    // hp dots
    for (let i = 0; i < r.hp; i++) {
      ctx.fillStyle = 'rgba(124,247,255,0.42)';
      ctx.beginPath();
      ctx.arc(-r.r*0.4 + i*10, -r.r*0.55, 2.2, 0, Math.PI*2);
      ctx.fill();
    }

    ctx.restore();
  }

  reset();
})();
