class RockerSwitch3DController extends ControllerInstance {
  settings = {
    defaultSize: 'medium',
    sizeOptions: ['small', 'medium', 'big'],
    boundModules: {
      light: {
        label: 'Light',
        typeFilter: 'Light,Dimmer,Color,Switch',
        defaultModule: 'HomeGenie.Local.Trial:light1'
      }
    }
  };

  onCreate() {
    this._disposed = false;
    this._elRoot = this.field('root').get();
    this._canvas = this.field('canvas').get();
    this._elTitle = this.field('title').get();
    this._elBadge = this.field('modeBadge').get();
    this._elStatusPill = this.field('statusPill').get();
    this._elStatusText = this.field('statusText').get();
    this._elResetBtn = this.field('resetView').get();
    this._elError = this.field('errorBox').get();

    this.isOn = false;
    this.confirmedOn = false;
    this.hasReading = false;
    this.isPreview = false;
    this._errorTimer = null;

    // Rocker tilt angles around horizontal X axis (top pressed in = ON, bottom pressed in = OFF)
    this._angleOn = -0.165;
    this._angleOff = 0.165;
    this._rockerAngle = this._angleOff;
    this._rockerVel = 0;
    this._targetAngle = this._angleOff;
    this._glowMix = 0;
    this._targetGlow = 0;

    this._rafId = null;
    this._lastTime = 0;
    this._dampingFrames = 0;
    this._isInteracting = false;
    this._resetAnim = null;

    this._activePointerId = null;
    this._downX = 0;
    this._downY = 0;
    this._downTime = 0;
    this._movedTooFar = false;
    this._hitRockerOnDown = false;
    this._tapThresholdPx = 8;

    this._THREE = null;
    this._renderer = null;
    this._scene = null;
    this._camera = null;
    this._controls = null;
    this._raycaster = null;
    this._pointerNdc = null;
    this._rockerPivot = null;
    this._interactiveMeshes = [];
    this._ledMat = null;
    this._ledLight = null;
    this._haloMat = null;
    this._onMarkMat = null;
    this._offMarkMat = null;
    this._envRT = null;
    this._textures = [];
    this._resizeObserver = null;
    this._defaultCamDir = null;
    this._defaultTarget = null;

    this._bindLightModule();
    this._bindDomEvents();
    this._updateUi();

    this._init3D().catch(err => {
      if (this._disposed) return;
      const msg = err && err.message ? err.message : String(err);
      this._showError('Unable to start the 3D view: ' + msg, false);
      throw err;
    });
  }

  _bindLightModule() {
    const module = this.getBoundModule('light');
    this.light = module;
    this.isPreview = !module;

    if (module) {
      this._elTitle.textContent = module.name || module.address || 'Light';
      if (module.isOnline === false) {
        this._elBadge.textContent = 'Offline';
        this._elBadge.hidden = false;
        this._elBadge.classList.add('is-offline');
      } else {
        this._elBadge.hidden = true;
        this._elBadge.classList.remove('is-offline');
      }

      this._levelField = module.field('Status.Level');
      this._applyLevelField(this._levelField, true);
      this.subscribe(this._levelField, field => this._applyLevelField(field, false));
    } else {
      this._elTitle.textContent = '3D Rocker Switch';
      this._elBadge.textContent = 'Preview';
      this._elBadge.hidden = false;
      this._elBadge.classList.remove('is-offline');
      if (typeof this.canShowSettings === 'function' && this.canShowSettings()) {
        this._elBadge.classList.add('is-clickable');
        this._elBadge.title = 'Choose a light or switch in settings';
      }
      this.hasReading = true;
      this.isOn = false;
      this.confirmedOn = false;
      this._setSwitchState(false, true);
    }
  }

