class MiniSmartLight extends ControllerInstance {
  // The drawing API reserves the value above 24-bit RGB for the Mini's current color.
  lightColorPixel = 0x1000000;
  stateChecks = new Map();
  requests = new Set();

  // Static 16 × 16 frames from Panel’s LED Matrix Player, in Mini script coordinates.
  drawingPresets = [
    {
      name: "Pac-Man Ghost",
      previewColor: "#00ff00",
      palette: [0, this.lightColorPixel, 0xffffff],
      rows: [
        "0000000000000000",
        "0000111111110000",
        "0011111111111100",
        "0111111111111110",
        "0111222211222210",
        "0111222211222210",
        "0111200211200210",
        "0111200211200210",
        "0111111111111110",
        "0111111111111110",
        "0111111111111110",
        "0111111111111110",
        "0111111111111110",
        "0111011111101110",
        "0100011001100010",
        "0000000000000000"
      ]
    },
    {
      name: "Super Mario Mushroom",
      previewColor: "#3bb0ff",
      palette: [this.lightColorPixel, 0, 0xf44236, 0xffffff],
      rows: [
        "0000011111100000",
        "0001122223311000",
        "0013322223333100",
        "0133222222333310",
        "0132233322233310",
        "1222333332222221",
        "1222333332223321",
        "1322333332233331",
        "1332233322233331",
        "1332222222223321",
        "1322111111112221",
        "0111331331331110",
        "0013331331333100",
        "0013333333333100",
        "0001333333331000",
        "0000111111110000"
      ]
    },
    {
      name: "Witch",
      previewColor: "#00ffff",
      palette: [this.lightColorPixel, 0x03010d, 0x715e9e, 0x7656c0, 0xbf8519, 0xc47144, 0xe46d26, 0xd47733, 0x865595, 0xf5dea4, 0x310100, 0xe9e6b9, 0x121000, 0xe1d88d, 0xdcaa32, 0xeec330],
      rows: [
        "0000000111111000",
        "0000001233222100",
        "0000012333321100",
        "0000012232211000",
        "0000145657651000",
        "1101222888822100",
        "1511159649665100",
        "0a51191991966110",
        "00a51b19919a4510",
        "0001519999911100",
        "0000191c11c00000",
        "0001412221000000",
        "000162221d100000",
        "00011111efd10000",
        "00000000ae110000",
        "0000000001100000"
      ]
    },
    {
      name: "Fire Flower",
      previewColor: "#ffffff",
      palette: [this.lightColorPixel, 0, 0xf7401b, 0xfd6d20, 0xefc039, 0xffffff, 0x8bcb61],
      rows: [
        "0000111111110000",
        "0011222222221100",
        "0122233333322210",
        "1223341441433221",
        "1223451551543221",
        "1223341441433221",
        "0122233333322210",
        "0011222222221100",
        "0001111111111000",
        "0110001661000110",
        "1661101661011661",
        "1666111661166661",
        "1666661661666661",
        "0166661661666610",
        "0011666666661100",
        "0000111111110000"
      ]
    },
    {
      name: "Classic Mario",
      previewColor: "#f57f17",
      palette: [this.lightColorPixel, 0xb71c1c, 0x795548, 0xffccbc, 0, 0x3949ab, 0xfafafa, 0xffc107],
      rows: [
        "0000001111100000",
        "0000011111111100",
        "0000222334300000",
        "0002323334333000",
        "0002322333433300",
        "0002233334444000",
        "0000033333330000",
        "0000115111100000",
        "0001115115111000",
        "0011115555111100",
        "0066617557166600",
        "0066555555556600",
        "0066555005556600",
        "0005550000555000",
        "0044400000044400",
        "0444400000044440"
      ]
    },
    {
      name: "Cute Cat",
      previewColor: "#ffff66",
      palette: [this.lightColorPixel, 0, 0xefcdb2, 0x616161, 0xb58530, 0xffffff, 0x30270a, 0xf69988],
      rows: [
        "0000000000000000",
        "1100001111000000",
        "1210012221000000",
        "1231132221000000",
        "1435344441000000",
        "1455444441000000",
        "1565464441000110",
        "1565564441001441",
        "1565564441001441",
        "1557555551101411",
        "0155555114414410",
        "0015555555541100",
        "0015555555551000",
        "0015151555151000",
        "0015151111151000",
        "0011111001111000"
      ]
    },
    {
      name: "Colorful Hearts",
      palette: [this.lightColorPixel, 0x3f51b5, 0x2196f3, 0xab47bc, 0x03a9f4, 0xf57f17, 0x00bcd4, 0x009688, 0xe91e63, 0x4caf50, 0xef9a9a, 0xe57373, 0x8bc34a, 0x9575cd, 0xcddc39],
      rows: [
        "1111111111111111",
        "2131322212331331",
        "2223222222333331",
        "4444245454233322",
        "4444444544243442",
        "6664444444444444",
        "5756888488844444",
        "9578aaa8bbb86666",
        "9998aa8bbbb85656",
        "c998aaa8bbb87576",
        "ccc8aa8bbbb87777",
        "cccc8aa8bb899997",
        "ddcdd88bb8999999",
        "dddddc888ccdcd99",
        "edddeee8cceedccc",
        "eedeeeeeeeeeeeee"
      ]
    },
    {
      name: "Smiling Emoji",
      palette: [0, 0xfff500],
      rows: [
        "0000000000000000",
        "0000011111100000",
        "0001111111111000",
        "0011111111111100",
        "0111111111111110",
        "0111001111001110",
        "0111001111001110",
        "0111111111111110",
        "0111111111111110",
        "0110111111110110",
        "0111011111101110",
        "0111100000011110",
        "0011111111111100",
        "0001111111111000",
        "0000011111100000",
        "0000000000000000"
      ]
    },
    {
      name: "No Entry Sign",
      palette: [0, 0xff0000, 0xffffff],
      rows: [
        "0000000000000000",
        "0000011111100000",
        "0001111111111000",
        "0011111111111100",
        "0111111111111110",
        "0111111111111110",
        "0111111111111110",
        "0112222222222110",
        "0112222222222110",
        "0111111111111110",
        "0111111111111110",
        "0111111111111110",
        "0011111111111100",
        "0001111111111000",
        "0000011111100000",
        "0000000000000000"
      ]
    },
    {
      name: "Warning Sign",
      palette: [0, 0xfff500],
      rows: [
        "0000000000000000",
        "0000000110000000",
        "0000000110000000",
        "0000001111000000",
        "0000001001000000",
        "0000011001100000",
        "0000011001100000",
        "0000111001110000",
        "0000111001110000",
        "0001111111111000",
        "0001111001111000",
        "0011111001111100",
        "0011111111111100",
        "0111111111111110",
        "0111111111111110",
        "0000000000000000"
      ]
    }
  ];

