class RadioVulkan extends ControllerInstance {
  settings = {defaultSize:'', sizeOptions:[]};
  labels = {
    "edition": "Edition",
    "info": "Preferences and sources",
    "programSettings": "Program settings",
    "configure": "Configure",
    "loading": "Connecting…",
    "first": "Your first edition",
    "intro": "Create a bulletin from your feeds with AI Genie and speech synthesis. Check your preferences first. Your provider may charge for generation.",
    "start": "Create first edition",
    "retry": "Retry",
    "offline": "Service unavailable",
    "help": "Check the connection and enable Radio Vulkan – News Publisher in Automation → Programs.",
    "busy": "Preparing the bulletin",
    "preparing": "Starting",
    "feeds": "Reading feeds",
    "editorial": "Writing stories",
    "scene": "Creating illustrations",
    "audio": "Narration",
    "publishing": "Publishing edition",
    "failed": "Generation interrupted",
    "bad": "Edition unavailable",
    "news": "News",
    "chapters": "Sections",
    "play": "Play",
    "pause": "Pause",
    "text": "Transcript and sources",
    "prev": "Previous",
    "next": "Next",
    "mute": "Mute",
    "seek": "Position",
    "media": "Audio unavailable · Retry",
    "image": "Illustration unavailable · Retry",
    "sources": "Feeds to check",
    "available": "Available feeds",
    "generate": "Generate edition",
    "replace": "Today’s latest edition is shown below. Replace it or create another? Your provider may charge for either option.",
    "cancel": "Cancel",
    "confirm": "Replace",
    "newEdition": "New edition",
    "connection": "Unable to check progress. Check the connection and try again.",
    "revision": "Revising stories",
    "aiSettings": "Configure AI Genie",
    "providerSettings": "Configure provider",
    "NoProvider": "Choose a default provider",
    "AiUnavailable": "AI Genie unavailable",
    "ProviderUnavailable": "Provider unavailable",
    "ProviderDisabled": "Provider disabled",
    "KeyNotConfigured": "API key missing",
    "ModelNotConfigured": "Choose an AI model",
    "ModelNotReady": "Model not ready",
    "ModelError": "Model loading failed",
    "GenerationUnsupported": "Text generation unavailable",
    "voiceMissing": "Speech synthesis unavailable",
    "voiceReady": "Speech synthesis ready",
    "aiReady": "Ready",
    "checkSetup": "Check settings",
    "unknown": "Check the publisher version"
};
  pending = new Set();
  urls = [];
  generation = 0;
  track = 0;

  service = 'System.Utility/RadioVulkan';

  request(path,type) {
    return this.callApi(this.service+'/News.'+path,type);
  }

  async callApi(path, type) {
    const body = await new Promise((resolve,reject) => {
      const entry = {};
      const finish = (fn,value) => {
        if (!this.pending.delete(entry)) return;
        clearTimeout(entry.timer);
        entry.sub?.unsubscribe();
        fn(value);
      };
      entry.cancel = () => finish(reject, Error('cancelled'));
      this.pending.add(entry);
      entry.timer = setTimeout(entry.cancel,30000);
      try {
        entry.sub = this.apiCall(path, null,
          type ? {responseType:'blob'} : {}).subscribe({
            next:r => r?.code === 200 ? finish(resolve,r.response) : entry.cancel(),
            error:entry.cancel
          });
      } catch { entry.cancel(); }
    });
    if (!type) {
      const data = typeof body === 'string' ? JSON.parse(body) : body;
      if (!data || data.error) throw Error(path);
      return data;
    }
    const blob = new Blob([body], {type});
    const head = await blob.slice(0,512).text();
    if (type === 'audio/wav' ? !head.startsWith('RIFF') : !/<svg[\s>]/i.test(head)) throw Error(path);
    return blob;
  }

  async readJson(path) {
    const response = await fetch(new URL(path,this.source), {
      cache:'no-cache', signal:this.life.signal
    });
    if(!response.ok)throw Error(path);
    return response.json();
  }

