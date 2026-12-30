class Light3DWidget extends ControllerInstance {
  settings = {
    defaultSize: 'medium',
    sizeOptions: ['small', 'medium', 'large'],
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
    light: 'Color light', unassigned: 'Select a color light in Configure.',
    unavailable: 'Light unavailable', power: 'Toggle power', brightness: 'Brightness',
    select: 'Select color', edit: 'Edit color', off: 'Off', command_failed: 'Could not control the light.'
  };

  onCreate() {
    this._disposed = false;
    this._light = this.getBoundModule('light');
    this._dial = this.field('dial').get();
    this._name = this.field('title').get();
    this._errorEl = this.field('errorBox').get();
    this._picker = this.field('picker').get();
    this._keys = Array.from(this.field('presetRow').get().querySelectorAll('button'));
    this._options = this.context.options();
    const saved = this._options.configuration?.widgetPreferences?.colorPresets;
    this._colors = ['#ffad18', '#ff365d', '#22baff'];
    if (/^#[0-9a-f]{6}(,#[0-9a-f]{6}){2}$/i.test(saved)) this._colors = saved.split(',');
    this._selected = -1;
    this._level = null;
    this._drag = null;
    this._initControls();
    if (this._light) {
      this._read(this._light.field('Status.Level'));
      this._read(this._light.field('Status.ColorHsb'));
      this.subscribe(this._light, field => this._read(field));
    }
    this._render();
    for (const [key, fallback] of Object.entries(this.labels)) {
      this.translate?.(key, {scope:'widget', fallback})?.subscribe(value => {
        if (this._disposed || !value) return;
        this.labels[key] = value;
        this._render();
      });
    }
  }

  _read(field) {
    if (!field || this._disposed) return;
    if (field.key === 'Status.Level') {
      const raw = String(field.value ?? '').trim();
      const n = Number.isFinite(field.decimalValue) ? field.decimalValue : Number(raw.replace(',', '.'));
      this._level = raw && Number.isFinite(n) ? Math.round(Math.max(0, Math.min(100, n > 1 ? n : n * 100))) : null;
      this._pendingLevel = null;
    }
    if (field.key === 'Status.ColorHsb') {
      const hsb = this._parseHsb(field.value);
      if (!hsb) return;
      this._accent = this._hex(hsb);
      // Match hue and saturation independently of the current dimmer level.
      const matches = color => {
        const [h, s] = this._hsv(color);
        const delta = Math.abs(h - hsb.h);
        return Math.abs(s - hsb.s) < .015 && (s < .015 || Math.min(delta, 1 - delta) < .015);
      };
      if (this._selected < 0 || !matches(this._colors[this._selected]))
        this._selected = this._colors.findIndex(matches);
    }
    this._render();
  }

  _render() {
    const light = this._light;
    const dial = this._dial;
    const level = this._drag?.value ?? this._pendingLevel ?? this._level;
    const available = !!light && light.isOnline !== false;
    const text = !available || level == null ? '—' : level ? level + '%' : this.labels.off;
    this._name.textContent = light?.name || light?.address || this.labels.light;
    dial.disabled = !available;
    dial.title = !light ? this.labels.unassigned : !available ? this.labels.unavailable :
      this.labels.power + ' · ' + this.labels.brightness + ' ' + text;
    dial.setAttribute('aria-label', dial.title);
    dial.setAttribute('aria-pressed', String(level > 0));
    dial.style.setProperty('--angle', (level || 0) * 2.7 + 'deg');
    dial.style.setProperty('--lit', this._accent || this._colors[0]);
    dial.style.setProperty('--ink', level ? '#2a2a29' : '#686866');
    dial.querySelector('output').textContent = text;
    this._keys.forEach((key, i) => {
      key.disabled = !available;
      key.style.setProperty('--c', this._colors[i]);
      key.setAttribute('aria-pressed', String(i === this._selected));
      key.title = (i === this._selected ? this.labels.edit : this.labels.select) + ' ' + (i + 1);
      key.setAttribute('aria-label', key.title);
    });
  }

  _initControls() {
    const dial = this._dial;
    dial.onpointerdown = e => {
      if (this._drag || e.button !== 0 || dial.disabled) return;
      dial.setPointerCapture(e.pointerId);
      this._drag = {id:e.pointerId, x:e.clientX, y:e.clientY, start:this._pendingLevel ?? this._level ?? 0};
    };
    dial.onpointermove = e => {
      const d = this._drag;
      if (!d || d.id !== e.pointerId) return;
      const x = e.clientX - d.x, y = d.y - e.clientY;
      if (!d.axis) {
        if (Math.hypot(x, y) < 6) return;
        d.axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y';
      }
      const delta = (d.axis === 'x' ? x : y) * 100 / dial.getBoundingClientRect().width;
      d.value = Math.max(0, Math.min(100, Math.round(d.start + delta)));
      this._render();
    };
    dial.onpointerup = e => {
      const d = this._drag;
      if (!d || d.id !== e.pointerId) return;
      this._drag = null;
      if (d.axis) this._setLevel(d.value);
      else this._toggle();
    };
    dial.onpointercancel = dial.onlostpointercapture = e => {
      if (this._drag?.id !== e.pointerId) return;
      this._drag = null;
      this._render();
    };
    dial.onclick = e => { if (e.detail === 0) this._toggle(); };
    dial.onkeydown = e => {
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      const step = ['ArrowUp','ArrowRight'].includes(e.key) ? 1 : -1;
      this._setLevel(Math.max(0, Math.min(100, (this._pendingLevel ?? this._level ?? 0) + step)));
    };
    this._keys.forEach((key, i) => key.onclick = () => this._preset(i));
  }

  _toggle() {
    this._sendCommand((this._pendingLevel ?? this._level) > 0 ? 'Control.Off' : 'Control.On');
  }

  _previewLevel(level) {
    this._pendingLevel = level;
    this._render();
    clearTimeout(this._levelTimer);
    this._levelTimer = setTimeout(() => this._restoreLevel(), 3000);
  }

  _setLevel(level) {
    this._previewLevel(level);
    if (level) this._sendCommand('Control.Level', String(level));
    else this._sendCommand('Control.Off');
  }

  _restoreLevel() {
    this._pendingLevel = null;
    if (!this._disposed) this._render();
  }

  async _preset(index) {
    if (index !== this._selected) return this._applyColor(index);
    const color = this._colors[index];
    if (!this.pickColor) {
      this._picker.value = color;
      this._picker.onchange = () => this._applyColor(index, this._picker.value);
      this._picker.click();
      return;
    }
    const picked = await this.pickColor(color);
    if (picked && picked.toLowerCase() !== color.toLowerCase()) this._applyColor(index, picked);
  }

  _applyColor(index, color) {
    if (this._disposed || !this._light || this._light.isOnline === false) return;
    if (color && /^#[0-9a-f]{6}$/i.test(color)) {
      this._colors[index] = color;
      this._options.setWidgetPreference?.('colorPresets', this._colors.join(','));
    }
    this._selected = index;
    // Recall the full preset. Turning the dial only changes the live level.
    const [h, s, v] = this._hsv(this._colors[index]);
    this._accent = this._hex({h, s});
    this._previewLevel(Math.round(v * 100));
    this._sendCommand('Control.ColorHsb', [h, s, v].join(','));
  }

  _hsv(color) {
    const [r,g,b] = color.slice(1).match(/../g).map(n => parseInt(n, 16));
    const max = Math.max(r,g,b), diff = max - Math.min(r,g,b);
    if (!diff) return [0,0,max/255];
    const hue = max === r ? (g-b)/diff : max === g ? 2+(b-r)/diff : 4+(r-g)/diff;
    return [((hue+6)%6)/6, diff/max, max/255];
  }

  _hex({h,s}) {
    return '#' + this._hsvToRgb(h,s,1).map(n => Math.round(n*255).toString(16).padStart(2,'0')).join('');
  }

  onDispose() {
    this._disposed = true;
    clearTimeout(this._levelTimer);
    clearTimeout(this._errorTimer);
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

}
