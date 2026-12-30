class NeoChrono extends ControllerInstance {
  settings = {
    defaultSize: 'large',
    sizeOptions: ['small', 'medium', 'large']
  };

  onCreate() {
    this.disposed = false;
    this.viewActive = false;
    this.frameId = null;
    this.timerId = null;
    this.lastSecond = -1;
    this.lastDate = '';
    this.lastFrame = -Infinity;
    this.motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.setLocale(navigator.language);
    this.nodes = {};
    for (const name of ['local_time', 'time_label', 'accessible_time', 'ticks', 'numbers', 'hour_hand', 'minute_hand', 'second_hand', 'digital', 'weekday', 'date_text']) {
      this.nodes[name] = this.field(name).get();
    }
    if (Object.values(this.nodes).some(node => !node)) return;
    this.buildDial();
    this.localize();
    this.onVisibility = () => this.syncClock();
    this.onMotion = () => {
      this.stopClock();
      this.syncClock();
    };
    this.view().on('refresh:active', () => {
      this.viewActive = true;
      this.syncClock();
    });
    this.view().on('refresh:inactive', () => {
      this.viewActive = false;
      this.syncClock();
    });
    document.addEventListener('visibilitychange', this.onVisibility);
    if (this.motion.addEventListener) this.motion.addEventListener('change', this.onMotion);
    this.paintClock(new Date());
    this.syncClock();
  }

  setLocale(locale) {
    this.weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'long' });
    this.dateFormat = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'long', year: 'numeric' });
    this.lastDate = '';
    this.lastSecond = -1;
  }

  async localize() {
    const fallback = {local_time: 'Local time', time: 'Time', locale: 'en'};
    try {
      let labels;
      if (this.translate) {
        const entries = await Promise.all(Object.entries(fallback).map(([key, text]) =>
          new Promise(resolve => this.translate(key, {scope: 'widget', fallback: text}).subscribe({
            next: value => resolve([key, value || text]),
            error: () => resolve([key, text]),
            complete: () => resolve([key, text])
          }))
        ));
        labels = Object.fromEntries(entries);
      } else {
        const url = new URL(this.context.componentId, document.baseURI);
        url.pathname += '.i18n.json';
        const catalog = await (await fetch(url)).json();
        for (const tag of navigator.languages || [navigator.language]) {
          const lang = tag.toLowerCase().split('-')[0];
          const alias = lang === 'zh' ? (/-(hant|tw|hk|mo)\b/i.test(tag) ? 'zh-tw' : 'zh-cn')
            : ({nb: 'no', nn: 'no', fil: 'tl', iw: 'he'})[lang];
          labels = catalog[tag.toLowerCase()] || catalog[alias] || catalog[lang];
          if (labels) break;
        }
        labels ||= fallback;
      }
      if (this.disposed) return;
      this.nodes.local_time.textContent = labels.local_time;
      this.nodes.time_label.textContent = labels.time;
      const lang = navigator.language.toLowerCase().split('-')[0];
      this.setLocale(labels.locale.split('-')[0] === lang ? navigator.language : labels.locale);
      this.paintClock(new Date());
    } catch (error) {
      console.warn('Neo Chrono translations unavailable', error);
    }
  }

  buildDial() {
    const ns = 'http://www.w3.org/2000/svg';
    const make = (tag, attributes) => {
      const node = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
      return node;
    };
    this.nodes.ticks.replaceChildren();
    this.nodes.numbers.replaceChildren();
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0;
      const cardinal = i % 15 === 0;
      const line = make('line', {
        x1: 160, y1: 30, x2: 160,
        y2: cardinal ? 45 : major ? 41 : 35,
        stroke: cardinal ? '#ff55d8' : major ? '#65faff' : '#38809a',
        'stroke-width': cardinal ? 3 : major ? 2 : 1,
        'stroke-linecap': 'round',
        transform: `rotate(${i * 6} 160 160)`
      });
      this.nodes.ticks.appendChild(line);
    }
    for (let h = 1; h <= 12; h++) {
      const angle = h * Math.PI / 6;
      const cardinal = h % 3 === 0;
      const number = make('text', {
        x: 160 + Math.sin(angle) * 98,
        y: 160 - Math.cos(angle) * 98 + (cardinal ? 6 : 4.5),
        'text-anchor': 'middle',
        'font-size': cardinal ? 19 : 14,
        fill: cardinal ? '#a7fcff' : '#739db8'
      });
      number.textContent = String(h).padStart(2, '0');
      this.nodes.numbers.appendChild(number);
    }
  }

  isRunning() {
    return !this.disposed && this.viewActive && !document.hidden;
  }

  syncClock() {
    if (!this.isRunning()) {
      this.stopClock();
      return;
    }
    if (this.frameId !== null || this.timerId !== null) return;
    this.paintClock(new Date());
    this.lastFrame = performance.now();
    this.scheduleNext();
  }

  scheduleNext() {
    if (!this.isRunning()) return;
    if (this.motion.matches) {
      this.timerId = setTimeout(() => {
        this.timerId = null;
        if (!this.isRunning()) return;
        this.paintClock(new Date());
        this.scheduleNext();
      }, 1000 - Date.now() % 1000 + 5);
    } else {
      this.frameId = requestAnimationFrame(time => {
        this.frameId = null;
        if (!this.isRunning()) return;
        if (time - this.lastFrame >= 1000 / 30) {
          this.lastFrame = time;
          this.paintClock(new Date());
        }
        this.scheduleNext();
      });
    }
  }

  paintClock(now) {
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const seconds = now.getSeconds();
    const preciseSeconds = seconds + (this.motion.matches ? 0 : now.getMilliseconds() / 1000);
    const preciseMinutes = minutes + preciseSeconds / 60;
    const preciseHours = hours % 12 + preciseMinutes / 60;
    this.nodes.hour_hand.setAttribute('transform', `rotate(${preciseHours * 30} 160 160)`);
    this.nodes.minute_hand.setAttribute('transform', `rotate(${preciseMinutes * 6} 160 160)`);
    this.nodes.second_hand.setAttribute('transform', `rotate(${preciseSeconds * 6} 160 160)`);
    const currentSecond = Math.floor(now.getTime() / 1000);
    if (currentSecond !== this.lastSecond) {
      this.lastSecond = currentSecond;
      this.nodes.digital.textContent = [hours, minutes, seconds].map(n => String(n).padStart(2, '0')).join(':');
      this.nodes.accessible_time.textContent = this.nodes.digital.textContent;
      const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
      if (dateKey !== this.lastDate) {
        this.lastDate = dateKey;
        this.nodes.weekday.textContent = this.weekdayFormat.format(now);
        this.nodes.date_text.textContent = this.dateFormat.format(now);
      }
    }
  }

  stopClock() {
    if (this.frameId != null) cancelAnimationFrame(this.frameId);
    if (this.timerId != null) clearTimeout(this.timerId);
    this.frameId = null;
    this.timerId = null;
  }

  onDispose() {
    this.disposed = true;
    this.stopClock();
    if (this.onVisibility) document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.motion && this.motion.removeEventListener && this.onMotion) this.motion.removeEventListener('change', this.onMotion);
    this.nodes = null;
  }
}