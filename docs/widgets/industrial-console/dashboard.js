class IndustrialConsole extends ControllerInstance {
  settings = {
    defaultSize: 'dashboard',
    sizeOptions: [],
    boundModules: {
      light: { label: "Main light and knob", labelKey: "main_light_and_knob", typeFilter: 'light,dimmer,color', defaultModule: 'HomeAutomation.PhilipsHue:1' },
      auxiliary: { label: "Light mechanical switch", labelKey: "light_mechanical_switch", typeFilter: 'light,dimmer,color', defaultModule: 'HomeAutomation.PhilipsHue:2' },
      climate: { label: "Temperature and humidity sensor", labelKey: "temperature_and_humidity_sensor", fieldFilter: 'Sensor.Temperature,Sensor.Humidity', defaultModule: 'HomeAutomation.Demo:1' },
      power: { label: "Power meter", labelKey: "power_meter", fieldFilter: 'EnergyMonitor.WattLoad,Meter.Watts', defaultModule: 'HomeAutomation.EnergyMonitor:1' }
    }
  };

  labels = {
    "light_control": "LIGHT CONTROL",
    "off": "OFF",
    "on": "ON",
    "brightness": "BRIGHTNESS",
    "adjust_brightness": "Adjust brightness",
    "energy_status": "ENERGY STATUS",
    "thermal_monitor": "THERMAL MONITOR",
    "sensor_temperature": "Sensor temperature",
    "switch": "SWITCH",
    "ambient_humidity": "AMBIENT HUMIDITY",
    "relative_scale_0_100": "Relative scale 0–100%",
    "control_panel": "Control panel",
    "main_light_brightness": "Main light brightness",
    "switch_the_second_light": "Switch the second light",
    "main_light_and_knob": "Main light and knob",
    "light_mechanical_switch": "Light mechanical switch",
    "temperature_and_humidity_sensor": "Temperature and humidity sensor",
    "power_meter": "Power meter",
    "not_available": "Not available",
    "associate_a_light": "Associate a light",
    "pair_a_second_light": "Pair a second light",
    "pair_a_sensor": "Pair a sensor",
    "pair_a_meter": "Pair a meter",
    "status_not_available": "Status not available",
    "on_alt": "ON",
    "off_alt": "OFF",
    "light_count_not_available": "Light count not available",
    "second_light": "second light",
    "unable_to_send_command_check_the_connection": "Unable to send command. Check the connection to the device.",
    "command_sending": "Sending command to {name}…",
    "request_sent": "Command sent to {name}.",
    "request_unconfirmed": "Command to {name} unconfirmed. Check the device before trying again.",
    "toggle_device": "Toggle {name}",
    "active_light_count": "Lights on: {count}"
  };

  onLabelsReady() {
    this.readState();
  }

  onCreate() {
    import(new URL('localize.js', new URL(this.context.componentId, document.baseURI)).href)
      .then(({localize}) => localize(this))
      .catch(error => console.warn('Widget localization unavailable', error));
    this.disposed = false;
    this.commandSequence = 0;
    this.state = {};
    this.modules = {
      light: this.getBoundModule('light'),
      auxiliary: this.getBoundModule('auxiliary'),
      climate: this.getBoundModule('climate'),
      power: this.getBoundModule('power')
    };
    this.field('off_button').on('click', () => this.setPower(false));
    this.field('on_button').on('click', () => this.setPower(true));
    this.field('aux_button').on('click', () => this.toggleAux());
    this.field('level_input').on('input', event => this.previewLevel(event));
    this.field('level_input').on('change', event => this.setBrightness(Number(event.target.value)));
    this.expose('setBrightness', value => this.setBrightness(value));
    this.expose('setPower', on => this.setPower(on));
    this.expose('toggleAux', () => this.toggleAux());
    this.readState();
    Object.values(this.modules).forEach(module => {
      if (module) this.subscribe(module, () => this.readState());
    });
  }

  numeric(field) {
    const value = field?.decimalValue;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  formatted(field, suffix = '') {
    if (this.numeric(field) === null || field.value == null || String(field.value).trim() === '') {
      return this.labels.not_available;
    }
    return utils.format.fieldValue(field) + suffix;
  }

  lightCount(modules, level, auxiliary) {
    const measured = this.formatted(modules.power?.field('EnergyMonitor.OperatingLights'));
    if (measured !== this.labels.not_available) return measured;
    // Basic power meters expose watts only. Count known, distinct bound lights.
    if (level === null || level < 0 || level > 1 || auxiliary === null || auxiliary < 0) {
      return this.labels.not_available;
    }
    const { light, auxiliary: second } = modules;
    const same = light === second || (light.id != null && light.id === second.id);
    return String(Number(level > 0) + Number(!same && auxiliary > 0));
  }

  readState() {
    const m = this.modules;
    const level = this.numeric(m.light?.field('Status.Level'));
    const auxiliary = this.numeric(m.auxiliary?.field('Status.Level'));
    const temperatureField = m.climate?.field('Sensor.Temperature');
    const humidityField = m.climate?.field('Sensor.Humidity');
    const powerField = m.power?.field('EnergyMonitor.WattLoad') || m.power?.field('Meter.Watts');
    const temperatureUnit = utils.preferences?.units?.temperature || 'C';
    const powerUnit = powerField?.key === 'Meter.Watts' ? utils.preferences?.units?.power || 'W' : 'W';
    this.state = {
      level: level !== null && level >= 0 && level <= 1 ? level : null,
      auxiliary: auxiliary !== null && auxiliary >= 0 ? auxiliary : null,
      temperature: this.formatted(temperatureField, temperatureUnit === 'K' ? ' K' : '°' + temperatureUnit),
      humidity: this.numeric(humidityField),
      humidityText: this.formatted(humidityField, '%'),
      power: this.formatted(powerField, ' ' + powerUnit),
      powerAvailable: this.numeric(powerField) !== null,
      operatingLights: this.lightCount(m, level, auxiliary)
    };
    this.refreshUI();
  }

  refreshUI() {
    const model = this.model();
    const s = this.state;
    const m = this.modules;
    model.light_name = m.light?.name || this.labels.associate_a_light;
    model.aux_name = m.auxiliary?.name || this.labels.pair_a_second_light;
    model.climate_name = m.climate?.name || this.labels.pair_a_sensor;
    model.humidity_name = model.climate_name;
    model.power_name = m.power?.name || this.labels.pair_a_meter;
    model.light_status = s.level === null ? this.labels.status_not_available : s.level > 0 ? this.labels.on_alt : this.labels.off_alt;
    model.aux_status = s.auxiliary === null ? this.labels.status_not_available : s.auxiliary > 0 ? this.labels.on_alt : this.labels.off_alt;
    model.temperature = s.temperature;
    model.humidity = s.humidityText;
    model.power_value = s.power;
    model.lights_count = s.operatingLights === this.labels.not_available ? this.labels.light_count_not_available : this.labels.active_light_count.replace('{count}', () => s.operatingLights);
    const range = this.field('level_input').get();
    range.disabled = s.level === null;
    range.value = s.level === null ? 0 : Math.round(s.level * 100);
    this.renderDial(s.level === null ? null : Math.round(s.level * 100));
    const off = this.field('off_button').get();
    const on = this.field('on_button').get();
    off.disabled = on.disabled = s.level === null;
    off.classList.remove('selected');
    on.classList.remove('selected');
    if (s.level !== null) (s.level > 0 ? on : off).classList.add('selected');
    const lever = this.field('aux_button').get();
    lever.disabled = s.auxiliary === null;
    lever.setAttribute('aria-label', this.labels.toggle_device.replace('{name}', () => m.auxiliary?.name || this.labels.second_light));
    lever.setAttribute('aria-pressed', String(s.auxiliary !== null && s.auxiliary > 0));
    if (s.auxiliary > 0) lever.classList.add('engaged');
    else lever.classList.remove('engaged');
    this.field('dial').get().style.opacity = s.level === null ? '.4' : '1';
    this.view().find('.spectrum').get().style.opacity = s.powerAvailable ? '1' : '.15';
    const bars = this.field('humidity_bars').get().children;
    const count = s.humidity === null ? 0 : Math.ceil(Math.min(100, Math.max(0, s.humidity)) / 25);
    Array.from(bars).forEach((bar, index) => {
      if (index < count) bar.classList.add('lit');
      else bar.classList.remove('lit');
    });
  }

  renderDial(value) {
    this.model().brightness = value === null ? '—' : value + '%';
    this.field('needle').get().style.transform = 'rotate(' + (-135 + (value || 0) * 2.7) + 'deg)';
  }

  previewLevel(event) {
    const value = Math.round(Number(event.target.value));
    this.renderDial(value);
    this.trigger('brightness-preview', { value });
  }

  setBrightness(value) {
    if (this.disposed || this.state.level === null || !Number.isFinite(Number(value))) return;
    const level = Math.round(Math.min(100, Math.max(0, Number(value))));
    this.trigger('brightness-changed', { value: level });
    this.send(this.modules.light, 'Control.Level', level);
  }

  setPower(on) {
    if (this.disposed || this.state.level === null) return;
    this.trigger('power-requested', { role: 'light', value: Boolean(on) });
    this.send(this.modules.light, on ? 'Control.On' : 'Control.Off');
  }

  toggleAux() {
    if (this.disposed || this.state.auxiliary === null) return;
    this.trigger('power-requested', { role: 'auxiliary', action: 'toggle' });
    this.send(this.modules.auxiliary, 'Control.Toggle');
  }

  showFeedback(message) {
    clearTimeout(this.feedbackTimer);
    const status = this.view().find('.snackbar').get();
    status.textContent = message;
    status.showPopover?.();
    this.feedbackTimer = setTimeout(() => {
      status.hidePopover?.();
      status.textContent = '';
    }, 3500);
  }

  send(module, command, value) {
    if (!module || this.disposed) return;
    const sequence = ++this.commandSequence;
    const notify = label => {
      if (!this.disposed && sequence === this.commandSequence) {
        this.showFeedback(label.replace('{name}', () => module.name));
      }
    };
    this.commandSubscription?.unsubscribe();
    notify(this.labels.command_sending);
    try {
      const request = value === undefined ? module.control(command) : module.control(command, value);
      if (request?.subscribe) {
        this.commandSubscription = request.subscribe({
          next: () => notify(this.labels.request_sent),
          error: () => notify(this.labels.request_unconfirmed)
        });
      }
    } catch (error) {
      notify(this.labels.unable_to_send_command_check_the_connection);
    }
  }

  onDispose() {
    this.labelsDisposed = true;
    this.disposed = true;
    clearTimeout(this.feedbackTimer);
    this.commandSubscription?.unsubscribe();
  }
}
