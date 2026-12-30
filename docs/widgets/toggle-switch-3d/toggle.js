class ToggleSwitch3DController extends ControllerInstance {
  settings = {
    defaultSize: 'medium',
    sizeOptions: ['small', 'medium', 'large'],
    boundModules: {
      light: {
        label: 'Light', labelKey: 'light',
        typeFilter: 'Light,Dimmer,Color,Switch',
        defaultModule: 'HomeGenie.Local.Trial:light1'
      }
    }
  };

  labels = {
    "light": "Light",
    "on": "On",
    "off": "Off",
    "toggle_hint": "{name}, {state}. Press to toggle.",
    "start_failed": "Unable to start the 3D view",
    "control_failed": "Could not control the light",
    "command_failed": "Command failed"
  };

  onCreate() {
    this._disposed = false;
    this._canvas = this.field('canvas').get();
    this._elTitle = this.field('title').get();
    this._elError = this.field('errorBox').get();

    this.isOn = false;
    this.confirmedOn = false;
    this.isPreview = false;
    this._errorTimer = null;

    this._angleOn = -0.52;
    this._angleOff = 0.52;
    this._leverAngle = this._angleOff;
    this._leverVel = 0;
    this._targetAngle = this._angleOff;
    this._glowMix = 0;
    this._targetGlow = 0;

    this._rafId = null;
    this._lastTime = 0;
    this._dampingFrames = 0;
    this._isInteracting = false;

    this._activePointerId = null;
    this._downX = 0;
    this._downY = 0;
    this._downTime = 0;
    this._movedTooFar = false;
    this._hitLeverOnDown = false;
    this._tapThresholdPx = 8;
    this._pressDelay = 450;
    this._pressTimer = null;
    this._rotating = false;

    this._THREE = null;
    this._renderer = null;
    this._scene = null;
    this._camera = null;
    this._controls = null;
    this._raycaster = null;
    this._pointerNdc = null;
    this._leverPivot = null;
    this._interactiveMeshes = [];
    this._ledMat = null;
    this._ledLight = null;
    this._haloMat = null;
    this._onMarkMat = null;
    this._offMarkMat = null;
    this._envRT = null;
    this._textures = [];
    this._resizeObserver = null;

    for (const [key, fallback] of Object.entries(this.labels)) {
      this.translate?.(key, {scope: 'widget', fallback})?.subscribe(value => {
        if (this._disposed || !value) return;
        this.labels[key] = value;
        if (key === 'light' && this.light && !this.light.name && !this.light.address) this._elTitle.textContent = value;
        this._updateUi();
      });
    }
    this._bindLightModule();
    this._bindDomEvents();
    this._updateUi();

    this._init3D().catch(err => {
      if (this._disposed) return;
      const msg = err && err.message ? err.message : String(err);
      this._showError(this.labels.start_failed + ': ' + msg, false);
      throw err;
    });
  }

  _bindLightModule() {
    const module = this.getBoundModule('light');
    this.light = module;
    this.isPreview = !module;

    if (module) {
      this._elTitle.textContent = module.name || module.address || this.labels.light;

      this._levelField = module.field('Status.Level');
      this._applyLevelField(this._levelField, true);
      this.subscribe(this._levelField, field => this._applyLevelField(field, false));
    } else {
      this.translate?.('not_configured', {scope: 'widget', fallback: 'Not configured'})?.subscribe(label => {
        if (this._disposed || this.light) return;
        this._elTitle.textContent = label;
        this._updateUi();
      });
      this.isOn = false;
      this.confirmedOn = false;
      this._setSwitchState(false, true);
    }
  }

  _applyLevelField(field, immediate) {
    const raw = field ? field.value : undefined;
    const hasValue = raw !== undefined && raw !== null && raw !== '';
    const nextOn = hasValue ? Number(field.decimalValue) > 0 : false;
    this.confirmedOn = nextOn;
    this.isOn = nextOn;
    this._setSwitchState(nextOn, immediate);
    this._updateUi();
  }

  _setSwitchState(isOn, immediate) {
    this._targetAngle = isOn ? this._angleOn : this._angleOff;
    this._targetGlow = isOn ? 1 : 0;
    if (immediate) {
      this._leverAngle = this._targetAngle;
      this._leverVel = 0;
      this._glowMix = this._targetGlow;
      this._syncVisualState();
    }
    this._requestRender();
  }

  _updateUi() {
    if (!this._canvas) return;
    const on = Boolean(this.isOn);
    this._canvas.setAttribute('aria-checked', String(on));
    const labelName = this._elTitle.textContent || this.labels.light;
    const stateText = on ? this.labels.on : this.labels.off;
    this._canvas.setAttribute('aria-label', this.labels.toggle_hint.replace(/\{(name|state)\}/g, (_, key) => key === 'name' ? labelName : stateText));
  }

  _toggleSwitch() {
    const nextOn = !this.isOn;
    this.isOn = nextOn;
    this._setSwitchState(nextOn, false);
    this._updateUi();

    if (this.isPreview || !this.light) {
      return;
    }

    const command = nextOn ? 'Control.On' : 'Control.Off';
    this.light.control(command).subscribe({
      next: () => {},
      error: err => this.showCommandError(err)
    });
  }

  showCommandError(err) {
    if (this._disposed) return;
    this.isOn = this.confirmedOn;
    this._setSwitchState(this.confirmedOn, false);
    this._updateUi();
    const detail = err && err.message ? err.message : this.labels.command_failed;
    this._showError(this.labels.control_failed + ': ' + detail, true);
  }

  _showError(message, autoHide) {
    if (!this._elError) return;
    if (this._errorTimer) {
      clearTimeout(this._errorTimer);
      this._errorTimer = null;
    }
    this._elError.textContent = message;
    this._elError.hidden = false;
    if (autoHide) {
      this._errorTimer = setTimeout(() => {
        if (!this._disposed && this._elError) {
          this._elError.hidden = true;
        }
      }, 4000);
    }
  }

  _endPointerGesture() {
    clearTimeout(this._pressTimer);
    this._pressTimer = null;
    this._activePointerId = null;
    this._hitLeverOnDown = false;
    this._movedTooFar = false;
    if (this._rotating) {
      this._rotating = false;
      this._canvas.classList.remove('is-rotating');
      window.HomeGenieModule?.setScrollLocked?.(false);
    }
  }

  _bindDomEvents() {
    this._onPointerDown = e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this._activePointerId !== null) {
        this._endPointerGesture();
        return;
      }
      this._activePointerId = e.pointerId;
      this._downX = this._lastPointerX = e.clientX;
      this._downY = this._lastPointerY = e.clientY;
      this._downTime = performance.now();
      this._hitLeverOnDown = this._isPointerOverLever(e);
      this._pressTimer = setTimeout(() => {
        if (this._activePointerId !== e.pointerId || this._movedTooFar || !this._controls) return;
        this._rotating = true;
        this._canvas.classList.add('is-rotating');
        window.HomeGenieModule?.setScrollLocked?.(true);
      }, this._pressDelay);
    };

    this._onPointerMove = e => {
      if (this._activePointerId === e.pointerId) {
        if (this._rotating) {
          const scale = 2 * Math.PI / Math.max(1, this._canvas.clientHeight);
          this._controls.rotateLeft((e.clientX - this._lastPointerX) * scale);
          this._controls.rotateUp((e.clientY - this._lastPointerY) * scale);
          this._dampingFrames = 45;
          this._requestRender();
        } else if (Math.hypot(e.clientX - this._downX, e.clientY - this._downY) > this._tapThresholdPx) {
          clearTimeout(this._pressTimer);
          this._movedTooFar = true;
        }
        this._lastPointerX = e.clientX;
        this._lastPointerY = e.clientY;
      } else if (e.pointerType === 'mouse' && this._activePointerId === null) {
        this._canvas.classList.toggle('over-lever', this._isPointerOverLever(e));
      }
    };

    this._onPointerUp = e => {
      if (this._activePointerId !== e.pointerId) return;
      const distance = Math.hypot(e.clientX - this._downX, e.clientY - this._downY);
      const tap = !this._rotating && !this._movedTooFar && distance <= this._tapThresholdPx
        && performance.now() - this._downTime < this._pressDelay && this._hitLeverOnDown && this._isPointerOverLever(e);
      this._endPointerGesture();
      if (tap) this._toggleSwitch();
    };

    this._onPointerCancel = e => {
      if (this._activePointerId === e.pointerId) this._endPointerGesture();
    };

    this._onTouchMove = e => {
      if (this._rotating && e.cancelable) e.preventDefault();
    };

    this._onPointerLeave = () => {
      this._canvas.classList.remove('over-lever');
    };

    this._onKeyDown = e => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this._toggleSwitch();
      }
    };

    this._canvas.addEventListener('pointerdown', this._onPointerDown);
    this._canvas.addEventListener('pointermove', this._onPointerMove);
    this._canvas.addEventListener('pointerup', this._onPointerUp);
    this._canvas.addEventListener('pointercancel', this._onPointerCancel);
    this._canvas.addEventListener('lostpointercapture', this._onPointerCancel);
    this._canvas.addEventListener('touchmove', this._onTouchMove, { passive: false });
    this._canvas.addEventListener('pointerleave', this._onPointerLeave);
    this._canvas.addEventListener('keydown', this._onKeyDown);
  }

  _isPointerOverLever(e) {
    if (!this._raycaster || !this._camera || !this._interactiveMeshes.length) return false;
    const rect = this._canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this._pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointerNdc, this._camera);
    const hits = this._raycaster.intersectObjects(this._interactiveMeshes, false);
    return hits.length > 0;
  }

  async _init3D() {
    const fromApp = path => new URL('assets/js/' + path, document.baseURI).href;
    const [THREE, orbitMod] = await Promise.all([
      import(fromApp('three/three.module.js')),
      import(fromApp('three/addons/modules/OrbitControls.js'))
    ]);
    if (this._disposed) return;

    const { OrbitControls } = orbitMod;
    this._THREE = THREE;
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();

    const renderer = new THREE.WebGLRenderer({
      canvas: this._canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    if (!renderer.getContext()) {
      throw new Error('Contesto WebGL non disponibile');
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if (THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    this._renderer = renderer;

    const scene = new THREE.Scene();
    this._scene = scene;

    this._buildStudioEnv(THREE, renderer, scene);

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    this._camera = camera;

    const controls = new OrbitControls(camera, this._canvas);
    controls.enableRotate = false;
    this._canvas.style.touchAction = 'pan-y';
    controls.enableDamping = true;
    controls.dampingFactor = 0.085;
    controls.enablePan = false;
    // Keep touch zoom while letting the dashboard handle the wheel.
    if (controls._onMouseWheel) this._canvas.removeEventListener('wheel', controls._onMouseWheel);
    else controls.enableZoom = false;
    controls.minDistance = 3.4;
    controls.maxDistance = 13.0;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI - 0.35;
    controls.target.set(0, 0, 0.09);
    this._controls = controls;

    controls.addEventListener('start', () => {
      this._orbitAdjusted = true;
      this._isInteracting = true;
      this._requestRender();
    });
    controls.addEventListener('change', () => this._requestRender());
    controls.addEventListener('end', () => {
      this._isInteracting = false;
      this._dampingFrames = 45;
      this._requestRender();
    });

    this._buildLighting(THREE, scene);
    this._buildSwitchAssembly(THREE, scene);

    this._applySize(true);
    this._syncVisualState();
    controls.update();
    renderer.render(scene, camera);

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => {
        if (!this._disposed) {
          this._applySize(false);
        }
      });
      this._resizeObserver.observe(this._canvas);
    }
  }

  _buildStudioEnv(THREE, renderer, scene) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x141923);

    const panels = [
      { pos: [0, 7, 5], rot: [Math.PI / 3, 0, 0], size: [12, 6], color: 0xffffff },
      { pos: [-7, 2, 4], rot: [0, Math.PI / 2.6, 0], size: [8, 10], color: 0xcbe2ff },
      { pos: [7, -1, 4], rot: [0, -Math.PI / 2.6, 0], size: [8, 10], color: 0xffe6c2 },
      { pos: [0, -6, 2], rot: [-Math.PI / 2.2, 0, 0], size: [12, 8], color: 0x263144 },
      { pos: [0, 2, -8], rot: [0, 0, 0], size: [14, 10], color: 0x3b4861 }
    ];

    const disposables = [];
    for (const p of panels) {
      const geo = new THREE.PlaneGeometry(p.size[0], p.size[1]);
      const mat = new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
      mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
      envScene.add(mesh);
      disposables.push(geo, mat);
    }

    const envRT = pmrem.fromScene(envScene, 0.035);
    scene.environment = envRT.texture;
    this._envRT = envRT;

    pmrem.dispose();
    for (const item of disposables) item.dispose();
  }

  _buildLighting(THREE, scene) {
    const hemi = new THREE.HemisphereLight(0xdbe8ff, 0x1a1f2b, 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e6, 1.85);
    key.position.set(3.5, 5.2, 6.0);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x7fb4ff, 0.95);
    rim.position.set(-5.0, 2.0, -3.5);
    scene.add(rim);

    const ledLight = new THREE.PointLight(0xffbe55, 0, 5.5, 2);
    ledLight.position.set(0, 1.08, 0.62);
    scene.add(ledLight);
    this._ledLight = ledLight;
  }

  _createBrushedMetalTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const v = 202 + Math.floor(Math.sin(y * 1.7) * 8 + (Math.random() - 0.5) * 38);
      ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      ctx.fillRect(0, y, 256, 1);
    }
    const sheen = ctx.createLinearGradient(0, 0, 256, 150);
    sheen.addColorStop(0, '#0007');
    sheen.addColorStop(0.32, '#fff6');
    sheen.addColorStop(0.62, '#0006');
    sheen.addColorStop(0.88, '#fff4');
    sheen.addColorStop(1, '#0004');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / 3.168, 1 / 3.96);
    tex.offset.set(0.5, 0.5);
    this._textures.push(tex);
    return tex;
  }

  _createGlowTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 226, 145, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 184, 66, 0.45)');
    grad.addColorStop(1, 'rgba(255, 160, 40, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    this._textures.push(tex);
    return tex;
  }

  _buildSwitchAssembly(THREE, scene) {
    const root = new THREE.Group();
    scene.add(root);

    const brushedTex = this._createBrushedMetalTexture(THREE);
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xfffcf7,
      metalness: 0.19,
      roughness: 0.46,
      map: brushedTex,
      bumpMap: brushedTex,
      bumpScale: 0.008,
      roughnessMap: brushedTex
    });

    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe6ecf5,
      metalness: 0.95,
      roughness: 0.14
    });

    const satinSteelMat = new THREE.MeshStandardMaterial({
      color: 0xc1cad6,
      metalness: 0.32,
      roughness: 0.28
    });

    const darkRecessMat = new THREE.MeshStandardMaterial({
      color: 0x101319,
      metalness: 0.25,
      roughness: 0.8
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a44c,
      metalness: 0.9,
      roughness: 0.26
    });

    // Rounded beveled front wall plate
    const w = 3.058;
    const h = 3.85;
    const r = 0.26;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

    const plateGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.055,
      bevelSegments: 5,
      curveSegments: 16
    });
    plateGeo.translate(0, 0, -0.09);
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    root.add(plateMesh);

    // Rear switch housing & brass terminals for 360-degree side/rear inspection
    const housingGeo = new THREE.BoxGeometry(2.05, 3.1, 0.52);
    const housingMesh = new THREE.Mesh(housingGeo, darkRecessMat);
    housingMesh.position.set(0, 0, -0.38);
    root.add(housingMesh);

    const termGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.22, 16);
    termGeo.rotateX(Math.PI / 2);
    for (const ty of [0.65, -0.65]) {
      const term = new THREE.Mesh(termGeo, brassMat);
      term.position.set(0, ty, -0.72);
      root.add(term);
    }

    // Four corner slotted screws
    const screwHeadMat = new THREE.MeshStandardMaterial({
      color: 0xfffbf5, metalness: 0.29, roughness: 0.4, vertexColors: true
    });
    const screwSlotMat = new THREE.MeshStandardMaterial({
      color: 0x716c64, metalness: 0.2, roughness: 0.65
    });
    const screwHeadGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.06, 22);
    screwHeadGeo.rotateX(Math.PI / 2);
    // A satin highlight across each screw head, independent of the steel hardware.
    const positions = screwHeadGeo.getAttribute('position');
    const shades = [];
    for (let i = 0; i < positions.count; i++) {
      const shade = 0.73 + (positions.getY(i) - positions.getX(i)) * 1.6;
      shades.push(shade, shade, shade);
    }
    screwHeadGeo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
    const slotGeo = new THREE.BoxGeometry(0.17, 0.026, 0.035);
    const screwCoords = [
      [-1.26, 1.64, 0.22],
      [1.26, 1.64, -0.35],
      [-1.26, -1.64, -0.18],
      [1.26, -1.64, 0.42]
    ];
    for (const [sx, sy, angle] of screwCoords) {
      const sGroup = new THREE.Group();
      sGroup.position.set(sx, sy, 0.145);
      sGroup.rotation.z = angle;
      sGroup.add(new THREE.Mesh(screwHeadGeo, screwHeadMat));
      const slot = new THREE.Mesh(slotGeo, screwSlotMat);
      slot.position.z = 0.022;
      sGroup.add(slot);
      root.add(sGroup);
    }

    // Status LED jewel above toggle
    const ledY = 1.08;
    const bezelGeo = new THREE.TorusGeometry(0.185, 0.045, 16, 36);
    const bezel = new THREE.Mesh(bezelGeo, satinSteelMat);
    bezel.position.set(0, ledY, 0.155);
    root.add(bezel);

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x2a313e,
      emissive: 0xffb845,
      emissiveIntensity: 0.05,
      roughness: 0.16,
      metalness: 0.1
    });
    this._ledMat = ledMat;
    const ledDomeGeo = new THREE.SphereGeometry(0.155, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
    ledDomeGeo.rotateX(Math.PI / 2);
    const ledDome = new THREE.Mesh(ledDomeGeo, ledMat);
    ledDome.position.set(0, ledY, 0.14);
    root.add(ledDome);

    const haloMat = new THREE.MeshBasicMaterial({
      map: this._createGlowTexture(THREE),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this._haloMat = haloMat;
    const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), haloMat);
    haloMesh.position.set(0, ledY, 0.29);
    root.add(haloMesh);

    // Minimalist I / O indicators
    this._onMarkMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0xffc857,
      emissiveIntensity: 0,
      roughness: 0.3,
      metalness: 0.6
    });
    const onMark = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.024), this._onMarkMat);
    onMark.position.set(0, 0.62, 0.152);
    root.add(onMark);

    this._offMarkMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x64748b,
      emissiveIntensity: 0.15,
      roughness: 0.35,
      metalness: 0.6
    });
    const offMark = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.024, 12, 28), this._offMarkMat);
    offMark.position.set(0, -1.24, 0.154);
    root.add(offMark);

    // Toggle collar, washer & hex mounting nut
    const toggleY = -0.2;
    const washerGeo = new THREE.CylinderGeometry(0.54, 0.59, 0.06, 40);
    washerGeo.rotateX(Math.PI / 2);
    const washer = new THREE.Mesh(washerGeo, satinSteelMat);
    washer.position.set(0, toggleY, 0.16);
    root.add(washer);

    const hexNutGeo = new THREE.CylinderGeometry(0.41, 0.42, 0.15, 6);
    hexNutGeo.rotateX(Math.PI / 2);
    const hexNut = new THREE.Mesh(hexNutGeo, chromeMat);
    hexNut.position.set(0, toggleY, 0.245);
    root.add(hexNut);

    const bushingGeo = new THREE.CylinderGeometry(0.275, 0.29, 0.22, 32);
    bushingGeo.rotateX(Math.PI / 2);
    const bushing = new THREE.Mesh(bushingGeo, satinSteelMat);
    bushing.position.set(0, toggleY, 0.34);
    root.add(bushing);

    const socketGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.06, 28);
    socketGeo.rotateX(Math.PI / 2);
    const socket = new THREE.Mesh(socketGeo, darkRecessMat);
    socket.position.set(0, toggleY, 0.435);
    root.add(socket);

    // Pivot group for the 3D bat-handle toggle lever
    const leverPivot = new THREE.Group();
    leverPivot.position.set(0, toggleY, 0.34);
    root.add(leverPivot);
    this._leverPivot = leverPivot;

    // Bat-handle profile revolved via LatheGeometry along +Y, then rotated to +Z
    const lathePoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.145, 0.03),
      new THREE.Vector2(0.115, 0.15),
      new THREE.Vector2(0.105, 0.30),
      new THREE.Vector2(0.132, 0.56),
      new THREE.Vector2(0.188, 0.86),
      new THREE.Vector2(0.218, 1.04),
      new THREE.Vector2(0.195, 1.15),
      new THREE.Vector2(0.12, 1.22),
      new THREE.Vector2(0.0, 1.245)
    ];
    const leverGeo = new THREE.LatheGeometry(lathePoints, 36);
    leverGeo.rotateX(Math.PI / 2);
    const leverMesh = new THREE.Mesh(leverGeo, chromeMat);
    leverPivot.add(leverMesh);

    // Subtle recessed accent ring near the bat tip
    const ringGeo = new THREE.TorusGeometry(0.198, 0.014, 12, 32);
    const ringMesh = new THREE.Mesh(ringGeo, brassMat);
    ringMesh.position.set(0, 0, 0.92);
    leverPivot.add(ringMesh);

    // Generous invisible hit collider around the lever for comfortable touch tapping
    const hitGeo = new THREE.CylinderGeometry(0.42, 0.32, 1.48, 12);
    hitGeo.rotateX(Math.PI / 2);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false
    });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, 0, 0.64);
    leverPivot.add(hitMesh);

    this._interactiveMeshes = [hitMesh, leverMesh];
  }

  _computeHeroDistance(aspect) {
    const vFov = (this._camera.fov * Math.PI) / 180;
    const tanHalfV = Math.tan(vFov / 2);
    // Match the dial plate: 68% of the stage width, at most 84% of its height.
    const height = 3.96;
    return height / (2 * tanHalfV * Math.min(0.84, aspect * 0.85));
  }

  _applySize(initializeCamera) {
    if (!this._renderer || !this._camera || !this._canvas) return;
    const rect = this._canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || 312));
    const h = Math.max(1, Math.round(rect.height || 316));
    const aspect = w / h;

    this._renderer.setSize(w, h, false);
    this._camera.aspect = aspect;
    this._camera.updateProjectionMatrix();

    if (initializeCamera || !this._orbitAdjusted) {
      this._camera.position.copy(this._controls.target);
      this._camera.position.z += this._computeHeroDistance(aspect);
      this._controls.update();
    }
    this._requestRender();
  }

  _syncVisualState() {
    if (this._leverPivot) {
      this._leverPivot.rotation.x = this._leverAngle;
    }
    const g = Math.max(0, Math.min(1, this._glowMix));
    if (this._ledMat) {
      this._ledMat.color.setRGB(0.16 + g * 0.84, 0.19 + g * 0.65, 0.24 + g * 0.18);
      this._ledMat.emissiveIntensity = 0.04 + g * 1.45;
    }
    if (this._ledLight) {
      this._ledLight.intensity = g * 0.05;
    }
    if (this._haloMat) {
      this._haloMat.opacity = g * 0.36;
    }
    if (this._onMarkMat) {
      this._onMarkMat.emissiveIntensity = g * 1.4;
    }
    if (this._offMarkMat) {
      this._offMarkMat.emissiveIntensity = (1 - g) * 0.35;
    }
  }

  _requestRender() {
    if (this._disposed || !this._renderer || this._rafId !== null) return;
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame(now => this._tick(now));
  }

  _tick(now) {
    this._rafId = null;
    if (this._disposed || !this._renderer || !this._scene || !this._camera) return;

    const dt = Math.min(0.032, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;
    let needsMore = false;

    // Spring physics for tactile lever snap
    const angleDiff = this._targetAngle - this._leverAngle;
    if (Math.abs(angleDiff) > 0.0008 || Math.abs(this._leverVel) > 0.002) {
      const acc = angleDiff * 260 - this._leverVel * 21;
      this._leverVel += acc * dt;
      this._leverAngle += this._leverVel * dt;
      needsMore = true;
    } else {
      this._leverAngle = this._targetAngle;
      this._leverVel = 0;
    }

    // Smooth LED glow transition
    const glowDiff = this._targetGlow - this._glowMix;
    if (Math.abs(glowDiff) > 0.002) {
      this._glowMix += glowDiff * Math.min(1, dt * 11);
      needsMore = true;
    } else {
      this._glowMix = this._targetGlow;
    }

    if (this._controls) {
      this._controls.update();
      if (this._isInteracting) {
        needsMore = true;
      } else if (this._dampingFrames > 0) {
        this._dampingFrames -= 1;
        needsMore = true;
      }
    }

    this._syncVisualState();
    this._renderer.render(this._scene, this._camera);

    if (needsMore && !this._disposed && this._rafId === null) {
      this._rafId = requestAnimationFrame(nextNow => this._tick(nextNow));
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
      this._endPointerGesture();
      this._canvas.removeEventListener('pointerdown', this._onPointerDown);
      this._canvas.removeEventListener('pointermove', this._onPointerMove);
      this._canvas.removeEventListener('pointerup', this._onPointerUp);
      this._canvas.removeEventListener('pointercancel', this._onPointerCancel);
      this._canvas.removeEventListener('lostpointercapture', this._onPointerCancel);
      this._canvas.removeEventListener('touchmove', this._onTouchMove);
      this._canvas.removeEventListener('pointerleave', this._onPointerLeave);
      this._canvas.removeEventListener('keydown', this._onKeyDown);
    }
    if (this._controls) {
      this._controls.dispose();
      this._controls = null;
    }
    if (this._scene) {
      this._scene.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach(m => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      this._scene = null;
    }
    for (const tex of this._textures) {
      tex.dispose();
    }
    this._textures = [];
    if (this._envRT) {
      this._envRT.dispose();
      this._envRT = null;
    }
    if (this._renderer) {
      this._renderer.dispose();
      this._renderer = null;
    }
    this._interactiveMeshes = [];
  }
}
