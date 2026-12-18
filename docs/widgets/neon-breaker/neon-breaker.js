class NeonBreakerWidget extends ControllerInstance {
  settings = {
    defaultSize: '',
    sizeOptions: [],
    fillWidth: true
  };

  gameState = {
    score: 0,
    highScore: 0,
    lives: 3,
    isRunning: false,
    isPaused: false,
    level: 1
  };

  paddle = { x: 200, y: 355, width: 84, height: 12, speed: 7, moveDir: 0 };
  ball = { x: 240, y: 340, radius: 6, vx: 3.5, vy: -3.5, speed: 5 };
  bricks = [];
  particles = [];
  rafId = null;
  isDisposed = false;
  isDocVisible = true;
  isViewportActive = true;
  soundEnabled = true;
  audioVoices = new Set();
  lastSoundTime = new Map();

  soundNotes = {
    wall: [[320, 250, 0.038, 0.12]],
    paddle: [[198, 430, 0.065, 0.23]],
    brick: [[480, 720, 0.07, 0.22], [750, 920, 0.05, 0.12, 0.03]],
    lifeLost: [[240, 111, 0.20, 0.21]],
    gameOver: [[330, 248, 0.12, 0.19], [248, 180, 0.15, 0.19, 0.105], [165, 88, 0.23, 0.20, 0.23]],
    levelClear: [[440, 523, 0.09, 0.20], [554, 660, 0.09, 0.20, 0.08],
      [660, 880, 0.12, 0.21, 0.16], [880, 1047, 0.18, 0.18, 0.25]]
  };

  labels = {
    "points": "POINTS",
    "high_score": "HIGH SCORE",
    "coffee_break": "COFFEE BREAK!",
    "smash_all_the_neon_bricks_to_relax": "Smash all the neon bricks to relax",
    "play": "PLAY",
    "drag_use_arrows_or_buttons": "Drag, use arrows or buttons",
    "move_left": "Move left",
    "move_right": "Move right",
    "sound_effects": "Sound effects",
    "game_over": "GAME OVER",
    "play_again": "PLAY AGAIN",
    "final_score_points": "Final score: {score} points"
  };

  onCreate() {
    this.isDocVisible = !document.hidden;
    import(new URL('localize.js', new URL(this.context.componentId, document.baseURI)).href)
      .then(({localize}) => localize(this, ["overlay_title", "btn_label"]))
      .catch(error => console.warn('Widget localization unavailable', error));
    this.canvas = this.field('game_canvas').get();
    this.ctx = this.canvas.getContext('2d');
    this.overlay = this.field('game_overlay');

    const saved = window.sessionStorage?.getItem('neon_breaker_high');
    if (saved) this.gameState.highScore = parseInt(saved, 10) || 0;
    this.model().high_text = this.gameState.highScore;
    this.model().score_text = 0;
    this.model().lives_text = 3;

    this.declare({
      togglePlay: () => this.startOrResume()
    });

    this.resizeField();
    this.resizeObserver = new ResizeObserver(() => this.resizeField());
    this.resizeObserver.observe(this.canvas);
    this.setupSound();
    this.setupInputs();
    this.setupLifecycle();
    this.resetField();
    this.drawScene();
  }

  onLabelsReady() {
    this.soundButton.title = this.labels.sound_effects;
  }

  setupSound() {
    this.playButton = this.field('play_button').get();
    this.soundButton = this.field('sound_button').get();
    this.soundIcon = this.field('sound_icon').get();
    this.soundButton.disabled = !(window.AudioContext || window.webkitAudioContext);
    this.playAudioGesture = event => this.unlockAudio(event);
    this.toggleAudioGesture = event => {
      this.soundEnabled = !this.soundEnabled;
      this.soundButton.setAttribute('aria-pressed', String(this.soundEnabled));
      this.soundIcon.textContent = this.soundEnabled ? 'volume_up' : 'volume_off';
      if (this.soundEnabled) this.unlockAudio(event);
      else this.silenceAudio();
    };
    // Let Space activate the focused button without also reaching the gameplay shortcut.
    this.buttonKeyHandler = event => { if (event.key === ' ') event.stopPropagation(); };
    this.playButton.addEventListener('click', this.playAudioGesture);
    this.soundButton.addEventListener('click', this.toggleAudioGesture);
    this.playButton.addEventListener('keydown', this.buttonKeyHandler);
    this.soundButton.addEventListener('keydown', this.buttonKeyHandler);
  }

  isActive() {
    return !this.isDisposed && this.isDocVisible && this.isViewportActive && !document.hidden;
  }

  unlockAudio(event) {
    if (!event?.isTrusted || !this.soundEnabled || !this.isActive()) return;
    try {
      if (!this.audioContext) {
        const Engine = window.AudioContext || window.webkitAudioContext;
        if (!Engine) return;
        const context = new Engine();
        const master = context.createGain();
        master.gain.value = 0.34;
        master.connect(context.destination);
        this.audioContext = context;
        this.audioGain = master;
      }
      if (this.audioContext.state === 'suspended' || this.audioContext.state === 'interrupted') {
        this.audioContext.resume().catch(() => {});
      }
    } catch (error) {
      // Play remains available when the browser denies audio.
    }
  }

  playSound(effect) {
    const context = this.audioContext;
    if (!this.soundEnabled || !this.isActive() || context?.state !== 'running') return;
    const now = context.currentTime;
    const cooldown = effect === 'wall' ? 0.07 : 0.045;
    if (now - (this.lastSoundTime.get(effect) ?? -Infinity) < cooldown) return;
    this.lastSoundTime.set(effect, now);
    for (const [from, to, duration, volume, delay = 0] of this.soundNotes[effect]) {
      if (this.audioVoices.size >= 10) break;
      const start = now + delay;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const voice = {oscillator, envelope};
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.linearRampToValueAtTime(volume, start + 0.005);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(envelope);
      envelope.connect(this.audioGain);
      oscillator.onended = () => this.releaseVoice(voice);
      this.audioVoices.add(voice);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.01);
    }
  }

  releaseVoice(voice) {
    voice.oscillator.onended = null;
    voice.oscillator.disconnect();
    voice.envelope.disconnect();
    this.audioVoices.delete(voice);
  }

  silenceAudio() {
    for (const voice of this.audioVoices) {
      try { voice.oscillator.stop(); } catch (_) {}
      this.releaseVoice(voice);
    }
    this.lastSoundTime.clear();
  }

  brickLayout() {
    const columns = 7;
    const gap = 8;
    const margin = 20;
    const width = (this.canvas.width - 2 * margin - (columns - 1) * gap) / columns;
    return { columns, gap, margin, width };
  }

  resizeField() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = Math.min(rect.width / 480, rect.height / 380);
    const width = Math.round(rect.width / scale);
    const height = Math.round(rect.height / scale);
    const oldWidth = this.canvas.width;
    const oldHeight = this.canvas.height;
    if (width === oldWidth && height === oldHeight) return;

    this.canvas.width = width;
    this.canvas.height = height;
    const oldPaddleY = this.paddle.y;
    this.paddle.y = height - 25;
    this.paddle.x *= (width - this.paddle.width) / (oldWidth - this.paddle.width);
    this.ball.x *= width / oldWidth;
    this.ball.y *= this.paddle.y / oldPaddleY;
    const layout = this.brickLayout();
    this.bricks.forEach((brick, index) => {
      brick.w = layout.width;
      brick.x = layout.margin + (index % layout.columns) * (layout.width + layout.gap);
    });
    this.particles = [];
    this.drawScene();
  }

  setupInputs() {
    const c = this.canvas;
    let isDragging = false;

    const updatePaddlePos = (clientX) => {
      const rect = c.getBoundingClientRect();
      const scaleX = c.width / rect.width;
      const targetX = (clientX - rect.left) * scaleX - (this.paddle.width / 2);
      this.paddle.x = Math.max(0, Math.min(c.width - this.paddle.width, targetX));
    };

    c.addEventListener('pointerdown', (e) => {
      isDragging = true;
      c.setPointerCapture(e.pointerId);
      updatePaddlePos(e.clientX);
    });
    c.addEventListener('pointermove', (e) => {
      if (isDragging) updatePaddlePos(e.clientX);
    });
    const endDrag = (e) => {
      isDragging = false;
      try { c.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    c.addEventListener('pointerup', endDrag);
    c.addEventListener('pointercancel', endDrag);

    this.keyHandler = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.paddle.moveDir = (e.type === 'keydown') ? -1 : 0;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.paddle.moveDir = (e.type === 'keydown') ? 1 : 0;
      } else if (e.key === ' ' && e.type === 'keydown' && !e.repeat) {
        this.unlockAudio(e);
        this.startOrResume();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyHandler);

    const btnL = this.field('btn_left').get();
    const btnR = this.field('btn_right').get();
    const bindBtn = (btn, dir) => {
      const start = (ev) => { ev.preventDefault(); this.paddle.moveDir = dir; };
      const stop = (ev) => { ev.preventDefault(); if (this.paddle.moveDir === dir) this.paddle.moveDir = 0; };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointercancel', stop);
      btn.addEventListener('pointerleave', stop);
    };
    bindBtn(btnL, -1);
    bindBtn(btnR, 1);
  }

  setupLifecycle() {
    const pause = () => {
      this.pauseLoop();
      this.paddle.moveDir = 0;
      this.silenceAudio();
    };
    this.visibilityHandler = () => {
      this.isDocVisible = !document.hidden;
      if (!this.isDocVisible) pause();
      else if (this.gameState.isRunning && this.isViewportActive) this.resumeLoop();
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    this.view().on('refresh:inactive', () => {
      this.isViewportActive = false;
      pause();
    });
    this.view().on('refresh:active', () => {
      this.isViewportActive = true;
      if (this.gameState.isRunning && this.isDocVisible) this.resumeLoop();
    });
  }

  resetField(initBricks = true) {
    this.paddle.x = (this.canvas.width - this.paddle.width) / 2;
    this.ball.x = this.canvas.width / 2;
    this.ball.y = this.paddle.y - 12;
    const angle = (Math.random() * 0.8 - 0.4) * Math.PI;
    const speed = 4.5 + Math.min(this.gameState.level * 0.4, 3);
    this.ball.vx = Math.sin(angle) * speed;
    this.ball.vy = -Math.abs(Math.cos(angle) * speed);
    this.particles = [];

    if (initBricks) {
      this.bricks = [];
      const rows = 4;
      const layout = this.brickLayout();
      const brickH = 16;
      const padY = 8;
      const startY = 36;
      const colors = ['#00f0ff', '#ff007f', '#a855f7', '#39ff14'];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < layout.columns; c++) {
          this.bricks.push({
            x: layout.margin + c * (layout.width + layout.gap),
            y: startY + r * (brickH + padY),
            w: layout.width,
            h: brickH,
            color: colors[r % colors.length],
            points: (rows - r) * 15,
            alive: true
          });
        }
      }
    }
  }

  startOrResume() {
    if (!this.isActive()) return;
    if (!this.gameState.isRunning) {
      if (this.gameState.lives <= 0) {
        this.gameState.lives = 3;
        this.gameState.score = 0;
        this.gameState.level = 1;
        this.model().score_text = 0;
        this.model().lives_text = 3;
      }
      this.gameState.isRunning = true;
      this.overlay.addClass('hidden');
      this.resetField(this.bricks.filter(b => b.alive).length === 0);
      this.resumeLoop();
    }
  }

  pauseLoop() {
    this.setGameActive?.(false);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resumeLoop() {
    if (this.rafId !== null || !this.isActive() || !this.gameState.isRunning) return;
    this.setGameActive?.(true);
    const loop = () => {
      this.rafId = null;
      if (!this.isActive() || !this.gameState.isRunning) return;
      this.updateGame();
      this.drawScene();
      if (this.isActive() && this.gameState.isRunning) this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  updateGame() {
    if (this.paddle.moveDir !== 0) {
      this.paddle.x += this.paddle.moveDir * this.paddle.speed;
      this.paddle.x = Math.max(0, Math.min(this.canvas.width - this.paddle.width, this.paddle.x));
    }

    const b = this.ball;
    b.x += b.vx;
    b.y += b.vy;

    if (b.x - b.radius <= 0) {
      b.x = b.radius;
      b.vx = Math.abs(b.vx);
      this.spawnSparks(b.x, b.y, '#00f0ff', 4);
      this.playSound('wall');
    } else if (b.x + b.radius >= this.canvas.width) {
      b.x = this.canvas.width - b.radius;
      b.vx = -Math.abs(b.vx);
      this.spawnSparks(b.x, b.y, '#00f0ff', 4);
      this.playSound('wall');
    }
    if (b.y - b.radius <= 0) {
      b.y = b.radius;
      b.vy = Math.abs(b.vy);
      this.spawnSparks(b.x, b.y, '#00f0ff', 4);
      this.playSound('wall');
    }

    const p = this.paddle;
    if (
      b.y + b.radius >= p.y &&
      b.y - b.radius <= p.y + p.height &&
      b.x >= p.x - 4 &&
      b.x <= p.x + p.width + 4 &&
      b.vy > 0
    ) {
      b.y = p.y - b.radius;
      const hitPos = (b.x - (p.x + p.width / 2)) / (p.width / 2);
      const speed = Math.hypot(b.vx, b.vy);
      const maxAngle = (70 * Math.PI) / 180;
      const newAngle = hitPos * maxAngle;
      b.vx = speed * Math.sin(newAngle);
      b.vy = -speed * Math.cos(newAngle);
      this.spawnSparks(b.x, p.y, '#ffffff', 8);
      this.playSound('paddle');
    }

    let hitBrick = false;
    for (const br of this.bricks) {
      if (!br.alive) continue;
      if (
        b.x + b.radius > br.x &&
        b.x - b.radius < br.x + br.w &&
        b.y + b.radius > br.y &&
        b.y - b.radius < br.y + br.h
      ) {
        br.alive = false;
        hitBrick = true;
        this.spawnSparks(br.x + br.w / 2, br.y + br.h / 2, br.color, 14);
        this.gameState.score += br.points;
        this.model().score_text = this.gameState.score;
        if (this.gameState.score > this.gameState.highScore) {
          this.gameState.highScore = this.gameState.score;
          this.model().high_text = this.gameState.highScore;
          try { window.sessionStorage?.setItem('neon_breaker_high', String(this.gameState.highScore)); } catch (_) {}
        }

        const overlapLeft = (b.x + b.radius) - br.x;
        const overlapRight = (br.x + br.w) - (b.x - b.radius);
        const overlapTop = (b.y + b.radius) - br.y;
        const overlapBottom = (br.y + br.h) - (b.y - b.radius);
        const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

        if (minOverlap === overlapLeft || minOverlap === overlapRight) b.vx = -b.vx;
        else b.vy = -b.vy;
        break;
      }
    }

    if (!this.bricks.some(br => br.alive)) {
      this.playSound('levelClear');
      this.gameState.level++;
      this.gameState.score += 200;
      this.model().score_text = this.gameState.score;
      this.resetField(true);
    } else if (hitBrick) this.playSound('brick');

    if (b.y - b.radius > this.canvas.height) {
      this.gameState.lives--;
      this.model().lives_text = this.gameState.lives;
      this.spawnSparks(b.x, this.canvas.height - 10, '#ff3366', 20);
      this.playSound(this.gameState.lives > 0 ? 'lifeLost' : 'gameOver');
      if (this.gameState.lives > 0) {
        this.resetField(false);
      } else {
        this.gameOver();
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.life -= 0.035;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  spawnSparks(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = Math.random() * 4 + 1;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        color,
        life: 1.0,
        size: Math.random() * 3 + 1.5
      });
    }
  }

  gameOver() {
    this.gameState.isRunning = false;
    this.pauseLoop();
    this.model().overlay_title = this.labels.game_over;
    this.model().overlay_subtitle = this.labels.final_score_points.replace('{score}', () => this.gameState.score);
    this.model().btn_label = this.labels.play_again;
    this.overlay.removeClass('hidden');
  }

  drawScene() {
    const ctx = this.ctx;
    const c = this.canvas;
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    const gridSize = 24;
    for (let x = 0; x < c.width; x += gridSize) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke();
    }
    for (let y = 0; y < c.height; y += gridSize) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke();
    }

    for (const br of this.bricks) {
      if (!br.alive) continue;
      ctx.save();
      ctx.shadowColor = br.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = br.color;
      ctx.fillRect(br.x, br.y, br.w, br.h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(br.x + 2, br.y + 2, br.w - 4, 3);
      ctx.restore();
    }

    const p = this.paddle;
    ctx.save();
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.width, p.height, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x + 10, p.y + 2, p.width - 20, 2);
    ctx.restore();

    const b = this.ball;
    ctx.save();
    ctx.shadowColor = '#ff007f';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 6;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
      ctx.restore();
    }
  }

  onDispose() {
    this.labelsDisposed = true;
    this.isDisposed = true;
    this.resizeObserver.disconnect();
    this.pauseLoop();
    this.silenceAudio();
    if (this.audioContext) {
      this.audioGain.disconnect();
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
      this.audioGain = null;
    }
    this.playButton?.removeEventListener('click', this.playAudioGesture);
    this.soundButton?.removeEventListener('click', this.toggleAudioGesture);
    this.playButton?.removeEventListener('keydown', this.buttonKeyHandler);
    this.soundButton?.removeEventListener('keydown', this.buttonKeyHandler);
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      window.removeEventListener('keyup', this.keyHandler);
    }
  }
}