  settings = {
    defaultSize: 'dashboard',
    sizeOptions: [],
    boundModules: {
      device: {label: 'HomeGenie Mini', labelKey: 'homegenie_mini', typeFilter: 'Sensor', fieldFilter: 'LED.count'}
    }
  };

  ui = {
    "blue": "Blue",
    "brightness": "Brightness",
    "c1_is_unavailable_for_this_mini": "C1 is unavailable for this Mini",
    "choose_a_smart_light": "Choose a Smart Light",
    "classic_mario": "Classic Mario",
    "color": "Color",
    "colorful_hearts": "Colorful Hearts",
    "command_failed": "Command failed",
    "coral": "Coral",
    "could_not_send_drawing": "Could not send drawing",
    "current_light_color": "Current light color",
    "custom_color": "Custom color",
    "custom_drawing_color": "Custom drawing color",
    "cute_cat": "Cute Cat",
    "cyan": "Cyan",
    "drawing": "Drawing",
    "effect": "Effect",
    "eraser": "Eraser",
    "fire_flower": "Fire Flower",
    "green": "Green",
    "homegenie_mini": "HomeGenie Mini",
    "led_drawing_grid": "LED drawing grid",
    "led_grid": "LED grid",
    "led_preview": "LED preview",
    "last_request_to_smart_light_failed": "Last request to Smart Light failed",
    "lavender": "Lavender",
    "light": "Light",
    "mini_led_dimensions_unavailable": "Mini LED dimensions unavailable",
    "mint": "Mint",
    "no_entry_sign": "No Entry Sign",
    "off": "Off",
    "on": "On",
    "orange": "Orange",
    "pac_man_ghost": "Pac-Man Ghost",
    "palette": "Palette",
    "pixels_painted_with_this_color_follow_the_light": "Pixels painted with this color follow the light",
    "power": "Power",
    "presets": "Presets",
    "purple": "Purple",
    "red": "Red",
    "select_an_effect": "Select an effect",
    "send_to_mini": "Send to Mini",
    "sending_to_smart_light": "Sending to Smart Light",
    "settings": "Settings",
    "sky_blue": "Sky blue",
    "smart_light_dashboard": "Smart Light dashboard",
    "smart_light_ready": "Smart Light ready",
    "smart_light_unavailable": "Smart Light unavailable",
    "smart_light_view": "Smart Light view",
    "smiling_emoji": "Smiling Emoji",
    "super_mario_mushroom": "Super Mario Mushroom",
    "the_drawing_has_too_many_color_regions_to_send_to_this_mini": "The drawing has too many color regions to send to this Mini",
    "the_drawing_no_longer_matches_the_mini_led_layout": "The drawing no longer matches the Mini LED layout",
    "turn_light_off": "Turn light off",
    "turn_light_on": "Turn light on",
    "undo": "Undo",
    "warm_white": "Warm white",
    "warning_sign": "Warning Sign",
    "white": "White",
    "witch": "Witch",
    "yellow": "Yellow",
    "led_count": "{count} LEDs"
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
    this.elements = Object.fromEntries(
      ['root', 'title', 'status', 'device_settings', 'power', 'level', 'level_value', 'color', 'preview', 'geometry', 'effect', 'feedback',
        'light_tab', 'drawing_tab', 'light_view', 'drawing_view', 'drawing_canvas', 'drawing_geometry',
        'drawing_presets', 'drawing_color', 'drawing_eraser', 'drawing_undo', 'drawing_send']
        .map(name => [name, this.field(name).get()])
    );
    this.palette = [...this.elements.root.querySelectorAll('[data-color]')];
    this.listeners = new AbortController();
    this.subscriptions = [];

    const device = this.getBoundModule('device');
    const deviceId = this.identity(device);
    if (deviceId.address === 'mini' && deviceId.domain) this.device = device;

    const listen = (element, type, callback) => element.addEventListener(type, callback, {signal: this.listeners.signal});
    const {power, level, color, effect} = this.elements;
    listen(power, 'click', () => this.setPower(!this.isLightOn()));
    const settings = this.elements.device_settings;
    if (settings) listen(settings, 'click', () => {
      if (this.device) this.showSettings?.(this.device.id, {adapterId: this.device.adapterId, deviceOptions: true});
    });
    listen(level, 'input', () => {
      this.levelDraft = Number(level.value) / 100;
      this.renderOutput();
    });
    listen(level, 'change', () => this.setLevel(Number(level.value)));
    listen(color, 'change', () => this.setColor(color.value));
    listen(effect, 'change', () => this.setEffect(effect.value));
    for (const swatch of this.palette) listen(swatch, 'click', () => this.setColor(swatch.dataset.color));
    this.presetLabels = {"Pac-Man Ghost": this.ui.pac_man_ghost, "Super Mario Mushroom": this.ui.super_mario_mushroom, "Witch": this.ui.witch, "Fire Flower": this.ui.fire_flower, "Classic Mario": this.ui.classic_mario, "Cute Cat": this.ui.cute_cat, "Colorful Hearts": this.ui.colorful_hearts, "Smiling Emoji": this.ui.smiling_emoji, "No Entry Sign": this.ui.no_entry_sign, "Warning Sign": this.ui.warning_sign};
    this.setupDrawing(listen);

    if (this.device) {
      this.resolveLight();
      this.subscriptions.push(this.subscribe(this.device, () => {
        if (this.light) {
          this.render();
        } else {
          this.resolveLight();
          this.readState();
        }
      }));
    }
    this.readState();
    if (this.device && !this.light) this.showFeedback(this.ui.c1_is_unavailable_for_this_mini);
  }