  configureLanguages(languages,preferred,labels) {
    const menu=this.f('language');
    const codes=[...new Set((Array.isArray(languages)?languages:[]).filter(code=>
      typeof code==='string' && /^[a-z]{2}(-[A-Z]{2})?$/.test(code)))];
    if(!codes.length)throw Error('Missing languages');
    const match=value=>{
      const locale=String(value||'').toLowerCase();
      return codes.find(c=>c.toLowerCase()===locale) ||
        codes.find(c=>c.split('-')[0]===locale.split('-')[0]);
    };
    const chosen=match(preferred) || (navigator.languages || []).map(match).find(Boolean) ||
      match(navigator.language) || match('en') || codes[0];
    menu.replaceChildren(...codes.map(code=>{
      const name=labels?.[code] || new Intl.DisplayNames([code],{type:'language'}).of(code);
      return new Option(name[0].toLocaleUpperCase(code)+name.slice(1),code);
    }));
    menu.value=chosen;
    menu.hidden=codes.length<2;
  }


  onCreate() {
    this.life = new AbortController();
    const f = this.f = key => this.field(key).get();
    const a = f('audio'), l = this.labels;
    this.root = a.closest('.rv');
    const source=this.options?.()?.source;
    if(source){
      this.source=new URL(source,document.baseURI);
      this.preferredLanguage=this.options?.()?.language;
      this.dictionary=fetch(this.context.componentId+'.i18n.json',{signal:this.life.signal})
        .then(r=>r.ok?r.json():null).catch(()=>null);
      if(!this.source.pathname.endsWith('/'))this.source.pathname+='/';
      if(this.source.href==='https://genielabs.github.io/radio-vulkan/')
        this.aboutRoot=new URL('https://genielabs.github.io/HomeGenie/playground/radio/');
      this.root.classList.add('static');
      f('info').hidden=true;
      f('language').setAttribute('aria-label','Audio language');
    }
    const on = (el,event,fn) => el.addEventListener(event,fn,{signal:this.life.signal});
    const press = (key,value) => f(key).setAttribute('aria-pressed',String(value));
    const label = (key,value) => {
      f(key).title=value;
      f(key).setAttribute('aria-label',value);
    };
    const speaker=f('mute').querySelector('path');
    const soundOn=speaker.getAttribute('d');
    this.sync = () => {
      const playing = !a.paused && !a.ended;
      if(playing)f('play').classList.add('listened');
      f('icon').setAttribute('d',playing?'M6 4h4v16H6zM14 4h4v16h-4z':'M6 3v18l15-9z');
      label('play',playing?l.pause:l.play);
      press('mute',a.muted);
      speaker.setAttribute('d',a.muted?'M3 3l18 18M6 9H3v6h4l5 5v-5M9 7l3-3v6':soundOn);
    };
    if(!this.source)for (const [k,fallback] of Object.entries(l)) {
      this.translate?.(k,{scope:'widget',fallback})?.subscribe(value => {
        if (this.dead) return;
        l[k]=value || fallback;
        this.localize?.();
      });
    }
    this.localize = () => {
      for (const key of ['edition','info','chapters','text','prev','next','mute','seek']) label(key,l[key]);
      label('programOptions',l.programSettings);
      f('prefs').textContent=l.info;
      f('configureLabel').textContent=l.configure;
      f('generateNews').textContent=l.generate;
      f('replaceQuestion').textContent=l.replace;
      f('keepEdition').textContent=l.cancel;
      f('replaceEdition').textContent=l.confirm;
      f('newEdition').textContent=l.newEdition;
      this.sync();
      this.paint();
    };
    this.localize();
    const prefs = this.prefs = open => {
      f('settings').hidden=!open;
      press('info',open);
      f('edition').disabled=open;
      this.confirmDay=null;
      this.paint();
      if(open){this.feeds();this.resync();}
    };
    on(f('firstIssue'),'click',()=>prefs(true));
    for (const [field,key] of [['aiSettings','SettingsModuleId'],['providerSettings','ModuleId']]) {
      on(f(field),'click',()=>{
        const id=this.status?.dependencies?.provider?.[key];
        if(!this.locked && id && this.getModule(id))this.showSettings(id);
        else f('problem').textContent=l.AiUnavailable;
      });
    }
    on(f('info'),'click',()=>prefs(f('settings').hidden));
    on(f('generateNews'),'click',()=>this.generate());
    on(f('keepEdition'),'click',()=>{this.confirmDay=null;this.paint();f('generateNews').focus();});
    on(f('replaceEdition'),'click',()=>this.generate(this.confirmDay));
    on(f('newEdition'),'click',()=>this.generate(this.confirmDay,true));
    on(f('replacePrompt'),'keydown',e=>{if(e.key==='Escape'){e.stopPropagation();f('keepEdition').click();}});
    on(f('notice'),'click',()=>this.action?.());
    f('prefsOptions').prepend(f('programOptions').querySelector('svg').cloneNode(true));
    const openSettings=()=>{
      if(this.publisher && !this.locked)this.showSettings(this.publisher.id);
      else { prefs(true); f('problem').textContent=l.help; }
    };
    on(f('programOptions'),'click',openSettings);
    on(f('prefsOptions'),'click',openSettings);
    on(f('start'),'click',()=>this.mode==='first'?this.generate():this.load());
    if(this.source){
      on(f('language'),'change',()=>{
        const day=f('edition').value;
        this.preferredLanguage=f('language').value;
        this.open(day,true,this.index);
      });
      on(window,'pagehide',()=>a.pause());
    }
    on(f('edition'),'change',()=>this.open(f('edition').value));
    on(f('text'),'click',()=>{
      f('words').hidden=!f('words').hidden;
      press('text',!f('words').hidden);
    });
    on(f('prev'),'click',()=>this.select(this.index-1,!a.paused));
    on(f('next'),'click',()=>this.select(this.index+1,!a.paused));
    on(f('play'),'click',()=>a.paused?this.listen():a.pause());
    on(f('mute'),'click',()=>{a.muted=!a.muted;this.sync();});
    on(f('seek'),'input',()=>{a.currentTime=+f('seek').value;});
    for (const ev of ['play','pause','ended','volumechange']) on(a,ev,this.sync);
    on(a,'timeupdate',()=>{f('now').textContent=this.clock(a.currentTime);f('seek').value=a.currentTime;});
    on(a,'loadedmetadata',()=>{
      f('end').textContent=this.clock(a.duration);
      f('seek').max=a.duration;
      f('seek').disabled=false;
    });
    on(a,'ended',()=>{
      if (this.index+1<this.tracks.length) this.select(this.index+1,true);
    });
    on(a,'error',()=>{if(a.hasAttribute('src'))this.warn('media');});
    on(f('art'),'error',()=>{if(f('art').hasAttribute('src'))this.warn('image');});
    if(this.source)return this.load();
    on(document,'visibilitychange',()=>{if(!document.hidden)this.resync();});
    on(window,'online',()=>this.resync());
    this.view().on('refresh:active',()=>this.resync());
    this.load();
  }

