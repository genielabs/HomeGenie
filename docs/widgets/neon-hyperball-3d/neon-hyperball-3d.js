class NeonHyperball3D extends ControllerInstance {
  settings = {
    defaultSize: 'dashboard',
    sizeOptions: [],
    boundModules: {}
  };

  ui = {
    "launch": "Launch",
    "goal": "Hit the targets and light up N-E-O to trigger Multiball!",
    "ball": "Ball",
    "score": "Score",
    "record": "Record",
    "left_flipper": "Left flipper",
    "right_flipper": "Right flipper",
    "nudge": "Nudge",
    "tilt_flippers_locked": "TILT · flippers locked",
    "nudge_tilt_warning": "Nudge · tilt warning",
    "hold_then_release_to_launch": "Hold, then release to launch",
    "ball_saved_launch_again": "Ball saved · launch again",
    "chain": "Chain",
    "game_over": "GAME OVER",
    "renderer_error": "Renderer error",
    "left": "Left",
    "right": "Right",
    "pause": "Pause",
    "resume": "Resume",
    "play": "Play",
    "play_again": "Play Again",
    "sound_effects": "Sound effects",
    "points": "POINTS",
    "high_score": "HIGH SCORE",
    "camera_alt": "CAMERA",
    "pause_or_resume": "Pause or resume",
    "power": "Power",
    "max_mult": "Best ×"
  };

  async onCreate() {
    if (this.translate) {
      const view = this.view().get();
      const previousInert = view.inert;
      view.inert = true;
      try {
        const base = new URL(this.context.componentId, document.baseURI);
        const {localizeView} = await import(new URL('localize-view.js', base).href);
        if (!this.localeDisposed) await localizeView(this, view);
      } catch (error) {
        console.warn('Widget translations unavailable', error);
      } finally {
        view.inert = previousInert;
      }
    }
    if (this.localeDisposed) return;
    this._disposed = false;
    this._sceneReady = false;
    this._pendingStart = false;
    this._gameActive = false;
    this._rafId = 0;
    this._lastTime = 0;
    this._resizeObserver = null;
    this._calloutTimer = 0;
    this._cleanups = [];

    // Audio
    this._audioCtx = null;
    this._soundEnabled = true;

    // Camera modes: 0=Arcade, 1=Dinamica, 2=Dall'alto
    this._camMode = 0;
    this._camShake = 0;
    this._camLookZ = 0.2;

    // Game state
    this._mode = 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
    this._score = 0;
    this._displayScore = 0;
    this._highScore = this._loadHighScore();
    this._ballsLeft = 3;
    this._mult = 1;
    this._maxMult = 1;
    this._hyperCharge = 0;
    this._multiballActive = false;
    this._ballSaveTimer = 0;
    this._skillShotTimer = 0;
    this._tilted = false;
    this._nudgeCount = 0;
    this._nudgeCooldown = 0;
    this._nudgeDecayTimer = 0;
    this._tableNudgeX = 0;
    this._tableNudgeZ = 0;
    this._elapsed = 0;

    // Controls state
    this._input = {
      left: false,
      right: false,
      plunger: false
    };
    this._plungerPull = 0;
    this._plungerWasPressed = false;
    this._plungerHoldTime = 0;

    // Physics constants & entities
    this._BALL_R = 0.36;
    this._GRAVITY = 15.0;
    this._MAX_SPEED = 36.0;
    this._balls = [];
    this._walls = [];
    this._gateWall = null;
    this._bumpers = [];
    this._slings = [];
    this._targets = [];
    this._lanes = [];
    this._inlaneStars = [];
    this._posts = [];
    this._flippers = [];
    this._sparks = [];

    // Three.js references
    this._THREE = null;
    this._renderer = null;
    this._composer = null;
    this._bloomPass = null;
    this._scene = null;
    this._camera = null;
    this._tableGroup = null;
    this._plungerMeshGroup = null;
    this._plungerCoils = [];
    this._holoRing = null;
    this._holoCore = null;
    this._sideTrimMats = [];
    this._sparkMesh = null;
    this._sparkDummy = null;
    this._flashLights = [];
    this._multLedMats = [];

    this._cacheDom();
    this._buildPhysicsLayout();
    this._bindEvents();
    this._updateHud(true);

    this._initScene().catch((err) => {
      if (this._disposed) return;
      const msg = err && err.message ? err.message : String(err);
      this._showFatalError(msg);
      throw err;
    });
  }

  _cacheDom() {
    this._dom = {
      root: this.field('root').get(),
      score: this.field('score').get(),
      highScore: this.field('highScore').get(),
      balls: this.field('balls').get(),
      mult: this.field('mult').get(),
      hyperFill: this.field('hyperFill').get(),
      hyperLabel: this.field('hyperLabel').get(),
      btnCam: this.field('btnCam').get(),
      btnSound: this.field('btnSound').get(),
      soundIcon: this.field('soundIcon').get(),
      btnPause: this.field('btnPause').get(),
      pauseIcon: this.field('pauseIcon').get(),
      btnReset: this.field('btnReset').get(),
      stage: this.field('stage').get(),
      callout: this.field('callout').get(),
      plungerMeter: this.field('plungerMeter').get(),
      plungerFill: this.field('plungerFill').get(),
      overlay: this.field('overlay').get(),
      overlayBadge: this.field('overlayBadge').get(),
      overlayTitle: this.field('overlayTitle').get(),
      overlaySub: this.field('overlaySub').get(),
      overlayStats: this.field('overlayStats').get(),
      statScore: this.field('statScore').get(),
      statBest: this.field('statBest').get(),
      statMult: this.field('statMult').get(),
      errorBox: this.field('errorBox').get(),
      btnPlay: this.field('btnPlay').get(),
      btnPlayText: this.field('btnPlayText').get(),
      btnLeft: this.field('btnLeft').get(),
      btnNudge: this.field('btnNudge').get(),
      btnLaunch: this.field('btnLaunch').get(),
      btnRight: this.field('btnRight').get()
    };
  }

  _loadHighScore() {
    try {
      const val = parseInt(window.localStorage.getItem('hg_neon_hyperball_hi') || '0', 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch (_) {
      return 0;
    }
  }

  _saveHighScore(v) {
    try {
      window.localStorage.setItem('hg_neon_hyperball_hi', String(v));
    } catch (_) {
      // ignore storage errors
    }
  }

  _setActiveFlag(active) {
    const next = Boolean(active);
    if (this._gameActive === next) return;
    this._gameActive = next;
    if (typeof this.setGameActive === 'function') {
      this.setGameActive(next);
    }
  }

  _showFatalError(message) {
    if (!this._dom || !this._dom.errorBox) return;
    this._dom.errorBox.textContent = this.ui.renderer_error + ' · WebGL · ' + message;
    this._dom.errorBox.classList.remove('pb-hidden');
    if (this._dom.btnPlay) this._dom.btnPlay.disabled = true;
    if (this._dom.overlay) this._dom.overlay.classList.remove('pb-hidden');
  }

  // =========================================================================
  // PHYSICS LAYOUT (exact 1:1 with 3D geometry)
  // =========================================================================
  _buildPhysicsLayout() {
    const walls = [];
    const addSeg = (ax, az, bx, bz, e = 0.52, r = 0.06) => {
      walls.push({ ax, az, bx, bz, e, r });
    };

    // Outer walls
    addSeg(-5.5, -5.0, -5.5, 6.1, 0.55, 0.08);   // Left outer wall
    addSeg(-5.5, 6.1, -2.55, 7.65, 0.42, 0.08);  // Left apron
    addSeg(5.5, -5.0, 5.5, 10.4, 0.52, 0.075);   // Shooter divider
    addSeg(5.5, 6.1, 2.55, 7.65, 0.42, 0.08);    // Right apron
    addSeg(6.65, -5.0, 6.65, 10.4, 0.45, 0.08);  // Right outer shooter wall
    addSeg(-5.5, 6.1, -5.5, 10.4, 0.4, 0.08);    // Left lower cabinet

    // Top circular arch from (-5.5, -5.0) to (+6.65, -5.0)
    const archCx = 0.575;
    const archCz = -5.0;
    const archR = 6.075;
    const segs = 32;
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI + (Math.PI * i) / segs;
      const a1 = Math.PI + (Math.PI * (i + 1)) / segs;
      addSeg(
        archCx + Math.cos(a0) * archR,
        archCz + Math.sin(a0) * archR,
        archCx + Math.cos(a1) * archR,
        archCz + Math.sin(a1) * archR,
        0.55,
        0.08
      );
    }

    // Top rollover lane divider fins
    const finXs = [-3.4, -1.15, 1.15, 3.4];
    for (const fx of finXs) {
      addSeg(fx, -8.0, fx, -6.8, 0.58, 0.12);
    }

    this._walls = walls;
    // One-way gate closing off shooter lane once ball enters playfield
    this._gateWall = { ax: 5.5, az: -5.0, bx: 4.65, bz: -9.505, e: 0.55, r: 0.08 };

    // Top rollover sensors (N - E - O)
    this._lanes = [
      { x: -2.275, z: -7.4, r: 0.65, lit: false, label: 'N', color: 0x00f0ff, mesh: null, mat: null },
      { x: 0.0, z: -7.4, r: 0.65, lit: false, label: 'E', color: 0xff2a85, mesh: null, mat: null },
      { x: 2.275, z: -7.4, r: 0.65, lit: false, label: 'O', color: 0xffbe0b, mesh: null, mat: null }
    ];

    // Inlane bonus stars
    this._inlaneStars = [
      { x: -4.95, z: 4.35, r: 0.45, cd: 0, flash: 0, mat: null },
      { x: 4.95, z: 4.35, r: 0.45, cd: 0, flash: 0, mat: null }
    ];

    // 3 Pop Bumpers
    this._bumpers = [
      { x: -2.05, z: -4.35, r: 0.78, color: 0xff2a85, points: 150, flash: 0, kick: 14.8, group: null, ringMat: null, capMat: null },
      { x: 2.05, z: -4.35, r: 0.78, color: 0x00f0ff, points: 150, flash: 0, kick: 14.8, group: null, ringMat: null, capMat: null },
      { x: 0.0, z: -1.95, r: 0.84, color: 0xffbe0b, points: 250, flash: 0, kick: 15.6, group: null, ringMat: null, capMat: null }
    ];

    // Upper corner deflector posts
    this._posts = [
      { x: -4.15, z: -5.1, r: 0.22, color: 0x9d4edd, flash: 0, mat: null },
      { x: 4.15, z: -5.1, r: 0.22, color: 0x9d4edd, flash: 0, mat: null }
    ];

    // Left & Right Slingshots (A-C is active kicker edge)
    this._slings = [
      {
        side: -1,
        ax: -4.45, az: 3.0,
        bx: -4.45, bz: 5.3,
        cx: -2.95, cz: 5.75,
        color: 0x00f0ff,
        flash: 0,
        mat: null
      },
      {
        side: 1,
        ax: 4.45, az: 3.0,
        bx: 4.45, bz: 5.3,
        cx: 2.95, cz: 5.75,
        color: 0xff2a85,
        flash: 0,
        mat: null
      }
    ];

    // Drop Target Banks (3 left, 3 right)
    this._targets = [];
    const addBank = (side, color) => {
      const xTop = side * 5.22;
      const xBot = side * 4.86;
      const zStart = -2.05;
      const zEnd = 1.45;
      for (let i = 0; i < 3; i++) {
        const t0 = i / 3 + 0.03;
        const t1 = (i + 1) / 3 - 0.03;
        const ax = xTop + (xBot - xTop) * t0;
        const az = zStart + (zEnd - zStart) * t0;
        const bx = xTop + (xBot - xTop) * t1;
        const bz = zStart + (zEnd - zStart) * t1;
        this._targets.push({
          bank: side < 0 ? 'left' : 'right',
          index: i,
          ax, az, bx, bz,
          down: false,
          dropAnim: 0,
          color,
          mesh: null,
          mat: null
        });
      }
    };
    addBank(-1, 0x00f0ff);
    addBank(1, 0xff2a85);
    this._bankResetTimers = { left: 0, right: 0 };

    // Center HYPER CORE pass-through sensor
    this._hyperCoreSensor = { x: 0, z: 0.9, r: 0.78, spinSpeed: 1.4, flash: 0 };

    // Flippers
    this._flippers = [
      {
        side: -1,
        px: -2.55, pz: 7.65,
        len: 2.05, rBase: 0.25, rTip: 0.15,
        restAngle: 0.46, upAngle: -0.54,
        angle: 0.46, omega: 0,
        group: null
      },
      {
        side: 1,
        px: 2.55, pz: 7.65,
        len: 2.05, rBase: 0.25, rTip: 0.15,
        restAngle: 0.46, upAngle: -0.54,
        angle: 0.46, omega: 0,
        group: null
      }
    ];
  }

  // =========================================================================
  // THREE.JS SCENE SETUP
  // =========================================================================
  async _initScene() {
    // Load the core and postprocessing passes from the same Three.js distribution.
    const hosted = !!customElements.get('zx-widget');
    // A standalone page may leave the game container without a height.
    if (!hosted && !this._dom.root.clientHeight) {
      this._dom.root.style.height = 'clamp(360px, 80vh, 760px)';
    }
    const local = new URL('assets/js/three/', document.baseURI);
    const cdn = 'https://cdn.jsdelivr.net/npm/three@0.186.0/';
    const THREE = await import(hosted ? new URL('three.module.js', local).href : cdn + '+esm');
    if (this._disposed) return;
    this._THREE = THREE;

    const stage = this._dom.stage;
    const w = stage.clientWidth || 480;
    const h = stage.clientHeight || 640;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    stage.insertBefore(renderer.domElement, stage.firstChild);
    this._renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050312);
    scene.fog = new THREE.FogExp2(0x050312, 0.015);
    this._scene = scene;

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.5, 120);
    this._camera = camera;
    this._applyCameraFraming(w, h, true);

    // Optional Bloom Post-Processing (safe fallback to direct render)
    try {
      const addon = name => import(hosted
        ? new URL('addons/modules/' + name + '.js', local).href
        : cdn + 'examples/jsm/postprocessing/' + name + '.js/+esm');
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        addon('EffectComposer'),
        addon('RenderPass'),
        addon('UnrealBloomPass'),
        addon('OutputPass')
      ]);
      if (this._disposed) {
        renderer.dispose();
        return;
      }
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.55, 0.45, 0.46);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this._composer = composer;
      this._bloomPass = bloomPass;
    } catch (_) {
      this._composer = null;
      this._bloomPass = null;
    }

    this._buildLights(THREE, scene);
    this._buildTableMeshes(THREE, scene);
    this._buildSparkSystem(THREE, scene);
    this._sceneReady = true;

    // Observe stage resizing without losing game state
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this._handleResize());
      this._resizeObserver.observe(stage);
    }

    if (this._pendingStart) {
      this._pendingStart = false;
      this._startNewGame();
    } else {
      this._spawnVisualDemoBall();
    }

    this._renderFrame();
    this._lastTime = performance.now();
    this._startLoop();
  }

  _buildLights(THREE, scene) {
    const hemi = new THREE.HemisphereLight(0x88b8ff, 0x1c0b38, 0.72);
    scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 1.35);
    dir.position.set(4, 24, 10);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -9;
    dir.shadow.camera.right = 10;
    dir.shadow.camera.top = 14;
    dir.shadow.camera.bottom = -14;
    dir.shadow.bias = -0.0005;
    scene.add(dir);

    const cyanRim = new THREE.PointLight(0x00f0ff, 22, 26, 1.6);
    cyanRim.position.set(-6.5, 6.5, -2);
    scene.add(cyanRim);

    const magRim = new THREE.PointLight(0xff2a85, 22, 26, 1.6);
    magRim.position.set(6.5, 6.5, 2);
    scene.add(magRim);

    // Dynamic flash lights over bumpers and center
    const flashCoords = [
      { x: -2.05, z: -4.35, color: 0xff2a85 },
      { x: 2.05, z: -4.35, color: 0x00f0ff },
      { x: 0.0, z: -1.95, color: 0xffbe0b },
      { x: 0.0, z: 0.9, color: 0x9d4edd }
    ];
    this._flashLights = flashCoords.map((fc) => {
      const l = new THREE.PointLight(fc.color, 4, 12, 1.8);
      l.position.set(fc.x, 2.2, fc.z);
      l.userData.baseIntensity = 4;
      l.userData.boost = 0;
      scene.add(l);
      return l;
    });
  }

  _createPlayfieldTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1792;
    const ctx = c.getContext('2d');

    // Deep cyber-indigo playfield gradient
    const bg = ctx.createLinearGradient(0, 0, 0, c.height);
    bg.addColorStop(0, '#09061f');
    bg.addColorStop(0.38, '#130a38');
    bg.addColorStop(0.72, '#0d092b');
    bg.addColorStop(1, '#070517');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle synthwave perspective grid
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= c.width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, c.height);
      ctx.stroke();
    }
    for (let y = 0; y <= c.height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(c.width, y);
      ctx.stroke();
    }

    // Map playfield (x in [-6.1, 7.1], z in [-11.6, 11.0]) to canvas
    const toU = (x) => ((x + 6.1) / 13.2) * c.width;
    const toV = (z) => ((z + 11.6) / 22.6) * c.height;

    // Radiant radial glow behind bumper cluster
    const rad1 = ctx.createRadialGradient(toU(0), toV(-3.4), 20, toU(0), toV(-3.4), 340);
    rad1.addColorStop(0, 'rgba(255, 42, 133, 0.28)');
    rad1.addColorStop(0.55, 'rgba(124, 58, 237, 0.14)');
    rad1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rad1;
    ctx.fillRect(0, 0, c.width, c.height);

    // Bumper halos
    const drawRing = (wx, wz, rPx, stroke, glow) => {
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 5;
      ctx.shadowColor = glow;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(toU(wx), toV(wz), rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    drawRing(-2.05, -4.35, 76, '#ff2a85', '#ff2a85');
    drawRing(2.05, -4.35, 76, '#00f0ff', '#00f0ff');
    drawRing(0.0, -1.95, 84, '#ffbe0b', '#ffbe0b');
    drawRing(0.0, 0.9, 68, '#a855f7', '#a855f7');

    // Center futuristic star / medallion
    ctx.save();
    ctx.translate(toU(0), toV(3.8));
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.38)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 128, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 42, 133, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 108, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5ef8ff';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 14;
    ctx.fillText('NEON', 0, -24);
    ctx.fillStyle = '#ff66ab';
    ctx.shadowColor = '#ff2a85';
    ctx.fillText('HYPERBALL', 0, 12);
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.shadowColor = '#ffbe0b';
    ctx.fillText('HYPER MULTIBALL', 0, 48);
    ctx.restore();

    // Directional shot chevrons pointing from flippers toward banks & core
    const drawChevron = (wx, wz, angleRad, color) => {
      ctx.save();
      ctx.translate(toU(wx), toV(wz));
      ctx.rotate(angleRad);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(22, 16);
      ctx.lineTo(0, 6);
      ctx.lineTo(-22, 16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawChevron(-2.4, 2.2, -0.55, 'rgba(0, 240, 255, 0.65)');
    drawChevron(-3.1, 1.1, -0.62, 'rgba(0, 240, 255, 0.45)');
    drawChevron(2.4, 2.2, 0.55, 'rgba(255, 42, 133, 0.65)');
    drawChevron(3.1, 1.1, 0.62, 'rgba(255, 42, 133, 0.45)');
    drawChevron(0, 2.4, 0, 'rgba(168, 85, 247, 0.65)');

    // Shooter lane stripes
    for (let z = 8.5; z > -4.5; z -= 1.2) {
      drawChevron(6.1, z, 0, 'rgba(255, 190, 11, 0.35)');
    }

    // Top N-E-O lane text
    ctx.save();
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const laneLetters = [
      { x: -2.275, l: 'N', col: '#00f0ff' },
      { x: 0.0, l: 'E', col: '#ff2a85' },
      { x: 2.275, l: 'O', col: '#ffbe0b' }
    ];
    for (const item of laneLetters) {
      ctx.fillStyle = item.col;
      ctx.shadowColor = item.col;
      ctx.shadowBlur = 16;
      ctx.fillText(item.l, toU(item.x), toV(-7.4));
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  _createMarqueeTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d');

    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, '#120735');
    g.addColorStop(0.5, '#2b0b4e');
    g.addColorStop(1, '#0b183a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, c.width - 24, c.height - 24);

    ctx.font = '900 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ff2a85';
    ctx.shadowBlur = 28;
    ctx.fillText('NEON HYPERBALL 3D', c.width / 2, c.height / 2 - 12);

    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillStyle = '#5ef8ff';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 16;
    ctx.fillText('SYNTHWAVE ARCADE EDITION', c.width / 2, c.height / 2 + 56);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildTableMeshes(THREE, scene) {
    const table = new THREE.Group();
    scene.add(table);
    this._tableGroup = table;

    // Ambient cyber floor grid under the pinball machine
    const grid = new THREE.GridHelper(64, 32, 0x3b1e7a, 0x150d34);
    grid.position.y = -2.2;
    scene.add(grid);

    // Playfield deck
    const deckTex = this._createPlayfieldTexture(THREE);
    const deckGeo = new THREE.BoxGeometry(13.2, 0.5, 22.6);
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.22,
      metalness: 0.18
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0.5, -0.25, -0.3);
    deck.receiveShadow = true;
    table.add(deck);

    // Metallic cabinet body & side aprons
    const cabMat = new THREE.MeshStandardMaterial({
      color: 0x100c24,
      roughness: 0.35,
      metalness: 0.78
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd9ecff,
      roughness: 0.14,
      metalness: 0.94
    });

    const addWallBar = (ax, az, bx, bz, height, width, mat) => {
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(len + width * 0.5, height, width), mat);
      mesh.position.set((ax + bx) * 0.5, height * 0.5, (az + bz) * 0.5);
      mesh.rotation.y = -Math.atan2(dz, dx);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      table.add(mesh);
      return mesh;
    };

    // Outer cabinet rails
    addWallBar(-5.78, -11.4, -5.78, 10.65, 1.35, 0.55, cabMat);
    addWallBar(6.93, -11.4, 6.93, 10.65, 1.35, 0.55, cabMat);
    addWallBar(-5.78, -11.4, 6.93, -11.4, 1.45, 0.55, cabMat);
    addWallBar(-5.78, 10.65, 6.93, 10.65, 1.1, 0.55, cabMat);

    // Glowing side neon trim strips
    const leftNeonMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 2.2,
      roughness: 0.2
    });
    const rightNeonMat = new THREE.MeshStandardMaterial({
      color: 0xff2a85,
      emissive: 0xff2a85,
      emissiveIntensity: 2.2,
      roughness: 0.2
    });
    this._sideTrimMats = [leftNeonMat, rightNeonMat];

    const leftStrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 21.6), leftNeonMat);
    leftStrip.position.set(-5.48, 0.92, -0.4);
    table.add(leftStrip);

    const rightStrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 21.6), rightNeonMat);
    rightStrip.position.set(6.64, 0.92, -0.4);
    table.add(rightStrip);

    // Backbox Marquee behind the top arch
    const backbox = new THREE.Mesh(new THREE.BoxGeometry(13.2, 4.4, 0.8), cabMat);
    backbox.position.set(0.57, 2.3, -11.9);
    table.add(backbox);

    const marqueeTex = this._createMarqueeTexture(THREE);
    const marqueeMat = new THREE.MeshStandardMaterial({
      map: marqueeTex,
      emissive: 0xffffff,
      emissiveMap: marqueeTex,
      emissiveIntensity: 0.85,
      roughness: 0.3
    });
    const marquee = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 3.1), marqueeMat);
    marquee.position.set(0.57, 2.5, -11.46);
    table.add(marquee);

    // Shooter lane divider rail
    addWallBar(5.575, -5.0, 5.575, 10.4, 0.72, 0.15, chromeMat);
    // Left & right apron rails
    addWallBar(-5.5, 6.1, -2.55, 7.65, 0.62, 0.18, chromeMat);
    addWallBar(5.5, 6.1, 2.55, 7.65, 0.62, 0.18, chromeMat);
    // Neon accent strips on aprons
    addWallBar(-5.45, 6.12, -2.6, 7.62, 0.7, 0.06, leftNeonMat);
    addWallBar(5.45, 6.12, 2.6, 7.62, 0.7, 0.06, rightNeonMat);

    // Curved chrome + neon top arch
    const archCurvePts = [];
    const archCx = 0.575;
    const archCz = -5.0;
    const archR = 6.075;
    for (let i = 0; i <= 36; i++) {
      const a = Math.PI + (Math.PI * i) / 36;
      archCurvePts.push(new THREE.Vector3(archCx + Math.cos(a) * archR, 0.42, archCz + Math.sin(a) * archR));
    }
    const archCurve = new THREE.CatmullRomCurve3(archCurvePts);
    const archTube = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 48, 0.14, 10, false), chromeMat);
    table.add(archTube);

    const archNeonPts = archCurvePts.map((p) => new THREE.Vector3(p.x, 0.66, p.z));
    const archNeonMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0xa855f7,
      emissiveIntensity: 2.0
    });
    const archNeon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archNeonPts), 48, 0.055, 8, false), archNeonMat);
    table.add(archNeon);

    // Top rollover divider fins & glowing lane pads
    for (const fx of [-3.4, -1.15, 1.15, 3.4]) {
      const fin = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 1.15, 6, 12), chromeMat);
      fin.rotation.x = Math.PI / 2;
      fin.position.set(fx, 0.32, -7.4);
      table.add(fin);
    }
    for (const lane of this._lanes) {
      const mat = new THREE.MeshStandardMaterial({
        color: lane.color,
        emissive: lane.color,
        emissiveIntensity: 0.25,
        roughness: 0.3
      });
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 20), mat);
      pad.position.set(lane.x, 0.03, lane.z);
      table.add(pad);
      lane.mesh = pad;
      lane.mat = mat;
    }

    // Inlane bonus star LEDs
    for (const st of this._inlaneStars) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffbe0b,
        emissive: 0xffbe0b,
        emissiveIntensity: 0.45
      });
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.05, 6), mat);
      m.position.set(st.x, 0.03, st.z);
      table.add(m);
      st.mat = mat;
    }

    // Multiplier LED chevrons (2x, 3x, 4x, 5x) on lower center playfield
    this._multLedMats = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff2a85,
        emissive: 0xff2a85,
        emissiveIntensity: 0.12
      });
      const led = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 16), mat);
      led.position.set(-1.05 + i * 0.7, 0.03, 5.55);
      table.add(led);
      this._multLedMats.push(mat);
    }

    // 3 Pop Bumpers
    for (const b of this._bumpers) {
      const g = new THREE.Group();
      g.position.set(b.x, 0, b.z);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(b.r * 0.92, b.r * 1.02, 0.48, 28),
        new THREE.MeshStandardMaterial({ color: 0x161233, roughness: 0.3, metalness: 0.7 })
      );
      base.position.y = 0.24;
      base.castShadow = true;
      g.add(base);

      const ringMat = new THREE.MeshStandardMaterial({
        color: b.color,
        emissive: b.color,
        emissiveIntensity: 2.0,
        roughness: 0.2
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(b.r * 0.92, 0.11, 12, 30), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.42;
      g.add(ring);

      const capMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: b.color,
        emissiveIntensity: 0.85,
        roughness: 0.15,
        metalness: 0.5
      });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.72, b.r * 0.88, 0.22, 24), capMat);
      cap.position.y = 0.62;
      cap.castShadow = true;
      g.add(cap);

      table.add(g);
      b.group = g;
      b.ringMat = ringMat;
      b.capMat = capMat;
    }

    // Corner deflector posts
    for (const p of this._posts) {
      const mat = new THREE.MeshStandardMaterial({
        color: p.color,
        emissive: p.color,
        emissiveIntensity: 1.4,
        roughness: 0.2
      });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r * 1.1, 0.65, 16), mat);
      mesh.position.set(p.x, 0.33, p.z);
      table.add(mesh);
      p.mat = mat;
    }

    // Slingshots
    for (const s of this._slings) {
      const shape = new THREE.Shape();
      shape.moveTo(s.ax, -s.az);
      shape.lineTo(s.bx, -s.bz);
      shape.lineTo(s.cx, -s.cz);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.56, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x161238,
        emissive: s.color,
        emissiveIntensity: 0.7,
        roughness: 0.25,
        metalness: 0.4
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.04;
      mesh.castShadow = true;
      table.add(mesh);
      s.mat = mat;

      // Chrome corner pins on slingshot
      for (const [px, pz] of [[s.ax, s.az], [s.bx, s.bz], [s.cx, s.cz]]) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.72, 14), chromeMat);
        pin.position.set(px, 0.36, pz);
        table.add(pin);
      }
    }

    // Drop Target Banks
    for (const t of this._targets) {
      const len = Math.hypot(t.bx - t.ax, t.bz - t.az);
      const mat = new THREE.MeshStandardMaterial({
        color: t.color,
        emissive: t.color,
        emissiveIntensity: 1.65,
        roughness: 0.2
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.62, 0.18), mat);
      mesh.position.set((t.ax + t.bx) * 0.5, 0.32, (t.az + t.bz) * 0.5);
      mesh.rotation.y = -Math.atan2(t.bz - t.az, t.bx - t.ax);
      mesh.castShadow = true;
      table.add(mesh);
      t.mesh = mesh;
      t.mat = mat;
    }

    // Floating holographic HYPER CORE at (0, 0.9)
    const holoMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0xa855f7,
      emissiveIntensity: 2.0,
      roughness: 0.1,
      metalness: 0.5,
      transparent: true,
      opacity: 0.85
    });
    const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.07, 12, 32), holoMat);
    holoRing.rotation.x = Math.PI / 2;
    holoRing.position.set(0, 0.09, 0.9);
    table.add(holoRing);
    this._holoRing = holoRing;

    const holoCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), holoMat);
    holoCore.position.set(0, 1.35, 0.9);
    table.add(holoCore);
    this._holoCore = holoCore;

    // 3D Flippers
    for (const f of this._flippers) {
      const g = new THREE.Group();
      g.position.set(f.px, 0.34, f.pz);

      const dir = f.side < 0 ? 1 : -1;
      const fShape = new THREE.Shape();
      fShape.absarc(0, 0, f.rBase, Math.PI * 0.5, Math.PI * 1.5, dir < 0);
      fShape.absarc(dir * f.len, 0, f.rTip, -Math.PI * 0.5, Math.PI * 0.5, dir < 0);
      fShape.closePath();

      const fGeo = new THREE.ExtrudeGeometry(fShape, {
        depth: 0.5,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2
      });
      fGeo.rotateX(Math.PI / 2);
      fGeo.translate(0, 0.25, 0);

      const fColor = f.side < 0 ? 0x00f0ff : 0xff2a85;
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x16173a,
        emissive: fColor,
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.45
      });
      const body = new THREE.Mesh(fGeo, bodyMat);
      body.castShadow = true;
      g.add(body);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.62, 16), chromeMat);
      g.add(cap);

      g.rotation.y = f.side < 0 ? -f.angle : f.angle;
      table.add(g);
      f.group = g;
    }

    // 3D Spring Plunger in Shooter Lane
    const plungerGroup = new THREE.Group();
    plungerGroup.position.set(6.1, 0.36, 9.45);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.2, 12), chromeMat);
    rod.rotation.x = Math.PI / 2;
    rod.position.z = 1.1;
    plungerGroup.add(rod);

    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffbe0b,
      emissive: 0xffbe0b,
      emissiveIntensity: 1.4,
      roughness: 0.2
    });
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.22, 16), headMat);
    head.rotation.x = Math.PI / 2;
    plungerGroup.add(head);
    table.add(plungerGroup);
    this._plungerMeshGroup = plungerGroup;

    // Spring coils behind plunger
    this._plungerCoils = [];
    for (let i = 0; i < 6; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 8, 16), chromeMat);
      coil.position.set(6.1, 0.36, 9.75 + i * 0.14);
      table.add(coil);
      this._plungerCoils.push(coil);
    }
  }

  _buildSparkSystem(THREE, scene) {
    const count = 90;
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(inst);
    this._sparkMesh = inst;
    this._sparkDummy = new THREE.Object3D();
    this._sparks = [];
    for (let i = 0; i < count; i++) {
      this._sparks.push({ active: false, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 });
      this._sparkDummy.position.set(0, -10, 0);
      this._sparkDummy.scale.setScalar(0.001);
      this._sparkDummy.updateMatrix();
      inst.setMatrixAt(i, this._sparkDummy.matrix);
      inst.setColorAt(i, new THREE.Color(0x00f0ff));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }

  _spawnSparks(x, z, colorHex, amount = 14) {
    if (!this._sparkMesh || !this._THREE) return;
    const col = new this._THREE.Color(colorHex);
    let spawned = 0;
    for (let i = 0; i < this._sparks.length && spawned < amount; i++) {
      const sp = this._sparks[i];
      if (!sp.active) {
        const a = Math.random() * Math.PI * 2;
        const spd = 4 + Math.random() * 10;
        sp.active = true;
        sp.x = x;
        sp.y = 0.45;
        sp.z = z;
        sp.vx = Math.cos(a) * spd;
        sp.vy = 2.8 + Math.random() * 5.0;
        sp.vz = Math.sin(a) * spd;
        sp.maxLife = 0.25 + Math.random() * 0.25;
        sp.life = sp.maxLife;
        this._sparkMesh.setColorAt(i, col);
        spawned++;
      }
    }
    if (spawned > 0 && this._sparkMesh.instanceColor) {
      this._sparkMesh.instanceColor.needsUpdate = true;
    }
  }

  _createBallMesh(isBonus = false) {
    if (!this._THREE || !this._tableGroup) return null;
    const THREE = this._THREE;
    const group = new THREE.Group();
    const ballMat = new THREE.MeshStandardMaterial({
      color: isBonus ? 0xffe082 : 0xeef6ff,
      emissive: isBonus ? 0xffbe0b : 0x22d3ee,
      emissiveIntensity: isBonus ? 0.55 : 0.25,
      roughness: 0.08,
      metalness: 0.96
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(this._BALL_R, 24, 24), ballMat);
    sphere.castShadow = true;
    group.add(sphere);

    // Subtle trailing ghost spheres
    const trail = [];
    const trailColor = isBonus ? 0xffbe0b : 0x00f0ff;
    for (let i = 0; i < 6; i++) {
      const tMat = new THREE.MeshBasicMaterial({
        color: trailColor,
        transparent: true,
        opacity: (0.28 * (6 - i)) / 6
      });
      const tMesh = new THREE.Mesh(new THREE.SphereGeometry(this._BALL_R * (0.72 - i * 0.09), 10, 10), tMat);
      tMesh.position.set(0, -10, 0);
      this._tableGroup.add(tMesh);
      trail.push(tMesh);
    }

    this._tableGroup.add(group);
    return { group, trail, history: [] };
  }

  _clearAllBalls() {
    for (const b of this._balls) {
      this._disposeBallVisual(b);
    }
    this._balls = [];
  }

  _disposeBallVisual(b) {
    if (!b || !b.visual) return;
    if (this._tableGroup) {
      this._tableGroup.remove(b.visual.group);
      for (const tm of b.visual.trail) {
        this._tableGroup.remove(tm);
        tm.geometry.dispose();
        tm.material.dispose();
      }
    }
    b.visual.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    b.visual = null;
  }

  _spawnBall(inShooter = true, isBonus = false) {
    const visual = this._createBallMesh(isBonus);
    const ball = {
      x: inShooter ? 6.1 : 0.0,
      z: inShooter ? 9.04 : -6.2,
      vx: inShooter ? 0 : (Math.random() - 0.5) * 6,
      vz: inShooter ? 0 : 4.0,
      inShooter,
      isBonus,
      stuckTimer: 0,
      lastX: inShooter ? 6.1 : 0.0,
      lastZ: inShooter ? 9.04 : -6.2,
      coreCd: 0,
      visual
    };
    if (visual) {
      visual.group.position.set(ball.x, this._BALL_R, ball.z);
    }
    this._balls.push(ball);
    return ball;
  }

  _spawnVisualDemoBall() {
    this._clearAllBalls();
    this._spawnBall(true, false);
  }

  // =========================================================================
  // GAME LIFECYCLE & EVENTS
  // =========================================================================
  _bindEvents() {
    const on = (el, evt, fn, opts) => {
      if (!el) return;
      el.addEventListener(evt, fn, opts);
      this._cleanups.push(() => el.removeEventListener(evt, fn, opts));
    };

    on(this._dom.btnPlay, 'click', () => {
      this._unlockAudio();
      if (!this._sceneReady) {
        this._pendingStart = true;
        if (this._dom.btnPlayText) this._dom.btnPlayText.textContent = '…';
        return;
      }
      if (this._mode === 'paused') {
        this._resumeGame();
      } else {
        this._startNewGame();
      }
    });

    on(this._dom.btnReset, 'click', () => {
      this._unlockAudio();
      if (!this._sceneReady) {
        this._pendingStart = true;
        return;
      }
      this._startNewGame();
    });

    on(this._dom.btnPause, 'click', () => {
      if (this._mode === 'playing') this._pauseGame();
      else if (this._mode === 'paused') this._resumeGame();
    });

    on(this._dom.btnSound, 'click', () => {
      this._soundEnabled = !this._soundEnabled;
      this._dom.soundIcon.classList.toggle('alt', !this._soundEnabled);
      if (this._soundEnabled) this._unlockAudio();
    });

    on(this._dom.btnCam, 'click', () => {
      this._camMode = (this._camMode + 1) % 3;
      this._showCallout(this.ui.camera_alt + ' ' + (this._camMode + 1) + '/3', false);
      this._handleResize();
    });

    // Hold-button bindings for touch & mouse
    const bindHold = (btn, onDown, onUp) => {
      const down = (e) => {
        e.preventDefault();
        this._unlockAudio();
        btn.classList.add('pb-pressed');
        onDown();
      };
      const up = (e) => {
        if (e) e.preventDefault();
        btn.classList.remove('pb-pressed');
        onUp();
      };
      on(btn, 'pointerdown', down);
      on(btn, 'pointerup', up);
      on(btn, 'pointercancel', up);
      on(btn, 'pointerleave', up);
    };

    bindHold(this._dom.btnLeft, () => this._setFlipper('left', true), () => this._setFlipper('left', false));
    bindHold(this._dom.btnRight, () => this._setFlipper('right', true), () => this._setFlipper('right', false));
    bindHold(this._dom.btnLaunch, () => { this._input.plunger = true; }, () => { this._input.plunger = false; });

    on(this._dom.btnNudge, 'pointerdown', (e) => {
      e.preventDefault();
      this._unlockAudio();
      this._dom.btnNudge.classList.add('pb-pressed');
      this._triggerNudge();
    });
    const releaseNudge = () => this._dom.btnNudge.classList.remove('pb-pressed');
    on(this._dom.btnNudge, 'pointerup', releaseNudge);
    on(this._dom.btnNudge, 'pointercancel', releaseNudge);
    on(this._dom.btnNudge, 'pointerleave', releaseNudge);

    // Direct touch/click on left or right half of the 3D playfield
    const activeStagePointers = new Map();
    on(this._dom.stage, 'pointerdown', (e) => {
      if (this._mode !== 'playing') return;
      if (!this._renderer || e.target !== this._renderer.domElement) return;
      e.preventDefault();
      this._unlockAudio();
      const rect = this._dom.stage.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      // If ball is waiting in shooter and user taps far right bottom corner, pull plunger
      const shooterBall = this._balls.find((b) => b.inShooter && b.z > 7.5);
      if (shooterBall && relX > 0.78) {
        activeStagePointers.set(e.pointerId, 'plunger');
        this._input.plunger = true;
        this._dom.btnLaunch.classList.add('pb-pressed');
        return;
      }
      const side = relX < 0.5 ? 'left' : 'right';
      activeStagePointers.set(e.pointerId, side);
      this._setFlipper(side, true);
    });
    const releaseStagePtr = (e) => {
      const role = activeStagePointers.get(e.pointerId);
      if (!role) return;
      activeStagePointers.delete(e.pointerId);
      if (role === 'plunger') {
        this._input.plunger = false;
        this._dom.btnLaunch.classList.remove('pb-pressed');
      } else {
        // Only release if no other pointer holds same side
        let stillHeld = false;
        for (const r of activeStagePointers.values()) {
          if (r === role) stillHeld = true;
        }
        if (!stillHeld) this._setFlipper(role, false);
      }
    };
    on(this._dom.stage, 'pointerup', releaseStagePtr);
    on(this._dom.stage, 'pointercancel', releaseStagePtr);

    // Keyboard controls
    const onKeyDown = (e) => {
      if (this._disposed) return;
      const code = e.code;
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(code)) {
        if (this._mode === 'playing') e.preventDefault();
      }
      if (e.repeat) return;

      if (code === 'KeyP' || code === 'Escape') {
        if (this._mode === 'playing') this._pauseGame();
        else if (this._mode === 'paused') this._resumeGame();
        return;
      }
      if (this._mode !== 'playing') {
        if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          this._unlockAudio();
          if (!this._sceneReady) {
            this._pendingStart = true;
            return;
          }
          if (this._mode === 'paused') this._resumeGame();
          else this._startNewGame();
        }
        return;
      }
      this._unlockAudio();
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'KeyZ' || code === 'ShiftLeft') {
        this._setFlipper('left', true);
      } else if (code === 'ArrowRight' || code === 'KeyD' || code === 'Slash' || code === 'ShiftRight') {
        this._setFlipper('right', true);
      } else if (code === 'Space' || code === 'ArrowDown' || code === 'Enter') {
        this._input.plunger = true;
        this._dom.btnLaunch.classList.add('pb-pressed');
      } else if (code === 'ArrowUp' || code === 'KeyW') {
        this._triggerNudge();
      }
    };

    const onKeyUp = (e) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'KeyZ' || code === 'ShiftLeft') {
        this._setFlipper('left', false);
      } else if (code === 'ArrowRight' || code === 'KeyD' || code === 'Slash' || code === 'ShiftRight') {
        this._setFlipper('right', false);
      } else if (code === 'Space' || code === 'ArrowDown' || code === 'Enter') {
        this._input.plunger = false;
        this._dom.btnLaunch.classList.remove('pb-pressed');
      }
    };

    on(window, 'keydown', onKeyDown);
    on(window, 'keyup', onKeyUp);
    on(window, 'blur', () => {
      this._setFlipper('left', false);
      this._setFlipper('right', false);
      this._input.plunger = false;
    });

    // Pause animation & audio cleanly when tab/panel is hidden
    on(document, 'visibilitychange', () => {
      if (document.hidden) {
        this._stopLoop();
        this._setActiveFlag(false);
      } else if (!this._disposed) {
        this._lastTime = performance.now();
        if (this._mode === 'playing') this._setActiveFlag(true);
        this._startLoop();
      }
    });
  }

  _setFlipper(side, pressed) {
    const was = this._input[side];
    this._input[side] = pressed;
    const btn = side === 'left' ? this._dom.btnLeft : this._dom.btnRight;
    if (btn) btn.classList.toggle('pb-pressed', pressed);
    if (pressed && !was && this._mode === 'playing' && !this._tilted) {
      this._playSound('flipper');
    }
  }

  _startNewGame() {
    if (!this._sceneReady) {
      this._pendingStart = true;
      return;
    }
    this._score = 0;
    this._displayScore = 0;
    this._ballsLeft = 3;
    this._mult = 1;
    this._maxMult = 1;
    this._hyperCharge = 0;
    this._multiballActive = false;
    this._ballSaveTimer = 0;
    this._skillShotTimer = 0;
    this._tilted = false;
    this._nudgeCount = 0;
    this._nudgeCooldown = 0;
    this._plungerPull = 0;
    this._plungerHoldTime = 0;
    this._input.left = false;
    this._input.right = false;
    this._input.plunger = false;

    for (const l of this._lanes) l.lit = false;
    for (const t of this._targets) {
      t.down = false;
      t.dropAnim = 0;
    }
    this._bankResetTimers = { left: 0, right: 0 };

    this._clearAllBalls();
    this._spawnBall(true, false);

    this._mode = 'playing';
    this._dom.overlay.classList.add('pb-hidden');
    this._dom.pauseIcon.classList.remove('alt');
    this._dom.btnPlayText.textContent = this.ui.play;
    this._setActiveFlag(true);
    this._updateHud(true);
    this._showCallout(this.ui.ball + ' 1 — ' + this.ui.launch, false);
    this._playSound('start');
  }

  _pauseGame() {
    if (this._mode !== 'playing') return;
    this._mode = 'paused';
    this._setActiveFlag(false);
    this._dom.pauseIcon.classList.add('alt');
    this._dom.overlayBadge.textContent = 'NEON HYPERBALL';
    this._dom.overlayTitle.textContent = this.ui.pause;
    this._dom.overlaySub.textContent = this.ui.score + ' · ' + this._score.toLocaleString();
    this._dom.overlayStats.classList.add('pb-hidden');
    this._dom.btnPlayText.textContent = this.ui.resume;
    this._dom.overlay.classList.remove('pb-hidden');
  }

  _resumeGame() {
    if (this._mode !== 'paused') return;
    this._mode = 'playing';
    this._lastTime = performance.now();
    this._setActiveFlag(true);
    this._dom.pauseIcon.classList.remove('alt');
    this._dom.overlay.classList.add('pb-hidden');
  }

  _gameOver() {
    this._mode = 'gameover';
    this._setActiveFlag(false);
    if (this._score > this._highScore) {
      this._highScore = this._score;
      this._saveHighScore(this._highScore);
    }
    this._updateHud(true);
    this._dom.overlayBadge.textContent = 'NEON HYPERBALL';
    this._dom.overlayTitle.textContent = this.ui.game_over;
    this._dom.overlaySub.textContent = this._score >= this._highScore && this._score > 0
      ? '🏆 ' + this.ui.high_score
      : this.ui.goal;
    this._dom.statScore.textContent = this._score.toLocaleString();
    this._dom.statBest.textContent = this._highScore.toLocaleString();
    this._dom.statMult.textContent = this._maxMult + 'x';
    this._dom.overlayStats.classList.remove('pb-hidden');
    this._dom.btnPlayText.textContent = this.ui.play_again;
    this._dom.overlay.classList.remove('pb-hidden');
    this._playSound('gameover');
  }

  _triggerNudge() {
    if (this._mode !== 'playing' || this._tilted || this._nudgeCooldown > 0) return;
    this._nudgeCooldown = 0.35;
    this._nudgeCount += 1;
    this._nudgeDecayTimer = 4.0;
    this._camShake = 0.42;
    this._tableNudgeX = (Math.random() < 0.5 ? -1 : 1) * 0.24;
    this._tableNudgeZ = -0.18;
    this._playSound('nudge');

    if (this._nudgeCount >= 3) {
      this._tilted = true;
      this._input.left = false;
      this._input.right = false;
      this._showCallout(this.ui.tilt_flippers_locked, true);
      this._playSound('tilt');
      return;
    }

    if (this._nudgeCount === 2) {
      this._showCallout(this.ui.nudge_tilt_warning, true);
    } else {
      this._showCallout(this.ui.nudge, false);
    }

    for (const b of this._balls) {
      if (!b.inShooter) {
        b.vx += (Math.random() - 0.5) * 4.5;
        b.vz -= 2.8;
      }
    }
  }

  _addScore(basePoints, hyperGain = 0) {
    const bonusMult = this._multiballActive ? 2 : 1;
    const pts = Math.round(basePoints * this._mult * bonusMult);
    this._score += pts;
    if (this._score > this._highScore) {
      this._highScore = this._score;
      this._saveHighScore(this._highScore);
    }
    if (hyperGain > 0 && !this._multiballActive) {
      this._hyperCharge = Math.min(100, this._hyperCharge + hyperGain);
      if (this._hyperCharge >= 100) {
        this._activateMultiball();
      }
    }
  }

  _activateMultiball() {
    this._multiballActive = true;
    this._hyperCharge = 100;
    this._ballSaveTimer = Math.max(this._ballSaveTimer, 10.0);
    this._camShake = 0.5;
    this._showCallout('HYPER MULTIBALL! 2× ' + this.ui.points, true);
    this._playSound('multiball');
    const bonusBall = this._spawnBall(false, true);
    bonusBall.x = 0;
    bonusBall.z = -5.6;
    bonusBall.vx = (Math.random() < 0.5 ? -1 : 1) * 6.5;
    bonusBall.vz = 3.5;
    this._spawnSparks(0, -5.6, 0xffbe0b, 26);
  }

  _showCallout(text, hot = false) {
    const el = this._dom.callout;
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('pb-hot', Boolean(hot));
    el.classList.add('pb-show');
    clearTimeout(this._calloutTimer);
    this._calloutTimer = window.setTimeout(() => {
      if (!this._disposed && this._dom.callout) {
        this._dom.callout.classList.remove('pb-show');
      }
    }, 1550);
  }

  _updateHud(force = false) {
    if (!this._dom) return;
    if (force) {
      this._displayScore = this._score;
    } else if (this._displayScore < this._score) {
      this._displayScore += Math.ceil((this._score - this._displayScore) * 0.25);
    }
    this._dom.score.textContent = this._displayScore.toLocaleString();
    this._dom.highScore.textContent = this._highScore.toLocaleString();
    this._dom.mult.textContent = (this._mult * (this._multiballActive ? 2 : 1)) + 'x';

    const pct = Math.round(this._hyperCharge);
    this._dom.hyperFill.style.width = pct + '%';
    this._dom.hyperLabel.textContent = this._multiballActive ? '2×' : pct + '%';

    // Render ball pips only when count changes
    if (force || this._lastRenderedBalls !== this._ballsLeft) {
      this._lastRenderedBalls = this._ballsLeft;
      this._dom.balls.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        const pip = document.createElement('span');
        pip.className = 'pb-ball-pip' + (i >= this._ballsLeft ? ' pb-spent' : '');
        this._dom.balls.appendChild(pip);
      }
    }
  }

  // =========================================================================
  // PHYSICS STEPPING (High-frequency substeps)
  // =========================================================================
  _stepSimulation(dt) {
    this._elapsed += dt;
    if (this._nudgeCooldown > 0) this._nudgeCooldown = Math.max(0, this._nudgeCooldown - dt);
    if (this._nudgeDecayTimer > 0) {
      this._nudgeDecayTimer -= dt;
      if (this._nudgeDecayTimer <= 0) this._nudgeCount = 0;
    }
    if (this._ballSaveTimer > 0) this._ballSaveTimer = Math.max(0, this._ballSaveTimer - dt);
    if (this._skillShotTimer > 0) this._skillShotTimer = Math.max(0, this._skillShotTimer - dt);

    // Drop target bank auto-reset timers
    for (const bank of ['left', 'right']) {
      if (this._bankResetTimers[bank] > 0) {
        this._bankResetTimers[bank] -= dt;
        if (this._bankResetTimers[bank] <= 0) {
          for (const t of this._targets) {
            if (t.bank === bank) t.down = false;
          }
        }
      }
    }

    // Plunger charging & launching
    const waitingBall = this._balls.find((b) => b.inShooter && b.z > 7.4);
    if (this._input.plunger && waitingBall) {
      this._plungerHoldTime += dt;
      this._plungerPull = Math.min(1, this._plungerPull + dt * 1.15);
      this._plungerWasPressed = true;
      this._dom.plungerMeter.classList.add('pb-active');
      this._dom.plungerFill.style.height = Math.round(this._plungerPull * 100) + '%';
    } else if (this._plungerWasPressed) {
      this._plungerWasPressed = false;
      this._dom.plungerMeter.classList.remove('pb-active');
      if (waitingBall) {
        const effPull = this._plungerPull < 0.18 ? 0.72 : this._plungerPull;
        waitingBall.vz = -(24.8 + effPull * 9.5 + (Math.random() - 0.5) * 0.6);
        waitingBall.vx = 0;
        this._ballSaveTimer = 8.0;
        this._skillShotTimer = 3.0;
        this._playSound('launch');
      }
      this._plungerPull = 0;
      this._plungerHoldTime = 0;
      this._dom.plungerFill.style.height = '0%';
    } else {
      this._plungerPull = Math.max(0, this._plungerPull - dt * 6);
      this._dom.plungerMeter.classList.remove('pb-active');
    }

    const SUBSTEPS = 8;
    const h = dt / SUBSTEPS;

    for (let s = 0; s < SUBSTEPS; s++) {
      // Update flippers
      for (const f of this._flippers) {
        const active = !this._tilted && (f.side < 0 ? this._input.left : this._input.right);
        const target = active ? f.upAngle : f.restAngle;
        const speed = active ? 16.5 : 11.5;
        const diff = target - f.angle;
        const maxStep = speed * h;
        const prev = f.angle;
        if (Math.abs(diff) <= maxStep) {
          f.angle = target;
        } else {
          f.angle += Math.sign(diff) * maxStep;
        }
        f.omega = (f.angle - prev) / h;
      }

      // Update balls
      for (const b of this._balls) {
        b.vz += this._GRAVITY * h;
        b.vx *= 0.9994;
        b.vz *= 0.9994;
        b.x += b.vx * h;
        b.z += b.vz * h;

        // Shooter plunger floor
        if (b.inShooter) {
          const floorZ = 9.4 + this._plungerPull * 0.95 - this._BALL_R;
          if (b.z > floorZ && b.x > 5.5) {
            b.z = floorZ;
            if (b.vz > 0) b.vz = -b.vz * 0.25;
          }
          // Check if ball cleanly exited the shooter lane past the one-way gate
          const gateX = 5.5 - 0.85 * Math.max(0, -5.0 - b.z) / 4.505;
          if (b.x < gateX - 0.48) {
            b.inShooter = false;
          }
        } else {
          // Collide with one-way gate so ball never re-enters shooter lane
          this._collideSegment(b, this._gateWall.ax, this._gateWall.az, this._gateWall.bx, this._gateWall.bz, this._gateWall.e, 0, this._gateWall.r);
        }

        // Static walls
        for (const w of this._walls) {
          this._collideSegment(b, w.ax, w.az, w.bx, w.bz, w.e, 0, w.r);
        }

        // Pop Bumpers
        for (let bi = 0; bi < this._bumpers.length; bi++) {
          const bmp = this._bumpers[bi];
          if (this._collideCircle(b, bmp.x, bmp.z, bmp.r, 0.8, bmp.kick)) {
            bmp.flash = 1.0;
            this._flashLights[bi].userData.boost = 26;
            this._camShake = Math.max(this._camShake, 0.12);
            this._addScore(bmp.points, 5);
            this._spawnSparks(bmp.x, bmp.z, bmp.color, 12);
            this._playSound('bumper', bi);
          }
        }

        // Upper corner deflector posts
        for (const p of this._posts) {
          if (this._collideCircle(b, p.x, p.z, p.r, 0.85, 7.5)) {
            p.flash = 1.0;
            this._addScore(75, 2);
            this._spawnSparks(p.x, p.z, p.color, 6);
            this._playSound('post');
          }
        }

        // Slingshots
        for (const sl of this._slings) {
          // Active hypotenuse kicker edge (A -> C)
          if (this._collideSegment(b, sl.ax, sl.az, sl.cx, sl.cz, 0.85, 8.2, 0.14)) {
            sl.flash = 1.0;
            this._camShake = Math.max(this._camShake, 0.1);
            this._addScore(120, 4);
            this._spawnSparks((sl.ax + sl.cx) * 0.5, (sl.az + sl.cz) * 0.5, sl.color, 10);
            this._playSound('sling');
          }
          this._collideSegment(b, sl.ax, sl.az, sl.bx, sl.bz, 0.5, 0, 0.14);
          this._collideSegment(b, sl.bx, sl.bz, sl.cx, sl.cz, 0.5, 0, 0.14);
        }

        // Drop Targets
        for (const t of this._targets) {
          if (t.down) continue;
          if (this._collideSegment(b, t.ax, t.az, t.bx, t.bz, 0.72, 2.0, 0.1)) {
            t.down = true;
            this._addScore(500, 9);
            this._spawnSparks((t.ax + t.bx) * 0.5, (t.az + t.bz) * 0.5, t.color, 14);
            this._playSound('target', t.index);
            this._checkBankComplete(t.bank);
          }
        }

        // Flippers
        for (const f of this._flippers) {
          this._collideFlipper(b, f);
        }

        // Clamp max ball speed
        const spd = Math.hypot(b.vx, b.vz);
        if (spd > this._MAX_SPEED) {
          const k = this._MAX_SPEED / spd;
          b.vx *= k;
          b.vz *= k;
        }
      }

      // Ball-to-ball collisions during Multiball
      for (let i = 0; i < this._balls.length; i++) {
        for (let j = i + 1; j < this._balls.length; j++) {
          const b1 = this._balls[i];
          const b2 = this._balls[j];
          const dx = b2.x - b1.x;
          const dz = b2.z - b1.z;
          const dSq = dx * dx + dz * dz;
          const minD = this._BALL_R * 2;
          if (dSq < minD * minD && dSq > 1e-8) {
            const d = Math.sqrt(dSq);
            const nx = dx / d;
            const nz = dz / d;
            const ov = (minD - d) * 0.5;
            b1.x -= nx * ov; b1.z -= nz * ov;
            b2.x += nx * ov; b2.z += nz * ov;
            const rvn = (b2.vx - b1.vx) * nx + (b2.vz - b1.vz) * nz;
            if (rvn < 0) {
              const imp = -0.92 * rvn;
              b1.vx -= nx * imp; b1.vz -= nz * imp;
              b2.vx += nx * imp; b2.vz += nz * imp;
              this._playSound('post');
            }
          }
        }
      }
    }

    // Sensors, watchdog & drain check (once per frame)
    for (const st of this._inlaneStars) {
      if (st.cd > 0) st.cd = Math.max(0, st.cd - dt);
    }

    for (let i = this._balls.length - 1; i >= 0; i--) {
      const b = this._balls[i];
      if (b.coreCd > 0) b.coreCd = Math.max(0, b.coreCd - dt);

      // Top rollover lanes N-E-O
      for (const lane of this._lanes) {
        const d = Math.hypot(b.x - lane.x, b.z - lane.z);
        if (d < lane.r && !lane.lit) {
          lane.lit = true;
          this._addScore(300, 8);
          this._spawnSparks(lane.x, lane.z, lane.color, 10);
          this._playSound('lane');
          if (this._skillShotTimer > 0) {
            this._skillShotTimer = 0;
            this._addScore(1500, 15);
            this._showCallout('★ +1500', true);
          }
          this._checkAllLanesLit();
        }
      }

      // Inlane bonus stars
      for (const st of this._inlaneStars) {
        if (st.cd <= 0 && Math.hypot(b.x - st.x, b.z - st.z) < st.r + this._BALL_R) {
          st.cd = 0.8;
          st.flash = 1.0;
          this._addScore(250, 6);
          this._playSound('lane');
        }
      }

      // Center HYPER CORE pass-through sensor
      const hc = this._hyperCoreSensor;
      if (b.coreCd <= 0 && Math.hypot(b.x - hc.x, b.z - hc.z) < hc.r) {
        b.coreCd = 0.65;
        hc.spinSpeed = 12.0;
        hc.flash = 1.0;
        this._flashLights[3].userData.boost = 28;
        this._addScore(350, 14);
        this._spawnSparks(hc.x, hc.z, 0xc084fc, 14);
        this._playSound('core');
      }

      // Anti-stuck watchdog
      if (!b.inShooter) {
        const moved = Math.hypot(b.x - b.lastX, b.z - b.lastZ);
        if (moved < 0.05) {
          b.stuckTimer += dt;
          if (b.stuckTimer > 1.6) {
            b.vx += (Math.random() - 0.5) * 8;
            b.vz -= 6.5;
            b.stuckTimer = 0;
          }
        } else {
          b.stuckTimer = 0;
          b.lastX = b.x;
          b.lastZ = b.z;
        }
      }

      // Drain detection
      if (!b.inShooter && b.z > 10.65) {
        this._handleBallDrained(i);
      }
    }
  }

  _checkBankComplete(bank) {
    const bankTargets = this._targets.filter((t) => t.bank === bank);
    if (bankTargets.every((t) => t.down)) {
      this._mult = Math.min(5, this._mult + 1);
      this._maxMult = Math.max(this._maxMult, this._mult);
      this._addScore(2500, 22);
      this._camShake = 0.3;
      this._showCallout(this.ui.chain + ' ' + this._mult + 'X', true);
      this._playSound('jackpot');
      this._bankResetTimers[bank] = 0.85;
    }
  }

  _checkAllLanesLit() {
    if (this._lanes.every((l) => l.lit)) {
      this._mult = Math.min(5, this._mult + 1);
      this._maxMult = Math.max(this._maxMult, this._mult);
      this._addScore(2000, 20);
      this._showCallout('N-E-O BONUS! ' + this._mult + 'X', true);
      this._playSound('jackpot');
      for (const l of this._lanes) l.lit = false;
    }
  }

  _handleBallDrained(index) {
    const b = this._balls[index];
    this._disposeBallVisual(b);
    this._balls.splice(index, 1);

    // If another ball is still active (Multiball)
    if (this._balls.length > 0) {
      if (this._balls.length === 1 && this._multiballActive) {
        this._multiballActive = false;
        this._hyperCharge = 0;
      }
      return;
    }

    // Ball Save grace period
    if (this._ballSaveTimer > 0 && !this._tilted) {
      this._ballSaveTimer = 0;
      this._multiballActive = false;
      const saved = this._spawnBall(true, false);
      saved.vz = -29.5;
      this._showCallout(this.ui.ball_saved_launch_again, true);
      this._playSound('launch');
      return;
    }

    this._playSound('drain');
    this._ballsLeft -= 1;
    this._tilted = false;
    this._nudgeCount = 0;
    this._mult = 1;
    this._multiballActive = false;
    this._hyperCharge = Math.max(0, this._hyperCharge * 0.45);

    if (this._ballsLeft <= 0) {
      this._gameOver();
    } else {
      this._spawnBall(true, false);
      const num = 4 - this._ballsLeft;
      this._showCallout(this.ui.ball + ' ' + num + ' — ' + this.ui.launch, false);
      this._updateHud(true);
    }
  }

  _collideSegment(b, ax, az, bx, bz, e, extraKick, pad) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-8) return false;
    let t = ((b.x - ax) * abx + (b.z - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = b.x - cx;
    const dz = b.z - cz;
    const distSq = dx * dx + dz * dz;
    const minD = this._BALL_R + pad;
    if (distSq < minD * minD && distSq > 1e-10) {
      const d = Math.sqrt(distSq);
      const nx = dx / d;
      const nz = dz / d;
      b.x += nx * (minD - d);
      b.z += nz * (minD - d);
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        const imp = -(1 + e) * vn;
        b.vx += nx * imp;
        b.vz += nz * imp;
        if (extraKick > 0) {
          b.vx += nx * extraKick;
          b.vz += nz * extraKick;
        }
        return true;
      }
    }
    return false;
  }

  _collideCircle(b, cx, cz, cr, e, kickSpeed) {
    const dx = b.x - cx;
    const dz = b.z - cz;
    const distSq = dx * dx + dz * dz;
    const minD = this._BALL_R + cr;
    if (distSq < minD * minD && distSq > 1e-10) {
      const d = Math.sqrt(distSq);
      const nx = dx / d;
      const nz = dz / d;
      b.x += nx * (minD - d);
      b.z += nz * (minD - d);
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        const imp = -(1 + e) * vn;
        b.vx += nx * imp;
        b.vz += nz * imp;
      }
      if (kickSpeed > 0) {
        const newVn = b.vx * nx + b.vz * nz;
        if (newVn < kickSpeed) {
          b.vx += nx * (kickSpeed - newVn);
          b.vz += nz * (kickSpeed - newVn);
        }
      }
      return true;
    }
    return false;
  }

  _collideFlipper(b, f) {
    const cosA = Math.cos(f.angle);
    const sinA = Math.sin(f.angle);
    const tx = f.side < 0 ? f.px + f.len * cosA : f.px - f.len * cosA;
    const tz = f.pz + f.len * sinA;
    const abx = tx - f.px;
    const abz = tz - f.pz;
    const lenSq = abx * abx + abz * abz;
    let t = ((b.x - f.px) * abx + (b.z - f.pz) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = f.px + abx * t;
    const cz = f.pz + abz * t;
    const rf = f.rBase + (f.rTip - f.rBase) * t;
    const dx = b.x - cx;
    const dz = b.z - cz;
    const distSq = dx * dx + dz * dz;
    const minD = this._BALL_R + rf;
    if (distSq < minD * minD && distSq > 1e-10) {
      const d = Math.sqrt(distSq);
      const nx = dx / d;
      const nz = dz / d;
      b.x += nx * (minD - d);
      b.z += nz * (minD - d);

      const vxF = f.side < 0 ? -(cz - f.pz) * f.omega : (cz - f.pz) * f.omega;
      const vzF = f.side < 0 ? (cx - f.px) * f.omega : -(cx - f.px) * f.omega;
      const rvx = b.vx - vxF;
      const rvz = b.vz - vzF;
      const rvn = rvx * nx + rvz * nz;
      if (rvn < 0) {
        const e = 0.45;
        const imp = -(1 + e) * rvn;
        b.vx += nx * imp;
        b.vz += nz * imp;
        if (f.omega < -2.0 && nz < -0.15) {
          const boost = (0.4 + 0.65 * t) * 5.2;
          b.vx += nx * boost;
          b.vz += nz * boost;
        }
      }
      return true;
    }
    return false;
  }

  // =========================================================================
  // VISUAL SYNC & RENDER LOOP
  // =========================================================================
  _syncVisuals(dt) {
    // Table nudge spring recovery
    this._tableNudgeX *= Math.pow(0.001, dt);
    this._tableNudgeZ *= Math.pow(0.001, dt);
    if (this._tableGroup) {
      this._tableGroup.position.set(this._tableNudgeX, 0, this._tableNudgeZ);
    }

    // Flippers
    for (const f of this._flippers) {
      if (f.group) {
        f.group.rotation.y = f.side < 0 ? -f.angle : f.angle;
      }
    }

    // Plunger & spring coils
    if (this._plungerMeshGroup) {
      this._plungerMeshGroup.position.z = 9.45 + this._plungerPull * 0.95;
      for (let i = 0; i < this._plungerCoils.length; i++) {
        const frac = (i + 1) / (this._plungerCoils.length + 1);
        const startZ = 9.65 + this._plungerPull * 0.95;
        const endZ = 10.6;
        this._plungerCoils[i].position.z = startZ + (endZ - startZ) * frac;
      }
    }

    // Balls + trails
    for (const b of this._balls) {
      if (!b.visual) continue;
      b.visual.group.position.set(b.x, this._BALL_R, b.z);
      b.visual.history.unshift({ x: b.x, z: b.z });
      if (b.visual.history.length > 10) b.visual.history.pop();
      for (let i = 0; i < b.visual.trail.length; i++) {
        const h = b.visual.history[Math.min(i + 1, b.visual.history.length - 1)];
        if (h) b.visual.trail[i].position.set(h.x, this._BALL_R * 0.92, h.z);
      }
    }

    // Bumpers pulse & glow
    for (const bmp of this._bumpers) {
      bmp.flash = Math.max(0, bmp.flash - dt * 5.2);
      if (bmp.group) {
        const sc = 1 + bmp.flash * 0.16;
        bmp.group.scale.set(sc, 1 + bmp.flash * 0.12, sc);
        bmp.ringMat.emissiveIntensity = 1.8 + bmp.flash * 3.8;
        bmp.capMat.emissiveIntensity = 0.75 + bmp.flash * 2.5;
      }
    }

    // Slingshot & post flashes
    for (const sl of this._slings) {
      sl.flash = Math.max(0, sl.flash - dt * 5.5);
      if (sl.mat) sl.mat.emissiveIntensity = 0.65 + sl.flash * 3.2;
    }
    for (const p of this._posts) {
      p.flash = Math.max(0, p.flash - dt * 5.5);
      if (p.mat) p.mat.emissiveIntensity = 1.2 + p.flash * 3.0;
    }

    // Drop target recess animation
    for (const t of this._targets) {
      const goal = t.down ? 1 : 0;
      t.dropAnim += (goal - t.dropAnim) * Math.min(1, dt * 16);
      if (t.mesh) {
        t.mesh.position.y = 0.32 - t.dropAnim * 0.56;
        t.mat.emissiveIntensity = t.down ? 0.15 : 1.65;
      }
    }

    // Top rollover lanes
    for (const l of this._lanes) {
      if (l.mat) l.mat.emissiveIntensity = l.lit ? 3.2 : 0.22;
    }
    for (const st of this._inlaneStars) {
      st.flash = Math.max(0, st.flash - dt * 4);
      if (st.mat) st.mat.emissiveIntensity = 0.45 + st.flash * 3.2;
    }

    // Multiplier LEDs
    for (let i = 0; i < this._multLedMats.length; i++) {
      const lit = this._mult >= i + 2;
      this._multLedMats[i].emissiveIntensity = lit ? 2.8 : 0.12;
    }

    // Center holographic HYPER CORE
    const hc = this._hyperCoreSensor;
    hc.spinSpeed = Math.max(1.4, hc.spinSpeed - dt * 6.0);
    hc.flash = Math.max(0, hc.flash - dt * 4.0);
    if (this._holoCore && this._holoRing) {
      this._holoCore.rotation.y += dt * hc.spinSpeed;
      this._holoCore.rotation.x += dt * hc.spinSpeed * 0.5;
      this._holoCore.position.y = 1.32 + Math.sin(this._elapsed * 3.2) * 0.12;
      this._holoRing.material.emissiveIntensity = 1.8 + hc.flash * 3.0 + (this._multiballActive ? 1.2 : 0);
    }

    // Side neon trim pulse during Multiball
    if (this._sideTrimMats.length === 2) {
      const pulse = this._multiballActive ? 2.6 + Math.sin(this._elapsed * 14) * 1.4 : 2.1;
      this._sideTrimMats[0].emissiveIntensity = pulse;
      this._sideTrimMats[1].emissiveIntensity = pulse;
    }

    // Dynamic point flash lights
    for (const l of this._flashLights) {
      l.userData.boost = Math.max(0, l.userData.boost - dt * 70);
      l.intensity = l.userData.baseIntensity + l.userData.boost;
    }

    // Spark particles
    if (this._sparkMesh) {
      let anyUpdated = false;
      for (let i = 0; i < this._sparks.length; i++) {
        const sp = this._sparks[i];
        if (!sp.active) continue;
        sp.life -= dt;
        if (sp.life <= 0) {
          sp.active = false;
          this._sparkDummy.position.set(0, -10, 0);
          this._sparkDummy.scale.setScalar(0.001);
        } else {
          sp.vy -= 14 * dt;
          sp.x += sp.vx * dt;
          sp.y = Math.max(0.1, sp.y + sp.vy * dt);
          sp.z += sp.vz * dt;
          const sc = (sp.life / sp.maxLife) * 1.15;
          this._sparkDummy.position.set(sp.x, sp.y, sp.z);
          this._sparkDummy.scale.setScalar(sc);
          this._sparkDummy.rotation.set(sp.life * 10, sp.life * 12, 0);
        }
        this._sparkDummy.updateMatrix();
        this._sparkMesh.setMatrixAt(i, this._sparkDummy.matrix);
        anyUpdated = true;
      }
      if (anyUpdated) this._sparkMesh.instanceMatrix.needsUpdate = true;
    }

    // Dynamic camera & shake
    this._camShake = Math.max(0, this._camShake - dt * 1.9);
    if (this._camera && this._dom.stage) {
      this._applyCameraFraming(this._dom.stage.clientWidth || 480, this._dom.stage.clientHeight || 640, false, dt);
    }
  }

  _applyCameraFraming(w, h, immediate = false, dt = 0.016) {
    if (!this._camera) return;
    const aspect = Math.max(0.35, w / Math.max(1, h));
    const portraitScale = aspect < 0.88 ? Math.min(1.75, 0.88 / aspect) : 1.0;

    let targetY = 21.8 * portraitScale;
    let targetZ = 18.0 * portraitScale;
    let lookZ = 0.2;

    if (this._camMode === 1) {
      // Dynamic tracking camera
      let avgZ = 0.5;
      if (this._balls.length > 0) {
        avgZ = this._balls.reduce((acc, b) => acc + b.z, 0) / this._balls.length;
      }
      this._camLookZ += (avgZ * 0.28 - this._camLookZ) * Math.min(1, dt * 4.5);
      targetY = 18.6 * portraitScale;
      targetZ = (16.2 + this._camLookZ * 0.55) * portraitScale;
      lookZ = this._camLookZ;
    } else if (this._camMode === 2) {
      // Steep tactical top-down view
      targetY = 27.5 * portraitScale;
      targetZ = 7.2 * portraitScale;
      lookZ = -0.35;
    }

    const sx = (Math.random() - 0.5) * this._camShake * 0.7;
    const sy = (Math.random() - 0.5) * this._camShake * 0.45;

    if (immediate) {
      this._camera.position.set(0.55, targetY, targetZ);
    } else {
      const k = Math.min(1, dt * 6.5);
      this._camera.position.x += (0.55 + sx - this._camera.position.x) * k;
      this._camera.position.y += (targetY + sy - this._camera.position.y) * k;
      this._camera.position.z += (targetZ - this._camera.position.z) * k;
    }
    this._camera.lookAt(0.55, -0.4, lookZ);
  }

  _handleResize() {
    if (this._disposed || !this._renderer || !this._camera || !this._dom.stage) return;
    const w = this._dom.stage.clientWidth;
    const h = this._dom.stage.clientHeight;
    if (!w || !h) return;
    this._camera.aspect = w / h;
    this._camera.updateProjectionMatrix();
    this._renderer.setSize(w, h, false);
    if (this._composer) {
      this._composer.setSize(w, h);
    }
    if (this._bloomPass && typeof this._bloomPass.setSize === 'function') {
      this._bloomPass.setSize(w, h);
    }
    this._applyCameraFraming(w, h, true);
    this._renderFrame();
  }

  _renderFrame() {
    if (!this._renderer || !this._scene || !this._camera) return;
    if (this._composer) {
      try {
        this._composer.render();
        return;
      } catch (_) {
        this._composer = null;
      }
    }
    this._renderer.render(this._scene, this._camera);
  }

  _startLoop() {
    if (this._rafId || this._disposed) return;
    const tick = (now) => {
      if (this._disposed) return;
      this._rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.033, Math.max(0.001, (now - this._lastTime) / 1000));
      this._lastTime = now;

      if (this._mode === 'playing') {
        this._stepSimulation(dt);
        this._updateHud(false);
      } else {
        this._elapsed += dt;
      }
      this._syncVisuals(dt);
      this._renderFrame();
    };
    this._rafId = window.requestAnimationFrame(tick);
  }

  _stopLoop() {
    if (this._rafId) {
      window.cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
  }

  // =========================================================================
  // PROCEDURAL WEBAUDIO ARCADE SYNTH
  // =========================================================================
  _unlockAudio() {
    if (!this._soundEnabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this._audioCtx) this._audioCtx = new AC();
      if (this._audioCtx.state === 'suspended') this._audioCtx.resume();
    } catch (_) {
      // ignore audio context errors
    }
  }

  _playSound(type, idx = 0) {
    if (!this._soundEnabled || !this._audioCtx || this._audioCtx.state !== 'running') return;
    const ctx = this._audioCtx;
    const now = ctx.currentTime;

    const tone = (freq, endFreq, dur, wave, vol, delay = 0) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + delay + dur);
      }
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    };

    if (type === 'flipper') {
      tone(150, 55, 0.055, 'triangle', 0.16);
      tone(420, 180, 0.03, 'square', 0.05);
    } else if (type === 'bumper') {
      const base = [330, 440, 554][idx % 3];
      tone(base, base * 1.9, 0.11, 'sine', 0.16);
      tone(120, 45, 0.08, 'triangle', 0.18);
    } else if (type === 'sling') {
      tone(280, 680, 0.08, 'sawtooth', 0.09);
    } else if (type === 'target') {
      const f = [440, 554, 659][idx % 3];
      tone(f, f * 1.5, 0.12, 'triangle', 0.14);
    } else if (type === 'lane') {
      tone(660, 990, 0.1, 'sine', 0.11);
    } else if (type === 'core') {
      tone(523, 1046, 0.18, 'sine', 0.14);
      tone(784, 1568, 0.18, 'triangle', 0.08, 0.04);
    } else if (type === 'post') {
      tone(520, 320, 0.05, 'sine', 0.06);
    } else if (type === 'launch') {
      tone(160, 740, 0.24, 'sawtooth', 0.1);
    } else if (type === 'nudge') {
      tone(95, 42, 0.09, 'triangle', 0.2);
    } else if (type === 'tilt') {
      tone(180, 70, 0.35, 'sawtooth', 0.16);
    } else if (type === 'drain') {
      tone(340, 95, 0.36, 'sawtooth', 0.12);
    } else if (type === 'start') {
      [392, 523, 659, 784].forEach((f, i) => tone(f, f, 0.11, 'triangle', 0.12, i * 0.07));
    } else if (type === 'jackpot') {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.02, 0.14, 'square', 0.09, i * 0.065));
    } else if (type === 'multiball') {
      [440, 554, 659, 880, 1108, 1318].forEach((f, i) => tone(f, f, 0.16, 'sawtooth', 0.1, i * 0.06));
    } else if (type === 'gameover') {
      [392, 349, 311, 261].forEach((f, i) => tone(f, f * 0.92, 0.22, 'sawtooth', 0.1, i * 0.14));
    }
  }

  // =========================================================================
  // CLEANUP & DISPOSAL
  // =========================================================================
  onDispose() {
    this.localeDisposed = true;
    if (!this._cleanups) return;
    this._disposed = true;
    this._stopLoop();
    this._setActiveFlag(false);
    clearTimeout(this._calloutTimer);

    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    for (const fn of this._cleanups) {
      try { fn(); } catch (_) {}
    }
    this._cleanups = [];

    if (this._audioCtx) {
      try { this._audioCtx.close(); } catch (_) {}
      this._audioCtx = null;
    }

    if (this._composer) {
      try {
        if (Array.isArray(this._composer.passes)) {
          for (const pass of this._composer.passes) {
            if (pass && typeof pass.dispose === 'function') pass.dispose();
          }
        }
        if (typeof this._composer.dispose === 'function') this._composer.dispose();
      } catch (_) {}
      this._composer = null;
      this._bloomPass = null;
    }

    if (this._scene) {
      const disposedTextures = new Set();
      this._scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.map && !disposedTextures.has(m.map)) {
              disposedTextures.add(m.map);
              m.map.dispose();
            }
            if (m.emissiveMap && !disposedTextures.has(m.emissiveMap)) {
              disposedTextures.add(m.emissiveMap);
              m.emissiveMap.dispose();
            }
            m.dispose();
          }
        }
      });
      this._scene = null;
    }

    if (this._renderer) {
      this._renderer.dispose();
      if (this._renderer.domElement && this._renderer.domElement.parentNode) {
        this._renderer.domElement.parentNode.removeChild(this._renderer.domElement);
      }
      this._renderer = null;
    }
  }
}

