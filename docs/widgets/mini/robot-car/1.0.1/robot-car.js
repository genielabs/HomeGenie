class MiniRobotCar extends ControllerInstance {
  settings = {
    defaultSize: 'dashboard',
    sizeOptions: [],
    boundModules: {
      motion: {label: 'Drive controller (MT1 / ST1)', labelKey: 'drive_controller_mt1_st1', typeFilter: 'Motor', fieldFilter: 'Widget.Preference.AutoHome'},
      camera: {label: 'Onboard camera', labelKey: 'onboard_camera', typeFilter: 'Sensor,VideoInput',
        fieldFilter: 'Image.Resolution,VideoInput.ImageFeed', includeDomains: 'Media.Video'}
    }
  };

  el(name) {
    return this.field(name).get();
  }

  ui = {
    "arm": "Arm",
    "arm_and_gripper": "Arm and gripper",
    "arm_command_failed": "Arm command failed.",
    "arm_status_unavailable": "Arm status unavailable",
    "base": "Base",
    "camera_disabled": "Camera disabled",
    "camera_feed_delayed": "Camera feed delayed",
    "camera_paused": "Camera paused",
    "camera_settings": "Camera settings",
    "checking_arm_servos": "Checking arm servos…",
    "connecting_to_camera": "Connecting to camera…",
    "cruise": "Cruise",
    "decrease_gripper_position_by_5": "Decrease gripper position by 5%",
    "drive": "Drive",
    "drive_command_failed": "Drive command failed.",
    "drive_controller_mt1_st1": "Drive controller (MT1 / ST1)",
    "drive_controller_unavailable": "Drive controller unavailable.",
    "drive_controls": "Drive controls",
    "drive_ready": "Drive ready",
    "elbow": "Elbow",
    "fast": "Fast",
    "forward": "Forward",
    "full_speed": "Full speed",
    "gamepad": "Gamepad",
    "gamepad_access_is_unavailable_in_this_browser": "Gamepad access is unavailable in this browser.",
    "gamepad_ready": "Gamepad ready",
    "gripper": "Gripper",
    "gripper_less": "Gripper −",
    "gripper_more": "Gripper +",
    "increase_gripper_position_by_5": "Increase gripper position by 5%",
    "left": "Left",
    "movement": "Movement",
    "no_arm_servos_found_on_this_mini": "No arm servos found on this Mini",
    "no_camera_signal": "No camera signal",
    "no_reply_from_the_drive_controller": "No reply from the drive controller.",
    "offline": "Offline",
    "onboard_camera": "Onboard camera",
    "precision": "Precision",
    "reverse": "Reverse",
    "right": "Right",
    "robot_car_controls": "Robot Car controls",
    "robot_car_dashboard": "Robot Car dashboard",
    "robot_car_did_not_respond": "Robot Car did not respond.",
    "select_mt1_or_st1": "Select MT1 or ST1",
    "select_a_mini": "Select a Mini",
    "select_a_camera": "Select a camera",
    "select_a_drive_controller": "Select a drive controller",
    "select_a_drive_controller_caption": "Select a drive controller.",
    "slow": "Slow",
    "some_arm_servos_are_unavailable": "Some arm servos are unavailable",
    "speed": "Speed",
    "speed_1_precision": "Speed 1: Precision",
    "speed_2_slow": "Speed 2: Slow",
    "speed_3_cruise": "Speed 3: Cruise",
    "speed_4_fast": "Speed 4: Fast",
    "speed_5_full_speed": "Speed 5: Full speed",
    "view_from_the_robot_car": "View from the Robot Car",
    "waiting_for_camera": "Waiting for camera",
    "waiting_for_gamepad": "Waiting for gamepad",
    "wrist": "Wrist"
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
  startWidget() {
    this.listeners = new AbortController();
    const listen = (element, type, fn) => element.addEventListener(type, fn, {signal: this.listeners.signal});
    this.directions = {forward: ['MT1', 1], reverse: ['MT1', -1], left: ['ST1', -1], right: ['ST1', 1]};
    this.offline = navigator.onLine === false;
    this.initDrive();
    this.initArm(listen);
    listen(this.el('camera_settings'), 'click', () => {
      const camera = this.cameraModule;
      if (camera) this.showSettings?.(camera.id, {adapterId: camera.adapterId});
    });
    this.readBindings();
    for (const [name, [axis, sign]] of Object.entries(this.directions)) {
      const button = this.el('drive_' + name);
      listen(button, 'pointerdown', event => {
        if (event.button !== 0 || !this.driveReady()) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.setDrivePointer(event.pointerId, axis, sign);
      });
      listen(button, 'lostpointercapture', event => this.releaseDrivePointer(event.pointerId));
      listen(button, 'contextmenu', event => event.preventDefault());
      const keyOwner = 'key-' + name;
      listen(button, 'keydown', event => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) this.setDrivePointer(keyOwner, axis, sign);
      });
      listen(button, 'keyup', event => {
        if (event.key === ' ' || event.key === 'Enter') this.releaseDrivePointer(keyOwner);
      });
      listen(button, 'blur', () => this.releaseDrivePointer(keyOwner));
    }
    for (const type of ['pointerup', 'pointercancel']) {
      listen(window, type, event => this.releaseDrivePointer(event.pointerId));
    }
    for (const speed of this.driveRanges.keys()) {
      listen(this.el('speed_' + speed), 'click', () => this.setDriveSpeed(speed));
    }
    const toggleGamepad = () => {
      if (typeof navigator.getGamepads !== 'function') {
        this.showNotice(this.ui.gamepad_access_is_unavailable_in_this_browser);
        return;
      }
      this.enableDriveGamepad(!this.drive.gamepadEnabled);
    };
    for (const field of ['gamepad', 'arm_gamepad']) listen(this.el(field), 'click', toggleGamepad);
    // YoT also turns A/B and D-pad presses into synthetic navigation events.
    // Consume those events while this controller owns that pad.
    const navigationButtons = {Enter: 0, Escape: 1, ArrowUp: 12, ArrowDown: 13, ArrowLeft: 14, ArrowRight: 15};
    const interceptNavigation = event => {
      if (event.isTrusted || !this.drive.gamepadEnabled || this.drive.padIndex == null) return;
      const index = event.type === 'click' && event.detail === 0 ? 0 : navigationButtons[event.key];
      if (index == null || !navigator.getGamepads()[this.drive.padIndex]?.buttons[index]?.pressed) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    for (const type of ['keydown', 'click']) {
      window.addEventListener(type, interceptNavigation, {capture: true, signal: this.listeners.signal});
    }
    listen(document, 'visibilitychange', () => {
      if (!document.hidden) this.readBindings();
      this.refreshCamera();
    });
    listen(window, 'pagehide', () => this.updateCamera(this.cameraModule, false));
    listen(window, 'pageshow', () => this.readBindings());
    listen(window, 'offline', () => {
      this.offline = true;
      this.stopDrive();
      this.updateArmBinding();
      this.refreshCamera();
    });
    listen(window, 'online', () => { this.offline = false; this.readBindings(); });
  }

  identity(module) {
    const id = module?.id || '';
    const separator = id.lastIndexOf(':');
    return {
      domain: module?.domain || (separator >= 0 ? id.slice(0, separator) : ''),
      address: module?.address || (separator >= 0 ? id.slice(separator + 1) : '')
    };
  }

  readBindings() {
    const selected = this.getBoundModule('motion');
    const {domain, address} = this.identity(selected);
    const valid = /(?:^|\.)Automation\.Components$/i.test(domain) && ['MT1', 'ST1'].includes(address);
    const module = valid ? selected : null;
    if (this.motion && (this.motion.id !== module?.id || this.motion.adapterId !== module?.adapterId)) {
      this.disposeDrive();
      this.initDrive();
    }
    this.motion = module;
    this.updateArmBinding();
    this.invalidMotion = selected && !valid;
    const camera = this.getBoundModule('camera');
    this.el('camera_settings').hidden = !camera || typeof this.showSettings !== 'function';
    if (this.cameraModule !== camera) {
      this.cameraSubscription?.unsubscribe();
      this.cameraModule = camera;
      if (camera) this.cameraSubscription = this.subscribe(camera, () => this.refreshCamera());
    }
    this.refreshCamera();
    this.driveStateChanged();
  }

  refreshCamera() {
    this.updateCamera(this.cameraModule, !document.hidden && !this.offline);
  }

  driveReady() {
    return Boolean(this.motion && !this.offline && !this.closed);
  }

  driveStateChanged() {
    if (this.closed) return;
    const d = this.drive;
    this.el('drive_controls').disabled = !this.driveReady();
    this.el('drive_status').textContent = this.offline ? this.ui.offline :
      !this.motion ? (this.invalidMotion ? this.ui.select_mt1_or_st1 : this.ui.select_a_drive_controller) :
      d.gamepadEnabled ? (d.padIndex === null ? this.ui.waiting_for_gamepad : this.ui.gamepad_ready) :
      this.motion.name || this.ui.drive_ready;
    for (const speed of this.driveRanges.keys()) {
      this.el('speed_' + speed).setAttribute('aria-pressed', String(speed === d.speed));
    }
    for (const field of ['gamepad', 'arm_gamepad']) {
      this.el(field).setAttribute('aria-pressed', String(d.gamepadEnabled));
      this.el(field).disabled = !this.driveReady();
    }
    for (const [name, [axis, sign]] of Object.entries(this.directions)) {
      this.el('drive_' + name).dataset.active = String(Math.sign(d.axes[axis].desired - 50) === sign);
    }
  }

  captureDriveSender() {
    // The delegate remains bound to this Mini even if the widget is subsequently rebound.
    const module = this.motion;
    const {domain} = this.identity(module);
    if (!module || !domain) throw new Error(this.ui.select_a_drive_controller);
    const send = (axis, value) => new Promise((resolve, reject) => {
      const stream = this.apiCall(domain + '/' + axis + '/Control.Level/' + value, undefined, {module});
      let answered = false;
      stream.subscribe({
        next: result => {
          answered = true;
          let body = result?.response ?? result;
          if (typeof body === 'string') {
            try { body = JSON.parse(body); } catch {
              // Some adapters deliver the Mini's plain-text or JSON reply as base64.
              try {
                const text = atob(body).trim();
                if (/^(ok|error|failed)$/i.test(text)) body = text;
                else body = JSON.parse(text);
              } catch { /* Keep the original text. */ }
            }
          }
          const status = body?.ResponseText ?? body?.ResponseStatus ?? body?.Status ?? body?.ResponseValue ?? body;
          if (status === false || /^(?:error|failed|not found|denied)/i.test(String(status))) {
            reject(new Error(this.ui.drive_command_failed));
          } else resolve();
        },
        error: () => reject(new Error(this.ui.drive_controller_unavailable)),
        complete: () => { if (!answered) reject(new Error(this.ui.no_reply_from_the_drive_controller)); }
      });
    });
    // Both virtual axes belong to this same controller. Include the connector
    // for direct Mini connections, which can use identical domains and addresses.
    send.targetKey = JSON.stringify([module.adapterId || '', domain, (module.id || '').replace(/(?:MT1|ST1)$/, '')]);
    return send;
  }

  showNotice(message) {
    if (this.closed) return;
    const notice = this.el('notice');
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => { notice.hidden = true; }, 3500);
  }

  onDispose() {
    this.localeDisposed = true;
    if (!this.widgetStarted) return;

    this.closed = true;
    this.disposeDrive();
    this.disposeArm();
    this.disposeCamera();
    this.cameraSubscription?.unsubscribe();
    this.listeners?.abort();
    clearTimeout(this.noticeTimer);
  }

  driveRanges = [4, 10, 18, 33, 50];

  initDrive() {
    if (this.drive) this.disposeDrive();
    const drive = this.drive = {
      axes: {MT1: {desired: 50}, ST1: {desired: 50}}, speed: 0,
      input: null, owner: null, current: null, movingRequest: null, earlyStop: null,
      sender: null, busy: false, disposed: false, stops: new Set(),
      gamepadEnabled: false, padIndex: null, padArmed: false, padTimer: null
    };
    drive.blur = () => this.stopDrive();
    drive.visibility = () => { if (document.hidden) this.stopDrive(); };
    drive.padLost = event => {
      if (drive.padIndex === event.gamepad.index) this.enableDriveGamepad(false);
    };
    window.addEventListener('blur', drive.blur);
    window.addEventListener('pagehide', drive.blur);
    window.addEventListener('gamepaddisconnected', drive.padLost);
    document.addEventListener('visibilitychange', drive.visibility);
  }

  disposeDrive() {
    const d = this.drive;
    if (!d || d.disposed) return;
    this.stopDrive();
    d.disposed = true;
    window.removeEventListener('blur', d.blur);
    window.removeEventListener('pagehide', d.blur);
    window.removeEventListener('gamepaddisconnected', d.padLost);
    document.removeEventListener('visibilitychange', d.visibility);
  }

  setDriveSpeed(speed) {
    const d = this.drive;
    if (!d || d.disposed || this.driveRanges[speed] === undefined) return;
    d.speed = speed;
    this.updateDriveIntent(d);
  }

  setDrivePointer(pointer, axis, fraction) {
    const d = this.drive;
    if (!d || d.disposed || document.hidden || !this.driveReady() ||
        (axis !== 'MT1' && axis !== 'ST1') || !Number.isFinite(fraction)) return;
    if (d.owner !== null && d.owner !== pointer) return;
    if (d.gamepadEnabled) this.enableDriveGamepad(false);
    d.owner = pointer;
    d.input = fraction ? {axis, fraction: Math.max(-1, Math.min(1, fraction))} : null;
    this.updateDriveIntent(d);
  }

  releaseDrivePointer(pointer) {
    const d = this.drive;
    if (!d || d.owner !== pointer) return;
    d.owner = null;
    d.input = null;
    this.updateDriveIntent(d);
  }

  enableDriveGamepad(enabled) {
    const d = this.drive;
    if (!d || d.disposed || d.gamepadEnabled === enabled) return;
    this.stopDrive();
    if (enabled && !document.hidden && this.driveReady()) {
      d.gamepadEnabled = true;
      this.updateArmBinding();
      this.pollDriveGamepad(d);
      this.driveStateChanged();
    }
  }

  pollDriveGamepad(d) {
    if (!d.gamepadEnabled) return;
    if (document.hidden || !this.driveReady()) { this.stopDrive(); return; }
    let pads;
    try {
      pads = Array.from(navigator.getGamepads ? navigator.getGamepads() : []);
    } catch (error) {
      this.stopDrive();
      this.showNotice(error.message);
      return;
    }
    const pad = d.padIndex === null ? pads.find(p => p && p.connected !== false) : pads[d.padIndex];
    if (pad && pad.connected !== false) {
      if (d.padIndex !== pad.index) {
        d.padIndex = pad.index;
        this.driveStateChanged();
      }
      const down = index => Boolean(pad.buttons[index] && pad.buttons[index].pressed);
      // FPV ranges and dead zone, with precision on the left stick and full travel on the right.
      const deflection = index => Math.abs(pad.axes[index]) > 0.025 ? pad.axes[index] : 0;
      const fast = Boolean(deflection(2) || deflection(3));
      const x = deflection(fast ? 2 : 0);
      const y = deflection(fast ? 3 : 1);
      const axis = Math.abs(x) > Math.abs(y) ? 'ST1' : 'MT1';
      const value = axis === 'ST1' ? x : y;
      const offset = Math.round(value * 50 / (fast ? 1 : 3));
      const level = this.armVisible ? 50 : 50 + (axis === 'ST1' ? offset : -offset);
      if (!value && ![0, 1, 4, 5, 6, 7, 12, 13, 14, 15].some(down)) d.padArmed = true;
      if (d.padArmed) this.pollArmButtons(down);
      if (d.padArmed && (level !== (d.input?.level ?? 50) || (level !== 50 && axis !== d.input?.axis))) {
        d.input = level === 50 ? null : {axis, level};
        this.updateDriveIntent(d);
      }
    } else if (d.padIndex !== null) {
      this.stopDrive();
      return;
    }
    d.padTimer = setTimeout(() => this.pollDriveGamepad(d), 75);
  }

  stopDrive() {
    const d = this.drive;
    if (!d || d.disposed) return;
    clearTimeout(d.padTimer);
    const wasEnabled = d.gamepadEnabled;
    d.gamepadEnabled = false;
    d.armPreset = 0;
    d.padIndex = null;
    d.padArmed = false;
    d.owner = null;
    d.input = null;
    if (wasEnabled) {
      for (const joint of this.armRows.values()) joint.queued = null;
      this.updateArmBinding();
    }
    this.updateDriveIntent(d);
  }

  updateDriveIntent(d) {
    const input = d.input;
    const range = this.driveRanges[d.speed];
    for (const axis of ['MT1', 'ST1']) {
      d.axes[axis].desired = input?.axis === axis ? (input.level ?? 50 + Math.round(range * input.fraction)) : 50;
    }
    const moving = d.movingRequest;
    if (moving && (!input || input.axis !== moving.axis ||
        Math.sign(d.axes[input.axis].desired - 50) !== Math.sign(moving.level - 50))) {
      // Releasing must not wait behind a delayed acknowledgement. Replay the neutral
      // after that acknowledgement as well, in case the transport reordered the pair.
      if (!d.earlyStop) d.earlyStop = this.driveRequest(d, moving.axis, 50).catch(() => {});
      d.stops.add(moving.axis);
    }
    this.flushDrive(d);
    if (!d.disposed && this.drive === d) this.driveStateChanged();
  }

  async driveRequest(d, axis, level) {
    if (!d.sender) d.sender = this.captureDriveSender();
    const sender = d.sender;
    let timedOut = false;
    let timer;
    const sent = Promise.resolve(sender(axis, level));
    if (level !== 50) {
      // A late movement acknowledgement following a timeout can invalidate a stop.
      // Always use its original destination, even if the widget has since been rebound.
      sent.then(() => {
        if (!timedOut) return;
        const active = this.drive;
        const sameCar = active && active.sender && sender.targetKey &&
            active.sender.targetKey === sender.targetKey;
        if (active && !active.disposed && (active === d || sameCar)) {
          if (active.current) active.stops.add(active.current.axis);
          active.stops.add(axis);
          this.stopDrive();
        } else {
          d.stops.add(axis);
          this.flushDrive(d);
        }
      }).catch(() => {});
    }
    try {
      await Promise.race([sent, new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          reject(new Error(this.ui.robot_car_did_not_respond));
        }, 2000);
      })]);
    } finally { clearTimeout(timer); }
  }

  async stopDriveWheels(d) {
    // The virtual axes ignore repeated levels. A servo finishing its previous
    // move can discard a neutral arriving before its next loop, even after
    // MT1/ST1 acknowledged it. Reapply neutral to the wheels after two ticks.
    if (!d.sender) throw new Error(this.ui.drive_controller_unavailable);
    await new Promise(resolve => setTimeout(resolve, 60));
    let pending = ['S1', 'S2', 'S3', 'S4'];
    let failure;
    for (let attempt = 0; attempt < 2 && pending.length; attempt++) {
      const retry = [];
      for (const wheel of pending) {
        try { await this.driveRequest(d, wheel, 50); }
        catch (error) { retry.push(wheel); failure = error; }
      }
      pending = retry;
    }
    if (pending.length) throw failure;
  }

  async flushDrive(d) {
    if (d.busy) return;
    d.busy = true;
    try {
      while (true) {
        const input = d.input;
        const level = input ? d.axes[input.axis].desired : 50;
        const old = d.current;
        if (old && (!input || old.axis !== input.axis ||
            Math.sign(old.level - 50) !== Math.sign(level - 50))) d.stops.add(old.axis);
        if (d.stops.size) {
          const axis = d.stops.values().next().value;
          // Consume now: if a late movement arrives during this request, it needs
          // another neutral after it, even when it was on the same axis.
          d.stops.delete(axis);
          // Both firmware callbacks drive the same four wheels. Finish all neutral
          // commands before allowing another movement or changing virtual axis.
          if (d.earlyStop) {
            await d.earlyStop;
            d.earlyStop = null;
          }
          let failure;
          for (let attempt = 0; attempt < 2; attempt++) {
            try { await this.driveRequest(d, axis, 50); failure = null; break; }
            catch (error) { failure = error; }
          }
          if (!failure && old && old.axis === axis) d.current = null;
          if (failure || !d.stops.size) {
            try { await this.stopDriveWheels(d); }
            catch (error) { failure = failure || error; }
          }
          if (failure) {
            d.stops.add(axis);
            this.stopDriveAfterError(d, failure);
            break; // retain the failed stop ahead of any subsequent movement
          }
          continue;
        }
        if (!input || d.disposed || (old && old.axis === input.axis && old.level === level)) break;
        if (document.hidden || !this.driveReady()) {
          this.stopDrive();
          continue;
        }
        d.current = d.movingRequest = {axis: input.axis, level};
        try { await this.driveRequest(d, input.axis, level); }
        catch (error) {
          this.stopDriveAfterError(d, error);
          d.stops.add(input.axis);
        } finally { d.movingRequest = null; }
      }
    } finally { d.busy = false; }
  }

  stopDriveAfterError(d, error) {
    if (this.drive !== d || d.disposed) return;
    d.movingRequest = null;
    this.stopDrive();
    this.showNotice(error.message || String(error));
  }

  updateCamera(module, active) {
    if (this.cameraDisposed) return;
    const disabled = module?.field?.('VideoInput.Disable')?.value === 'On';
    const running = Boolean(active && module && !disabled);
    const fps = ['Widget.Config.fps', 'IpCamera.Fps']
      .map(key => Number(module?.field?.(key)?.value))
      .find(value => Number.isFinite(value) && value >= 1 && value <= 100) ?? 5;
    const interval = 1000 / fps;
    const changed = interval !== this.cameraInterval;
    this.cameraInterval = interval;
    if (this.cameraFeedModule === module && this.cameraRunning === running && this.cameraDisabled === disabled) {
      if (running && changed && this.cameraRefreshTimer != null && this.cameraFrameStarted != null) {
        this.scheduleCameraFrame();
      }
      return;
    }
    this.cancelCameraFeed();
    this.cameraFeedModule = module;
    this.cameraRunning = running;
    this.cameraDisabled = disabled;
    this.showCameraMessage(!module ? this.ui.select_a_camera : disabled ? this.ui.camera_disabled :
      running ? this.ui.connecting_to_camera : this.ui.camera_paused);
    if (running) this.fetchCameraFrame();
  }

  showCameraMessage(message) {
    const image = this.el('camera_image');
    image.hidden = Boolean(message);
    this.el('camera_placeholder').hidden = !message;
    this.el('camera_status').textContent = message;
  }

  fetchCameraFrame() {
    if (!this.cameraRunning || this.cameraRequest) return;
    this.cameraRefreshTimer = null;
    this.cameraFrameStarted = performance.now();
    const image = this.el('camera_image');
    const request = {};
    this.cameraRequest = request;
    const finish = ok => {
      if (this.cameraRequest !== request) return;
      this.cancelCameraRequest();
      clearTimeout(this.cameraStaleTimer);
      this.showCameraMessage(ok ? '' : this.ui.no_camera_signal);
      if (ok) {
        this.cameraStaleTimer = setTimeout(() => this.showCameraMessage(this.ui.camera_feed_delayed), 2500);
        this.scheduleCameraFrame();
      } else {
        image.removeAttribute('src');
        this.cameraFrameStarted = null;
        this.cameraRefreshTimer = setTimeout(() => this.fetchCameraFrame(), 3000);
      }
    };
    request.timeout = setTimeout(() => finish(false), 8000);
    try {
      const stream = this.cameraFeedModule.control('Camera.GetPicture');
      request.subscription = stream.subscribe({
        next: result => {
          if (this.cameraRequest !== request || request.received) return;
          request.received = true;
          const jpeg = typeof result === 'string' ? result : result?.response;
          if (typeof jpeg !== 'string' || !jpeg.startsWith('/9j/')) return finish(false);
          const source = 'data:image/jpeg;base64,' + jpeg;
          if (image.src === source && image.complete && image.naturalWidth > 0) return finish(true);
          image.onload = () => finish(true);
          image.onerror = () => finish(false);
          image.src = source;
        },
        error: () => finish(false),
        complete: () => { if (!request.received) finish(false); }
      });
      if (this.cameraRequest !== request) request.subscription?.unsubscribe();
    } catch {
      finish(false);
    }
  }

  scheduleCameraFrame() {
    clearTimeout(this.cameraRefreshTimer);
    const remaining = this.cameraInterval - (performance.now() - this.cameraFrameStarted);
    this.cameraRefreshTimer = setTimeout(() => this.fetchCameraFrame(), Math.max(0, remaining));
  }

  cancelCameraRequest() {
    const request = this.cameraRequest;
    this.cameraRequest = null;
    clearTimeout(request?.timeout);
    this.el('camera_image').onload = null;
    this.el('camera_image').onerror = null;
    request?.subscription?.unsubscribe();
  }

  cancelCameraFeed() {
    clearTimeout(this.cameraRefreshTimer);
    this.cameraRefreshTimer = this.cameraFrameStarted = null;
    clearTimeout(this.cameraStaleTimer);
    this.cancelCameraRequest();
    this.el('camera_image').removeAttribute('src');
  }

  disposeCamera() {
    this.cameraDisposed = true;
    this.cameraRunning = false;
    this.cameraFeedModule = null;
    this.cancelCameraFeed();
  }

  initArm(listen) {
    this.armRows = new Map();
    for (const row of this.el('arm_controls').querySelectorAll('[data-joint]')) {
      const joint = {input: row.querySelector('input'), output: row.querySelector('output')};
      const address = row.dataset.joint;
      this.armRows.set(address, joint);
      const start = () => {
        joint.inputGeneration = this.armGeneration;
        joint.lastInput = null;
      };
      const isOldInput = () => joint.inputGeneration != null && joint.inputGeneration !== this.armGeneration;
      listen(joint.input, 'pointerdown', start);
      listen(joint.input, 'keydown', start);
      const move = final => {
        if (isOldInput()) return this.renderJoint(address);
        const level = Number(joint.input.value);
        joint.draft = final ? null : level;
        if (joint.lastInput !== level) {
          joint.lastInput = level;
          this.setJointPosition(address, level);
        }
        this.renderJoint(address);
      };
      listen(joint.input, 'input', () => move(false));
      listen(joint.input, 'change', () => move(true));
      const release = () => { if (joint.draft != null) move(true); };
      listen(joint.input, 'pointerup', release);
      listen(joint.input, 'keyup', release);
      const cancel = () => this.cancelJointInput(address);
      listen(joint.input, 'pointercancel', cancel);
      listen(joint.input, 'blur', () => { if (joint.draft != null) cancel(); });
    }
    const doc = this.el('arm_controls').ownerDocument;
    if (doc) listen(doc, 'visibilitychange', () => {
      if (doc.hidden) for (const address of this.armRows.keys()) this.cancelJointInput(address);
    });
    listen(this.el('drive_tab'), 'click', () => this.setArmView(false));
    listen(this.el('arm_tab'), 'click', () => this.setArmView(true));
    for (const [field, step] of [['grip_less', -5], ['grip_more', 5]]) {
      listen(this.el(field), 'click', () => {
        const gripper = this.armRows.get('S5');
        const current = gripper.queued ?? gripper.inFlight ?? gripper.level;
        if (current != null) this.setJointPosition('S5', Math.max(0, Math.min(100, current + step)));
      });
    }
  }

  cancelJointInput(address) {
    const joint = this.armRows.get(address);
    // A native change can still arrive after pointercancel or after the tab is hidden.
    joint.inputGeneration = -1;
    joint.queued = joint.draft = null;
    this.renderJoint(address);
  }

  setArmView(active) {
    if (this.armVisible === active) return;
    if (this.drive?.gamepadEnabled) {
      if (!active) for (const address of this.armRows.keys()) this.cancelJointInput(address);
      this.drive.input = null;
      this.drive.padArmed = false;
      this.drive.armPreset = 0;
      this.updateDriveIntent(this.drive);
    } else if (active) this.stopDrive();
    this.armVisible = active;
    this.el('drive_controls').hidden = active;
    this.el('arm_controls').hidden = !active;
    this.el('drive_tab').setAttribute('aria-pressed', String(!active));
    this.el('arm_tab').setAttribute('aria-pressed', String(active));
    this.updateArmBinding();
  }

  disposeArm() {
    this.armGeneration = (this.armGeneration || 0) + 1;
    this.armDiscovery?.unsubscribe();
    this.armDiscovery = null;
    for (const joint of this.armRows.values()) {
      joint.subscription?.unsubscribe();
      Object.assign(joint, {subscription: null, level: null, available: false,
        draft: null, queued: null, inFlight: null, reports: 0, lastInput: null});
    }
  }

  updateArmBinding() {
    const motor = this.motion;
    const active = Boolean(this.armVisible || this.drive?.gamepadEnabled);
    const key = JSON.stringify([motor?.id, motor?.adapterId, this.identity(motor).domain, this.offline, active]);
    if (this.armBindingKey === key) return;
    this.armBindingKey = key;
    this.disposeArm();
    if (!active || this.closed) return;
    for (const address of this.armRows.keys()) this.renderJoint(address);
    if (!this.driveReady()) {
      this.el('arm_status').textContent = this.offline ? this.ui.offline : this.ui.select_a_drive_controller;
      return;
    }
    const generation = this.armGeneration;
    const domain = this.identity(motor).domain;
    for (const [address, joint] of this.armRows) {
      const path = motor.id?.startsWith('panel-module:/')
        ? motor.id.slice(0, motor.id.lastIndexOf('/') + 1) + address : domain + ':' + address;
      const servo = this.getModule?.(path, motor.adapterId);
      if (!servo || servo.type?.toLowerCase() !== 'motor' ||
          this.identity(servo).address !== address || this.identity(servo).domain !== domain ||
          (motor.adapterId && servo.adapterId && servo.adapterId !== motor.adapterId) ||
          (motor.id?.startsWith('panel-module:/') && servo.id !== path)) continue;
      const refresh = () => {
        if (generation !== this.armGeneration) return;
        joint.available = true;
        joint.reports++;
        joint.level = this.jointPercent(servo.field('Status.Level')?.value);
        this.renderJoint(address);
      };
      refresh();
      joint.subscription = this.subscribe(servo, refresh);
    }
    if ([...this.armRows.values()].every(joint => joint.available)) {
      this.el('arm_status').textContent = '';
      return;
    }
    // Panel may expose just the bound drive module. Read the connector's
    // inventory once and match the exact domain of this car, including its MQTT node.
    this.el('arm_status').textContent = this.ui.checking_arm_servos;
    const finish = message => {
      if (generation !== this.armGeneration) return;
      const available = [...this.armRows.values()].filter(j => j.available).length;
      this.el('arm_status').textContent = available === 4 ? '' : available ? this.ui.some_arm_servos_are_unavailable : message;
    };
    try {
      this.armDiscovery = this.apiCall('HomeAutomation.HomeGenie/Config/Modules.List', undefined, {module: motor})
        .subscribe({
          next: result => {
            if (generation !== this.armGeneration) return;
            let list = result?.response ?? result;
            try {
              if (typeof list === 'string') {
                try { list = JSON.parse(list); } catch { list = JSON.parse(atob(list)); }
              }
              for (const item of list) {
                const joint = this.armRows.get(item.Address);
                if (!joint || joint.available || item.Domain !== domain || item.DeviceType?.toLowerCase() !== 'motor') continue;
                joint.available = true;
                joint.level = this.jointPercent(item.Properties?.find(p => p.Name === 'Status.Level')?.Value);
                this.renderJoint(item.Address);
              }
              finish(this.ui.no_arm_servos_found_on_this_mini);
            } catch { finish(this.ui.arm_status_unavailable); }
          },
          error: () => finish(this.ui.arm_status_unavailable)
        });
    } catch { finish(this.ui.arm_status_unavailable); }
  }

  jointPercent(value) {
    if (value == null || String(value).trim() === '') return null;
    const level = Number(value);
    return Number.isFinite(level) && level >= 0 && level <= 1 ? Math.round(level * 100) : null;
  }

  renderJoint(address) {
    const joint = this.armRows.get(address);
    const disabled = !this.driveReady() || !joint.available;
    const level = joint.draft ?? joint.queued ?? joint.inFlight ?? joint.level;
    joint.input.disabled = disabled;
    if (level != null && Number(joint.input.value) !== level) joint.input.value = String(level);
    joint.input.dataset.unknown = String(level == null);
    joint.output.textContent = level == null ? '—' : level + '%';
    if (address === 'S5') {
      this.el('grip_less').disabled = disabled || level == null || level <= 0;
      this.el('grip_more').disabled = disabled || level == null || level >= 100;
    }
  }

  pollArmButtons(down) {
    const preset = down(0) ? 1 : down(1) ? 2 : 0;
    if (preset && preset !== this.drive.armPreset) {
      this.setJointPosition('S8', 50);
      this.setJointPosition('S7', preset === 1 ? 50 : 95);
      this.setJointPosition('S6', preset === 1 ? 92 : 65);
    }
    this.drive.armPreset = preset;
    const nudge = (address, decrease, increase, step) => {
      const joint = this.armRows.get(address);
      const delta = (Number(down(increase)) - Number(down(decrease))) * step;
      if (!delta || !joint.available || joint.draft != null || joint.inFlight != null || joint.level == null) return;
      const level = Math.max(0, Math.min(100, joint.level + delta));
      if (level !== joint.level) this.setJointPosition(address, level);
    };
    if (!preset) {
      nudge('S8', 15, 14, 10);
      nudge('S7', 12, 13, 2);
      nudge('S6', 4, 6, 2);
    }
    nudge('S5', 5, 7, 10);
  }

  async setJointPosition(address, level) {
    const joint = this.armRows.get(address);
    if (!joint || !joint.available || !(this.armVisible || this.drive?.gamepadEnabled) || !this.driveReady() ||
        joint.input.ownerDocument?.hidden ||
        !Number.isInteger(level) || level < 0 || level > 100) return;
    const generation = this.armGeneration;
    joint.queued = level;
    if (joint.inFlight != null) {
      this.renderJoint(address);
      return;
    }
    try {
      const sender = this.captureDriveSender();
      // Start on the first input. While a command is in flight, replace the
      // queued target so that the next command always uses the latest position.
      while (joint.queued != null && this.driveReady() && !joint.input.ownerDocument?.hidden) {
        const target = joint.inFlight = joint.queued;
        joint.queued = null;
        const reports = joint.reports;
        this.renderJoint(address);
        await sender(address, target);
        if (generation !== this.armGeneration) return;
        if (joint.reports === reports) joint.level = target;
        if (joint.queued === target) joint.queued = null;
      }
    } catch (error) {
      if (generation === this.armGeneration) {
        this.cancelJointInput(address);
        this.showNotice(error.message || this.ui.arm_command_failed);
      }
    } finally {
      if (generation === this.armGeneration) {
        joint.queued = joint.inFlight = null;
        this.renderJoint(address);
      }
    }
  }
}
