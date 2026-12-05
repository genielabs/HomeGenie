class CyberGlider extends ControllerInstance {
  settings = {
    defaultSize: 'dashboard',
    sizeOptions: [],
    fillWidth: true
  };

  disposed = false;
  active = true;
  pageVisible = true;
  state = 'menu';

  score = 0;
  shield = 100;
  targetX = 0;
  targetY = 0;
  shipX = 0;
  shipY = 0;
  speed = 40;

  items = [];
  nextSpawnTime = 0;
  clock = null;
  animFrameId = null;

  async onCreate() {
    const container = this.field('canvas_box').get();
    if (!container) return;

    const messages = {"shield": "Shield", "score": "Score", "steer": "Drag or use the arrow keys to steer.", "prism": "Blue prisms", "barrier": "Red barriers", "points": "points", "launch": "Launch", "lost": "Signal lost", "final": "Final score", "restart": "Restart", "unavailable": "3D view unavailable"};
    const root = this.view().get();
    for (const [key, fallback] of Object.entries(messages)) {
      this.translate?.(key, {scope: 'widget', fallback})?.subscribe(value => {
        if (this.disposed || !value || value === key) return;
        messages[key] = value;
        for (const el of root.querySelectorAll('[data-label="' + key + '"]')) el.textContent = value;
      });
    }
    let THREE;
    try {
      THREE = await import(new URL('assets/js/three/three.module.js', document.baseURI).href);
      if (this.disposed) return;
      this.THREE = THREE;
      this.init3D(container);
    } catch (e) {
      if (!this.disposed) {
        const notice = this.field('modal_start').get();
        notice.textContent = messages.unavailable;
        notice.dataset.label = 'unavailable';
      }
      return;
    }
    if (this.disposed) return;
    this.bindEvents(container);
    this.setupLifecycle();
    this.renderLoop();
  }

  init3D(container) {
    const THREE = this.THREE;
    const rect = container.getBoundingClientRect();
    const width = rect.width || 480;
    const height = rect.height || 420;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x020617, 0.015);

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 300);
    this.camera.position.set(0, 2.5, 7);
    this.camera.lookAt(0, 0, -10);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(this.renderer.domElement);

    const amb = new THREE.AmbientLight(0xffffff, 0.7);
    this.scene.add(amb);

    const dirLight = new THREE.DirectionalLight(0x38bdf8, 2.0);
    dirLight.position.set(0, 10, 10);
    this.scene.add(dirLight);

    this.buildTunnel();
    this.buildParticles();
    this.buildShip();

    this.clock = new THREE.Clock();
  }

  buildTunnel() {
    const THREE = this.THREE;
    this.gridRings = [];
    const ringGeom = new THREE.RingGeometry(5.8, 6.0, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35
    });
    for (let i = 0; i < 20; i++) {
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.position.z = -i * 12;
      this.scene.add(ring);
      this.gridRings.push(ring);
    }
  }

  buildParticles() {
    const THREE = this.THREE;
    const count = 400;
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      pos[i] = (Math.random() - 0.5) * 16;
      pos[i + 1] = (Math.random() - 0.5) * 12;
      pos[i + 2] = -Math.random() * 150;
    }
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.4, transparent: true, opacity: 0.75 });
    this.stars = new THREE.Points(geom, mat);
    this.scene.add(this.stars);
  }

  buildShip() {
    const THREE = this.THREE;
    this.ship = new THREE.Group();

    const bodyGeom = new THREE.ConeGeometry(0.5, 1.8, 4);
    bodyGeom.rotateX(Math.PI / 2);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.8,
      roughness: 0.2,
      emissive: 0x0284c7,
      emissiveIntensity: 0.5
    });
    const body = new THREE.Mesh(bodyGeom, bodyMat);
    this.ship.add(body);

    const wingGeom = new THREE.BoxGeometry(2.0, 0.04, 0.6);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x38bdf8, emissiveIntensity: 0.6 });
    const wings = new THREE.Mesh(wingGeom, wingMat);
    wings.position.set(0, -0.05, 0.2);
    this.ship.add(wings);

    const thrusterGeom = new THREE.SphereGeometry(0.2, 12, 12);
    const thrusterMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const thruster = new THREE.Mesh(thrusterGeom, thrusterMat);
    thruster.position.set(0, 0, 0.9);
    this.ship.add(thruster);

    this.ship.position.set(0, 0, 0);
    this.scene.add(this.ship);
  }

  bindEvents(container) {
    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
      this.targetX = Math.max(-1, Math.min(1, nx)) * 4.0;
      this.targetY = Math.max(-1, Math.min(1, ny)) * 2.8;
    };

    this.boundPointerMove = onPointerMove;
    container.addEventListener('mousemove', onPointerMove, { passive: true });
    container.addEventListener('touchmove', onPointerMove, { passive: true });

    const onKeyDown = (e) => {
      if (!this.active || !this.pageVisible || this.state !== 'playing') return;
      if (e.key.startsWith('Arrow')) e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.targetX = Math.max(-4.0, this.targetX - 0.9);
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.targetX = Math.min(4.0, this.targetX + 0.9);
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') this.targetY = Math.min(2.8, this.targetY + 0.7);
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') this.targetY = Math.max(-2.8, this.targetY - 0.7);
    };
    this.boundKeyDown = onKeyDown;
    window.addEventListener('keydown', onKeyDown);

    const btnPlay = this.field('btn_play');
    if (btnPlay) btnPlay.on('click', () => this.startGame());

    const btnRetry = this.field('btn_retry');
    if (btnRetry) btnRetry.on('click', () => this.startGame());

    this.resizeObserver = new ResizeObserver(() => {
      if (!this.renderer || !this.camera || this.disposed) return;
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.camera.aspect = rect.width / rect.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(rect.width, rect.height);
    });
    this.resizeObserver.observe(container);
  }

  startGame() {
    this.state = 'playing';
    this.score = 0;
    this.shield = 100;
    this.speed = 45;
    this.shipX = 0;
    this.shipY = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.nextSpawnTime = 0;

    this.clearItems();
    this.updateHUD();

    this.field('screen_overlay').addClass('hidden');
    this.field('modal_start').addClass('hidden');
    this.field('modal_gameover').addClass('hidden');
  }

  clearItems() {
    for (const item of this.items) {
      this.scene.remove(item.mesh);
      item.mesh.geometry.dispose();
      if (Array.isArray(item.mesh.material)) item.mesh.material.forEach(m => m.dispose());
      else item.mesh.material.dispose();
    }
    this.items = [];
  }

  spawnItem() {
    const THREE = this.THREE;
    const isObstacle = Math.random() < 0.65;
    let mesh;
    if (isObstacle) {
      const geom = new THREE.BoxGeometry(1.6, 1.6, 1.6);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0xef4444,
        emissiveIntensity: 0.9,
        metalness: 0.6,
        roughness: 0.3
      });
      mesh = new THREE.Mesh(geom, mat);
    } else {
      const geom = new THREE.OctahedronGeometry(0.8, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.2,
        metalness: 0.8,
        roughness: 0.1
      });
      mesh = new THREE.Mesh(geom, mat);
    }
    mesh.position.set((Math.random() - 0.5) * 8.0, (Math.random() - 0.5) * 5.6, -110);
    this.scene.add(mesh);
    this.items.push({ mesh, isObstacle, rotSpeed: (Math.random() - 0.5) * 3 });
  }

  updateGame(delta) {
    if (this.state !== 'playing') return;

    this.score += delta * 20;
    this.speed = Math.min(85, this.speed + delta * 0.5);

    this.shipX += (this.targetX - this.shipX) * Math.min(1, delta * 12);
    this.shipY += (this.targetY - this.shipY) * Math.min(1, delta * 12);

    this.ship.position.x = this.shipX;
    this.ship.position.y = this.shipY;
    this.ship.rotation.z = -(this.targetX - this.shipX) * 0.45;
    this.ship.rotation.x = (this.targetY - this.shipY) * 0.25;

    this.nextSpawnTime -= delta;
    if (this.nextSpawnTime <= 0) {
      this.spawnItem();
      this.nextSpawnTime = Math.max(0.24, 0.75 - (this.speed / 140));
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.mesh.position.z += this.speed * delta;
      item.mesh.rotation.x += item.rotSpeed * delta;
      item.mesh.rotation.y += item.rotSpeed * delta;

      const distZ = Math.abs(item.mesh.position.z - this.ship.position.z);
      const dx = Math.abs(item.mesh.position.x - this.ship.position.x);
      const dy = Math.abs(item.mesh.position.y - this.ship.position.y);

      if (distZ < 1.4 && dx < 1.2 && dy < 1.1) {
        if (item.isObstacle) {
          this.shield = Math.max(0, this.shield - 35);
          if (this.shield <= 0) {
            this.endGame();
            return;
          }
        } else {
          this.score += 150;
          this.shield = Math.min(100, this.shield + 8);
        }
        this.scene.remove(item.mesh);
        item.mesh.geometry.dispose();
        item.mesh.material.dispose();
        this.items.splice(i, 1);
        this.updateHUD();
        continue;
      }

      if (item.mesh.position.z > 12) {
        this.scene.remove(item.mesh);
        item.mesh.geometry.dispose();
        item.mesh.material.dispose();
        this.items.splice(i, 1);
      }
    }
    this.updateHUD();
  }

  updateHUD() {
    const sc = this.field('score_display');
    if (sc) sc.get().textContent = Math.floor(this.score);
    const sh = this.field('shield_fill');
    if (sh) {
      sh.get().style.width = this.shield + '%';
      if (this.shield <= 30) sh.addClass('low');
      else sh.removeClass('low');
    }
  }

  endGame() {
    this.state = 'gameover';
    this.field('final_score').get().textContent = Math.floor(this.score);
    this.field('screen_overlay').removeClass('hidden');
    this.field('modal_gameover').removeClass('hidden');
  }

  renderLoop() {
    if (this.disposed) return;
    this.animFrameId = requestAnimationFrame(() => this.renderLoop());

    if (!this.active || !this.pageVisible || !this.renderer) return;

    const delta = Math.min(0.08, this.clock.getDelta());

    const advance = (this.state === 'playing' ? this.speed : 18) * delta;
    for (const ring of this.gridRings) {
      ring.position.z += advance;
      if (ring.position.z > 8) ring.position.z -= 240;
    }

    if (this.stars) {
      const pos = this.stars.geometry.attributes.position.array;
      for (let i = 2; i < pos.length; i += 3) {
        pos[i] += advance * 1.5;
        if (pos[i] > 10) pos[i] = -150;
      }
      this.stars.geometry.attributes.position.needsUpdate = true;
    }

    this.updateGame(delta);
    this.renderer.render(this.scene, this.camera);
  }

  setupLifecycle() {
    this.view().on('refresh:active', () => {
      this.active = true;
      if (this.clock) this.clock.getDelta();
    });
    this.view().on('refresh:inactive', () => {
      this.active = false;
    });

    this.boundVisibility = () => {
      this.pageVisible = !document.hidden;
      if (this.pageVisible && this.clock) this.clock.getDelta();
    };
    document.addEventListener('visibilitychange', this.boundVisibility);
  }

  onDispose() {
    this.disposed = true;
    this.active = false;

    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    if (this.boundVisibility) document.removeEventListener('visibilitychange', this.boundVisibility);
    if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);

    const container = this.field('canvas_box')?.get();
    if (container && this.boundPointerMove) {
      container.removeEventListener('mousemove', this.boundPointerMove);
      container.removeEventListener('touchmove', this.boundPointerMove);
    }

    this.clearItems();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      const dom = this.renderer.domElement;
      if (dom && dom.parentNode) dom.parentNode.removeChild(dom);
    }
  }
}