class PoleRacing2 extends ControllerInstance {
  settings = { defaultSize: 'dashboard', sizeOptions: [] };
  raceLaps = 1;

  labels = {
    "position": "POSITION",
    "race_time": "RACE TIME",
    "lap": "LAP",
    "gear": "GEAR",
    "graphics_quality": "Graphics quality",
    "quality_high": "HIGH",
    "quality_low": "LOW",
    "speed_up": "Speed up",
    "brake": "Brake",
    "steer": "Steer",
    "on_phone_tilt_to_steer": "On phone: Tilt to steer",
    "preparing_the_3d_circuit": "Preparing the 3D circuit…",
    "camera_alt": "CAMERA",
    "brake_alt": "BRAKE",
    "accelerate": "ACCELERATE",
    "pause_or_resume": "Pause or resume",
    "circuit_map": "Circuit map",
    "steer_to_the_left": "Steer to the left",
    "steer_to_the_right": "Steer to the right",
    "label_3d_racing_circuit_w_accelerates_s_brakes": "3D racing circuit. W accelerates, S brakes, A left, D right. P pause.",
    "cannot_start_3d_graphics_check_that_webgl": "Cannot start 3D graphics. Check that WebGL is available and reload the widget.",
    "go": "GO!",
    "hit_the_guardrail": "HIT THE GUARDRAIL",
    "collision": "COLLISION",
    "last_lap": "LAST LAP",
    "audio_on": "AUDIO: ON",
    "audio_off": "AUDIO: OFF",
    "best_lap": "BEST LAP —",
    "off_track": "OFF TRACK",
    "race_intro": "One lap against seven rivals. Brake before corners and stay on the asphalt.",
    "start_race": "START RACE",
    "pit_stop": "PIT STOP.",
    "the_race_is_paused_resume_when_you": "The race is paused. Resume when you're ready.",
    "resume_the_race": "RESUME THE RACE",
    "victory": "VICTORY!",
    "checkered_flag": "CHECKERED FLAG.",
    "race_again": "RACE AGAIN",
    "audio_not_available_press_audio_to_turn": "Audio not available. Press AUDIO to turn it off and on again.",
    "audio_engine_temporarily_unavailable": "Audio engine temporarily unavailable.",
    "lap_number": "Lap {lap}",
    "fastest_lap": "Best lap: {time}",
    "race_result": "Position {position} of 8 · Race time {time} · Best lap {best}. Ready for another race?"
  };

  onCreate() {
    this.disposed = false;
    this.ready = false;
    this.viewportActive = true;
    this.pageVisible = !document.hidden;
    this.frame = null;
    this.keys = new Set();
    this.touchInputs = new Map();
    this.tiltSteer = 0;
    this.onTilt = event => {
      if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
      const angle = window.screen.orientation?.angle ?? window.orientation ?? 0;
      const rad = Math.PI / 180;
      const beta = event.beta * rad;
      const lateral = Math.cos(beta) * Math.sin(event.gamma * rad) * Math.cos(angle * rad)
                    + Math.sin(beta) * Math.sin(angle * rad);
      if (this.tiltAngle !== angle) {
        this.tiltAngle = angle;
        this.neutralTilt = lateral;
      }
      const delta = lateral - this.neutralTilt;
      this.tiltSteer = Math.sign(delta) * Math.min(1, Math.max(0, Math.abs(delta) - 0.035) / 0.41);
    };
    this.inputListeners = [];
    this.cameraMode = 0;
    this.quality = 'high';
    this.uiClock = 0;
    this.audioEnabled = true;
    this.audioEpoch = 0;
    this.audioVoices = new Set();
    this.audioContext = null;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.container = this.field('viewport').get();
    this.state = { mode: 'intro', speed: 0, progress: 0, lateral: 0, lateralSpeed: 0, steer: 0, time: 0, lap: 1, position: 8, countdown: 3.4, best: null, lapStart: 0, cooldown: 0, message: '', messageTime: 0 };
    this.declare({
      primary: () => { this.requestTilt(); this.primary(); this.unlockAudio(); },
      pause: () => { this.togglePause(); if (this.state.mode !== 'paused') this.unlockAudio(); },
      camera: () => this.changeCamera(),
      audio: () => this.toggleAudio(),
      quality: () => this.toggleQuality()
    });
    this.expose('start', () => this.startRace());
    this.expose('reset', () => this.startRace());
    this.expose('pause', () => { if (['racing','countdown'].includes(this.state.mode)) this.togglePause(); });
    this.expose('resume', () => { if (this.state.mode === 'paused') this.togglePause(); });
    this.expose('setAudioEnabled', value => this.setAudioEnabled(value));
    this.view().on('refresh:inactive', () => { this.viewportActive = false; this.syncActivity(); });
    this.view().on('refresh:active', () => { this.viewportActive = true; this.resize(); this.refreshUI(); this.syncActivity(); });
    this.visibilityHandler = () => { this.pageVisible = !document.hidden; if (this.pageVisible) this.resize(); this.syncActivity(); };
    document.addEventListener('visibilitychange', this.visibilityHandler);
    this.resizeObserver = new ResizeObserver(() => { if (!this.disposed && this.viewportActive && this.pageVisible) this.resize(); });
    this.resizeObserver.observe(this.container);
    this.model().audio_status = '';
    this.refreshUI();
    this.localize().catch(error => console.warn('Pole Racing 2 localization unavailable', error));
    this.loadScene();
  }