  clock(t) { return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'); }

  paint() {
    const f=this.f, l=this.labels, mode=this.mode || 'loading';
    // During a switch the current scene reserves its natural height.
    const player=f('player');
    const switching=mode==='loading' && !player.hidden;
    player.inert=switching;
    player.setAttribute('aria-busy',String(switching));
    f('panel').hidden=mode==='player' || switching;
    player.hidden=!f('panel').hidden;
    f('panel').classList.toggle('busy',mode==='busy');
    f('phase').textContent=l.news;
    f('heading').textContent=l[mode] || '';
    f('detail').textContent=mode==='first'?l.intro:mode==='offline'?l.help:this.detail || '';
    const running=this.status?.state==='running';
    const [stage,n]=(this.status?.step || '').split(' ');
    const part=/^\d+\/\d+$/.test(n)?n:'';
    const phase=(l[n==='revision'?'revision':stage] || l.preparing)+(part?' · '+part:'');
    if(mode==='busy'){
      f('heading').textContent=l.busy;
      f('detail').textContent=phase;
    }
    f('actionsRow').hidden=!this.locked && !!this.confirmDay;
    f('replacePrompt').hidden=!this.confirmDay || this.locked;
    const deps=this.status?.dependencies;
    const provider=deps?.provider;
    const unavailable=!deps?.ready;
    const reason=deps?.providerReason || (!deps?'unknown':null);
    const ai=[provider?.Name,reason?(l[reason] || l.ProviderUnavailable):l.aiReady].filter(Boolean).join(' · ');
    const voice=deps?.voiceReady?l.voiceReady:l.voiceMissing;
    const issue=[reason?ai:'',deps && !deps.voiceReady?voice:''].filter(Boolean).join('\n');
    f('panel').classList.toggle('needs-setup',mode==='first' && unavailable);
    f('firstIssue').hidden=mode!=='first' || !unavailable;
    f('firstIssue').textContent=issue;
    f('info').toggleAttribute('data-missing',!!this.status && unavailable);
    f('info').title=issue && this.status?l.info+' · '+issue:l.info;
    f('voiceCheck').textContent=voice;
    f('voiceCheck').toggleAttribute('data-missing',!deps?.voiceReady);
    f('aiCheck').textContent=ai;
    f('aiCheck').toggleAttribute('data-missing',!!reason);
    f('aiSettings').hidden=!reason || !provider?.SettingsModuleId;
    f('aiSettings').textContent=l.aiSettings;
    f('providerSettings').hidden=!reason || !provider?.ModuleId || !provider.Enabled;
    f('providerSettings').textContent=l.providerSettings;
    f('aiSettings').disabled=f('providerSettings').disabled=this.locked;
    f('prefsOptions').disabled=f('programOptions').disabled=this.locked || !this.publisher;
    f('generateNews').disabled=this.locked || unavailable;
    f('start').disabled=this.locked || (mode==='first' && unavailable);
    f('jobProgress').hidden=!this.locked;
    f('initialBar').hidden=mode!=='busy';
    if(this.locked){
      const bar=f('phaseBar');
      const stages=['feeds','editorial','scene','audio','publishing'];
      const index=stages.indexOf(stage);
      bar.max=stages.length;
      if(!running || index<0)bar.removeAttribute('value');
      else {
        const [item,total]=part.split('/').map(Number);
        bar.value=index+(total?(item-1)/total:0);
      }
      f('phaseName').textContent=running?phase:l.preparing;
      bar.setAttribute('aria-label',f('phaseName').textContent);
      const initial=f('initialBar');
      initial.max=bar.max;
      initial.value=bar.value;
      initial.setAttribute('aria-label',f('phaseName').textContent);
    }
    f('problem').textContent=[this.error,this.status?.scheduleError].filter(Boolean).join('\n');
    f('programOptions').hidden=mode!=='first';
    f('start').hidden=!['first','offline','bad','failed'].includes(mode);
    f('start').textContent=mode==='first'?l.start:l.retry;
    if (mode==='player') f('count').textContent=(this.day==='about'?'About Radio Vulkan':l.news)+' / '+String(this.index+1).padStart(2,'0')+' · '+String(this.tracks.length).padStart(2,'0');
    const banner=this.note?l[this.note]:running?phase:this.error?(this.error===l.connection?l.connection:l.failed):'';
    f('notice').textContent=banner;
    f('notice').toggleAttribute('data-error',!!this.error || !!this.note);
    f('notice').hidden=!banner || !f('settings').hidden || mode!=='player';
    if(!this.note)this.action=()=>this.prefs(true);
  }

  get locked(){return !!this.sending || this.status?.state==='running';}

  async feeds() {
    const f=this.f, l=this.labels;
    f('sources').textContent=l.loading;
    try {
      const report=await this.request('Sources');
      if(this.dead)return;
      const issues=report.sources.filter(s=>s.error);
      f('sources').classList.toggle('feed-errors',!!issues.length);
      f('sources').textContent=report.sources.length ? l.available+' · '+report.available+'/'+report.sources.length+
        (issues.length?'\n'+l.sources+'\n'+issues.map(s=>'#'+s.number+' '+s.host+' · '+s.error).join('\n'):'') : '';
    } catch { if(!this.dead)f('sources').textContent=l.offline; }
  }

  async load() {
    const id=++this.generation;
    if(this.source)return this.archive(id);
    this.mode='loading';
    this.error=this.note='';
    this.paint();
    try {
      const publishers=await this.callApi('HomeAutomation.HomeGenie/Automation/Programs.Implements/@Multimedia:NewsPublisher');
      if(id!==this.generation)return;
      const matches=publishers.filter(p=>p.ImplementedInterface?.ApiUrl===this.service && p.Program?.IsEnabled);
      const program=matches.length===1 && matches[0].Program;
      this.publisher=program && this.getModule(program.Domain+':'+program.Address);
      if(!this.publisher)throw Error();
      this.subscription?.unsubscribe();
      this.subscription=this.subscribe(this.publisher,field=>{
        if(field.key!=='News.Status' || this.dead)return;
        let status=field.value;
        try { if(typeof status==='string')status=JSON.parse(status); }
        catch {return;}
        if(!status?.state)return;
        this.events++;
        this.accept(status);
      });
      const seq=this.events;
      const status=await this.request('Status');
      if(id!==this.generation || !status.state)throw Error();
      if(seq===this.events)this.accept(status,true);
      if(id===this.generation)await this.archive(id);
    } catch {
      if(id===this.generation){this.mode='offline';this.paint();}
    }
  }

  events=0;
  async resync(){
    if(!this.publisher || this.dead || this.sending || this.mode==='loading')return;
    const seq=this.events;
    try {
      const status=await this.request('Status');
      if(!this.dead && seq===this.events && !this.sending && status.state)this.accept(status);
    } catch {
      if(!this.dead && seq===this.events){this.error=this.labels.connection;this.paint();}
    }
  }

  accept(status,initial=false){
    const previous=this.status;
    this.status=status;
    const running=status.state==='running';
    const failed=['failed','cancelled'].includes(status.state);
    const published=status.state==='completed' && ['published','retention_warning'].includes(status.step);
    const changed=!previous || status.updated!==previous.updated || status.state!==previous.state;
    if(running || !status.dependencies?.ready)this.confirmDay=null;
    this.error=failed?(status.message || this.labels.failed):status.step==='retention_warning'?status.message:'';
    if(!this.days?.length && this.mode!=='loading'){
      this.mode=running?'busy':'first';
      if(failed && changed && !initial && this.f('settings').hidden)this.prefs(true);
    }
    this.paint();
    if(initial || !changed || running)return;
    if(published || status.state==='unchanged'){
      this.prefs(false);
      this.archive(++this.generation);
    } else if(!this.f('settings').hidden)this.feeds();
  }

  editionLabel(id){
    const date=new Date(id.slice(0,10)+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    return id.length===10 ? date : date+' · '+id.slice(11,13)+':'+id.slice(13,15);
  }

  async generate(confirmedDay,additional=false){
    if(this.locked || this.dead || !this.status?.dependencies?.ready)return;
    const f=this.f;
    this.confirmDay=null;
    this.sending=true;
    this.error='';
    this.paint();
    const seq=this.events;
    try {
      // Only replace an edition after confirming the server's current day.
      const [status,{editions}]=await Promise.all([this.request('Status'),this.request('Editions')]);
      if(this.dead || seq!==this.events)return;
      if(!status.today || !Array.isArray(editions))throw Error();
      if(status.state==='running' || !status.dependencies?.ready){this.accept(status);return;}
      const latest=editions.find(id=>id.slice(0,10)===status.today);
      if(latest && confirmedDay!==latest){
        if(f('settings').hidden)this.prefs(true);
        this.confirmDay=latest;
        f('replaceTarget').textContent=this.editionLabel(latest);
        return;
      }
      const result=await this.request(!latest?'Publish':additional?'New':'Regenerate/'+latest);
      if(this.dead || seq!==this.events)return;
      if(!result.state)throw Error();
      this.accept(result);
    } catch {
      if(this.dead || seq!==this.events)return;
      if(f('settings').hidden)this.prefs(true);
      this.error=this.labels.connection;
    } finally {
      this.sending=false;
      if(!this.dead){
        this.paint();
        if(this.confirmDay)f('keepEdition').focus();
      }
    }
  }

  async archive(id){
    try {
      const data=this.source?await this.readJson('index.json'):await this.request('Editions');
      const {editions}=data;
      if(id!==this.generation)return;
      if(!Array.isArray(editions) || editions.some(d=>typeof d!=='string' || !/^\d{4}-\d\d-\d\d(?:-(?:[01]\d|2[0-3])[0-5]\d[0-5]\d)?$/.test(d)))throw Error();
      if(this.source){
        if(!editions.length && !this.aboutRoot)throw Error('Empty archive');
        this.dailyLanguages=data.languages;
        this.languagesByDay=data.languagesByDay;
      }
      this.days=editions;
      const menu=this.f('edition');
      const requested=menu.value || this.options?.()?.edition;
      menu.replaceChildren(...editions.map(day=>new Option(this.editionLabel(day),day)));
      if(this.aboutRoot){
        if(editions.length)menu.prepend(document.createElement('hr'));
        menu.prepend(new Option('About Radio Vulkan','about'));
        menu.value=!editions.length || requested==='about'?'about':editions[0];
      }
      if(this.source && editions.includes(requested))menu.value=requested;
      menu.hidden=!menu.options.length;
      if(menu.options.length)this.open(menu.value);
      else {
        this.mode=this.status?.state==='running'?'busy':'first';
        this.paint();
        if(this.error)this.prefs(true);
      }
    } catch {
      if(id===this.generation){this.mode='bad';this.paint();}
    }
  }

  async open(day,retry=true,index=0,autoplay=false) {
    this.clearTrack(!this.f('player').hidden);
    const id=this.track;
    this.mode='loading';
    this.note='';
    this.paint();
    try {
      const about=day==='about' && !!this.aboutRoot;
      let lang,folder;
      if(this.source){
        if(about){
          const labels=this.aboutLabels || await this.readJson(new URL('languages.json',this.aboutRoot));
          if(id!==this.track)return;
          this.aboutLabels=labels;
          this.configureLanguages(Object.keys(labels),this.preferredLanguage,labels);
        }else this.configureLanguages(this.languagesByDay?.[day] ?? this.dailyLanguages,this.preferredLanguage);
        lang=this.f('language').value;
        folder=about ? (lang==='en'?this.aboutRoot:new URL(lang+'/',this.aboutRoot))
          : new URL('editions/'+day+'/'+lang+'/',this.source);
      }
      const data=this.source?await this.readJson(new URL('edition.json',folder)):await this.request('Edition/'+day);
      if(id!==this.track)return;
      if(!data.tracks?.length || (!about && data.day!==day))throw Error();
      if(this.source){
        if(about){
          if(!data.tracks.every(t=>/^\d\d\.wav$/.test(t.audio) && /^\d\d\.svg$/.test(t.image)))throw Error('Invalid intro');
        }else if(data.language!==lang || !data.tracks.every(t=>/^\d\d\.mp3$/.test(t.audio) &&
          /^\.\.\/images\/\d\d\.svg$/.test(t.image)))throw Error('Invalid media');
        const dictionary=await this.dictionary;
        if(id!==this.track)return;
        if(dictionary){
          const key=lang.toLowerCase();
          Object.assign(this.labels,dictionary.en,dictionary[key.split('-')[0]],dictionary[key],dictionary[lang]);
          this.localize();
        }
        this.folder=folder;
        this.imageFolder=about?this.aboutRoot:folder;
        for(const field of ['title','deck','words','chapters'])this.f(field).lang=lang;
      }
      if(day!==this.day || lang!==this.audioLanguage)this.f('play').classList.remove('listened');
      this.audioLanguage=lang;
      this.day=day;
      this.tracks=data.tracks;
      this.f('chapters').replaceChildren(...this.tracks.map((t,i)=>{
        const btn=document.createElement('button');
        btn.type='button';
        btn.textContent=t.tab || t.title;
        btn.title=t.title;
        btn.onclick=()=>this.select(i,!this.f('audio').paused);
        return btn;
      }));
      this.mode='player';
      this.f('words').hidden=true;
      this.f('text').setAttribute('aria-pressed','false');
      this.select(this.tracks[index]?index:0,autoplay,retry);
      if(this.aboutRoot)this.root.dispatchEvent(new CustomEvent('radio-edition',{
        bubbles:true,composed:true,detail:{day,lang,latest:this.days[0]}
      }));
    } catch {if(id===this.track){this.mode='bad';this.paint();}}
  }

  warn(key) {
    this.note=key;
    this.action=()=>this.load();
    if(key==='media'||key==='image')this.action=()=>this.select(this.index,!this.f('audio').paused);
    this.paint();
  }

  listen() {
    const id=this.track;
    this.f('audio').play().catch(e=>{if(id===this.track && e.name!=='NotAllowedError' && e.name!=='AbortError')this.warn('media');});
  }

  select(i,autoplay,retry=true) {
    const f=this.f, t=this.tracks[i];
    if(!t)return;
    this.clearTrack(!!this.source);
    this.index=i;
    this.note='';
    this.paint();
    const id=this.track;
    f('title').textContent=t.title;
    f('deck').textContent=t.deck;
    f('words').textContent=t.title+'\n\n'+t.text;
    for(const source of t.sources || []) {
      if(!/^https?:\/\//i.test(source.url))continue;
      const a=document.createElement('a');
      a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';
      a.textContent=source.source+' · '+source.title;
      f('words').append(a);
    }
    f('words').scrollTop=0;
    f('prev').disabled=i===0;
    f('next').disabled=i===this.tracks.length-1;
    f('text').disabled=false;
    f('seek').value=0;
    f('now').textContent='0:00';
    f('end').textContent=this.clock(t.seconds || 0);
    const tabs=f('chapters');
    Array.from(tabs.children).forEach((btn,k)=>btn.setAttribute('aria-pressed',String(k===i)));
    tabs.scrollLeft=tabs.children[i].offsetLeft-tabs.offsetLeft-(tabs.clientWidth-tabs.children[i].clientWidth)/2;
    if(this.source){
      f('art').src=new URL(t.image,this.imageFolder);
      f('art').hidden=false;
      f('audio').src=new URL(t.audio,this.folder);
      f('play').disabled=false;
      if(autoplay)this.listen();
      return;
    }
    const asset=async(kind,file,type)=>{
      const name=file.split('/').pop();
      if(!/^[\w.-]+\.(wav|svg)$/i.test(name))throw Error();
      const blob=await this.request(kind+'/'+this.day+'/'+name,type);
      if(id!==this.track)return;
      const url=URL.createObjectURL(blob);
      this.urls.push(url);
      return url;
    };
    const fail=key=>{
      if(id!==this.track)return;
      if(retry)this.open(this.day,false,i,autoplay);
      else this.warn(key);
    };
    asset('Image',t.image,'image/svg+xml').then(url=>{
      if(!url || id!==this.track)return;
      f('art').src=url;f('art').hidden=false;
    }).catch(()=>fail('image'));
    asset('Audio',t.audio,'audio/wav').then(url=>{
      if(!url || id!==this.track)return;
      f('audio').src=url;f('play').disabled=false;
      if(autoplay)this.listen();
    }).catch(()=>fail('media'));
  }

  clearTrack(keepArtwork=false) {
    this.track++;
    const a=this.f('audio');
    a.pause();a.removeAttribute('src');a.load();
    if(!keepArtwork){
      this.f('art').hidden=true;
      this.f('art').removeAttribute('src');
    }
    this.f('seek').disabled=this.f('play').disabled=true;
    this.urls.splice(0).forEach(url=>URL.revokeObjectURL(url));
  }

  onDispose() {
    this.dead=true;
    this.generation++;
    this.subscription?.unsubscribe();
    this.life?.abort();
    for(const item of this.pending)item.cancel();
    if(this.f)this.clearTrack();
    this.root?.remove();
  }
}
