class RotaryDimmer extends ControllerInstance {
  settings = {
    defaultSize: 'small',
    sizeOptions: ['small', 'medium', 'large'],
    boundModules: {
      dimmer: {
        label: 'Dimmer',
        fieldFilter: 'Status.Level'
      }
    }
  };

  onCreate() {
    this._disposed = false;
    this._sendTimer = null;
    this._reconcileTimer = null;
    this._rafId = null;
    this._resizeObserver = null;
    this._listeners = [];

    const stage = this.field('stage').get();
    const plate = this.field('plate').get();
    const dial = this.field('dial').get();
    const dotsContainer = this.field('dots').get();
    const indicator = this.field('indicator').get();
    const readout = this.field('readout').get();

    const MIN_ANGLE = -135;
    const MAX_ANGLE = 135;
    const SPAN_ANGLE = MAX_ANGLE - MIN_ANGLE;
    const DOT_COUNT = 13;
    const RING_RADIUS_PCT = 36.5;
    const THROTTLE_MS = 100;
    const ECHO_GUARD_MS = 450;
    const RECONCILE_MS = 750;

    const addListener = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      this._listeners.push({ target, type, handler, options });
    };

    // Create 13 LED indicator dots around the 270-degree arc
    const dotElements = [];
    for (let i = 0; i < DOT_COUNT; i++) {
      const angleDeg = MIN_ANGLE + (i / (DOT_COUNT - 1)) * SPAN_ANGLE;
      const rad = (angleDeg * Math.PI) / 180;
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.left = `${(50 + RING_RADIUS_PCT * Math.sin(rad)).toFixed(3)}%`;
      dot.style.top = `${(50 - RING_RADIUS_PCT * Math.cos(rad)).toFixed(3)}%`;
      dotsContainer.appendChild(dot);
      dotElements.push(dot);
    }

    let plateSize = 160;
    const updatePlateSize = () => {
      if (this._disposed) return;
      const rect = stage.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w < 1 && h < 1) return;