  identity(module) {
    const reference = module?.id ?? '';
    const separator = reference.lastIndexOf(':');
    return {
      domain: module?.domain ?? reference.slice(0, separator),
      address: module?.address ?? reference.slice(separator + 1),
      connector: /^panel-module:\/([^/]+)/.exec(reference)?.[1] ?? ''
    };
  }

  resolveLight() {
    const device = this.device;
    const deviceId = this.identity(device);
    const lightReference = deviceId.connector
      ? device.id.slice(0, device.id.lastIndexOf('/') + 1) + 'C1'
      : deviceId.domain + ':C1';
    const sibling = this.getModule(lightReference, device.adapterId);
    const siblingId = this.identity(sibling);
    const sameDevice = siblingId.address === 'C1' && siblingId.domain === deviceId.domain
      && siblingId.connector === deviceId.connector && sibling.type?.toLowerCase() === 'color';
    this.light = sameDevice ? sibling : null;
    if (this.light) {
      this.subscriptions.push(this.subscribe(this.light, field => this.readState(field)));
    }
  }

  value(module, key) {
    return module?.field(key)?.value ?? null;
  }

  parseLevel(value) {
    if (value == null || String(value).trim() === '') return null;
    const level = Number(String(value).replace(',', '.'));
    return Number.isFinite(level) && level >= 0 && level <= 1 ? level : null;
  }

  parseColor(value) {
    const values = String(value ?? '').split(',').map(Number);
    if (values.length < 3 || !values.slice(0, 3).every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
      return null;
    }
    return values;
  }

  readState(field) {
    const check = this.stateChecks.get(field?.key);
    if (check) check.fieldUpdates++;
    const value = key => field ? field.value : this.value(this.light, key);
    if (!field || field.key === 'Status.Level') {
      this.level = this.parseLevel(value('Status.Level'));
      if (this.level > 0) this.lastOnLevel = this.level;
    }
    if (!field || field.key === 'Status.ColorHsb') this.color = this.parseColor(value('Status.ColorHsb'));
    if (!field || field.key === 'FX.Style') this.activeEffect = String(value('FX.Style') ?? '');
    if (check?.matches()) this.clearStateCheck(check);
    this.render();
  }

  commandIntent(field) {
    return this.stateChecks.get(field)?.intent;
  }

  isLightOn() {
    return this.commandIntent('Status.Level')?.on ?? (this.level > 0);
  }

  displayedLevel() {
    const intent = this.commandIntent('Status.Level');
    return this.levelDraft ?? (intent ? intent.level : this.level);
  }

  displayedColor() {
    return this.commandIntent('Status.ColorHsb')?.color ?? this.color;
  }

  render() {
    const {root, title, power, level, color, effect} = this.elements;
    const intent = this.commandIntent('Status.Level');
    const on = this.isLightOn();
    const shownColor = this.displayedColor();
    const disabled = !this.light;
    this.renderStatus();
    const settings = this.elements.device_settings;
    if (settings) settings.hidden = !this.canShowDeviceSettings?.(this.device?.id, this.device?.adapterId);
    root.toggleAttribute('data-on', on);
    title.textContent = this.device?.name || this.light?.name || this.ui.choose_a_smart_light;
    power.textContent = this.level === null && !intent ? this.ui.power : on ? this.ui.on : this.ui.off;
    power.setAttribute('aria-pressed', String(on));
    power.setAttribute('aria-label', on ? this.ui.turn_light_off : this.ui.turn_light_on);
    power.disabled = disabled;
    level.disabled = disabled;
    color.disabled = disabled;
    if (shownColor) {
      color.value = this.colorHex(shownColor[0], shownColor[1]);
      this.drawingLightSwatch?.style.setProperty('--swatch', color.value);
    }
    for (const button of this.palette) {
      button.disabled = disabled;
      const swatch = this.colorHex(...this.hueAndSaturation(button.dataset.color));
      button.setAttribute('aria-pressed', String(shownColor != null && color.value === swatch));
    }
    this.renderEffects(effect, disabled);
    this.renderOutput();
    this.updateDrawingGeometry();
    this.renderDrawingControls();
    if (!this.elements.drawing_view.hidden) this.queueDrawingRender();
  }