  _applyLevelField(field, immediate) {
    const raw = field ? field.value : undefined;
    const hasValue = raw !== undefined && raw !== null && raw !== '';
    this.hasReading = hasValue;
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
      this._rockerAngle = this._targetAngle;
      this._rockerVel = 0;
      this._glowMix = this._targetGlow;
      this._syncVisualState();
    }
    this._requestRender();
  }

  _updateUi() {
    if (!this._elRoot) return;
    const on = Boolean(this.isOn);
    this._elRoot.classList.toggle('is-on', on);
    this._canvas.setAttribute('aria-checked', String(on));
    if (!this.hasReading && !this.isPreview) {
      this._elStatusText.textContent = '--';
    } else {
      this._elStatusText.textContent = on ? 'ON' : 'OFF';
    }
    const labelName = this._elTitle.textContent || 'Light';
    const stateText = on ? 'on' : 'off';
    this._canvas.setAttribute('aria-label', labelName + ', ' + stateText + '. Press to toggle.');
  }

  _toggleSwitch() {
    const nextOn = !this.isOn;
    this.isOn = nextOn;
    this.hasReading = true;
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
    const detail = err && err.message ? err.message : 'Command failed';
    this._showError('Could not control the light: ' + detail, true);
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

  _bindDomEvents() {
    this._onPointerDown = e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this._activePointerId !== null && this._activePointerId !== e.pointerId) {
        this._activePointerId = null;
        this._movedTooFar = true;
        return;
      }
      this._resetAnim = null;
      this._activePointerId = e.pointerId;
      this._downX = e.clientX;
      this._downY = e.clientY;
      this._downTime = performance.now();
      this._movedTooFar = false;
      this._hitRockerOnDown = this._isPointerOverRocker(e);
    };

    this._onPointerMove = e => {
      if (this._activePointerId === e.pointerId) {
        const dist = Math.hypot(e.clientX - this._downX, e.clientY - this._downY);
        if (dist > this._tapThresholdPx) {
          this._movedTooFar = true;
        }
      } else if (e.pointerType === 'mouse' && this._activePointerId === null) {
        const over = this._isPointerOverRocker(e);
        this._canvas.classList.toggle('over-rocker', over);
      }
    };

    this._onPointerUp = e => {
      if (this._activePointerId !== e.pointerId) return;
      const dist = Math.hypot(e.clientX - this._downX, e.clientY - this._downY);
      const dt = performance.now() - this._downTime;
      const wasHit = this._hitRockerOnDown;
      const moved = this._movedTooFar || dist > this._tapThresholdPx;
      this._activePointerId = null;
      this._hitRockerOnDown = false;
      this._movedTooFar = false;

      if (!moved && dt < 650 && wasHit && this._isPointerOverRocker(e)) {
        this._toggleSwitch();
      }
    };

    this._onPointerCancel = () => {
      this._activePointerId = null;
      this._hitRockerOnDown = false;
      this._movedTooFar = true;
    };

    this._onPointerLeave = () => {
      this._canvas.classList.remove('over-rocker');
    };

    this._onKeyDown = e => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this._toggleSwitch();
      }
    };

    this._onResetClick = () => {
      this._startCameraReset();
    };

    this._onBadgeClick = () => {
      if (this.isPreview && typeof this.canShowSettings === 'function' && this.canShowSettings() && typeof this.showSettings === 'function') {
        this.showSettings();
      }
    };

    this._canvas.addEventListener('pointerdown', this._onPointerDown);
    this._canvas.addEventListener('pointermove', this._onPointerMove);
    this._canvas.addEventListener('pointerup', this._onPointerUp);
    this._canvas.addEventListener('pointercancel', this._onPointerCancel);
    this._canvas.addEventListener('pointerleave', this._onPointerLeave);
    this._canvas.addEventListener('keydown', this._onKeyDown);
    this._elResetBtn.addEventListener('click', this._onResetClick);
    this._elBadge.addEventListener('click', this._onBadgeClick);
  }

  _isPointerOverRocker(e) {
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
      throw new Error('WebGL context unavailable');
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if (THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this._renderer = renderer;

    const scene = new THREE.Scene();
    this._scene = scene;

    this._buildStudioEnv(THREE, renderer, scene);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
    this._camera = camera;
    this._defaultTarget = new THREE.Vector3(0, -0.02, 0.08);
    this._defaultCamDir = new THREE.Vector3(0.38, 0.2, 0.903).normalize();

    const controls = new OrbitControls(camera, this._canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.085;
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 3.6;
    controls.maxDistance = 13.5;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI - 0.35;
    controls.target.copy(this._defaultTarget);
    this._controls = controls;

    controls.addEventListener('start', () => {
      this._isInteracting = true;
      this._resetAnim = null;
      this._requestRender();
    });
    controls.addEventListener('change', () => {
      if (this._activePointerId !== null) {
        const dist = Math.hypot(
          (this._lastOrbitAzimuth ?? controls.getAzimuthalAngle()) - controls.getAzimuthalAngle(),
          (this._lastOrbitPolar ?? controls.getPolarAngle()) - controls.getPolarAngle()
        );
        if (dist > 0.012) {
          this._movedTooFar = true;
        }
      }
      this._lastOrbitAzimuth = controls.getAzimuthalAngle();
      this._lastOrbitPolar = controls.getPolarAngle();
      this._requestRender();
    });
    controls.addEventListener('end', () => {
      this._isInteracting = false;
      this._dampingFrames = 45;
      this._requestRender();
    });

    this._buildLighting(THREE, scene);
    this._buildRockerSwitchAssembly(THREE, scene);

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
      this._resizeObserver.observe(this._elRoot);
    }
  }

  _buildStudioEnv(THREE, renderer, scene) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x161c26);

    const panels = [
      { pos: [0, 7, 5], rot: [Math.PI / 3, 0, 0], size: [12, 6], color: 0xffffff },
      { pos: [-7, 2.5, 4], rot: [0, Math.PI / 2.6, 0], size: [8, 10], color: 0xdbeafe },
      { pos: [7, -1, 4], rot: [0, -Math.PI / 2.6, 0], size: [8, 10], color: 0xffedd5 },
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

    const envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    this._envRT = envRT;

    pmrem.dispose();
    for (const item of disposables) item.dispose();
  }

  _buildLighting(THREE, scene) {
    const hemi = new THREE.HemisphereLight(0xeef5ff, 0x1e2430, 0.72);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ec, 1.55);
    key.position.set(3.2, 5.4, 5.8);
    key.castShadow = true;
    key.shadow.mapSize.width = 512;
    key.shadow.mapSize.height = 512;
    key.shadow.camera.near = 1.5;
    key.shadow.camera.far = 16;
    key.shadow.camera.left = -3.0;
    key.shadow.camera.right = 3.0;
    key.shadow.camera.top = 3.0;
    key.shadow.camera.bottom = -3.0;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x8bb8ff, 0.85);
    rim.position.set(-4.8, 1.8, -3.2);
    scene.add(rim);

    const fill = new THREE.DirectionalLight(0xffe7c7, 0.35);
    fill.position.set(-2.5, -3.2, 4.0);
    scene.add(fill);

    const ledLight = new THREE.PointLight(0xffb84d, 0, 4.5, 2);
    ledLight.position.set(0, 0.68, 0.45);
    scene.add(ledLight);
    this._ledLight = ledLight;
  }

  _createSatinPlasticTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(128, 128);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = 122 + Math.floor(Math.random() * 14);
      data[i] = n;
      data[i + 1] = n;
      data[i + 2] = n;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    this._textures.push(tex);
    return tex;
  }

  _createGlowTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 224, 140, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 178, 56, 0.42)');
    grad.addColorStop(1, 'rgba(255, 150, 30, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    this._textures.push(tex);
    return tex;
  }

  _createRoundedRectShape(THREE, w, h, r) {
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
    return shape;
  }

  _createRoundedRectHole(THREE, w, h, r) {
    const path = new THREE.Path();
    path.moveTo(-w / 2, -h / 2 + r);
    path.lineTo(-w / 2, h / 2 - r);
    path.quadraticCurveTo(-w / 2, h / 2, -w / 2 + r, h / 2);
    path.lineTo(w / 2 - r, h / 2);
    path.quadraticCurveTo(w / 2, h / 2, w / 2, h / 2 - r);
    path.lineTo(w / 2, -h / 2 + r);
    path.quadraticCurveTo(w / 2, -h / 2, w / 2 - r, -h / 2);
    path.lineTo(-w / 2 + r, -h / 2);
    path.quadraticCurveTo(-w / 2, -h / 2, -w / 2, -h / 2 + r);
    return path;
  }

  _buildRockerSwitchAssembly(THREE, scene) {
    const root = new THREE.Group();
    scene.add(root);

    const satinTex = this._createSatinPlasticTexture(THREE);

    // Classic pearl-white satin thermoplastic wall plate
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xf1f3f6,
      metalness: 0.03,
      roughness: 0.28,
      bumpMap: satinTex,
      bumpScale: 0.0025
    });

    // Subtle cool-pearl inner surround frame
    const frameTrimMat = new THREE.MeshStandardMaterial({
      color: 0xdce2ea,
      metalness: 0.14,
      roughness: 0.24
    });

    // Ergonomic classic satin rocker paddle
    const rockerMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.02,
      roughness: 0.22,
      bumpMap: satinTex,
      bumpScale: 0.002
    });

    const darkCavityMat = new THREE.MeshStandardMaterial({
      color: 0x131720,
      metalness: 0.15,
      roughness: 0.82
    });

    const backHousingMat = new THREE.MeshStandardMaterial({
      color: 0x262d38,
      metalness: 0.2,
      roughness: 0.65
    });

    const zincMetalMat = new THREE.MeshStandardMaterial({
      color: 0xb8c2cf,
      metalness: 0.85,
      roughness: 0.3
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a44c,
      metalness: 0.9,
      roughness: 0.26
    });

    // Outer wall plate with real central aperture
    const plateShape = this._createRoundedRectShape(THREE, 3.32, 3.52, 0.24);
    plateShape.holes.push(this._createRoundedRectHole(THREE, 1.88, 2.4, 0.12));
    const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.048,
      bevelSegments: 5,
      curveSegments: 16
    });
    plateGeo.translate(0, 0, -0.1);
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    plateMesh.castShadow = true;
    plateMesh.receiveShadow = true;
    root.add(plateMesh);

    // Inner stepped surround bezel framing the rocker opening
    const trimShape = this._createRoundedRectShape(THREE, 1.88, 2.4, 0.11);
    trimShape.holes.push(this._createRoundedRectHole(THREE, 1.63, 2.15, 0.07));
    const trimGeo = new THREE.ExtrudeGeometry(trimShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.015,
      bevelSegments: 3,
      curveSegments: 12
    });
    trimGeo.translate(0, 0, 0.015);
    const trimMesh = new THREE.Mesh(trimGeo, frameTrimMat);
    trimMesh.receiveShadow = true;
    root.add(trimMesh);

    // Dark recessed interior box behind the rocker opening
    const cavityBack = new THREE.Mesh(new THREE.BoxGeometry(1.78, 2.28, 0.2), darkCavityMat);
    cavityBack.position.set(0, 0, -0.34);
    cavityBack.receiveShadow = true;
    root.add(cavityBack);

    // Galvanized mounting yoke plate behind wall plate for 360-degree realism
    const yokeMesh = new THREE.Mesh(new THREE.BoxGeometry(2.68, 2.86, 0.09), zincMetalMat);
    yokeMesh.position.set(0, 0, -0.2);
    root.add(yokeMesh);

    // Rear electrical switch body & brass wire terminals
    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(1.88, 2.22, 0.56), backHousingMat);
    rearBody.position.set(0, 0, -0.5);
    root.add(rearBody);

    const termGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.22, 18);
    termGeo.rotateX(Math.PI / 2);
    const termScrewGeo = new THREE.BoxGeometry(0.14, 0.025, 0.04);
    for (const [tx, ty] of [[-0.36, 0.62], [0.36, 0.62], [0, -0.62]]) {
      const tGroup = new THREE.Group();
      tGroup.position.set(tx, ty, -0.84);
      tGroup.add(new THREE.Mesh(termGeo, brassMat));
      const slot = new THREE.Mesh(termScrewGeo, darkCavityMat);
      slot.position.z = -0.105;
      tGroup.add(slot);
      root.add(tGroup);
    }

    // Rocker pivot centered inside the switch cavity
    const rockerPivot = new THREE.Group();
    rockerPivot.position.set(0, 0, 0.02);
    root.add(rockerPivot);
    this._rockerPivot = rockerPivot;

    // Ergonomic softly curved rocker paddle profile (side cross-section extruded along width)
    const halfH = 0.955;
    const rockerProfile = new THREE.Shape();
    rockerProfile.moveTo(-0.22, -halfH);
    rockerProfile.lineTo(0.175, -halfH);
    rockerProfile.quadraticCurveTo(0.245, 0, 0.175, halfH);
    rockerProfile.lineTo(-0.22, halfH);
    rockerProfile.closePath();

    const rockerDepthW = 1.43;
    const rockerBevel = 0.028;
    const rockerGeo = new THREE.ExtrudeGeometry(rockerProfile, {
      depth: rockerDepthW,
      bevelEnabled: true,
      bevelThickness: rockerBevel,
      bevelSize: rockerBevel,
      bevelSegments: 4,
      curveSegments: 20
    });
    rockerGeo.translate(0, 0, -rockerDepthW / 2);
    rockerGeo.rotateY(-Math.PI / 2);

    const rockerMesh = new THREE.Mesh(rockerGeo, rockerMat);
    rockerMesh.castShadow = true;
    rockerMesh.receiveShadow = true;
    rockerPivot.add(rockerMesh);

    // Helper matching the curved front face of the rocker paddle
    const rockerFrontZ = y => {
      const t = (y / halfH + 1) * 0.5;
      return 0.175 + 2 * t * (1 - t) * 0.07 + rockerBevel;
    };
    const rockerSlopeAngle = y => {
      const dzdy = (-0.07 * (y / halfH)) / halfH;
      return Math.atan(dzdy);
    };

    // Integrated glowing amber LED indicator window near upper edge of rocker
    const ledY = 0.67;
    const ledZ = rockerFrontZ(ledY);
    const ledSlotShape = this._createRoundedRectShape(THREE, 0.44, 0.075, 0.036);
    const ledLensGeo = new THREE.ExtrudeGeometry(ledSlotShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 10
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      emissive: 0xffb340,
      emissiveIntensity: 0.04,
      roughness: 0.18,
      metalness: 0.05
    });
    this._ledMat = ledMat;
    const ledLens = new THREE.Mesh(ledLensGeo, ledMat);
    ledLens.position.set(0, ledY, ledZ - 0.006);
    ledLens.rotation.x = rockerSlopeAngle(ledY);
    rockerPivot.add(ledLens);

    // Soft additive halo attached to rocker indicator
    const haloMat = new THREE.MeshBasicMaterial({
      map: this._createGlowTexture(THREE),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this._haloMat = haloMat;
    const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.72), haloMat);
    haloMesh.position.set(0, ledY, ledZ + 0.032);
    haloMesh.rotation.x = rockerSlopeAngle(ledY);
    rockerPivot.add(haloMesh);

    // Minimalist embossed I / O indicators on rocker surface
    const onY = 0.42;
    this._onMarkMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0xffc857,
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.2
    });
    const onMark = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.17, 0.014), this._onMarkMat);
    onMark.position.set(0, onY, rockerFrontZ(onY) + 0.003);
    onMark.rotation.x = rockerSlopeAngle(onY);
    rockerPivot.add(onMark);

    const offY = -0.58;
    this._offMarkMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x64748b,
      emissiveIntensity: 0.1,
      roughness: 0.38,
      metalness: 0.2
    });
    const offMark = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.018, 12, 28), this._offMarkMat);
    offMark.position.set(0, offY, rockerFrontZ(offY) + 0.002);
    offMark.rotation.x = rockerSlopeAngle(offY);
    rockerPivot.add(offMark);

    // Slightly generous invisible hit box around the rocker for reliable touch tapping
    const hitGeo = new THREE.BoxGeometry(1.68, 2.18, 0.56);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false
    });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, 0, 0.06);
    rockerPivot.add(hitMesh);

    this._interactiveMeshes = [hitMesh, rockerMesh];
  }

  _computeHeroDistance(aspect) {
    const vFov = (this._camera.fov * Math.PI) / 180;
    const tanHalfV = Math.tan(vFov / 2);
    const fitH = 4.65;
    const fitW = 4.45;
    const distV = (fitH / 2) / tanHalfV;
    const distH = (fitW / 2) / (tanHalfV * Math.max(aspect, 0.45));
    return Math.max(distV, distH);
  }

  _applySize(resetCamera) {
    if (!this._renderer || !this._camera || !this._elRoot) return;
    const rect = this._elRoot.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || 312));
    const h = Math.max(1, Math.round(rect.height || 316));
    const aspect = w / h;

    this._renderer.setSize(w, h, false);
    this._camera.aspect = aspect;
    this._camera.updateProjectionMatrix();

    const heroDist = this._computeHeroDistance(aspect);
    this._heroDistance = heroDist;

    if (resetCamera && this._defaultCamDir && this._defaultTarget) {
      this._camera.position
        .copy(this._defaultTarget)
        .addScaledVector(this._defaultCamDir, heroDist);
      this._controls.target.copy(this._defaultTarget);
      this._controls.update();
    }
    this._requestRender();
  }

  _startCameraReset() {
    if (!this._camera || !this._controls || !this._defaultCamDir || !this._defaultTarget) return;
    const dist = this._heroDistance || this._computeHeroDistance(this._camera.aspect || 1);
    const endPos = this._defaultTarget.clone().addScaledVector(this._defaultCamDir, dist);
    this._resetAnim = {
      startPos: this._camera.position.clone(),
      endPos,
      startTarget: this._controls.target.clone(),
      endTarget: this._defaultTarget.clone(),
      progress: 0
    };
    this._requestRender();
  }

  _syncVisualState() {
    if (this._rockerPivot) {
      this._rockerPivot.rotation.x = this._rockerAngle;
    }
    const g = Math.max(0, Math.min(1, this._glowMix));
    if (this._ledMat) {
      this._ledMat.color.setRGB(0.78 + g * 0.22, 0.82 + g * 0.06, 0.86 - g * 0.45);
      this._ledMat.emissiveIntensity = 0.03 + g * 2.35;
    }
    if (this._ledLight) {
      this._ledLight.intensity = g * 2.2;
    }
    if (this._haloMat) {
      this._haloMat.opacity = g * 0.68;
    }
    if (this._onMarkMat) {
      this._onMarkMat.emissiveIntensity = g * 1.15;
    }
    if (this._offMarkMat) {
      this._offMarkMat.emissiveIntensity = (1 - g) * 0.2;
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

    // Crisp mechanical snap spring for the wall rocker
    const angleDiff = this._targetAngle - this._rockerAngle;
    if (Math.abs(angleDiff) > 0.0005 || Math.abs(this._rockerVel) > 0.0015) {
      const acc = angleDiff * 340 - this._rockerVel * 25;
      this._rockerVel += acc * dt;
      this._rockerAngle += this._rockerVel * dt;
      needsMore = true;
    } else {
      this._rockerAngle = this._targetAngle;
      this._rockerVel = 0;
    }

    // Smooth LED glow transition
    const glowDiff = this._targetGlow - this._glowMix;
    if (Math.abs(glowDiff) > 0.002) {
      this._glowMix += glowDiff * Math.min(1, dt * 11);
      needsMore = true;
    } else {
      this._glowMix = this._targetGlow;
    }

    // Smooth camera reset animation
    if (this._resetAnim) {
      this._resetAnim.progress = Math.min(1, this._resetAnim.progress + dt * 3.2);
      const t = 1 - Math.pow(1 - this._resetAnim.progress, 3);
      this._camera.position.lerpVectors(this._resetAnim.startPos, this._resetAnim.endPos, t);
      this._controls.target.lerpVectors(this._resetAnim.startTarget, this._resetAnim.endTarget, t);
      if (this._resetAnim.progress >= 1) {
        this._resetAnim = null;
      } else {
        needsMore = true;
      }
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
      this._canvas.removeEventListener('pointerdown', this._onPointerDown);
      this._canvas.removeEventListener('pointermove', this._onPointerMove);
      this._canvas.removeEventListener('pointerup', this._onPointerUp);
      this._canvas.removeEventListener('pointercancel', this._onPointerCancel);
      this._canvas.removeEventListener('pointerleave', this._onPointerLeave);
      this._canvas.removeEventListener('keydown', this._onKeyDown);
    }
    if (this._elResetBtn) {
      this._elResetBtn.removeEventListener('click', this._onResetClick);
    }
    if (this._elBadge) {
      this._elBadge.removeEventListener('click', this._onBadgeClick);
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
