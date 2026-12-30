class Daylight extends ControllerInstance {
  settings = {defaultSize:'large', sizeOptions:['medium','large']};
  labels = {title:'Daylight', toSet:'until sunset', toRise:'until sunrise', set:'Sunset', rise:'Sunrise', less:'{n} min less than yesterday', more:'{n} min more than yesterday', same:'As much light as yesterday', locationMissing:'Location not configured', explore:'Explore the day', minutesDuration:'{n} min', hoursMinutesDuration:'{h} h {m} min'};
  minute = 60000;
  hour = 3600000;
  el(name) { return this.field(name).get(); }

  setupThemes() {
    this.themes=['theatre','shore','paper'];
    Object.assign(this.labels,{theme:'Theme',theatre:'Solar theatre',shore:'Waterfront',paper:'Paper light',close:'Close',demo:'Demo',configure:'Configure',city:'City name',remove:'Remove',notFound:'Not found',searchError:'Error loading city list'});
    this.optionsForInstance=this.context.options();
    const base=new URL(this.context.componentId,document.baseURI);
    this.localPanel=base.hostname==='panel-widgets.invalid';
    this.background=new Image();
    this.background.onload=()=>{ if (this.theme==='shore' && this.visible()) this.paint(); };
    this.backgroundUrl=new URL('waterfront.webp',base).href;
    for (const name of this.themes) this.el(name+'Image').src=new URL(name+'-thumb.webp',base).href;
    const picker=this.el('picker');
    this.listen(this.el('themeButton'),'click',()=>{
      if (typeof picker.showModal==='function') picker.showModal();
      else picker.setAttribute('open','');
      this.el(this.theme+'Choice').focus();
    });
    const close=()=>{
      if (typeof picker.close==='function') picker.close(); else picker.removeAttribute('open');
      this.el('themeButton').focus();
    };
    this.listen(this.el('closePicker'),'click',close);
    for (const theme of this.themes) {
      this.listen(this.el(theme+'Choice'),'click',()=>{
        this.applyTheme(theme);
        const options=this.optionsForInstance;
        if (typeof options.setWidgetPreference==='function') options.setWidgetPreference('daylightTheme',theme);
        else if (options.configuration) options.configuration.widgetPreferences={...options.configuration.widgetPreferences,daylightTheme:theme};
        if (this.editorKey) try {localStorage.setItem(this.editorKey,theme);} catch {}
        close();
      });
    }
    // The editor previews a definition without a saved dashboard instance.
    if (location.pathname.includes('/widgets-edit/')) this.editorKey='daylight:editor:'+base.pathname;
    this.setupCity();
    if (this.motion.addEventListener) this.listen(this.motion,'change',()=>this.sync());
  }
  savedTheme() {
    if (this.editorKey) try {
      const last=localStorage.getItem(this.editorKey);
      if (last) return last;
    } catch {}
    return this.optionsForInstance.configuration?.widgetPreferences?.daylightTheme;
  }
  applyTheme(value) {
    this.theme=this.themes.includes(value)?value:'theatre';
    const shore=this.theme==='shore';
    const paper=this.theme==='paper';
    this.el('card').classList.toggle('waterfront',shore);
    this.el('card').classList.toggle('paper',paper);
    this.el('promenade').hidden=!shore;
    this.el('paperScene').hidden=!paper;
    for (const name of this.themes) this.el(name+'Choice').setAttribute('aria-pressed',String(name===this.theme));
    if (shore || paper) {
      this.resize?.disconnect(); this.releaseScene(); this.width=this.height=0;
      if (shore && !this.background.src) this.background.src=this.backgroundUrl;
    } else this.loadScene();
    this.sync();
  }

  setupCity() {
    // YoT uses the server scheduler even if an older instance saved a city.
    if (!window.HomeGenieModule) return;
    this.el('citySettings').hidden=false;
    this.cityGeneration=0;
    this.citySearch=this.el('citySearch');
    let stored=this.optionsForInstance.configuration?.widgetPreferences?.daylightCity;
    if (this.editorKey) try { stored=localStorage.getItem(this.editorKey+':city') ?? stored; } catch {}
    if (stored) try {
      const city=JSON.parse(stored);
      if (city && typeof city.name==='string' && Number.isFinite(city.lat) && Math.abs(city.lat)<=90 &&
          Number.isFinite(city.lon) && Math.abs(city.lon)<=180 && typeof city.zone==='string') {
        new Intl.DateTimeFormat(undefined,{timeZone:city.zone});
        this.city=city;
      }
    } catch {}
    this.listen(this.citySearch,'input',()=>{
      const generation=++this.cityGeneration;
      clearTimeout(this.cityTimer);
      this.el('cityResults').replaceChildren();
      this.el('cityMessage').textContent='';
      this.cityRequest?.unsubscribe();
      const query=this.citySearch.value.trim();
      if (query.length>=2) this.cityTimer=setTimeout(()=>this.searchCities(query,generation),300);
    });
    this.listen(this.el('clearCity'),'click',()=>this.chooseCity(null));
  }
  searchCities(query,generation) {
    const failed=()=>{
      if (!this.closed && generation===this.cityGeneration) this.el('cityMessage').textContent=this.labels.searchError;
    };
    const path='HomeAutomation.HomeGenie/Config/System.Configure/Location.Search/'+encodeURIComponent(query);
    this.cityRequest=this.apiCall(path).subscribe({error:failed,next:data=>{
      if (this.closed || generation!==this.cityGeneration) return;
      if (!Array.isArray(data?.response)) { failed(); return; }
      const results=this.el('cityResults');
      results.replaceChildren();
      for (const row of data.response) {
        if (!row?.description || typeof row.timeZoneId!=='string' || !row.timeZoneId ||
            !Number.isFinite(row.latitude) || Math.abs(row.latitude)>90 ||
            !Number.isFinite(row.longitude) || Math.abs(row.longitude)>180) continue;
        try { new Intl.DateTimeFormat(undefined,{timeZone:row.timeZoneId}); } catch { continue; }
        const city={name:row.description,lat:row.latitude,lon:row.longitude,zone:row.timeZoneId};
        const button=document.createElement('button');
        button.type='button';
        button.textContent=this.cityLabel(city);
        button.onclick=()=>this.chooseCity(city);
        results.appendChild(button);
      }
      this.el('cityMessage').textContent=results.childElementCount ? '' :
        data.response.length ? this.labels.searchError : this.labels.notFound;
    }});
  }
  cityLabel(city) { return [city.name,city.area,city.country].filter(Boolean).join(' · '); }

  chooseCity(city) {
    const value=city ? JSON.stringify(city) : '';
    const options=this.optionsForInstance;
    if (typeof options.setWidgetPreference==='function') options.setWidgetPreference('daylightCity',value);
    else if (options.configuration) options.configuration.widgetPreferences={...options.configuration.widgetPreferences,daylightCity:value};
    if (this.editorKey) try { localStorage.setItem(this.editorKey+':city',value); } catch {}
    this.city=city;
    this.cityGeneration++;
    this.cityRequest?.unsubscribe();
    this.citySearch.value='';
    this.el('cityResults').replaceChildren();
    this.el('cityMessage').textContent='';
    this.events=[];
    this.nextLoad=0;
    this.configureClock();
    this.sync();
  }
  configureClock() {
    const locale=navigator.language;
    const zone=this.city?.zone;
    this.cityDate=zone ? new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}) : null;
    this.cityClock=zone ? new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}) : null;
    const clock=new Intl.DateTimeFormat(locale,{hour:'numeric',minute:'2-digit',...(zone?{timeZone:zone}:{})});
    this.formatTime=!zone && typeof window.moment==='function'
      ? timestamp=>window.moment(timestamp).locale(locale).format('LT') : clock.format;
  }
  // NOAA sunrise/sunset, refined at the predicted crossing (the same equations as Panel SolarSchedule).
  solarCrossing(midnight,rise) {
    const rad=Math.PI/180, {lat,lon}=this.city;
    let minutes=720-4*lon;
    for (let i=0;i<4;i++) {
      const t=(midnight/86400000+2440587.5+minutes/1440-2451545)/36525;
      const l=(280.46646+t*(36000.76983+t*.0003032))*rad;
      const m=(357.52911+t*(35999.05029-t*.0001537))*rad;
      const e=.016708634-t*(.000042037+t*.0000001267);
      const center=Math.sin(m)*(1.914602-t*(.004817+t*.000014))+Math.sin(2*m)*(.019993-t*.000101)+Math.sin(3*m)*.000289;
      const omega=(125.04-1934.136*t)*rad;
      const lambda=l+(center-.00569-.00478*Math.sin(omega))*rad;
      const seconds=21.448-t*(46.815+t*(.00059-.001813*t));
      const tilt=(23+(26+seconds/60)/60+.00256*Math.cos(omega))*rad;
      const y=Math.tan(tilt/2)**2;
      const eq=y*Math.sin(2*l)-2*e*Math.sin(m)+4*e*y*Math.sin(m)*Math.cos(2*l)-.5*y*y*Math.sin(4*l)-1.25*e*e*Math.sin(2*m);
      const dec=Math.asin(Math.sin(tilt)*Math.sin(lambda));
      const cosHour=(Math.cos(90.833*rad)-Math.sin(lat*rad)*Math.sin(dec))/(Math.cos(lat*rad)*Math.cos(dec));
      if (Math.abs(cosHour)>1) return null;
      minutes=720-4*lon-4*eq/rad+(rise?-4:4)*Math.acos(cosHour)/rad;
    }
    return midnight+Math.round(minutes)*60000;
  }
  loadCityTimes(now) {
    const day=86400000, midnight=Math.floor(now/day)*day;
    const events=[];
    const collect=offset=>{
      for (const rise of [true,false]) {
        const t=this.solarCrossing(midnight+offset*day,rise);
        if (t!=null) events.push({t,rise});
      }
    };
    for (let offset=-4;offset<=4;offset++) collect(offset);
    // At polar latitudes the adjacent crossings can be months apart.
    if (!events.some(e=>e.t<=now-day) || !events.some(e=>e.t>=now+day)) {
      for (let offset=5;offset<=190;offset++) { collect(-offset); collect(offset); }
    }
    this.events=events.sort((a,b)=>a.t-b.t);
    this.nextLoad=now+6*this.hour;
  }

  drawPaper(state) {
    const scene=this.el('paperScene'), disc=scene.querySelector('[data-disc]');
    const p=state?.progress ?? .5;
    disc.style.display=state?'':'none';
    // Both endpoints lie behind the cut edges of the hills.
    disc.setAttribute('cx',String(17+186*p));
    disc.setAttribute('cy',String(134+35*p-100*Math.sin(Math.PI*p)));
    const offset=this.motion.matches?0:p-.5;
    for (const [selector,depth] of [['.paper-far',4],['.paper-high',7],['.paper-mid',11],['.paper-village',16]]) {
      scene.querySelector(selector).setAttribute('transform','translate('+(-offset*depth)+' 0)');
    }
  }

  // Trace the foreground of the 360 × 240 waterfront in canvas pixels.
  shoreSky() {
    const sky=new Path2D();
    sky.moveTo(0,0);
    let previousY=128;
    for (const [x,y] of [[0,128],[4,129],[8,130],[10,131],[12,132],[13,133],
      [15,134],[16,135],[17,133],[18,135],[19,132],[20,133],[21,137],[23,138],
      [27,139],[28,140],[30,142],[32,143],[33,138],[34,137],[35,138],[36,139],
      [37,143],[38,144],[41,145],[45,147],[48,148],[50,150],[54,151],[66,152],
      [68,153],[70,154],[74,155],[78,156],[84,157],[86,158],[90,159],[94,160],
      [102,162],[110,163]]) {
      sky.lineTo(x,previousY);
      sky.lineTo(x,y);
      previousY=y;
    }
    sky.lineTo(360,previousY);
    sky.lineTo(360,0);
    sky.closePath();
    return sky;
  }

  drawShore(state) {
    clearTimeout(this.shoreTimer);
    const canvas=this.el('shore'), g=canvas.getContext('2d');
    if (!g) return;
    const w=canvas.width, h=canvas.height;
    g.imageSmoothingEnabled=false;
    if (this.background.naturalWidth) g.drawImage(this.background,0,0,w,h);
    else { g.fillStyle='#92cbea'; g.fillRect(0,0,w,h); }
    const now=performance.now(), motion=!this.motion.matches, p=state?.progress ?? .5;
    const night=!!state && !state.day, altitude=Math.sin(Math.PI*p);
    const fill=(color,x,y,width,height)=>{g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),width,height);};
    if (night) {
      fill('rgba(17,24,66,.78)',0,0,w,h);
      for (let i=0;i<30;i++) fill('#d1d8da',(i*73+19)%202,(i*39+5)%107,1,i%7===0?2:1);
      fill('#df9452',276,81,39,62); fill('#ffcc7c',278,83,35,57);
      fill('#906543',295,83,2,58); fill('#906543',278,106,35,2);
      fill('#54404b',276,134,13,10);
    } else fill('rgba(255,123,74,'+(.34*(1-altitude))+')',0,0,w,h);
    const sx=Math.round(24+p*163), sy=Math.round(144+16*p-altitude*44);
    if (state) {
      const sun=night?'#f2e7c1':'#fff0a5';
      g.save();
      this.skyMask ??= this.shoreSky();
      g.clip(this.skyMask);
      fill(sun,sx-6,sy-9,12,18); fill(sun,sx-9,sy-6,18,12); fill(sun,sx-8,sy-8,16,16);
      g.restore();
      const phase=motion?Math.floor(now/320):0;
      for(let i=0;i<12;i++){
        const dx=Math.sin(i*7+phase*.6)*(i+1)*.7;
        fill(night?'#829caf':'#ffeba0',sx+dx-i*.5,165+i*1.9,3+i,1);
      }
    }
    // The shade from the house reaches the quay in three steps. Give the cat a
    // short stretch, then let it walk into the remaining patch of sunlight.
    const shade=night?w:Math.round(Math.max(0,p-.34)*300);
    if (!night && shade) fill('rgba(57,39,84,.34)',w-shade,190,shade,12);
    const spot=night?301:p<.44?295:p<.73?238:173;
    const ground=night?145:192;
    if (!this.cat || this.cat.night!==night || this.preview!=null || !motion) {
      this.cat={x:spot,y:ground,spot,night,start:now,from:spot};
    } else if (spot!==this.cat.spot) {
      Object.assign(this.cat,{spot,from:this.cat.x,start:now});
      this.stretchAt=now;
    }
    const cat=this.cat, elapsed=now-cat.start;
    const walk=motion && cat.from!==spot && elapsed>=1650 && elapsed<3650;
    const travel=Math.max(0,Math.min(1,(elapsed-1650)/2000));
    cat.x=Math.round(cat.from+(spot-cat.from)*travel);
    let since=now-(this.stretchAt ?? -100000);
    // A stretch occasionally breaks up a long nap, even with no interaction.
    if (since>2200 && motion && !night && !walk) since=(now+40000)%46000;
    const stretch=motion && since>=0 && since<1800 ? Math.sin(Math.PI*since/1800) : 0;
    this.drawCat(g,cat.x,cat.y,stretch,walk?Math.floor(now/130)%2:0,night);
    if (motion && this.visible() && this.theme==='shore') {
      this.shoreTimer=setTimeout(()=>this.drawShore(this.sceneAt(this.preview ?? Date.now())),stretch || walk?110:320);
    }
  }
  drawCat(g,x,y,stretch,step,night) {
    // Tiny side-on calico, drawn on the same pixel grid as the quay.
    const ink='#493443', white='#ffe8c7', ginger='#ce723b', dark='#785044';
    g.save(); g.translate(x,y);
    const rect=(c,x,y,w,h)=>{g.fillStyle=c; g.fillRect(Math.round(x),Math.round(y),w,h);};
    const pts=(c,list)=>{
      g.fillStyle=c; g.beginPath();
      list.forEach(([a,b],i)=>i?g.lineTo(Math.round(a),Math.round(b)):g.moveTo(Math.round(a),Math.round(b)));
      g.closePath(); g.fill();
    };
    const lift=Math.round(stretch*7), reach=Math.round(stretch*7);
    rect(night?'#7b573c':'#a97b54',-16,-1,35,2);
    const tail=Math.round(stretch*4);
    rect(ink,12,-6-lift,9,4); rect(ginger,12,-6-lift,8,2);
    rect(ink,19,-8-lift-tail,3,5+tail); rect(white,20,-9-lift-tail,2,4);
    pts(ink,[[-11,-8],[-1,-12],[4,-15-lift],[12,-14-lift],[16,-10-lift],[16,-4],[12,-1],[-12,-1]]);
    pts(ginger,[[-10,-7],[-1,-11],[5,-14-lift],[11,-13-lift],[15,-9-lift],[13,-4],[-8,-3]]);
    rect(white,-12,-6,16,4); rect(dark,4,-13-lift,3,4); rect(dark,9,-12-lift,2,3);
    rect(ink,9+step,-5,4,5); rect(white,8+step,-3,5,3);
    rect(ink,-18-reach,-3,15+reach,3); rect(white,-18-reach,-3,15+reach,2);
    g.translate(-10-Math.round(stretch*4),-5+Math.round(stretch*3)-step);
    pts(ink,[[-9,-5],[-8,-13],[-3,-10],[2,-10],[7,-14],[8,-4],[5,0],[-5,1],[-10,-2]]);
    pts(white,[[-8,-5],[-7,-11],[-3,-8],[2,-8],[6,-11],[7,-4],[4,-1],[-5,0],[-9,-2]]);
    rect(ginger,-6,-8,5,4); rect(ginger,0,-8,5,3);
    rect('#efad9d',-7,-10,2,2);rect('#efad9d',4,-10,2,2);
    rect(ink,-7,-4,3,1);rect(ink,1,-4,3,1);rect('#d88778',-3,-2,2,1);
    g.restore();
  }

  onCreate() {
    this.stage = this.el('stage');
    this.active = this.inView = true;
    this.subs = [];
    this.requests = [];
    this.off = [];
    this.motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.setupThemes();
    this.configureClock();
    this.listen(document,'visibilitychange',() => {
      if (!document.hidden) this.nextLoad = 0;
      this.sync();
    });
    this.view().on('refresh:active',() => {
      if (!this.active) this.nextLoad = 0;
      this.active = true;
      this.sync();
    });
    this.view().on('refresh:inactive',() => { this.active = false; this.sync(); });
    if (window.IntersectionObserver) {
      this.visibility = new IntersectionObserver(([entry]) => { this.inView = entry.isIntersecting; this.sync(); });
      this.visibility.observe(this.stage);
    }
    this.bindInput();
    for (const [key,fallback] of Object.entries(this.labels)) {
      this.subs.push(this.translate(key,{scope:'widget',fallback}).subscribe(value => {
        this.labels[key] = value && value !== key ? value : fallback;
        if (!this.closed) this.paint();
      }));
    }
    this.applyTheme(this.savedTheme());
  }

  listen(target,type,callback) {
    target.addEventListener(type,callback);
    this.off.push(() => target.removeEventListener(type,callback));
  }
  visible() { return !this.closed && this.active && this.inView && !document.hidden; }
  sync() {
    clearTimeout(this.timer);
    clearTimeout(this.shoreTimer);
    if (!this.visible()) { this.endPreview(false); return; }
    const now = Date.now();
    if (now >= (this.nextLoad || 0)) this.loadTimes(now);
    this.paint();
    this.timer = setTimeout(() => this.sync(), this.minute - now % this.minute + 30);
  }
  loadTimes(now) {
    this.requests.splice(0).forEach(s => s?.unsubscribe());
    const generation=this.scheduleGeneration=(this.scheduleGeneration || 0)+1;
    if (this.city) { this.loadCityTimes(now); return; }
    // Only a remote scheduler can supply events without a per-widget city.
    if (this.localPanel) {
      this.events=[];
      this.nextLoad=Infinity;
      return;
    }
    this.nextLoad = now + 5*this.minute;
    const queue = [];
    // Mini evaluates solar expressions for the starting day only. Keep the event
    // types separate: sunset may precede sunrise or be absent at high latitudes.
    for (let offset=-2; offset<=2; offset++) {
      const date = new Date(now);
      date.setDate(date.getDate()+offset);
      const pad = n => String(n).padStart(2,'0');
      const start = date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+' 00:00:00';
      for (const kind of ['Sunrise','Sunset']) queue.push({start,kind});
    }
    const events = new Map();
    const read = index => {
      if (this.closed || generation!==this.scheduleGeneration) return;
      if (index === queue.length) {
        this.events = [...events.values()].sort((a,b) => a.t-b.t);
        if (this.stateAt(now)) this.nextLoad = now + 6*this.hour;
        if (this.visible()) this.paint();
        return;
      }
      const {start,kind} = queue[index];
      // Include the last hour when the clock goes back. The map deduplicates overlaps.
      const path = 'HomeAutomation.HomeGenie/Automation/Scheduling.ListOccurrences/25/'
        + encodeURIComponent(start) + '/@SolarTimes.' + kind;
      this.requests.push(this.apiCall(path).subscribe({next: data => {
        const times = data?.response?.[0]?.Occurrences;
        if (!Array.isArray(times)) return;
        for (const t of times) if (Number.isFinite(t)) events.set(t,{t,rise:kind==='Sunrise'});
        read(index+1);
      }, error: () => { if (!this.closed && this.visible()) this.paint(); }}));
    };
    read(0);
  }

  stateAt(t) {
    const events = this.events || [];
    const next = events.findIndex(e => e.t > t);
    if (next < 1) return null;
    const prev = events[next-1], target = events[next];
    if (prev.rise === target.rise) return null;
    const day = prev.rise;
    // Keep today's comparison after sunset; change to the new day's at midnight.
    const sameDate = this.cityDate ? this.cityDate.format(t) === this.cityDate.format(target.t) : new Date(t).toDateString() === new Date(target.t).toDateString();
    const i = day ? next-1 : sameDate ? next : next-2;
    const duration = index => events[index]?.rise && events[index+1]?.rise === false ? events[index+1].t - events[index].t : null;
    const a = duration(i), b = duration(i-2);
    return {day, target, progress:(t-prev.t)/(target.t-prev.t), diff:a == null || b == null ? null : Math.round((a-b)/this.minute)};
  }
  sceneAt(t) {
    const live=this.stateAt(t);
    if (live) return live;
    // Sample day in local time. Keep it separate from the server's event cache.
    const start=new Date(t), end=new Date(t), hour=start.getHours();
    const day=hour>=6 && hour<18;
    start.setHours(day?6:18,0,0,0);
    end.setHours(day?18:6,0,0,0);
    if (hour<6) start.setDate(start.getDate()-1);
    if (hour>=18) end.setDate(end.getDate()+1);
    return {day,target:{t:end.getTime()},progress:(t-start)/(end-start),demo:true};
  }
  paint() {
    const t = this.preview ?? Date.now(), state = this.sceneAt(t);
    const label = this.labels;
    this.el('themeButton').title = label.configure;
    this.el('themeButton').setAttribute('aria-label',label.configure);
    this.el('pickerTitle').textContent = label.configure;
    this.el('picker').setAttribute('aria-label',label.configure);
    this.el('themeHeading').textContent=label.theme;
    this.el('cityHeading').textContent=label.city;
    this.el('citySummary').hidden=!this.city;
    this.el('currentCity').textContent=this.city ? this.cityLabel(this.city) : '';
    this.el('clearCity').title=label.remove;
    this.el('clearCity').setAttribute('aria-label',label.remove+' · '+label.city);
    for (const name of this.themes) {
      const button=this.el(name+'Choice');
      button.title=label[name];
      button.setAttribute('aria-label',label[name]);
    }
    this.el('closePicker').setAttribute('aria-label',label.close);
    this.el('title').textContent = label.title;
    this.stage.setAttribute('aria-label',label.explore);
    this.el('time').hidden = this.preview == null;
    const clock = this.formatTime(t);
    this.el('time').textContent = clock;
    this.stage.setAttribute('aria-valuetext',state.demo ? label.demo+' · '+clock : clock);
    const date = new Date(t);
    this.stage.setAttribute('aria-valuenow',String(this.cityClock ? this.cityClock.format(t).split(':').reduce((h,m)=>Number(h)*60+Number(m)) : date.getHours()*60+date.getMinutes()));
    const mins = Math.ceil((state.target.t-t)/this.minute);
    this.el('remaining').textContent = mins >= 60
      ? this.labels.hoursMinutesDuration.replace('{h}', Math.floor(mins / 60)).replace('{m}', mins % 60)
      : this.labels.minutesDuration.replace('{n}', mins);
    this.el('until').textContent = label[state.day ? 'toSet' : 'toRise'];
    const event=label[state.day ? 'set' : 'rise']+' '+this.formatTime(state.target.t);
    this.el('event').textContent = state.demo ? label.demo+' · '+event : event;
    const d = state.diff;
    const missing=!!state.demo && !this.city && this.events?.length===0;
    const difference=this.el('difference');
    difference.classList.toggle('location-missing',missing);
    if (missing) difference.textContent=label.locationMissing;
    else if (d==null) difference.textContent='';
    else difference.textContent=d===0 ? label.same : label[d<0?'less':'more'].replace('{n}',Math.abs(d));
    this.el('card').classList.toggle('night',!state.day);
    const angle = Math.PI*(1-state.progress);
    const bead = this.el('dial').firstElementChild;
    bead.style.left = (50+50*Math.cos(angle))+'%';
    bead.style.top = (100-100*Math.sin(angle))+'%';
    bead.style.background = state?.day ? '#ffbe50' : '#cdddf8';
    if (!this.visible()) return;
    if (this.theme === 'shore') this.drawShore(state);
    else if (this.theme === 'paper') this.drawPaper(state);
    else if (this.renderer) this.drawInstrument(state,angle);
  }

  bindInput() {
    const stage = this.stage;
    this.listen(stage,'pointerdown',e => {
      if (e.button !== 0 || !e.isPrimary) return;
      cancelAnimationFrame(this.frame);
      this.pointer = e.pointerId;
      this.origin = this.preview ?? Date.now();
      this.startX = e.clientX;
      this.startY = e.clientY;
      stage.setPointerCapture(e.pointerId);
      this.preview = this.origin;
      this.paint();
    });
    this.listen(stage,'pointermove',e => {
      if (this.pointer !== e.pointerId) return;
      this.scrub(this.origin + (e.clientX-this.startX)/Math.max(1,stage.clientWidth)*24*this.hour);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      this.listen(stage,event,e => {
        if (this.pointer !== e.pointerId) return;
        if (event === 'pointerup' && this.theme === 'shore' && Math.hypot(e.clientX-this.startX,e.clientY-this.startY)<6) {
          const r=stage.getBoundingClientRect();
          const x=(e.clientX-r.left)*360/r.width, y=(e.clientY-r.top)*240/r.height;
          if (this.cat && Math.abs(x-this.cat.x)<25 && Math.abs(y-this.cat.y+9)<15) this.stretchAt=performance.now();
        }
        this.endPreview(true);
      });
    }
    this.listen(stage,'keydown',e => {
      if (e.key === 'Escape') { this.endPreview(true); return; }
      if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      cancelAnimationFrame(this.frame);
      this.scrub((this.preview ?? Date.now())+(e.key==='ArrowRight'?1:-1)*15*this.minute);
    });
    this.listen(stage,'blur',() => this.endPreview(true));
  }
  scrub(t) {
    const now = Date.now();
    this.preview = Math.max(now-12*this.hour,Math.min(now+12*this.hour,t));
    this.paint();
  }
  endPreview(animate) {
    this.pointer = null;
    cancelAnimationFrame(this.frame);
    if (this.preview == null) return;
    const from = this.preview, start = performance.now();
    const step = stamp => {
      const p = Math.min(1,(stamp-start)/430);
      this.preview = p >= 1 ? null : Date.now()+(from-Date.now())*(1-p)**3;
      this.paint();
      if (p < 1) this.frame = requestAnimationFrame(step);
    };
    if (animate && !this.motion.matches && this.visible()) this.frame = requestAnimationFrame(step);
    else { this.preview = null; if (this.visible()) this.paint(); }
  }

  async loadScene() {
    if (this.loadingScene || this.renderer) return;
    this.loadingScene = true;
    try {
      const T = await import(new URL('assets/js/three/three.module.js',document.baseURI).href);
      if (this.closed || this.theme !== 'theatre') return;
      this.makeInstrument(T);
      this.resize = new ResizeObserver(() => this.paint());
      this.resize.observe(this.stage);
      this.paint();
    } catch (error) {
      if (!this.closed) { this.releaseScene(); this.el('dial').hidden = false; }
    } finally { this.loadingScene=false; }
  }

  makeInstrument(T) {
    this.T = T;
    const scene = this.scene = new T.Scene();
    const renderer = this.renderer = new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    this.stage.prepend(renderer.domElement);
    this.el('dial').hidden = true;
    const camera = this.camera = new T.OrthographicCamera(-2,2,2,-2,.1,60);
    camera.position.set(1.05,3.5,9.3);
    camera.lookAt(0,1.12,0);
    const sky = this.sky = new T.HemisphereLight(0xffefd6,0x657879,1.6);
    scene.add(sky);
    const sun = this.sun = new T.DirectionalLight(0xffecd4,3);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera,{left:-2.3,right:2.3,top:2.3,bottom:-2.3,near:.1,far:16});
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.normalBias = .008;
    scene.add(sun);
    const rim = new T.DirectionalLight(0xc5e9fb,1.45);
    rim.position.set(-2,4,-3); scene.add(rim);

    // Studio strips reflected in the brass and enamel, generated locally.
    const strip = document.createElement('canvas');
    strip.width=256; strip.height=128;
    const ctx=strip.getContext('2d'), grad=ctx.createLinearGradient(0,0,0,128);
    for (const [p,color] of [[0,'#556b6d'],[.28,'#ffefd0'],[.42,'#698688'],[.55,'#1b3338'],[.74,'#b09a77'],[1,'#213139']]) grad.addColorStop(p,color);
    ctx.fillStyle=grad; ctx.fillRect(0,0,256,128);
    ctx.fillStyle='#fffae4'; ctx.fillRect(19,15,12,70); ctx.fillRect(159,29,30,26);
    const env = this.env = new T.CanvasTexture(strip);
    env.mapping=T.EquirectangularReflectionMapping; env.colorSpace=T.SRGBColorSpace; scene.environment=env;
    const mat=(color,metalness=0,roughness=.65) => new T.MeshStandardMaterial({color,metalness,roughness});
    const gold=mat(0xc59145,.88,.25), bright=mat(0xffda83,.76,.19), enamel=mat(0x103537,.65,.27), sea=mat(0x357277,.48,.29);
    const mesh=(geometry,material,x,y,z) => {
      const m=new T.Mesh(geometry,material); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; scene.add(m); return m;
    };
    const cylinder=(r1,r2,h,m,x,y,z,n=64) => mesh(new T.CylinderGeometry(r1,r2,h,n),m,x,y,z);
    const box=(w,h,d,m,x,y,z) => mesh(new T.BoxGeometry(w,h,d),m,x,y,z);
    const ball=(radius,m,x,y,z) => mesh(new T.SphereGeometry(radius,24,16),m,x,y,z);
    cylinder(1.76,1.69,.13,gold,0,-.24,0);
    cylinder(1.73,1.73,.19,enamel,0,-.09,0);
    cylinder(1.77,1.74,.07,bright,0,.035,0);
    cylinder(1.69,1.69,.035,sea,0,.075,0);
    // Fine engraved wavelets follow the curve of the little bay.
    const foam=mat(0xb6d6c6,.35,.42);
    const tide=[];
    for (let i=0;i<94;i++) {
      const a=i*2.39996, r=.65+1.01*Math.sqrt((i+.5)/94);
      const x=Math.cos(a)*r,z=Math.sin(a)*r;
      if (z<.35 && r<1.38) continue;
      const l=.032+.046*(.5+.5*Math.sin(i*12.7));
      tide.push(x-l,.097,z,x,.097,z+.008,x,.097,z+.008,x+l,.097,z);
    }
    const waveGeometry=new T.BufferGeometry();
    waveGeometry.setAttribute('position',new T.Float32BufferAttribute(tide,3));
    scene.add(new T.LineSegments(waveGeometry,new T.LineBasicMaterial({color:0xb6cfb0,transparent:true,opacity:.64})));
    for (let i=0;i<32;i++) {
      const a=i/32*Math.PI*2;
      box(.014,.11,.015,gold,1.731*Math.sin(a),-.09,1.731*Math.cos(a));
    }
    const shore=[[-1.42,.02],[-1.25,-.53],[-.83,-.82],[-.26,-1],[.48,-.81],[.96,-.48],[1.28,-.06],[1.16,.22],[.83,.3],[.58,.18],[.35,.27],[.22,.61],[-.08,.67],[-.35,.51],[-.52,.23],[-.94,.18],[-1.19,.25]];
    const cliff=(scale,y,h,color) => {
      const shape=new T.Shape();
      shore.forEach(([x,z],i) => i ? shape.lineTo(x*scale,-z*scale) : shape.moveTo(x*scale,-z*scale));
      shape.closePath();
      const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelSize:.038,bevelThickness:.033,bevelSegments:1});
      g.rotateX(-Math.PI/2); mesh(g,mat(color),0,y,0);
    };
    cliff(1,.10,.12,0xb7a286); cliff(.95,.24,.14,0xdac5a0); cliff(.88,.39,.09,0xf2deb3);
    for (let i=0;i<7;i++) {
      box(.13,.04,.055,foam,-.16+i*.011,.46-i*.053,.55+i*.041);
    }
    const wall=mat(0xf1dfbc), tile=mat(0xa96343), trim=mat(0x796443), leaf=mat(0x44583b), branch=mat(0x66503b);
    this.windowMat=mat(0x6a715c);
    const house=(x,z,s) => {
      const y=.5;
      box(.55*s,.36*s,.37*s,wall,x,y+.18*s,z);
      const roof=new T.Shape();
      roof.moveTo(-.32*s,0); roof.lineTo(0,.19*s); roof.lineTo(.32*s,0); roof.closePath();
      mesh(new T.ExtrudeGeometry(roof,{depth:.46*s,bevelEnabled:false}),tile,x,y+.36*s,z-.23*s);
      box(.095*s,.21*s,.018,trim,x-.095*s,y+.105*s,z+.19*s);
      box(.104*s,.112*s,.02,this.windowMat,x+.122*s,y+.2*s,z+.19*s);
      box(.135*s,.018*s,.035*s,wall,x+.122*s,y+.14*s,z+.203*s);
      const shutter=mat(0x536e65);
      for (const dx of [.044,.20]) box(.034*s,.12*s,.017,shutter,x+dx*s,y+.2*s,z+.2*s);
      for (let i=0;i<8;i++) {
        const zz=z+(.21-i*.059)*s;
        const tileEdge=box(.369*s,.012*s,.012*s,tile,x+.156*s,y+.101*s+.36*s,zz);
        tileEdge.rotation.z=-.536;
      }
      box(.07*s,.19*s,.07*s,wall,x+.13*s,y+.49*s,z-.06*s);
    };
    house(-.37,.02,1); house(-.84,-.25,.68);
    for (const [x,z,s] of [[.42,-.19,1],[.72,-.29,.70],[-1,-.28,.45]]) {
      cylinder(.026,.043,.48*s,branch,x,.49+.24*s,z,9);
      const silhouette=[[0,0],[.075,.07],[.13,.28],[.14,.49],[.099,.71],[.056,.88],[.009,1.04]].map(([r,y])=>new T.Vector2(r*s,y*s));
      mesh(new T.LatheGeometry(silhouette,12),leaf,x,.64,z);
      for (let j=0;j<21;j++) {
        const f=(j+.5)/21, a=j*2.39996, r=Math.sin(f*Math.PI)**.72*.097*s;
        const tuft=mesh(new T.IcosahedronGeometry(1,0),leaf,x+r*Math.cos(a),.65+f*.94*s,z+r*Math.sin(a));
        tuft.scale.set(.062*s,.14*s,.065*s).multiplyScalar(.5+Math.sin(f*Math.PI)*.65);
        tuft.rotation.y=a;
      }
    }
    const arcRadius=1.59, arcY=.42, arcZ=-.29;
    const rail=mesh(new T.TorusGeometry(arcRadius,.043,12,96,Math.PI),gold,0,arcY,arcZ);
    rail.scale.y=1.22;
    for (let i=0;i<=24;i++) {
      const a=Math.PI*i/24;
      const m=box(.016,i%3===0?.125:.067,.026,bright,arcRadius*Math.cos(a),arcY+1.22*arcRadius*Math.sin(a),arcZ+.036);
      m.rotation.z=a-Math.PI/2;
    }
    for (const x of [-arcRadius,arcRadius]) {
      cylinder(.08,.14,.12,gold,x,.16,arcZ);
      cylinder(.045,.054,.21,bright,x,.314,arcZ);
    }
    this.beadMat=mat(0xffb33e,.52,.17);
    this.bead=ball(.16,this.beadMat,0,0,arcZ+.055);
    this.collar=mesh(new T.TorusGeometry(.164,.019,10,40),bright,0,0,arcZ+.055);
    this.chain=cylinder(.009,.009,1,gold,1.59,.48,-.28,8);
    this.weight=ball(.091,gold,1.59,.1,-.28);
  }

  drawInstrument(state,angle) {
    const w=this.stage.clientWidth, h=this.stage.clientHeight;
    if (!w || !h) return;
    if (this.width!==w || this.height!==h) {
      this.width=w; this.height=h; this.renderer.setSize(w,h,false);
      const half=Math.max(1.64,1.89*h/w);
      Object.assign(this.camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});
      this.camera.updateProjectionMatrix();
    }
    const x=Math.cos(angle), y=Math.sin(angle), day=state?.day;
    this.bead.visible=this.collar.visible=!!state;
    this.bead.position.set(1.59*x,.42+1.94*y,-.235);
    this.collar.position.copy(this.bead.position);
    this.collar.rotation.set(.48,.4,angle);
    this.beadMat.color.setHex(day?0xffab2e:0xc9d9fb);
    this.beadMat.emissive.setHex(day?0x9f4b0d:0x54688c);
    this.sun.position.set(4.5*x,.52+5*y,-2.1);
    this.sun.color.setHex(day?0xffe6bb:0xa9c8ff);
    this.sun.intensity=day?2.45:.58;
    this.sky.intensity=day?1.38:.62;
    this.windowMat.emissive.setHex(state && !day?0xffac44:0x000000);
    const length=.12+.22*(1+x);
    this.chain.scale.y=length;
    this.chain.position.set(1.68,.42-length/2,-.26);
    this.weight.position.set(1.68,.42-length,-.26);
    this.renderer.render(this.scene,this.camera);
  }
  releaseScene() {
    const materials=new Set();
    this.scene?.traverse(m => {
      m.geometry?.dispose();
      if (m.material) materials.add(m.material);
      m.shadow?.dispose();
    });
    materials.forEach(m => m.dispose()); this.env?.dispose();
    this.renderer?.domElement.remove(); this.renderer?.dispose(); this.renderer=null;
    this.scene=null; this.env=null;
  }
  onDispose() {
    this.closed=true;
    this.cityRequest?.unsubscribe();
    clearTimeout(this.cityTimer);
    clearTimeout(this.shoreTimer);
    if (this.background) this.background.onload=null;
    clearTimeout(this.timer); cancelAnimationFrame(this.frame);
    this.visibility?.disconnect(); this.resize?.disconnect();
    this.off?.forEach(remove => remove());
    [...this.subs || [],...this.requests || []].forEach(s=>s?.unsubscribe());
    this.releaseScene();
  }
}