  renderStatus() {
    const dot = this.elements.status;
    if (!dot) return;
    const state = !this.light ? 'unavailable' : this.requestFailed ? 'error' : this.requests.size ? 'sending' : 'ready';
    const label = {
      unavailable: this.ui.smart_light_unavailable,
      sending: this.ui.sending_to_smart_light,
      ready: this.ui.smart_light_ready,
      error: this.ui.last_request_to_smart_light_failed
    }[state];
    dot.dataset.state = state;
    dot.title = label;
    dot.setAttribute('aria-label', label);
  }

  renderEffects(select, disabled) {
    const registry = String(this.value(this.light, 'Widget.OptionField.FX.Style') ?? '');
    const options = registry.startsWith('select:') ? registry.split(':', 3)[2]?.split('|') ?? [] : [];
    this.effects = new Set(options.filter(name => /^[a-z0-9_][a-z0-9_-]*$/i.test(name)));
    const signature = options.join('|') + ' ' + (this.effects.has(this.activeEffect) ? '' : this.activeEffect);
    if (this.effectSignature !== signature) {
      this.effectSignature = signature;
      const optionFor = (value, label) => {
        const option = select.ownerDocument.createElement('option');
        option.value = value;
        option.textContent = label;
        return option;
      };
      select.replaceChildren(optionFor('', this.ui.select_an_effect));
      for (const id of this.effects) select.append(optionFor(id, this.effectLabel(id)));
      if (this.activeEffect && !this.effects.has(this.activeEffect)) {
        select.append(optionFor(this.activeEffect, this.effectLabel(this.activeEffect)));
      }
    }
    select.value = this.commandIntent('FX.Style')?.effect ?? this.activeEffect;
    select.disabled = disabled || !this.canCallMini() || this.effects.size === 0;
  }

  effectLabel(id) {
    return id.split(/[_-]/).map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  }

  canCallMini() {
    return Boolean(this.device) && typeof this.apiCall === 'function';
  }

  miniApi(path, data, options) {
    const {domain} = this.identity(this.device);
    return this.apiCall(`${domain}/${path}`, data, {...options, module: this.device});
  }

