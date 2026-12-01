class Light3DWidget extends ControllerInstance {
  settings = {
    defaultSize: 'medium',
    sizeOptions: ['small', 'medium', 'big'],
    boundModules: {
      light: {
        label: 'Color light',
        labelKey: 'light',
        typeFilter: 'Color',
        defaultModule: 'HomeGenie.Local.Trial:light1'
      }
    }
  };

  labels = {
    light: 'Color light',
    unassigned: 'Select a color light in Configure.',
    unavailable: 'Light unavailable',
    on: 'On',
    off: 'Off',
    bulb: 'Interactive 3D bulb',
    power: 'Toggle power',
    brightness: 'Brightness',
    warm_white: 'Warm white',
    cool_white: 'Cool white',
    amber: 'Amber',
    coral: 'Coral',
    aqua: 'Aqua',
    violet: 'Violet',
    command_failed: 'Could not control the light.',
    render_failed: 'Could not start the 3D view.'
  };

  onCreate() {
    this._disposed = false;
    this._rafId = null;
    this._errorTimer = null;
    this._resizeObserver = null;
    this._draggingSlider = false;
    this._pointerDown = null;
    this._orbitTimer = null;
    this._orbiting = false;
    this._dampingUntil = 0;
    this._tapPulse = 0;

    this._hasReading = false;
    this._level = 0;
    this._hsb = { h: 0.09, s: 0.42, v: 1 };
    this._targetBrightness = 0;
    this._currentBrightness = 0;
    this._targetRgb = [1, 0.83, 0.52];
    this._currentRgb = [1, 0.83, 0.52];
    this._supportsDimmer = false;
    this._supportsColor = false;

    this._root = this.field('root').get();
    this._stage = this.field('stage').get();
    this._canvas = this.field('canvas').get();
    this._nameEl = this.field('name').get();
    this._statusEl = this.field('status').get();
    this._toggleBtn = this.field('toggle').get();
    this._sliderRow = this.field('sliderRow').get();
    this._slider = this.field('brightness').get();
    this._brightnessVal = this.field('brightnessVal').get();
    this._colorRow = this.field('colorRow').get();
    this._errorEl = this.field('error').get();
    this._swatches = Array.from(this._colorRow.querySelectorAll('.swatch'));

    this._light = this.getBoundModule('light');
    this._setupBindings();
    this._setupControls();
    this._localize();

    this._init3D().catch(err => {
      if (this._disposed) return;
      this._showError(this.labels.render_failed);
      throw err;
    });
  }

  _localize() {
    const controls = Array.from(this._root.querySelectorAll('[data-light-label]'));
    for (const [key, fallback] of Object.entries(this.labels)) {
      this.translate?.(key, {scope: 'widget', fallback})?.subscribe(value => {
        if (this._disposed) return;
        this.labels[key] = value;
        for (const control of controls) {
          if (control.dataset.lightLabel !== key) continue;
          control.setAttribute('aria-label', value);
          if (control.hasAttribute('title')) control.title = value;
        }
        this._renderUiState();
      });
    }
  }

  _setupBindings() {
    const light = this._light;
    if (!light) {
      this._renderUiState();
      return;
    }

    const type = String(light.type || '').toLowerCase();
    const levelField = light.field('Status.Level');
    const colorField = light.field('Status.ColorHsb');
    this._supportsColor = type === 'color' || this._parseHsb(colorField?.value) != null;
    this._supportsDimmer = type === 'dimmer' || this._supportsColor;
    this._handleLevelField(levelField);
    this._handleColorField(colorField);
    this.subscribe(light, field => {
      if (field.key === 'Status.Level') this._handleLevelField(field);
      if (field.key === 'Status.ColorHsb') this._handleColorField(field);
    });
  }

  _setupControls() {
    this._toggleBtn.onclick = () => this._toggleLight();

    this._slider.onpointerdown = () => { this._draggingSlider = true; };
    this._slider.onpointerup = () => { this._draggingSlider = false; };
    this._slider.onpointercancel = () => this._restoreLevel();

    this._slider.oninput = () => {
      if (!this._light) return;
      const pct = Math.max(0, Math.min(100, Number(this._slider.value) || 0));
      this._brightnessVal.textContent = pct + '%';
      this._targetBrightness = pct / 100;
      this._startAnimLoop();
    };

    this._slider.onchange = () => {
      this._draggingSlider = false;
      if (!this._light) return;
      const pct = Math.max(0, Math.min(100, Number(this._slider.value) || 0));
      if (pct === 0) this._sendCommand('Control.Off');
      else this._sendCommand('Control.Level', String(pct));
    };

    this._swatches.forEach(btn => {
      btn.onclick = () => {
        if (!this._light) return;
        const hsbStr = btn.dataset.hsb;
        const parsed = this._parseHsb(hsbStr);
        if (!parsed) return;
        this._sendCommand('Control.ColorHsb', [parsed.h, parsed.s, this._level || parsed.v].join(','));
      };
    });
  }

  _handleLevelField(field) {
    const raw = String(field?.value ?? '').trim();
    const num = Number.isFinite(field?.decimalValue) ? field.decimalValue : Number(raw.replace(',', '.'));
    if (!raw || !Number.isFinite(num)) {
      this._hasReading = false;
      this._level = 0;
      this._targetBrightness = 0;
    } else {
      this._hasReading = true;
      const norm = num > 1 ? Math.min(1, num / 100) : Math.max(0, num);
      this._level = norm;
      if (!this._draggingSlider) {
        this._targetBrightness = norm;
      }
    }
    this._renderUiState();
    this._startAnimLoop();
  }

  _handleColorField(field) {
    const parsed = this._parseHsb(field ? field.value : null);
    if (!parsed) return;
    if (!this._supportsColor) {
      this._supportsColor = true;
      this._supportsDimmer = true;
    }
    this._hsb = parsed;
    this._targetRgb = this._hsvToRgb(parsed.h, parsed.s, 1);
    this._renderUiState();
    this._startAnimLoop();
  }

  _renderUiState() {
    const light = this._light;
    const available = !!light && light.isOnline !== false;
    this._nameEl.textContent = light?.name || light?.address || this.labels.light;
    this._toggleBtn.disabled = !available;
    this._sliderRow.hidden = !this._supportsDimmer;
    this._slider.disabled = !available || !this._supportsDimmer;
    this._colorRow.hidden = !this._supportsColor;
    for (const swatch of this._swatches) swatch.disabled = !available;
    const isOn = this._hasReading && this._level > 0;
    const pct = Math.round(this._level * 100);

    this._toggleBtn.setAttribute('aria-pressed', String(isOn));

    if (!available || !this._hasReading) {
      this._statusEl.textContent = !light ? this.labels.unassigned : !available ? this.labels.unavailable : '—';
      if (!this._draggingSlider) {
        this._slider.value = '0';
        this._brightnessVal.textContent = '--';
      }
    } else if (isOn) {
      this._statusEl.textContent = this._supportsDimmer ? this.labels.on + ' · ' + pct + '%' : this.labels.on;
      if (!this._draggingSlider) {
        this._slider.value = String(pct);
        this._brightnessVal.textContent = pct + '%';
      }
    } else {
      this._statusEl.textContent = this.labels.off;
      if (!this._draggingSlider) {
        this._slider.value = '0';
        this._brightnessVal.textContent = '0%';
      }
    }

    this._updateAccentCss();
    this._highlightSwatch();
  }

  _updateAccentCss() {
    const [r, g, b] = this._targetRgb.map(c => Math.round(Math.max(0, Math.min(1, c)) * 255));
    this._root.style.setProperty('--accent', 'rgb(' + r + ',' + g + ',' + b + ')');
    this._root.style.setProperty('--accent-glow', 'rgba(' + r + ',' + g + ',' + b + ',0.55)');
  }

  _highlightSwatch() {
    if (!this._supportsColor) return;
    let bestBtn = null;
    let bestDist = Infinity;
    for (const btn of this._swatches) {
      const p = this._parseHsb(btn.dataset.hsb);
      if (!p) continue;
      const dh = Math.min(Math.abs(p.h - this._hsb.h), 1 - Math.abs(p.h - this._hsb.h));
      const ds = Math.abs(p.s - this._hsb.s);
      const dist = dh * 2.2 + ds;
      if (dist < bestDist) {
        bestDist = dist;
        bestBtn = btn;
      }
    }
    for (const btn of this._swatches) {
      const active = btn === bestBtn && bestDist < 0.25 && this._level > 0;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  _toggleLight() {
    if (this._toggleBtn.disabled) return;
    const isOn = this._hasReading && this._level > 0;
    this._tapPulse = 1;
    this._startAnimLoop();
    this._sendCommand(isOn ? 'Control.Off' : 'Control.On');
  }

  _restoreLevel() {
    this._draggingSlider = false;
    this._targetBrightness = this._level;
    this._renderUiState();
    this._startAnimLoop();
  }

  _sendCommand(command, value) {
    if (!this._light || this._light.isOnline === false) return;
    const failed = () => {
      if (this._disposed) return;
      this._restoreLevel();
      this._showError(this.labels.command_failed);
    };
    this._light.control(command, value).subscribe({
      next: result => {
        const status = result?.response?.Status;
        if ((result?.code != null && (result.code < 200 || result.code >= 300)) || status === 'Error') failed();
      },
      error: failed
    });
  }

  _showError(message) {
    if (this._disposed || !this._errorEl) return;
    this._errorEl.textContent = message;
    this._errorEl.hidden = false;
    if (this._errorTimer) clearTimeout(this._errorTimer);
    this._errorTimer = setTimeout(() => {
      if (!this._disposed && this._errorEl) {
        this._errorEl.hidden = true;
      }
    }, 4500);
  }

  async _init3D() {
    const fromApp = path => new URL('assets/js/' + path, document.baseURI).href;
    const THREE = await import(fromApp('three/three.module.js'));
    if (this._disposed) return;
    const { OrbitControls } = await import(fromApp('three/addons/modules/OrbitControls.js'));
    if (this._disposed) return;

    this._THREE = THREE;

    const renderer = new THREE.WebGLRenderer({
      canvas: this._canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'default'
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    this._renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = null;
    this._scene = scene;

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    camera.position.set(0.35, 0.35, 4.35);
    this._camera = camera;

    const controls = new OrbitControls(camera, this._canvas);
    controls.enableRotate = false;
    this._canvas.style.touchAction = 'pan-y';
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 2.6;
    controls.maxDistance = 6.5;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.84;
    controls.target.set(0, -0.05, 0);
    controls.update();
    this._controls = controls;

    this._onControlsChange = () => {
      this._dampingUntil = performance.now() + 900;
      this._startAnimLoop();
    };
    controls.addEventListener('change', this._onControlsChange);

    this._buildLighting(THREE, scene);
    this._buildLamp(THREE, scene);

    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._bindSceneGestures();

    this._resizeObserver = new ResizeObserver(() => this._handleResize());
    this._resizeObserver.observe(this._root);
    this._resizeObserver.observe(this._stage);

    this._currentBrightness = this._targetBrightness;
    this._currentRgb = [...this._targetRgb];
    this._applyLampVisuals();
    this._handleResize();
    this._renderFrame();
  }

  _bindSceneGestures() {
    const pressDelay = 450;
    const dragThreshold = 8;
    this._onPointerDown = ev => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      if (this._pointerDown) {
        this._endOrbit();
        return;
      }
      this._pointerDown = {
        id: ev.pointerId,
        x: ev.clientX,
        y: ev.clientY,
        lastX: ev.clientX,
        lastY: ev.clientY,
        moved: false,
        t: performance.now()
      };
      this._orbitTimer = setTimeout(() => {
        if (this._disposed || !this._pointerDown || this._pointerDown.moved) return;
        this._orbiting = true;
        this._canvas.classList.add('is-rotating');
        window.HomeGenieModule?.setScrollLocked?.(true);
      }, pressDelay);
    };

    this._onPointerMove = ev => {
      const down = this._pointerDown;
      if (!down || down.id !== ev.pointerId) return;
      if (this._orbiting) {
        const scale = 2 * Math.PI / Math.max(1, this._canvas.clientHeight);
        this._controls.rotateLeft((ev.clientX - down.lastX) * scale);
        this._controls.rotateUp((ev.clientY - down.lastY) * scale);
      } else if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > dragThreshold) {
        down.moved = true;
        clearTimeout(this._orbitTimer);
      }
      down.lastX = ev.clientX;
      down.lastY = ev.clientY;
    };

    this._onPointerUp = ev => {
      const down = this._pointerDown;
      if (!down || down.id !== ev.pointerId) return;
      const tap = !this._orbiting && !down.moved && performance.now() - down.t < pressDelay
        && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) <= dragThreshold;
      this._endOrbit();
      if (tap) this._handleCanvasTap(ev.clientX, ev.clientY);
    };

    this._onPointerCancel = ev => {
      if (this._pointerDown?.id === ev.pointerId) this._endOrbit();
    };
    this._onTouchMove = ev => {
      if (this._orbiting && ev.cancelable) ev.preventDefault();
    };
    this._canvas.addEventListener('pointerdown', this._onPointerDown);
    this._canvas.addEventListener('pointermove', this._onPointerMove);
    this._canvas.addEventListener('pointerup', this._onPointerUp);
    this._canvas.addEventListener('pointercancel', this._onPointerCancel);
    this._canvas.addEventListener('lostpointercapture', this._onPointerCancel);
    this._canvas.addEventListener('touchmove', this._onTouchMove, {passive: false});
  }

  _endOrbit() {
    clearTimeout(this._orbitTimer);
    this._orbitTimer = null;
    this._pointerDown = null;
    if (!this._orbiting) return;
    this._orbiting = false;
    this._canvas.classList.remove('is-rotating');
    window.HomeGenieModule?.setScrollLocked?.(false);
  }

  _buildLighting(THREE, scene) {
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(3.2, 4.2, 4.0);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rim.position.set(-3.4, 2.0, -3.2);
    scene.add(rim);

    const bulbLight = new THREE.PointLight(0xffcf75, 0, 8, 1.5);
    bulbLight.position.set(0, 0.24, 0);
    scene.add(bulbLight);
    this._bulbLight = bulbLight;
  }

  _buildLamp(THREE, scene) {
    const group = new THREE.Group();
    scene.add(group);
    this._lampGroup = group;
    this._hitTargets = [];

    const metalDark = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      metalness: 0.86,
      roughness: 0.28
    });
    const metalTrim = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.84,
      roughness: 0.2
    });
    const contactMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.45,
      roughness: 0.5
    });

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.31, 0.22, 36), metalTrim);
    collar.position.y = -0.74;
    group.add(collar);
    this._hitTargets.push(collar);

    const screwBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.34, 32), metalDark);
    screwBody.position.y = -1.01;
    group.add(screwBody);
    this._hitTargets.push(screwBody);

    for (let i = 0; i < 4; i++) {
      const r = 0.275 - i * 0.01;
      const thread = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 10, 32), metalTrim);
      thread.rotation.x = Math.PI / 2;
      thread.rotation.y = 0.06;
      thread.position.y = -0.9 - i * 0.072;
      group.add(thread);
    }

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 14), contactMat);
    tip.scale.set(1, 0.45, 1);
    tip.position.y = -1.2;
    group.add(tip);

    const statusRingMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: new THREE.Color(0xffcf75),
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.3
    });
    const statusRing = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.018, 12, 40), statusRingMat);
    statusRing.rotation.x = Math.PI / 2;
    statusRing.position.y = -0.64;
    group.add(statusRing);
    this._statusRingMat = statusRingMat;

    const stemMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, 0.46, 20), stemMat);
    stem.position.y = -0.4;
    group.add(stem);

    const wireMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.9,
      roughness: 0.25
    });
    [-1, 1].forEach(side => {
      const pts = [
        new THREE.Vector3(side * 0.035, -0.2, 0),
        new THREE.Vector3(side * 0.14, 0.04, 0),
        new THREE.Vector3(side * 0.18, 0.24, 0)
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.01, 8, false), wireMat);
      group.add(wire);
    });

    const filamentPts = [];
    const turns = 2.5;
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * Math.PI * 2 * turns;
      const y = -0.04 + Math.sin(t * Math.PI) * 0.62;
      const radius = 0.08 + Math.sin(t * Math.PI) * 0.15;
      filamentPts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    const filamentCurve = new THREE.CatmullRomCurve3(filamentPts);
    const filamentMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      emissive: new THREE.Color(0xffcf75),
      emissiveIntensity: 0,
      roughness: 0.32,
      metalness: 0.25
    });
    const filament = new THREE.Mesh(new THREE.TubeGeometry(filamentCurve, 84, 0.025, 10, false), filamentMat);
    group.add(filament);
    this._filamentMat = filamentMat;

    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffcf75),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 24), coreMat);
    core.position.y = 0.26;
    group.add(core);
    this._coreMat = coreMat;

    const profileControl = [
      new THREE.Vector2(0.35, -0.64),
      new THREE.Vector2(0.37, -0.50),
      new THREE.Vector2(0.49, -0.32),
      new THREE.Vector2(0.68, -0.08),
      new THREE.Vector2(0.81, 0.20),
      new THREE.Vector2(0.80, 0.48),
      new THREE.Vector2(0.66, 0.74),
      new THREE.Vector2(0.42, 0.94),
      new THREE.Vector2(0.18, 1.04),
      new THREE.Vector2(0.0, 1.07)
    ];
    const spline = new THREE.SplineCurve(profileControl);
    const lathePts = spline.getPoints(40);
    lathePts[lathePts.length - 1].x = 0;

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xffcf75),
      emissiveIntensity: 0,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.25,
      depthWrite: false
    });
    const glassBulb = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 48), glassMat);
    group.add(glassBulb);
    this._glassMat = glassMat;
    this._hitTargets.push(glassBulb);

    const glowTexture = this._createGlowTexture(THREE);
    this._glowTexture = glowTexture;
    const spriteMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color(0xffcf75),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const glowSprite = new THREE.Sprite(spriteMat);
    glowSprite.position.set(0, 0.24, 0);
    glowSprite.scale.set(3.0, 3.0, 1);
    group.add(glowSprite);
    this._glowSprite = glowSprite;
    this._glowSpriteMat = spriteMat;

    const discMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.7,
      roughness: 0.26,
      transparent: true,
      opacity: 0.42
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.84, 0.035, 48), discMat);
    disc.position.y = -1.36;
    scene.add(disc);
  }

  _createGlowTexture(THREE) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.65)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  _handleCanvasTap(clientX, clientY) {
    if (!this._light || !this._raycaster || !this._camera || !this._hitTargets) return;
    const rect = this._canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this._pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointerNdc, this._camera);
    const hits = this._raycaster.intersectObjects(this._hitTargets, false);
    if (hits.length > 0) this._toggleLight();
  }

  _handleResize() {
    if (this._disposed || !this._renderer || !this._camera) return;
    const rootRect = this._root.getBoundingClientRect();
    const isCompact = rootRect.height > 0 && rootRect.height < 225 && rootRect.width >= 210;
    this._root.classList.toggle('compact', isCompact);

    const rect = this._stage.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const aspect = w / h;

    this._camera.aspect = aspect;
    this._camera.fov = aspect < 0.85 ? 42 : 36;
    this._camera.updateProjectionMatrix();
    this._renderer.setSize(w, h, false);
    if (this._controls) this._controls.update();
    this._renderFrame();
  }

  _startAnimLoop() {
    if (this._disposed || !this._renderer) return;
    if (this._rafId !== null) return;
    this._rafId = requestAnimationFrame(() => this._tick());
  }

  _tick() {
    this._rafId = null;
    if (this._disposed || !this._renderer) return;

    let active = false;

    const db = this._targetBrightness - this._currentBrightness;
    if (Math.abs(db) > 0.002) {
      this._currentBrightness += db * 0.16;
      active = true;
    } else {
      this._currentBrightness = this._targetBrightness;
    }

    for (let i = 0; i < 3; i++) {
      const dc = this._targetRgb[i] - this._currentRgb[i];
      if (Math.abs(dc) > 0.002) {
        this._currentRgb[i] += dc * 0.16;
        active = true;
      } else {
        this._currentRgb[i] = this._targetRgb[i];
      }
    }

    if (this._tapPulse > 0.005) {
      this._tapPulse *= 0.82;
      const s = 1 + Math.sin(this._tapPulse * Math.PI) * 0.06;
      if (this._lampGroup) this._lampGroup.scale.set(s, s, s);
      active = true;
    } else if (this._tapPulse !== 0) {
      this._tapPulse = 0;
      if (this._lampGroup) this._lampGroup.scale.set(1, 1, 1);
    }

    if (this._controls && performance.now() < this._dampingUntil) {
      this._controls.update();
      active = true;
    }

    this._applyLampVisuals();
    this._renderFrame();

    if (active) {
      this._rafId = requestAnimationFrame(() => this._tick());
    }
  }

  _applyLampVisuals() {
    if (!this._THREE || !this._filamentMat) return;
    const b = Math.max(0, Math.min(1, this._currentBrightness));
    const [r, g, bl] = this._currentRgb;
    const tint = new this._THREE.Color(r, g, bl);
    const warmWhite = new this._THREE.Color(1, 1, 1);

    const filamentColor = new this._THREE.Color(0x64748b).lerp(tint.clone().lerp(warmWhite, 0.35), b);
    this._filamentMat.color.copy(filamentColor);
    this._filamentMat.emissive.copy(tint);
    this._filamentMat.emissiveIntensity = b * 3.4;

    this._statusRingMat.emissive.copy(tint);
    this._statusRingMat.emissiveIntensity = b * 1.4;

    this._glassMat.emissive.copy(tint);
    this._glassMat.emissiveIntensity = b * 0.28;
    this._glassMat.opacity = 0.22 + b * 0.12;

    this._coreMat.color.copy(tint).lerp(warmWhite, 0.25);
    this._coreMat.opacity = b * 0.42;

    this._glowSpriteMat.color.copy(tint);
    this._glowSpriteMat.opacity = b * 0.78;
    const spriteScale = 2.2 + b * 1.35;
    this._glowSprite.scale.set(spriteScale, spriteScale, 1);

    this._bulbLight.color.copy(tint);
    this._bulbLight.intensity = b * 4.2;
  }

  _renderFrame() {
    if (this._disposed || !this._renderer || !this._scene || !this._camera) return;
    this._renderer.render(this._scene, this._camera);
  }

  _parseHsb(raw) {
    if (raw == null || raw === '') return null;
    const parts = String(raw).split(',').map(s => Number(s.trim()));
    if (parts.length < 2 || parts.some(n => Number.isNaN(n))) return null;
    const h = Math.max(0, Math.min(1, parts[0]));
    const s = Math.max(0, Math.min(1, parts[1]));
    const v = parts.length >= 3 && !Number.isNaN(parts[2]) ? Math.max(0, Math.min(1, parts[2])) : 1;
    return { h, s, v };
  }

  _hsvToRgb(h, s, v) {
    const hh = ((h % 1) + 1) % 1;
    const i = Math.floor(hh * 6);
    const f = hh * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    switch (i % 6) {
      case 0: return [v, t, p];
      case 1: return [q, v, p];
      case 2: return [p, v, t];
      case 3: return [p, q, v];
      case 4: return [t, p, v];
      default: return [v, p, q];
    }
  }

  onDispose() {
    this._disposed = true;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._errorTimer) {
      clearTimeout(this._errorTimer);
      this._errorTimer = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this._canvas) {
      this._endOrbit();
      if (this._onPointerDown) {
        this._canvas.removeEventListener('pointerdown', this._onPointerDown);
        this._canvas.removeEventListener('pointermove', this._onPointerMove);
        this._canvas.removeEventListener('pointerup', this._onPointerUp);
        this._canvas.removeEventListener('pointercancel', this._onPointerCancel);
        this._canvas.removeEventListener('lostpointercapture', this._onPointerCancel);
        this._canvas.removeEventListener('touchmove', this._onTouchMove);
      }
    }
    if (this._controls) {
      if (this._onControlsChange) this._controls.removeEventListener('change', this._onControlsChange);
      this._controls.dispose();
      this._controls = null;
    }
    if (this._scene) {
      this._scene.traverse(obj => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(m => {
            if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
            if (typeof m.dispose === 'function') m.dispose();
          });
        }
      });
      this._scene = null;
    }
    if (this._glowTexture) {
      this._glowTexture.dispose();
      this._glowTexture = null;
    }
    if (this._renderer) {
      this._renderer.dispose();
      this._renderer = null;
    }
  }
}
