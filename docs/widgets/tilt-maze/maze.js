class TiltMaze extends ControllerInstance {
  settings = {defaultSize: 'dashboard', sizeOptions: []};
  physicsStep = 1 / 120;
  radius = .22;
  maximumTilt = .29;
  maximumSpeed = 5.2;
  directions = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1]
  };
  directionButtons = {left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown'};

  ui = {
    "course": "Course",
    "course_unavailable": "Course unavailable",
    "down": "Down",
    "drag_the_board_or_hold_the_arrow_buttons": "Drag the board or hold the arrow buttons.",
    "goal_reached": "Goal reached.",
    "hold_your_device_still_to_recenter": "Hold your device still to recenter.",
    "left": "Left",
    "maze_board": "Maze board",
    "motion_sensor_unavailable_use_touch_or_the_arrows": "Motion sensor unavailable. Use touch or the arrows.",
    "recenter": "Recenter",
    "restart_current_course": "Restart current course",
    "right": "Right",
    "tilt": "Tilt",
    "tilt_your_device_to_guide_the_marble": "Tilt your device to guide the marble.",
    "up": "Up"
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
    this.widgetStarted = true;
    return this.startWidget();
  }
  async startWidget() {
    const field = name => this.field(name).get();
    this.canvas = field('board');
    this.ctx = this.canvas.getContext('2d');
    this.status = field('status');
    this.tiltButton = field('tilt');
    this.centerButton = field('center');
    this.hint = field('hint');
    this.text = {
      course: this.ui.course, unavailable: this.ui.course_unavailable,
      tilt: this.ui.tilt, recenter: this.ui.recenter, restart: this.ui.restart_current_course,
      hint: this.ui.drag_the_board_or_hold_the_arrow_buttons,
      active: this.ui.tilt_your_device_to_guide_the_marble,
      waiting: this.ui.hold_your_device_still_to_recenter,
      denied: this.ui.motion_sensor_unavailable_use_touch_or_the_arrows,
      board: this.ui.maze_board, reached: this.ui.goal_reached,
      directions: [this.ui.left, this.ui.right, this.ui.up, this.ui.down]
    };
    this.canvas.setAttribute('aria-label', this.text.board);
    this.tiltButton.textContent = this.text.tilt;
    this.centerButton.textContent = this.text.recenter;
    field('reset').setAttribute('aria-label', this.text.restart);
    field('reset').title = this.text.restart;
    Object.keys(this.directionButtons).forEach((name, index) => {
      field(name).setAttribute('aria-label', this.text.directions[index]);
    });
    this.hint.textContent = this.text.hint;
    this.keys = new Set();
    this.pointers = new Map();
    this.cleanups = [];
    this.active = !document.hidden;
    this.playing = false;
    this.tilt = [0, 0];
    this.sensorTilt = [0, 0];
    this.spin = [0, 0, 0, 1];
    this.stage = 0;
    this.accumulator = 0;
    this.abort = new AbortController();
    if (!this.ctx) {
      this.status.textContent = this.text.unavailable;
      return;
    }

    try {
      const base = this.context?.componentId || (typeof componentId === 'string' ? componentId : undefined);
      if (!base) throw new Error('Missing maze component URL');
      const response = await fetch(new URL('levels.json', new URL(base, document.baseURI)), {signal: this.abort.signal});
      if (!response.ok) throw new Error('Could not load maze courses');
      const levels = await response.json();
      if (!Array.isArray(levels) || !levels.length || levels.some(grid =>
        !Array.isArray(grid) || !grid.length || grid.some(row => typeof row !== 'string' || row.length !== grid[0].length) ||
        !grid.some(row => row.includes('S')) || !grid.some(row => row.includes('G')))) {
        throw new Error('Invalid maze courses');
      }
      this.levels = levels;
    } catch {
      if (!this.closed) this.status.textContent = this.text.unavailable;
      return;
    }
    if (this.closed) return;

    for (const [name, key] of Object.entries(this.directionButtons)) {
      const button = field(name);
      this.listen(button, 'pointerdown', event => {
        if (event.button !== 0) return;
        this.unlockSound();
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.pointers.set(event.pointerId, this.directions[key]);
        this.startLoop();
      });
      this.listen(button, 'click', event => {
        if (event.detail !== 0 || !this.active) return;
        this.unlockSound();
        this.impulse = {direction: this.directions[key], expires: performance.now() + 220};
        this.startLoop();
      });
    }
    this.listen(this.canvas, 'pointerdown', event => {
      if (event.button !== 0 || this.drag) return;
      this.canvas.focus({preventScroll: true});
      this.unlockSound();
      this.canvas.setPointerCapture(event.pointerId);
      this.drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    });
    this.listen(this.canvas, 'pointermove', event => {
      if (this.drag?.id !== event.pointerId) return;
      const length = Math.max(34, Math.min(this.width, this.height) * .17);
      this.pointers.set(event.pointerId, [
        (event.clientX - this.drag.x) / length, (event.clientY - this.drag.y) / length
      ]);
      this.startLoop();
    });
    const release = event => {
      this.pointers.delete(event.pointerId);
      if (this.drag?.id === event.pointerId) this.drag = null;
    };
    for (const element of [this.canvas, ...Object.keys(this.directionButtons).map(field)]) {
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) this.listen(element, event, release);
    }
    this.listen(window, 'keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey ||
          /^(INPUT|SELECT|TEXTAREA)$/.test(event.composedPath()[0]?.tagName)) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (!Object.prototype.hasOwnProperty.call(this.directions, key) || !this.active) return;
      event.preventDefault();
      this.keys.add(key);
      if (!event.repeat) this.unlockSound();
      this.startLoop();
    });
    this.listen(window, 'keyup', event => this.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
    this.listen(window, 'blur', () => this.clearControls());
    this.listen(window, 'deviceorientation', event => this.handleOrientation(event));
    this.listen(window, 'orientationchange', () => this.recenter());
    if (typeof window.screen.orientation?.addEventListener === 'function') {
      this.listen(window.screen.orientation, 'change', () => this.recenter());
    }
    this.listen(this.tiltButton, 'click', () => this.toggleTilt());
    this.listen(this.centerButton, 'click', () => this.recenter());
    this.listen(field('reset'), 'click', () => {
      this.recenter();
      this.reset();
    });
    this.listen(document, 'visibilitychange', () => {
      this.active = !document.hidden;
      if (this.active) {
        this.recenter();
        this.startLoop();
      } else {
        this.clearControls();
        this.stopLoop();
      }
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.reset();
    this.resize();
    this.startLoop();
  }

  listen(target, event, callback) {
    target.addEventListener(event, callback);
    this.cleanups.push(() => target.removeEventListener(event, callback));
  }

  clearControls() {
    this.keys.clear();
    this.pointers.clear();
    this.drag = null;
    this.impulse = null;
  }

  async toggleTilt() {
    if (this.sensorPending) return;
    this.unlockSound();
    if (this.sensorEnabled) {
      this.sensorEnabled = false;
      this.recenter();
    } else {
      const Orientation = window.DeviceOrientationEvent;
      if (!Orientation) {
        this.hint.textContent = this.text.denied;
        return;
      }
      if (typeof Orientation.requestPermission === 'function') {
        this.sensorPending = true;
        let permission;
        try { permission = await Orientation.requestPermission(); } catch {}
        this.sensorPending = false;
        if (this.closed) return;
        if (permission !== 'granted') {
          this.hint.textContent = this.text.denied;
          return;
        }
      }
      this.sensorEnabled = true;
      this.recenter();
    }
    this.tiltButton.setAttribute('aria-pressed', String(this.sensorEnabled));
    this.centerButton.hidden = !this.sensorEnabled;
  }

  recenter() {
    clearTimeout(this.sensorTimeout);
    this.neutral = null;
    this.sensorAngle = null;
    this.sensorTilt = [0, 0];
    this.hint.textContent = this.sensorEnabled ? this.text.waiting : this.text.hint;
    if (this.sensorEnabled) {
      this.sensorTimeout = setTimeout(() => {
        if (this.sensorEnabled && !this.neutral) this.hint.textContent = this.text.denied;
      }, 1800);
    }
    this.startLoop();
  }

  handleOrientation(event) {
    if (!this.sensorEnabled || !this.active || !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    const degrees = window.screen.orientation?.angle ?? window.orientation ?? 0;
    const angle = degrees * Math.PI / 180;
    const beta = event.beta * Math.PI / 180;
    const gamma = event.gamma * Math.PI / 180;
    const horizontal = Math.cos(beta) * Math.sin(gamma);
    const vertical = Math.sin(beta);
    const x = horizontal * Math.cos(angle) + vertical * Math.sin(angle);
    const y = vertical * Math.cos(angle) - horizontal * Math.sin(angle);
    if (!this.neutral || this.sensorAngle !== degrees) {
      clearTimeout(this.sensorTimeout);
      this.sensorAngle = degrees;
      this.neutral = [x, y];
      this.signalActivity(true);
      this.sensorTilt = [0, 0];
      this.hint.textContent = this.text.active;
      return;
    }
    this.sensorTilt = [x - this.neutral[0], y - this.neutral[1]].map(delta =>
      Math.sign(delta) * Math.max(0, Math.abs(delta) - .018) * 1.15
    );
    this.lastOrientationEvent = performance.now();
    this.startLoop();
  }

  reset() {
    this.grid = this.levels[this.stage];
    this.rows = this.grid.length;
    this.columns = this.grid[0].length;
    const startRow = this.grid.findIndex(row => row.includes('S'));
    const finishRow = this.grid.findIndex(row => row.includes('G'));
    this.ball = {x: this.grid[startRow].indexOf('S') + .5, y: startRow + .5, vx: 0, vy: 0};
    this.goal = [this.grid[finishRow].indexOf('G') + .5, finishRow + .5];
    this.sink = 0;
    this.tilt = [0, 0];
    this.spin = [0, 0, 0, 1];
    this.clearControls();
    this.status.textContent = this.text.course + ' ' + (this.stage + 1) + ' / ' + this.levels.length;
    this.geometry = this.prepareGeometry();
    this.draw();
  }

  signalActivity(playing) {
    if (playing === this.playing) return;
    this.playing = playing;
    this.setGameActive?.(playing);
  }

  startLoop() {
    if (this.frame || !this.active || this.closed) return;
    this.lastFrame = null;
    const tick = time => {
      this.frame = null;
      if (!this.active || this.closed) return;
      const target = this.targetTilt(time);
      if (this.lastFrame !== null) {
        this.accumulator = Math.min(this.accumulator + (time - this.lastFrame) / 1000, .05);
        while (this.accumulator >= this.physicsStep) {
          this.advance(this.physicsStep, target);
          this.accumulator -= this.physicsStep;
        }
      }
      const waking = this.lastFrame === null;
      this.lastFrame = time;
      this.draw();
      if (this.sink || Math.hypot(...target) > .001 || Math.hypot(...this.tilt) > .001 ||
          Math.hypot(this.ball.vx, this.ball.vy) > .003) {
        if (waking) this.signalActivity(true);
        this.frame = requestAnimationFrame(tick);
      } else {
        // A calibrated tilt session stays active when the ball comes to rest.
        this.signalActivity(Boolean(this.sensorEnabled && this.neutral));
        this.ball.vx = this.ball.vy = 0;
        this.accumulator = 0;
      }
    };
    this.frame = requestAnimationFrame(tick);
  }

  stopLoop() {
    this.signalActivity(false);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.accumulator = 0;
  }

  targetTilt(now) {
    const controls = [...this.keys].map(key => this.directions[key]).concat([...this.pointers.values()]);
    if (this.impulse?.expires > now) controls.push(this.impulse.direction);
    let x = 0, y = 0;
    if (controls.length || this.drag) {
      for (const direction of controls) { x += direction[0]; y += direction[1]; }
      x *= this.maximumTilt;
      y *= this.maximumTilt;
    } else if (this.sensorEnabled && now - this.lastOrientationEvent < 800) {
      [x, y] = this.sensorTilt;
    }
    const scale = Math.min(1, this.maximumTilt / Math.max(.001, Math.hypot(x, y)));
    return [x * scale, y * scale];
  }

  advance(dt, target) {
    const blend = 1 - Math.exp(-dt * 12);
    this.tilt[0] += (target[0] - this.tilt[0]) * blend;
    this.tilt[1] += (target[1] - this.tilt[1]) * blend;
    if (this.sink) {
      this.sink += dt;
      if (this.sink >= .48) {
        this.stage = (this.stage + 1) % this.levels.length;
        this.reset();
      }
      return;
    }
    // Project gravity onto the very same rotated plane that is drawn on screen.
    const [across, down] = this.tilt;
    const gravity = 21;
    const drag = Math.exp(-dt * 1.05);
    const ball = this.ball;
    ball.vx = (ball.vx + gravity * Math.sin(across) * Math.cos(down) * dt) * drag;
    ball.vy = (ball.vy + gravity * Math.sin(down) * dt) * drag;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > this.maximumSpeed) {
      ball.vx *= this.maximumSpeed / speed;
      ball.vy *= this.maximumSpeed / speed;
    }
    const oldX = ball.x, oldY = ball.y;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    this.resolveContacts();
    this.rotateMarble(ball.x - oldX, ball.y - oldY);
    if (Math.hypot(ball.x - this.goal[0], ball.y - this.goal[1]) < .27) {
      this.sink = dt;
      this.status.textContent = this.text.reached;
      this.chime();
    }
  }

  isWall(x, y) {
    return !this.grid[y]?.[x] || this.grid[y][x] === '#';
  }

  resolveContacts() {
    const {ball, radius} = this;
    // At 120 Hz the ball moves under one quarter of its own radius per step.
    // Iterating the nearby squares resolves simultaneous corner contacts.
    for (let pass = 0; pass < 3; pass++) {
      const left = Math.floor(ball.x - radius), right = Math.floor(ball.x + radius);
      const top = Math.floor(ball.y - radius), bottom = Math.floor(ball.y + radius);
      let touched = false;
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          if (!this.isWall(x, y)) continue;
          let nx = ball.x - Math.max(x, Math.min(x + 1, ball.x));
          let ny = ball.y - Math.max(y, Math.min(y + 1, ball.y));
          const distance = Math.hypot(nx, ny);
          if (distance >= radius) continue;
          let depth = radius - distance;
          if (distance > 1e-8) {
            nx /= distance;
            ny /= distance;
          } else {
            const exits = [ball.x - x, x + 1 - ball.x, ball.y - y, y + 1 - ball.y];
            const side = exits.indexOf(Math.min(...exits));
            [nx, ny] = [[-1, 0], [1, 0], [0, -1], [0, 1]][side];
            depth += exits[side];
          }
          touched = true;
          ball.x += nx * (depth + 1e-5);
          ball.y += ny * (depth + 1e-5);
          const impact = ball.vx * nx + ball.vy * ny;
          if (impact >= 0) continue;
          const restitution = impact < -.65 ? .26 : 0;
          ball.vx -= (1 + restitution) * impact * nx;
          ball.vy -= (1 + restitution) * impact * ny;
        }
      }
      if (!touched) break;
    }
  }

  rotateMarble(dx, dy) {
    const distance = Math.hypot(dx, dy);
    if (distance < 1e-7) return;
    const half = distance / (2 * this.radius);
    const x = -dy / distance * Math.sin(half);
    const y = dx / distance * Math.sin(half);
    const w = Math.cos(half);
    const [qx, qy, qz, qw] = this.spin;
    const q = [w * qx + x * qw + y * qz, w * qy + y * qw - x * qz,
      w * qz + x * qy - y * qx, w * qw - x * qx - y * qy];
    const norm = Math.hypot(...q);
    this.spin = q.map(value => value / norm);
  }

  prepareGeometry() {
    const faces = [], openTiles = [];
    const add = (points, color, edge) => faces.push({points, color, edge});
    const height = .42;
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        const r = x + 1, b = y + 1;
        if (!this.isWall(x, y)) {
          openTiles.push([x, y]);
          continue;
        }
        const color = ['#345b5f', '#395f60', '#3b6262'][(x * 11 + y * 7) % 3];
        add([[x, y, height], [r, y, height], [r, b, height], [x, b, height]], color, '#587b77');
        if (y === 0 || !this.isWall(x, y - 1)) add([[x, y, 0], [r, y, 0], [r, y, height], [x, y, height]], '#28484d');
        if (y === this.rows - 1 || !this.isWall(x, y + 1)) add([[r, b, 0], [x, b, 0], [x, b, height], [r, b, height]], '#173139');
        if (x === 0 || !this.isWall(x - 1, y)) add([[x, b, 0], [x, y, 0], [x, y, height], [x, b, height]], '#234048');
        if (x === this.columns - 1 || !this.isWall(x + 1, y)) add([[r, y, 0], [r, b, 0], [r, b, height], [r, y, height]], '#203740');
      }
    }
    const [left, top, right, bottom] = [-.12, -.12, this.columns + .12, this.rows + .12];
    const base = {
      top: [[left, top, 0], [right, top, 0], [right, bottom, 0], [left, bottom, 0]],
      front: [[right, bottom, -.27], [left, bottom, -.27], [left, bottom, 0], [right, bottom, 0]],
      left: [[left, bottom, -.27], [left, top, -.27], [left, top, 0], [left, bottom, 0]],
      right: [[right, top, -.27], [right, bottom, -.27], [right, bottom, 0], [right, top, 0]]
    };
    return {faces, openTiles, base};
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(bounds.width * ratio), pixelHeight = Math.round(bounds.height * ratio);
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    this.width = bounds.width;
    this.height = bounds.height;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.draw();
  }

  projector() {
    const [across, down] = this.tilt;
    const ca = Math.cos(across), sa = Math.sin(across);
    const cd = Math.cos(down), sd = Math.sin(down);
    const pitch = .52;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const halfColumns = this.columns / 2, halfRows = this.rows / 2;
    const x0 = this.width / 2, y0 = this.height * .49;
    const scale = Math.min(this.width / (this.columns + 1.4), this.height / (this.rows + .55));
    return (boardX, boardY, height = 0) => {
      const x = boardX - halfColumns, y = boardY - halfRows;
      const horizontal = x * ca + height * sa;
      const rolledHeight = height * ca - x * sa;
      const vertical = y * cd + rolledHeight * sd;
      const flatHeight = rolledHeight * cd - y * sd;
      const depth = flatHeight * cp + vertical * sp;
      const perspective = 23 / (23 - depth);
      return {x: x0 + horizontal * scale * perspective,
        y: y0 + (vertical * cp - flatHeight * sp) * scale * perspective, depth};
    };
  }

  polygon(points, color, edge) {
    const {ctx} = this;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = .58;
      ctx.stroke();
    }
  }

  circleOnPlane(project, x, y, radius, height, count = 24) {
    return Array.from({length: count}, (_, i) => {
      const angle = i * Math.PI * 2 / count;
      return project(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, height);
    });
  }

  draw() {
    if (!this.geometry || !this.width) return;
    const {ctx, ball, goal} = this;
    const project = this.projector();
    const points = vertices => vertices.map(vertex => project(...vertex));
    const front = p => (p[1].x - p[0].x) * (p[2].y - p[0].y) - (p[1].y - p[0].y) * (p[2].x - p[0].x) > 0;
    ctx.clearRect(0, 0, this.width, this.height);
    const base = this.geometry.base;
    ctx.save();
    ctx.shadowColor = '#000a';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    this.polygon(points(base.top), '#10272d');
    ctx.restore();
    for (const [face, color] of [['left', '#152b33'], ['right', '#12262d'], ['front', '#0d2028']]) {
      const projected = points(base[face]);
      if (front(projected)) this.polygon(projected, color, '#345150');
    }
    const floor = ctx.createLinearGradient(0, 0, this.width * .78, this.height);
    floor.addColorStop(0, '#2b5052');
    floor.addColorStop(1, '#142f37');
    this.polygon(points(base.top), floor, '#567674');
    for (const [x, y] of this.geometry.openTiles) {
      const r = x + 1, b = y + 1;
      this.polygon(points([[x, y], [r, y], [r, b], [x, b]]), '#233f4217', '#8ba7a115');
      this.polygon(this.circleOnPlane(project, x + .5, y + .5, .027, .005, 8), '#bcd4bf37');
    }
    this.polygon(this.circleOnPlane(project, ...goal, .39, .012), '#ba8553', '#f7d9a8');
    this.polygon(this.circleOnPlane(project, ...goal, .32, .015), '#0a171e');
    this.polygon(this.circleOnPlane(project, ...goal, .11, .016), '#513330');
    const sink = Math.min(1, this.sink / .36);
    const bx = ball.x + (goal[0] - ball.x) * sink, by = ball.y + (goal[1] - ball.y) * sink;
    const shadow = project(bx + .06, by + .085, .01);
    if (sink < .85) {
      const shade = Math.max(3, Math.hypot(project(bx + .33, by).x - shadow.x, project(bx + .33, by).y - shadow.y));
      const ink = ctx.createRadialGradient(shadow.x, shadow.y, 0, shadow.x, shadow.y, shade);
      ink.addColorStop(0, '#050e18bf');
      ink.addColorStop(1, '#050e1800');
      this.polygon(this.circleOnPlane(project, bx + .06, by + .075, .32, .02), ink);
    }

    const visible = [];
    for (const face of this.geometry.faces) {
      const polygon = points(face.points);
      if (front(polygon)) visible.push({...face, polygon, depth: polygon.reduce((sum, p) => sum + p.depth, 0) / polygon.length});
    }
    if (sink < 1) {
      const height = this.radius * (1 - 1.55 * sink);
      visible.push({marble: {x: bx, y: by, height, scale: 1 - sink * .45},
        depth: project(bx, by, height).depth});
    }
    visible.sort((a, b) => a.depth - b.depth);
    for (const item of visible) {
      if (item.marble) this.drawMarble(project, item.marble);
      else this.polygon(item.polygon, item.color, item.edge);
    }
  }

  drawMarble(project, {x, y, height, scale}) {
    const {ctx} = this;
    const radius = this.radius * scale;
    const center = project(x, y, height);
    const outer = project(x + radius, y, height);
    const pixelRadius = Math.max(1, Math.hypot(outer.x - center.x, outer.y - center.y));
    const gradient = ctx.createRadialGradient(center.x - pixelRadius * .36, center.y - pixelRadius * .45,
      pixelRadius * .02, center.x, center.y, pixelRadius * 1.08);
    gradient.addColorStop(0, '#fffbea');
    gradient.addColorStop(.21, '#ffe4aa');
    gradient.addColorStop(.56, '#d89959');
    gradient.addColorStop(.8, '#9e573b');
    gradient.addColorStop(1, '#3c2938');
    ctx.save();
    ctx.beginPath();
    ctx.arc(center.x, center.y, pixelRadius, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.clip();
    this.drawMarbleVein(project, x, y, height, radius, center.depth, 0, '#a65b3680', pixelRadius * .16);
    this.drawMarbleVein(project, x, y, height, radius, center.depth, .13, '#ffe2a37d', pixelRadius * .085);
    ctx.restore();
    ctx.fillStyle = '#fff9eac9';
    ctx.beginPath();
    ctx.ellipse(center.x - pixelRadius * .30, center.y - pixelRadius * .43,
      pixelRadius * .17, pixelRadius * .09, -.38, 0, Math.PI * 2);
    ctx.fill();
  }

  drawMarbleVein(project, x, y, height, radius, depth, offset, color, width) {
    const {ctx} = this;
    const [qx, qy, qz, qw] = this.spin;
    let previousVisible = false;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const angle = i / 48 * 2 * Math.PI;
      const vz = .23 * Math.sin(2 * angle + .4) + offset;
      const across = Math.sqrt(1 - vz * vz);
      const vx = Math.cos(angle) * across, vy = Math.sin(angle) * across;
      const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
      const rx = vx + qw * tx + qy * tz - qz * ty;
      const ry = vy + qw * ty + qz * tx - qx * tz;
      const rz = vz + qw * tz + qx * ty - qy * tx;
      const mark = project(x + rx * radius, y + ry * radius, height + rz * radius);
      const visible = mark.depth > depth + .02;
      if (visible && previousVisible) ctx.lineTo(mark.x, mark.y);
      else if (visible) ctx.moveTo(mark.x, mark.y);
      previousVisible = visible;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(.5, width);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  unlockSound() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      this.audio ||= new Audio();
      this.audio.resume().catch(() => {});
    } catch {}
  }

  chime() {
    if (this.audio?.state !== 'running') return;
    const now = this.audio.currentTime;
    for (const [i, hz] of [523, 784].entries()) {
      const oscillator = this.audio.createOscillator(), gain = this.audio.createGain(), at = now + i * .14;
      oscillator.frequency.value = hz;
      gain.gain.setValueAtTime(.06, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + .24);
      oscillator.connect(gain);
      gain.connect(this.audio.destination);
      oscillator.start(at);
      oscillator.stop(at + .25);
    }
  }

  onDispose() {
    this.localeDisposed = true;
    if (!this.widgetStarted) return;

    this.closed = true;
    this.abort?.abort();
    clearTimeout(this.sensorTimeout);
    this.stopLoop();
    this.resizeObserver?.disconnect();
    for (const cleanup of this.cleanups || []) cleanup();
    this.audio?.close().catch(() => {});
  }
}
