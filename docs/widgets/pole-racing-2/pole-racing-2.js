class PoleRacing2 extends ControllerInstance {
  settings = { defaultSize: 'dashboard', sizeOptions: [] };

  campaignStorageKey = 'homegenie.pole-racing-2.championship';
  qualifyingPosition = 5;

  trackDefinitions = [{
    id: 'capo-vela',
    name: 'Capo Vela',
    laps: 1,
    halfRoad: 7.2,
    startFraction: .056,
    startPadding: 5,
    gridSpacing: 11,
    gridLateral: 2.1,
    points: Array.from({length: 28}, (_, i) => {
      const angle = i / 28 * Math.PI * 2;
      const radius = 1 + .10 * Math.sin(angle * 3) + .045 * Math.cos(angle * 5);
      return [
        Math.cos(angle) * 325 * radius,
        2 + Math.sin(angle * 2) * 1.9 + Math.cos(angle * 3) * 1.2,
        Math.sin(angle) * 225 * radius
      ];
    }),
    opponents: ['#1d69ca', '#f5b91b', '#f4f4e8', '#17a79d', '#762dc3', '#323b50', '#e2721e']
      .map((color, i) => ({color, baseSpeed: 43 + i * .9})),
    pitLane: {
      surface: [[-43.5, -12, .029, .139, -.04]],
      markings: [[-15.1, -14.93, .034, .131, -.025], [-24.8, -24.68, .039, .124, -.025]]
    },
    buildWorld: game => game.buildCapoVelaWorld()
  }, {
    id: 'baia-del-sale',
    name: 'Baia del Sale',
    laps: 1,
    halfRoad: 8.1,
    startFraction: .045,
    startPadding: 0,
    outerVerge: 12.9,
    vergeDrop: .38,
    gridPositions: [
      [-48, -2.45], [-5, -2.45], [-8, 2.45], [-15, -2.45], [-18, 2.45],
      [-25, -2.45], [-28, 2.45], [-35, -2.45], [-38, 2.45], [-45, 2.45]
    ],
    points: [
      [-350, 2.6, -173], [-300, 2.6, -178], [-215, 2.6, -178], [-75, 2.6, -178],
      [80, 2.6, -178], [232, 2.6, -178], [313, 2.6, -178], [342, 2.7, -174],
      [359, 3, -160], [379, 3.4, -153], [402, 3.7, -164], [425, 4.2, -159],
      [453, 5.1, -130], [479, 6.1, -86], [488, 7.8, -25], [477, 9.5, 50],
      [445, 11.8, 121], [399, 15.2, 178], [340, 18.3, 209], [266, 19.5, 222],
      [198, 17.4, 245], [138, 15.2, 273], [67, 13.8, 288], [-18, 12.6, 290],
      [-110, 10.6, 270], [-219, 8.5, 254], [-315, 7.3, 219], [-391, 6, 170],
      [-442, 5, 111], [-465, 4.1, 45], [-468, 3.4, -21], [-456, 3.1, -77],
      [-432, 2.9, -117], [-392, 2.7, -151]
    ],
    opponents: ['#13679b', '#e3b46b', '#e7e4dc', '#438477', '#8265a2', '#474c61', '#e36544', '#7192ab', '#d2ad34']
      .map((color, i) => ({color, baseSpeed: 46 + i * .8})),
    brakingGuide: {grip: 45, deceleration: 11, lookAhead: 18},
    cornerGrip: 55,
    buildWorld: game => {
      game.buildBaiaDelSaleWorld();
      game.buildScenery(() => game.buildBaiaBrakingZone());
    }
  }, {
    id: 'passo-dell-aquila',
    name: 'Passo dell’Aquila',
    laps: 1,
    halfRoad: 6.8,
    startFraction: .033,
    startPadding: 0,
    outerVerge: 13.6,
    vergeDrop: .38,
    gridPositions: [
      [-63, -2.62],
      ...Array.from({length: 11}, (_, i) => [-5 - i * 5.25, i % 2 ? -2.62 : 2.62])
    ],
    points: [
      [-330, 8, -240], [-262, 8, -246], [-145, 9, -246], [-55, 14, -245],
      [24, 22, -237], [102, 32, -216], [173, 44, -180], [236, 54, -140],
      [298, 62, -99], [354, 70, -58], [404, 78, -15], [435, 84, 38],
      [445, 86, 87], [435, 85, 116], [405, 82, 127], [370, 75, 116],
      [346, 69, 87], [323, 63, 61], [282, 58, 50], [238, 54, 67],
      [207, 52, 101], [197, 49, 139], [207, 45, 174], [232, 42, 197],
      [270, 40, 208], [303, 39, 229], [316, 36, 260], [305, 33, 292],
      [275, 31, 309], [222, 29, 321], [152, 27, 321], [80, 25, 308],
      [7, 22, 295], [-72, 18, 293], [-159, 16, 294], [-241, 14, 276],
      [-318, 12, 241], [-380, 10, 188], [-423, 9, 121], [-449, 8, 44],
      [-452, 8, -38], [-437, 8, -114], [-406, 8, -176], [-365, 8, -216]
    ],
    opponents: ['#165ca4', '#e3b046', '#eae2d7', '#408c71', '#8860ad', '#434c59',
      '#df6344', '#74a6b0', '#ce9432', '#a9465a', '#b6bc71']
      .map((color, i) => ({color, baseSpeed: 49 + i * .65})),
    brakingGuide: {grip: 40, deceleration: 10, lookAhead: 24},
    cornerGrip: 49,
    gradeForce: 9.81,
    brakingZones: [
      {apex: .350, outerSide: -1, distances: [150, 100, 50], warning: 122},
      {apex: .402, outerSide: 1, distances: [80, 40], warning: 64},
      {apex: .551, outerSide: -1, distances: [150, 100, 50], warning: 122}
    ],
    buildWorld: game => {
      game.buildPassoDellAquilaWorld();
      game.buildScenery(() => game.buildBrakingZones());
    }
  }, {
    id: 'cava-del-merlo',
    name: 'Cava del Merlo',
    laps: 1,
    halfRoad: 7.4,
    startFraction: .052,
    startPadding: 0,
    outerVerge: 13.2,
    vergeDrop: .4,
    vergeColor: '#a18c75',
    gridPositions: [
      [-74, -2.62],
      ...Array.from({length: 13}, (_, i) => [-5 - i * 5.25, i % 2 ? -2.62 : 2.62])
    ],
    points: [
      [-385, -3, -168], [-320, -10, -187], [-210, -12, -190], [-96, -12, -190],
      [42, -12, -190], [168, -12, -190], [260, -10, -190], [321, -8, -181],
      [357, -6, -154], [360, -5, -123], [339, -5, -102], [304, -7, -96],
      [272, -10, -80], [266, -11, -55], [285, -11, -33], [329, -10, -18],
      [390, -7, 4], [432, 0, 39], [448, 8, 90], [441, 15, 135],
      [412, 22, 171], [371, 27, 186], [332, 29, 181], [300, 28, 186],
      [284, 26, 212], [302, 24, 239], [340, 22, 250], [364, 19, 273],
      [353, 16, 304], [320, 12, 324], [267, 8, 329], [205, 3, 308],
      [151, -2, 269], [105, -7, 228], [49, -10, 211], [-12, -11, 230],
      [-49, -10, 276], [-88, -8, 310], [-144, -8, 314], [-190, -8, 289],
      [-217, -10, 255], [-245, -11, 228], [-275, -11, 208], [-318, -10, 209],
      [-347, -6, 181], [-336, -2, 138], [-312, 1, 112], [-318, 5, 74],
      [-360, 12, 60], [-410, 15, 64], [-454, 13, 35], [-471, 9, -14],
      [-460, 5, -72], [-430, 2, -127]
    ],
    opponents: ['#165ca4', '#d2a339', '#eae2d7', '#408c71', '#8860ad', '#434c59',
      '#df6344', '#74a6b0', '#ce9432', '#a9465a', '#b6bc71', '#4b4d9b', '#a17157']
      .map((color, i) => ({color, baseSpeed: 54.5 + i * .7})),
    brakingGuide: {grip: 44, deceleration: 12, lookAhead: 25},
    cornerGrip: 46,
    gradeForce: 9.81,
    brakingZones: [
      {apex: .274, outerSide: -1, distances: [150, 100, 50], warning: 124},
      {apex: .308, outerSide: 1, distances: [], warning: 0},
      {apex: .487, outerSide: 1, distances: [100, 50], warning: 74},
      {apex: .524, outerSide: -1, distances: [], warning: 0},
      {apex: .825, outerSide: -1, distances: [150, 100, 50], warning: 124},
      {apex: .851, outerSide: 1, distances: [], warning: 0},
      {apex: .867, outerSide: 1, distances: [], warning: 0}
    ],
    buildWorld: game => {
      game.buildCavaDelMerloWorld();
      game.buildScenery(() => game.buildBrakingZones());
    }
  }];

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
    "circuit": "Circuit",
    "circuit_map": "Circuit map",
    "steer_to_the_left": "Steer to the left",
    "steer_to_the_right": "Steer to the right",
    "label_3d_racing_circuit_w_accelerates_s_brakes": "3D racing circuit. W accelerates, S brakes, A left, D right. P pause.",
    "cannot_start_3d_graphics_check_that_webgl": "Cannot start 3D graphics. Check that WebGL is available and reload the widget.",
    "track_load_failed": "Could not load this circuit.",
    "retry": "RETRY",
    "go": "GO!",
    "hit_the_guardrail": "HIT THE GUARDRAIL",
    "collision": "COLLISION",
    "last_lap": "LAST LAP",
    "audio_on": "AUDIO: ON",
    "audio_off": "AUDIO: OFF",
    "best_lap": "BEST LAP —",
    "off_track": "OFF TRACK",
    "race_intro": "Brake before corners and stay on the asphalt.",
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
    "race_result": "Position {position} of {total} · Race time {time} · Best lap {best}. Ready for another race?",
    "game_mode": "Game mode",
    "practice": "Practice",
    "championship": "Race",
    "practice_intro": "Choose a circuit to practise.",
    "championship_intro": "Finish in the top five to advance to the next circuit.",
    "start_practice": "Start practice",
    "resume_championship": "Continue championship",
    "championship_progress": "Circuit {stage} of {total} · {laps} laps",
    "next_circuit": "Next circuit",
    "top_five_required": "Finish in the top five to advance.",
    "retry_circuit": "Retry circuit",
    "championship_complete": "Championship complete",
    "championship_standings": "Championship results",
    "championship_result_line": "Position {position} of {total} · {time} · Best lap {best}",
    "back_to_menu": "Back to menu",
    "new_championship": "New championship",
    "confirm_new_championship": "Start a new championship? Your current progress will be reset.",
    "cancel_restart": "Cancel",
    "progress_not_saved": "Progress could not be saved on this device."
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
    this.playMode = 'practice';
    this.campaignSaveFailed = false;
    this.confirmingRestart = false;
    this.campaignResults = this.readCampaign();
    this.track = this.trackDefinitions[0];
    this.practiceTrack = this.track;
    this.trackSelect = this.field('track_select').get();
    for (const track of this.trackDefinitions) {
      const option = document.createElement('option');
      option.value = track.id;
      option.textContent = track.name;
      this.trackSelect.appendChild(option);
    }
    this.state = this.newRaceState('intro');
    this.declare({
      primary: () => { this.requestTilt(); this.primary(); this.unlockAudio(); },
      pause: () => { this.togglePause(); if (this.state.mode !== 'paused') this.unlockAudio(); },
      camera: () => this.changeCamera(),
      audio: () => this.toggleAudio(),
      quality: () => this.toggleQuality(),
      practice: () => this.selectPlayMode('practice'),
      campaign: () => this.selectPlayMode('campaign'),
      menu: () => this.showPracticeMenu(),
      restart: () => this.toggleRestart()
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
      const threeModule = customElements.get('zx-widget')
        ? import(new URL('assets/js/three/three.module.js', document.baseURI).href)
        : window.THREE?.REVISION === '186'
          ? Promise.resolve(window.THREE)
          : import('https://cdn.jsdelivr.net/npm/three@0.186.0/+esm');
      const THREE = await threeModule;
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
      this.camera3d = new THREE.PerspectiveCamera(59, 1, .15, 2200);
      this.cameraPosition = new THREE.Vector3();
      this.lookPosition = new THREE.Vector3();
      this.installInputs();
      this.loadTrack(this.track);
    } catch (error) {
      if (this.disposed) return;
      console.error('Pole Racing 2 could not initialize WebGL', error);
      this.state.mode = 'error';
      this.field('loading').get().textContent = this.labels.cannot_start_3d_graphics_check_that_webgl;
      this.releaseGraphics(); this.refreshUI();
    }
  }

  get raceLaps() {
    return this.playMode === 'campaign' ? 3 : this.track.laps;
  }

  canSelectTrack() {
    return this.playMode === 'practice' && this.canSelectMode();
  }

  canSelectMode() {
    return !this.disposed && Boolean(this.renderer) && !this.confirmingRestart &&
      (['intro', 'track-error'].includes(this.state.mode) ||
        (this.playMode === 'practice' && this.state.mode === 'finished'));
  }

  selectTrack(id) {
    const track = this.trackDefinitions.find(entry => entry.id === id);
    if (track && this.canSelectTrack()) {
      this.practiceTrack = track;
      if (!this.ready || track !== this.track) this.loadTrack(track);
    }
    this.trackSelect.value = this.track.id;
  }

  loadTrack(track, mode = 'intro') {
    this.ready = false;
    this.syncActivity();
    this.releaseTrack();
    this.track = track;
    this.state = this.newRaceState(mode);
    this.uiClock = 0;
    const loading = this.field('loading').get();
    try {
      this.scene = new this.T.Scene();
      this.scene.background = new this.T.Color('#a7cedc');
      this.sceneryDetails = [];
      this.buildTrack();
      this.buildOpponentSpeedGuide();
      track.buildWorld(this);
      this.applyQuality();
      this.player = this.makeCar('#ef472e', 7, true);
      this.scene.add(this.player);
      this.opponents = track.opponents.map(({color, baseSpeed}, i) => {
        const car = this.makeCar(color, i + 1);
        this.scene.add(car);
        return {car, baseSpeed, phase: i * 1.7};
      });
      this.resetGrid();
      this.buildMap();
      this.updateCars();
      this.updateCamera(1, true);
      this.ready = true;
      this.resize();
    } catch (error) {
      console.error('Pole Racing 2 could not load circuit', track.id, error);
      this.releaseTrack();
      this.renderer.clear();
      this.field('map_track').get().removeAttribute('points');
      this.state.mode = 'track-error';
    }
    loading.style.display = 'none';
    this.refreshUI();
  }

  buildTrack() {
    const T = this.T;
    const track = this.track;
    const points = track.points.map(point => new T.Vector3(...point));
    this.curve = new T.CatmullRomCurve3(points, true, 'catmullrom', .5);
    this.curve.arcLengthDivisions = 2200;
    this.length = this.curve.getLength();
    this.halfRoad = track.halfRoad;
    this.startOffset = this.length * track.startFraction + track.startPadding;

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
    const verge = material({map: grit, color: track.vergeColor ?? '#7d814d'});
    const white = material({color: '#ded8c4'});
    const black = material({color: '#283037'});
    const curbWhite = material({map: curb, color: '#f5e6d7'});
    const curbRed = material({map: curb, color: '#a43c29'});
    const terrainHeight = frame => track.vergeDrop === undefined ? -2.65 - frame.p.y : -track.vergeDrop;
    const outerVerge = track.outerVerge ?? 58;
    const laneScale = this.halfRoad / 7.2;
    const ribbon = (parts, surface, across, along) => {
      const scaled = parts.map(([left, right, ...rest]) => [left * laneScale, right * laneScale, ...rest]);
      this.ribbon(scaled, surface, across, along);
    };
    ribbon([[-8.8, 8.8, 0, 1, -.06]], shoulder, 4, 5);
    ribbon([[-7.2, 7.2, 0, 1, 0]], road, 14.4, 16);
    ribbon([[-12, -8.8, 0, 1, -.075], [8.8, 12, 0, 1, -.075]], verge, 3, 5);
    ribbon([
      [-outerVerge, -12, 0, 1, [terrainHeight, -.075]],
      [12, outerVerge, 0, 1, [-.075, terrainHeight]]
    ], verge, 5.5, 6);
    if (track.pitLane) {
      this.ribbon(track.pitLane.surface, material({map: asphalt, color: '#c4b8aa'}), 12, 14);
      this.ribbon(track.pitLane.markings, material({color: '#e5b55d'}));
    }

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
        ((row + col) % 2 ? darkGrid : paint).push([
          x, x + .895, track.startFraction + row * .00048, track.startFraction + (row + 1) * .00048, .025, 1
        ]);
      }
    }
    for (let slot = 0; slot <= track.opponents.length; slot++) {
      const position = track.gridPositions?.[slot];
      const x = position ? position[1] / laneScale : slot % 2 ? -2.4 : 2.4;
      const end = position ? (this.startOffset + position[0] + 1.9) / this.length : track.startFraction - .001 - slot * .0019;
      const start = position ? end - 3.8 / this.length : end - .00125;
      paint.push([x - 1.1, x + 1.1, start, start + .00008, .02, 1]);
      paint.push([x - 1.1, x - 1, start, end, .02, 2], [x + 1, x + 1.1, start, end, .02, 2]);
    }
    ribbon(paint, white);
    ribbon(darkGrid, black);
    ribbon(redSegments, curbRed, .8, 1.8);
    ribbon(whiteSegments, curbWhite, .8, 1.8);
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

  buildCapoVelaWorld() {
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

    const start = at(this.track.startFraction);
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
    this.buildCapoVelaScenery();
  }

  buildCapoVelaScenery() {
    this.buildScenery(() => {
      this.buildLapDetails();
      this.buildInlandScenery();
      this.buildOliveGroves();
      this.buildCoastalScenery();
    });
  }

  buildBaiaDelSaleWorld() {
    const T = this.T;
    this.scene.background = new T.Color('#c4b8a8');
    this.scene.fog = new T.Fog('#c4b8a8', 245, 1390);
    this.scene.add(new T.HemisphereLight('#cfebf3', '#98836e', 1.8));
    const sun = new T.DirectionalLight('#ffe3b5', 2.45);
    this.sunOffset = new T.Vector3(208, 105, -145);
    sun.position.copy(this.sunOffset);
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 385});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -.00012;
    sun.shadow.normalBias = .045;
    this.sun = sun;
    this.scene.add(sun, sun.target);

    const sky = new T.Mesh(new T.SphereGeometry(1600, 30, 18), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        zenith: {value: new T.Color('#608ca5')}, horizon: {value: new T.Color('#eed4ab')},
        glowTint: {value: new T.Color('#ffdfa3')}, sunDirection: {value: this.sunOffset.clone().normalize()}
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
        uniform vec3 glowTint;
        uniform vec3 sunDirection;
        void main() {
          vec3 ray = normalize(skyDirection);
          float facingSun = max(0.0, dot(ray, sunDirection));
          float band = smoothstep(0.0, 0.64, ray.y);
          vec3 color = mix(horizon, zenith, band);
          color += glowTint * (0.25 * pow(facingSun, 12.0) + 1.35 * smoothstep(0.9988, 0.9995, facingSun));
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    sky.renderOrder = -10;
    this.scene.add(sky);

    const material = (color, options = {}) => new T.MeshStandardMaterial({color, roughness: .88, ...options});
    const sandGrain = this.circuitTexture(128, 128, (ctx, random, size) => {
      ctx.fillStyle = '#d4c7b1';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 2900; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(242,236,218,.37)' : 'rgba(115,100,86,.27)';
        ctx.fillRect(random() * size, random() * size, 1 + random() * 2.3, 1.4);
      }
    });
    const landGeometry = new T.PlaneGeometry(1, 1, 76, 80);
    const landPosition = landGeometry.getAttribute('position');
    const landUv = landGeometry.getAttribute('uv');
    const landColors = [];
    const shore = new T.Color('#c5a681'), shrub = new T.Color('#8a8d63'), rockTone = new T.Color('#9c937d');
    const tint = new T.Color();
    const route = this.curve.getSpacedPoints(140);
    for (let i = 0; i < landPosition.count; i++) {
      const x = landPosition.getX(i) * 2950;
      const z = (landPosition.getY(i) + .5) * 1990 - 214;
      const saltField = T.MathUtils.smoothstep(x, -790, -710) * (1 - T.MathUtils.smoothstep(x, -380, -305)) *
        (1 - T.MathUtils.smoothstep(z, 550, 630));
      const ridge = Math.max(0, z - 340) * .17 * (1 - saltField) *
        (.58 + .28 * Math.sin(x * .008 + z * .006) + .17 * Math.cos(x * .021 - z * .009));
      const flank = z > 80 ? Math.max(0, Math.abs(x) - 590) * .074 * (.51 + .49 * Math.cos(z * .009)) : 0;
      const quayGrade = (1 - T.MathUtils.smoothstep(z, -105, -25)) * (1 - T.MathUtils.smoothstep(Math.abs(x), 500, 575));
      let height = -2.72 + quayGrade * 3.83 + ridge + flank * (1 - saltField);
      if (Math.abs(x) < 585 && z < 385) {
        let closest = 86 ** 2, roadHeight = height;
        for (let j = 1; j < route.length; j++) {
          const a = route[j - 1], b = route[j], dx = b.x - a.x, dz = b.z - a.z;
          const t = T.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
          const distance = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
          if (distance < closest) {
            closest = distance;
            roadHeight = T.MathUtils.lerp(a.y, b.y, t);
          }
        }
        const bank = 1 - T.MathUtils.smoothstep(Math.sqrt(closest), 22, 86);
        height += Math.max(0, roadHeight - 2.15 - height) * bank;
      }
      landPosition.setXYZ(i, x, height, z);
      landUv.setXY(i, x / 22, z / 22);
      tint.copy(shore).lerp(shrub, T.MathUtils.clamp((z + 70) / 800, 0, .61));
      tint.lerp(rockTone, T.MathUtils.clamp((ridge + flank - 25) / 137, 0, .88));
      tint.multiplyScalar(.94 + .06 * Math.sin(x * .064 + z * .035));
      landColors.push(tint.r, tint.g, tint.b);
    }
    landGeometry.setAttribute('color', new T.Float32BufferAttribute(landColors, 3));
    landGeometry.computeVertexNormals();
    const land = new T.Mesh(landGeometry, material(0xffffff, {map: sandGrain, vertexColors: true, side: T.DoubleSide}));
    land.receiveShadow = true;
    this.scene.add(land);

    const vergeEdge = this.track.outerVerge * this.halfRoad / 7.2;
    this.ribbon([
      [-vergeEdge, -vergeEdge, 0, 1, [-4.6, -this.track.vergeDrop]],
      [vergeEdge, vergeEdge, 0, 1, [-this.track.vergeDrop, -4.6]]
    ], material('#9e876a', {map: sandGrain, side: T.DoubleSide}), 1, 7);

    const waterTexture = this.circuitTexture(256, 256, (ctx, random, size) => {
      ctx.fillStyle = '#408087';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 760; i++) {
        ctx.fillStyle = i % 7 === 0 ? 'rgba(198,193,142,.31)' : 'rgba(108,158,162,.25)';
        ctx.fillRect(random() * size, random() * size, 4 + random() * 26, .6 + random() * .66);
      }
    });
    waterTexture.repeat.set(77, 41);
    const seaMaterial = material('#aac4bc', {
      map: waterTexture, roughness: .55, metalness: .08
    });
    const sea = new T.Mesh(new T.PlaneGeometry(4000, 2000), seaMaterial);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -5.85, -1235);
    const basinGeometry = new T.PlaneGeometry(113, 24);
    const basinUv = basinGeometry.getAttribute('uv');
    for (let i = 0; i < basinUv.count; i++) basinUv.setXY(i, basinUv.getX(i) * .045, basinUv.getY(i) * .025);
    const basin = new T.Mesh(basinGeometry, seaMaterial);
    basin.rotation.x = -Math.PI / 2;
    basin.position.set(162, -5.845, -225.8);
    this.scene.add(sea, basin);

    const concrete = material('#b4aaa0', {map: sandGrain});
    const deck = material('#898583', {map: sandGrain});
    const weathered = material('#777d78');
    const band = material('#d9b477');
    const rubber = material('#353944');
    const steel = material('#404f5c', {roughness: .61, metalness: .33});
    const rust = material('#a64937', {roughness: .72, metalness: .17});
    const ivory = material('#e4d9b7');
    const salt = material('#eee4d0', {roughness: 1});
    const window = material('#4f707f', {roughness: .45, metalness: .24});
    const saltWater = material('#6b9999', {roughness: .47, metalness: .10});
    const cladding = this.circuitTexture(128, 64, (ctx, random, size, height) => {
      ctx.fillStyle = '#d7d0c3';
      ctx.fillRect(0, 0, size, height);
      for (let x = 1; x < size; x += 8) {
        ctx.fillStyle = '#aba496';
        ctx.fillRect(x, 0, 2, height);
        ctx.fillStyle = '#f1e7d8';
        ctx.fillRect(x + 2, 0, 1.2, height);
      }
      ctx.fillStyle = 'rgba(70,62,54,.36)';
      ctx.fillRect(0, height - 4, size, 4);
      ctx.fillRect(0, 0, size, 2);
      for (let i = 0; i < 170; i++) ctx.fillRect(random() * size, random() * height, 1, 1);
    });
    const cargoColors = ['#b2624e', '#687d82', '#9d977d', '#a08358'].map(color => material(color, {map: cladding}));
    const warehouseCladding = material('#b6a58c', {map: cladding});
    const boxGeometry = new T.BoxGeometry(1, 1, 1);
    const cylinder = new T.CylinderGeometry(.5, .5, 1, 9);
    const iron = new T.CylinderGeometry(.46, .5, 1, 7);
    const saltPile = new T.ConeGeometry(1, 1, 9);
    const hullGeometry = new T.BufferGeometry();
    hullGeometry.setAttribute('position', new T.Float32BufferAttribute([
      -.5, .5, -.43, -.5, .5, .43, .29, .5, .5, .5, .5, 0, .29, .5, -.5,
      -.44, -.5, -.22, -.44, -.5, .22, .21, -.5, .26, .42, -.5, 0, .21, -.5, -.26
    ], 3));
    hullGeometry.setIndex([0,1,2,0,2,3,0,3,4,0,5,6,0,6,1,1,6,7,1,7,2,2,7,8,2,8,3,
      3,8,9,3,9,4,4,9,5,4,5,0,5,9,8,5,8,7,5,7,6]);
    hullGeometry.computeVertexNormals();
    const charterHull = material('#3e5b65', {side: T.DoubleSide});
    const tugHull = material('#9e503d', {side: T.DoubleSide});

    const batches = new Map(), pose = new T.Object3D();
    const batch = (geometry, surface, x, y, z, width, height, depth, pitch = 0, yaw = 0, roll = 0) => {
      const cell = Math.floor((x + 720) / 165);
      const key = [cell, geometry.id, surface.id].join('/');
      if (!batches.has(key)) batches.set(key, {geometry, material: surface, matrices: []});
      pose.position.set(x, y, z);
      pose.scale.set(width, height, depth);
      pose.rotation.set(pitch, yaw, roll, 'YXZ');
      pose.updateMatrix();
      batches.get(key).matrices.push(pose.matrix.clone());
    };
    const box = (surface, x, y, z, w, h, d, pitch = 0, yaw = 0, roll = 0) => {
      batch(boxGeometry, surface, x, y, z, w, h, d, pitch, yaw, roll);
    };
    const beam = (surface, from, to, width, depth = width) => {
      const delta = new T.Vector3().fromArray(to).sub(new T.Vector3().fromArray(from));
      const direction = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.clone().normalize());
      const rotation = new T.Euler().setFromQuaternion(direction, 'YXZ');
      const middle = from.map((value, i) => (value + to[i]) * .5);
      box(surface, ...middle, width, delta.length(), depth, rotation.x, rotation.y, rotation.z);
    };

    // Two quays and a recessed harbor basin leave water visible alongside the straight.
    for (const [left, right] of [[-532, 106], [218, 508]]) {
      const mid = (left + right) / 2, width = right - left;
      box(concrete, mid, -2.45, -229.5, width, 7, 31.5);
      box(deck, mid, 1.11, -227.8, width, .22, 33.2);
      box(weathered, mid, .19, -245.08, width, .33, .34);
      box(band, mid, 1.23, -241.6, width, .045, .15);
      for (let x = left + 6; x < right; x += 12.7) {
        box(rubber, x, -.85, -245.49, .85, 2.06, .48);
        batch(cylinder, steel, x, 1.44, -243.45, .49, .59, .49);
        batch(cylinder, band, x, 1.75, -243.45, .62, .15, .62);
      }
    }
    box(concrete, 160, -2.25, -213, 112, 6.6, 3.2);
    box(deck, 160, 1.12, -211.9, 112, .23, 3.8);
    box(band, 160, 1.24, -213.12, 112, .046, .13);
    for (let x = 112; x < 217; x += 9) box(rubber, x, -.7, -214.78, .68, 1.9, .4);

    for (const [index, craneX] of [-229, 59, 264].entries()) {
      const mastZ = -235.4, top = 23.8 + (index % 2) * 2.3;
      for (const side of [-1, 1]) {
        const x = craneX + side * 4.65;
        box(steel, x, 1.53, mastZ + 3.5, 2.16, .64, 15.6);
        beam(rust, [x, 1.75, mastZ + 9.5], [x, top, mastZ + 2.1], .94);
        beam(rust, [x, 1.75, mastZ - 5.2], [x, top, mastZ - 1.33], .94);
        beam(steel, [x, 7.3, mastZ + 8.6], [x, 14.5, mastZ - 3.2], .32);
        box(rust, x, top, mastZ - 18.5, .71, .92, 48.5);
        box(steel, x, top - 1.05, mastZ - 18.5, .28, .15, 47.6);
      }
      box(rust, craneX, top + .42, mastZ + 3, 10.1, 1.08, 2.22);
      box(steel, craneX, top - 2.38, mastZ + 4.5, 9.95, .54, 2.48);
      box(steel, craneX, top + 1.12, mastZ + 7, 6.8, 1.24, 6.3);
      beam(rust, [craneX, top + .55, mastZ + 2], [craneX, top + 11.5, mastZ + 1.3], .93);
      beam(steel, [craneX, top + 11.1, mastZ + 1.3], [craneX, top + .6, mastZ - 38], .24);
      beam(steel, [craneX, top + 11.1, mastZ + 1.3], [craneX, top + .52, mastZ + 11.7], .19);
      box(ivory, craneX + 4.2, top - 2.04, mastZ - 5.6, 2.28, 1.78, 2.22);
      box(window, craneX + 4.2, top - 1.92, mastZ - 6.75, 1.81, .94, .08);
      box(steel, craneX, top - .38, mastZ - 29, 5.51, 1.15, 2.14);
      for (const side of [-1, 1]) box(steel, craneX + side * 1.82, top - 6.5, mastZ - 29, .058, 12.5, .058);
      box(band, craneX, top - 12.76, mastZ - 29, 5.2, .4, 2.25);
    }

    for (const [cluster, center] of [-325, -155, -61, 347].entries()) {
      for (let stack = 0; stack < 4; stack++) {
        const x = center + stack * 12.8;
        for (let row = 0; row < 2; row++) {
          const z = -223.35 - row * 3.04;
          const tiers = 1 + ((stack + row * 2 + cluster) % 4 === 1 ? 2 : (stack + cluster) % 2);
          for (let tier = 0; tier < tiers; tier++) {
            const y = 2.52 + tier * 2.58;
            box(cargoColors[(stack + row + tier * 3 + cluster) % cargoColors.length], x + (tier % 2) * .12, y, z, 12.13, 2.52, 2.48);
            box(steel, x - 5.46, y, z + 1.26, .058, 2.14, .045);
            box(steel, x + 5.46, y, z + 1.26, .058, 2.14, .045);
            box(ivory, x - 4.57, y + .55, z + 1.259, 1.11, .26, .033);
          }
        }
      }
    }

    for (const [boatX, boatZ, boatScale, surface] of [[158, -226, .72, tugHull], [-89, -259, 1, charterHull], [307, -276, 1.25, charterHull]]) {
      const hullLength = 36 * boatScale, hullDepth = 8.2 * boatScale;
      const hullCenter = -5.82 + 1.57 * boatScale;
      const deckHeight = hullCenter + 1.86 * boatScale;
      batch(hullGeometry, surface, boatX, hullCenter, boatZ, hullLength, 3.72 * boatScale, hullDepth);
      box(ivory, boatX - 1.5 * boatScale, deckHeight, boatZ, hullLength * .74, .22, hullDepth * .75);
      box(ivory, boatX - 5 * boatScale, deckHeight + 1.55, boatZ, 9.1 * boatScale, 3.1, 5.72 * boatScale);
      box(window, boatX - 5 * boatScale, deckHeight + 2.25, boatZ + 2.88 * boatScale, 7.65 * boatScale, .79, .085);
      box(steel, boatX - 5 * boatScale, deckHeight + 3.16, boatZ, 9.94 * boatScale, .18, 6.16 * boatScale);
      box(rust, boatX - 8.94 * boatScale, deckHeight + 3.98, boatZ - .57, 1.03, 1.58, .92);
      box(steel, boatX - 1.1 * boatScale, deckHeight + 4.85, boatZ, .13, 3.46, .13);
      box(ivory, boatX - 1.1 * boatScale, deckHeight + 6.18, boatZ, 2.38, .11, .18);
      for (const side of [-1, 1]) box(steel, boatX + 6.7 * boatScale, deckHeight + .46, boatZ + side * hullDepth * .34, hullLength * .32, .076, .087);
    }

    for (const [x, z] of [[-213, -112], [45, -105], [245, -113]]) {
      const yard = 1.34;
      box(deck, x, yard - .3, z, 89.5, .6, 38.6);
      box(warehouseCladding, x, yard + 4.25, z, 72.8, 8.5, 26.35);
      for (const side of [-1, 1]) box(steel, x, yard + 9.15, z + side * 6.65, 75.6, .35, 14.1, -side * .19);
      for (const column of [-27, -9, 9, 27]) {
        box(steel, x + column, yard + 2.4, z - 13.26, 6.5, 4.74, .22);
        box(weathered, x + column, yard + 2.2, z - 13.41, 5.97, 4.32, .14);
        box(ivory, x + column, yard + 5.87, z - 13.3, 5.3, .18, .24);
        box(window, x + column, yard + 6.72, z - 13.28, 7.6, .84, .12);
      }
      for (const vent of [-19, 0, 24]) {
        batch(iron, weathered, x + vent, yard + 10.55, z, .92, 1.54, .92);
        batch(cylinder, steel, x + vent, yard + 11.3, z, 1.54, .17, 1.54);
      }
    }

    for (let lane = 0; lane < 5; lane++) {
      for (let stage = 0; stage < 3; stage++) {
        const x = -650 + lane * 59, z = 365 + stage * 64;
        box(concrete, x, -1.6, z, 54, 1.3, 58);
        box((lane + stage) % 4 === 0 ? salt : saltWater, x, -.916, z, 50.8, .075, 54.8);
        if (stage === 1) batch(saltPile, salt, x + ((lane % 2) ? 17 : -16), 1.82, z - 17.5, 5.1, 5.4, 4.5);
      }
    }
    for (const [x, y, z] of [[-600, -2.4, 86], [-614, .4, 174], [548, -1.5, 302], [564, 0, 326]]) {
      for (let i = 0; i < 6; i++) {
        batch(saltPile, i % 2 ? concrete : salt, x + (i % 3) * 9.7, y + 2.5, z + Math.floor(i / 3) * 10, 5.1, 6.45 + i % 3, 6.05);
      }
    }

    for (const {geometry, material: surface, matrices} of batches.values()) {
      const mesh = new T.InstancedMesh(geometry, surface, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.computeBoundingSphere();
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    this.buildScenery(() => {
      const start = this.track.startFraction;
      const gap = this.halfRoad + 3.45;
      for (const side of [-1, 1]) {
        this.placeScenery(this.sceneryBox, steel, start, [side * gap, 3.45, 0], [.45, 6.9, .6]);
        this.placeScenery(this.sceneryBox, concrete, start, [side * gap, .27, 0], [1.01, .59, 1.28]);
      }
      this.placeScenery(this.sceneryBox, steel, start, [0, 6.62, 0], [gap * 2.06, 1.47, 1.17]);
      this.placeScenery(this.sceneryBox, rust, start, [0, 7.38, 0], [gap * 2.08, .11, 1.28]);
      for (let i = 0; i < 5; i++) {
        this.placeScenery(this.sceneryBox, rust, start, [(i - 2) * .56, 5.74, -.47], [.29, .29, .34], {detail: true});
      }
      this.circuitSign(this.frameAt(start * this.length), 0, 6.64, -.6, 12.1, 1.24, 'BAIA DEL SALE', '#243544', '#ffedcc');
    });
  }

  buildBaiaBrakingZone() {
    const T = this.T;
    const rail = new T.MeshStandardMaterial({color: '#7c8b87', roughness: .75, side: T.DoubleSide});
    const post = new T.Color('#485557');
    const concrete = new T.Color('#e9ddd0');
    const red = new T.Color('#ba4c3b');
    const panel = new T.PlaneGeometry(1, 1);
    const railX = this.halfRoad + 2.9;
    const rails = [];
    for (const side of [-1, 1]) {
      const x = side * railX;
      const inside = x - side * .11;
      for (const height of [.60, .98]) {
        rails.push([x, x, 0, 1, [height - .16, height]]);
        rails.push([Math.min(x, inside), Math.max(x, inside), 0, 1, height]);
      }
      const posts = Math.ceil(this.length / 9.5);
      for (let i = 0; i < posts; i++) {
        this.placeScenery(this.sceneryBox, post, i / posts, [x + side * .05, .50, 0], [.12, 1.11, .13]);
      }
    }
    this.ribbon(rails, rail);

    const entry = .285;
    for (const [index, distance] of [150, 100, 50].entries()) {
      const fraction = entry - distance / this.length;
      const map = this.circuitTexture(160, 96, (ctx, random, width, height) => {
        ctx.fillStyle = '#f5eedb';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#b64a3b';
        ctx.fillRect(0, 0, width, 9);
        ctx.fillStyle = '#273639';
        ctx.font = 'bold 61px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(distance), width / 2, height / 2 + 5);
      }, false);
      const face = new T.MeshStandardMaterial({map, roughness: .86});
      const side = index === 1 ? -1 : 1;
      const x = side * (railX + 1.1);
      this.placeScenery(this.sceneryBox, post, fraction, [x, .71, 0], [.13, 1.58, .13]);
      this.placeScenery(this.sceneryBox, post, fraction, [x, 1.64, 0], [1.84, 1.12, .09]);
      this.placeScenery(panel, face, fraction, [x, 1.64, -.052], [1.78, 1.07, 1], {yaw: Math.PI});
    }

    for (let i = 0; i < 12; i++) {
      const fraction = .283 + i * .0032;
      const side = i < 6 ? -1 : 1;
      this.placeScenery(this.sceneryBox, i % 2 ? red : concrete, fraction,
        [side * (railX + .7), .30, 0], [.64, .79, this.length * .00305]);
    }
    const sign = .275, x = railX + 1.4;
    this.placeScenery(this.sceneryBox, post, sign, [x, 1.04, 0], [.16, 2.25, .16]);
    this.circuitSign(this.frameAt(sign * this.length), x, 2.08, -.10, 3.8, .83,
      'CHICANE', '#56372f', '#fff1d2');

    const skid = new T.MeshStandardMaterial({
      color: '#242527', transparent: true, opacity: .30, depthWrite: false, roughness: 1, side: T.DoubleSide
    });
    this.ribbon([[-2.42, -2.13, .273, .285, .021], [-1.46, -1.17, .273, .285, .021],
      [2.4, 2.64, .276, .287, .021]], skid);
  }

  buildPassoDellAquilaWorld() {
    const T = this.T;
    this.scene.background = new T.Color('#bbcdd0');
    this.scene.fog = new T.Fog('#bbcdd0', 310, 1850);
    this.scene.add(new T.HemisphereLight('#d5e9f4', '#818276', 1.65));
    const sun = new T.DirectionalLight('#ffecd0', 2.67);
    this.sunOffset = new T.Vector3(-134, 168, -121);
    sun.position.copy(this.sunOffset);
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {left: -35, right: 35, top: 35, bottom: -35, near: 10, far: 365});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -.00012;
    sun.shadow.normalBias = .045;
    this.sun = sun;
    this.scene.add(sun, sun.target);

    const sky = new T.Mesh(new T.SphereGeometry(1640, 30, 18), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        zenith: {value: new T.Color('#457fa5')}, horizon: {value: new T.Color('#e0e9e9')},
        glowTint: {value: new T.Color('#f4dcc1')}, sunDirection: {value: this.sunOffset.clone().normalize()}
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
        uniform vec3 glowTint;
        uniform vec3 sunDirection;
        void main() {
          vec3 ray = normalize(skyDirection);
          float facingSun = max(0.0, dot(ray, sunDirection));
          vec3 color = mix(horizon, zenith, smoothstep(0.01, 0.62, ray.y));
          color += glowTint * 0.25 * pow(facingSun, 10.0);
          float wisp = sin(39.0 * ray.y + ray.x * 17.0 - ray.z * 11.0) * sin(ray.x * 21.0 + ray.y * 45.0);
          color += horizon * 0.13 * smoothstep(0.46, 0.89, wisp) * smoothstep(0.1, 0.23, ray.y) * (1.0 - smoothstep(0.42, 0.67, ray.y));
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    sky.renderOrder = -10;
    this.scene.add(sky);

    const vergeEdge = (this.track.outerVerge ?? 13.6) * this.halfRoad / 7.2;
    const vergeDrop = this.track.vergeDrop ?? .42;
    const footprint = vergeEdge + 10;
    const sampleCount = Math.ceil(this.length / 3.2);
    const samples = Array.from({length: sampleCount}, (_, index) => this.frameAt(index * this.length / sampleCount).p);
    const cellSize = 58, gradeRadius = 102;
    const gradeCells = new Map();
    const cellKey = (x, z) => x + '/' + z;
    for (let index = 0; index < samples.length; index++) {
      const a = samples[index], b = samples[(index + 1) % samples.length];
      const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y;
      const segment = {a, dx, dy, dz, reciprocalLength: 1 / Math.max(.001, dx * dx + dz * dz)};
      const left = Math.floor((Math.min(a.x, b.x) - gradeRadius) / cellSize);
      const right = Math.floor((Math.max(a.x, b.x) + gradeRadius) / cellSize);
      const low = Math.floor((Math.min(a.z, b.z) - gradeRadius) / cellSize);
      const high = Math.floor((Math.max(a.z, b.z) + gradeRadius) / cellSize);
      for (let row = low; row <= high; row++) {
        for (let column = left; column <= right; column++) {
          const key = cellKey(column, row);
          if (!gradeCells.has(key)) gradeCells.set(key, []);
          gradeCells.get(key).push(segment);
        }
      }
    }
    const terrainAt = (x, z) => {
      const crest = 62 * Math.exp(-(((x - 460) / 215) ** 2 + ((z - 108) / 188) ** 2));
      const foothills = 9 + Math.max(0, -x - 380) * .096 + Math.max(0, z - 235) * .111 +
        Math.max(0, -z - 245) * .095 + Math.max(0, x - 465) * .087;
      const roughness = Math.sin(x * .016 + z * .013) * 3.6 + Math.sin(x * .037 - z * .022) * 1.55;
      const background = foothills + crest + roughness;
      const segments = gradeCells.get(cellKey(Math.floor(x / cellSize), Math.floor(z / cellSize))) ?? [];
      let minimumDistance = gradeRadius * gradeRadius;
      let yAtNearest = background, maxSafe = Infinity;
      for (const {a, dx, dy, dz, reciprocalLength} of segments) {
        const px = x - a.x, pz = z - a.z;
        const t = T.MathUtils.clamp((px * dx + pz * dz) * reciprocalLength, 0, 1);
        const ox = px - dx * t, oz = pz - dz * t;
        const distance = ox * ox + oz * oz;
        const height = a.y + dy * t;
        if (distance < minimumDistance) {
          minimumDistance = distance;
          yAtNearest = height;
        }
        // All nearby sections constrain terrain height, including the lower leg of a close hairpin.
        if (distance < (footprint + 10) ** 2) {
          const allowance = Math.sqrt(distance) * .24;
          maxSafe = Math.min(maxSafe, height - 1.9 + allowance);
        }
      }
      const distance = Math.sqrt(minimumDistance);
      const mix = T.MathUtils.smoothstep(distance, footprint, gradeRadius);
      const ground = T.MathUtils.lerp(yAtNearest - 1.9 + roughness * mix, background, mix);
      return {y: Math.min(ground, maxSafe), distance};
    };

    const surfaceTexture = this.circuitTexture(128, 128, (ctx, random, size) => {
      ctx.fillStyle = '#d1ccc1';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 4300; i++) {
        ctx.fillStyle = i % 4 ? 'rgba(230,225,209,.27)' : 'rgba(92,88,83,.26)';
        ctx.fillRect(random() * size, random() * size, .7 + random() * 2.0, .6 + random() * 1.9);
      }
    });
    const groundSurface = new T.MeshStandardMaterial({map: surfaceTexture, vertexColors: true, roughness: .97});
    const alpine = new T.Color('#849166'), dry = new T.Color('#a5a17f'), rockTint = new T.Color('#ada394');
    const slate = new T.Color('#7b7971'), tint = new T.Color();
    const gridAxis = (low, nearLow, nearHigh, high) => {
      const next = [];
      for (let value = low; value < nearLow; value += 45) next.push(value);
      for (let value = nearLow; value < nearHigh; value += 4.5) next.push(value);
      for (let value = nearHigh; value <= high; value += 45) next.push(value);
      return next;
    };
    const cols = gridAxis(-1320, -520, 510, 1320), rows = gridAxis(-1130, -300, 385, 1260);
    const count = cols.length * rows.length;
    const heights = new Float32Array(count);
    for (let row = 0; row < rows.length; row++) {
      for (let col = 0; col < cols.length; col++) {
        heights[row * cols.length + col] = terrainAt(cols[col], rows[row]).y;
      }
    }
    const vertex = (row, col) => {
      const x = cols[col], z = rows[row], y = heights[row * cols.length + col];
      const a = Math.max(0, col - 1), b = Math.min(cols.length - 1, col + 1);
      const c = Math.max(0, row - 1), d = Math.min(rows.length - 1, row + 1);
      const nx = (heights[row * cols.length + a] - heights[row * cols.length + b]) / (cols[b] - cols[a]);
      const nz = (heights[c * cols.length + col] - heights[d * cols.length + col]) / (rows[d] - rows[c]);
      const scale = 1 / Math.sqrt(1 + nx * nx + nz * nz);
      return {x, y, z, nx: nx * scale, ny: scale, nz: nz * scale};
    };
    // Each tile carries seam-aligned normals, allowing surrounding terrain to be frustum culled.
    const tile = 27;
    for (let startRow = 0; startRow < rows.length - 1; startRow += tile) {
      for (let startCol = 0; startCol < cols.length - 1; startCol += tile) {
        const endRow = Math.min(rows.length - 1, startRow + tile), endCol = Math.min(cols.length - 1, startCol + tile);
        const positions = [], normals = [], uvs = [], colors = [], indices = [];
        const width = endCol - startCol + 1;
        for (let row = startRow; row <= endRow; row++) {
          for (let col = startCol; col <= endCol; col++) {
            const {x, y, z, nx, ny, nz} = vertex(row, col);
            positions.push(x, y, z);
            normals.push(nx, ny, nz);
            uvs.push(x / 8, z / 8);
            const high = T.MathUtils.smoothstep(y, 35, 91);
            const steep = T.MathUtils.smoothstep(1 - ny, .025, .32);
            tint.copy(alpine).lerp(dry, .32 + .23 * Math.sin(x * .023 + z * .018));
            tint.lerp(rockTint, Math.max(high * .74, steep * .82));
            tint.lerp(slate, high * steep * .43);
            tint.multiplyScalar(.94 + .067 * Math.sin(x * .073) * Math.sin(z * .033));
            colors.push(tint.r, tint.g, tint.b);
            if (row === endRow || col === endCol) continue;
            const i = (row - startRow) * width + col - startCol;
            indices.push(i, i + width, i + 1, i + 1, i + width, i + width + 1);
          }
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
        geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geometry.setIndex(indices);
        geometry.computeBoundingSphere();
        const mesh = new T.Mesh(geometry, groundSurface);
        mesh.matrixAutoUpdate = false;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
      }
    }

    const groundAt = (frame, lateral) => terrainAt(frame.p.x + frame.right.x * lateral, frame.p.z + frame.right.z * lateral);
    const foot = vergeEdge + 5.2;
    const toe = lateral => frame => groundAt(frame, lateral).y - frame.p.y - .28;
    const embankment = new T.MeshStandardMaterial({map: surfaceTexture, color: '#96877b', roughness: .95, side: T.DoubleSide});
    this.ribbon([
      [-foot, -vergeEdge, 0, 1, [toe(-foot), -vergeDrop]],
      [vergeEdge, foot, 0, 1, [-vergeDrop, toe(foot)]]
    ], embankment, 5.2, 6);

    const mountainSurface = new T.MeshStandardMaterial({vertexColors: true, roughness: 1, side: T.DoubleSide});
    const grayMountain = new T.Color('#81949c'), paleMountain = new T.Color('#abb8bc'), snow = new T.Color('#edf1ed');
    const mountainSegments = 96;
    for (const [layer, radius, elevation] of [[0, 770, 270], [1, 1100, 440], [2, 1450, 635]]) {
      const positions = [], colors = [], indices = [];
      for (const [ring, radiusOffset, rise] of [[0, -144, -.05], [1, -69, .35], [2, -13, .77], [3, 0, 1], [4, 80, .64], [5, 151, .08]]) {
        for (let segment = 0; segment <= mountainSegments; segment++) {
          const angle = segment / mountainSegments * Math.PI * 2;
          const crest = .66 + .19 * Math.cos(angle * 5 + layer * 1.6) + .13 * Math.sin(angle * 17 - layer * .85) +
            .10 * Math.cos(angle * 24 + layer * 2.4);
          const radial = radius + radiusOffset + 39 * Math.sin(angle * 7 + layer * 1.1 + ring * .15) +
            15 * Math.sin(angle * 13 + layer * .7);
          const y = 16 + elevation * rise * crest + Math.sin(angle * 10 + ring + layer) * 18;
          positions.push(Math.cos(angle) * radial, y, Math.sin(angle) * radial * .84);
          tint.copy(grayMountain).lerp(paleMountain, layer * .28 + .15);
          const snowLine = 160 + layer * 56 + 34 * Math.sin(angle * 11 + layer * .8);
          tint.lerp(snow, T.MathUtils.smoothstep(y, snowLine - 5, snowLine + 44));
          tint.multiplyScalar(.9 + .09 * Math.cos(angle * 15 + layer + ring));
          colors.push(tint.r, tint.g, tint.b);
          if (ring < 5 && segment < mountainSegments) {
            const i = ring * (mountainSegments + 1) + segment, n = i + mountainSegments + 1;
            indices.push(i, n, i + 1, i + 1, n, n + 1);
          }
        }
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      this.scene.add(new T.Mesh(geometry, mountainSurface));
    }

    this.buildScenery(() => {
      const bark = new T.Color('#625749'), needle = new T.Color('#50725f'), paleNeedle = new T.Color('#385746');
      const stone = new T.Color('#aaa090'), slateStone = new T.Color('#746f68'), mortar = new T.Color('#c7bb9c');
      const timber = new T.Color('#7b5c42'), darkTimber = new T.Color('#4d4940'), roof = new T.Color('#784a43');
      const railMetal = new T.Color('#536375'), ivory = new T.Color('#e2d9bd');
      const glass = new T.MeshStandardMaterial({color: '#66818a', roughness: .34, metalness: .3});
      const coniferTop = new T.ConeGeometry(1, 1, 8), coniferTrunk = new T.CylinderGeometry(.13, .21, 1, 6);
      const limestone = new T.DodecahedronGeometry(1, 0), pipe = new T.CylinderGeometry(.5, .5, 1, 7);
      const box = (surface, ratio, lateral, y, z, scale, options) => {
        this.placeScenery(this.sceneryBox, surface, ratio, [lateral, y, z], scale, options);
      };
      const at = ratio => this.frameAt(this.length * ratio);
      const crestIndex = samples.reduce((best, point, index) => point.y > samples[best].y ? index : best, 0);
      const crestRatio = crestIndex / sampleCount;

      for (let i = 0; i < 128; i++) {
        const ratio = .1 + ((i * .61803398875) % 1) * .85;
        const frame = at(ratio);
        if (ratio > crestRatio - .036 && ratio < crestRatio + .06) continue;
        const side = i % 5 > 1 ? 1 : -1;
        const offset = side * (foot + 7 + (i * 13 % 34));
        const ground = groundAt(frame, offset);
        if (ground.distance < foot + 5) continue;
        const y = ground.y - frame.p.y, size = 5 + (i * 7 % 14) * .31;
        this.placeScenery(coniferTrunk, bark, ratio, [offset, y + size * .29, 0], [1.5, size * .58, 1.5]);
        for (const [level, width, height, bottom] of [[0, .22, .45, .26], [1, .17, .45, .46], [2, .12, .42, .65]]) {
          this.placeScenery(coniferTop, (i + level) % 3 ? needle : paleNeedle, ratio,
            [offset, y + size * (bottom + height * .5), 0],
            [width * size, size * height, width * size], {yaw: i * .73 + level * .82});
        }
      }

      for (let i = 0; i < 53; i++) {
        const ratio = crestRatio - .066 + i * .0024;
        const frame = at(ratio), side = i % 4 ? -1 : 1;
        const offset = side * (foot + 15 + (i % 5) * 1.8);
        const ground = groundAt(frame, offset);
        if (ground.distance < foot + 11) continue;
        const y = ground.y - frame.p.y;
        const height = 4.05 + (i % 9) * .56;
        this.placeScenery(limestone, i % 3 ? stone : mortar, ratio, [offset, y + height * .45, 0],
          [5.1, height, 5.5], {yaw: .25 * Math.sin(i * 3), roll: .12 + i % 4 * .04});
        this.placeScenery(limestone, slateStone, ratio, [offset - side * 4.5, y + .95, -.7],
          [2.4, 1.8, 3.45], {yaw: i * .51});
        if (i % 3 !== 0) continue;
        this.placeScenery(limestone, slateStone, ratio, [offset + side * .9, y + height * .57, -1.65],
          [5.65, height * .13, 4.41], {yaw: .25, roll: .15});
      }

      // Short stone courses mark the exposed descent without replacing the safety barriers.
      for (let i = 0; i < 41; i++) {
        const ratio = crestRatio + .048 + i * .0018;
        const frame = at(ratio), x = foot + .4;
        const ground = groundAt(frame, x);
        if (ground.distance < vergeEdge + 2.5) continue;
        const y = ground.y - frame.p.y;
        box(i % 3 ? stone : slateStone, ratio, x, y + .81, 0, [1.05, 1.74, this.length * .00175]);
        box(mortar, ratio, x, y + 1.72, 0, [1.19, .16, this.length * .00175], {detail: true});
      }

      let refuge = null;
      for (const ratio of [crestRatio - .043, crestRatio - .057, crestRatio + .022, crestRatio + .04]) {
        for (const side of [-1, 1]) {
          const frame = at(ratio), x = side * (foot + 12);
          const ground = groundAt(frame, x);
          if (!refuge || ground.distance > refuge.ground.distance) refuge = {ratio, side, frame, x, ground};
        }
      }
      const {ratio, side, frame, x, ground} = refuge;
      const base = ground.y - frame.p.y + .14, front = -side;
      box(stone, ratio, x, base - .21, 0, [9.4, .58, 10.25]);
      box(timber, ratio, x, base + 1.72, 0, [6.8, 3.29, 7.16]);
      box(slateStone, ratio, x, base + .26, 0, [7, .66, 7.29]);
      for (const slope of [-1, 1]) {
        box(roof, ratio, x + slope * 1.89, base + 3.48, 0, [4.1, .29, 8.15], {roll: slope * .34});
        box(darkTimber, ratio, x + slope * 3.84, base + 2.83, 0, [.19, .14, 8.3]);
      }
      for (const along of [-2.25, 2.25]) {
        box(darkTimber, ratio, x + front * 3.42, base + 1.87, along, [.14, 1.14, 1.65]);
        box(glass, ratio, x + front * 3.51, base + 1.89, along, [.08, .86, 1.41]);
        box(ivory, ratio, x + front * 3.57, base + 1.89, along, [.055, .87, .08], {detail: true});
      }
      box(darkTimber, ratio, x + front * 3.41, base + 1.17, 0, [.16, 2.33, 1.21]);
      box(roof, ratio, x + front * 4.36, base + 2.57, 0, [2.42, .17, 2.59], {roll: front * .15});
      for (const along of [-1.14, 1.14]) box(timber, ratio, x + front * 5.26, base + 1.29, along, [.16, 2.56, .17]);
      box(stone, ratio, x + front * 4.07, base + .08, 0, [1.26, .21, 2.18]);
      box(stone, ratio, x - front * .82, base + 3.86, 2.03, [.47, 1.88, .53]);
      box(slateStone, ratio, x - front * .82, base + 4.78, 2.03, [.71, .15, .73]);
      const fuelY = base + .56;
      this.placeScenery(pipe, railMetal, ratio, [x + front * 4.49, fuelY, 2.79], [.61, .98, .61], {detail: true});
      this.placeScenery(pipe, ivory, ratio, [x + front * 4.49, fuelY + .47, 2.79], [.68, .14, .68], {detail: true});
      if (front > 0) {
        this.circuitSign(frame, x + front * 3.53, base + 2.82, -2.96, 1.35, .37, 'RIFUGIO', '#41443b', '#ede6cf');
      }

      const start = this.track.startFraction, startFrame = at(start);
      const opening = this.halfRoad + 3.55;
      for (const side of [-1, 1]) {
        box(railMetal, start, opening * side, 3.42, 0, [.36, 6.84, .57]);
        box(slateStone, start, opening * side, .27, 0, [1.04, .6, 1.3]);
      }
      box(railMetal, start, 0, 6.62, 0, [opening * 2.06, 1.53, 1.12]);
      box(roof, start, 0, 7.4, 0, [opening * 2.08, .095, 1.19]);
      this.circuitSign(startFrame, 0, 6.63, -.57, 14.15, 1.26, 'PASSO DELL’AQUILA', '#334958', '#f8ead2');
    });
  }

  buildCavaDelMerloWorld() {
    const T = this.T;
    this.scene.background = new T.Color('#c7bcac');
    this.scene.fog = new T.Fog('#c7bcac', 260, 1570);
    this.scene.add(new T.HemisphereLight('#d5e0e1', '#9d7965', 1.68));
    const sun = new T.DirectionalLight('#ffe3b6', 2.62);
    this.sunOffset = new T.Vector3(-157, 111, 130);
    sun.position.copy(this.sunOffset);
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 350});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -.00012;
    sun.shadow.normalBias = .045;
    this.sun = sun;
    this.scene.add(sun, sun.target);

    const sky = new T.Mesh(new T.SphereGeometry(1600, 30, 18), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        zenith: {value: new T.Color('#658da0')}, horizon: {value: new T.Color('#ead5bc')},
        glowTint: {value: new T.Color('#ffdcb3')}, sunDirection: {value: this.sunOffset.clone().normalize()}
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
        uniform vec3 glowTint;
        uniform vec3 sunDirection;
        void main() {
          vec3 ray = normalize(skyDirection);
          float facingSun = max(0.0, dot(ray, sunDirection));
          vec3 color = mix(horizon, zenith, smoothstep(0.0, 0.63, ray.y));
          color += glowTint * 0.27 * pow(facingSun, 10.0);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    sky.renderOrder = -10;
    this.scene.add(sky);

    const vergeEdge = (this.track.outerVerge ?? 13.2) * this.halfRoad / 7.2;
    const vergeDrop = this.track.vergeDrop ?? .4;
    const corridor = vergeEdge + 7;
    const sampleCount = Math.ceil(this.length / 3.2);
    const samples = Array.from({length: sampleCount}, (_, index) => this.frameAt(index * this.length / sampleCount).p);
    const cellSize = 55, gradeRadius = 113;
    const gradeLimit = (corridor + 14) ** 2;
    const cells = new Map(), cellKey = (x, z) => x + '/' + z;
    for (let index = 0; index < samples.length; index++) {
      const a = samples[index], b = samples[(index + 1) % sampleCount];
      const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y;
      const segment = {a, dx, dy, dz, reciprocalLength: 1 / Math.max(.001, dx * dx + dz * dz)};
      const fromCol = Math.floor((Math.min(a.x, b.x) - gradeRadius) / cellSize);
      const toCol = Math.floor((Math.max(a.x, b.x) + gradeRadius) / cellSize);
      const fromRow = Math.floor((Math.min(a.z, b.z) - gradeRadius) / cellSize);
      const toRow = Math.floor((Math.max(a.z, b.z) + gradeRadius) / cellSize);
      for (let row = fromRow; row <= toRow; row++) {
        for (let col = fromCol; col <= toCol; col++) {
          const key = cellKey(col, row);
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(segment);
        }
      }
    }

    const inspect = (x, z) => {
      const candidates = cells.get(cellKey(Math.floor(x / cellSize), Math.floor(z / cellSize))) ?? [];
      let minimumDistance = gradeRadius * gradeRadius;
      let yAtNearest = -11, limit = Infinity;
      for (const {a, dx, dy, dz, reciprocalLength} of candidates) {
        const px = x - a.x, pz = z - a.z;
        const t = T.MathUtils.clamp((px * dx + pz * dz) * reciprocalLength, 0, 1);
        const distance = (px - t * dx) ** 2 + (pz - t * dz) ** 2;
        const height = a.y + dy * t;
        if (distance < minimumDistance) {
          minimumDistance = distance;
          yAtNearest = height;
        }
        if (distance < gradeLimit) limit = Math.min(limit, height - 1.82 + Math.sqrt(distance) * .30);
      }
      return {distance: Math.sqrt(minimumDistance), yAtNearest, limit};
    };
    const terraceLevels = [
      [.61, 8.4], [.72, 10.5], [.83, 11.6], [.94, 12.6], [1.052, 13.2], [1.166, 14.25]
    ];
    const quarryGrade = (x, z) => {
      const radius = Math.hypot((x - 18) / 472, (z - 11) / 335);
      const warp = .042 * Math.sin(x * .015 + z * .021) + .025 * Math.sin(x * .031 - z * .019);
      const e = radius + warp;
      let elevation = -14.6;
      for (const [edge, height] of terraceLevels) elevation += height * T.MathUtils.smoothstep(e, edge - .014, edge + .017);
      const hills = Math.max(0, radius - 1.32) * 55 * (.62 + .25 * Math.sin(x * .008 + z * .005) + .14 * Math.cos(x * .018 - z * .014));
      const grain = .75 * Math.sin(x * .084 - z * .051) + 1.25 * Math.sin(x * .038 + z * .031);
      return elevation + hills + grain;
    };
    const groundAt = (x, z) => {
      const {distance, yAtNearest, limit} = inspect(x, z);
      const blend = T.MathUtils.smoothstep(distance, corridor, 74);
      const height = T.MathUtils.lerp(yAtNearest - 1.82, quarryGrade(x, z), blend);
      return {distance, height: Math.min(height, limit)};
    };
    const localGround = (frame, lateral, along = 0) => {
      const x = frame.p.x + frame.right.x * lateral + frame.tangent.x * along;
      const z = frame.p.z + frame.right.z * lateral + frame.tangent.z * along;
      return groundAt(x, z);
    };

    const mineral = this.circuitTexture(128, 128, (ctx, random, size) => {
      ctx.fillStyle = '#d7cdbf';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 4350; i++) {
        ctx.fillStyle = i % 4 ? 'rgba(242,229,206,.31)' : 'rgba(98,87,75,.39)';
        ctx.fillRect(random() * size, random() * size, .7 + random() * 2.3, .5 + random() * 1.6);
      }
      for (let y = 16; y < size; y += 14) {
        ctx.fillStyle = y % 3 === 0 ? 'rgba(100,88,75,.15)' : 'rgba(225,213,196,.24)';
        ctx.fillRect(0, y, size, .85);
      }
    });
    const groundMaterial = new T.MeshStandardMaterial({map: mineral, vertexColors: true, roughness: 1});
    const colors = {
      dust: new T.Color('#ae9380'), sandstone: new T.Color('#aa9582'), stratum: new T.Color('#cdb9a0'),
      darkBand: new T.Color('#837369'), crest: new T.Color('#878977')
    };
    const tint = new T.Color();
    const gridAxis = (low, nearLow, nearHigh, high) => {
      const values = [];
      for (let value = low; value < nearLow; value += 38) values.push(value);
      for (let value = nearLow; value < nearHigh; value += 4.5) values.push(value);
      for (let value = nearHigh; value <= high; value += 38) values.push(value);
      return values;
    };
    const cols = gridAxis(-1270, -522, 521, 1290);
    const rows = gridAxis(-1100, -332, 396, 1260);
    const heights = new Float32Array(cols.length * rows.length);
    for (let row = 0; row < rows.length; row++) {
      for (let col = 0; col < cols.length; col++) heights[row * cols.length + col] = groundAt(cols[col], rows[row]).height;
    }

    const tile = 30;
    for (let startRow = 0; startRow < rows.length - 1; startRow += tile) {
      for (let startCol = 0; startCol < cols.length - 1; startCol += tile) {
        const endRow = Math.min(rows.length - 1, startRow + tile), endCol = Math.min(cols.length - 1, startCol + tile);
        const positions = [], normals = [], uvs = [], colorData = [], indices = [];
        const width = endCol - startCol + 1;
        for (let row = startRow; row <= endRow; row++) {
          for (let col = startCol; col <= endCol; col++) {
            const x = cols[col], y = heights[row * cols.length + col], z = rows[row];
            const a = Math.max(0, col - 1), b = Math.min(cols.length - 1, col + 1);
            const c = Math.max(0, row - 1), d = Math.min(rows.length - 1, row + 1);
            const dx = (heights[row * cols.length + a] - heights[row * cols.length + b]) / (cols[b] - cols[a]);
            const dz = (heights[c * cols.length + col] - heights[d * cols.length + col]) / (rows[d] - rows[c]);
            const ny = 1 / Math.sqrt(1 + dx * dx + dz * dz);
            positions.push(x, y, z);
            normals.push(dx * ny, ny, dz * ny);
            uvs.push((x * .64 + z * .52) / 13, (z * .19 + y * .74) / 9);
            const steep = T.MathUtils.smoothstep(1 - ny, .04, .46);
            const lamina = .5 + .31 * Math.sin(y * .61 + x * .014) + .13 * Math.sin(y * 1.35 - z * .006);
            tint.copy(colors.dust).lerp(colors.sandstone, .29 + steep * .59);
            tint.lerp(colors.stratum, steep * Math.max(0, lamina));
            tint.lerp(colors.darkBand, steep * Math.max(0, .52 - lamina));
            tint.lerp(colors.crest, T.MathUtils.smoothstep(y, 41, 96) * (1 - steep) * .67);
            tint.multiplyScalar(.94 + .067 * Math.sin(x * .074) * Math.sin(z * .045));
            colorData.push(tint.r, tint.g, tint.b);
            if (row === endRow || col === endCol) continue;
            const i = (row - startRow) * width + col - startCol;
            indices.push(i, i + width, i + 1, i + 1, i + width, i + width + 1);
          }
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
        geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        geometry.setAttribute('color', new T.Float32BufferAttribute(colorData, 3));
        geometry.setIndex(indices);
        geometry.computeBoundingSphere();
        const tileMesh = new T.Mesh(geometry, groundMaterial);
        tileMesh.matrixAutoUpdate = false;
        tileMesh.receiveShadow = true;
        this.scene.add(tileMesh);
      }
    }

    const foot = vergeEdge + 4.9;
    const toe = lateral => frame => localGround(frame, lateral).height - frame.p.y - .26;
    const embankment = new T.MeshStandardMaterial({map: mineral, color: '#aa9180', roughness: .97, side: T.DoubleSide});
    this.ribbon([
      [-foot, -vergeEdge, 0, 1, [toe(-foot), -vergeDrop]],
      [vergeEdge, foot, 0, 1, [-vergeDrop, toe(foot)]]
    ], embankment, 5, 6);

    const strataMap = this.circuitTexture(256, 256, (ctx, random, width, height) => {
      ctx.fillStyle = '#d1c5b7';
      ctx.fillRect(0, 0, width, height);
      for (let row = 0; row < height; row += 11) {
        ctx.fillStyle = row % 5 === 0 ? 'rgba(86,68,61,.38)' : 'rgba(119,103,92,.29)';
        const ledge = .65 + random() * 2.8;
        ctx.fillRect(0, row, width, ledge);
        ctx.fillStyle = 'rgba(248,232,206,.29)';
        ctx.fillRect(0, row + ledge + .8, width, 1.8);
      }
      for (let i = 0; i < 2150; i++) {
        ctx.fillStyle = i % 4 === 1 ? 'rgba(94,80,74,.28)' : 'rgba(230,217,199,.23)';
        const x = random() * width, y = random() * height;
        ctx.fillRect(x, y, .65 + random() * 2.4, .75 + random() * 3);
      }
      for (let i = 0; i < 45; i++) {
        ctx.strokeStyle = i % 3 ? 'rgba(82,68,61,.24)' : 'rgba(235,219,196,.34)';
        ctx.lineWidth = .65 + random() * .95;
        const x = random() * width, y = random() * height;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 2.5 * (random() - .5), y + 3 + random() * 4);
        ctx.lineTo(x + 5.2 * (random() - .5), y + 9 + random() * 8);
        ctx.stroke();
      }
    });
    const stoneCut = new T.MeshStandardMaterial({map: strataMap, vertexColors: true, roughness: .97, side: T.DoubleSide});
    const cutBands = [
      [0, 0, '#a18f82'], [-.14, .21, '#d0bfa6'], [.55, .38, '#aa9584'], [1.32, .51, '#d4c2aa'],
      [6.9, .51, '#b5a091'], [7.28, .70, '#9d8b7b'], [7.98, .83, '#c1af95'],
      [12.4, .83, '#b3a28b'], [13.05, 1, '#b9a990'], [19.25, 1, '#a99d87']
    ].map(([offset, elevation, color]) => [offset, elevation, new T.Color(color)]);
    const rockCuts = [[.211, .275, -1, 13.8], [.439, .484, -1, 17.2], [.505, .561, -1, 15.1]];
    for (const [from, to, side, height] of rockCuts) {
      const shoulders = [], count = Math.ceil((to - from) * this.length / 3.1);
      for (let i = 0; i <= count; i++) {
        const ratio = T.MathUtils.lerp(from, to, i / count), frame = this.frameAt(ratio * this.length);
        const uneven = .71 * Math.sin(i * 1.19) + .47 * Math.cos(i * .49);
        const front = foot + 3.95 + uneven;
        const safe = cutBands.every(([offset]) => localGround(frame, (front + offset) * side).distance > foot + 1.45);
        shoulders.push(safe ? {frame, ratio, front, uneven} : null);
      }
      const positions = [], uvs = [], faceColors = [], indices = [];
      for (let start = 0; start < shoulders.length;) {
        if (!shoulders[start]) { start++; continue; }
        let end = start + 1;
        while (end < shoulders.length && shoulders[end]) end++;
        if (end - start >= 5) {
          for (let ledge = 0; ledge < cutBands.length - 1; ledge++) {
            const base = positions.length / 3;
            for (let row = start; row < end; row++) {
              const {frame, ratio, front, uneven} = shoulders[row];
              const fade = T.MathUtils.smoothstep(Math.min(row - start, end - 1 - row), 0, 5);
              const bed = localGround(frame, front * side).height - .7;
              for (let corner = ledge; corner <= ledge + 1; corner++) {
                const [offset, elevation, color] = cutBands[corner];
                const lateral = (front + offset + .55 * elevation * Math.sin(row * .77)) * side;
                const x = frame.p.x + frame.right.x * lateral, z = frame.p.z + frame.right.z * lateral;
                const stone = bed + elevation * (height + .8 * uneven) * fade;
                const natural = localGround(frame, lateral).height - .42;
                const y = Math.max(stone, natural);
                positions.push(x, y, z);
                uvs.push(ratio * this.length / 17, y / 9 + (ledge % 2) * .06);
                const shade = .91 + .095 * Math.sin(row * 1.25 + ledge * 2.63);
                faceColors.push(color.r * shade, color.g * shade, color.b * shade);
              }
              if (row === end - 1) continue;
              const i = base + (row - start) * 2;
              indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
            }
          }
        }
        start = end;
      }
      if (!indices.length) continue;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new T.Float32BufferAttribute(faceColors, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const wall = new T.Mesh(geometry, stoneCut);
      wall.name = 'Quarry rock cut';
      wall.matrixAutoUpdate = false;
      wall.receiveShadow = true;
      this.scene.add(wall);
    }

    this.buildScenery(() => {
      const flint = new T.Color('#817369'), limestone = new T.Color('#bda991'), chalk = new T.Color('#cabcaa');
      const rubble = new T.Color('#a28974'), steel = new T.Color('#4c5256'), rubber = new T.Color('#393b3b');
      const fadedOrange = new T.Color('#bd7142'), warning = new T.Color('#de9d44'), ivory = new T.Color('#e6d9c2');
      const rust = new T.Color('#965945');
      const glass = new T.MeshStandardMaterial({color: '#5d7880', roughness: .40, metalness: .25});
      const fractured = new T.DodecahedronGeometry(1, 0), cone = new T.ConeGeometry(1, 1, 11);
      const cylinder = new T.CylinderGeometry(.5, .5, 1, 9);
      const hopper = new T.CylinderGeometry(.71, .35, 1, 4).rotateY(Math.PI / 4);
      const box = (surface, ratio, lateral, height, along, scale, options) => {
        this.placeScenery(this.sceneryBox, surface, ratio, [lateral, height, along], scale, options);
      };
      const at = ratio => this.frameAt(this.length * ratio);
      const localBeam = (surface, ratio, from, to, width, depth = width, detail = false) => {
        const x = to[0] - from[0], y = to[1] - from[1], z = to[2] - from[2];
        const direction = new T.Vector3(-x, y, z);
        const length = direction.length();
        const orientation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
        const angles = new T.Euler().setFromQuaternion(orientation, 'YXZ');
        box(surface, ratio, (from[0] + to[0]) * .5, (from[1] + to[1]) * .5, (from[2] + to[2]) * .5,
          [width, length, depth], {yaw: angles.y, pitch: angles.x, roll: angles.z, detail});
      };

      // Detritus sits at the rock cut and leaves sight lines clear through linked bends.
      for (let i = 0; i < 198; i++) {
        const ratio = .07 + ((i * .61803398875) % 1) * .89;
        const frame = at(ratio), side = i % 3 ? 1 : -1;
        const lateral = side * (foot + 7 + (i * 11 % 36));
        const ground = localGround(frame, lateral);
        if (ground.distance < foot + 5) continue;
        const y = ground.height - frame.p.y, size = 1.15 + (i * 13 % 15) * .29;
        this.placeScenery(fractured, i % 4 ? limestone : flint, ratio,
          [lateral, y + size * .41, 0], [size, size * (.64 + (i % 5) * .13), size * 1.13],
          {yaw: i * .87, roll: .3 * Math.sin(i * 3.2), detail: size < 2.1});
      }

      const lowIndex = samples.reduce((best, point, index) => point.y < samples[best].y ? index : best, 0);
      const lowPoint = lowIndex / sampleCount;
      const fractions = [lowPoint - .105, lowPoint - .075, lowPoint + .045, .18, .42, .61, .76];
      let yard = null;
      for (const candidate of fractions) {
        const ratio = (candidate % 1 + 1) % 1, frame = at(ratio);
        if (Math.abs(ratio - this.track.startFraction) < .07) continue;
        for (const side of [-1, 1]) {
          for (const gap of [34, 43, 52]) {
            const lateral = gap * side;
            const center = localGround(frame, lateral, 10);
            const footprint = [-13, 0, 13].flatMap(x => [-22, -9, 6, 22, 38].map(z => localGround(frame, lateral + x, z)));
            const clear = Math.min(...footprint.map(point => point.distance));
            if (clear < foot + 4.6) continue;
            const relief = Math.max(...footprint.map(point => point.height)) - Math.min(...footprint.map(point => point.height));
            const score = Math.min(clear, 34) - relief * .58 - (gap - 34) * .32 - Math.max(0, frame.p.y + 10) * .17;
            if (!yard || score > yard.score) yard = {ratio, side, lateral, center, frame, score};
          }
        }
      }

      if (yard) {
        const {ratio, side, lateral, center, frame} = yard;
        const base = center.height - frame.p.y + .49, near = lateral - side * 4.3;
        box(rubble, ratio, lateral, base - .52, 8.6, [22.9, 1.16, 57.8]);
        const tower = lateral + side * 2.5;
        for (const x of [-3.9, 3.9]) {
          for (const z of [-3.8, 3.8]) {
            box(flint, ratio, tower + x, base + .17, z, [1.1, .53, 1.11]);
            box(steel, ratio, tower + x, base + 3.65, z, [.34, 7.18, .35]);
          }
          localBeam(steel, ratio, [tower + x, base + .55, -3.72], [tower + x, base + 6.46, 3.71], .23);
          localBeam(steel, ratio, [tower + x, base + 6.46, -3.72], [tower + x, base + .55, 3.71], .23);
        }
        box(steel, ratio, tower, base + 6.86, 0, [8.14, .44, 8.29]);
        box(fadedOrange, ratio, tower, base + 4.97, 0, [5.74, 3.25, 4.46]);
        for (let panel = -2; panel <= 2; panel++) {
          box(rust, ratio, tower - side * 2.91, base + 5.19, panel * .73, [.24, 2.42, .13]);
        }
        this.placeScenery(hopper, fadedOrange, ratio, [tower, base + 8.95, 0], [8.3, 3.88, 8.4]);
        box(steel, ratio, tower, base + 10.93, 0, [7.28, .26, 7.31]);
        for (const edge of [-3.65, 3.65]) {
          box(warning, ratio, tower + edge, base + 10.98, 0, [.14, .29, 7.49]);
          box(warning, ratio, tower, base + 10.98, edge, [7.49, .29, .14]);
        }
        const beltX = near - side * .4;
        const from = [beltX, base + 4.3, 3.4], to = [beltX, base + 10.25, 29];
        localBeam(rubber, ratio, from, to, 3.05, .29);
        for (const edge of [-1.52, 1.52]) {
          localBeam(steel, ratio, [beltX + edge, from[1] + .15, from[2]], [beltX + edge, to[1] + .15, to[2]], .24);
          localBeam(warning, ratio, [beltX + edge, from[1] + .48, from[2]], [beltX + edge, to[1] + .48, to[2]], .10);
        }
        for (const distance of [7.5, 14, 21, 27.5]) {
          const y = T.MathUtils.lerp(from[1], to[1], (distance - from[2]) / (to[2] - from[2]));
          for (const edge of [-1.14, 1.14]) box(steel, ratio, beltX + edge, (base + y) * .5, distance, [.34, y - base, .35]);
          localBeam(steel, ratio, [beltX - 1.14, base + .45, distance], [beltX + 1.14, y - .2, distance], .19);
        }
        for (const [z, y] of [[from[2], from[1]], [to[2], to[1]]]) {
          this.placeScenery(cylinder, steel, ratio, [beltX, y, z], [1.01, 3.21, 1.01], {roll: Math.PI / 2});
        }

        for (const [x, z, sx, sy, sz] of [[beltX, 31.7, 5.3, 5.68, 5.85], [lateral + side * 6.8, 19.8, 4.4, 4.25, 5.2],
          [lateral + side * 5.5, 32.6, 3.5, 3.61, 5.2], [lateral - side * 4.3, -13.1, 4.55, 3.15, 5.05]]) {
          this.placeScenery(cone, x === beltX ? chalk : limestone, ratio, [x, base + sy * .42, z], [sx, sy, sz], {yaw: z * .44});
        }

        // A parked excavator gives the machinery an immediately readable scale.
        const excavator = lateral + side * 6.1, station = -12.4;
        for (const edge of [-1.07, 1.07]) {
          box(rubber, ratio, excavator + edge, base + .41, station, [.78, .76, 4.08]);
          for (let rib = 0; rib < 9; rib++) {
            box(steel, ratio, excavator + edge, base + .81, station - 1.6 + rib * .4, [.72, .12, .17], {detail: true});
          }
        }
        this.placeScenery(cylinder, steel, ratio, [excavator, base + .89, station], [1.8, .26, 1.8]);
        box(fadedOrange, ratio, excavator, base + 1.46, station - .18, [2.4, 1.01, 2.55]);
        box(steel, ratio, excavator + side * .66, base + 2.36, station + .38, [1.09, 1.36, 1.91]);
        box(glass, ratio, excavator + side * .66, base + 2.54, station + 1.35, [.87, .83, .067]);
        box(glass, ratio, excavator - side * .14, base + 2.52, station + .43, [.057, .75, 1.37]);
        box(fadedOrange, ratio, excavator + side * .65, base + 3.09, station + .38, [1.25, .16, 2.00]);
        const reach = [[excavator - side * .68, base + 1.84, station + .86],
          [excavator - side * 1.33, base + 4.6, station + 3.17], [excavator - side * 1.08, base + 1.36, station + 6.58]];
        localBeam(warning, ratio, reach[0], reach[1], .45);
        localBeam(warning, ratio, reach[1], reach[2], .32);
        localBeam(steel, ratio, [reach[0][0], base + 1.38, station + .5],
          [reach[1][0], base + 3.32, station + 2.26], .15);
        box(steel, ratio, reach[2][0], base + .84, station + 6.77, [1.48, .81, 1.33], {pitch: -.19});
        for (let tooth = -1; tooth <= 1; tooth++) {
          box(steel, ratio, reach[2][0] + tooth * .48, base + .43, station + 7.42, [.18, .11, .33], {detail: true});
        }
      }

      const start = this.track.startFraction, startFrame = at(start);
      const opening = this.halfRoad + 3.75;
      for (const side of [-1, 1]) {
        box(steel, start, opening * side, 3.35, 0, [.39, 6.7, .61]);
        box(rubble, start, opening * side, .27, 0, [1.03, .57, 1.32]);
      }
      box(steel, start, 0, 6.43, 0, [opening * 2.04, 1.48, 1.12]);
      box(warning, start, 0, 7.19, 0, [opening * 2.05, .085, 1.22]);
      for (let i = -2; i <= 2; i++) box(rust, start, i * .56, 5.60, -.38, [.24, .26, .31], {detail: true});
      this.circuitSign(startFrame, 0, 6.42, -.58, 12.65, 1.23, 'CAVA DEL MERLO', '#353a3d', '#f4e3c9');
      if (yard) {
        const marker = yard.ratio - 13 / this.length, frame = at(marker), side = yard.side;
        const x = side * (foot + 3.6), y = localGround(frame, x).height - frame.p.y;
        box(steel, marker, x, y + 1.05, 0, [.12, 2.17, .13]);
        box(steel, marker, x, y + 2.01, 0, [3.15, .81, .10]);
        this.circuitSign(frame, x, y + 2.01, -.055, 3.06, .74, 'FRANTOIO', '#414142', '#f5daa3');
      }
    });
  }

  buildBrakingZones() {
    const T = this.T;
    const rail = new T.MeshStandardMaterial({color: '#89979a', roughness: .8, side: T.DoubleSide});
    const darkSteel = new T.Color('#495157');
    const pale = new T.Color('#e3dfd2');
    const red = new T.Color('#973f36');
    const panel = new T.PlaneGeometry(1, 1);
    const railX = this.halfRoad + 2.9;
    const rails = [];
    for (const side of [-1, 1]) {
      const x = side * railX;
      const innerX = x - side * .14;
      for (const height of [.58, .98]) {
        rails.push([x, x, 0, 1, [height - .16, height]]);
        rails.push([Math.min(x, innerX), Math.max(x, innerX), 0, 1, height]);
      }
      const posts = Math.ceil(this.length / 9);
      for (let i = 0; i < posts; i++) {
        this.placeScenery(this.sceneryBox, darkSteel, i / posts, [x, .43, 0], [.16, 1.18, .16]);
      }
    }
    this.ribbon(rails, rail);

    const corners = this.track.brakingZones;
    for (const distance of new Set(corners.flatMap(corner => corner.distances))) {
      const map = this.circuitTexture(160, 96, (ctx, random, width, height) => {
        ctx.fillStyle = '#f6f1e4';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#9b443a';
        ctx.fillRect(0, 0, width, 9);
        ctx.fillStyle = '#252b2e';
        ctx.font = 'bold 61px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(distance), width / 2, height / 2 + 5);
      }, false);
      const face = new T.MeshStandardMaterial({map, roughness: .86});
      for (const {apex, outerSide, distances} of corners) {
        if (!distances.includes(distance)) continue;
        const fraction = apex - distance / this.length;
        const x = outerSide * (railX + 1.45);
        this.placeScenery(this.sceneryBox, darkSteel, fraction, [x, .8, 0], [.14, 1.84, .14]);
        this.placeScenery(this.sceneryBox, darkSteel, fraction, [x, 1.64, 0], [1.84, 1.13, .09]);
        this.placeScenery(panel, face, fraction, [x, 1.64, -.053], [1.78, 1.07, 1], {yaw: Math.PI});
      }
    }

    for (const {apex, outerSide, warning} of corners) {
      if (warning) {
        const sign = apex - warning / this.length;
        const x = -outerSide * (railX + 1.8);
        this.placeScenery(this.sceneryBox, darkSteel, sign, [x, 1.23, 0], [.17, 2.65, .17]);
        this.circuitSign(this.frameAt(sign * this.length), x, 2.45, -.10, 4.1, 1,
          'TORNANTE', '#8e3d33', '#fff1db');
      }
      for (let i = 0; i < 10; i++) {
        const fraction = apex - .011 + i * .0024;
        this.placeScenery(this.sceneryBox, i % 2 ? red : pale, fraction,
          [outerSide * (railX - .44), .27, 0], [.59, .77, this.length * .00228]);
      }
    }
  }

  buildScenery(build) {
    this.sceneryBox = new this.T.BoxGeometry(1, 1, 1);
    this.sceneryMatte = new this.T.MeshStandardMaterial({roughness: .91});
    this.sceneryBatches = new Map();
    this.sceneryPose = new this.T.Object3D();
    build();

    for (const {geometry, material, matrices, colors, detail} of this.sceneryBatches.values()) {
      const mesh = new this.T.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => {
        mesh.setMatrixAt(index, matrix);
        if (colors) mesh.setColorAt(index, colors[index]);
      });
      mesh.computeBoundingSphere();
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = !detail;
      if (detail) this.sceneryDetails.push(mesh);
      this.scene.add(mesh);
    }

    this.sceneryBatches = null;
    this.sceneryPose = null;
    this.sceneryBox = null;
    this.sceneryMatte = null;
  }

  placeScenery(geometry, surface, fraction, [lateral, height, along], scale,
      {yaw = 0, pitch = 0, roll = 0, detail = false} = {}) {
    const distance = this.length * fraction;
    const section = Math.floor(distance / 110);
    const material = surface.isColor ? this.sceneryMatte : surface;
    const key = [section, geometry.id, material.id, detail].join('/');
    if (!this.sceneryBatches.has(key)) {
      this.sceneryBatches.set(key, {geometry, material, matrices: [], colors: surface.isColor ? [] : null, detail});
    }
    const frame = this.frameAt(distance);
    const pose = this.sceneryPose;
    pose.position.copy(frame.p).addScaledVector(frame.right, lateral).addScaledVector(frame.tangent, along);
    pose.position.y += height;
    pose.scale.set(...scale);
    pose.rotation.set(pitch, Math.atan2(frame.tangent.x, frame.tangent.z) + yaw, roll, 'YXZ');
    pose.updateMatrix();
    const batch = this.sceneryBatches.get(key);
    batch.matrices.push(pose.matrix.clone());
    if (batch.colors) batch.colors.push(surface);
  }

  sceneryGroundOffset(frame, lateral) {
    const slope = this.T.MathUtils.clamp((Math.abs(lateral) - 12) / 46, 0, 1);
    return this.T.MathUtils.lerp(-.075, -2.65 - frame.p.y, slope);
  }

  buildLapDetails() {
    const T = this.T;
    const standard = (color, options = {}) => new T.MeshStandardMaterial({color, roughness: .88, ...options});
    const pale = new T.Color('#e0d7be');
    const red = new T.Color('#a34632');
    const enamel = new T.Color('#28363b');
    const panel = new T.PlaneGeometry(1, 1);
    const boards = [150, 100, 50].map(distance => {
      const map = this.circuitTexture(128, 80, (ctx, random, width, height) => {
        ctx.fillStyle = '#ede1cb';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#ba513c';
        ctx.fillRect(0, 0, width, 9);
        ctx.fillStyle = '#23343a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 52px sans-serif';
        ctx.fillText(String(distance), width / 2, height / 2 + 5);
      }, false);
      return standard('#ffffff', {map});
    });

    const brakingZones = [[.221, -1], [.419, 1], [.568, -1], [.844, 1], [.961, -1]];
    const skidMarks = [];
    for (const [corner, side] of brakingZones) {
      boards.forEach((material, index) => {
        const distance = 150 - 50 * index;
        const fraction = corner - distance / this.length;
        this.placeScenery(this.sceneryBox, enamel, fraction, [side * 11.6, .49, 0], [.12, 1.16, .12]);
        this.placeScenery(this.sceneryBox, enamel, fraction, [side * 11.6, 1.30, 0], [1.32, .82, .09]);
        this.placeScenery(panel, material, fraction, [side * 11.6, 1.30, -.052], [1.25, .75, 1], {yaw: Math.PI});
      });

      const offset = side * 2.45;
      const lanes = [offset - .48, offset + .48, offset * .42];
      for (const [index, lateral] of lanes.entries()) {
        skidMarks.push([lateral - .18, lateral + .18, corner - .025 + index * .003, corner - .002, .023, 19]);
      }
    }
    const skidMap = this.circuitTexture(32, 96, (ctx, random, width, height) => {
      const fade = ctx.createLinearGradient(0, 0, 0, height);
      fade.addColorStop(0, 'rgba(24,22,22,0)');
      fade.addColorStop(.24, 'rgba(24,22,22,.39)');
      fade.addColorStop(.68, 'rgba(24,22,22,.54)');
      fade.addColorStop(1, 'rgba(24,22,22,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(3, 0, width - 6, height);
      for (let i = 0; i < 160; i++) {
        ctx.clearRect(random() * width, random() * height, 1, 1.8);
      }
    });
    const skidMaterial = standard('#ece3d5', {map: skidMap, transparent: true, depthWrite: false, side: T.DoubleSide});
    this.ribbon(skidMarks, skidMaterial, .36, 27);

    const gritMap = this.circuitTexture(128, 128, (ctx, random, size) => {
      ctx.fillStyle = '#b6a486';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 2450; i++) {
        ctx.fillStyle = i % 3 ? '#ddd0b6aa' : '#746c55a0';
        ctx.fillRect(random() * size, random() * size, random() * 2.4 + .8, random() * 1.9 + .7);
      }
    });
    const runoff = [];
    const vergeHeight = lateral => frame => this.sceneryGroundOffset(frame, lateral) + .022;
    const runoffZones = [
      [.163, .216, 1, 10], [.205, .256, -1, 21], [.271, .324, -1, 13],
      [.352, .389, 1, 10], [.410, .473, 1, 27], [.476, .504, -1, 11],
      [.568, .601, -1, 19], [.638, .681, 1, 9], [.817, .854, -1, 20]
    ];
    for (const [from, to, side, spread] of runoffZones) {
      for (let piece = 0; piece < 10; piece++) {
        const outer = 12.2 + spread * Math.sin(Math.PI * (piece + .5) / 10) ** .68;
        const [left, right] = side < 0 ? [-outer, -12.02] : [12.02, outer];
        runoff.push([left, right, T.MathUtils.lerp(from, to, piece / 10), T.MathUtils.lerp(from, to, (piece + 1) / 10),
          [vergeHeight(left), vergeHeight(right)], 6]);
      }
    }
    this.ribbon(runoff, standard('#d6bea0', {map: gritMap, side: T.DoubleSide}), 4, 4);

    for (let index = 0; index < 37; index++) {
      const fraction = .136 + index * .023;
      const side = index % 2 ? -1 : 1;
      this.placeScenery(this.sceneryBox, pale, fraction, [side * 10.18, .31, 0], [.15, .76, .17], {detail: true});
      this.placeScenery(this.sceneryBox, red, fraction, [side * 10.18, .51, -.094], [.105, .17, .03], {detail: true});
    }
  }

  buildInlandScenery() {
    const T = this.T;
    const material = color => new T.Color(color);
    const post = material('#657171');
    const red = material('#bb513a');
    const pineBark = material('#6b5644');
    const pineCrown = material('#526c46');
    const pineShade = material('#3a5745');
    const stoneMap = this.circuitTexture(128, 128, (ctx, random, size) => {
      ctx.fillStyle = '#eee8d7';
      ctx.fillRect(0, 0, size, size);
      for (let layer = 0; layer < 95; layer++) {
        const x = random() * size, y = random() * size;
        ctx.fillStyle = layer % 3 ? '#aa987c24' : '#705d4930';
        ctx.fillRect(x, y, 4 + random() * 48, .5 + random() * 2.2);
      }
      for (let i = 0; i < 1450; i++) {
        ctx.fillStyle = i % 2 ? '#fafff34c' : '#6f5f4b24';
        ctx.fillRect(random() * size, random() * size, .7 + random() * 1.7, .7 + random() * 1.6);
      }
    });
    const limestone = color => new T.MeshStandardMaterial({color, map: stoneMap, roughness: .94});
    const stone = limestone('#b4a694');
    const darkStone = limestone('#978c7a');
    const strata = limestone('#dfc7a9');
    const plaster = material('#dcc6a6');
    const cabinTrim = material('#354954');
    const cabinGlass = new T.MeshStandardMaterial({color: '#6f8b96', roughness: .35, metalness: .22});
    const utility = material('#586967');
    const pineTrunk = new T.CylinderGeometry(.16, .33, 1, 6);
    const pineUmbrella = new T.IcosahedronGeometry(1, 1);
    const rock = new T.DodecahedronGeometry(1, 0);
    const cylinder = new T.CylinderGeometry(.5, .5, 1, 8);
    const groundOffset = (frame, lateral) => this.sceneryGroundOffset(frame, lateral);
    const box = (surface, fraction, lateral, y, along, scale, options) => {
      this.placeScenery(this.sceneryBox, surface, fraction, [lateral, y, along], scale, options);
    };
    const at = fraction => this.frameAt(fraction * this.length);

    // Stone terraces rise into the umbrella pines. The path remains clear to the existing guardrail.
    for (let fraction = .17; fraction < .322; fraction += .00245) {
      for (const [row, lateral] of [-15.6, -17.7, -21.15].entries()) {
        if (row === 2 && fraction > .282) continue;
        const y = groundOffset(at(fraction), lateral);
        const variation = .12 * Math.sin(fraction * 601 + row);
        const rise = .32 + row * .24 + variation;
        box(row === 1 ? darkStone : stone, fraction, lateral, y + rise, 0,
          [row === 2 ? 1.55 : 1.04, .72 + .26 * row, this.length * .00238], {yaw: .06 * Math.sin(fraction * 410)});
        if (row < 2) {
          box(strata, fraction, lateral, y + rise + .36 + .13 * row, 0,
            [1.12, .12, this.length * .00238], {detail: true});
        }
      }
    }

    for (let i = 0; i < 54; i++) {
      const fraction = .146 + i * .0036, side = i % 6 === 4 ? 1 : -1;
      const x = side * (24 + (i * 13 % 25));
      const y = groundOffset(at(fraction), x), size = .78 + (i * 7 % 13) * .049;
      const trunkHeight = 5.2 * size;
      this.placeScenery(pineTrunk, pineBark, fraction, [x, y + trunkHeight * .48, 0],
        [size, trunkHeight, size], {roll: .09 * Math.sin(i * 3)});
      this.placeScenery(pineUmbrella, pineShade, fraction, [x + .42, y + trunkHeight * .94, 0],
        [size * 2.62, size * 1.14, size * 2.55], {yaw: i * 1.6});
      this.placeScenery(pineUmbrella, pineCrown, fraction, [x - .68, y + trunkHeight * 1.12, .65],
        [size * 2.94, size * 1.1, size * 2.58], {yaw: i * .83});
    }

    // Low angular rocks form the talus, with larger slabs set back to make the limestone cut.
    for (let i = 0; i < 42; i++) {
      const fraction = .364 + i * .0049;
      const lateral = -(20 + (i * 7 % 6));
      const y = groundOffset(at(fraction), lateral);
      this.placeScenery(rock, i % 3 ? darkStone : stone, fraction,
        [lateral, y + 1.3, 0], [1.35 + (i % 7) * .33, 1.65 + (i % 5) * .29, 2.05 + (i % 4) * .45],
        {yaw: i * 1.07, roll: .22 * Math.sin(i * 2)});
      if (i % 2 !== 0) continue;
      const cliffX = -30 - (i * 3 % 9);
      const bed = groundOffset(at(fraction), cliffX);
      const height = 4.4 + (i % 9) * .65;
      this.placeScenery(rock, i % 3 ? stone : strata, fraction, [cliffX, bed + height * .54, 0],
        [7.6, height, 8.7], {yaw: .28 * Math.sin(i), roll: .15 + (i % 5) * .038});
      this.placeScenery(rock, darkStone, fraction, [cliffX - 2.2, bed + height * .32, -1.6],
        [6.9, height * .26, 8.25], {yaw: .21, roll: .09});
      this.placeScenery(rock, strata, fraction, [cliffX + 1.4, bed + height * .75, .7],
        [7.35, height * .13, 7.6], {yaw: .19, roll: .11});
    }

    const cabin = .587, cabinX = -21.3;
    const floor = groundOffset(at(cabin), cabinX) - .08;
    box(stone, cabin, cabinX, floor + .04, 0, [7.1, .47, 7.95]);
    box(plaster, cabin, cabinX, floor + 1.52, 0, [4.6, 2.9, 5.45]);
    for (const side of [-1, 1]) {
      box(cabinTrim, cabin, cabinX + side * 1.28, floor + 3.18, 0, [2.83, .21, 6.08], {roll: side * .24});
      box(cabinTrim, cabin, cabinX + 2.33, floor + 1.83, side * 1.62, [.17, 1.23, 1.54]);
      box(cabinGlass, cabin, cabinX + 2.44, floor + 1.86, side * 1.62, [.08, .96, 1.26]);
      box(cabinTrim, cabin, cabinX + 2.51, floor + 1.86, side * 1.62, [.09, .96, .07], {detail: true});
    }
    box(cabinTrim, cabin, cabinX + 2.34, floor + 1.1, 0, [.11, 2.14, 1.19]);
    box(utility, cabin, cabinX + 2.43, floor + .99, 0, [.07, 1.93, .91]);
    box(cabinTrim, cabin, cabinX + 2.8, floor + 2.8, 0, [1.4, .14, 1.85]);
    box(post, cabin, cabinX + 3.43, floor + 1.42, -.85, [.1, 2.77, .12]);
    box(post, cabin, cabinX + 3.43, floor + 1.42, .85, [.1, 2.77, .12]);
    box(stone, cabin, cabinX + 2.85, floor + .18, 0, [.74, .25, 1.7]);
    box(strata, cabin, cabinX + 3.16, floor, 0, [.91, .21, 1.75]);
    box(post, cabin, cabinX - .65, floor + 4.09, -.96, [.062, 1.43, .066], {detail: true});
    box(cabinTrim, cabin, cabinX - .65, floor + 4.53, -.96, [.68, .052, .06], {detail: true});
    box(utility, cabin, cabinX + 3.22, floor + .57, 2.53, [.61, .83, 1.07], {detail: true});
    box(post, cabin, cabinX + 3.22, floor + 1.02, 2.53, [.66, .085, 1.11], {detail: true});
    this.placeScenery(cylinder, red, cabin, [cabinX + 2.67, floor + .51, -2.05],
      [.35, .76, .35], {detail: true});
    this.placeScenery(cylinder, post, cabin, [cabinX + 2.67, floor + .94, -2.05],
      [.25, .16, .25], {detail: true});

    for (const [fraction, lateral, title] of [[.153, -13.9, 'PINETA'], [.568, -14.4, 'POSTO 07']]) {
      const frame = at(fraction), y = groundOffset(frame, lateral);
      box(post, fraction, lateral, y + .9, 0, [.12, 1.83, .16]);
      box(cabinTrim, fraction, lateral, y + 1.72, 0, [2.62, .68, .11]);
      this.circuitSign(frame, lateral, y + 1.72, -.061, 2.52, .58, title, '#263a44', '#efe3cb');
    }
  }

  buildOliveGroves() {
    const T = this.T;
    const trunk = new T.CylinderGeometry(.16, .27, 1, 6);
    const leaves = new T.IcosahedronGeometry(1, 1);
    const bark = new T.Color('#726454');
    const foliage = [new T.Color('#849069'), new T.Color('#a3a77c'), new T.Color('#656e55')];
    const limestone = new T.Color('#a99d85');
    const capstone = new T.Color('#c9b896');
    const plaster = new T.Color('#c9b293');
    const tiles = new T.Color('#945c42');
    const wood = new T.Color('#46443b');
    const roadHeight = (fraction, lateral) => this.sceneryGroundOffset(this.frameAt(fraction * this.length), lateral);
    const box = (color, fraction, lateral, y, along, scale, options) => {
      this.placeScenery(this.sceneryBox, color, fraction, [lateral, y, along], scale, options);
    };

    for (let row = 0; row < 3; row++) {
      for (let index = 0; index < 19; index++) {
        const fraction = .640 + row * .0014 + index * .0052;
        const lateral = 21.3 + row * 8.5 + .42 * Math.sin(index * 2.7 + row);
        const y = roadHeight(fraction, lateral);
        const size = .78 + (index * 7 + row * 5) % 13 * .041;
        this.placeScenery(trunk, bark, fraction, [lateral, y + size * .91, 0],
          [size, size * 2.45, size], {roll: Math.sin(index + row) * .19});
        for (let branch = 0; branch < 3; branch++) {
          this.placeScenery(leaves, foliage[(index + branch + row) % foliage.length], fraction,
            [lateral + (branch - 1) * size * 1.08, y + size * (2.43 + branch * .38), (1 - branch) * .65],
            [size * 1.72, size * .98, size * 1.62], {yaw: index * 1.14 + branch});
        }
      }
    }

    for (let index = 0; index < 32; index++) {
      if (index >= 11 && index <= 13) continue;
      const fraction = .632 + index * .0032;
      const lateral = 15.4;
      const y = roadHeight(fraction, lateral);
      const length = this.length * .0032;
      const {tangent} = this.frameAt(fraction * this.length);
      const pitch = -Math.asin(tangent.y);
      box(limestone, fraction, lateral, y + .24, 0, [.83, .67, length], {pitch});
      box(capstone, fraction, lateral, y + .61, 0, [.94, .12, length - .08], {pitch});
    }

    const fraction = .675, lateral = 27.1, y = roadHeight(fraction, lateral);
    box(limestone, fraction, lateral, y + .09, 0, [8.2, .5, 6.3]);
    box(plaster, fraction, lateral, y + 1.45, 0, [6.8, 2.95, 4.8]);
    for (const side of [-1, 1]) {
      box(tiles, fraction, lateral + side * 1.8, y + 3.2, 0, [3.84, .17, 5.37], {roll: -side * .23});
      box(wood, fraction, lateral - 3.43, y + 1.85, side * 1.41, [.12, 1.02, .75], {detail: true});
    }
    box(wood, fraction, lateral - 3.44, y + 1.19, 0, [.14, 2.02, 1.18]);
    box(capstone, fraction, lateral - 3.57, y + .21, 0, [.48, .19, 1.34]);
  }

  buildCoastalScenery() {
    const T = this.T;
    const make = color => new T.Color(color);
    const limestone = make('#c3a78a');
    const paleStone = make('#e0cba6');
    const weatheredStone = make('#a38f79');
    const mortar = make('#625e54');
    const iron = make('#263a3f');
    const tiles = make('#a34c3b');
    const turquoise = make('#36666d');
    const timber = make('#88604c');
    const shell = make('#ebddc1');
    const glass = new T.MeshStandardMaterial({color: '#efb86a', emissive: '#e4993e',
      emissiveIntensity: 0.42, roughness: 0.47});
    const box = (material, fraction, lateral, y, along, width, height, depth, options) => {
      this.placeScenery(this.sceneryBox, material, fraction, [lateral, y, along], [width, height, depth], options);
    };
    const stoneColors = [limestone, weatheredStone, paleStone, limestone, weatheredStone];

    // The sea is on the outside of the bend. The existing guardrail stays in front of the stonework.
    for (const [start, end] of [[.892, .938], [.953, .988]]) {
      const sections = Math.ceil((end - start) * this.length / 5.2);
      const spacing = (end - start) * this.length / sections;
      for (let i = 0; i < sections; i++) {
        const fraction = start + (end - start) * (i + .5) / sections;
        const {tangent} = this.frameAt(fraction * this.length);
        const pitch = -Math.asin(tangent.y);
        box(mortar, fraction, -14.88, .33, 0, .98, 1.43, spacing + .04, {pitch});
        box(paleStone, fraction, -14.88, 1.09, 0, 1.13, .19, spacing - .085, {pitch});
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 3; col++) {
            const shade = stoneColors[(i + 2 * col + row) % stoneColors.length];
            const along = (col - 1) * spacing / 3 + (row === 1 ? .16 * (1 - col) : 0);
            box(shade, fraction, -14.36, row * .38 + .02, along, .13, .34,
              spacing / 3 - .22, {pitch, detail: true});
          }
        }
        if (i % 5 === 0 || i === sections - 1) {
          box(limestone, fraction, -14.88, .54, -spacing * .5, 1.27, 1.88, 1.25, {pitch});
          box(paleStone, fraction, -14.88, 1.48, -spacing * .5, 1.47, .20, 1.45, {pitch});
        }
      }
    }

    const terrace = .9455;
    box(weatheredStone, terrace, -22.55, -.43, 0, 13.5, 1.86, 27.1);
    box(paleStone, terrace, -22.55, .50, 0, 13.65, .25, 27.45);
    box(limestone, terrace, -28.98, 1.05, 0, .64, .88, 27.3);
    box(shell, terrace, -29, 1.53, 0, .87, .18, 27.49);
    for (const side of [-1, 1]) {
      const end = side * 13.3;
      box(limestone, terrace, -22.52, .97, end, 13.1, .71, .58);
      box(shell, terrace, -22.52, 1.38, end, 13.26, .15, .81);
      box(weatheredStone, terrace, -27.8, -.91, end * .84, 1.97, 3.2, 1.87);
    }
    for (const along of [-8, 0, 8]) {
      box(iron, terrace, -26.6, .78, along - 1.04, .37, .42, .24, {detail: true});
      box(iron, terrace, -26.6, .78, along + 1.04, .37, .42, .24, {detail: true});
      box(timber, terrace, -26.58, 1.03, along, .58, .12, 2.51, {detail: true});
      box(timber, terrace, -26.81, 1.34, along, .11, .38, 2.51, {detail: true});
    }
    for (const along of [-10.2, 10.2]) {
      box(iron, terrace, -19.55, 2.20, along, .12, 3.18, .12, {detail: true});
      box(iron, terrace, -19.87, 3.69, along, .80, .14, .14, {detail: true});
      box(glass, terrace, -20.23, 3.59, along, .40, .17, .29, {detail: true});
    }
    const signFraction = .932;
    box(iron, signFraction, -12.98, 1.20, 0, .17, 2.69, .18);
    this.circuitSign(this.frameAt(signFraction * this.length), -12.98, 2.33, -.19,
      4.25, .75, 'BELVEDERE', '#2b4a50', '#f4e3bf');

    // Locate the lighthouse on the dry coastal shelf, clear of the track and ahead of the driver on return.
    const lighthouse = .989;
    const frame = this.frameAt(lighthouse * this.length);
    const horizontal = new T.Vector3(frame.tangent.x, 0, frame.tangent.z);
    const delta = new T.Vector3(426 - frame.p.x, 0, 62 - frame.p.z);
    const along = delta.dot(horizontal) / horizontal.lengthSq();
    const lateral = delta.dot(frame.right);
    const baseY = -2.75 - frame.p.y - frame.tangent.y * along;
    const cylinder = new T.CylinderGeometry(1, 1, 1, 16);
    const tapered = new T.CylinderGeometry(.68, 1, 1, 16);
    const roof = new T.ConeGeometry(1, 1, 12);
    const place = (geometry, material, x, y, z, width, height, depth, options) => {
      this.placeScenery(geometry, material, lighthouse, [lateral + x, baseY + y, along + z],
        [width, height, depth], options);
    };
    place(cylinder, weatheredStone, 0, .86, 0, 5.3, 2.1, 5.3);
    place(cylinder, paleStone, 0, 2.08, 0, 4.38, .46, 4.38);
    place(tapered, shell, 0, 17.12, 0, 3.36, 30, 3.36);
    for (const height of [9.6, 21.3]) {
      const diameterAt = y => 3.36 * (1 - .32 * (y - 2.12) / 30);
      const bottom = diameterAt(height - 2.15) + .022;
      const top = diameterAt(height + 2.15) + .022;
      const band = new T.CylinderGeometry(top / bottom, 1, 1, 16);
      place(band, tiles, 0, height, 0, bottom, 4.3, bottom);
    }
    place(cylinder, iron, 0, 32.20, 0, 3.31, .75, 3.31);
    place(cylinder, glass, 0, 34.51, 0, 2.32, 3.9, 2.32);
    place(cylinder, iron, 0, 36.57, 0, 2.59, .42, 2.59);
    place(roof, tiles, 0, 37.81, 0, 2.95, 2.42, 2.95);
    place(cylinder, iron, 0, 39.17, 0, .11, 1.02, .11);
    for (let bar = 0; bar < 8; bar++) {
      const angle = bar * Math.PI / 4;
      const x = 2.32 * Math.cos(angle), z = 2.32 * Math.sin(angle);
      place(this.sceneryBox, iron, x, 34.51, z, .14, 3.9, .14);
    }
    for (const [angle, size] of [[.22, 1.7], [1.31, 1.4], [2.41, 2.1], [3.26, 1.8], [4.57, 1.6], [5.39, 2.2]]) {
      const rock = this.coastalFoundationRock ||= new T.DodecahedronGeometry(1, 0);
      place(rock, weatheredStone, Math.cos(angle) * 5.6, -.11, Math.sin(angle) * 5.9,
        size * 1.46, size * .72, size, {yaw: angle, pitch: angle * .14});
    }
    place(this.sceneryBox, shell, -8.42, 1.68, 2.62, 5.22, 3.62, 6.7);
    place(this.sceneryBox, tiles, -8.42, 3.59, 2.62, 5.9, .43, 7.3);
    place(this.sceneryBox, turquoise, -8.42, 1.57, -.78, 4.32, 1.19, .09);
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
    bind(this.trackSelect, 'change', () => this.selectTrack(this.trackSelect.value));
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
      const input = button.dataset.input;
      if (input === 'gas') this.gasButton = button;
      bind(button,'pointerdown',event => {
        event.preventDefault(); button.setPointerCapture(event.pointerId);
        this.touchInputs.set(event.pointerId,input);
        if (input === 'gas') button.classList.add('held');
        this.unlockAudio(); this.trigger('driving-input',{ control:input, pressed:true });
      });
      const release = event => {
        const released = this.touchInputs.get(event.pointerId); this.touchInputs.delete(event.pointerId);
        if (released === 'gas' && ![...this.touchInputs.values()].includes('gas')) {
          this.gasButton.classList.remove('held');
        }
        if (released) this.trigger('driving-input',{ control:released, pressed:false });
      };
      bind(button,'pointerup',release); bind(button,'pointercancel',release); bind(button,'lostpointercapture',release);
    });
  }

  clearTouchInputs() {
    this.touchInputs?.clear();
    this.gasButton?.classList.remove('held');
  }

  primary() {
    const state = this.state;
    if (this.confirmingRestart) {
      this.confirmingRestart = false;
      this.readCampaign();
      this.campaignResults = [];
      this.saveCampaign();
      this.showCampaignStage();
    } else if (state.mode === 'paused') {
      this.togglePause();
    } else if (state.mode === 'summary') {
      this.showPracticeMenu();
    } else if (state.mode === 'track-error') {
      this.loadTrack(this.track, this.playMode === 'campaign' && this.campaignComplete ? 'summary' : 'intro');
    } else if (state.mode === 'finished' && state.qualified) {
      this.showCampaignStage();
    } else {
      this.startRace();
    }
  }

  readCampaign() {
    try {
      this.savedCampaign = localStorage.getItem(this.campaignStorageKey);
      const campaign = JSON.parse(this.savedCampaign);
      if (campaign?.version !== 1 || !Array.isArray(campaign.results)) return [];
      // Only a valid, contiguous sequence can unlock later circuits.
      const results = [];
      for (const [index, result] of campaign.results.entries()) {
        const track = this.trackDefinitions[index];
        if (!track || !result || result.id !== track.id || !Number.isInteger(result.position) ||
            result.position < 1 || result.position > this.qualifyingPosition ||
            !Number.isFinite(result.time) || !Number.isFinite(result.best) ||
            result.best <= 0 || result.time < result.best) break;
        const {id, position, time, best} = result;
        results.push({id, position, time, best});
      }
      return results;
    } catch (error) {
      return [];
    }
  }

  saveCampaign() {
    try {
      // Another instance may have finished a stage or started a new championship.
      if (localStorage.getItem(this.campaignStorageKey) !== this.savedCampaign) {
        this.campaignSaveFailed = true;
        return;
      }
      const saved = JSON.stringify({version: 1, results: this.campaignResults});
      localStorage.setItem(this.campaignStorageKey, saved);
      this.savedCampaign = saved;
      this.campaignSaveFailed = false;
    } catch (error) {
      this.campaignSaveFailed = true;
    }
  }

  get campaignComplete() {
    return this.campaignResults.length === this.trackDefinitions.length;
  }

  selectPlayMode(mode) {
    if (!this.canSelectMode() || this.playMode === mode) return;
    if (mode === 'practice') {
      this.showPracticeMenu();
    } else {
      if (!this.campaignSaveFailed) this.campaignResults = this.readCampaign();
      this.showCampaignStage();
    }
  }

  showPracticeMenu() {
    if (this.disposed || !this.renderer) return;
    this.playMode = 'practice';
    this.confirmingRestart = false;
    this.enterTrack(this.practiceTrack, 'intro');
    this.trackSelect.value = this.practiceTrack.id;
  }

  showCampaignStage() {
    this.playMode = 'campaign';
    const index = Math.min(this.campaignResults.length, this.trackDefinitions.length - 1);
    this.enterTrack(this.trackDefinitions[index], this.campaignComplete ? 'summary' : 'intro');
  }

  enterTrack(track, mode) {
    if (!this.ready || track !== this.track) {
      this.loadTrack(track, mode);
      return;
    }
    this.state = this.newRaceState(mode);
    this.resetGrid();
    this.updateCars();
    this.updateCamera(1, true);
    this.syncActivity();
    this.refreshUI();
  }

  toggleRestart() {
    if (this.playMode !== 'campaign' || !this.campaignResults.length ||
        !['intro', 'summary'].includes(this.state.mode)) return;
    this.confirmingRestart = !this.confirmingRestart;
    this.refreshUI();
  }

  newRaceState(mode) {
    const [progress, lateral] = this.gridPosition(0);
    return {
      mode, speed: 0, progress, lateral: mode === 'countdown' ? lateral : 0,
      lateralSpeed: 0, steer: 0, time: 0, lap: 1, position: this.track.opponents.length + 1,
      countdown: 3.4, best: null, lapStart: 0, qualified: false, cooldown: 0, message: '', messageTime: 0
    };
  }

  resetGrid() {
    this.opponents.forEach((opponent, i) => {
      const [progress, lateral] = this.gridPosition(i + 1);
      Object.assign(opponent, {progress, lateral, speed: 0, finished: false, finishedAt: null});
    });
  }

  gridPosition(slot) {
    if (this.track.gridPositions) return this.track.gridPositions[slot];
    if (slot === 0) return [0, -this.track.gridLateral];
    return [
      (this.track.opponents.length + 1 - slot) * this.track.gridSpacing,
      (slot % 2 ? 1 : -1) * this.track.gridLateral
    ];
  }

  startRace() {
    if (!this.ready || this.disposed || this.confirmingRestart || this.state.mode === 'summary' ||
        (this.playMode === 'campaign' && this.state.qualified)) return;
    this.silenceAudio();
    Object.assign(this.state, this.newRaceState('countdown'));
    this.countdownNote = null;
    this.resetGrid();
    this.keys.clear(); this.clearTouchInputs(); this.updateCars(); this.updateCamera(1,true);
    this.renderer.domElement.focus({ preventScroll:true }); this.refreshUI(); this.syncActivity();
    this.trigger('race-started', {laps: this.raceLaps, opponents: this.opponents.length});
  }

  togglePause() {
    if (!this.ready) return;
    const s = this.state;
    if (s.mode === 'paused') s.mode = this.previousMode || 'racing';
    else if (['racing','countdown'].includes(s.mode)) { this.previousMode = s.mode; s.mode = 'paused'; }
    else return;
    this.keys.clear(); this.clearTouchInputs(); this.refreshUI(); this.syncActivity();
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
    this.setGameActive?.(running);
    if (!running) {
      this.stopLoop(); this.keys.clear(); this.clearTouchInputs(); this.audioEpoch++; this.silenceAudio();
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

  buildOpponentSpeedGuide() {
    const guide = this.track.brakingGuide;
    if (!guide) return;
    const count = Math.ceil(this.length / 5);
    const spacing = this.length / count;
    const ceiling = Math.max(...this.track.opponents.map(op => op.baseSpeed)) + 2.3;
    const speeds = Array.from({length: count}, (_, i) => {
      const distance = i * spacing;
      const {tangent: before} = this.frameAt(distance - 4);
      const {tangent: after} = this.frameAt(distance + 4);
      const curvature = Math.abs(before.z * after.x - before.x * after.z) / 8;
      return Math.min(ceiling, Math.sqrt(guide.grip / Math.max(.0001, curvature)));
    });
    // Work backwards through the loop so the target drops before each braking zone.
    for (let i = 2 * count - 1; i >= 0; i--) {
      const index = i % count;
      const ahead = speeds[(index + 1) % count];
      speeds[index] = Math.min(speeds[index], Math.sqrt(ahead * ahead + 2 * guide.deceleration * spacing));
    }
    this.opponentSpeedGuide = {speeds, spacing};
  }

  opponentTarget(opponent, time) {
    const pace = opponent.baseSpeed + Math.sin(time * .18 + opponent.phase) * 2.3;
    if (!this.opponentSpeedGuide) {
      const before = this.frameAt(this.startOffset + opponent.progress);
      const after = this.frameAt(this.startOffset + opponent.progress + 15);
      const bend = Math.acos(Math.max(-1, Math.min(1, before.tangent.dot(after.tangent))));
      return pace - bend * 34;
    }

    const {speeds, spacing} = this.opponentSpeedGuide;
    const ahead = (this.startOffset + opponent.progress + this.track.brakingGuide.lookAhead) / spacing;
    const position = ((ahead % speeds.length) + speeds.length) % speeds.length;
    const index = Math.floor(position);
    let target = Math.min(pace, this.T.MathUtils.lerp(speeds[index], speeds[(index + 1) % speeds.length], position - index));
    for (const car of this.opponents) {
      const distance = car.progress - opponent.progress;
      const gap = this.playMode === 'campaign'
        ? (car.finished ? Infinity : ((distance % this.length) + this.length) % this.length)
        : distance;
      if (gap > 0 && gap < 18 && Math.abs(car.lateral - opponent.lateral) < 1.7) {
        target = Math.min(target, Math.max(0, car.speed + (gap - 5.4) * .55));
      }
    }
    return target;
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
    const current = this.frameAt(this.startOffset+s.progress), ahead = this.frameAt(this.startOffset+s.progress+8);
    const cross = current.tangent.z*ahead.tangent.x-current.tangent.x*ahead.tangent.z;
    const curvature = cross/8;
    const cornerLoad = Math.abs(curvature) * s.speed * s.speed;
    const grip = this.track.cornerGrip ? this.track.cornerGrip / Math.max(this.track.cornerGrip, cornerLoad) : 1;
    const scrub = (1 - grip) * s.speed * .34;
    const gradeResistance = (this.track.gradeForce ?? 0) * current.tangent.y;
    s.speed = Math.max(0,Math.min(78,s.speed+(accel-braking-(offroad?9:0)-s.speed*s.speed*.00023-scrub-gradeResistance)*dt));
    const drift = curvature*s.speed*s.speed*.068;
    const targetSideSpeed = s.steer*(1.5+s.speed*.095)*grip+drift;
    s.lateralSpeed += (targetSideSpeed-s.lateralSpeed)*Math.min(1,dt*5); s.lateral += s.lateralSpeed*dt;
    const edge = this.halfRoad + 2;
    if (Math.abs(s.lateral) > edge) {
      s.lateral = Math.sign(s.lateral) * edge; s.speed *= Math.exp(-dt*1.8); s.lateralSpeed *= -.1;
      if (!s.cooldown) { s.cooldown = .7; s.message = this.labels.hit_the_guardrail; s.messageTime = .65; this.impactSound(); this.trigger('collision',{ type:'guardrail' }); }
    }
    const advance = s.speed * dt;
    s.progress += advance;
    const laneScale = this.halfRoad / 7.2;
    const laps = this.raceLaps;
    const finish = this.length * laps;
    for (const op of this.opponents) {
      if (op.finished) {
        op.speed = Math.max(0, op.speed - dt * 6);
        op.progress += op.speed * dt;
        op.lateral += (5.5 * laneScale - op.lateral) * Math.min(1, dt * .7);
        continue;
      }
      const target = this.opponentTarget(op, s.time);
      op.speed += Math.max(-19,Math.min(10,(target-op.speed)*1.2))*dt; op.progress += op.speed*dt;
      const desired = Math.sin(op.progress*.006+op.phase)*2.6*laneScale; op.lateral += (desired-op.lateral)*dt*.6;
      const delta = ((op.progress-s.progress+this.length/2)%this.length+this.length)%this.length-this.length/2;
      if (Math.abs(delta)<3.8 && Math.abs(op.lateral-s.lateral)<1.85 && s.cooldown<=0) {
        s.speed *= .77; s.lateral += (s.lateral>=op.lateral?1:-1)*.38; s.cooldown = .85;
        s.message = this.labels.collision; s.messageTime = .65; this.impactSound(); this.trigger('collision',{ type:'avversario' });
      }
      if (op.progress >= finish) {
        op.finished = true;
        op.finishedAt = this.crossingTime(s.time, dt, op.progress - finish, op.speed * dt);
      }
    }
    s.position = 1 + this.opponents.filter(op => op.finished || op.progress > s.progress).length;
    const nextLap = Math.floor(s.progress/this.length)+1;
    if (nextLap > s.lap) {
      const lapTime = s.time-s.lapStart;
      s.best = s.best === null ? lapTime : Math.min(s.best,lapTime); s.lapStart = s.time;
      this.trigger('lap-completed', {lap: nextLap - 1, time: lapTime});
      if (nextLap > laps) {
        this.setTiltActive(false);
        this.setGameActive?.(false);
        s.mode = 'finished'; s.lap = laps; this.stopEngine();
        if (this.playMode === 'campaign') {
          const finishedAt = this.crossingTime(s.time, dt, s.progress - finish, advance);
          this.recordCampaignResult(finishedAt);
        }
        this.tone(523,.22,.22); this.tone(659,.22,.22,.23); this.tone(784,.55,.24,.46);
        this.keys.clear(); this.clearTouchInputs(); this.refreshUI();
        this.trigger('race-finished',{ position:s.position, time:s.time, bestLap:s.best });
      } else {
        s.lap = nextLap;
        s.message = nextLap === laps ? this.labels.last_lap : this.labels.lap_number.replace('{lap}', () => nextLap);
        s.messageTime = 2;
        this.tone(880, .12, .18); this.tone(1175, .22, .18, .14);
      }
    }
  }

  crossingTime(endTime, dt, distancePastLine, distanceTravelled) {
    const fractionPastLine = distancePastLine / Math.max(distanceTravelled, .0001);
    return endTime - dt * Math.min(1, fractionPastLine);
  }

  recordCampaignResult(finishedAt) {
    const state = this.state;
    // Cars passing the line after the player in this same physics step rank behind.
    state.position = 1 + this.opponents.filter(op => op.finishedAt !== null && op.finishedAt <= finishedAt).length;
    state.qualified = state.position <= this.qualifyingPosition;
    if (!state.qualified || this.track !== this.trackDefinitions[this.campaignResults.length]) return;

    this.campaignResults.push({id: this.track.id, position: state.position, time: state.time, best: state.best});
    this.saveCampaign();
    if (this.campaignComplete) state.mode = 'summary';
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
    const points = this.curve.getSpacedPoints(180);
    const bounds = new this.T.Box3().setFromPoints(points);
    const center = bounds.getCenter(new this.T.Vector3());
    const size = bounds.getSize(new this.T.Vector3());
    const scale = Math.min(180 / Math.max(1, size.x), 110 / Math.max(1, size.z));
    this.projectMap = point => [100 + (point.x - center.x) * scale, 65 + (point.z - center.z) * scale];
    const polyline = points.map(point => this.projectMap(point).map(value => value.toFixed(1)).join(','));
    this.field('map_track').get().setAttribute('points', polyline.join(' '));
  }

  formatTime(seconds) {
    const hundredths = Math.round(seconds * 100);
    const minutes = Math.floor(hundredths / 6000);
    const rest = (hundredths % 6000) / 100;
    return String(minutes).padStart(2, '0') + ':' + rest.toFixed(2).padStart(5, '0');
  }

  formatLabel(label, values) {
    return this.labels[label].replace(/\{(\w+)\}/g, (tag, key) => values[key] ?? tag);
  }

  formatRaceResult(label, result, track) {
    return this.formatLabel(label, {
      position: result.position,
      total: track.opponents.length + 1,
      time: this.formatTime(result.time),
      best: this.formatTime(result.best ?? 0)
    });
  }

  renderCampaignSummary(summary) {
    const rows = this.campaignResults.map((result, index) => {
      const track = this.trackDefinitions[index];
      const row = document.createElement('li');
      const title = document.createElement('span');
      title.className = 'track';
      title.textContent = track.name;
      const details = document.createElement('span');
      details.className = 'result';
      details.textContent = this.formatRaceResult('championship_result_line', result, track);
      row.append(title, details);
      return row;
    });
    summary.replaceChildren(...rows);
  }

  refreshMenu() {
    const state = this.state;
    const model = this.model();
    const campaign = this.playMode === 'campaign';
    const confirming = this.confirmingRestart;
    const intro = state.mode === 'intro';
    const summary = this.field('summary').get();
    summary.hidden = state.mode !== 'summary' || confirming;
    this.field('mode_picker').get().hidden = !this.canSelectMode();
    this.field('practice_mode').get().setAttribute('aria-pressed', String(!campaign));
    this.field('campaign_mode').get().setAttribute('aria-pressed', String(campaign));
    this.field('intro_instructions').get().hidden = !intro || confirming;
    this.field('secondary_button').get().hidden = confirming ||
      !(state.mode === 'paused' || (campaign && ['finished', 'track-error'].includes(state.mode)));
    this.field('restart_button').get().hidden = !campaign ||
      !this.campaignResults.length || !(intro || state.mode === 'summary');
    model.secondary_text = this.labels.back_to_menu;
    model.restart_text = confirming ? this.labels.cancel_restart : this.labels.new_championship;
    const saveWarning = this.campaignSaveFailed ? this.labels.progress_not_saved : '';

    if (confirming) {
      model.panel_title = this.labels.new_championship;
      model.panel_message = this.labels.confirm_new_championship;
      model.primary_text = this.labels.new_championship;
    } else if (state.mode === 'track-error') {
      model.panel_title = this.track.name;
      model.panel_message = this.labels.track_load_failed;
      model.primary_text = this.labels.retry;
    } else if (intro) {
      model.panel_title = this.track.name;
      if (campaign) {
        const progress = this.formatLabel('championship_progress', {
          stage: this.campaignResults.length + 1, total: this.trackDefinitions.length, laps: this.raceLaps
        });
        model.panel_message = [progress + '.', this.labels.championship_intro, saveWarning].filter(Boolean).join(' ');
        model.primary_text = this.campaignResults.length ? this.labels.resume_championship : this.labels.start_race;
      } else {
        model.panel_message = this.labels.practice_intro;
        model.primary_text = this.labels.start_practice;
      }
    } else if (state.mode === 'paused') {
      model.panel_title = this.labels.pit_stop;
      model.panel_message = this.labels.the_race_is_paused_resume_when_you;
      model.primary_text = this.labels.resume_the_race;
    } else if (state.mode === 'finished') {
      model.panel_title = state.position === 1 ? this.labels.victory : this.labels.checkered_flag;
      if (campaign) {
        const result = this.formatRaceResult('championship_result_line', state, this.track);
        const eligibility = state.qualified ? '' : this.labels.top_five_required;
        model.panel_message = [result, eligibility, saveWarning].filter(Boolean).join(' ');
        model.primary_text = state.qualified ? this.labels.next_circuit : this.labels.retry_circuit;
      } else {
        model.panel_message = this.formatRaceResult('race_result', state, this.track);
        model.primary_text = this.labels.race_again;
      }
    } else if (state.mode === 'summary') {
      model.panel_title = this.labels.championship_complete;
      model.panel_message = saveWarning;
      model.primary_text = this.labels.back_to_menu;
      this.renderCampaignSummary(summary);
    }
  }

  refreshUI() {
    if(this.disposed) return;
    const s=this.state, m=this.model();
    const canPick = this.canSelectTrack();
    const total = this.track.opponents.length + 1;
    this.field('track_picker').get().hidden = !canPick;
    this.trackSelect.disabled = !canPick;
    this.field('pause_button').get().hidden = !['countdown','racing','paused'].includes(s.mode);
    this.field('controls').get().hidden = !['countdown','racing'].includes(s.mode);
    this.field('quality_button').get().setAttribute('aria-pressed', String(this.quality === 'high'));
    m.quality_text = this.quality === 'high' ? this.labels.quality_high : this.labels.quality_low;
    m.pause_icon = s.mode === 'paused' ? '▶' : 'Ⅱ';
    m.audio_text=this.audioEnabled?this.labels.audio_on:this.labels.audio_off;
    m.position_text=String(s.position); m.lap_text=String(s.lap); m.time_text=this.formatTime(s.time);
    m.position_total = '/ ' + total;
    m.lap_total = '/ ' + this.raceLaps;
    m.track_name = this.track.name;
    m.best_text=s.best===null?this.labels.best_lap:this.labels.fastest_lap.replace('{time}', () => this.formatTime(s.best));
    m.speed_text=String(Math.round(s.speed*3.6)).padStart(3,'0');
    m.gear_text=s.speed<1?'N':String(Math.min(6,1+Math.floor(s.speed/13)));
    m.surface_text = Math.abs(s.lateral) > this.track.halfRoad ? this.labels.off_track : '';
    this.field('rev_bar').get().style.width=(s.speed<1?0:35+(s.speed%13)/13*65)+'%';
    const showMenu = ['intro', 'paused', 'finished', 'track-error', 'summary'].includes(s.mode);
    this.field('overlay').get().style.display = showMenu ? 'flex' : 'none';
    if (showMenu) this.refreshMenu();
    const countdown = String(Math.max(1, Math.min(3, Math.ceil(s.countdown))));
    m.announcement = s.mode === 'countdown' ? countdown : s.mode === 'racing' && s.messageTime > 0 ? s.message : '';
    const dot = this.field('map_dot').get();
    dot.style.display = this.ready ? '' : 'none';
    if (this.ready) {
      const progress = (this.startOffset + s.progress) / this.length;
      const point = this.curve.getPointAt(progress - Math.floor(progress));
      const [x, y] = this.projectMap(point);
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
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

  render() {
    if (!this.active() || !this.renderer || !this.scene || !this.camera3d) return;
    const range = this.quality === 'high' ? 175 : 100;
    for (const mesh of this.sceneryDetails) {
      const {center, radius} = mesh.boundingSphere;
      mesh.visible = center.distanceToSquared(this.camera3d.position) <= (range + radius) ** 2;
    }
    this.renderer.render(this.scene, this.camera3d);
  }

  audioAllowed() { return this.audioEnabled && this.active() && ['countdown','racing','finished','summary'].includes(this.state.mode); }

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
      if (!this.disposed && epoch === this.audioEpoch) {
        this.model().audio_status = this.labels.audio_not_available_press_audio_to_turn;
      }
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

  releaseTrack() {
    this.ready = false;
    const geometries=new Set(),materials=new Set(),textures=new Set();
    const collectMaterial = material => {
      materials.add(material);
      Object.values(material).forEach(value => { if (value?.isTexture) textures.add(value); });
    };
    this.scene?.traverse(object=>{
      if(object.geometry) geometries.add(object.geometry);
      const list=object.material?(Array.isArray(object.material)?object.material:[object.material]):[];
      list.forEach(collectMaterial);
      if(object.isInstancedMesh) object.dispose?.();
    });
    this.sceneryBatches?.forEach(({geometry, material}) => {
      geometries.add(geometry);
      collectMaterial(material);
    });
    if (this.sceneryBox) geometries.add(this.sceneryBox);
    if (this.sceneryMatte) collectMaterial(this.sceneryMatte);
    for (const texture of [this.scene?.background, this.scene?.environment]) {
      if (texture?.isTexture) textures.add(texture);
    }
    geometries.forEach(g=>g.dispose()); textures.forEach(t=>t.dispose()); materials.forEach(m=>m.dispose());
    this.sun?.shadow?.dispose();
    this.renderer?.renderLists.dispose();
    this.sceneryDetails = [];
    this.sceneryBatches = null;
    this.sceneryPose = null;
    this.sceneryBox = null;
    this.sceneryMatte = null;
    this.sun = null;
    this.sunOffset = null;
    this.scene = null;
    this.curve = null;
    this.player = null;
    this.opponents = [];
    this.opponentSpeedGuide = null;
    this.projectMap = null;
  }

  releaseGraphics() {
    this.releaseTrack();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer.domElement.remove();
    }
    this.renderer = null;
    this.camera3d = null;
  }

  onDispose() {
    this.setGameActive?.(false);
    this.setTiltActive(false);
    this.disposed=true; this.audioEpoch++; this.stopLoop(); this.keys?.clear(); this.clearTouchInputs(); this.silenceAudio();
    if (this.audioContext) {
      try { this.audioMaster?.disconnect(); } catch (error) {}
      if (this.audioContext.state !== 'closed') this.audioContext.close().catch(() => {});
      this.audioContext=null; this.audioMaster=null;
    }
    document.removeEventListener('visibilitychange',this.visibilityHandler); this.resizeObserver?.disconnect();
    this.inputListeners?.forEach(([target,name,handler])=>target.removeEventListener(name,handler));
    this.inputListeners=[]; this.releaseGraphics();
  }
}
