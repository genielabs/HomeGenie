class RoomAir extends ControllerInstance {
  settings = {
    defaultSize: 'large', sizeOptions: ['medium', 'large'],
    boundModules: {
      temperature: {label: 'Temperature', labelKey: 'temperature', fieldFilter: 'Sensor.Temperature'},
      humidity: {label: 'Humidity', labelKey: 'humidity', fieldFilter: 'Sensor.Humidity'}
    }
  };
  labels = {title:'Room climate', temperature:'Temperature', humidity:'Humidity', wake:'Wake the kitten', demo:'Demo'};
  demoReadings = [[21.4,54], [26.2,77], [17.5,46]];
  el(name) { return this.field(name).get(); }

  onCreate() {
    this.base = new URL(this.context.componentId, document.baseURI);
    const room = this.el('room');
    room.style.setProperty('--frame', 'url("' + new URL('wood-frame.webp', this.base).href + '")');
    const fit = () => {
      if (!room.clientWidth || !room.clientHeight) return;
      const layout = room.clientWidth / room.clientHeight >= 1.35 ? 'wide' : 'compact';
      if (room.dataset.layout === layout) return;
      room.dataset.layout = layout;
      this.el('backdrop').src = new URL(layout === 'wide' ? 'room.webp' : 'room-square.webp',this.base).href;
    };
    fit();
    this.resize = new ResizeObserver(fit);
    this.resize.observe(room);
    this.roles = this.context.options().configuration?.boundModules || {};
    this.temperatureSensor = this.getBoundModule('temperature');
    this.humiditySensor = this.getBoundModule('humidity');
    this.demo = !this.temperatureSensor && !this.humiditySensor && !this.roles.temperature && !this.roles.humidity;
    this.demoStep = 0;
    this.subs = [];
    this.reactions = [];
    this.wake = () => {
      if (this.demo) {
        this.demoStep = (this.demoStep + 1) % this.demoReadings.length;
        this.render();
      }
      this.reactions.forEach(animation => animation.cancel());
      const blink = (image, open, closed) => image.animate([
        {opacity:closed}, {opacity:open,offset:.08}, {opacity:open,offset:.9}, {opacity:closed}
      ], 1600);
      this.reactions = [blink(this.el('asleep'),0,1), blink(this.el('awake'),1,0)];
    };
    this.el('cat').addEventListener('click', this.wake);
    for (const mod of new Set([this.temperatureSensor, this.humiditySensor])) {
      if (mod) this.subs.push(this.subscribe(mod, () => this.render()));
    }
    this.render();
    for (const [key, fallback] of Object.entries(this.labels)) {
      this.subs.push(this.translate(key,{scope:'widget',fallback}).subscribe(value => {
        if (this.closed || !value || value === key) return;
        this.labels[key] = value;
        this.render();
      }));
    }
  }

  reading(mod, field) {
    if (!mod || mod.isOnline === false) return null;
    const raw = mod.field(field)?.value;
    if (raw == null || String(raw).trim() === '') return null;
    const value = Number(String(raw).trim().replace(',','.'));
    return Number.isFinite(value) ? value : null;
  }

  render() {
    if (this.closed) return;
    // A combined climate sensor can supply both fields from a single binding.
    const tSensor = this.temperatureSensor || (!this.roles.temperature && this.humiditySensor);
    const hSensor = this.humiditySensor || (!this.roles.humidity && this.temperatureSensor);
    const [temp, humidity] = this.demo ? this.demoReadings[this.demoStep] :
      [this.reading(tSensor,'Sensor.Temperature'), this.reading(hSensor,'Sensor.Humidity')];
    const names = [...new Set([tSensor?.name, hSensor?.name].filter(Boolean))].join(' · ');
    this.el('source').textContent = this.demo ? this.labels.demo : names;
    this.el('source').title = names;
    this.el('title').textContent = this.labels.title;
    this.el('temperatureLabel').textContent = this.labels.temperature;
    this.el('humidityLabel').textContent = this.labels.humidity;
    this.el('temperature').textContent = temp == null ? '—' : utils.format.fieldValue({key:'Sensor.Temperature',value:temp});
    const unit = utils.preferences?.units?.temperature || 'C';
    this.el('temperatureUnit').textContent = temp == null ? '' : unit === 'K' ? 'K' : '°' + unit;
    this.el('humidity').textContent = humidity == null ? '—' : utils.format.fieldValue({key:'Sensor.Humidity',value:humidity});
    this.el('humidityUnit').textContent = humidity == null ? '' : '%';
    this.el('glass').style.opacity = humidity == null ? 0 : Math.max(0, Math.min(1, (humidity-60)/20));
    const pose = temp == null ? 'loaf' : temp < 19 ? 'curl' : temp >= 25 ? 'stretch' : 'loaf';
    const cat = this.el('cat');
    cat.setAttribute('aria-label', this.labels.wake);
    if (cat.dataset.pose !== pose) {
      cat.dataset.pose = pose;
      for (const state of ['asleep', 'awake']) this.el(state).src = new URL(pose+'-'+state+'.webp',this.base).href;
    }
  }

  onDispose() {
    this.closed = true;
    this.resize.disconnect();
    this.reactions.forEach(animation => animation.cancel());
    this.el('cat').removeEventListener('click',this.wake);
    this.subs.forEach(sub => sub?.unsubscribe?.());
  }
}
