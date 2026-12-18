class StarCatcherController extends ControllerInstance {
  settings = {
    defaultSize: 'dashboard',
    sizeOptions: []
  };

  ui = {
    "best": "Best",
    "lives_remaining": "Lives remaining",
    "sound_off": "Turn sound off",
    "sound_on": "Turn sound on",
    "intro": "Drag or move the basket to catch falling golden stars. Use touch, mouse or arrow keys. You have three lives!",
    "play": "Play",
    "night_complete": "Night Complete",
    "round_summary": "Score: {score}. Best: {best}.",
    "play_again": "Play Again"
  };

  async _loadTranslations() {
    if (typeof this.translate !== 'function') return;
    const entries = await Promise.all(Object.entries(this.ui).map(([key, fallback]) =>
      new Promise(resolve => this.translate(key, {scope: 'widget', fallback}).subscribe({
        next: value => resolve([key, typeof value === 'string' && value.trim() ? value : fallback]),
        error: () => resolve([key, fallback]), complete: () => resolve([key, fallback])
      }))));
    if (!this._disposed) this.ui = Object.fromEntries(entries);
  }

  async onCreate() {
    this._disposed = false;
    await this._loadTranslations();
    if (this._disposed) return;
    this._disposed = false;
    this._rafId = null;
    this._lastTime = 0;
    this._time = 0;
    this._width = 0;
    this._height = 0;
    this._dpr = 1;

    this._stage = this.field('stage').get();
    this._canvas = this.field('canvas').get();
    this._ctx = this._canvas ? this._canvas.getContext('2d') : null;
    this._scoreEl = this.field('score').get();
    this._bestEl = this.field('best').get();
    this._livesEl = this.field('lives').get();
    this._soundBtn = this.field('soundBtn').get();
    this._overlay = this.field('overlay').get();
    this._overlayTitle = this.field('overlayTitle').get();
    this._overlaySubtitle = this.field('overlaySubtitle').get();
    this._startBtn = this.field('startBtn').get();
    this.field('bestLabel').get().textContent = this.ui.best;
    this._overlaySubtitle.textContent = this.ui.intro;
    this._startBtn.textContent = this.ui.play;

    this._state = 'ready';
    this._score = 0;
    this._maxLives = 3;
    this._lives = this._maxLives;
    this._best = this._loadBest();
    this._soundEnabled = true;
    this._audioCtx = null;

    this._spawnTimer = 0;
    this._missFlash = 0;
    this._catchGlow = 0;

    this._basket = {
      x: 160,
      targetX: 160,
      vx: 0,
      w: 72,
      h: 38,
      y: 260,
      tilt: 0,
      bounce: 0
    };

    this._keys = { left: false, right: false };
    this._activePointerId = null;

    this._bgStars = [];
    this._mountains = [];
    this._pines = [];
    this._fireflies = [];
    this._stars = [];
    this._particles = [];
    this._popups = [];

    this._onResize = () => this._resize();
    this._onStartClick = () => this._startGame();
    this._onSoundClick = () => this._toggleSound();
    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onPointerMove = (e) => this._handlePointerMove(e);
    this._onPointerUp = (e) => this._handlePointerUp(e);
    this._onKeyDown = (e) => this._handleKeyDown(e);
    this._onKeyUp = (e) => this._handleKeyUp(e);

    if (this._startBtn) this._startBtn.addEventListener('click', this._onStartClick);
    if (this._soundBtn) this._soundBtn.addEventListener('click', this._onSoundClick);
    if (this._canvas) {
      this._canvas.addEventListener('pointerdown', this._onPointerDown);
      this._canvas.addEventListener('pointermove', this._onPointerMove);
      this._canvas.addEventListener('pointerup', this._onPointerUp);
      this._canvas.addEventListener('pointercancel', this._onPointerUp);
    }
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('resize', this._onResize);

    if (typeof ResizeObserver !== 'undefined' && this._stage) {
      this._resizeObserver = new ResizeObserver(() => this._resize());
      this._resizeObserver.observe(this._stage);
    }

    this._renderHud();
    this._renderSoundIcon();
    this._resize();
    this._lastTime = performance.now();
    this._loop(this._lastTime);
  }

  onDispose() {
    this.setGameActive?.(false);
    this._disposed = true;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this._startBtn) this._startBtn.removeEventListener('click', this._onStartClick);
    if (this._soundBtn) this._soundBtn.removeEventListener('click', this._onSoundClick);
    if (this._canvas) {
      this._canvas.removeEventListener('pointerdown', this._onPointerDown);
      this._canvas.removeEventListener('pointermove', this._onPointerMove);
      this._canvas.removeEventListener('pointerup', this._onPointerUp);
      this._canvas.removeEventListener('pointercancel', this._onPointerUp);
    }
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('resize', this._onResize);
    if (this._audioCtx && typeof this._audioCtx.close === 'function') {
      try {
        this._audioCtx.close().catch(() => {});
      } catch (_) {}
      this._audioCtx = null;
    }
  }

  _loadBest() {
    try {
      const raw = localStorage.getItem('hg_star_catcher_best');
      const num = parseInt(raw, 10);
      return Number.isFinite(num) && num > 0 ? num : 0;
    } catch (_) {
      return 0;
    }
  }

  _saveBest(val) {
    try {
      localStorage.setItem('hg_star_catcher_best', String(val));
    } catch (_) {}
  }

  _resize() {
    if (!this._stage || !this._canvas) return;
    const rect = this._stage.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (w < 10 || h < 10) return;

    const prevW = this._width || w;
    this._dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._width = w;
    this._height = h;

    this._canvas.width = Math.floor(w * this._dpr);
    this._canvas.height = Math.floor(h * this._dpr);

    const ratio = prevW > 0 ? this._basket.x / prevW : 0.5;
    this._basket.w = Math.max(58, Math.min(84, w * 0.175));
    this._basket.h = this._basket.w * 0.52;
    // Leave room for a finger below the basket. The canvas remains touchable here.
    const fingerGap = 56;
    this._basket.y = h - this._basket.h * 0.56 - fingerGap;
    this._basket.x = this._clampBasketX(ratio * w);
    this._basket.targetX = this._basket.x;

    for (let i = 0; i < this._stars.length; i++) {
      this._stars[i].x = Math.max(18, Math.min(w - 18, this._stars[i].x));
    }

    this._buildScenery();
  }

  _clampBasketX(x) {
    const half = this._basket.w * 0.52;
    return Math.max(half, Math.min(this._width - half, x));
  }

  _buildScenery() {
    const w = this._width;
    const h = this._height;
    if (!w || !h) return;

    const starCount = Math.max(48, Math.min(95, Math.floor((w * h) / 2100)));
    this._bgStars = [];
    for (let i = 0; i < starCount; i++) {
      const palette = ['#ffffff', '#dbeafe', '#fef3c7', '#e0e7ff'];
      this._bgStars.push({
        x: Math.random() * w,
        y: Math.random() * h * 0.68,
        r: 0.55 + Math.random() * 1.35,
        phase: Math.random() * Math.PI * 2,
        speed: 1.1 + Math.random() * 2.2,
        color: palette[i % palette.length]
      });
    }

    const makeRidge = (baseY, amp, freq1, freq2, phase1, phase2, steps) => {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = t * w;
        const n =
          Math.sin(t * Math.PI * freq1 + phase1) * 0.55 +
          Math.sin(t * Math.PI * freq2 + phase2) * 0.3 +
          Math.cos(t * Math.PI * (freq1 + freq2) * 0.7 + phase1 * 1.4) * 0.15;
        const peakBias = Math.abs(Math.sin(t * Math.PI * (freq1 * 0.5) + phase2)) * 0.35;
        const y = baseY - (n * 0.5 + 0.5 + peakBias * 0.45) * amp;
        pts.push({ x, y });
      }
      return pts;
    };

    this._mountains = [
      {
        pts: makeRidge(h * 0.77, h * 0.24, 2.3, 5.1, 0.6, 1.4, 34),
        topColor: '#1a2c57',
        bottomColor: '#0e1936',
        rimColor: 'rgba(173, 206, 255, 0.22)'
      },
      {
        pts: makeRidge(h * 0.85, h * 0.19, 2.9, 6.4, 2.1, 0.4, 38),
        topColor: '#122042',
        bottomColor: '#091229',
        rimColor: 'rgba(196, 220, 255, 0.16)'
      },
      {
        pts: makeRidge(h * 0.93, h * 0.11, 2.1, 4.7, 3.8, 2.2, 34),
        topColor: '#0a142c',
        bottomColor: '#050a18',
        rimColor: 'rgba(130, 165, 225, 0.08)'
      }
    ];

    this._pines = [];
    const frontPts = this._mountains[2].pts;
    const pineCount = Math.max(14, Math.floor(w / 24));
    for (let i = 0; i < pineCount; i++) {
      const t = (i + 0.2 + Math.random() * 0.6) / pineCount;
      const idx = Math.min(frontPts.length - 1, Math.floor(t * (frontPts.length - 1)));
      const pt = frontPts[idx];
      this._pines.push({
        x: t * w,
        y: pt.y + 4,
        h: 11 + Math.random() * 14,
        w: 5 + Math.random() * 5
      });
    }

    const ffCount = Math.max(14, Math.min(26, Math.floor(w / 22)));
    this._fireflies = [];
    for (let i = 0; i < ffCount; i++) {
      this._fireflies.push({
        x: Math.random() * w,
        y: h * (0.56 + Math.random() * 0.39),
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.5) * 9,
        phase: Math.random() * Math.PI * 2,
        pulseSpeed: 1.6 + Math.random() * 2.1,
        r: 1.5 + Math.random() * 1.4
      });
    }
  }

  _startGame() {
    this._unlockAudio();
    this._state = 'playing';
    this.setGameActive?.(true);
    this._score = 0;
    this._lives = this._maxLives;
    this._stars = [];
    this._particles = [];
    this._popups = [];
    this._spawnTimer = 0.28;
    this._missFlash = 0;
    this._catchGlow = 0;
    this._basket.x = this._width * 0.5;
    this._basket.targetX = this._basket.x;
    this._basket.vx = 0;
    this._basket.tilt = 0;
    this._basket.bounce = 0;
    if (this._overlay) this._overlay.classList.add('is-hidden');
    this._renderHud();
    this._playTone(523.25, 0.09, 'sine', 0.08);
  }

  _endGame() {
    this._state = 'gameover';
    this.setGameActive?.(false);
    if (this._score > this._best) {
      this._best = this._score;
      this._saveBest(this._best);
    }
    this._renderHud();
    if (this._overlayTitle) this._overlayTitle.textContent = this.ui.night_complete;
    if (this._overlaySubtitle) {
      this._overlaySubtitle.textContent =
        this.ui.round_summary.replace(/\{(score|best)\}/g, (_, key) => String(key === 'score' ? this._score : this._best));
    }
    if (this._startBtn) this._startBtn.textContent = this.ui.play_again;
    if (this._overlay) this._overlay.classList.remove('is-hidden');
    this._playTone(293.66, 0.22, 'triangle', 0.09, 196);
  }

  _toggleSound() {
    this._soundEnabled = !this._soundEnabled;
    this._renderSoundIcon();
    if (this._soundEnabled) {
      this._unlockAudio();
      this._playTone(660, 0.08, 'sine', 0.07);
    }
  }

  _unlockAudio() {
    if (!this._soundEnabled) return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    try {
      if (!this._audioCtx) this._audioCtx = new AudioCtor();
      if (this._audioCtx.state === 'suspended') this._audioCtx.resume().catch(() => {});
    } catch (_) {}
  }

  _playTone(freq, duration, type, gainVal, endFreq) {
    if (!this._soundEnabled || !this._audioCtx) return;
    try {
      const now = this._audioCtx.currentTime;
      const osc = this._audioCtx.createOscillator();
      const gain = this._audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      gain.gain.setValueAtTime(gainVal || 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(gain);
      gain.connect(this._audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch (_) {}
  }

  _renderHud() {
    if (this._scoreEl) this._scoreEl.textContent = String(this._score);
    if (this._bestEl) this._bestEl.textContent = String(this._best);
    if (this._livesEl) {
      let html = '';
      for (let i = 0; i < this._maxLives; i++) {
        const active = i < this._lives;
        html += '<svg class="sc-heart' + (active ? '' : ' is-lost') + '" viewBox="0 0 24 24" aria-hidden="true">' +
          '<path fill="' + (active ? '#fb7185' : '#94a3b8') + '" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
      }
      this._livesEl.innerHTML = html;
      this._livesEl.setAttribute('aria-label', this.ui.lives_remaining + ': ' + this._lives);
    }
  }

  _renderSoundIcon() {
    if (!this._soundBtn) return;
    const label = this._soundEnabled ? this.ui.sound_off : this.ui.sound_on;
    this._soundBtn.setAttribute('aria-label', label);
    this._soundBtn.setAttribute('title', label);
    this._soundBtn.setAttribute('aria-pressed', String(this._soundEnabled));
    this._soundBtn.innerHTML = this._soundEnabled
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.8a9 9 0 0 1 0 12.4"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';
  }

  _getPointerX(e) {
    if (!this._canvas) return this._basket.x;
    const rect = this._canvas.getBoundingClientRect();
    return e.clientX - rect.left;
  }

  _handlePointerDown(e) {
    if (this._state !== 'playing') return;
    this._activePointerId = e.pointerId;
    if (this._canvas && typeof this._canvas.setPointerCapture === 'function') {
      try {
        this._canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
    this._basket.targetX = this._clampBasketX(this._getPointerX(e));
  }

  _handlePointerMove(e) {
    if (this._state !== 'playing') return;
    if (e.pointerType === 'mouse' || this._activePointerId === e.pointerId) {
      this._basket.targetX = this._clampBasketX(this._getPointerX(e));
    }
  }

  _handlePointerUp(e) {
    if (this._activePointerId === e.pointerId) {
      this._activePointerId = null;
    }
  }

  _handleKeyDown(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      this._keys.left = true;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      this._keys.right = true;
    } else if ((e.key === ' ' || e.key === 'Enter') && this._state !== 'playing') {
      if (this._stage && document.activeElement && this._stage.contains(document.activeElement)) {
        return;
      }
    }
  }

  _handleKeyUp(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      this._keys.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      this._keys.right = false;
    }
  }

  _spawnStar() {
    const w = this._width;
    const h = this._height;
    const margin = Math.max(24, this._basket.w * 0.45);
    const difficulty = Math.min(1, this._score / 45);
    const isBonus = this._score >= 3 && Math.random() < 0.14;
    const r = isBonus ? 11.5 : 10 + Math.random() * 4;
    const baseSpeed = h * (0.29 + difficulty * 0.29);
    const speed = baseSpeed * (isBonus ? 1.24 : 0.88 + Math.random() * 0.28);

    this._stars.push({
      x: margin + Math.random() * Math.max(10, w - margin * 2),
      y: -r - 8,
      r: r,
      vy: speed,
      vx: (Math.random() - 0.5) * (isBonus ? 26 : 16),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 3.6,
      points: isBonus ? 3 : 1,
      isBonus: isBonus,
      trail: []
    });
  }

  _spawnSparkles(x, y, count, color, upward) {
    for (let i = 0; i < count; i++) {
      const angle = upward
        ? -Math.PI * (0.15 + Math.random() * 0.7)
        : Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 115;
      this._particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 1.4 + Math.random() * 2.4,
        life: 0.42 + Math.random() * 0.38,
        maxLife: 0.8,
        color: color
      });
    }
  }

  _loop(now) {
    if (this._disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;
    this._time += dt;

    this._update(dt);
    this._render();

    this._rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  _update(dt) {
    const w = this._width;
    const h = this._height;
    if (!w || !h) return;

    for (let i = 0; i < this._fireflies.length; i++) {
      const f = this._fireflies[i];
      f.vx += (Math.random() - 0.5) * 26 * dt;
      f.vy += (Math.random() - 0.5) * 18 * dt;
      f.vx = Math.max(-22, Math.min(22, f.vx));
      f.vy = Math.max(-13, Math.min(13, f.vy));
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.x < -10) f.x = w + 10;
      if (f.x > w + 10) f.x = -10;
      if (f.y < h * 0.5) f.vy += 12 * dt;
      if (f.y > h * 0.96) f.vy -= 14 * dt;
    }

    if (this._missFlash > 0) this._missFlash = Math.max(0, this._missFlash - dt * 2.2);
    if (this._catchGlow > 0) this._catchGlow = Math.max(0, this._catchGlow - dt * 2.6);
    if (this._basket.bounce > 0) this._basket.bounce = Math.max(0, this._basket.bounce - dt * 4.5);

    if (this._state === 'playing') {
      const keySpeed = Math.max(290, w * 0.82);
      if (this._keys.left) this._basket.targetX = this._clampBasketX(this._basket.targetX - keySpeed * dt);
      if (this._keys.right) this._basket.targetX = this._clampBasketX(this._basket.targetX + keySpeed * dt);

      const prevX = this._basket.x;
      const lerp = 1 - Math.exp(-20 * dt);
      this._basket.x = this._clampBasketX(this._basket.x + (this._basket.targetX - this._basket.x) * lerp);
      this._basket.vx = (this._basket.x - prevX) / dt;
      const desiredTilt = Math.max(-0.18, Math.min(0.18, this._basket.vx * 0.00045));
      this._basket.tilt += (desiredTilt - this._basket.tilt) * (1 - Math.exp(-14 * dt));

      this._spawnTimer -= dt;
      if (this._spawnTimer <= 0) {
        this._spawnStar();
        const difficulty = Math.min(1, this._score / 45);
        this._spawnTimer = 1.18 - difficulty * 0.62 + (Math.random() - 0.5) * 0.22;
      }

      const basketTop = this._basket.y - this._basket.h * 0.44;
      const catchHalfW = this._basket.w * 0.52;

      for (let i = this._stars.length - 1; i >= 0; i--) {
        const s = this._stars[i];
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 7) s.trail.shift();

        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vrot * dt;

        if (s.x < s.r + 8) {
          s.x = s.r + 8;
          s.vx = Math.abs(s.vx);
        } else if (s.x > w - s.r - 8) {
          s.x = w - s.r - 8;
          s.vx = -Math.abs(s.vx);
        }

        const caught =
          s.y + s.r * 0.55 >= basketTop &&
          s.y - s.r * 0.4 <= basketTop + this._basket.h * 0.55 &&
          Math.abs(s.x - this._basket.x) <= catchHalfW + s.r * 0.45;

        if (caught) {
          this._score += s.points;
          if (this._score > this._best) {
            this._best = this._score;
            this._saveBest(this._best);
          }
          this._basket.bounce = 1;
          this._catchGlow = 1;
          this._spawnSparkles(s.x, basketTop, s.isBonus ? 18 : 11, s.isBonus ? '#fff3a1' : '#ffd84d', true);
          this._popups.push({
            x: s.x,
            y: basketTop - 8,
            text: '+' + s.points,
            life: 0.78,
            maxLife: 0.78,
            color: s.isBonus ? '#fef08a' : '#fff8d6'
          });
          this._stars.splice(i, 1);
          this._renderHud();
          if (s.isBonus) {
            this._playTone(698.46, 0.14, 'sine', 0.09, 1046.5);
          } else {
            this._playTone(587.33 + Math.min(280, this._score * 7), 0.11, 'sine', 0.08, 880);
          }
          continue;
        }

        if (s.y - s.r > h) {
          this._stars.splice(i, 1);
          this._lives = Math.max(0, this._lives - 1);
          this._missFlash = 1;
          this._spawnSparkles(s.x, h - 6, 9, '#fb7185', true);
          this._renderHud();
          this._playTone(220, 0.16, 'triangle', 0.09, 130);
          if (this._lives <= 0) {
            this._endGame();
            break;
          }
        }
      }
    } else {
      this._basket.tilt *= 0.9;
    }

    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this._particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 170 * dt;
    }

    for (let i = this._popups.length - 1; i >= 0; i--) {
      const pop = this._popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this._popups.splice(i, 1);
        continue;
      }
      pop.y -= 36 * dt;
    }
  }

  _render() {
    const ctx = this._ctx;
    const w = this._width;
    const h = this._height;
    if (!ctx || !w || !h) return;

    ctx.save();
    ctx.scale(this._dpr, this._dpr);

    this._drawSky(ctx, w, h);
    this._drawMoon(ctx, w, h);
    this._drawMountains(ctx, w, h);
    this._drawFireflies(ctx);
    this._drawFallingStars(ctx);
    this._drawBasket(ctx);
    this._drawParticles(ctx);
    this._drawPopups(ctx);

    if (this._missFlash > 0) {
      const grad = ctx.createLinearGradient(0, h - 52, 0, h);
      grad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      grad.addColorStop(1, 'rgba(244, 63, 94, ' + (this._missFlash * 0.42).toFixed(3) + ')');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h - 52, w, 52);
    }

    ctx.restore();
  }

  _drawSky(ctx, w, h) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#050817');
    sky.addColorStop(0.38, '#0f1b3d');
    sky.addColorStop(0.72, '#1d3262');
    sky.addColorStop(1, '#263d6e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const nebula = ctx.createRadialGradient(w * 0.34, h * 0.28, 10, w * 0.34, h * 0.28, w * 0.55);
    nebula.addColorStop(0, 'rgba(99, 132, 214, 0.14)');
    nebula.addColorStop(0.55, 'rgba(56, 86, 168, 0.06)');
    nebula.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < this._bgStars.length; i++) {
      const st = this._bgStars[i];
      const alpha = 0.25 + 0.72 * (0.5 + 0.5 * Math.sin(this._time * st.speed + st.phase));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = st.color;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawMoon(ctx, w, h) {
    const mx = w * 0.79;
    const my = Math.max(54, h * 0.22);
    const mr = Math.max(19, Math.min(31, Math.min(w, h) * 0.088));

    const outerHalo = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4.4);
    outerHalo.addColorStop(0, 'rgba(255, 249, 214, 0.34)');
    outerHalo.addColorStop(0.35, 'rgba(210, 228, 255, 0.14)');
    outerHalo.addColorStop(1, 'rgba(180, 210, 255, 0)');
    ctx.fillStyle = outerHalo;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 4.4, 0, Math.PI * 2);
    ctx.fill();

    const moonGrad = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.15, mx, my, mr);
    moonGrad.addColorStop(0, '#fffef4');
    moonGrad.addColorStop(0.65, '#f8efc9');
    moonGrad.addColorStop(1, '#dfd2a3');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(176, 162, 122, 0.22)';
    const craters = [
      { dx: -0.26, dy: -0.18, r: 0.22 },
      { dx: 0.28, dy: 0.12, r: 0.26 },
      { dx: -0.05, dy: 0.36, r: 0.17 },
      { dx: 0.22, dy: -0.34, r: 0.13 }
    ];
    for (let i = 0; i < craters.length; i++) {
      const c = craters[i];
      ctx.beginPath();
      ctx.arc(mx + c.dx * mr, my + c.dy * mr, c.r * mr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawMountains(ctx, w, h) {
    for (let m = 0; m < this._mountains.length; m++) {
      const layer = this._mountains[m];
      const pts = layer.pts;
      if (!pts.length) continue;

      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, h * 0.45, 0, h);
      grad.addColorStop(0, layer.topColor);
      grad.addColorStop(1, layer.bottomColor);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.strokeStyle = layer.rimColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.fillStyle = '#070e1f';
    for (let i = 0; i < this._pines.length; i++) {
      const p = this._pines[i];
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.h);
      ctx.lineTo(p.x - p.w, p.y + 4);
      ctx.lineTo(p.x + p.w, p.y + 4);
      ctx.closePath();
      ctx.fill();
    }

    const groundGrad = ctx.createLinearGradient(0, h - 24, 0, h);
    groundGrad.addColorStop(0, 'rgba(6, 12, 26, 0.2)');
    groundGrad.addColorStop(1, '#040814');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, h - 24, w, 24);
  }

  _drawFireflies(ctx) {
    for (let i = 0; i < this._fireflies.length; i++) {
      const f = this._fireflies[i];
      const pulse = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(this._time * f.pulseSpeed + f.phase));
      const glowR = f.r * (4.2 + pulse * 2.5);
      const grad = ctx.createRadialGradient(f.x, f.y, 0.2, f.x, f.y, glowR);
      grad.addColorStop(0, 'rgba(244, 255, 168, ' + (0.92 * pulse).toFixed(3) + ')');
      grad.addColorStop(0.35, 'rgba(198, 248, 92, ' + (0.45 * pulse).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(163, 230, 53, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, glowR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawStarPath(ctx, rOuter, rInner) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? rOuter : rInner;
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  _drawFallingStars(ctx) {
    for (let i = 0; i < this._stars.length; i++) {
      const s = this._stars[i];

      for (let t = 0; t < s.trail.length; t++) {
        const pt = s.trail[t];
        const frac = (t + 1) / (s.trail.length + 1);
        ctx.fillStyle = s.isBonus
          ? 'rgba(255, 248, 185, ' + (frac * 0.45).toFixed(3) + ')'
          : 'rgba(255, 214, 74, ' + (frac * 0.34).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, s.r * frac * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(s.x, s.y);

      const aura = ctx.createRadialGradient(0, 0, s.r * 0.15, 0, 0, s.r * 2.4);
      aura.addColorStop(0, s.isBonus ? 'rgba(255, 252, 215, 0.72)' : 'rgba(255, 224, 96, 0.56)');
      aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, s.r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(s.rot);
      const fillGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, s.r);
      if (s.isBonus) {
        fillGrad.addColorStop(0, '#ffffff');
        fillGrad.addColorStop(0.45, '#fef08a');
        fillGrad.addColorStop(1, '#f59e0b');
      } else {
        fillGrad.addColorStop(0, '#fffce0');
        fillGrad.addColorStop(0.55, '#ffd43b');
        fillGrad.addColorStop(1, '#ea8c06');
      }
      this._drawStarPath(ctx, s.r, s.r * 0.46);
      ctx.fillStyle = fillGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 251, 220, 0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    }
  }

  _drawBasket(ctx) {
    const b = this._basket;
    const scaleX = 1 + b.bounce * 0.11;
    const scaleY = 1 - b.bounce * 0.09;
    const topW = b.w;
    const botW = b.w * 0.66;
    const bh = b.h;
    const halfTop = topW * 0.5;
    const halfBot = botW * 0.5;
    const topY = -bh * 0.44;
    const botY = bh * 0.56;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.tilt);
    ctx.scale(scaleX, scaleY);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, botY + 3, halfBot * 1.08, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, topY + 2, halfTop * 0.72, Math.PI * 1.06, Math.PI * 1.94, false);
    ctx.strokeStyle = '#8b572a';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#d79b5b';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#4e2d13';
    ctx.beginPath();
    ctx.ellipse(0, topY + 1, halfTop * 0.94, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this._catchGlow > 0) {
      const g = ctx.createRadialGradient(0, topY, 2, 0, topY, halfTop * 1.05);
      g.addColorStop(0, 'rgba(255, 232, 128, ' + (this._catchGlow * 0.78).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255, 210, 70, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, topY, halfTop * 1.05, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-halfTop, topY + 1);
    ctx.quadraticCurveTo(-halfTop * 0.92, botY - 2, -halfBot, botY);
    ctx.quadraticCurveTo(0, botY + 6, halfBot, botY);
    ctx.quadraticCurveTo(halfTop * 0.92, botY - 2, halfTop, topY + 1);
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(-halfTop, 0, halfTop, 0);
    bodyGrad.addColorStop(0, '#8d5625');
    bodyGrad.addColorStop(0.28, '#c98b49');
    bodyGrad.addColorStop(0.55, '#dfa462');
    bodyGrad.addColorStop(0.84, '#b07235');
    bodyGrad.addColorStop(1, '#754319');
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.clip();

    ctx.strokeStyle = 'rgba(84, 46, 16, 0.56)';
    ctx.lineWidth = 1.6;
    const rows = 4;
    for (let r = 1; r <= rows; r++) {
      const ry = topY + (bh / (rows + 0.5)) * r;
      ctx.beginPath();
      ctx.moveTo(-halfTop, ry);
      ctx.quadraticCurveTo(0, ry + 5, halfTop, ry);
      ctx.stroke();
    }

    const cols = 7;
    for (let c = -cols; c <= cols; c++) {
      const topX = (c / cols) * halfTop;
      const botX = (c / cols) * halfBot;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.lineTo(botX, botY + 6);
      ctx.strokeStyle = c % 2 === 0 ? 'rgba(255, 224, 174, 0.34)' : 'rgba(72, 39, 13, 0.45)';
      ctx.lineWidth = 2.1;
      ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(-halfTop, topY + 1);
    ctx.quadraticCurveTo(-halfTop * 0.92, botY - 2, -halfBot, botY);
    ctx.quadraticCurveTo(0, botY + 6, halfBot, botY);
    ctx.quadraticCurveTo(halfTop * 0.92, botY - 2, halfTop, topY + 1);
    ctx.strokeStyle = '#6b3d17';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const rimGrad = ctx.createLinearGradient(0, topY - 4, 0, topY + 6);
    rimGrad.addColorStop(0, '#f0be7d');
    rimGrad.addColorStop(0.55, '#c48341');
    rimGrad.addColorStop(1, '#7d4b1e');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.roundRect(-halfTop - 2.5, topY - 3, topW + 5, 7.5, 4);
    ctx.fill();
    ctx.strokeStyle = '#6c3e18';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(108, 62, 24, 0.55)';
    ctx.lineWidth = 1.3;
    for (let x = -halfTop + 4; x < halfTop; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x - 2, topY - 2.5);
      ctx.lineTo(x + 2, topY + 4);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawParticles(ctx) {
    for (let i = 0; i < this._particles.length; i++) {
      const p = this._particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawPopups(ctx) {
    ctx.save();
    ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < this._popups.length; i++) {
      const pop = this._popups[i];
      const alpha = Math.max(0, pop.life / pop.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pop.color;
      ctx.shadowColor = 'rgba(245, 158, 11, 0.85)';
      ctx.shadowBlur = 8;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }
}
