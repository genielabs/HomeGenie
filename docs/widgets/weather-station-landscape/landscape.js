class WeatherStationLandscape extends ControllerInstance {
  settings = {
    defaultSize: 'large',
    sizeOptions: ['small', 'medium', 'large'],
    dashboard: true,
    transparentCard: true,
    boundModules: {
      sensor: {label: 'Weather sensor', labelKey: 'sensor', fieldFilter: 'Sensor.Temperature,Sensor.Humidity'}
    }
  };

  labels = {temperature:'Temperature', humidity:'Humidity', missing:'No station', unknown:'Update time unknown', night:'Night mode'};
  subscriptions = [];
  el(key) { return this.field(key).get(); }

  onCreate() {
    const options = this.context.options();
    const card = this.el('station');
    card.classList.toggle('dashboard', options.dashboardPage === true || options.configuration?.size === 'dashboard');
    this.sensor = this.getBoundModule('sensor');
    this.night = options.configuration?.widgetPreferences?.landscapeNight === 'on';
    this.toggle = () => {
      this.night = !this.night;
      this.paint();
      const value = this.night ? 'on' : 'off';
      if (options.setWidgetPreference) options.setWidgetPreference('landscapeNight', value);
      else if (options.configuration) {
        options.configuration.widgetPreferences = {...options.configuration.widgetPreferences, landscapeNight:value};
      }
    };
    this.el('night').addEventListener('click', this.toggle);
    this.resize = new ResizeObserver(() => {
      const ratio = card.clientWidth / card.clientHeight;
      card.dataset.layout = ratio < 1.28 ? 'medium' : card.clientWidth < 440 ? 'small' : 'large';
    });
    this.resize.observe(card);
    this.refresh = () => {
      if (this.closed || document.hidden || this.inactive) return;
      this.paint();
      this.render();
    };
    this.view().on('refresh:inactive', () => { this.inactive = true; });
    this.view().on('refresh:active', () => { this.inactive = false; this.refresh(); });
    document.addEventListener('visibilitychange', this.refresh);
    this.timer = setInterval(this.refresh, 60000);
    if (this.sensor) this.subscriptions.push(this.subscribe(this.sensor, () => this.refresh()));
    this.refresh();
    for (const [key, fallback] of Object.entries(this.labels)) {
      this.subscriptions.push(this.translate(key, {scope:'widget', fallback}).subscribe(text => {
        if (this.closed || !text || text === key) return;
        this.labels[key] = text;
        this.render();
      }));
    }
  }

  // Local time anchors. Keep the sky behind the readings dark in every scene.
  palettes = {
    night: ['07032e','021b40','034365','36afaf','9af4db','0d6179','06415d','074865','032d44','043b54','022a40','001725'],
    dawn:  ['272454','543c68','aa5167','ffad7b','ffe9ac','b56478','784968','814664','50375d','533655','342848','1d1b33'],
    day:   ['07386c','07528c','2275a7','79ceed','eafffc','70afd3','427ba3','4389ad','286889','276689','164668','082f4a'],
    dusk:  ['18133e','462756','8c3657','ff9046','ffdc83','ae5866','774064','783758','482448','502b50','311e40','190f29']
  };

  paint(now = new Date()) {
    const hour = this.night ? 0 : now.getHours() + now.getMinutes()/60;
    const stops = [[0,'night'],[5,'night'],[6.5,'dawn'],[9,'day'],[16.5,'day'],[19,'dusk'],[21,'night'],[24,'night']];
    const end = stops.findIndex(([time]) => time > hour);
    const [startTime, from] = stops[end-1];
    const [endTime, to] = stops[end];
    const fraction = (hour-startTime)/(endTime-startTime);
    const style = this.el('station').style;
    const sky = ['top','center','low','light','glow'];
    this.palettes[from].forEach((hex, i) => {
      const rgb = [0,2,4].map(pos => {
        const a = parseInt(hex.slice(pos,pos+2),16);
        const b = parseInt(this.palettes[to][i].slice(pos,pos+2),16);
        return Math.round(a + (b-a)*fraction);
      });
      style.setProperty('--' + (sky[i] || 'ridge'+(i-5)), 'rgb('+rgb.join(',')+')');
    });
    this.el('night').setAttribute('aria-pressed', String(this.night));
  }

  value(field) {
    if (this.sensor?.isOnline === false || !field || !String(field.value ?? '').trim()) return null;
    const n = Number(String(field.value).trim().replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  show(key, text, unit, limit) {
    const span = this.el(key);
    span.textContent = text ?? '—';
    span.parentElement.classList.toggle('compact', text?.length > limit);
    span.parentElement.classList.toggle('extra-compact', text?.length > limit+1);
    this.el(key+'_unit').textContent = text == null ? '' : unit;
    const label = this.el(key+'_label');
    label.textContent = label.title = this.labels[key];
  }

  render() {
    const t = this.sensor?.field('Sensor.Temperature');
    const h = this.sensor?.field('Sensor.Humidity');
    const c = this.value(t);
    const rh = this.value(h);
    const hasHumidity = rh != null && rh >= 0 && rh <= 100;
    const unit = utils.preferences?.units?.temperature || 'C';
    const temperature = c == null ? null : unit === 'F' ? c*1.8+32 : unit === 'K' ? c+273.15 : c;
    this.show('temperature', c == null ? null : temperature.toFixed(1), unit === 'K' ? 'K' : '°'+unit, 4);
    this.show('humidity', hasHumidity ? String(Math.round(rh)) : null, '%', 2);
    const name = this.el('sensor_name');
    name.textContent = name.title = this.sensor?.name || this.labels.missing;
    const dot = this.el('status_dot');
    const count = Number(c != null) + Number(hasHumidity);
    dot.classList.toggle('unknown', count === 0);
    dot.classList.toggle('partial', count === 1);
    dot.title = this.labels.temperature + (c != null ? ' ✓' : ' —') + ' · ' + this.labels.humidity + (hasHumidity ? ' ✓' : ' —');
    dot.setAttribute('aria-label', dot.title);
    const times = [t,h].map(field => Number(field?.timestamp)).filter(ms => ms > 0 && ms <= 8640000000000000);
    const latest = times.length ? new Date(Math.max(...times)) : null;
    this.el('last_update').textContent = latest ? [latest.getHours(), latest.getMinutes()].map(n => String(n).padStart(2,'0')).join(':') : '--:--';
    const clock = this.el('clock');
    clock.title = latest ? latest.toLocaleString() : this.labels.unknown;
    clock.setAttribute('aria-label', clock.title);
    const button = this.el('night');
    button.title = this.labels.night;
    button.setAttribute('aria-label', button.title);
  }

  onDispose() {
    this.closed = true;
    clearInterval(this.timer);
    this.resize.disconnect();
    document.removeEventListener('visibilitychange', this.refresh);
    this.el('night').removeEventListener('click', this.toggle);
    this.subscriptions.forEach(sub => sub?.unsubscribe?.());
  }
}