  setupDrawing(listen) {
    const controls = this.elements;
    this.drawingPalette = [...controls.drawing_view.querySelectorAll('[data-drawing-color]')];
    this.drawingLightSwatch = controls.drawing_view.querySelector('[data-drawing-color="light"]');
    this.setupDrawingPresets(listen);
    this.brush = Number.parseInt(controls.drawing_color.value.slice(1), 16);
    this.erasing = false;
    const switchView = drawing => {
      if (!drawing) this.endStroke();
      controls.light_view.hidden = drawing;
      controls.drawing_view.hidden = !drawing;
      controls.light_tab.setAttribute('aria-pressed', String(!drawing));
      controls.drawing_tab.setAttribute('aria-pressed', String(drawing));
      if (drawing) this.queueDrawingRender();
    };
    const selectColor = value => {
      if (value === 'light') {
        this.brush = this.lightColorPixel;
      } else {
        this.brush = Number.parseInt(value.slice(1), 16);
        controls.drawing_color.value = value;
      }
      this.erasing = false;
      this.renderDrawingControls();
    };
    listen(controls.light_tab, 'click', () => switchView(false));
    listen(controls.drawing_tab, 'click', () => switchView(true));
    for (const swatch of this.drawingPalette) {
      listen(swatch, 'click', () => selectColor(swatch.dataset.drawingColor));
    }
    listen(controls.drawing_color, 'change', () => selectColor(controls.drawing_color.value));
    listen(controls.drawing_eraser, 'click', () => {
      this.erasing = !this.erasing;
      this.renderDrawingControls();
    });
    listen(controls.drawing_undo, 'click', () => this.undoDrawing());
    listen(controls.drawing_send, 'click', () => this.sendDrawing());

    const canvas = controls.drawing_canvas;
    listen(canvas, 'pointerdown', event => {
      if (!this.drawing || this.stroke || event.button !== 0) return;
      const point = this.drawingPoint(event);
      this.stroke = {pointer: event.pointerId, point, color: this.erasing ? 0 : this.brush, previous: new Map()};
      canvas.setPointerCapture(event.pointerId);
      this.paintLine(point, point);
    });
    listen(canvas, 'pointermove', event => {
      if (this.stroke?.pointer !== event.pointerId) return;
      const point = this.drawingPoint(event);
      this.paintLine(this.stroke.point, point);
      this.stroke.point = point;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      listen(canvas, type, event => {
        if (this.stroke?.pointer === event.pointerId) this.endStroke();
      });
    }
    listen(canvas, 'contextmenu', event => event.preventDefault());
    listen(canvas, 'keydown', event => this.handleDrawingKey(event));
    listen(canvas, 'blur', () => {
      if (this.drawing) this.drawing.cursor = null;
      this.queueDrawingRender();
    });
  }

  setupDrawingPresets(listen) {
    const grid = this.elements.drawing_presets?.querySelector('.sl-presets');
    if (!grid) return;
    const document = grid.ownerDocument;
    for (const {name, palette, rows, previewColor} of this.drawingPresets) {
      const size = rows.length;
      const pixels = Uint32Array.from(rows.join(''), cell => palette[Number.parseInt(cell, 36)]);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sl-preset';
      button.title = this.presetLabels[name];
      button.setAttribute('aria-label', button.title);
      const thumbnail = document.createElement('canvas');
      thumbnail.width = thumbnail.height = size;
      thumbnail.setAttribute('aria-hidden', 'true');
      const ctx = thumbnail.getContext('2d');
      if (ctx) {
        for (let i = 0; i < pixels.length; i++) {
          const pixel = pixels[i];
          if (!pixel) continue;
          ctx.fillStyle = pixel === this.lightColorPixel ? previewColor : '#' + pixel.toString(16).padStart(6, '0');
          ctx.fillRect(size - 1 - i % size, Math.floor(i / size), 1, 1);
        }
      }
      button.append(thumbnail);
      listen(button, 'click', () => this.loadDrawingPreset(pixels, size, palette[0]));
      grid.append(button);
    }
  }

  loadDrawingPreset(preset, size, background) {
    if (!this.drawing) return;
    this.endStroke();
    const {columns, rows, pixels} = this.drawing;
    const side = Math.min(size, columns, rows);
    if (side < 2) return;
    const left = Math.floor((columns - side) / 2);
    const top = Math.floor((rows - side) / 2);
    const next = new Uint32Array(pixels.length).fill(background);
    for (let y = 0; y < side; y++) {
      const sourceY = Math.floor((y + 0.5) * size / side);
      for (let x = 0; x < side; x++) {
        const sourceX = Math.floor((x + 0.5) * size / side);
        next[(y + top) * columns + x + left] = preset[sourceY * size + sourceX];
      }
    }

    const previous = new Map();
    for (let i = 0; i < pixels.length; i++) {
      if (pixels[i] !== next[i]) previous.set(i, pixels[i]);
    }
    if (!previous.size) return;
    pixels.set(next);
    this.rememberDrawingEdit(previous);
    this.queueDrawingRender();
    this.renderDrawingControls();
  }

  updateDrawingGeometry() {
    const count = Number(this.value(this.device, 'LED.count'));
    const rows = Number(this.value(this.device, 'LED.rows'));
    const valid = Number.isInteger(count) && count > 0 && count <= 4096
      && Number.isInteger(rows) && rows > 0 && count % rows === 0;
    const {drawing_canvas: canvas, drawing_geometry: caption} = this.elements;
    if (!valid) {
      this.drawing = null;
      this.stroke = null;
      canvas.hidden = true;
      caption.textContent = this.ui.mini_led_dimensions_unavailable;
      return;
    }
    const columns = count / rows;
    if (this.drawing?.columns === columns && this.drawing.rows === rows) return;
    this.stroke = null;
    this.drawing = {columns, rows, pixels: new Uint32Array(count), history: []};
    this.pitch = Math.max(2, Math.min(20, Math.floor(2048 / Math.max(columns, rows))));
    canvas.width = columns * this.pitch;
    canvas.height = rows * this.pitch;
    canvas.hidden = false;
    caption.textContent = columns + ' × ' + rows;
    this.queueDrawingRender();
  }

  renderDrawingControls() {
    const {drawing_color: color, drawing_eraser: eraser, drawing_undo: undo, drawing_send: send} = this.elements;
    color.disabled = !this.drawing;
    eraser.disabled = !this.drawing;
    eraser.setAttribute('aria-pressed', String(this.erasing));
    undo.disabled = !this.drawing?.history.length && !this.stroke?.previous.size;
    send.disabled = !this.drawing || !this.canSendDrawing();
    const presets = this.elements.drawing_presets;
    if (presets) {
      presets.hidden = !this.drawing || this.drawing.rows < 2 || this.drawing.columns < 2;
    }
    const selected = this.brush === this.lightColorPixel ? 'light' : color.value;
    for (const cell of this.drawingPalette) {
      cell.disabled = !this.drawing;
      const active = !this.erasing && cell.dataset.drawingColor === selected;
      cell.setAttribute('aria-pressed', String(active));
    }
  }

  drawingPoint(event) {
    const rect = this.elements.drawing_canvas.getBoundingClientRect();
    const {columns, rows} = this.drawing;
    const index = (position, start, size, count) => Math.max(0,
      Math.min(count - 1, Math.floor((position - start) / size * count)));
    return {x: index(event.clientX, rect.left, rect.width, columns),
      y: index(event.clientY, rect.top, rect.height, rows)};
  }

  paintLine(start, end) {
    const {columns, pixels} = this.drawing;
    const {color, previous} = this.stroke;
    // Sample all cells between pointer events so that quick strokes stay connected.
    const steps = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y), 1);
    for (let step = 0; step <= steps; step++) {
      const x = Math.round(start.x + (end.x - start.x) * step / steps);
      const y = Math.round(start.y + (end.y - start.y) * step / steps);
      // The editor and Mini scripts use opposite horizontal coordinates.
      const pixel = y * columns + (columns - 1 - x);
      if (pixels[pixel] === color) continue;
      if (!previous.has(pixel)) previous.set(pixel, pixels[pixel]);
      pixels[pixel] = color;
    }
    this.queueDrawingRender();
    this.renderDrawingControls();
  }

  handleDrawingKey(event) {
    if (!this.drawing || this.stroke) return;
    const arrows = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    const offset = arrows[event.key];
    const {columns, rows, cursor = null} = this.drawing;
    const point = cursor ?? {x: 0, y: 0};
    if (offset) {
      event.preventDefault();
      this.drawing.cursor = {
        x: Math.max(0, Math.min(columns - 1, point.x + offset[0])),
        y: Math.max(0, Math.min(rows - 1, point.y + offset[1]))
      };
      this.queueDrawingRender();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.drawing.cursor = point;
      this.stroke = {color: this.erasing ? 0 : this.brush, previous: new Map()};
      this.paintLine(point, point);
      this.endStroke();
    }
  }

  endStroke(recordEdit = true) {
    if (!this.stroke) return;
    const {pointer, previous} = this.stroke;
    this.stroke = null;
    if (recordEdit && previous.size) this.rememberDrawingEdit(previous);
    const canvas = this.elements.drawing_canvas;
    if (pointer != null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    this.renderDrawingControls();
    return previous;
  }

  rememberDrawingEdit(previous) {
    const history = this.drawing.history;
    history.push(previous);
    if (history.length > 32) history.shift();
  }

  undoDrawing() {
    if (!this.drawing) return;
    const stroke = this.endStroke(false);
    const edit = stroke?.size ? stroke : this.drawing.history.pop();
    for (const [pixel, color] of edit ?? []) this.drawing.pixels[pixel] = color;
    this.queueDrawingRender();
    this.renderDrawingControls();
  }

  queueDrawingRender() {
    if (this.drawingFrame) return;
    this.drawingFrame = requestAnimationFrame(() => {
      this.drawingFrame = null;
      if (!this.drawing || this.elements.drawing_view.hidden) return;
      const canvas = this.elements.drawing_canvas;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const {columns, pixels, cursor} = this.drawing;
      const pitch = this.pitch;
      ctx.fillStyle = '#33505a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const [hue, saturation] = this.displayedColor() ?? [0.12, 0.1];
      const lightColor = this.colorHex(hue, saturation);
      for (let i = 0; i < pixels.length; i++) {
        const pixel = pixels[i];
        ctx.fillStyle = pixel === this.lightColorPixel ? lightColor : pixel ? '#' + pixel.toString(16).padStart(6, '0') : '#09121a';
        const x = columns - 1 - i % columns;
        ctx.fillRect(x * pitch + 1, Math.floor(i / columns) * pitch + 1, pitch - 1, pitch - 1);
      }
      if (cursor) {
        ctx.strokeStyle = '#fff';
        ctx.strokeRect(cursor.x * pitch + 1, cursor.y * pitch + 1, pitch - 2, pitch - 2);
      }
    });
  }

  canSendDrawing() {
    return this.canCallMini() && Boolean(this.effects?.has('script'));
  }

  sendDrawing() {
    if (this.disposed || !this.drawing || !this.canSendDrawing()) return;
    this.endStroke();
    const {columns, rows, pixels} = this.drawing;
    if (pixels.length !== Number(this.value(this.device, 'LED.count'))
        || rows !== Number(this.value(this.device, 'LED.rows')) || columns * rows !== pixels.length) {
      this.showFeedback(this.ui.the_drawing_no_longer_matches_the_mini_led_layout);
      return;
    }
    const vertical = String(this.value(this.device, 'LED.vert')).trim().toLowerCase() === 'true';
    const script = this.buildDrawingScript(this.drawing, vertical);
    if (!script) {
      this.showFeedback(this.ui.the_drawing_has_too_many_color_regions_to_send_to_this_mini);
      return;
    }
    const options = {responseType: 'text', headers: {'Content-Type': 'text/plain'}};
    const failure = this.ui.could_not_send_drawing;
    this.sendRequest(() => this.miniApi('Automation/Script.Run', script, options), 15000, failure, response => {
      const body = response?.ResponseValue == null ? response : this.responsePayload(response.ResponseValue);
      const status = body?.ResponseStatus ?? body?.Status ?? body?.ResponseText ?? body;
      return String(status).trim().toLowerCase() === 'ok' ? '' : failure;
    });
  }

  buildDrawingScript({columns, rows, pixels}, vertical) {
    const usesLight = pixels.includes(this.lightColorPixel);
    const background = usesLight ? this.lightColorPixel : 0;
    const lines = [usesLight ? '00.000 ALL On' : '00.000 ALL Off', '#1'];
    const end = '#LOOP:1';
    // The Mini expands rectangles into strips along its physical wiring direction.
    const covered = new Uint8Array(pixels.length);
    let instructions = 2;
    let bytes = lines[0].length + lines[1].length + end.length + 2;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const index = y * columns + x;
        const rgb = pixels[index];
        if (rgb === background || covered[index]) continue;

        let width = 1;
        while (x + width < columns && pixels[index + width] === rgb && !covered[index + width]) width++;
        let height = 1;
        while (y + height < rows) {
          const nextRow = (y + height) * columns + x;
          let offset = 0;
          while (offset < width && pixels[nextRow + offset] === rgb && !covered[nextRow + offset]) offset++;
          if (offset !== width) break;
          height++;
        }
        for (let row = y; row < y + height; row++) covered.fill(1, row * columns + x, row * columns + x + width);

        const bounds = width > 1 || height > 1 ? `+${width}:${height}` : '';
        const line = `00.000 ${y}:${x}${bounds} ${this.drawingColorCommand(rgb)}`;
        instructions += vertical ? width : height;
        bytes += line.length + 1;
        if (instructions > 1536 || bytes > 24 * 1024) return null;
        lines.push(line);
      }
    }
    lines.push(end);
    return lines.join('\n');
  }

  drawingColorCommand(rgb) {
    if (!rgb) return 'Off';
    const r = (rgb >> 16) & 255;
    const g = (rgb >> 8) & 255;
    const b = rgb & 255;
    const brightness = Math.max(r, g, b);
    const delta = brightness - Math.min(r, g, b);
    let hue = 0;
    if (delta) {
      if (brightness === r) hue = (g - b) / delta;
      else if (brightness === g) hue = 2 + (b - r) / delta;
      else hue = 4 + (r - g) / delta;
      if (hue < 0) hue += 6;
    }
    const hsb = [hue / 6, delta / brightness, brightness / 255].map(value => Number(value.toFixed(4)));
    return `HSB(${hsb.join(',')},0)`;
  }

  renderOutput() {
    const displayedLevel = this.displayedLevel();
    const percent = Math.round((displayedLevel ?? 0) * 100);
    this.elements.level.value = percent;
    this.elements.level_value.textContent = displayedLevel == null ? '—' : percent + '%';
    this.drawPreview(displayedLevel ?? 0);
  }

  drawPreview(level) {
    const ledCount = Number(this.value(this.device, 'LED.count'));
    const ledRows = Number(this.value(this.device, 'LED.rows'));
    const knownGeometry = Number.isInteger(ledCount) && ledCount > 0 && ledCount <= 4096
      && Number.isInteger(ledRows) && ledRows > 0 && ledRows <= ledCount;
    const rows = knownGeometry ? Math.min(64, ledRows) : 1;
    const columns = knownGeometry ? Math.min(64, Math.ceil(ledCount / ledRows)) : 16;
    const pitch = 16;
    const height = rows === 1 ? Math.max(32, Math.ceil(columns * pitch / 6)) : rows * pitch;
    const width = columns * pitch;
    const {preview, geometry} = this.elements;
    if (preview.width !== width) preview.width = width;
    if (preview.height !== height) preview.height = height;
    geometry.textContent = knownGeometry
      ? this.ui.led_preview + ' · ' + (ledRows === 1 ? this.ui.led_count.replace('{count}', ledCount) : Math.ceil(ledCount / ledRows) + ' × ' + ledRows)
      : this.ui.led_preview;
    const ctx = preview.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const [hue, saturation] = this.displayedColor() ?? [0.12, 0.1];
    const lightColor = this.colorHex(hue, saturation);
    ctx.fillStyle = '#091219';
    const ledY = rows === 1 ? Math.round((height - pitch) / 2) : 0;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) ctx.fillRect(x * pitch + 2, ledY + y * pitch + 2, 12, 12);
    }
    if (level <= 0) return;
    ctx.globalAlpha = Math.pow(level, 0.42);
    ctx.fillStyle = lightColor;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) ctx.fillRect(x * pitch + 2, ledY + y * pitch + 2, 12, 12);
    }
    ctx.globalAlpha = 1;
  }

  colorHex(hue, saturation) {
    const channel = offset => {
      const phase = (offset + hue * 6) % 6;
      const value = 1 - saturation * Math.max(0, Math.min(phase, 4 - phase, 1));
      return Math.round(value * 255).toString(16).padStart(2, '0');
    };
    return '#' + channel(5) + channel(3) + channel(1);
  }

  hueAndSaturation(hex) {
    const [r, g, b] = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const delta = max - Math.min(r, g, b);
    let hue = 0;
    if (delta) {
      if (max === r) hue = (g - b) / delta;
      else if (max === g) hue = 2 + (b - r) / delta;
      else hue = 4 + (r - g) / delta;
    }
    return [((hue / 6) + 1) % 1, max ? delta / max : 0];
  }

  setPower(on) {
    const level = on ? (this.lastOnLevel ?? null) : 0;
    this.send('Status.Level', () => this.light.control(on ? 'Control.On' : 'Control.Off'),
      () => this.level != null && (this.level > 0) === on, {on, level});
  }

  setLevel(percent) {
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) return;
    if (!this.light || this.disposed) return;
    const level = percent / 100;
    this.levelDraft = level;
    this.send('Status.Level', () => this.light.control('Control.Level', percent),
      () => this.level != null && Math.abs(this.level - level) < 0.005, {on: level > 0, level});
  }

  setColor(hex) {
    if (!/^#[a-f0-9]{6}$/i.test(hex)) return;
    const [hue, saturation] = this.hueAndSaturation(hex);
    const brightness = this.displayedLevel() ?? (this.isLightOn() ? 1 : 0);
    const color = [hue, saturation, brightness];
    const command = color.map(value => value.toFixed(5)).join(',');
    this.send('Status.ColorHsb', () => this.light.control('Control.ColorHsb', command), () => this.color != null
      && Math.min(Math.abs(this.color[0] - hue), 1 - Math.abs(this.color[0] - hue)) < 0.01
      && Math.abs(this.color[1] - saturation) < 0.01, {color});
  }

  setEffect(effect) {
    if (!this.canCallMini() || !this.effects.has(effect)) return;
    const path = 'Config/Modules.ParameterSet/HomeAutomation.HomeGenie/C1/FX.Style/' + encodeURIComponent(effect);
    this.send('FX.Style', () => this.miniApi(path), () => this.activeEffect === effect, {effect});
  }

  send(field, request, matches, intent) {
    if (!this.light || this.disposed) return;
    const previous = this.stateChecks.get(field);
    if (previous) this.clearStateCheck(previous);
    if (field === 'Status.Level') this.levelDraft = null;

    const command = {field, matches, intent, fieldUpdates: 0};
    this.stateChecks.set(field, command);
    command.stateTimer = setTimeout(() => {
      this.clearStateCheck(command);
      this.render();
    }, 5000);
    if (this.canCallMini()) {
      command.readTimer = setTimeout(() => this.readCommandState(command, true), 750);
    }
    this.sendRequest(request, 5000, this.ui.command_failed, response => {
      const status = response?.ResponseText ?? response?.ResponseStatus ?? response?.Status ?? response?.status
        ?? response?.ResponseValue ?? response;
      if (typeof status !== 'string' && typeof status !== 'number') return '';
      return ['ok', '0'].includes(String(status).trim().toLowerCase()) ? '' : this.ui.command_failed;
    }, () => this.clearStateCheck(command));
    this.render();
  }

  responsePayload(result) {
    const body = result?.response ?? result;
    if (typeof body !== 'string') return body;
    const text = body.trim();
    try { return JSON.parse(text); } catch { /* The API can also return plain or encoded text. */ }
    if (text.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(text)) {
      try {
        const bytes = Uint8Array.from(atob(text), character => character.charCodeAt(0));
        const decoded = new TextDecoder().decode(bytes).trim();
        if (/^(ok|error)$/i.test(decoded)) return decoded;
        return JSON.parse(decoded);
      } catch { /* Leave unrecognized replies as text. */ }
    }
    return text;
  }

  sendRequest(request, timeout, failure, getError, onError) {
    const active = {};
    this.requests.add(active);
    this.requestFailed = false;
    this.renderStatus();
    const finish = error => {
      if (!this.requests.delete(active)) return;
      this.clearRequest(active);
      this.requestFailed = Boolean(error);
      if (error) {
        onError?.();
        this.showFeedback(error);
        this.render();
      } else {
        this.renderStatus();
      }
    };
    active.timer = setTimeout(() => finish(failure), timeout);
    try {
      active.subscription = request().subscribe({
        next: result => finish(getError(this.responsePayload(result))),
        error: () => finish(failure)
      });
      if (!this.requests.has(active)) active.subscription?.unsubscribe();
    } catch {
      finish(failure);
    }
  }

  readCommandState(command, retry) {
    const {field, fieldUpdates} = command;
    if (this.stateChecks.get(field) !== command) return;
    const path = 'Config/Modules.ParameterGet/HomeAutomation.HomeGenie/C1/' + field;
    const scheduleRetry = () => {
      if (retry && this.stateChecks.get(field) === command) {
        command.readTimer = setTimeout(() => this.readCommandState(command, false), 1400);
      }
    };
    try {
      const reading = this.miniApi(path).subscribe({
        next: result => {
          if (this.stateChecks.get(field) !== command) return;
          const current = this.responsePayload(result);
          if (command.fieldUpdates === fieldUpdates && current?.Name === field && typeof current.Value === 'string') {
            this.readState({key: field, value: current.Value});
            if (!retry && this.stateChecks.get(field) === command) {
              this.clearStateCheck(command);
              this.render();
            }
          }
          scheduleRetry();
        },
        error: scheduleRetry
      });
      if (this.stateChecks.get(field) === command) command.reading = reading;
      else reading?.unsubscribe();
    } catch {
      scheduleRetry();
    }
  }

  clearStateCheck(command) {
    if (this.stateChecks.get(command.field) !== command) return;
    this.stateChecks.delete(command.field);
    clearTimeout(command.stateTimer);
    clearTimeout(command.readTimer);
    command.reading?.unsubscribe();
  }

  clearRequest(request) {
    if (!request) return;
    clearTimeout(request.timer);
    request.subscription?.unsubscribe();
  }

  showFeedback(message) {
    clearTimeout(this.feedbackTimer);
    this.elements.feedback.textContent = message;
    if (message) {
      this.feedbackTimer = setTimeout(() => { this.elements.feedback.textContent = ''; }, 4500);
    }
  }

  onDispose() {
    this.localeDisposed = true;
    if (!this.widgetStarted) return;

    this.disposed = true;
    this.listeners?.abort();
    for (const command of this.stateChecks.values()) this.clearStateCheck(command);
    for (const request of this.requests) this.clearRequest(request);
    this.requests.clear();
    cancelAnimationFrame(this.drawingFrame);
    clearTimeout(this.feedbackTimer);
    this.subscriptions?.forEach(subscription => subscription?.unsubscribe());
  }
}