  async localize() {
    if (!this.translate) return;
    const defaults = this.labels;
    const entries = await Promise.all(Object.entries(defaults).map(([key, fallback]) => new Promise(resolve => {
      this.translate(key, {scope: 'widget', fallback}).subscribe(value => {
        resolve([key, typeof value === 'string' ? value : fallback]);
      });
    })));
    if (this.disposed) return;
    this.labels = Object.fromEntries(entries);
    for (const element of this.view().get().querySelectorAll('[data-label-text],[data-label-aria]')) {
      const ariaKey = element.getAttribute('data-label-aria');
      if (ariaKey) element.setAttribute('aria-label', this.labels[ariaKey]);
      const textKey = element.getAttribute('data-label-text');
      if (!textKey) continue;
      for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() === defaults[textKey]) {
          node.textContent = node.textContent.replace(defaults[textKey], () => this.labels[textKey]);
          break;
        }
      }
    }
    const model = this.model();
    const statusKey = Object.keys(defaults).find(key => model.audio_status === defaults[key]);
    if (statusKey) model.audio_status = this.labels[statusKey];
    this.refreshUI();
  }

  async loadScene() {
    try {
      const THREE = await import(new URL('assets/js/three/three.module.js', document.baseURI).href);
      if (this.disposed) return;
      this.T = THREE;
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;
      this.container.appendChild(this.renderer.domElement);
      this.renderer.domElement.tabIndex = 0;
      this.renderer.domElement.setAttribute('aria-label', this.labels.label_3d_racing_circuit_w_accelerates_s_brakes);
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#a7cedc');
      this.scene.fog = new THREE.Fog('#b3d0d1', 210, 1250);
      this.camera3d = new THREE.PerspectiveCamera(59, 1, .15, 2200);
      this.cameraPosition = new THREE.Vector3();
      this.lookPosition = new THREE.Vector3();
      this.buildTrack();
      this.buildWorld();
      this.applyQuality();
      this.player = this.makeCar('#ef472e', 7, true);
      this.scene.add(this.player);
      this.opponents = [];
      const colors = ['#1d69ca','#f5b91b','#f4f4e8','#17a79d','#762dc3','#323b50','#e2721e'];
      colors.forEach((color, i) => {
        const car = this.makeCar(color, i + 1);
        this.scene.add(car);
        this.opponents.push({ car, progress: (7 - i) * 11, lateral: (i % 2 ? -1 : 1) * 2.1, baseSpeed: 43 + i * .9, speed: 0, phase: i * 1.7, finished: false });
      });
      this.installInputs();
      this.ready = true;
      this.field('loading').get().style.display = 'none';
      this.buildMap(); this.updateCars(); this.updateCamera(1, true);
      this.resize(); this.refreshUI(); this.syncActivity();
    } catch (error) {
      if (this.disposed) return;
      console.error('Pole Racing 2 could not initialize WebGL', error);
      this.state.mode = 'error';
      this.field('loading').get().textContent = this.labels.cannot_start_3d_graphics_check_that_webgl;
      this.releaseGraphics(); this.refreshUI();
    }
  }

  buildTrack() {
    const T = this.T, points = [];
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2;
      const radius = 1 + .10 * Math.sin(a * 3) + .045 * Math.cos(a * 5);
      points.push(new T.Vector3(Math.cos(a) * 325 * radius, 2 + Math.sin(a * 2) * 1.9 + Math.cos(a * 3) * 1.2, Math.sin(a) * 225 * radius));
    }
    this.curve = new T.CatmullRomCurve3(points, true, 'catmullrom', .5);
    this.curve.arcLengthDivisions = 2200;
    this.length = this.curve.getLength(); this.halfRoad = 7.2;
    this.startOffset = this.length * .056 + 5;

    const asphalt = this.circuitTexture(256, 256, (ctx, random, size) => {
      ctx.fillStyle = '#555657';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 17000; i++) {
        const x = random() * size, y = random() * size;
        const shade = Math.floor(52 + random() * 85);
        ctx.fillStyle = 'rgba(' + shade + ',' + shade + ',' + shade + ',.52)';
        ctx.fillRect(x, y, 1 + random() * 2, 1 + random());
      }
      for (const center of [69, 111, 145, 187]) {
        const rubber = ctx.createLinearGradient(center - 18, 0, center + 18, 0);
        rubber.addColorStop(0, 'rgba(24,22,22,0)');
        rubber.addColorStop(.5, 'rgba(24,22,22,.20)');
        rubber.addColorStop(1, 'rgba(24,22,22,0)');
        ctx.fillStyle = rubber;
        ctx.fillRect(center - 18, 0, 36, size);
      }
      for (const edge of [2, 251]) {
        ctx.fillStyle = 'rgba(41,36,32,.32)';
        ctx.fillRect(edge, 0, 3, size);
      }
    });
    const grit = this.circuitTexture(128, 128, (ctx, random, size) => {
      ctx.fillStyle = '#d1c7b4';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 3200; i++) {
        ctx.fillStyle = i % 2 ? '#f5eee0' : '#9d8b72';
        ctx.globalAlpha = .16 + random() * .28;
        ctx.fillRect(random() * size, random() * size, random() * 3 + 1, random() * 2 + 1);
      }
    });
    const curb = this.circuitTexture(64, 64, (ctx, random, size) => {
      ctx.fillStyle = '#e2ddd0';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 16) {
        ctx.fillStyle = '#a9a19a';
        ctx.fillRect(0, y, size, 1);
        ctx.fillStyle = '#f6f1e7';
        ctx.fillRect(0, y + 1, size, 2);
      }
      for (let i = 0; i < 340; i++) {
        ctx.fillStyle = 'rgba(80,63,48,.15)';
        ctx.fillRect(random() * size, random() * size, 2, 1);
      }
    });
    const material = options => new T.MeshStandardMaterial({roughness: .94, side: T.DoubleSide, ...options});
    const road = material({map: asphalt});
    const shoulder = material({map: grit, color: '#b2a082'});
    const verge = material({map: grit, color: '#7d814d'});
    const pitRoad = material({map: asphalt, color: '#c4b8aa'});
    const white = material({color: '#ded8c4'});
    const yellow = material({color: '#e5b55d'});
    const black = material({color: '#283037'});
    const curbWhite = material({map: curb, color: '#f5e6d7'});
    const curbRed = material({map: curb, color: '#a43c29'});
    const terrainHeight = frame => -2.65 - frame.p.y;
    this.ribbon([[-8.8, 8.8, 0, 1, -.06]], shoulder, 4, 5);
    this.ribbon([[-7.2, 7.2, 0, 1, 0]], road, 14.4, 16);
    this.ribbon([[-12, -8.8, 0, 1, -.075], [8.8, 12, 0, 1, -.075]], verge, 3, 5);
    this.ribbon([
      [-58, -12, 0, 1, [terrainHeight, -.075]],
      [12, 58, 0, 1, [-.075, terrainHeight]]
    ], verge, 5.5, 6);
    this.ribbon([[-43.5, -12, .029, .139, -.04]], pitRoad, 12, 14);
    this.ribbon([[-15.1, -14.93, .034, .131, -.025], [-24.8, -24.68, .039, .124, -.025]], yellow);

    const paint = [[-7.06, -6.94, 0, 1, .014], [6.94, 7.06, 0, 1, .014]];
    const darkGrid = [], redSegments = [], whiteSegments = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 180; i++) {
        const x = side * 7.65;
        (i % 2 ? redSegments : whiteSegments).push([x - .4, x + .4, i / 180, (i + 1) / 180, .037, 4]);
      }
    }
    for (let i = 0; i < 165; i++) paint.push([-.045, .045, i / 165, i / 165 + .0028, .018, 3]);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 16; col++) {
        const x = -7.15 + col * .895;
        ((row + col) % 2 ? darkGrid : paint).push([x, x + .895, .056 + row * .00048, .056 + (row + 1) * .00048, .025, 1]);
      }
    }
    for (let slot = 0; slot < 8; slot++) {
      const x = slot % 2 ? -2.4 : 2.4;
      const end = .055 - slot * .0019, start = end - .00125;
      paint.push([x - 1.1, x + 1.1, start, start + .00008, .02, 1]);
      paint.push([x - 1.1, x - 1, start, end, .02, 2], [x + 1, x + 1.1, start, end, .02, 2]);
    }
    this.ribbon(paint, white);
    this.ribbon(darkGrid, black);
    this.ribbon(redSegments, curbRed, .8, 1.8);
    this.ribbon(whiteSegments, curbWhite, .8, 1.8);
  }

  frameAt(distance) {
    const t = ((distance / this.length) % 1 + 1) % 1;
    const p = this.curve.getPointAt(t);
    const tangent = this.curve.getTangentAt(t).normalize();
    const right = new this.T.Vector3(-tangent.z, 0, tangent.x).normalize();
    return { p, tangent, right };
  }

  // Merge every strip using the same material into one draw call.
  ribbon(parts, material, acrossMeters = 1, alongMeters = 1) {
    const T = this.T, positions = [], uvs = [], indices = [];
    for (const [left, right, from, to, height, segments] of parts) {
      const count = segments || Math.max(2, Math.ceil((to - from) * 800));
      for (let i = 0; i <= count; i++) {
        const distance = (from + (to - from) * i / count) * this.length;
        const frame = this.frameAt(distance);
        const base = positions.length / 3;
        for (const [edge, lateral] of [left, right].entries()) {
          const offset = Array.isArray(height) ? height[edge] : height;
          const y = typeof offset === 'function' ? offset(frame) : offset;
          positions.push(frame.p.x + frame.right.x * lateral, frame.p.y + y, frame.p.z + frame.right.z * lateral);
          uvs.push((lateral - left) / acrossMeters, distance / alongMeters);
        }
        if (i < count) indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  circuitTexture(width, height, paint, repeat = true) {
    const T = this.T, canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    let seed = 1987;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    paint(canvas.getContext('2d'), random, width, height);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    if (repeat) texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  buildWorld() {
    const T = this.T;
    this.scene.fog = new T.Fog('#b9a79c', 170, 1400);
    this.scene.add(new T.HemisphereLight('#b9cbdf', '#8e6e52', 1.65));
    const sun = new T.DirectionalLight('#ffcf95', 2.65);
    this.sunOffset = new T.Vector3(180, 95, 105);
    sun.position.copy(this.sunOffset);
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 335});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -.00012;
    sun.shadow.normalBias = .045;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    this.buildCoast();

    const standard = (color, roughness = .83, metalness = 0) => new T.MeshStandardMaterial({color, roughness, metalness});
    const metal = standard('#a3a6a4', .48, .54);
    const supports = standard('#384752', .51, .38);
    const concrete = standard('#c1a890');
    const warmWhite = standard('#e8d8ba');
    const dark = standard('#262e35');
    const glass = standard('#617987', .34, .25);
    const red = standard('#a93d32');
    const teal = standard('#42737b');
    const yellow = standard('#df9a45');
    const geometry = new T.BoxGeometry(1, 1, 1);
    const groups = new Map(), pose = new T.Object3D();
    const at = portion => this.frameAt(portion * this.length);
    const box = (frame, x, y, z, width, height, depth, material, yaw = 0, roll = 0) => {
      if (!groups.has(material)) groups.set(material, []);
      pose.position.copy(frame.p).addScaledVector(frame.right, x).addScaledVector(frame.tangent, z);
      pose.position.y += y;
      pose.rotation.set(0, Math.atan2(frame.tangent.x, frame.tangent.z) + yaw, roll, 'YXZ');
      pose.scale.set(width, height, depth);
      pose.updateMatrix();
      groups.get(material).push(pose.matrix.clone());
    };

    const rails = [];
    for (const side of [-1, 1]) {
      const x = side * 10.85;
      for (const height of [.58, .97]) {
        rails.push([x - .08, x + .08, 0, 1, height]);
        rails.push([x - side * .08, x - side * .08, 0, 1, [height - .12, height]]);
      }
      for (let i = 0; i < 180; i++) {
        box(at(i / 180), x, .48, 0, .13, 1.03, .17, supports);
      }
    }
    this.ribbon(rails, new T.MeshStandardMaterial({color: '#a3a6a4', roughness: .49, metalness: .4, side: T.DoubleSide}));

    const start = at(.056);
    for (const side of [-1, 1]) {
      box(start, side * 9.5, 3.47, 0, .42, 6.95, .65, supports);
      box(start, side * 9.5, .28, 0, 1.1, .6, 1.45, concrete);
      box(start, side * 9.19, 5.1, 0, .25, 3.35, .29, metal, 0, side * .17);
    }
    box(start, 0, 6.55, 0, 19.9, 1.46, 1.3, dark);
    box(start, 0, 7.32, 0, 20.3, .11, 1.55, red);
    box(start, 0, 5.81, 0, 20, .09, 1.4, metal);
    for (let i = 0; i < 5; i++) box(start, (i - 2) * .65, 5.54, -.43, .32, .32, .34, red);
    this.circuitSign(start, 0, 6.56, -.68, 11.6, 1.25, 'CAPO VELA', '#192c36', '#f8ead2');

    for (let bay = 0; bay < 14; bay++) {
      const frame = at(.058 + bay * .0035);
      box(frame, -34.5, 1.56, 0, 11.4, 3.12, 6.64, concrete);
      box(frame, -28.75, 1.52, 0, .11, 2.85, 5.92, bay % 3 === 1 ? teal : dark);
      for (const side of [-1, 1]) {
        box(frame, -28.58, 1.59, side * 3.18, .34, 3.19, .29, warmWhite);
        box(frame, -26.65, 2.96, side * 2.8, 3.74, .11, .13, supports);
        box(frame, -28.65, .56, side * 2.8, .37, 1.05, .18, yellow);
      }
      box(frame, -26.64, 3.12, 0, 4.12, .19, 6.68, metal);
      box(frame, -24.52, 3.08, 0, .13, .23, 6.66, red);
      box(frame, -33.76, 4.25, 0, 11.25, 2.1, 6.62, concrete);
      box(frame, -28.04, 4.42, 0, .15, 1.58, 6.03, glass);
      for (const z of [-2.84, -1.42, 0, 1.42, 2.84]) {
        box(frame, -27.91, 4.43, z, .1, 1.63, .075, supports);
      }
      box(frame, -28.02, 3.61, 0, .27, .16, 6.22, supports);
      box(frame, -33.73, 5.45, 0, 12.02, .28, 6.79, warmWhite);
      if (bay % 2 === 0) {
        box(frame, -26.6, .39, 1.8, .75, .78, 1.35, bay % 4 === 0 ? red : dark);
        box(frame, -26.56, .8, 1.8, .84, .07, 1.4, metal);
        box(frame, -27.6, .28, -1.5, .7, .52, .9, teal);
        box(frame, -19.3, .42, 2.05, .4, .84, .78, yellow, -.12);
      }
      box(frame, -15.75, .42, 0, .43, .84, 6.53, concrete);
      box(frame, -15.75, .91, 0, .52, .16, 6.53, warmWhite);
    }
    const pitSign = at(.047);
    box(pitSign, -15, 1.21, 0, .14, 2.42, .17, supports);
    this.circuitSign(pitSign, -15, 2.2, -.09, 3.3, .77, 'PIT LANE', '#1d3039', '#f4d0a1');

    for (let section = 0; section < 4; section++) {
      const frame = at(.064 + section * .0175);
      for (let row = 0; row < 7; row++) {
        const x = 20 + row * 1.25, elevation = .37 + row * .61;
        box(frame, x, elevation, 0, 1.21, .53, 26.4, concrete);
        for (let seat = 0; seat < 36; seat++) {
          const z = (seat + .5) * 25 / 36 - 12.5;
          if (seat % 9 !== 0) box(frame, x + .08, elevation + .43, z, .62, .21, .62,
            (row + section) % 4 === 0 ? warmWhite : (seat % 4 === 0 ? red : teal));
        }
      }
      box(frame, 24.7, 7.11, 0, 12.1, .29, 27.1, warmWhite, 0, -.09);
      box(frame, 18.77, 7.65, 0, .3, .24, 27.15, red);
      for (const z of [-12.4, 0, 12.4]) {
        box(frame, 29.5, 3.34, z, .34, 6.6, .3, supports);
        box(frame, 24.55, 6.72, z, 10.5, .14, .16, supports, 0, -.09);
      }
    }

    for (let i = 0; i < 28; i++) {
      const frame = at((i + .4) / 28);
      const side = i % 3 === 1 ? -1 : 1;
      for (let panel = 0; panel < 4; panel++) {
        box(frame, side * 13.1, .55, (panel - 1.5) * 2.1, .25, 1.1, 2.02, panel % 2 ? warmWhite : red);
      }
      if (i % 3 === 0) {
        box(frame, side * 15.9, 1.58, 0, .19, 3.15, .16, supports);
        box(frame, side * 15.9, 2.85, .44, .1, .58, .86, teal);
      }
    }
    for (const [material, matrices] of groups) {
      const batch = new T.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => batch.setMatrixAt(index, matrix));
      batch.receiveShadow = true;
      this.scene.add(batch);
    }
    this.buildCircuitTrees();
  }

  circuitSign(frame, side, height, depth, width, signHeight, name, background, foreground) {
    const T = this.T;
    const map = this.circuitTexture(512, 96, (ctx, random, w, h) => {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#c76a4f';
      ctx.fillRect(0, h - 9, w, 9);
      ctx.fillStyle = foreground;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 62px system-ui, sans-serif';
      ctx.fillText(name, w / 2, h / 2 - 2, w - 24);
    }, false);
    const sign = new T.Mesh(new T.PlaneGeometry(width, signHeight), new T.MeshBasicMaterial({map}));
    sign.position.copy(frame.p).addScaledVector(frame.right, side).addScaledVector(frame.tangent, depth);
    sign.position.y += height;
    sign.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z) + Math.PI;
    this.scene.add(sign);
  }

  buildCoast() {
    const T = this.T;
    this.scene.background = new T.Color('#bdaea2');
    const sky = new T.Mesh(new T.SphereGeometry(1600, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        zenith: {value: new T.Color('#688ba4')}, horizon: {value: new T.Color('#f4bf95')},
        glow: {value: new T.Color('#ffd49a')}, sunDirection: {value: this.sunOffset.clone().normalize()}
      },
      vertexShader: `
        varying vec3 skyDirection;
        void main() {
          skyDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 skyDirection;
        uniform vec3 zenith;
        uniform vec3 horizon;
        uniform vec3 glow;
        uniform vec3 sunDirection;
        void main() {
          vec3 ray = normalize(skyDirection);
          float facingSun = max(0.0, dot(ray, sunDirection));
          vec3 color = mix(horizon, zenith, smoothstep(0.0, 0.65, ray.y));
          color += glow * (0.36 * pow(facingSun, 10.0) + 0.65 * pow(facingSun, 64.0));
          color += glow * 2.8 * smoothstep(0.9994, 0.9998, facingSun);
          float haze = sin(ray.z * 28.0 + ray.x * 17.0 + ray.y * 85.0) * sin(ray.x * 28.0 - ray.y * 101.0);
          color += horizon * 0.09 * smoothstep(0.15, 0.85, haze) * smoothstep(0.05, 0.15, ray.y) * (1.0 - smoothstep(0.28, 0.47, ray.y));
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    sky.renderOrder = -10;
    this.scene.add(sky);

    const terrain = new T.PlaneGeometry(1, 1, 85, 96);
    const pos = terrain.getAttribute('position'), uv = terrain.getAttribute('uv'), colors = [];
    const sand = new T.Color('#d3ae86'), soil = new T.Color('#737b51'), hill = new T.Color('#807b68'), tint = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getY(i) * 3400;
      const coast = 454 + Math.sin(z * .009) * 25 + Math.sin(z * .021) * 9;
      const x = T.MathUtils.lerp(-1750, coast, pos.getX(i) + .5);
      const shore = coast - x;
      const swells = .7 + .25 * Math.sin(x * .007 + z * .011) + .18 * Math.sin(x * .026 - z * .013);
      const rise = (Math.max(0, -x - 420) * .16 + Math.max(0, Math.abs(z) - 370) * .088) * swells;
      const beach = Math.min(1, shore / 38);
      pos.setXYZ(i, x, -8.3 + beach * (5.55 + rise), z);
      uv.setXY(i, x / 24, z / 24);
      tint.copy(sand).lerp(soil, Math.min(1, shore / 78)).lerp(hill, Math.min(.78, rise / 185));
      tint.multiplyScalar(.94 + .06 * Math.sin(x * .13) * Math.sin(z * .13));
      colors.push(tint.r, tint.g, tint.b);
    }
    terrain.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    terrain.computeVertexNormals();
    const terrainTexture = this.circuitTexture(128, 128, (ctx, random, size) => {
      ctx.fillStyle = '#e5e3dd';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(249,249,242,.21)' : 'rgba(96,92,76,.18)';
        ctx.fillRect(random() * size, random() * size, 1 + random() * 2.4, 1 + random() * 1.5);
      }
    });
    const ground = new T.Mesh(terrain, new T.MeshStandardMaterial({
      map: terrainTexture, vertexColors: true, roughness: 1, side: T.DoubleSide
    }));
    ground.receiveShadow = true;
    this.scene.add(ground);

    const ripples = this.circuitTexture(256, 256, (ctx, random, size) => {
      ctx.fillStyle = '#3e7887';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 440; i++) {
        const x = random() * size, y = random() * size;
        ctx.fillStyle = i % 6 ? 'rgba(145,188,192,.16)' : 'rgba(232,206,172,.2)';
        ctx.fillRect(x, y, 4 + random() * 27, 1);
      }
    });
    ripples.repeat.set(65, 57);
    const sea = new T.Mesh(new T.PlaneGeometry(3400, 4000), new T.MeshStandardMaterial({
      map: ripples, color: '#a7b3b0', roughness: .66, metalness: .06
    }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(1930, -8.05, 0);
    this.scene.add(sea);
  }

  buildCircuitTrees() {
    const T = this.T;
    const locations = [];
    for (let i = 0; i < 140; i++) {
      const ratio = i * .61803398875 % 1;
      if (ratio > .017 && ratio < .155) continue;
      const frame = this.frameAt(ratio * this.length);
      const side = i % 3 ? 1 : -1;
      const offset = 23 + (i * 13 % 34);
      const point = frame.p.clone().addScaledVector(frame.right, side * offset);
      if (point.x > 402) continue;
      point.y = T.MathUtils.lerp(frame.p.y - .075, -2.65, (offset - 12) / 46);
      locations.push({point, scale: .54 + (i % 11) * .095});
    }
    const trunks = new T.InstancedMesh(new T.CylinderGeometry(.13, .29, 4.4, 5), new T.MeshStandardMaterial({color: '#696052', roughness: 1}), locations.length);
    const canopies = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({color: '#a9b084', roughness: 1}), locations.length * 2);
    const pose = new T.Object3D(), tint = new T.Color();
    for (const [i, tree] of locations.entries()) {
      pose.scale.setScalar(tree.scale);
      pose.position.copy(tree.point);
      pose.position.y += 2.1 * tree.scale;
      pose.rotation.set(0, i, 0);
      pose.updateMatrix();
      trunks.setMatrixAt(i, pose.matrix);
      for (let branch = 0; branch < 2; branch++) {
        pose.position.copy(tree.point);
        pose.position.x += (branch - .5) * 1.8 * tree.scale;
        pose.position.y += (4.4 + branch * 1.02) * tree.scale;
        pose.scale.set((2.72 - branch * .59) * tree.scale, (2.03 - branch * .35) * tree.scale, 2.45 * tree.scale);
        pose.updateMatrix();
        canopies.setMatrixAt(i * 2 + branch, pose.matrix);
        canopies.setColorAt(i * 2 + branch, tint.setHSL(.18 + (i % 8) * .008, .29, .33 + branch * .082 + (i % 5) * .018));
      }
    }
    this.scene.add(trunks, canopies);
  }

  makeCar(color, number, detailed = false) {
    const T = this.T;
    const car = new T.Group();
    const paint = new T.MeshStandardMaterial({ color, metalness: 0.28, roughness: 0.36 });
    const carbon = new T.MeshStandardMaterial({ color: '#131b21', metalness: 0.24, roughness: 0.6 });
    const alloy = new T.MeshStandardMaterial({ color: '#9eabb2', metalness: 0.68, roughness: 0.36 });
    const ivory = new T.MeshStandardMaterial({ color: '#f5e5c4', roughness: 0.48 });
    const visor = new T.MeshStandardMaterial({ color: '#243748', metalness: 0.56, roughness: 0.27 });
    const brakeLight = new T.MeshStandardMaterial({ color: '#ff3024', emissive: '#ff2115', emissiveIntensity: 1.6 });
    const rubber = new T.MeshStandardMaterial({ color: detailed ? '#242527' : '#1f2226', roughness: 0.94,
      map: detailed ? this.carSlickTexture() : null });
    const fixedParts = new Map();
    const add = (geometry, material, x = 0, y = 0, z = 0, rotation = null) => {
      if (rotation) geometry.rotateX(rotation);
      geometry.translate(x, y, z);
      if (!fixedParts.has(material)) fixedParts.set(material, []);
      fixedParts.get(material).push(geometry);
    };
    const box = (material, w, h, l, x, y, z) => add(new T.BoxGeometry(w, h, l), material, x, y, z);
    const rod = (material, start, end, radius) => {
      const a = new T.Vector3(...start), b = new T.Vector3(...end);
      const direction = b.clone().sub(a);
      const geometry = new T.CylinderGeometry(radius, radius, direction.length(), 6);
      const orientation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
      geometry.applyQuaternion(orientation);
      const middle = a.add(b).multiplyScalar(0.5);
      add(geometry, material, middle.x, middle.y, middle.z);
    };
    const loft = [
      [-2.26, 0.22, 0.49, 0.11, 0.16],
      [-1.76, 0.39, 0.49, 0.20, 0.21],
      [-1.20, 0.54, 0.51, 0.34, 0.26],
      [-0.60, 0.55, 0.54, 0.26, 0.28],
      [0.12, 0.48, 0.54, 0.27, 0.29],
      [0.63, 0.40, 0.50, 0.27, 0.26],
      [1.32, 0.27, 0.44, 0.19, 0.23],
      [2.28, 0.16, 0.35, 0.11, 0.15],
      [2.49, 0.07, 0.34, 0.06, 0.08]
    ];
    const slices = detailed ? 20 : 10;
    add(this.carLoft(loft, slices), paint);
    for (const side of [-1, 1]) {
      add(this.carLoft([
        [-1.77, 0.07, 0.34, 0.08, 0.12, side * 0.49],
        [-1.24, 0.18, 0.40, 0.17, 0.18, side * 0.57],
        [-0.59, 0.28, 0.41, 0.21, 0.20, side * 0.61],
        [0.17, 0.29, 0.41, 0.21, 0.20, side * 0.61],
        [0.51, 0.17, 0.44, 0.15, 0.14, side * 0.57]
      ], slices), paint);
      box(carbon, 0.14, 0.10, 0.045, side * 0.68, 0.43, 0.47);
      box(carbon, 0.060, 0.084, 2.14, side * 0.83, 0.206, -0.46);
      rod(carbon, [side * 0.31, 0.34, 1.57], [side * 0.94, 0.48, 1.30], 0.041);
      rod(carbon, [side * 0.39, 0.26, -0.88], [side * 0.93, 0.41, -1.20], 0.041);
      if (detailed) {
        rod(alloy, [side * 0.30, 0.53, 1.04], [side * 0.91, 0.47, 1.30], 0.026);
        rod(alloy, [side * 0.43, 0.54, -1.38], [side * 0.91, 0.49, -1.20], 0.026);
        rod(carbon, [side * 0.29, 0.32, 0.96], [side * 0.91, 0.40, 1.27], 0.033);
        rod(carbon, [side * 0.37, 0.36, 0.35], [side * 0.64, 0.75, 0.28], 0.019);
        box(carbon, 0.22, 0.11, 0.18, side * 0.65, 0.76, 0.26);
        box(alloy, 0.16, 0.064, 0.015, side * 0.65, 0.76, 0.164);
        box(ivory, 0.16, 0.024, 1.08, side * 0.64, 0.599, -0.27);
        box(alloy, 0.033, 0.037, 0.72, side * 0.68, 0.288, -1.13);
      }
    }

    add(new T.BoxGeometry(1.63, 0.09, 2.84), carbon, 0, 0.19, -0.22);
    add(new T.BoxGeometry(1.40, 0.10, 0.59), carbon, 0, 0.26, -1.89, -0.12);
    add(this.carWing(2.16, 0.52, 0.095, 0.10), carbon, 0, 0.24, 2.36);
    add(this.carWing(1.76, 0.29, 0.070, 0.12), paint, 0, 0.36, 2.32);
    add(this.carWing(1.96, 0.63, 0.10, 0.12), carbon, 0, 0.94, -2.02);
    add(this.carWing(1.77, 0.38, 0.077, 0.10), paint, 0, 1.09, -2.10);
    for (const side of [-1, 1]) {
      box(carbon, 0.095, 0.57, 0.13, side * 0.23, 0.77, -1.97);
      add(new T.BoxGeometry(0.06, 0.24, 0.63), paint, side * 0.98, 1.01, -2.02, -0.13);
      box(ivory, 0.102, 0.073, 0.40, side * 1.01, 0.30, 2.36);
    }
    box(carbon, 0.22, 0.15, 0.04, 0, 0.43, -2.25);
    box(brakeLight, 0.15, 0.067, 0.046, 0, 0.43, -2.271);
    this.carLiveryStripe(loft, ivory, add);

    const cockpit = new T.SphereGeometry(1, detailed ? 20 : 10, 10).scale(0.29, 0.14, 0.53);
    add(cockpit, carbon, 0, 0.763, -0.13);
    const helmet = new T.SphereGeometry(0.216, detailed ? 20 : 10, 12).scale(1, 0.95, 1.08);
    add(helmet, ivory, 0, 0.97, -0.19);
    const glass = new T.SphereGeometry(0.220, detailed ? 22 : 11, 6, 0, Math.PI * 2, Math.PI * 0.37, Math.PI * 0.2);
    glass.scale(1, 0.95, 1.09);
    add(glass, visor, 0, 0.97, -0.19);
    if (detailed) {
      const halo = new T.CatmullRomCurve3([
        new T.Vector3(-0.31, 0.82, -0.54), new T.Vector3(-0.27, 1.01, -0.07),
        new T.Vector3(0, 1.055, 0.47), new T.Vector3(0.27, 1.01, -0.07),
        new T.Vector3(0.31, 0.82, -0.54)
      ]);
      add(new T.TubeGeometry(halo, 24, 0.039, 7, false), carbon);
      rod(carbon, [0, 1.05, 0.46], [0, 0.77, 0.67], 0.034);
      add(this.carLoft([
        [-1.41, 0.09, 0.68, 0.13, 0.055], [-1.04, 0.18, 0.88, 0.20, 0.08],
        [-0.62, 0.16, 0.91, 0.22, 0.085], [-0.47, 0.10, 0.93, 0.14, 0.068]
      ], 16), paint);
      box(carbon, 0.21, 0.10, 0.021, 0, 1.012, -0.463);
    }

    for (const [material, geometries] of fixedParts) {
      const mesh = new T.Mesh(this.carBatchGeometry(geometries), material);
      mesh.castShadow = material !== brakeLight;
      car.add(mesh);
    }
    if (detailed) {
      car.add(this.carContactShadow());
      const decal = this.carNumberDecal(number);
      decal.position.set(0, 0.903, -1.18);
      decal.rotation.x = -Math.PI / 2 + 0.32;
      decal.rotation.z = Math.PI;
      car.add(decal);
    }
    car.userData.wheels = [];
    for (const axle of [-1.2, 1.3]) {
      this.carAxle(car, axle, axle > 0, detailed, rubber, alloy, carbon);
    }
    return car;
  }

  carLoft(stations, slices) {
    const T = this.T;
    const vertices = [], indices = [];
    const row = slices + 1;
    stations.forEach(([z, width, mid, top, bottom, offset = 0], station) => {
      for (let i = 0; i <= slices; i++) {
        const angle = 2 * Math.PI * i / slices;
        const rise = Math.cos(angle);
        vertices.push(offset + width * Math.sin(angle), mid + rise * (rise >= 0 ? top : bottom), z);
        if (station && i < slices) {
          const a = (station - 1) * row + i, b = station * row + i;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    });
    for (const station of [0, stations.length - 1]) {
      const [z, , y, , , x = 0] = stations[station];
      const start = vertices.length / 3;
      const edge = station * row * 3;
      vertices.push(x, y, z, ...vertices.slice(edge, edge + row * 3));
      for (let i = 1; i <= slices; i++) {
        if (station === 0) indices.push(start, start + i, start + i + 1);
        else indices.push(start, start + i + 1, start + i);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const normals = geometry.getAttribute('normal');
    const seam = new T.Vector3();
    for (let start = 0; start < stations.length * row; start += row) {
      const end = start + slices;
      seam.set(normals.getX(start) + normals.getX(end), normals.getY(start) + normals.getY(end),
        normals.getZ(start) + normals.getZ(end)).normalize();
      normals.setXYZ(start, seam.x, seam.y, seam.z);
      normals.setXYZ(end, seam.x, seam.y, seam.z);
    }
    return geometry;
  }

  carWing(span, chord, thickness, tilt) {
    const T = this.T;
    const geometry = new T.BoxGeometry(span, thickness, chord, 4, 1, 5);
    const vertices = geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
      const u = Math.abs(x) / (span * 0.5), v = z / chord + 0.5;
      vertices.setXYZ(i, x, y * (0.25 + 0.75 * Math.sin(Math.PI * v)) + tilt * (1 - v) + 0.055 * u * u,
        z * (1 - 0.21 * u) - 0.12 * u * u);
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  carLiveryStripe(stations, material, add) {
    const T = this.T;
    const vertices = [], indices = [];
    const visible = stations.slice(1, -1);
    visible.forEach(([z, width, mid, top], station) => {
      const half = width * 0.18;
      const y = mid + top * Math.sqrt(1 - 0.18 * 0.18) + 0.012;
      vertices.push(-half, y, z, half, y, z);
      if (station) {
        const a = (station - 1) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    add(geometry, material);
  }

  carBatchGeometry(geometries) {
    const T = this.T;
    const size = geometries.reduce((sum, geometry) => sum + (geometry.index?.count || geometry.attributes.position.count), 0);
    const positions = new Float32Array(size * 3);
    const normals = new Float32Array(size * 3);
    let offset = 0;
    for (const geometry of geometries) {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      positions.set(flat.attributes.position.array, offset);
      normals.set(flat.attributes.normal.array, offset);
      offset += flat.attributes.position.array.length;
      if (flat !== geometry) flat.dispose();
      geometry.dispose();
    }
    const result = new T.BufferGeometry();
    result.setAttribute('position', new T.BufferAttribute(positions, 3));
    result.setAttribute('normal', new T.BufferAttribute(normals, 3));
    return result;
  }

  carAxle(car, z, front, detailed, rubber, alloy, carbon) {
    const T = this.T;
    const width = front ? 0.36 : 0.47;
    const tire = new T.LatheGeometry([
      new T.Vector2(0.22, -width / 2), new T.Vector2(0.35, -width / 2), new T.Vector2(0.42, -width * 0.39),
      new T.Vector2(0.43, -width * 0.29), new T.Vector2(0.43, width * 0.29),
      new T.Vector2(0.42, width * 0.39), new T.Vector2(0.35, width / 2), new T.Vector2(0.22, width / 2)
    ], detailed ? 28 : 12).rotateZ(-Math.PI / 2);
    const wheelCenter = new T.CylinderGeometry(0.23, 0.23, width - 0.02, detailed ? 20 : 12).rotateZ(Math.PI / 2);
    const spokes = [];
    if (detailed) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const angle = 2 * Math.PI * i / 5;
          const spoke = new T.BoxGeometry(0.021, 0.16, 0.035);
          spoke.rotateX(angle).translate(side * (width / 2 + 0.006), Math.cos(angle) * 0.127, Math.sin(angle) * 0.127);
          spokes.push(spoke);
        }
        spokes.push(new T.CylinderGeometry(0.055, 0.055, 0.031, 10).rotateZ(Math.PI / 2)
          .translate(side * (width / 2 + 0.012), 0, 0));
        spokes.push(new T.TorusGeometry(0.225, 0.014, 5, 24).rotateY(Math.PI / 2)
          .translate(side * (width / 2 + 0.009), 0, 0));
      }
    }
    const spokeGeometry = spokes.length ? this.carBatchGeometry(spokes) : null;
    for (const side of [-1, 1]) {
      const hub = new T.Group();
      hub.position.set(side * 1.02, 0.43, z);
      const wheel = new T.Mesh(tire, rubber);
      wheel.castShadow = true;
      const rim = new T.Mesh(wheelCenter, detailed ? carbon : alloy);
      if (spokeGeometry) rim.add(new T.Mesh(spokeGeometry, alloy));
      hub.add(wheel, rim);
      car.add(hub);
      car.userData.wheels.push({ hub, wheel, rim, front });
    }
  }

  carSlickTexture() {
    const T = this.T;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    const pixels = context.createImageData(canvas.width, canvas.height);
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const p = (y * canvas.width + x) * 4;
        const mottling = (Math.imul(x + 1, 982451653) ^ Math.imul(y + 1, 961748941)) >>> 24;
        const worn = 205 + Math.floor(mottling * 0.13) + 14 * Math.sin(Math.PI * y / canvas.height);
        pixels.data[p] = pixels.data[p + 1] = pixels.data[p + 2] = worn;
        pixels.data[p + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
    context.fillStyle = '#b1a77f';
    for (const y of [16, 111]) context.fillRect(0, y, canvas.width, 2);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = T.RepeatWrapping;
    return map;
  }

  carNumberDecal(number) {
    const T = this.T;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    context.fillStyle = '#161f26';
    context.fillRect(6, 6, 116, 116);
    context.fillStyle = '#efe2c9';
    context.fillRect(6, 6, 116, 6);
    context.font = 'bold 85px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(number), 64, 68);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({ map, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1 });
    return new T.Mesh(new T.PlaneGeometry(0.31, 0.31), material);
  }

  carContactShadow() {
    const T = this.T;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 10, 32, 32, 31);
    gradient.addColorStop(0, 'rgba(0,0,0,0.65)');
    gradient.addColorStop(0.65, 'rgba(0,0,0,0.40)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    const map = new T.CanvasTexture(canvas);
    const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1 });
    const shadow = new T.Mesh(new T.PlaneGeometry(3.25, 5.4).rotateX(-Math.PI / 2), material);
    shadow.position.y = 0.07;
    return shadow;
  }

  installInputs() {
    const canvas = this.renderer.domElement;
    const bind = (target,name,handler) => { target.addEventListener(name,handler); this.inputListeners.push([target,name,handler]); };
    bind(canvas,'pointerdown',() => { canvas.focus({ preventScroll: true }); this.unlockAudio(); });
    bind(canvas,'keydown',event => {
      const key = event.key.toLowerCase();
      if (!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','p','c',' '].includes(key)) return;
      event.preventDefault(); this.keys.add(key);
      if (!event.repeat && key === 'p') this.togglePause();
      if (!event.repeat && key === 'c') this.changeCamera();
      if (!event.repeat) { this.trigger('driving-input',{ control:key, pressed:true }); if (this.state.mode !== 'paused') this.unlockAudio(); }
    });
    bind(canvas,'keyup',event => { const key = event.key.toLowerCase(); if (this.keys.delete(key)) this.trigger('driving-input',{ control:key, pressed:false }); });
    bind(canvas,'blur',() => this.keys.clear());
    this.view().get().querySelectorAll('[data-input]').forEach(button => {
      bind(button,'pointerdown',event => {
        event.preventDefault(); button.setPointerCapture(event.pointerId);
        const input = button.getAttribute('data-input'); this.touchInputs.set(event.pointerId,input);
        this.unlockAudio(); this.trigger('driving-input',{ control:input, pressed:true });
      });
      const release = event => {
        const input = this.touchInputs.get(event.pointerId); this.touchInputs.delete(event.pointerId);
        if (input) this.trigger('driving-input',{ control:input, pressed:false });
      };
      bind(button,'pointerup',release); bind(button,'pointercancel',release); bind(button,'lostpointercapture',release);
    });
  }

  primary() { if (this.state.mode === 'paused') this.togglePause(); else this.startRace(); }

  startRace() {
    if (!this.ready || this.disposed) return;
    this.silenceAudio();
    Object.assign(this.state,{ mode:'countdown', speed:0, progress:0, lateral:-2.1, lateralSpeed:0, steer:0, time:0, lap:1, position:8, countdown:3.4, best:null, lapStart:0, cooldown:0, message:'', messageTime:0 });
    this.countdownNote = null;
    this.opponents.forEach((op,i) => Object.assign(op,{ progress:(7-i)*11, lateral:(i%2?-1:1)*2.1, speed:0, finished:false }));
    this.keys.clear(); this.touchInputs.clear(); this.updateCars(); this.updateCamera(1,true);
    this.renderer.domElement.focus({ preventScroll:true }); this.refreshUI(); this.syncActivity();
    this.trigger('race-started', {laps: this.raceLaps, opponents: this.opponents.length});
  }

  togglePause() {
    if (!this.ready) return;
    const s = this.state;
    if (s.mode === 'paused') s.mode = this.previousMode || 'racing';
    else if (['racing','countdown'].includes(s.mode)) { this.previousMode = s.mode; s.mode = 'paused'; }
    else return;
    this.keys.clear(); this.touchInputs.clear(); this.refreshUI(); this.syncActivity();
    this.trigger('pause-changed',{ paused:s.mode === 'paused' });
  }

  changeCamera() {
    this.cameraMode = (this.cameraMode + 1) % 2;
    if (this.ready) { this.updateCamera(1,true); this.render(); }
    this.trigger('camera-changed',{ camera:this.cameraMode ? 'cofano' : 'inseguimento' });
  }

  toggleQuality() {
    this.quality = this.quality === 'high' ? 'low' : 'high';
    if (this.ready) {
      this.applyQuality();
      this.resize();
    }
    this.refreshUI();
  }

  applyQuality() {
    const shadows = this.quality === 'high';
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
  }

  active() { return !this.disposed && this.ready && this.viewportActive && this.pageVisible; }

  requestTilt() {
    const orientation = window.DeviceOrientationEvent;
    if (orientation?.requestPermission && !this.tiltPermissionPending && !this.tiltAllowed) {
      this.tiltPermissionPending = true;
      orientation.requestPermission().then(result => {
        this.tiltAllowed = result === 'granted';
        if (!this.disposed) this.syncActivity();
      }).catch(() => {}).finally(() => { this.tiltPermissionPending = false; });
    }
  }

  setTiltActive(active) {
    const orientation = window.DeviceOrientationEvent;
    const listen = Boolean(active && orientation && (!orientation.requestPermission || this.tiltAllowed));
    if (this.tiltListening === listen) return;
    this.tiltListening = listen;
    this.tiltSteer = 0;
    this.tiltAngle = null;
    if (listen) window.addEventListener('deviceorientation', this.onTilt);
    else window.removeEventListener('deviceorientation', this.onTilt);
  }

  syncActivity() {
    const running = this.active() && ['racing','countdown'].includes(this.state.mode);
    this.setTiltActive(running);
    if (!running) {
      this.stopLoop(); this.keys.clear(); this.touchInputs.clear(); this.audioEpoch++; this.silenceAudio();
      if (this.active()) this.render();
      return;
    }
    this.updateAudio();
    if (this.frame !== null) return;
    this.lastTime = null; this.frame = requestAnimationFrame(time => this.tick(time));
  }

  stopLoop() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null; this.lastTime = null;
  }

  tick(time) {
    this.frame = null;
    if (!this.active() || !['racing','countdown'].includes(this.state.mode)) return;
    const dt = this.lastTime === null ? 0 : Math.min(.05,(time-this.lastTime)/1000); this.lastTime = time;
    let remaining = dt;
    while (remaining > 0) { const slice = Math.min(remaining,1/100); this.step(slice); remaining = Math.max(0,remaining-slice); }
    this.updateCars(); this.updateCamera(dt); this.updateAudio(); this.render();
    this.uiClock += dt;
    if (this.uiClock > .09) { this.uiClock = 0; this.refreshUI(); }
    if (this.active() && ['racing','countdown'].includes(this.state.mode)) this.frame = requestAnimationFrame(t => this.tick(t));
  }

  input(name) {
    const aliases = { gas:['w','arrowup',' '], brake:['s','arrowdown'], left:['a','arrowleft'], right:['d','arrowright'] };
    return aliases[name].some(key => this.keys.has(key)) || [...this.touchInputs.values()].includes(name);
  }

  step(dt) {
    const s = this.state;
    if (s.mode === 'countdown') {
      s.countdown -= dt;
      const note = Math.ceil(s.countdown);
      if (note <= 3 && note > 0 && note !== this.countdownNote) { this.countdownNote = note; this.tone(640,.12,.22); }
      if (s.countdown <= 0) { s.mode = 'racing'; s.message = this.labels.go; s.messageTime = 1.2; this.tone(1280,.42,.25); this.refreshUI(); }
      return;
    }
    if (s.mode !== 'racing') return;
    s.time += dt; s.cooldown = Math.max(0,s.cooldown-dt); s.messageTime = Math.max(0,s.messageTime-dt);
    const left = this.input('left'), right = this.input('right');
    const steering = left || right ? Number(right) - Number(left) : this.tiltSteer;
    s.steer += (steering-s.steer)*Math.min(1,dt*8);
    const offroad = Math.abs(s.lateral) > this.halfRoad;
    const accel = this.input('gas') ? 17*(1-s.speed/83) : -2.1;
    const braking = this.input('brake') ? 31 : 0;
    s.speed = Math.max(0,Math.min(78,s.speed+(accel-braking-(offroad?9:0)-s.speed*s.speed*.00023)*dt));
    const current = this.frameAt(this.startOffset+s.progress), ahead = this.frameAt(this.startOffset+s.progress+8);
    const cross = current.tangent.z*ahead.tangent.x-current.tangent.x*ahead.tangent.z;
    const curvature = cross/8;
    const drift = curvature*s.speed*s.speed*.068;
    const targetSideSpeed = s.steer*(1.5+s.speed*.095)+drift;
    s.lateralSpeed += (targetSideSpeed-s.lateralSpeed)*Math.min(1,dt*5); s.lateral += s.lateralSpeed*dt;
    if (Math.abs(s.lateral)>9.2) {
      s.lateral = Math.sign(s.lateral)*9.2; s.speed *= Math.exp(-dt*1.8); s.lateralSpeed *= -.1;
      if (!s.cooldown) { s.cooldown = .7; s.message = this.labels.hit_the_guardrail; s.messageTime = .65; this.impactSound(); this.trigger('collision',{ type:'guardrail' }); }
    }
    s.progress += s.speed*dt;
    for (const op of this.opponents) {
      if (op.finished) {
        op.speed = Math.max(0, op.speed - dt * 6);
        op.progress += op.speed * dt;
        op.lateral += (5.5 - op.lateral) * Math.min(1, dt * .7);
        continue;
      }
      const f1 = this.frameAt(this.startOffset+op.progress), f2 = this.frameAt(this.startOffset+op.progress+15);
      const bend = Math.acos(Math.max(-1,Math.min(1,f1.tangent.dot(f2.tangent))));
      const target = op.baseSpeed + Math.sin(s.time*.18+op.phase)*2.3 - bend*34;
      op.speed += Math.max(-19,Math.min(10,(target-op.speed)*1.2))*dt; op.progress += op.speed*dt;
      const desired = Math.sin(op.progress*.006+op.phase)*2.6; op.lateral += (desired-op.lateral)*dt*.6;
      const delta = ((op.progress-s.progress+this.length/2)%this.length+this.length)%this.length-this.length/2;
      if (Math.abs(delta)<3.8 && Math.abs(op.lateral-s.lateral)<1.85 && s.cooldown<=0) {
        s.speed *= .77; s.lateral += (s.lateral>=op.lateral?1:-1)*.38; s.cooldown = .85;
        s.message = this.labels.collision; s.messageTime = .65; this.impactSound(); this.trigger('collision',{ type:'avversario' });
      }
      if (op.progress >= this.length * this.raceLaps) op.finished = true;
    }
    s.position = 1 + this.opponents.filter(op => op.finished || op.progress > s.progress).length;
    const nextLap = Math.floor(s.progress/this.length)+1;
    if (nextLap > s.lap) {
      const lapTime = s.time-s.lapStart;
      s.best = s.best === null ? lapTime : Math.min(s.best,lapTime); s.lapStart = s.time;
      this.trigger('lap-completed', {lap: nextLap - 1, time: lapTime});
      if (nextLap > this.raceLaps) {
        this.setTiltActive(false);
        s.mode = 'finished'; s.lap = this.raceLaps; this.stopEngine();
        this.tone(523,.22,.22); this.tone(659,.22,.22,.23); this.tone(784,.55,.24,.46);
        this.keys.clear(); this.touchInputs.clear(); this.refreshUI();
        this.trigger('race-finished',{ position:s.position, time:s.time, bestLap:s.best });
      } else {
        s.lap = nextLap;
        s.message = nextLap === this.raceLaps ? this.labels.last_lap : this.labels.lap_number.replace('{lap}', () => nextLap);
        s.messageTime = 2;
        this.tone(880, .12, .18); this.tone(1175, .22, .18, .14);
      }
    }
  }

  updateCars() {
    const s = this.state;
    const update = (car,progress,lateral,steer) => {
      const f = this.frameAt(this.startOffset+progress);
      car.position.copy(f.p).addScaledVector(f.right,lateral); if (Math.abs(lateral) > this.halfRoad) car.position.y -= .06;
      car.rotation.set(-Math.asin(f.tangent.y), Math.atan2(f.tangent.x, f.tangent.z), 0, 'YXZ');
      car.rotateY(-steer*.055);
      car.userData.wheels.forEach(w => { w.hub.rotation.y = w.front ? -steer*.3 : 0; w.wheel.rotation.x = progress/.43; w.rim.rotation.x = progress/.43; });
    };
    update(this.player,s.progress,s.lateral,s.steer);
    this.opponents.forEach(op => update(op.car,op.progress,op.lateral,0));
    const p = this.player.position;
    this.sun.position.copy(p).add(this.sunOffset);
    this.sun.target.position.copy(p);
    this.sun.target.updateMatrixWorld();
  }

  updateCamera(dt,snap=false) {
    if (!this.player) return;
    const s = this.state, f = this.frameAt(this.startOffset+s.progress);
    const far = this.frameAt(this.startOffset+s.progress+(this.cameraMode?32:20));
    const portrait = this.camera3d.aspect < 0.9;
    const desired = this.player.position.clone().addScaledVector(f.tangent, this.cameraMode ? .7 : portrait ? -11 : -9.5);
    desired.y += this.cameraMode ? 1.38 : 3.75;
    const target = far.p.clone().addScaledVector(far.right,s.lateral*.6); target.y += .85;
    const blend = snap?1:1-Math.exp(-dt*(this.reducedMotion?12:7));
    this.cameraPosition.lerp(desired,blend); this.lookPosition.lerp(target,blend);
    this.camera3d.position.copy(this.cameraPosition); this.camera3d.lookAt(this.lookPosition); this.player.visible = !this.cameraMode;
    const fov = 59+(this.reducedMotion?0:s.speed*.12);
    if (Math.abs(this.camera3d.fov-fov)>.1) { this.camera3d.fov=fov; this.camera3d.updateProjectionMatrix(); }
  }

  buildMap() {
    const points=[];
    for(let i=0;i<=180;i++) { const p=this.curve.getPointAt((i/180)%1); points.push((100+p.x*.21).toFixed(1)+','+(65+p.z*.21).toFixed(1)); }
    this.field('map_track').get().setAttribute('points',points.join(' '));
  }

  formatTime(seconds) {
    const minutes=Math.floor(seconds/60), rest=seconds-minutes*60;
    return String(minutes).padStart(2,'0')+':'+rest.toFixed(2).padStart(5,'0');
  }

  refreshUI() {
    if(this.disposed) return;
    const s=this.state, m=this.model();
    this.field('pause_button').get().hidden = !['countdown','racing','paused'].includes(s.mode);
    this.field('controls').get().hidden = !['countdown','racing'].includes(s.mode);
    this.field('quality_button').get().setAttribute('aria-pressed', String(this.quality === 'high'));
    m.quality_text = this.quality === 'high' ? this.labels.quality_high : this.labels.quality_low;
    m.pause_icon = s.mode === 'paused' ? '▶' : 'Ⅱ';
    m.audio_text=this.audioEnabled?this.labels.audio_on:this.labels.audio_off;
    m.position_text=String(s.position); m.lap_text=String(s.lap); m.time_text=this.formatTime(s.time);
    m.best_text=s.best===null?this.labels.best_lap:this.labels.fastest_lap.replace('{time}', () => this.formatTime(s.best));
    m.speed_text=String(Math.round(s.speed*3.6)).padStart(3,'0');
    m.gear_text=s.speed<1?'N':String(Math.min(6,1+Math.floor(s.speed/13)));
    m.surface_text=Math.abs(s.lateral)>7.2?this.labels.off_track:'';
    this.field('rev_bar').get().style.width=(s.speed<1?0:35+(s.speed%13)/13*65)+'%';
    this.field('overlay').get().style.display=['intro','paused','finished'].includes(s.mode)?'flex':'none';
    const countdown = String(Math.max(1, Math.min(3, Math.ceil(s.countdown))));
    m.announcement = s.mode === 'countdown' ? countdown : s.mode === 'racing' && s.messageTime > 0 ? s.message : '';
    if(s.mode==='intro') {
      m.panel_title = 'Capo Vela';
      m.panel_message = this.labels.race_intro;
      m.primary_text=this.labels.start_race;
    } else if(s.mode==='paused') {
      m.panel_title=this.labels.pit_stop; m.panel_message=this.labels.the_race_is_paused_resume_when_you; m.primary_text=this.labels.resume_the_race;
    } else if(s.mode==='finished') {
      m.panel_title=s.position===1?this.labels.victory:this.labels.checkered_flag;
      m.panel_message=this.labels.race_result.replace('{position}', () => s.position).replace('{time}', () => this.formatTime(s.time)).replace('{best}', () => this.formatTime(s.best || 0)); m.primary_text=this.labels.race_again;
    }
    if(this.ready) {
      const p=this.curve.getPointAt((((this.startOffset+s.progress)/this.length)%1+1)%1);
      this.field('map_dot').get().setAttribute('cx',100+p.x*.21); this.field('map_dot').get().setAttribute('cy',65+p.z*.21);
    }
  }

  resize() {
    if(!this.active()||!this.renderer) return;
    const {width, height} = this.container.getBoundingClientRect();
    if (!width || !height) return;
    const high = this.quality === 'high';
    const pixelBudget = high ? 1700000 : 680000;
    const ratio = Math.min(window.devicePixelRatio || 1, high ? 1.6 : 1, Math.sqrt(pixelBudget / (width * height)));
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera3d.aspect = width / height;
    this.camera3d.updateProjectionMatrix();
    if (this.player) this.updateCamera(1, true);
    this.render();
  }

  render() { if(this.active()&&this.renderer&&this.scene&&this.camera3d) this.renderer.render(this.scene,this.camera3d); }

  audioAllowed() { return this.audioEnabled && this.active() && ['countdown','racing','finished'].includes(this.state.mode); }

  async unlockAudio() {
    if (!this.audioEnabled || this.disposed || !this.viewportActive || !this.pageVisible || this.state.mode === 'paused' || this.audioPending) return;
    const epoch = this.audioEpoch;
    this.audioPending = true;
    try {
      if (!this.audioContext) {
        const Engine = window.AudioContext || window.webkitAudioContext;
        if (!Engine) throw new Error('Web Audio non disponibile');
        this.audioContext = new Engine();
        this.audioMaster = this.audioContext.createGain(); this.audioMaster.gain.value = .25;
        this.audioMaster.connect(this.audioContext.destination);
      }
      if (this.audioContext.state === 'suspended') await this.audioContext.resume();
      if (this.disposed || epoch !== this.audioEpoch || !this.audioEnabled || !this.viewportActive || !this.pageVisible || this.state.mode === 'paused') return;
      if (this.audioContext.state !== 'running') throw new Error('Audio non attivo');
      this.model().audio_status = ''; this.updateAudio();
    } catch (error) {
      if (!this.disposed) this.model().audio_status = this.labels.audio_not_available_press_audio_to_turn;
    } finally { this.audioPending = false; }
  }

  setAudioEnabled(enabled) {
    if (this.disposed) return;
    this.audioEnabled = !!enabled;
    if (!this.audioEnabled) { this.audioEpoch++; this.silenceAudio(); this.model().audio_status = ''; }
    else this.unlockAudio();
    this.refreshUI(); this.trigger('audio-changed',{ enabled:this.audioEnabled });
  }

  toggleAudio() { this.setAudioEnabled(!this.audioEnabled); }

  createEngine() {
    if (this.engine || this.audioContext?.state !== 'running') return;
    const c = this.audioContext;
    const filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 1200; filter.Q.value = .65;
    const gain = c.createGain(); gain.gain.value = 0; filter.connect(gain); gain.connect(this.audioMaster);
    const voices = [];
    for (const [type,level] of [['sawtooth',.22],['triangle',.38]]) {
      const oscillator = c.createOscillator(), mix = c.createGain();
      oscillator.type = type; oscillator.frequency.value = 50; mix.gain.value = level;
      oscillator.connect(mix); mix.connect(filter); oscillator.start(); voices.push({ oscillator, mix });
    }
    this.engine = { voices,filter,gain };
  }

  updateAudio() {
    if (!this.audioAllowed() || this.audioContext?.state !== 'running' || !['racing','countdown'].includes(this.state.mode)) { this.stopEngine(); return; }
    try {
      this.createEngine();
      const s = this.state, c = this.audioContext, now = c.currentTime;
      const moving = s.mode === 'racing', throttle = moving && this.input('gas');
      const gear = Math.min(6,1+Math.floor(s.speed/13));
      const rpm = s.speed < 1 ? 0 : Math.min(1,(s.speed-(gear-1)*13)/13);
      const frequency = 48 + rpm*72 + (throttle ? 16 : 0) + Math.min(s.speed,78)*.35;
      this.engine.voices[0].oscillator.frequency.setTargetAtTime(frequency,now,.055);
      this.engine.voices[1].oscillator.frequency.setTargetAtTime(frequency*.503,now,.065);
      this.engine.filter.frequency.setTargetAtTime(500+rpm*1500+(throttle?500:0),now,.08);
      const rough = Math.abs(s.lateral)>this.halfRoad && s.speed>5;
      const tremolo = rough ? .10*Math.sin(s.time*68) : .025*Math.sin(s.time*35);
      this.engine.gain.gain.setTargetAtTime((moving ? .40+(throttle?.22:0)+tremolo : .24),now,.045);
    } catch (error) {
      this.stopEngine();
      if (!this.disposed) this.model().audio_status = this.labels.audio_engine_temporarily_unavailable;
    }
  }

  stopEngine() {
    if (!this.engine) return;
    for (const voice of this.engine.voices) {
      try { voice.oscillator.stop(); } catch (error) {}
      voice.oscillator.disconnect(); voice.mix.disconnect();
    }
    this.engine.filter.disconnect(); this.engine.gain.disconnect(); this.engine = null;
  }

  tone(frequency,duration,level=.2,delay=0) {
    if (!this.audioAllowed() || this.audioContext?.state !== 'running' || this.audioVoices.size >= 16) return;
    const c = this.audioContext, source = c.createOscillator(), gain = c.createGain(), start = c.currentTime+delay;
    source.type = 'sine'; source.frequency.value = frequency;
    gain.gain.setValueAtTime(.0001,start); gain.gain.exponentialRampToValueAtTime(level,start+.008); gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    source.connect(gain); gain.connect(this.audioMaster);
    const voice = { source,nodes:[gain] }; this.audioVoices.add(voice);
    source.onended = () => this.releaseVoice(voice); source.start(start); source.stop(start+duration+.02);
  }

  impactSound() {
    if (!this.audioAllowed() || this.audioContext?.state !== 'running' || this.audioVoices.size >= 16) return;
    const c = this.audioContext, duration = .22;
    const buffer = c.createBuffer(1,Math.ceil(c.sampleRate*duration),c.sampleRate), samples = buffer.getChannelData(0);
    for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain(), now = c.currentTime;
    source.buffer = buffer; filter.type = 'lowpass'; filter.frequency.setValueAtTime(1400,now); filter.frequency.exponentialRampToValueAtTime(90,now+duration);
    gain.gain.setValueAtTime(.7,now); gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    source.connect(filter); filter.connect(gain); gain.connect(this.audioMaster);
    const voice = { source,nodes:[filter,gain] }; this.audioVoices.add(voice);
    source.onended = () => this.releaseVoice(voice); source.start(); source.stop(now+duration);
  }

  releaseVoice(voice) {
    voice.source.onended = null;
    try { voice.source.disconnect(); } catch (error) {}
    for (const node of voice.nodes) { try { node.disconnect(); } catch (error) {} }
    this.audioVoices.delete(voice);
  }

  silenceAudio() {
    this.stopEngine();
    for (const voice of [...this.audioVoices]) { try { voice.source.stop(); } catch (error) {} this.releaseVoice(voice); }
  }

  releaseGraphics() {
    const geometries=new Set(),materials=new Set(),textures=new Set();
    this.scene?.traverse(object=>{
      if(object.geometry) geometries.add(object.geometry);
      const list=object.material?(Array.isArray(object.material)?object.material:[object.material]):[];
      list.forEach(material=>{ materials.add(material); Object.values(material).forEach(value=>{ if(value?.isTexture) textures.add(value); }); });
      if(object.isInstancedMesh) object.dispose?.();
    });
    geometries.forEach(g=>g.dispose()); textures.forEach(t=>t.dispose()); materials.forEach(m=>m.dispose());
    this.sun?.shadow?.dispose();
    if(this.renderer) { this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove(); }
    this.renderer=null; this.scene=null; this.camera3d=null; this.player=null; this.opponents=[];
  }

  onDispose() {
    this.setTiltActive(false);
    this.disposed=true; this.audioEpoch++; this.stopLoop(); this.keys?.clear(); this.touchInputs?.clear(); this.silenceAudio();
    if (this.audioContext) {
      try { this.audioMaster?.disconnect(); } catch (error) {}
      if (this.audioContext.state !== 'closed') this.audioContext.close().catch(() => {});
      this.audioContext=null; this.audioMaster=null;
    }
    document.removeEventListener('visibilitychange',this.visibilityHandler); this.resizeObserver?.disconnect();
    this.inputListeners?.forEach(([target,name,handler])=>target.removeEventListener(name,handler));
    this.inputListeners=[]; this.releaseGraphics(); this.curve=null;
  }
}
