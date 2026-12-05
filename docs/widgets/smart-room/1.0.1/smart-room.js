class SmartRoom extends ControllerInstance {
  settings = {
    defaultSize: 'big', sizeOptions: ['medium', 'big'],
    boundModules: {
      light: {label: 'First light', labelKey: 'first', typeFilter: 'Light,Dimmer,Color'},
      light2: {label: 'Second light', labelKey: 'second', typeFilter: 'Light,Dimmer,Color'},
      climate: {label: 'Climate sensor', labelKey: 'climate', fieldFilter: 'Sensor.Temperature,Sensor.Humidity'}
    }
  };
  labels = {title: 'Smart Room', first: 'First light', second: 'Second light', climate: 'Climate sensor',
    temperature: 'Temperature', humidity: 'Humidity', on: 'On', off: 'Off', unbound: 'Not configured',
    unavailable: 'Unavailable', failed: 'Command failed'};

  el(key) { return this.field(key).get(); }

  onCreate() {
    this.disposed = false;
    this.lights = ['light', 'light2'];
    for (const role of [...this.lights, 'climate']) {
      const mod = this.getBoundModule(role);
      if (mod) this.subscribe(mod, () => this.render());
    }
    this.declare({switchLight: role => this.switchLight(role)});
    this.render();
    for (const [key, fallback] of Object.entries(this.labels)) {
      this.translate?.(key, {scope: 'widget', fallback})?.subscribe(value => {
        if (this.disposed || !value || value === key) return;
        this.labels[key] = value;
        this.render();
      });
    }
  }

  switchLight(role) {
    const module = this.getBoundModule(role);
    if (!module || module.isOnline === false) return;
    this.el('feedback').textContent = '';
    module.control('Control.Toggle').subscribe({error: () => {
      if (!this.disposed) this.el('feedback').textContent = this.labels.failed;
    }});
  }

  render() {
    this.el('title').textContent = this.labels.title;
    for (const role of this.lights) {
      const mod = this.getBoundModule(role);
      const value = mod?.field('Status.Level')?.value;
      const known = mod?.isOnline !== false && value != null && String(value).trim() !== '' && Number.isFinite(Number(value));
      const on = known && Number(value) > 0;
      const button = this.el(role);
      button.disabled = !mod || mod.isOnline === false;
      button.classList.toggle('on', on);
      if (known) button.setAttribute('aria-pressed', String(on));
      else button.removeAttribute('aria-pressed');
      this.el(role + '_name').textContent = mod?.name || this.labels[role === 'light' ? 'first' : 'second'];
      this.el(role + '_state').textContent = !mod ? this.labels.unbound : !known ? this.labels.unavailable : this.labels[on ? 'on' : 'off'];
    }
    const climate = this.getBoundModule('climate');
    this.el('sensor').textContent = climate?.name || this.labels.climate;
    for (const [key, parameter] of [['temperature','Sensor.Temperature'], ['humidity','Sensor.Humidity']]) {
      this.el(key + '_label').textContent = this.labels[key];
      const field = climate?.isOnline === false ? null : climate?.field(parameter);
      const temperatureUnit = utils.preferences?.units?.temperature || 'C';
      const unit = key === 'humidity' ? '%' : ['C', 'F'].includes(temperatureUnit) ? '°' + temperatureUnit : temperatureUnit;
      this.el(key).textContent = field?.value != null && String(field.value).trim() !== '' && Number.isFinite(field.decimalValue)
        ? utils.format.fieldValue(field) + ' ' + unit : '—';
    }
  }

  onDispose() { this.disposed = true; }
}
