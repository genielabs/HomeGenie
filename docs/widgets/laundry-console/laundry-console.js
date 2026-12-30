class LaundryConsole extends ControllerInstance {
  settings = {defaultSize:'large', sizeOptions:['small','medium','large'], boundModules:{
    washer:{label:'Washing machine power meter', labelKey:'washer', typeFilter:'Sensor,Switch', fieldFilter:'Meter.Watts'}
  }};
  labels = {title:'Washing machine', washer:'Washing machine power meter', demo:'Demo', next:'Advance demo',
    collect:'Laundry collected', idle:'On standby', wash:'Washing', pause:'Cycle paused', ready:'Laundry ready',
    unknown:'Waiting for readings', offline:'Meter unavailable', since:'For {n} min', historyWindow:'30 min'};
  minute = 60000;
  demoSteps = [['idle',1],['wash',60],['wash',450],['pause',2],['ready',1]];
  history = new Map();
  live = new Map();
  subs = [];
  el(key) { return this.field(key).get(); }

  // Samples are in chronological order. A gap in telemetry cannot prove a wash or its end.
  classify(samples, collected) {
    let state = 'idle', high = null, low = null, readyAt = null, previous = null;
    for (const [time, watts] of samples) {
      if (time <= collected) continue;
      if (previous !== null && time - previous > 30 * this.minute) {
        high = low = null;
        if (state !== 'ready') state = 'idle';
      }
      previous = time;
      if (state === 'idle' || state === 'ready') {
        if (watts < 10) { high = null; continue; }
        high ??= time;
        if (time - high < 2 * this.minute) continue;
        state = 'wash';
        readyAt = high = null;
      } else if (watts > 3) {
        low = null;
        state = 'wash';
      } else {
        low ??= time;
        state = 'pause';
        if (time - low >= 10 * this.minute) {
          readyAt = low;
          low = null;
          state = 'ready';
        }
      }
    }
    return {state, readyAt};
  }

  onCreate() {
    const options = this.context.options();
    this.meter = this.getBoundModule('washer');
    const binding = options.configuration?.boundModules?.washer;
    this.demo = !binding && !this.meter;
    this.demoIndex = 0;
    this.sourceId = typeof binding === 'string' ? binding : this.meter ?
      JSON.stringify([binding, this.meter.domain, this.meter.address]) : '';
    this.storageKey = 'laundry:pickup:' + this.sourceId;
    this.collected = 0;
    this.pickupKey = 'laundryPickup.' + this.sourceId;
    this.collected = Number(options.configuration?.widgetPreferences?.[this.pickupKey]) || 0;
    if (this.sourceId && !options.setWidgetPreference) {
      try { this.collected = Number(localStorage.getItem(this.storageKey)) || this.collected; } catch {}
    }
    if (this.sourceId) try { this.savedReady = Number(localStorage.getItem(this.storageKey + ':ready')) || 0; } catch {}
    const card = this.el('card');
    this.drum = card.querySelector('.drum');
    this.press = event => {
      const button = event.target.closest('button');
      if (!button || button.hidden || !card.contains(button)) return;
      if (this.demo) this.demoIndex = (this.demoIndex + 1) % this.demoSteps.length;
      else if (this.state === 'ready') {
        this.collected = Date.now();
        if (options.setWidgetPreference) options.setWidgetPreference(this.pickupKey,String(this.collected));
        else try { localStorage.setItem(this.storageKey,String(this.collected)); } catch {}
      }
      this.render();
    };
    card.addEventListener('click',this.press);
    for (const [key,fallback] of Object.entries(this.labels)) {
      this.subs.push(this.translate(key,{scope:'widget',fallback}).subscribe(value => {
        if (this.closed || !value || value === key) return;
        this.labels[key] = value;
        this.render();
      }));
    }
    if (!this.demo) {
      this.visible = () => {
        if (document.hidden || this.closed) return;
        this.meter ??= this.getBoundModule('washer');
        if (!this.meter) { this.render(); return; }
        if (!this.listening) {
          this.subs.push(this.subscribe(this.meter,() => this.observe()));
          this.listening = true;
        }
        this.observe();
        this.loadHistory();
      };
      document.addEventListener('visibilitychange',this.visible);
      this.timer = setInterval(this.visible,15000);
      this.visible();
    }
    this.render();
  }

  power(raw) {
    if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) return null;
    const number = Number(String(raw).replace(',','.'));
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  observe() {
    if (this.closed) return;
    const field = this.meter.field('Meter.Watts');
    const power = this.power(field?.value);
    const now = Date.now();
    if (this.meter.isOnline !== false && power !== null) {
      const stamp = Number(field.timestamp) || Date.parse(field.timestamp);
      if (stamp > 0 && stamp <= now) {
        this.live.set(stamp,power);
        // Change-only meters may hold a perfectly steady standby reading.
        // Use it while recent and online, without bridging a long reporting gap.
        if (now-stamp < 30*this.minute) this.live.set(Math.floor(now/1000)*1000,power);
      } else if (power !== this.lastPower) this.live.set(now,power);
    }
    this.lastPower = power;
    this.render();
  }

  trim(now) {
    for (const series of [this.history,this.live]) {
      for (const time of series.keys()) if (time < now - 86400000) series.delete(time);
    }
  }

  mergeHistory(rows,start,end) {
    // Keep both ends of each run within a minute. Preserve every crossing of
    // a detection threshold even for a meter that reports several times a second.
    const points = [];
    for (const row of rows) {
      const time = Number(row?.x), power = this.power(row?.y);
      if (time >= start && time <= end && power !== null) points.push([time,power]);
    }
    points.sort((a,b) => a[0]-b[0]);
    let previousKey = null, last = null;
    for (const point of points) {
      const [time,power] = point;
      const key = Math.floor(time/this.minute)*3 + (power >= 10 ? 2 : power > 3 ? 1 : 0);
      if (key !== previousKey) {
        if (last) this.history.set(last[0],last[1]);
        this.history.set(time,power);
        previousKey = key;
      }
      last = point;
    }
    if (last) this.history.set(last[0],last[1]);
  }

  loadHistory() {
    const end = Date.now();
    if (this.loading || end - (this.requestTime || 0) < 55000) return;
    this.requestTime = end;
    const start = Math.max(end - 86400000, (this.historyEnd || 0) - 2 * this.minute);
    this.loading = true;
    const result = this.meter.control('Statistics.Field.GetData',{field:'Meter.Watts',rangeStart:start,
      rangeEnd:end,chartWidth:1440,dataApi:'DataProcessing.Filters/Series',dataFilter:'RawData'});
    if (!result) { this.loading = false; return; }
    this.request = result.subscribe({
      next: rows => {
        this.loading = false;
        if (this.closed || !Array.isArray(rows)) return;
        this.mergeHistory(rows,start,end);
        this.historyEnd = end;
        this.render();
      },
      error: () => { this.loading = false; }
    });
  }

  render() {
    if (this.closed) return;
    const now = Date.now();
    this.trim(now);
    let state, readyAt, watts, samples;
    if (this.demo) {
      [state,watts] = this.demoSteps[this.demoIndex];
      readyAt = now - 12 * this.minute;
      const demoTrace = [
        [1,1,1,1,1,1,1], [1,1,12,35,80,40,60], [12,35,80,40,210,125,450],
        [35,80,210,450,75,2,2], [450,75,2,1,1,1,1]
      ][this.demoIndex];
      samples = demoTrace.map((value,i)=>[now-(6-i)*5*this.minute,value]);
    } else {
      samples = [...new Map([...this.history,...this.live])].sort((a,b) => a[0]-b[0]);
      ({state,readyAt} = this.classify(samples,this.collected));
      const last = samples[samples.length-1];
      const recent = last && now-last[0] <= 30*this.minute;
      watts = recent ? last[1] : null;
      if (state === 'ready' && this.savedReady !== readyAt) {
        this.savedReady = readyAt;
        try { localStorage.setItem(this.storageKey + ':ready', String(readyAt)); } catch {}
      } else if (state === 'idle' && this.savedReady > this.collected) {
        state = 'ready';
        readyAt = this.savedReady;
      } else if ((state === 'wash' || state === 'pause') && this.savedReady && last?.[0] > this.savedReady) {
        this.savedReady = 0;
        try { localStorage.removeItem(this.storageKey + ':ready'); } catch {}
      }
      if (state !== 'ready' && !recent) state = !this.meter || this.meter.isOnline === false ? 'offline' : 'unknown';
    }
    this.state = state;
    this.el('card').dataset.state = state;
    if (state === 'wash') {
      // Playback rate preserves the current angle as the power reading changes.
      const animation = this.drum.getAnimations?.()[0];
      const rate = 0.6 + Math.min(watts ?? 0,500) / 500;
      if (animation && animation.playbackRate !== rate) {
        if (animation.updatePlaybackRate) animation.updatePlaybackRate(rate);
        else animation.playbackRate = rate;
      }
    }
    this.el('history_window').textContent = this.labels.historyWindow;
    this.drawTrend(samples,now);
    this.el('title').textContent = this.meter?.name || this.labels.title;
    this.el('source').textContent = this.demo ? this.labels.demo : '';
    this.el('status').textContent = this.labels[state];
    this.el('detail').textContent = state === 'ready' ? this.labels.since.replace('{n}',Math.floor((now-readyAt)/this.minute)) : '';
    this.el('watts').textContent = watts == null ? '—' : Math.round(watts) + ' W';
    this.el('action').textContent = state === 'ready' ? this.labels.collect : this.labels.next;
    this.el('action').hidden = !this.demo && state !== 'ready';
  }

  drawTrend(samples,now) {
    const start = now-30*this.minute;
    const points = samples.filter(([time]) => time >= start && time <= now);
    this.el('trend').hidden = points.length < 2;
    if (points.length < 2) return;
    const peak = points.reduce((max,[,w])=>Math.max(max,w),10);
    let last = -Infinity;
    const path = points.map(([time,w])=>{
      const op = time-last > 5*this.minute ? 'M' : 'L';
      last = time;
      return op + ((time-start)/(30*this.minute)*100).toFixed(1) + ' ' + (22-20*w/peak).toFixed(1);
    });
    this.el('trace').setAttribute('d',path.join(' '));
  }

  onDispose() {
    this.closed = true;
    clearInterval(this.timer);
    if (this.visible) document.removeEventListener('visibilitychange',this.visible);
    this.request?.unsubscribe?.();
    this.subs.forEach(sub => sub?.unsubscribe?.());
    this.el('card').removeEventListener('click',this.press);
  }
}
