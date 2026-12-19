class SolarMarble extends ControllerInstance {
    settings = { defaultSize: 'dashboard', sizeOptions: [], boundModules: {} };
    ui = {
        "score": "Score",
        "renderer_error": "Renderer error",
        "left": "Left",
        "right": "Right",
        "pause": "Pause",
        "resume": "Resume",
        "play": "Play",
        "play_again": "Play Again",
        "sound_effects": "Sound effects",
        "level": "Level",
        "time": "Time",
        "crystals": "Crystals",
        "jump": "Jump",
        "goal": "Roll the marble to the portal before time runs out.",
        "forward": "Forward",
        "reverse": "Reverse",
        "victory": "VICTORY!",
        "retry": "RETRY"
    };
    async onCreate() {
        if (this.translate) {
            const view = this.view().get();
            const previousInert = view.inert;
            view.inert = true;
            try {
                const base = new URL(this.context.componentId, document.baseURI);
                const { localizeView } = await import(new URL('localize-view.js', base).href);
                if (!this.localeDisposed)
                    await localizeView(this, view);
            }
            catch (error) {
                console.warn('Widget translations unavailable', error);
            }
            finally {
                view.inert = previousInert;
            }
        }
        if (this.localeDisposed)
            return;
        this.solarNodes = {};
        for (const n of ['game', 'stage', 'hud', 'level', 'timer', 'gems', 'score', 'progress', 'pause', 'notice', 'controls', 'speed', 'menu', 'title', 'subtitle', 'play', 'help', 'sound'])
            this.solarNodes[n] = this.field(n).get();
        this.listeners = [];
        this.keyboard = new Set();
        this.contacts = new Map();
        this.buttons = [];
        this.gameMode = 'loading';
        this.disposedGame = false;
        this.gameActiveFlag = false;
        this.muted = false;
        this.frameId = 0;
        this.lastFrame = null;
        this.visualTime = 0;
        this.currentLevel = 0;
        this.bank = 0;
        this.totalGems = 0;
        this.deaths = 0;
        try {
            const hosted = !!customElements.get('zx-widget');
            // A standalone page may leave the game container without a height.
            if (!hosted && !this.solarNodes.game.clientHeight) {
              this.solarNodes.game.style.height = 'clamp(360px, 80vh, 760px)';
            }
            const threeModule = hosted
              ? import(new URL('assets/js/three/three.module.js', document.baseURI).href)
              : window.THREE?.REVISION === '186'
                ? Promise.resolve(window.THREE)
                : import('https://cdn.jsdelivr.net/npm/three@0.186.0/+esm');
            const T = await threeModule;
            if (this.disposedGame)
                return;
            this.T = T;
            this.createScene();
            this.connectControls();
            this.gameMode = 'menu';
            this.makeLevel();
            this.fitScene();
            this.resizeGame = new ResizeObserver(() => this.fitScene());
            this.resizeGame.observe(this.solarNodes.stage);
            this.solarNodes.play.disabled = false;
            this.solarNodes.play.textContent = '▶  ' + this.ui.play;
            this.animateGame = now => { this.frameId = 0; if (this.disposedGame || document.hidden)
                return; const dt = this.lastFrame === null ? 1 / 60 : Math.max(.001, Math.min(.08, (now - this.lastFrame) / 1000)); this.lastFrame = now; this.advanceGame(dt); this.renderer.render(this.scene, this.camera); this.scheduleGameFrame(); };
            this.scheduleGameFrame();
        }
        catch (err) {
            if (!this.disposedGame) {
                this.solarNodes.subtitle.textContent = err.message;
                this.solarNodes.play.textContent = this.ui.renderer_error;
                throw err;
            }
        }
    }
    scheduleGameFrame() { if (!this.disposedGame && !document.hidden && !this.frameId && this.animateGame)
        this.frameId = requestAnimationFrame(this.animateGame); }
    createScene() {
        const T = this.T, r = this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
        r.shadowMap.enabled = true;
        r.shadowMap.type = T.PCFShadowMap;
        r.toneMapping = T.ACESFilmicToneMapping;
        r.toneMappingExposure = 1.15;
        this.solarNodes.stage.appendChild(r.domElement);
        this.scene = new T.Scene();
        this.camera = new T.PerspectiveCamera(57, 1, .08, 260);
        this.scene.fog = new T.FogExp2(0x292646, .012);
        this.world = new T.Group();
        this.scene.add(this.world);
        this.scene.add(new T.HemisphereLight(0xc4dfff, 0x624b89, 1.7));
        this.sun = new T.DirectionalLight(0xffe0ad, 3.1);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(1024, 1024);
        Object.assign(this.sun.shadow.camera, { left: -19, right: 19, top: 25, bottom: -25, near: .5, far: 85 });
        this.sun.shadow.camera.updateProjectionMatrix();
        this.sun.shadow.bias = -.00035;
        this.sun.shadow.normalBias = .025;
        this.scene.add(this.sun, this.sun.target);
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1024;
        const c = canvas.getContext('2d'), grad = c.createLinearGradient(0, 0, 0, 1024);
        [[0, '#02051b'], [.31, '#091335'], [.46, '#242554'], [.53, '#554078'], [.61, '#332354'], [.8, '#0b1030'], [1, '#030719']].forEach(([p, col]) => grad.addColorStop(p, col));
        c.fillStyle = grad;
        c.fillRect(0, 0, 2048, 1024);
        let seed = 827;
        const random = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
        for (let i = 0; i < 110; i++) {
            const x = random() * 2048, y = 500 + Math.sin(x / 200) * 60 + (random() - .5) * 135, rad = 25 + random() * 145, g = c.createRadialGradient(x, y, 0, x, y, rad);
            g.addColorStop(0, i % 2 ? 'rgba(125,83,205,.065)' : 'rgba(87,185,229,.05)');
            g.addColorStop(1, 'rgba(60,40,120,0)');
            c.fillStyle = g;
            c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        for (let i = 0; i < 5600; i++) {
            const x = random() * 2048, y = random() * 1024, s = .25 + random() ** 5 * 1.5;
            c.fillStyle = 'rgba(220,240,255,' + (.25 + random() * .75) + ')';
            c.beginPath();
            c.arc(x, y, s, 0, Math.PI * 2);
            c.fill();
            if (s > 1.55) {
                c.fillRect(x - 3, y - .25, 6, .5);
                c.fillRect(x - .25, y - 3, .5, 6);
            }
        }
        this.skyTexture = new T.CanvasTexture(canvas);
        this.skyTexture.colorSpace = T.SRGBColorSpace;
        this.skyTexture.mapping = T.EquirectangularReflectionMapping;
        this.scene.background = this.skyTexture;
        this.scene.environment = this.skyTexture;
        const glow = document.createElement('canvas');
        glow.width = glow.height = 128;
        const gc = glow.getContext('2d'), gg = gc.createRadialGradient(64, 64, 0, 64, 64, 64);
        gg.addColorStop(0, 'rgba(255,255,255,.95)');
        gg.addColorStop(.2, 'rgba(255,255,255,.5)');
        gg.addColorStop(.5, 'rgba(255,255,255,.13)');
        gg.addColorStop(1, 'rgba(255,255,255,0)');
        gc.fillStyle = gg;
        gc.fillRect(0, 0, 128, 128);
        this.glowTexture = new T.CanvasTexture(glow);
        this.planet = this.addMesh(new T.SphereGeometry(9, 48, 32), new T.MeshStandardMaterial({ color: 0xb196e8, roughness: .69, metalness: .15 }), this.scene);
        this.planet.castShadow = false;
        const ring = this.addMesh(new T.RingGeometry(12, 15, 100), new T.MeshBasicMaterial({ color: 0xe9c4ff, transparent: true, opacity: .28, side: T.DoubleSide, depthWrite: false }), this.planet);
        ring.rotation.x = 1.29;
        ring.rotation.y = .28;
        ring.castShadow = false;
        this.ball = new T.Group();
        this.scene.add(this.ball);
        this.radius = .52;
        this.addMesh(new T.SphereGeometry(this.radius, 48, 32), new T.MeshStandardMaterial({ color: 0xffb42c, emissive: 0xff6b08, emissiveIntensity: .72, metalness: .42, roughness: .19 }), this.ball);
        for (let i = 0; i < 3; i++) {
            const hoop = this.addMesh(new T.TorusGeometry(.516, .018, 8, 60), new T.MeshBasicMaterial({ color: 0xfff1a8 }), this.ball);
            if (i === 1)
                hoop.rotation.x = Math.PI / 2;
            if (i === 2)
                hoop.rotation.y = Math.PI / 2;
            hoop.castShadow = false;
        }
        this.ballGlow = this.makeGlow(0xffa324, 2.45, .52, this.scene);
        this.ballLight = new T.PointLight(0xffa32b, 4, 4, 2);
        this.scene.add(this.ballLight);
        this.lookPoint = new T.Vector3();
        this.rollAxis = new T.Vector3();
        this.cameraGoal = new T.Vector3();
    }
    addMesh(geometry, material, parent) { const m = new this.T.Mesh(geometry, material); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
    makeGlow(color, size, opacity, parent) { const T = this.T, s = new T.Sprite(new T.SpriteMaterial({ map: this.glowTexture, color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); parent.add(s); return s; }
    releaseObjects(root) { const geometries = new Set(), materials = new Set(); root.traverse(o => { if (o.geometry && !o.isSprite)
        geometries.add(o.geometry); if (o.material)
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
            materials.add(m); }); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); root.clear(); }
    makeLevel() {
        const T = this.T;
        this.releaseObjects(this.world);
        this.platforms = [];
        this.crystals = [];
        this.spinners = [];
        this.bonusLights = [];
        this.levelClock = 0;
        this.collected = 0;
        this.earned = 0;
        this.noticeTime = 0;
        this.solarNodes.notice.hidden = true;
        this.remaining = [65, 70, 75][this.currentLevel];
        this.levelNames = ['Orbital Dawn', 'Astral Drift', 'Solar Eclipse'];
        const accent = [0x41eadd, 0x9b8aff, 0xff9650][this.currentLevel];
        const deck = new T.MeshStandardMaterial({ color: 0x526783, metalness: .47, roughness: .32 }), edge = new T.MeshStandardMaterial({ color: 0x172642, metalness: .62, roughness: .32 }), line = new T.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.25 }), white = new T.MeshStandardMaterial({ color: 0xb4d5ea, emissive: 0x56799d, emissiveIntensity: .65 });
        const box = (w, h, d, mat, parent, x, y, z) => { const m = this.addMesh(new T.BoxGeometry(w, h, d), mat, parent); m.position.set(x, y, z); return m; };
        const platform = (a, b, x, w, y = 0, rise = 0, move = 0, speed = 1) => {
            const length = b - a, group = new T.Group();
            this.world.add(group);
            group.position.set(x, y + rise / 2, -(a + b) / 2);
            group.rotation.x = Math.atan2(rise, length);
            const len = Math.hypot(length, rise), p = { a, b, base: x, x, w, y, rise, move, speed, group, dx: 0 };
            this.platforms.push(p);
            box(w, .52, len, edge, group, 0, -.32, 0);
            box(w - .04, .12, len - .02, deck, group, 0, -.06, 0).castShadow = false;
            for (const side of [-1, 1]) {
                box(.065, .018, len - .05, line, group, side * (w / 2 - .11), .008, 0).castShadow = false;
                box(.11, .08, len, edge, group, side * (w / 2 - .06), -.26, 0).castShadow = false;
                for (let z = -len / 2 + .65; z < len / 2; z += 2.2)
                    box(.19, .015, .055, white, group, side * (w / 2 - .35), .01, z).castShadow = false;
            }
            for (let z = -len / 2 + 2; z < len / 2 - .4; z += 3.3)
                box(w - .42, .008, .025, edge, group, 0, .004, z).castShadow = false;
            if (rise || move || a < 0) {
                for (let i = -1; i <= 1; i++)
                    for (const sign of [-1, 1]) {
                        const mark = box(.53, .018, .09, line, group, sign * .22, .018, i * .7);
                        mark.rotation.y = sign * .55;
                        mark.castShadow = false;
                    }
            }
            return p;
        };
        const crystal = (p, s, offset = 0) => { const holder = new T.Group(); this.world.add(holder); const gem = this.addMesh(new T.OctahedronGeometry(.35), new T.MeshStandardMaterial({ color: 0x68fff5, emissive: 0x0cbda9, emissiveIntensity: 1.3, metalness: .35, roughness: .18, flatShading: true }), holder); gem.scale.y = 1.45; this.makeGlow(0x30fff3, 1.9, .78, holder); this.crystals.push({ p, s, offset, holder, gem, taken: false }); };
        const spinner = (p, s, speed, len) => { const group = new T.Group(); this.world.add(group); const mat = new T.MeshStandardMaterial({ color: 0xf34a60, emissive: 0xa9132d, emissiveIntensity: .9, metalness: .4, roughness: .25 }); box(len, .36, .33, mat, group, 0, .39, 0); const tip = new T.MeshBasicMaterial({ color: 0xffde9c }); for (const sign of [-1, 1])
            box(.14, .39, .37, tip, group, sign * (len / 2 - .14), .39, 0); const hub = this.addMesh(new T.CylinderGeometry(.24, .31, .76, 16), edge, group); hub.position.y = .38; this.spinners.push({ p, s, group, speed, len, angle: 0 }); };
        let p = platform(-5, 10, 0, 7);
        crystal(p, 5);
        let end;
        if (this.currentLevel === 0) {
            p = platform(10, 18, 0, 5, 0, 1.4);
            crystal(p, 14);
            p = platform(18, 27, 0, 6, 1.4);
            spinner(p, 23, 1.15, 4.4);
            p = platform(27, 36, 0, 2.8, 1.4);
            crystal(p, 31);
            p = platform(36, 44, 0, 6, 1.4);
            crystal(p, 40, 1);
            p = platform(45.35, 52, 0, 5, 1.4, 0, 1.05, .85);
            crystal(p, 48.5);
            end = platform(53.3, 65, 0, 7, 1.4);
            this.finish = 61;
        }
        else if (this.currentLevel === 1) {
            p = platform(10, 17, 0, 4.4, 0, 1.7);
            crystal(p, 14);
            p = platform(18.6, 27, 1.15, 5.6, 1.7);
            spinner(p, 23, 1.55, 4.8);
            crystal(p, 25, 1);
            p = platform(27, 37, 2, 2.25, 1.7);
            crystal(p, 32);
            p = platform(38.2, 45, 1, 4, 1.7, 0, 2.1, 1.12);
            crystal(p, 42);
            p = platform(46.4, 55, -.8, 5.8, 1.7);
            spinner(p, 50, -1.7, 4.8);
            p = platform(55, 62, -1, 3.1, 1.7, 1.1);
            crystal(p, 59);
            end = platform(63.6, 76, 0, 7, 2.8);
            this.finish = 72;
        }
        else {
            p = platform(10, 17, 0, 3.8, 0, 1.6);
            crystal(p, 14);
            p = platform(18.7, 27, -1.2, 5.3, 1.6);
            spinner(p, 23, 1.95, 4.7);
            crystal(p, 25, -1);
            p = platform(27, 37, -2, 2, 1.6);
            crystal(p, 32);
            p = platform(38.4, 45, -.7, 3.9, 1.6, 0, 2.3, 1.35);
            crystal(p, 42);
            p = platform(46.4, 53, 1, 3.8, 1.6, 0, 2.1, -1.2);
            crystal(p, 49);
            p = platform(54.6, 65, 1.3, 6, 1.6);
            spinner(p, 58, 2.05, 5.1);
            spinner(p, 63, -1.7, 4.5);
            p = platform(65, 72, 1.3, 3.25, 1.6, 1.4);
            crystal(p, 69);
            p = platform(73.7, 81, 0, 3.7, 3, 0, 1.65, 1.5);
            crystal(p, 77);
            end = platform(82.5, 96, 0, 7, 3);
            this.finish = 92;
        }
        this.endPlatform = end;
        this.portal = new T.Group();
        this.world.add(this.portal);
        this.portal.position.set(0, end.y + 1.65, -this.finish);
        for (let i = 0; i < 2; i++) {
            const ring = this.addMesh(new T.TorusGeometry(1.65 + i * .21, .065 - i * .035, 12, 80), new T.MeshStandardMaterial({ color: i ? 0xffe8a2 : accent, emissive: i ? 0xffa341 : accent, emissiveIntensity: 2.5 }), this.portal);
            ring.castShadow = false;
        }
        const disc = this.addMesh(new T.CircleGeometry(1.61, 64), new T.MeshBasicMaterial({ color: accent, transparent: true, opacity: .15, side: T.DoubleSide, depthWrite: false }), this.portal);
        disc.castShadow = false;
        this.portalGlow = this.makeGlow(accent, 6, .74, this.portal);
        const light = new T.PointLight(accent, 24, 10, 2);
        light.position.z = 1;
        this.portal.add(light);
        for (let i = 0; i < 12; i++) {
            const m = box(.08, .23, .08, white, this.portal, Math.sin(i * Math.PI / 6) * 1.85, Math.cos(i * Math.PI / 6) * 1.85, 0);
            m.rotation.z = -i * Math.PI / 6;
            m.castShadow = false;
        }
        for (let i = 0; i < 2; i++) {
            const l = new T.PointLight(0x42fff0, 3.5, 4, 2);
            this.world.add(l);
            this.bonusLights.push(l);
        }
        this.player = { x: 0, s: 0, y: this.radius, vx: 0, vs: 0, vy: 0, ground: this.platforms[0], coyote: .12, jump: 0, stun: 0 };
        this.ball.rotation.set(0, 0, 0);
        this.moveObjects();
        this.syncView(true);
        this.refreshHud();
    }
    surfaceHeight(p, s) { return p.y + p.rise * (s - p.a) / (p.b - p.a); }
    moveObjects() { for (const p of this.platforms) {
        const old = p.x;
        p.x = p.base + p.move * Math.sin(this.levelClock * p.speed);
        p.dx = p.x - old;
        p.group.position.x = p.x;
    } for (const o of this.spinners) {
        o.angle = this.levelClock * o.speed + .45;
        o.group.rotation.y = o.angle;
        o.group.position.set(o.p.x, this.surfaceHeight(o.p, o.s), -o.s);
    } for (let i = 0; i < this.crystals.length; i++) {
        const g = this.crystals[i];
        if (g.taken)
            continue;
        g.holder.position.set(g.p.x + g.offset, this.surfaceHeight(g.p, g.s) + .86 + .12 * Math.sin(this.visualTime * 2.7 + i), -g.s);
        g.gem.rotation.y = this.visualTime * 2 + i;
        g.gem.rotation.z = .18 * Math.sin(this.visualTime + i);
    } this.portal.rotation.z = this.visualTime * .38; this.portalGlow.material.opacity = .59 + .15 * Math.sin(this.visualTime * 3); }
    connectControls() {
        const e = this.solarNodes, on = (el, name, fn, opts) => { el.addEventListener(name, fn, opts); this.listeners.push(() => el.removeEventListener(name, fn, opts)); };
        this.declare('startSolar', () => this.beginPlay());
        this.declare('pauseSolar', () => this.pauseGame());
        on(e.play, 'click', ev => { ev.preventDefault(); this.beginPlay(); });
        on(e.pause, 'click', ev => { ev.preventDefault(); this.pauseGame(); });
        on(e.sound, 'click', () => { this.muted = !this.muted; e.sound.classList.toggle('muted', this.muted); e.sound.textContent = this.muted ? '♩' : '♫'; if (!this.muted) {
            this.enableAudio();
            this.beep(660, .1);
        } });
        const codeMap = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump' };
        const keyMap = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', ' ': 'jump', spacebar: 'jump' };
        const decode = ev => codeMap[ev.code] || keyMap[String(ev.key || '').toLowerCase()];
        const down = ev => { if (this.gameMode !== 'play')
            return; if (ev.code === 'Escape' || ev.key === 'Escape') {
            ev.preventDefault();
            this.pauseGame();
            return;
        } const key = decode(ev); if (!key || ev.ctrlKey || ev.metaKey || ev.altKey)
            return; ev.preventDefault(); ev.stopPropagation(); if (key === 'jump' && !ev.repeat && !this.keyboard.has(key))
            this.player.jump = .18; this.keyboard.add(key); this.paintControls(); };
        const up = ev => { const key = decode(ev); if (!key)
            return; if (this.gameMode === 'play') {
            ev.preventDefault();
            ev.stopPropagation();
        } this.keyboard.delete(key); this.paintControls(); };
        on(window, 'keydown', down, true);
        on(window, 'keyup', up, true);
        this.buttons = Array.from(e.controls.querySelectorAll('[data-key]'));
        const hold = (id, key) => { if (this.gameMode !== 'play')
            return; this.contacts.set(id, key); if (key === 'jump')
            this.player.jump = .18; this.paintControls(); };
        const release = id => { this.contacts.delete(id); this.paintControls(); };
        for (const b of this.buttons) {
            const key = b.dataset.key;
            on(b, 'contextmenu', ev => ev.preventDefault());
            if (window.PointerEvent) {
                on(b, 'pointerdown', ev => { if (this.gameMode !== 'play')
                    return; ev.preventDefault(); ev.stopPropagation(); this.focusGame(); hold(ev.pointerId, key); try {
                    b.setPointerCapture(ev.pointerId);
                }
                catch (_) { } }, { passive: false });
                on(b, 'lostpointercapture', ev => release(ev.pointerId));
            }
            else {
                on(b, 'touchstart', ev => { ev.preventDefault(); for (const t of ev.changedTouches)
                    hold('t' + t.identifier, key); }, { passive: false });
                on(b, 'mousedown', ev => { ev.preventDefault(); hold('mouse', key); });
            }
        }
        if (window.PointerEvent) {
            on(window, 'pointerup', ev => release(ev.pointerId), true);
            on(window, 'pointercancel', ev => release(ev.pointerId), true);
        }
        else {
            const touchEnd = ev => { for (const t of ev.changedTouches)
                release('t' + t.identifier); };
            on(window, 'touchend', touchEnd, true);
            on(window, 'touchcancel', touchEnd, true);
            on(window, 'mouseup', () => release('mouse'), true);
        }
        on(e.stage, 'pointerdown', () => { if (this.gameMode === 'play')
            this.focusGame(); });
        on(window, 'blur', () => { this.resetControls(); if (this.gameMode === 'play')
            this.pauseGame(); });
        on(document, 'visibilitychange', () => { if (document.hidden) {
            if (this.gameMode === 'play')
                this.pauseGame();
            cancelAnimationFrame(this.frameId);
            this.frameId = 0;
            this.lastFrame = null;
        }
        else {
            this.lastFrame = null;
            this.scheduleGameFrame();
        } });
    }
    focusGame() { try {
        this.solarNodes.game.focus({ preventScroll: true });
    }
    catch (_) {
        this.solarNodes.game.focus();
    } }
    isHeld(key) { if (this.keyboard.has(key))
        return true; for (const value of this.contacts.values())
        if (value === key)
            return true; return false; }
    paintControls() { for (const b of this.buttons)
        b.classList.toggle('pressed', this.isHeld(b.dataset.key)); }
    resetControls() { this.keyboard.clear(); this.contacts.clear(); this.paintControls(); if (this.player)
        this.player.jump = 0; }
    signalActivity(value) { if (this.gameActiveFlag === value)
        return; this.gameActiveFlag = value; if (typeof this.setGameActive === 'function')
        this.setGameActive(value); }
    enableAudio() { if (this.muted)
        return; try {
        if (!this.audio) {
            const A = window.AudioContext || window.webkitAudioContext;
            if (A)
                this.audio = new A();
        }
        if (this.audio && this.audio.state === 'suspended')
            this.audio.resume().catch(() => { });
    }
    catch (_) { } }
    beep(freq, duration = .12, type = 'sine', delay = 0, end = freq, volume = .08) { const a = this.audio; if (this.muted || !a || a.state !== 'running')
        return; const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(end, t + duration); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(volume, t + .009); g.gain.exponentialRampToValueAtTime(.0001, t + duration); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + duration + .02); o.onended = () => { o.disconnect(); g.disconnect(); }; }
    beginPlay() { if (this.gameMode === 'loading' || this.gameMode === 'play' || this.disposedGame)
        return; this.enableAudio(); const resumed = this.gameMode === 'pause'; this.resetControls(); if (!resumed) {
        this.currentLevel = 0;
        this.bank = 0;
        this.totalGems = 0;
        this.deaths = 0;
        this.makeLevel();
        this.player.vs = 5.2;
        this.showNotice(this.ui.forward + ' · ▲ / W', 3);
    } this.gameMode = 'play'; this.solarNodes.menu.hidden = true; this.solarNodes.hud.hidden = false; this.solarNodes.sound.hidden = true; this.solarNodes.controls.hidden = false; this.focusGame(); this.lastFrame = null; this.scheduleGameFrame(); this.signalActivity(true); this.beep(392, .12); this.beep(587, .2, 'sine', .11); }
    pauseGame() { if (this.gameMode !== 'play')
        return; this.gameMode = 'pause'; this.resetControls(); this.signalActivity(false); const e = this.solarNodes; e.menu.hidden = false; e.hud.hidden = true; e.controls.hidden = true; e.sound.hidden = false; e.notice.hidden = true; e.title.textContent = this.ui.pause; e.subtitle.textContent = this.levelNames[this.currentLevel] + ' · ' + Math.ceil(this.remaining) + ' s'; e.play.textContent = '▶  ' + this.ui.resume; e.help.textContent = 'Ⅱ'; }
    showNotice(text, duration) { this.solarNodes.notice.textContent = text; this.solarNodes.notice.hidden = false; this.noticeTime = duration; }
    restartLevel(reason) { this.deaths++; this.beep(245, .45, 'triangle', 0, 65, .13); this.makeLevel(); this.resetControls(); this.player.vs = 3.5; this.showNotice(reason + ' · ' + this.ui.retry, 1.5); }
    completeLevel() { this.bank += this.earned + Math.ceil(this.remaining) * 10; this.totalGems += this.collected; this.earned = 0; [523, 659, 784, 1047].forEach((v, i) => this.beep(v, .35, 'sine', i * .11, v, .105)); if (this.currentLevel < 2) {
        this.currentLevel++;
        this.makeLevel();
        this.resetControls();
        this.player.vs = 4;
        this.showNotice('0' + (this.currentLevel + 1) + '  ·  ' + this.levelNames[this.currentLevel], 1.8);
        return;
    } this.gameMode = 'won'; this.signalActivity(false); this.resetControls(); const e = this.solarNodes; e.hud.hidden = true; e.controls.hidden = true; e.notice.hidden = true; e.menu.hidden = false; e.sound.hidden = false; e.title.textContent = this.ui.victory; e.subtitle.textContent = this.ui.level + ' 3 / 3  ·  ◆ ' + this.totalGems + ' ' + this.ui.crystals + '\n' + this.ui.score + ' ' + this.bank.toLocaleString() + '  ·  ↻ ' + this.deaths; e.play.textContent = '↻  ' + this.ui.play_again; e.help.textContent = '◆ ◆ ◆'; }
    physicsTick(dt) {
        const b = this.player;
        this.levelClock += dt;
        this.remaining -= dt;
        if (this.remaining <= 0) {
            this.restartLevel(this.ui.time + ' · 0 s');
            return;
        }
        this.moveObjects();
        if (b.ground)
            b.x += b.ground.dx;
        const prevS = b.s, prevX = b.x, prevY = b.y;
        let ix = (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0), forward = (this.isHeld('up') ? 1 : 0) - (this.isHeld('down') ? 1 : 0);
        const mag = Math.hypot(ix, forward);
        if (mag > 1) {
            ix /= mag;
            forward /= mag;
        }
        b.stun = Math.max(0, b.stun - dt);
        const force = (b.ground ? 29 : 13) * (b.stun > 0 ? .2 : 1);
        const drag = b.ground ? 2.35 : .45;
        if (b.ground) {
            b.coyote = .12;
            b.vs -= 10 * b.ground.rise / (b.ground.b - b.ground.a) * dt;
        }
        else
            b.coyote -= dt;
        if (ix * b.vx < 0)
            b.vx += ix * force * .85 * dt;
        if (forward * b.vs < 0)
            b.vs += forward * force * .85 * dt;
        b.vx += ix * force * dt;
        b.vs += forward * force * dt;
        b.vx *= Math.exp(-drag * dt);
        b.vs *= Math.exp(-drag * dt);
        const speed = Math.hypot(b.vx, b.vs);
        if (speed > 10.2) {
            b.vx *= 10.2 / speed;
            b.vs *= 10.2 / speed;
        }
        if (b.jump > 0 && b.coyote > 0) {
            b.vy = 8.15;
            b.ground = null;
            b.coyote = 0;
            b.jump = 0;
            this.beep(235, .17, 'sine', 0, 520, .075);
        }
        b.jump = Math.max(0, b.jump - dt);
        b.x += b.vx * dt;
        b.s += b.vs * dt;
        b.vy -= 22 * dt;
        b.y += b.vy * dt;
        const wasGround = b.ground;
        b.ground = null;
        let best = -Infinity;
        for (const p of this.platforms) {
            if (b.s < p.a - .035 || b.s > p.b + .035 || Math.abs(b.x - p.x) > p.w / 2 + .025)
                continue;
            const top = this.surfaceHeight(p, b.s) + this.radius, oldTop = this.surfaceHeight(p, Math.max(p.a, Math.min(p.b, prevS))) + this.radius;
            if (b.vy <= 0 && prevY >= oldTop - .11 && b.y <= top + (wasGround ? .09 : 0) && top > best) {
                best = top;
                b.ground = p;
            }
        }
        if (b.ground) {
            if (!wasGround && b.vy < -2.2)
                this.beep(145, .105, 'sine', 0, 72, Math.min(.13, -b.vy * .013));
            b.y = best;
            b.vy = 0;
        }
        for (const o of this.spinners) {
            const oy = this.surfaceHeight(o.p, o.s);
            if (b.y - this.radius > oy + .6 || b.y + this.radius < oy + .16 || b.stun > 0)
                continue;
            const dx = b.x - o.p.x, ds = b.s - o.s, co = Math.cos(o.angle), si = Math.sin(o.angle), along = Math.max(-o.len / 2, Math.min(o.len / 2, dx * co + ds * si)), nx = dx - along * co, ns = ds - along * si, dist = Math.hypot(nx, ns);
            if (dist < .65) {
                const sign = (-si * nx + co * ns) >= 0 ? 1 : -1, ux = dist > .001 ? nx / dist : -si * sign, us = dist > .001 ? ns / dist : co * sign;
                b.x += ux * (.67 - dist);
                b.s += us * (.67 - dist);
                const impulse = 5.3 + Math.abs(along * o.speed) * .65;
                b.vx = ux * impulse;
                b.vs = us * impulse;
                b.vy = 3.4;
                b.ground = null;
                b.coyote = 0;
                b.stun = .28;
                this.beep(160, .18, 'triangle', 0, 55, .14);
            }
        }
        for (const g of this.crystals) {
            if (g.taken)
                continue;
            const v = g.holder.position;
            if (Math.hypot(b.x - v.x, b.s - g.s, b.y - v.y) < 1.04) {
                g.taken = true;
                g.holder.visible = false;
                this.collected++;
                this.earned += 100;
                this.beep(880, .13);
                this.beep(1320, .19, 'sine', .065);
                this.showNotice('◆  +100', .55);
            }
        }
        const dx = b.x - prevX, ds = b.s - prevS, d = Math.hypot(dx, ds);
        if (d > .00001) {
            this.rollAxis.set(-ds / d, 0, -dx / d);
            this.ball.rotateOnWorldAxis(this.rollAxis, d / this.radius);
        }
        if (b.y < -6 || b.s < -9) {
            this.restartLevel('↓');
            return;
        }
        if (Math.abs(b.s - this.finish) < .72 && Math.abs(b.x) < 1.55 && b.y > this.endPlatform.y && b.y < this.endPlatform.y + 3.4)
            this.completeLevel();
    }
    advanceGame(dt) { if (this.gameMode === 'pause')
        return; this.visualTime += dt; if (this.gameMode === 'play') {
        if (this.noticeTime > 0) {
            this.noticeTime -= dt;
            if (this.noticeTime <= 0)
                this.solarNodes.notice.hidden = true;
        }
        const count = Math.max(1, Math.ceil(dt * 120));
        for (let i = 0; i < count && this.gameMode === 'play'; i++)
            this.physicsTick(dt / count);
        this.refreshHud();
    }
    else {
        this.levelClock += dt;
        this.moveObjects();
        this.ball.rotation.y += dt * .45;
    } this.syncView(false, dt); }
    refreshHud() { const e = this.solarNodes; e.level.textContent = '0' + (this.currentLevel + 1) + ' / 03'; e.timer.textContent = Math.max(0, Math.ceil(this.remaining)) + 's'; e.timer.style.color = this.remaining < 11 ? '#ff7884' : '#fff'; e.gems.textContent = '◆ ' + this.collected + ' / ' + this.crystals.length; e.score.textContent = String(this.bank + this.earned).padStart(5, '0'); e.progress.style.width = Math.min(100, Math.max(0, this.player.s / this.finish * 100)) + '%'; e.speed.textContent = String(Math.round(Math.hypot(this.player.vx, this.player.vs) * 3.6)); }
    syncView(snap, dt = 0) {
        const b = this.player;
        this.ball.position.set(b.x, b.y, -b.s);
        this.ballGlow.position.copy(this.ball.position);
        this.ballLight.position.copy(this.ball.position);
        this.ballLight.position.y += .35;
        this.ballGlow.scale.setScalar(2.3 + .12 * Math.sin(this.visualTime * 4));
        const nearest = this.crystals.filter(g => !g.taken).sort((a, c) => Math.abs(a.s - b.s) - Math.abs(c.s - b.s));
        this.bonusLights.forEach((l, i) => { l.visible = !!nearest[i]; if (nearest[i])
            l.position.copy(nearest[i].holder.position); });
        this.sun.position.set(b.x - 9, 18, -b.s + 1);
        this.sun.target.position.set(b.x, 0, -b.s - 9);
        const menu = this.gameMode === 'menu', portrait = this.camera.aspect < .9, dist = portrait ? 8.7 : 7.1, lookY = Math.max(-1, b.y);
        const desired = this.cameraGoal.set(b.x * .88, lookY + (menu ? 3.2 : 4.1), -b.s + dist);
        this.camera.position.lerp(desired, snap ? 1 : 1 - Math.exp(-dt * 7.6));
        this.lookPoint.set(b.x + b.vx * .13, lookY + (menu ? 1.15 : -.35), -b.s - (menu ? 4 : 3.6));
        this.camera.lookAt(this.lookPoint);
        this.camera.rotateZ(-b.vx * .008);
        this.planet.position.set(this.camera.position.x + (portrait ? 13 : 24), this.camera.position.y + 7, this.camera.position.z - 56);
        this.planet.rotation.y = this.visualTime * .025;
    }
    fitScene() { if (!this.renderer || this.disposedGame)
        return; const w = this.solarNodes.stage.clientWidth, h = this.solarNodes.stage.clientHeight; if (w <= 0 || h <= 0)
        return; this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w / h < .7 ? 70 : 57; this.camera.updateProjectionMatrix(); if (this.player) {
        this.syncView(true);
        this.renderer.render(this.scene, this.camera);
    } }
    onDispose() { this.localeDisposed = true; this.disposedGame = true; cancelAnimationFrame(this.frameId); this.resizeGame?.disconnect(); this.listeners?.forEach(fn => fn()); this.signalActivity(false); if (this.audio && this.audio.state !== 'closed')
        this.audio.close().catch(() => { }); if (this.scene)
        this.releaseObjects(this.scene); this.sun?.shadow?.dispose(); this.skyTexture?.dispose(); this.glowTexture?.dispose(); if (this.renderer) {
        this.renderer.dispose();
        this.renderer.domElement.remove();
    } }
}
