class AmbientDimmer extends ControllerInstance {
  settings = {
    defaultSize: 'medium',
    sizeOptions: ['small', 'medium', 'large'],
    transparentCard: true,
    boundModules: {
      dimmer: { label: 'Light', labelKey: 'light', typeFilter: 'Dimmer,Color', fieldFilter: 'Status.Level' }
    }
  };

  onCreate() {
    this._disposed = false;
    this._level = null;
    this._editing = false;
    this._pending = false;
    this._requestId = 0;
    this._timeout = null;
    const field = name => this.field(name).get();
    this._card = field('card');
    // The widget may be embedded at a different size from its dashboard preset.
    this._resize = new ResizeObserver(([entry]) => {
      if (this._disposed) return;
      const {width, height} = entry.contentRect;
      this._card.classList.toggle('small', height <= 235 || width >= height * 1.5);
      this._card.classList.toggle('short', height <= 160);
    });
    this._resize.observe(this._card);
    this._button = field('power_button');
    this._slider = field('brightness_slider');
    this._percentage = field('percentage');
    this._compact = field('compact_pct');
    this._feedback = field('feedback');
    this._module = this.getBoundModule('dimmer');
    const lang = this.utils?.preferences?.ui?.language || navigator.language;
    this._text = /^it/i.test(lang) ? {
      light: 'Luce', brightness: 'Luminosità', on: 'Accesa', off: 'Spenta',
      link: 'Associa una luce', unknown: 'Stato non disponibile',
      wait: 'In attesa di conferma…', timeout: 'Stato non confermato',
      error: 'Comando non riuscito'
    } : {
      light: 'Light', brightness: 'Brightness', on: 'On', off: 'Off',
      link: 'Select a light', unknown: 'State unavailable',
      wait: 'Waiting for confirmation…', timeout: 'State not confirmed',
      error: 'Command failed'
    };
    this._updateLabels();
    this._onPress = event => {
      const bounds = this._button.getBoundingClientRect();
      this._button.style.setProperty('--x', event.clientX - bounds.left + 'px');
      this._button.style.setProperty('--y', event.clientY - bounds.top + 'px');
    };
    this._onToggle = () => this._togglePower();
    this._button.addEventListener('pointerdown', this._onPress);
    this._button.addEventListener('click', this._onToggle);
    this._onInput = () => {
      if (this._disposed || this._slider.disabled) return;
      this._editing = true;
      this._display(this._slider.valueAsNumber);
    };
    this._onChange = () => {
      if (this._disposed || this._slider.disabled) return;
      const value = this._slider.valueAsNumber;
      this._editing = false;
      if (value === Math.round(this._level * 100)) this._paint();
      else this._send('Control.Level', String(value));
    };
    this._onCancel = () => {
      if (!this._editing) return;
      this._editing = false;
      this._paint();
    };
    this._slider.addEventListener('input', this._onInput);
    this._slider.addEventListener('change', this._onChange);
    this._slider.addEventListener('pointercancel', this._onCancel);
    this._slider.addEventListener('blur', this._onCancel);
    this._field = this._module?.field('Status.Level');
    this._readLevel();
    if (this._field) this.subscribe(this._field, () => this._readLevel());
    this._translations = [];
    for (const [key, fallback] of Object.entries(this._text)) {
      const subscription = this.translate?.(key, {scope: 'widget', fallback})?.subscribe(value => {
        if (this._disposed || !value || value === key || this._text[key] === value) return;
        this._text[key] = value;
        if (key === 'light' || key === 'brightness') this._updateLabels();
        this._paint(this._errorKey);
      });
      if (subscription) this._translations.push(subscription);
    }
  }

  _updateLabels() {
    const name = this._module?.name?.trim() || this._text.light;
    this.field('title').get().textContent = name;
    this.field('title').get().title = name;
    this.field('label').get().textContent = this._text.brightness;
    this._button.setAttribute('aria-label', name);
    this._slider.setAttribute('aria-label', name + ' · ' + this._text.brightness);
  }