      const available = w > 1 && h > 1 ? Math.min(w, h) : Math.max(w, h);
      const margin = Math.max(3, Math.min(24, available * 0.045));
      const side = Math.max(24, Math.floor(available - margin * 2));
      if (side !== plateSize) {
        plateSize = side;
        plate.style.setProperty('--plate-size', `${side}px`);
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(updatePlateSize);
      this._resizeObserver.observe(stage);
    }
    addListener(window, 'resize', updatePlateSize, { passive: true });
    updatePlateSize();
    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(() => {
        this._rafId = null;
        updatePlateSize();
      });
    }

    const dimmer = this.getBoundModule('dimmer') || this.boundModule || null;
    const levelField = dimmer ? dimmer.field('Status.Level') : null;

    let currentLevel = null; // 0..1 or null if unavailable
    let currentAngle = MIN_ANGLE;
    let lastNonZeroLevel = 1;
    let lastReportedLevel = null;
    let lastSentPercent = null;
    let pendingPercent = null;
    let lastSendTime = 0;
    let ignoreExternalUntil = 0;

    let isDragging = false;
    let activePointerId = null;
    let dragMode = 'knob'; // 'knob' | 'ring'
    let dragMoved = false;
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastAngle = 0;
    let hasValidLastAngle = false;
    let centerX = 0;
    let centerY = 0;

    const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

    const parseLevel = (raw) => {
      if (raw == null) return null;
      const str = String(raw).trim();
      if (str === '') return null;
      const num = Number(str);
      if (!Number.isFinite(num)) return null;
      const frac = num > 1 ? Math.min(100, num) / 100 : num;
      return clamp(frac, 0, 1);
    };

    const render = (level) => {
      if (this._disposed) return;
      const hasValue = level !== null && Number.isFinite(level);
      const safeLevel = hasValue ? clamp(level, 0, 1) : 0;
      const percent = Math.round(safeLevel * 100);
      const angle = MIN_ANGLE + safeLevel * SPAN_ANGLE;
      currentAngle = angle;

      plate.style.setProperty('--knob-angle', `${angle.toFixed(2)}deg`);
      indicator.classList.toggle('lit', hasValue && percent > 0);

      for (let i = 0; i < DOT_COUNT; i++) {
        const threshold = i / (DOT_COUNT - 1);
        const active = hasValue && percent > 0 && (i === 0 || safeLevel >= threshold - 0.015);
        dotElements[i].classList.toggle('active', active);
      }

      if (!dimmer) {
        readout.textContent = 'Non associato';
        dial.setAttribute('aria-valuenow', '0');
        dial.setAttribute('aria-valuetext', 'Dimmer non associato');
      } else if (!hasValue) {
        readout.textContent = '—';
        dial.setAttribute('aria-valuenow', '0');
        dial.setAttribute('aria-valuetext', 'Non disponibile');
      } else {
        readout.textContent = `${percent}%`;
        dial.setAttribute('aria-valuenow', String(percent));
        dial.setAttribute('aria-valuetext', `${percent}%`);
      }
    };

    const scheduleReconcile = () => {
      if (this._reconcileTimer) {
        clearTimeout(this._reconcileTimer);
      }
      this._reconcileTimer = setTimeout(() => {
        this._reconcileTimer = null;
        if (this._disposed || isDragging) return;
        if (lastReportedLevel !== null && currentLevel !== lastReportedLevel) {
          currentLevel = lastReportedLevel;
          if (currentLevel > 0) lastNonZeroLevel = currentLevel;
          render(currentLevel);
        }
      }, RECONCILE_MS);
    };

    const sendLevel = (percent, immediate = false) => {
      if (this._disposed || !dimmer) return;
      const clamped = clamp(Math.round(percent), 0, 100);
      pendingPercent = clamped;

      const now = Date.now();
      const elapsed = now - lastSendTime;

      if (immediate || elapsed >= THROTTLE_MS) {
        if (this._sendTimer) {
          clearTimeout(this._sendTimer);
          this._sendTimer = null;
        }
        if (clamped !== lastSentPercent) {
          lastSentPercent = clamped;
          lastSendTime = now;
          ignoreExternalUntil = now + ECHO_GUARD_MS;
          dimmer.control('Control.Level', String(clamped));
        }
      } else if (!this._sendTimer) {
        this._sendTimer = setTimeout(() => {
          this._sendTimer = null;
          if (this._disposed || pendingPercent === null) return;
          sendLevel(pendingPercent, true);
        }, THROTTLE_MS - elapsed);
      }
    };

    const applyLevel = (level, emit = false, immediate = false) => {
      const clamped = clamp(level, 0, 1);
      currentLevel = clamped;
      if (clamped > 0) lastNonZeroLevel = clamped;
      render(clamped);
      if (emit) {
        sendLevel(clamped * 100, immediate);
      }
    };

    const setLevelFromAngle = (angle, emit = true, immediate = false) => {
      const clampedAngle = clamp(angle, MIN_ANGLE, MAX_ANGLE);
      const level = (clampedAngle - MIN_ANGLE) / SPAN_ANGLE;
      applyLevel(level, emit, immediate);
    };

    if (!dimmer) {
      plate.classList.add('disabled');
      dial.setAttribute('aria-disabled', 'true');
      dial.setAttribute('tabindex', '-1');
      render(null);
      return;
    }

    const moduleName = dimmer.name || dimmer.description || 'Dimmer';
    dial.setAttribute('aria-label', String(moduleName));
    dial.setAttribute('aria-disabled', 'false');

    const handleFieldUpdate = () => {
      if (this._disposed) return;
      const parsed = parseLevel(levelField ? levelField.value : null);
      lastReportedLevel = parsed;
      if (isDragging) return;
      const now = Date.now();
      if (now < ignoreExternalUntil) {
        if (parsed !== null && lastSentPercent !== null && Math.round(parsed * 100) === lastSentPercent) {
          ignoreExternalUntil = 0;
        } else {
          scheduleReconcile();
          return;
        }
      }
      currentLevel = parsed;
      if (parsed !== null && parsed > 0) {
        lastNonZeroLevel = parsed;
      }
      render(parsed);
    };

    handleFieldUpdate();
    if (levelField) {
      this.subscribe(levelField, handleFieldUpdate);
    }

    const getPointerAngle = (clientX, clientY) => {
      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);
      const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      return { dist, angle };
    };

    const getCenterDeadzone = () => Math.max(6, Math.min(18, plateSize * 0.065));

    const onPointerDown = (e) => {
      if (this._disposed || !dimmer) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isDragging) return;

      e.preventDefault();
      if (this._reconcileTimer) {
        clearTimeout(this._reconcileTimer);
        this._reconcileTimer = null;
      }

      const rect = plate.getBoundingClientRect();
      centerX = rect.left + rect.width / 2;
      centerY = rect.top + rect.height / 2;
      const knobRadius = rect.width * 0.25;
      const deadzone = getCenterDeadzone();

      const { dist, angle } = getPointerAngle(e.clientX, e.clientY);
      isDragging = true;
      activePointerId = e.pointerId;
      dragMoved = false;
      startX = e.clientX;
      startY = e.clientY;
      lastY = e.clientY;
      lastAngle = angle;
      hasValidLastAngle = dist >= deadzone;
      dragMode = dist > knobRadius ? 'ring' : 'knob';
      lastSentPercent = currentLevel !== null ? Math.round(currentLevel * 100) : null;

      plate.classList.add('dragging');
      try {
        dial.setPointerCapture(e.pointerId);
      } catch (_) {
        // Ignore if pointer capture is not supported
      }
      dial.focus?.({ preventScroll: true });

      if (dragMode === 'ring' && Math.abs(angle) <= 152) {
        setLevelFromAngle(clamp(angle, MIN_ANGLE, MAX_ANGLE), true, false);
      }
    };

    const onPointerMove = (e) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      e.preventDefault();

      if (!dragMoved && Math.hypot(e.clientX - startX, e.clientY - startY) >= 4) {
        dragMoved = true;
      }

      const { dist, angle } = getPointerAngle(e.clientX, e.clientY);
      const deadzone = getCenterDeadzone();

      if (dragMode === 'ring') {
        if (dist >= Math.max(6, deadzone * 0.8)) {
          let nextAngle;
          if (currentAngle >= 100 && angle < -90) {
            nextAngle = MAX_ANGLE;
          } else if (currentAngle <= -100 && angle > 90) {
            nextAngle = MIN_ANGLE;
          } else {
            nextAngle = clamp(angle, MIN_ANGLE, MAX_ANGLE);
          }
          setLevelFromAngle(nextAngle, true, false);
        }
      } else {
        if (dist >= deadzone) {
          if (!hasValidLastAngle) {
            lastAngle = angle;
            hasValidLastAngle = true;
          } else {
            let delta = angle - lastAngle;
            if (delta > 180) delta -= 360;
            if (delta < -180) delta += 360;
            lastAngle = angle;
            if (Math.abs(delta) > 0.01) {
              setLevelFromAngle(currentAngle + delta, true, false);
            }
          }
        } else {
          hasValidLastAngle = false;
          const dy = lastY - e.clientY;
          if (Math.abs(dy) > 0.5) {
            const sensitivity = 250 / Math.max(80, plateSize);
            setLevelFromAngle(currentAngle + dy * sensitivity, true, false);
          }
        }
      }

      lastY = e.clientY;
    };

    const finishDrag = (e) => {
      if (!isDragging || e.pointerId !== activePointerId) return;

      isDragging = false;
      activePointerId = null;
      plate.classList.remove('dragging');

      try {
        if (dial.hasPointerCapture?.(e.pointerId)) {
          dial.releasePointerCapture(e.pointerId);
        }
      } catch (_) {
        // Ignore release errors
      }

      if (e.type === 'pointerup' && !dragMoved && dragMode === 'knob') {
        const nextLevel = (currentLevel ?? 0) > 0 ? 0 : (lastNonZeroLevel > 0 ? lastNonZeroLevel : 1);
        applyLevel(nextLevel, true, true);
      } else if (currentLevel !== null) {
        sendLevel(currentLevel * 100, true);
      }

      scheduleReconcile();
    };

    const onTouchMoveGuard = (e) => {
      if (isDragging) {
        e.preventDefault();
      }
    };

    const onKeyDown = (e) => {
      if (this._disposed || !dimmer) return;
      const base = currentLevel ?? 0;
      let next = null;
      switch (e.key) {
        case 'ArrowUp':
        case 'ArrowRight':
          next = clamp(base + 0.05, 0, 1);
          break;
        case 'ArrowDown':
        case 'ArrowLeft':
          next = clamp(base - 0.05, 0, 1);
          break;
        case 'PageUp':
          next = clamp(base + 0.1, 0, 1);
          break;
        case 'PageDown':
          next = clamp(base - 0.1, 0, 1);
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = 1;
          break;
        case ' ':
        case 'Enter':
          next = base > 0 ? 0 : (lastNonZeroLevel > 0 ? lastNonZeroLevel : 1);
          break;
        default:
          return;
      }
      e.preventDefault();
      applyLevel(next, true, true);
      scheduleReconcile();
    };

    addListener(dial, 'pointerdown', onPointerDown);
    addListener(dial, 'pointermove', onPointerMove);
    addListener(dial, 'pointerup', finishDrag);
    addListener(dial, 'pointercancel', finishDrag);
    addListener(dial, 'touchmove', onTouchMoveGuard, { passive: false });
    addListener(dial, 'keydown', onKeyDown);
  }

  onDispose() {
    this._disposed = true;
    if (this._sendTimer) {
      clearTimeout(this._sendTimer);
      this._sendTimer = null;
    }
    if (this._reconcileTimer) {
      clearTimeout(this._reconcileTimer);
      this._reconcileTimer = null;
    }
    if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this._listeners) {
      for (const item of this._listeners) {
        item.target.removeEventListener(item.type, item.handler, item.options);
      }
      this._listeners = [];
    }
  }
}