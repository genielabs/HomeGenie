class NewYearSquare extends ControllerInstance {
  settings = {defaultSize:'medium', sizeOptions:['medium','large'], boundModules:{
    bellLight:{label:'Light for the chimes',labelKey:'bellLight',typeFilter:'Light,Dimmer,Color,Switch',fieldFilter:'Status.Level'}
  }};
  labels = {title:'Midnight in the square',tryIt:'Try midnight',end:'End preview',clock:'Show countdown',back:'Return to the square',sound:'Square audio',happy:'Happy New Year!',days:'d'};
  el(name){return this.field(name).get();}
  countdownMs=10000;
  onCreate(){
    this.surface=this.el('square');
    this.surface.setAttribute('data-live','');
    this.canvas=this.el('picture');
    this.ctx=this.canvas.getContext('2d');
    this.still=window.matchMedia('(prefers-reduced-motion: reduce)');
    this.Audio=window.AudioContext||window.webkitAudioContext;
    this.enabled=!!this.Audio;
    this.toggleScene=()=>{this.prepareAudio();this.closeUp=!this.closeUp;this.frame();};
    this.toggleTrial=()=>{
      this.prepareAudio();
      this.endLightShow();
      this.resetMix();
      this.previewAt=this.previewAt==null?Date.now():null;
      this.lastBell=null;
      this.lastBeep=null;
      this.frame();
    };
    this.toggleSound=()=>{
      this.enabled=!this.enabled&&!!this.Audio;
      if(this.enabled)this.prepareAudio();
      else this.stopAudio();
      this.frame();
    };
    this.el('scene').onclick=this.toggleScene;
    this.el('trial').onclick=this.toggleTrial;
    this.el('sound').onclick=this.toggleSound;
    this.el('sound').hidden=!this.Audio;
    this.unlock=()=>{if(this.audio?.state==='suspended')this.prepareAudio();};
    document.addEventListener('click',this.unlock,true);
    this.observer=new ResizeObserver(()=>this.frame());
    this.observer.observe(this.canvas);
    this.wake=()=>this.frame();
    document.addEventListener('visibilitychange',this.wake);
    this.subs=Object.entries(this.labels).map(([key,fallback])=>this.translate(key,{scope:'widget',fallback}).subscribe(value=>{
      if(value&&value!==key){this.labels[key]=value;this.frame();}
    }));
    this.frame();
  }
  // Only the first moments of January 1 belong to the celebration just reached.
  moment(now){
    const date=new Date(now),year=date.getFullYear();
    const january=new Date(year,0,1).getTime();
    if(this.previewAt!=null && now-this.previewAt>=this.countdownMs+this.showLength)this.previewAt=null;
    const preview=this.previewAt!=null;
    const target=preview ? this.previewAt+this.countdownMs : now-january<this.showLength ? january : new Date(year+1,0,1).getTime();
    const elapsed=now-target,beat=elapsed<0?0:Math.min(12,1+Math.floor(elapsed/1000));
    let time=date;
    if(preview){
      const start=new Date(this.previewAt);
      const inHoliday=start.getMonth()===0&&start.getDate()<=6;
      const midnight=new Date(start.getFullYear()+(inHoliday?0:1),0,1);
      time=new Date(midnight.getTime()+elapsed);
    }
    return {preview,target,elapsed,beat,time,seconds:Math.max(0,Math.ceil(-elapsed/1000))};
  }
  countdown(s){
    const pad=n=>String(n).padStart(2,'0');
    return (s>=86400?Math.floor(s/86400)+' '+this.labels.days+' · ':'')+
      [Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map(pad).join(':');
  }
  frame(){
    clearTimeout(this.timer);
    if(this.disposed||document.hidden){this.endLightShow();if(!this.disposed)this.resetMix();return;}
    const now=Date.now(),m=this.moment(now),l=this.labels;
    const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
    text(this.el('title'),l.title);
    text(this.el('trialText'),m.preview?l.end:l.tryIt);
    const scene=this.el('scene'),sound=this.el('sound');
    scene.title=this.closeUp?l.back:l.clock;
    scene.setAttribute('aria-label',scene.title);
    scene.setAttribute('aria-expanded',String(!!this.closeUp));
    sound.title=l.sound;sound.setAttribute('aria-label',l.sound);sound.setAttribute('aria-pressed',String(!!this.enabled));
    const finalSeconds=m.elapsed>=-this.countdownMs&&m.elapsed<0;
    const greeting=this.el('greeting');
    greeting.hidden=m.time.getMonth()!==0||m.time.getDate()>6;
    if(!greeting.hidden)text(greeting,l.happy+' '+m.time.getFullYear());
    const count=this.el('count');
    count.hidden=!this.closeUp||finalSeconds||!!m.beat;
    if(!count.hidden)text(count,this.countdown(m.seconds));
    this.showDigit(finalSeconds?m.seconds:0,m.elapsed);
    if(this.enabled&&!this.audio&&m.elapsed>=-this.countdownMs-1000)this.prepareAudio();
    if(finalSeconds && this.enabled && this.audio?.state==='running'){
      const key=m.target+'/'+m.seconds;
      if(key!==this.lastBeep && m.elapsed+m.seconds*1000<250){
        this.lastBeep=key;this.beep();
      }
    }
    if(m.beat && m.elapsed<12000){
      const key=m.target+'/'+m.beat;
      if(key!==this.lastBell){
        this.lastBell=key;
        if(this.enabled)this.ring();
        this.pulseLight(m.target);
      }
    }else this.endLightShow();
    this.soundCues(m);
    this.paint(m,now);
    const active=m.elapsed>=-700;
    const delay=active&&(!this.still.matches||this.enabled)?40:500-now%500;
    this.timer=setTimeout(()=>this.frame(),finalSeconds?Math.min(delay,-m.elapsed%1000||1000):delay);
  }
  showDigit(number,elapsed){
    if(this.lastDigit===number)return;
    this.lastDigit=number;
    this.digitAnimation?.cancel();
    this.el('finale').hidden=!number;
    if(!number)return;
    const digit=this.el('digit');
    digit.textContent=String(number);
    if(!this.still.matches && digit.animate){
      this.digitAnimation=digit.animate([
        {transform:'scale(.72)',opacity:.85},{transform:'scale(1)',opacity:1,offset:.22},
        {transform:'scale(1.09)',opacity:1,offset:.62},{transform:'scale(1.38)',opacity:0}
      ],{duration:1000,delay:-(elapsed+number*1000),fill:'forwards'});
    }
  }
  pulseLight(target){
    if(!this.lightShow){
      const module=this.getBoundModule('bellLight');
      const level=module?.field('Status.Level')?.decimalValue;
      if(!Number.isFinite(level)||level<0||level>1)return;
      this.lightShow={target,module,level};
    }
    const show=this.lightShow;
    if(show.target!==target||show.ended||show.busy||show.failed)return;
    show.busy=true;
    show.returnDue=false;
    show.ack=false;
    show.timer=setTimeout(()=>{show.returnDue=true;this.returnLight(show);},420);
    this.lightCommand(show,show.level>0?'Control.Off':'Control.On',undefined,ok=>{
      show.ack=true;
      if(!ok){show.failed=true;show.returnDue=true;}
      this.returnLight(show);
    });
  }
  lightCommand(show,command,value,finish){
    let done=false;
    const once=ok=>{if(!done){done=true;finish(ok);}};
    try {
      show.module.control(command,value).subscribe({
        next:r=>once(r?.code==null||(r.code>=200&&r.code<300)),
        complete:()=>once(true),error:()=>once(false)
      });
    }catch{once(false);}
  }
  returnLight(show){
    if(!show.busy||!show.ack||!show.returnDue||show.restoring)return;
    clearTimeout(show.timer);
    show.restoring=true;
    const dimmed=show.level>0&&show.level<1;
    const command=dimmed?'Control.Level':show.level?'Control.On':'Control.Off';
    this.lightCommand(show,command,dimmed?Math.max(1,Math.round(show.level*100)):undefined,ok=>{
      show.busy=false;show.restoring=false;
      if(!ok)show.failed=true;
      if(show.ended&&this.lightShow===show)this.lightShow=null;
    });
  }
  endLightShow(){
    const show=this.lightShow;if(!show)return;
    show.ended=true;show.returnDue=true;
    if(show.busy)this.returnLight(show);
    else this.lightShow=null;
  }
  prepareAudio(){
    if(!this.enabled)return;
    if(!this.audio){
      this.audio=new this.Audio();
      this.resetMix();
      this.audio.onstatechange=()=>{if(this.audio?.state==='running'&&!this.disposed)this.frame();};
    }
    if(this.audio.state!=='running')this.audio.resume().catch(()=>{});
  }
  beep(){
    const a=this.audio,t=a.currentTime,osc=a.createOscillator(),gain=a.createGain();
    osc.frequency.value=880;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.055,t+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.105);
    osc.connect(gain);gain.connect(this.mix);osc.start(t);osc.stop(t+.11);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  ring(){
    const a=this.audio;if(!a||a.state!=='running')return;
    const t=a.currentTime;
    for(const [hz,volume,length] of [[392,.1,1.35],[784,.045,.85],[1060,.022,.55]]){
      const osc=a.createOscillator(),gain=a.createGain();
      osc.frequency.value=hz;gain.gain.setValueAtTime(.0001,t);
      gain.gain.exponentialRampToValueAtTime(volume,t+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,t+length);
      osc.connect(gain);gain.connect(this.mix);osc.start(t);osc.stop(t+length+.02);
      osc.onended=()=>{osc.disconnect();gain.disconnect();};
    }
  }
  resetMix(){
    this.soundTarget=null;
    if(!this.audio)return;
    this.effects?.disconnect();this.mix?.disconnect();
    this.mix=this.audio.createGain();this.mix.connect(this.audio.destination);
    this.effects=this.audio.createGain();this.effects.gain.value=.28;this.effects.connect(this.mix);
  }
  stopAudio(){
    if(this.audio){this.audio.onstatechange=null;this.audio.close().catch(()=>{});this.audio=null;}
    this.effects=null;this.mix=null;this.noise=null;this.soundTarget=null;
  }
  soundCues(m){
    if(!this.enabled||this.audio?.state!=='running'||m.elapsed < -1300){this.soundTarget=null;return;}
    const now=m.elapsed/1000;
    // Drop missed cues when returning to the widget or switching audio on mid-show.
    const from=this.soundTarget===m.target?Math.max(this.soundTime,now-.55):now-.045;
    this.soundTime=now;this.soundTarget=m.target;
    for(const [launch,,,radius,design] of this.shells){
      if(from<launch && launch<=now)this.fireworkSound(false,radius,design);
      const burst=launch+this.flightTime;
      if(from<burst && burst<=now)this.fireworkSound(true,radius,design);
    }
  }
  fireworkSound(burst,radius,design){
    const a=this.audio,t=a.currentTime,duration=burst?.46:this.flightTime;
    const voice=a.createOscillator(),gain=a.createGain();
    const startHz=burst?116+radius:690+design*70;
    voice.frequency.setValueAtTime(startHz,t);
    voice.frequency.exponentialRampToValueAtTime(burst?42:startHz*1.95,t+(burst?.16:duration*.8));
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(burst?.11:.044,t+(burst?.008:.09));
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    voice.connect(gain);gain.connect(this.effects);voice.start(t);voice.stop(t+duration);
    voice.onended=()=>{voice.disconnect();gain.disconnect();};
    if(!burst)return;
    // A short filtered noise transient gives the low boom its crack.
    if(!this.noise){
      this.noise=a.createBuffer(1,Math.ceil(a.sampleRate*.32),a.sampleRate);
      const samples=this.noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    }
    const crack=a.createBufferSource(),filter=a.createBiquadFilter(),env=a.createGain();
    crack.buffer=this.noise;filter.type='lowpass';filter.frequency.setValueAtTime(2800,t);
    filter.frequency.exponentialRampToValueAtTime(320,t+.25);
    env.gain.setValueAtTime(.09,t);env.gain.exponentialRampToValueAtTime(.0001,t+.32);
    crack.connect(filter);filter.connect(env);env.connect(this.effects);crack.start(t);
    crack.onended=()=>{crack.disconnect();filter.disconnect();env.disconnect();};
  }
  onDispose(){
    document.removeEventListener('click',this.unlock,true);
    this.digitAnimation?.cancel();
    // Dispatch the final absolute state while the widget's connector is still mounted.
    if(this.lightShow)this.lightShow.ack=true;
    this.endLightShow();
    this.surface?.removeAttribute('data-live');
    this.disposed=true;clearTimeout(this.timer);this.observer?.disconnect();this.stopAudio();
    document.removeEventListener('visibilitychange',this.wake);
    this.subs?.forEach(s=>s.unsubscribe());
    for(const key of ['scene','trial','sound'])this.el(key).onclick=null;
  }
  rect(x,y,w,h,color){this.ctx.fillStyle=color;this.ctx.fillRect(Math.round(x),Math.round(y),w,h);}
  line(x,y,tx,ty,color){
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(tx-x),Math.abs(ty-y))));
    for(let i=0;i<=steps;i++)this.rect(x+(tx-x)*i/steps,y+(ty-y)*i/steps,1,1,color);
  }
  disc(x,y,r,color){
    for(let j=-r;j<=r;j++){const half=Math.floor(Math.sqrt(r*r-j*j));this.rect(x-half,y+j,2*half+1,1,color);}
  }
  // Launch time, horizontal position, burst height, radius and firework design.
  phrase=[
    [-.7,.74,46,24,0],[.65,.23,54,23,1],[1.9,.61,33,24,2],[3.1,.84,52,22,3],
    [4.1,.34,38,27,0],[5.3,.15,56,19,2],[5.6,.69,41,26,1],[7,.48,40,25,3],
    [8.2,.83,41,25,0],[8.65,.24,42,23,1],[10,.57,31,25,2],
    [11.05,.17,56,24,3],[11.28,.81,54,24,3],[12.25,.48,36,32,0],
    [13.35,.27,44,26,1],[13.62,.73,39,26,2],[14.65,.53,30,31,3],
    [15.65,.16,51,23,0],[15.9,.84,48,25,1],[16.4,.37,36,27,2],[16.85,.64,34,32,3]
  ];
  flightTime=.7;
  trailTime=3.12;
  shells=[[0,1],[18.8,.93],[36.4,.8],[51,.82]].flatMap(([start,tempo],act)=>
    this.phrase.map(([launch,x,y,r,design])=>[
      start+launch*tempo,act%2?1-x:x,y,r,(design+act)%4
    ]));
  showLength=Math.ceil((this.shells[this.shells.length-1][0]+this.trailTime)*1000);
  flares=[['#ffac59','#ffde85','#fff3c3'],['#ed73a2','#ffb8cb','#ffe1b7'],
    ['#62cec5','#a6f2e3','#e5d1ff'],['#e99955','#ffd176','#fff2c2']];
  fireworks(w,seconds){
    // A fixed tableau for reduced motion keeps the skyline decorated without flicker.
    const time=this.still.matches?17.85:seconds;
    for(let i=0;i<this.shells.length;i++){
      const [launch,position,y,r,design]=this.shells[i],age=time-launch;
      if(age<0||age>this.trailTime)continue;
      const x=Math.round(position*w),colors=this.flares[design],flight=this.flightTime;
      if(age<flight){
        const f=1-(1-age/flight)**1.5,tipY=95+(y-95)*f;
        const dx=(i%2?1:-1)*10,tipX=x+dx*(1-f);
        this.line(tipX,tipY,tipX+dx*.14,tipY+6,colors[0]);
        this.rect(tipX,tipY,2,2,colors[2]);continue;
      }
      const t=age-flight,spread=r*1.16*(1-Math.exp(-2.2*t)),fall=t*t*(design===3?5:3);
      const haze=this.ctx.createRadialGradient(x,y,0,x,y,r*1.65);
      haze.addColorStop(0,colors[0]+'69');haze.addColorStop(.55,colors[0]+'35');haze.addColorStop(1,colors[0]+'00');
      this.ctx.globalAlpha=Math.max(0,1-t/2.42);
      this.ctx.fillStyle=haze;this.ctx.fillRect(x-2*r,y-2*r,4*r,4*r);
      this.ctx.globalAlpha=Math.max(0,Math.min(1,(2.42-t)/.83));
      if(t<.18)this.disc(x,y,Math.max(1,Math.round(4-16*t)),colors[2]);
      const rays=design===3?29:36;
      for(let j=0;j<rays;j++){
        const a=2*Math.PI*j/rays+i*.77;
        let dx=Math.cos(a),dy=Math.sin(a);
        let radius=spread*(j%3===0?.67:1);
        if(design===2 && j%3!==0){
          const flat=dy*.37;dy=flat*.94-dx*.33;dx=dx*.94+flat*.33;
        }
        const tipX=x+dx*radius,tipY=y+dy*radius+fall;
        const tail=design===3?.68:.84;
        this.line(x+dx*radius*tail,y+dy*radius*tail+fall*tail*tail,tipX,tipY,colors[j%2]);
        this.rect(tipX,tipY,1,1,colors[2]);
        if(t>.75&&j%5===0){
          const offset=(t-.75)*5;
          this.rect(tipX+offset,tipY+offset,1,2,colors[1]);
          this.rect(tipX-offset,tipY+offset*1.5,1,1,colors[2]);
          if(design===0||design===1){
            for(let k=0;k<5;k++){
              const b=k*2*Math.PI/5+j;
              this.rect(tipX+offset*Math.cos(b),tipY+offset*Math.sin(b),1,1,colors[k%3]);
            }
          }
        }
      }
      this.ctx.globalAlpha=1;
    }
  }
  paint(m,now){
    const c=this.canvas,ctx=this.ctx,h=205;
    if(!ctx||!c.clientHeight||!c.clientWidth)return;
    const w=Math.max(1,Math.round(h*c.clientWidth/c.clientHeight));
    if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
    const mid=Math.floor(w/2),tick=this.still.matches?0:Math.floor(now/500);
    ctx.save();ctx.imageSmoothingEnabled=false;
    if(this.closeUp&&!m.beat){
      ctx.translate(mid,78);ctx.scale(1.3,1.3);ctx.translate(-mid,-78);
    }
    const sky=ctx.createLinearGradient(0,0,0,135);
    sky.addColorStop(0,'#141e40');sky.addColorStop(.58,'#47446c');sky.addColorStop(1,'#b07583');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    for(let i=0;i<w/3;i++){
      const x=(i*83+11)%w,y=6+(i*37)%86;
      this.rect(x,y,1,1,(i+tick)%11===0?'#ffe9b8':'#aaaac9');
      if(i%17===2){this.rect(x-1,y,3,1,'#d7c5ae');this.rect(x,y-1,1,3,'#d7c5ae');}
    }
    this.disc(w-40,33,8,'#e4b98d');this.disc(w-39,32,7,'#ffe9b5');
    this.rect(w-44,34,2,2,'#eacda0');this.rect(w-38,29,3,1,'#eacda0');
    if(m.elapsed>=-700)this.fireworks(w,m.elapsed/1000);
    // Layered rooflines, with a second campanile on the far horizon.
    for(let x=-12,i=0;x<w;x+=17,i++){
      const roof=89+Math.round(9*Math.sin(i*2.7));
      this.rect(x,roof,18,45,'#4c4665');this.rect(x+3,roof-4,9,4,'#4c4665');
      this.rect(x+2,roof+8,2,2,'#ac8190');
    }
    this.rect(mid+54,70,7,30,'#504960');this.rect(mid+56,65,3,5,'#504960');
    this.rect(0,150,w,55,'#62516a');
    for(let y=151;y<h;){
      const depth=Math.floor((y-150)/10),stride=10+depth*4;
      this.rect(0,y,w,1,'#473f56');
      for(let x=-(y%stride);x<w;x+=stride){
        this.rect(x,y+1,1,2+depth,'#4b4055');this.rect(x+2,y+1,Math.floor(stride*.55),1,'#826778');
      }
      y+=4+depth;
    }
    const paints=[['#ab6b63','#db9980','#814f55'],['#c98e69','#f2ba88','#975d57'],['#a77977','#d7a095','#765462'],['#b88660','#e3b483','#8a5c51']];
    for(let side of [-1,1]){
      for(let i=0;i<Math.ceil(w/100)+1;i++){
        const x=side<0?mid-26-(i+1)*51:mid+26+i*51;
        const index=i*2+(side>0?1:0);
        this.house(x,93+(index%3)*5,paints[index%4],m,index);
      }
    }
    this.tower(mid,m);
    for(let side of [-1,1]){
      const end=side<0?0:w,start=mid+side*25;
      for(let x=Math.min(start,end);x<=Math.max(start,end);x++){
        const d=(x-start)/(end-start||1),y=78+Math.round(14*Math.sin(Math.PI*d));
        this.rect(x,y,1,1,'#3b334e');
        if(Math.abs(x-start)%9===4){this.rect(x,y+1,1,2,'#9b795a');this.rect(x-1,y+3,3,2,'#ffc586');this.rect(x,y+3,1,3,'#fff0bb');}
      }
    }
    this.cat(mid-42,m,tick);
    this.lamp(mid-76,164);this.lamp(mid+81,166);
    this.fountain(mid+6,178,tick);
    for(let side of [-1,1]){
      const x=mid+side*64;
      this.rect(x-8,173,16,2,'#ac7869');this.rect(x-9,176,18,2,'#ce9277');
      this.rect(x-7,178,2,3,'#363348');this.rect(x+5,178,2,3,'#363348');
    }
    if(m.beat>=8){
      for(let i=0;i<28;i++){
        const y=43+(i*13+(this.still.matches?0:Math.floor(m.elapsed/80)))%109;
        this.rect((i*71+mid)%w,y,1+i%2,2,['#ffdb85','#eaa08b','#a1d1cb'][i%3]);
      }
    }
    ctx.restore();
  }
  house(x,y,p,m,index){
    const r=(a,b,w,h,c)=>this.rect(x+a,b,w,h,c);
    r(0,y,51,153-y,p[0]);r(1,y+4,3,148-y,p[1]);r(46,y+3,5,150-y,p[2]);
    r(35,y-13,5,9,p[2]);r(34,y-13,7,2,'#493847');
    for(let i=0;i<6;i++)r(3-i,y-8+i,43+i*2,1,i%2?'#965d5c':'#af7163');
    r(-2,y-2,54,3,'#583f4a');r(0,y+1,51,2,p[1]);
    for(let j=0;j<2;j++){
      const wx=7+j*24,lit=m.beat>0&&m.beat>=1+(index*3+j*2)%10;
      r(wx-2,y+10,15,19,p[2]);r(wx,y+9,11,19,'#30354b');
      r(wx+1,y+10,9,16,lit?'#ffce83':'#615562');
      r(wx+4,y+10,2,16,lit?'#b57b5f':'#37364a');r(wx,y+16,11,1,'#474151');
      r(wx-5,y+10,3,15,'#426264');r(wx+12,y+10,3,15,'#426264');
      if(lit){
        const raised=m.beat===12||m.beat%3===0;
        r(wx+3,y+17,5,5,'#473441');r(wx+4,y+18,4,4,'#f1b18a');
        r(wx+2,y+22,7,5,j?'#8f4954':'#437374');
        r(wx+8,y+(raised?20:23),3,2,'#edb08b');r(wx+10,y+(raised?17:20),2,3,'#fff0ac');
      }
      r(wx-4,y+27,18,2,'#4b3b4a');r(wx-4,y+32,18,2,p[1]);
      for(let k=0;k<5;k++)r(wx-3+k*4,y+29,1,3,'#4b3b4a');
    }
    r(0,137,51,2,p[1]);
    for(let j=0;j<3;j++){
      const a=4+j*16;r(a+2,140,10,14,'#5c4854');r(a,143,14,11,'#5c4854');
      r(a+3,143,8,11,j===1?'#38364a':'#dca473');r(a+7,143,1,11,p[2]);
    }
    r(-1,154,52,2,'#a58481');r(-1,156,52,1,'#42394e');
  }
  tower(x,m){
    const r=(a,y,w,h,c)=>this.rect(x+a,y,w,h,c);
    r(-23,66,46,89,'#a7776f');r(-20,67,34,87,'#dcae87');r(-17,68,25,85,'#e2b991');
    r(16,69,3,85,'#b88a77');r(-22,70,3,80,'#f0cba0');
    r(-24,100,48,3,'#926c67');r(-23,103,46,2,'#f0c99c');
    r(-17,106,34,2,'#b88c78');r(-3,114,6,11,'#7c6265');r(-2,115,3,9,'#51495a');
    r(-10,136,20,19,'#926b68');r(-8,133,16,21,'#926b68');r(-7,137,14,18,'#3d3c50');
    r(-5,135,10,20,'#514354');r(0,137,1,18,'#3d3748');
    r(-24,155,48,2,'#ebc39a');r(-26,157,52,2,'#a28278');
    r(-14,45,28,21,'#ac8071');r(-13,45,23,20,'#e8c19a');
    r(-8,49,16,15,'#604c58');r(-6,47,12,16,'#604c58');
    const wobble=m.beat&&!this.still.matches?Math.round(Math.sin(m.elapsed/115)*2):0;
    r(-4+wobble,51,8,9,'#c38d59');r(-6+wobble,58,12,2,'#eabd76');r(-1+wobble,60,2,2,'#ffde8a');
    for(let i=0;i<11;i++)r(-i-2,34+i,2*i+5,1,i%2?'#5c6171':'#727685');
    r(-16,45,32,2,'#594e60');r(0,29,1,6,'#edc78d');r(-2,31,5,1,'#edc78d');
    r(-24,64,48,3,'#805e5c');r(-22,67,44,2,'#f4ce9d');
    this.disc(x,84,14,'#8e655e');this.disc(x,83,13,'#604952');this.disc(x,83,12,'#eabc7e');this.disc(x,83,10,'#ffe5ae');
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;this.rect(x+Math.sin(a)*9,83-Math.cos(a)*9,1,1,'#8a6158');
    }
    const min=m.time.getMinutes()+m.time.getSeconds()/60,hour=m.time.getHours()+min/60;
    for(const [a,len] of [[min*Math.PI/30,8],[hour*Math.PI/6,5]])
      this.line(x,83,x+Math.sin(a)*len,83-Math.cos(a)*len,'#493b4c');
    this.rect(x-1,82,2,2,'#805045');
  }
  cat(x,m,tick){
    const jump=m.beat&& !this.still.matches ? Math.min(1,m.elapsed/700) : m.beat?1:0;
    const y=125+Math.round(jump*28-Math.sin(jump*Math.PI)*12);
    x+=Math.round(jump*9);
    const r=(a,b,w,h,c)=>this.rect(x+a,y+b,w,h,c);
    r(-3,-4,7,4,'#a96346');r(-2,-5,5,5,'#d88b51');
    r(1,-8,5,5,'#eca667');r(1,-9,1,2,'#e1a071');r(5,-9,1,2,'#e1a071');
    r(5,-6,1,1,'#433749');r(1,-2,3,2,'#f6c287');
    r(-5,-3,3,2,'#c1794b');r(-6,-5+(tick%4===0?1:0),2,3,'#d88b51');
  }
  lamp(x,y){
    this.rect(x-3,y-1,7,2,'#303044');this.rect(x,y-20,2,20,'#343448');
    this.rect(x-2,y-26,6,6,'#574657');this.rect(x-1,y-25,4,4,'#ffdb92');
    this.rect(x-3,y-27,8,1,'#343448');this.rect(x-1,y-29,4,2,'#343448');
  }
  fountain(x,y,tick){
    const r=(a,b,w,h,c)=>this.rect(x+a,y+b,w,h,c);
    r(-17,4,37,2,'#423b50');r(-14,6,29,1,'#453e54');
    r(-16,-1,33,5,'#867381');r(-13,3,27,2,'#baa19d');r(-18,0,37,2,'#c6ac9c');
    r(-15,-2,31,3,'#617c8a');r(-11,-3,23,2,'#8ba0a2');r(-10,0,6,1,'#b4bab1');r(7,-1,5,1,'#c8c0aa');
    r(-3,-8,7,9,'#a39496');r(-1,-9,2,8,'#d7bcb0');r(-7,-11,15,2,'#d5bbab');r(-5,-9,11,2,'#968493');
    r(0,-16,1,5,'#bacbd0');r(-1,-16+(tick%2),3,1,'#c4cbd0');
    for(const side of [-1,1]){r(side*6,-9,1,3,'#b4bcc0');r(side*7,-5+(tick%2),1,2,'#abb8c0');}
  }
}