  _readLevel() {
    if (this._disposed) return;
    const raw = this._field?.value;
    const value = raw == null || String(raw).trim() === '' ? NaN : this._field.decimalValue ?? Number(raw);
    this._level = Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
    if (this._level === null) this._editing = false;
    if (this._pending && this._level !== null) {
      const target = this._expected;
      const confirmed = target === 'on' ? this._level > 0
        : target === 'off' || target === 0 ? this._level === 0
        : this._level > 0 && Math.abs(Math.round(this._level * 100) - target) <= 1;
      if (confirmed) this._finishRequest();
    }
    this._paint();
  }

  _display(percent) {
    const text = percent === null ? '—' : percent + '%';
    this._percentage.textContent = text;
    this._compact.textContent = text;
    this._slider.value = String(percent ?? 0);
    this._slider.setAttribute('aria-valuetext', text);
    this._card.style.setProperty('--level', (percent ?? 0) + '%');
  }

  _paint(errorKey) {
    if (this._disposed) return;
    const known = this._level !== null;
    const on = known && this._level > 0;
    const enabled = known && typeof this._module?.control === 'function' && !this._pending;
    this._card.classList.toggle('is-on', on);
    this._card.style.setProperty('--intensity', on ? String(0.3 + this._level * 0.7) : '0');
    this._button.disabled = this._slider.disabled = !enabled;
    if (known) this._button.setAttribute('aria-pressed', String(on));
    else this._button.removeAttribute('aria-pressed');
    const t = this._text;
    this._errorKey = errorKey;
    this._feedback.textContent = t[errorKey] || (!this._module ? t.link : this._pending ? t.wait
      : !known ? t.unknown : on ? t.on : t.off);
    this._feedback.classList.toggle('error', !!errorKey);
    if (!this._editing) {
      this._display(this._pending && typeof this._expected === 'number' ? this._expected
        : known ? Math.round(this._level * 100) : null);
    }
  }

  _togglePower() {
    if (this._disposed || this._pending || this._level === null || this._button.disabled) return;
    this._send(this._level > 0 ? 'Control.Off' : 'Control.On');
  }

  async _send(command, value) {
    if (this._disposed || this._pending || this._level === null) return;
    const target = this.getBoundModule('dimmer');
    if (!target || target !== this._module || typeof target.control !== 'function') {
      this._paint('link');
      return;
    }
    const id = ++this._requestId;
    this._pending = true;
    this._expected = command === 'Control.On' ? 'on' : command === 'Control.Off' ? 'off' : Number(value);
    this._paint();
    this._timeout = window.setTimeout(() => {
      if (this._disposed || id !== this._requestId || !this._pending) return;
      this._finishRequest();
      this._paint('timeout');
    }, 8000);
    try {
      const result = value === undefined ? await target.control(command) : await target.control(command, value);
      if (this._disposed || id !== this._requestId || !this._pending) return;
      if (result === false) throw new Error(this._text.error);
    } catch (error) {
      if (this._disposed || id !== this._requestId || !this._pending) return;
      this._finishRequest();
      this._paint('error');
    }
  }

  _finishRequest() {
    this._pending = false;
    this._expected = null;
    if (this._timeout !== null) window.clearTimeout(this._timeout);
    this._timeout = null;
  }

  onDispose() {
    this._resize.disconnect();
    this._button.removeEventListener('pointerdown', this._onPress);
    this._button.removeEventListener('click', this._onToggle);
    this._disposed = true;
    for (const subscription of this._translations) subscription.unsubscribe?.();
    this._requestId++;
    this._finishRequest();
    if (this._slider) {
      this._slider.removeEventListener('input', this._onInput);
      this._slider.removeEventListener('change', this._onChange);
      this._slider.removeEventListener('pointercancel', this._onCancel);
      this._slider.removeEventListener('blur', this._onCancel);
    }
    this._module = null;
    this._field = null;
  }
}