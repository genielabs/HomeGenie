class Afterglow extends ControllerInstance {
 settings={defaultSize:'dashboard',sizeOptions:[],boundModules:{}};
  ui = {
    "label_3d_pinball_playfield": "3D pinball playfield",
    "label_3d_unavailable": "3D unavailable",
    "afterglow_circuit_pinball_arcade": "Afterglow Circuit pinball arcade",
    "ball": "Ball",
    "ball_save_active_5_seconds": "Ball save active · 5 seconds",
    "ball_save_returning": "Ball save · returning",
    "ball_saved_launch_again": "Ball saved · launch again",
    "chain": "Chain",
    "circuit_jackpot": "Circuit jackpot",
    "danger_let_the_table_settle": "DANGER · let the table settle",
    "drain_ball_lost": "Drain · ball lost",
    "game_over": "GAME OVER",
    "hold_plunger_release_to_launch": "Hold plunger · release to launch",
    "hold_launch": "Hold · Launch",
    "hold_then_release_to_launch": "Hold, then release to launch",
    "insert_lit": "Insert lit",
    "left": "Left",
    "left_flipper": "Left flipper",
    "muted": "Muted",
    "nudge": "Nudge",
    "nudge_tilt_warning": "Nudge · tilt warning",
    "orbit_complete": "Orbit complete",
    "play_again": "Play again ▸",
    "record": "Record",
    "renderer_error": "Renderer error",
    "right": "Right",
    "right_flipper": "Right flipper",
    "score": "Score",
    "scoreboard": "Scoreboard",
    "skill_orbit": "Skill orbit",
    "slingshot": "Slingshot",
    "sound_on": "Sound on",
    "start_game": "Start game ▸",
    "tilt_flippers_locked": "TILT · flippers locked",
    "webgl_context_unavailable": "WebGL context unavailable.",
    "final_score": "Final score · {score}",
    "pop_number": "Pop {n}"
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
  startWidget() {this.f=n=>this.field(n).get();this.off=[];this.gpu=[];this.h=1/240;this.t=0;this.state='title';this.score=0;this.num=0;this.mult=1;this.lastHit=-10;this.power=0;this.kick=0;this.events=new Map();this.muted=false;this.best=0;try{this.best=Number(localStorage.getItem('afterglow.record.v1'))||0}catch(_){}this.f('best').textContent=this.best;this.cv=this.f('screen');this.makeTable();try{this.graphics()}catch(e){console.error('Afterglow renderer',e);this.f('caption').textContent=this.gl?this.ui.renderer_error:this.ui.label_3d_unavailable;this.f('notice').textContent=e.message;this.f('start').hidden=true;return}this.controls();this.newBall();this.state='title';this.message('');this.hud();let prev=0,acc=0;const frame=ms=>{acc+=prev?Math.min(.05,(ms-prev)/1000):0;prev=ms;while(acc>=this.h){this.step();acc-=this.h}this.draw();this.raf=requestAnimationFrame(frame)};this.raf=requestAnimationFrame(frame)}
 makeTable(){this.rails=[];const rail=(x,y,u,v,r=.075,type='rail')=>this.rails.push({x,y,u,v,r,type});const arc=(rx,ry,a,b,n)=>{for(let i=0;i<n;i++){let p=a+(b-a)*i/n,q=a+(b-a)*(i+1)/n;rail(3+rx*Math.cos(p),2.68+ry*Math.sin(p),3+rx*Math.cos(q),2.68+ry*Math.sin(q),.075,'orbit')}};arc(2.92,2.48,Math.PI,2*Math.PI,30);arc(2.28,1.77,Math.PI*1.09,2*Math.PI,21);rail(.08,2.68,.08,7.37);rail(5.92,2.68,5.92,9.78);rail(5.28,2.68,5.28,7.37);rail(5.28,7.37,5.28,9.78);rail(5.28,9.78,5.92,9.78);rail(.08,7.37,1.47,8.58);rail(5.28,7.37,3.89,8.58);rail(.58,6.36,1.61,7.82,.11,'sling');rail(4.78,6.36,3.75,7.82,.11,'sling');this.pops=[[1.68,3.04],[3.83,3.2],[2.68,4.48]].map(([x,y],i)=>({x,y,i,hit:-10}));this.lamps=[[1.08,5.18],[2.68,5.85],[4.27,5.18]].map(([x,y])=>({x,y,on:false}));this.flips=[{x:1.47,y:8.58,s:1,key:'left'},{x:3.89,y:8.58,s:-1,key:'right'}];this.flips.forEach(f=>{f.a=.45;f.omega=0;this.tip(f)})}
 tip(f){f.u=f.x+f.s*1.09*Math.cos(f.a);f.v=f.y+1.09*Math.sin(f.a)}
 newBall(){this.b={x:5.6,y:9.24,vx:0,vy:0};this.state='ready';this.power=0;this.charging=false;this.tilt=false;this.nudges=[];this.skill=true;this.saved=false;this.lastHit=-10;this.mult=1;this.saveUntil=-1;this.message(this.ui.hold_plunger_release_to_launch);this.hud()}
 message(s){this.f('notice').textContent=s}
 hud(){this.f('score').textContent=String(this.score).padStart(6,'0');this.f('ball').textContent=(this.num||'—')+' / 3';this.f('combo').textContent='×'+this.mult;this.f('charge').style.transform='scaleX('+this.power+')'}
 start(){this.audioOn();this.score=0;this.num=1;this.lamps.forEach(l=>l.on=false);this.f('cover').hidden=true;this.newBall();this.f('root').focus({preventScroll:true})}
 audioOn(){if(this.muted)return;try{if(!this.ac)this.ac=new (window.AudioContext||window.webkitAudioContext)();if(this.ac.state==='suspended')this.ac.resume().catch(()=>{})}catch(_){}}
 tone(a,b,d=.12,w='sine',delay=0){if(!this.ac||this.muted||this.ac.state!=='running')return;let c=this.ac,o=c.createOscillator(),g=c.createGain(),t=c.currentTime+delay;o.type=w;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.09,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+d+.01);o.onended=()=>{o.disconnect();g.disconnect()}}
 controls() {
  const root = this.f('root');
  const listen = (element, type, listener, capture = false) => {
   element.addEventListener(type, listener, capture);
   this.off.push(() => element.removeEventListener(type, listener, capture));
  };
  listen(this.f('start'), 'click', () => this.start());
  const mute = this.f('mute');
  listen(mute, 'click', () => {
   this.muted = !this.muted;
   mute.textContent = this.muted ? this.ui.muted : this.ui.sound_on;
   mute.setAttribute('aria-pressed', String(this.muted));
   this.audioOn();
  });
  const keys = {
   ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
   Space: 'launch', ArrowDown: 'launch', KeyX: 'nudge', KeyW: 'nudge'
  };
  for (const control of ['left', 'right', 'launch', 'nudge']) {
   const button = this.f(control);
   listen(button, 'pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    this.input('p' + event.pointerId, control, true);
    if (event.pointerType === 'mouse') {
     button.setPointerCapture(event.pointerId);
     root.focus({preventScroll: true});
    }
   });
   listen(button, 'contextmenu', event => event.preventDefault());
  }
  // Pointer capture can change owners while the finger stays down.
  const releasePointer = event => {
   const id = 'p' + event.pointerId;
   const control = this.events.get(id);
   if (control) this.input(id, control, false, event.type === 'pointercancel');
  };
  listen(window, 'pointerup', releasePointer, true);
  listen(window, 'pointercancel', releasePointer, true);
  listen(root, 'keydown', event => {
   if (!this.f('cover').hidden) return;
   const control = keys[event.code];
   if (!control || (event.target.tagName === 'BUTTON' && event.code === 'Space')) return;
   event.preventDefault();
   if (!event.repeat) this.input(event.code, control, true);
  });
  listen(window, 'keyup', event => {
   const control = keys[event.code];
   if (control) this.input(event.code, control, false);
  });
  const clear = () => {
   for (const [id, control] of [...this.events]) this.input(id, control, false, true);
  };
  listen(window, 'blur', clear);
  listen(document, 'visibilitychange', () => { if (document.hidden) clear(); });
 }

 held(control) {
  for (const active of this.events.values()) {
   if (active === control) return true;
  }
  return false;
 }
 input(id,k,down,cancel=false){let before=this.held(k);if(down){this.events.set(id,k);this.audioOn()}else this.events.delete(id);let active=this.held(k);if(active===before)return;this.f(k).classList.toggle('held',active);if(k==='launch'&&this.state==='ready'){if(active)this.charging=true;else if(this.charging){this.charging=false;if(!cancel){this.b.vy=-(10+13*this.power);this.state='play';this.saveUntil=this.t+5;this.launchPower=this.power;this.message(this.ui.ball_save_active_5_seconds);this.tone(125,680,.18,'triangle')}this.power=0;this.hud()}}if(active&&this.state==='play'){if(k==='nudge'&&!this.tilt){this.nudges=this.nudges.filter(t=>this.t-t<4);this.nudges.push(this.t);this.kick=.1;if(this.nudges.length>=3){this.tilt=true;this.saveUntil=-1;this.message(this.ui.tilt_flippers_locked)}else{this.b.vx+=this.b.x<2.7?2.5:-2.5;this.b.vy-=2.8;this.message(this.nudges.length===2?this.ui.danger_let_the_table_settle:this.ui.nudge_tilt_warning)}}if((k==='left'||k==='right')&&!this.tilt)this.tone(210,45,.052,'triangle')}}
 award(n,msg){if(this.tilt)return;this.mult=this.t-this.lastHit<2?Math.min(5,this.mult+1):1;this.lastHit=this.t;this.score+=n*this.mult;this.message(msg+'  +'+n*this.mult);this.hud();if(this.score>this.best){this.best=this.score;this.f('best').textContent=this.best}}
 contact(x,y,u,v,r,e,speed=0,flip=null){const b=this.b,dx=u-x,dy=v-y,l=dx*dx+dy*dy,k=l?Math.max(0,Math.min(1,((b.x-x)*dx+(b.y-y)*dy)/l)):0,px=x+k*dx,py=y+k*dy,nx=b.x-px,ny=b.y-py,d=Math.hypot(nx,ny),R=r+.142;if(d>=R)return false;const a=d?nx/d:0,c=d?ny/d:-1;b.x+=a*(R-d+.00002);b.y+=c*(R-d+.00002);const sx=flip?-(py-y)*flip.omega*flip.s:0,sy=flip?(px-x)*flip.omega*flip.s:0,dot=(b.vx-sx)*a+(b.vy-sy)*c;if(dot>=0)return false;let j=-(1+e)*dot+speed;b.vx+=a*j;b.vy+=c*j;return true}
 step(){const h=this.h;this.t+=h;this.kick*=.975;this.updateFlippers(h);if(this.state==='lost'&&this.t>=this.next){if(this.num>=3&&!this.restore){this.state='end';this.f('caption').textContent=this.ui.game_over;this.f('start').textContent=this.ui.play_again;this.f('cover').hidden=false;this.message(this.ui.final_score.replace('{score}', this.score))}else{if(!this.restore)this.num++;const saved=this.restore;this.newBall();this.saved=saved;if(saved)this.message(this.ui.ball_saved_launch_again)}return}if(this.state==='ready'){if(this.charging){this.power=Math.min(1,this.power+h*.83);this.f('charge').style.transform='scaleX('+this.power+')'}return}if(this.state!=='play')return;const b=this.b;b.vy+=5.8*h;let speed=Math.hypot(b.vx,b.vy),drag=Math.min(1-h*.055,24/(speed||1));b.vx*=drag;b.vy*=drag;b.x+=b.vx*h;b.y+=b.vy*h;for(const w of this.rails){let sling=w.type==='sling',live=sling&&this.t-(w.hit||-10)>.13;if(this.contact(w.x,w.y,w.u,w.v,w.r,w.type==='orbit'?.97:.68,live?3.4:0)&&live){w.hit=this.t;this.award(70,this.ui.slingshot);this.tone(480,76,.09,'sawtooth')}}for(const p of this.pops){let live=this.t-p.hit>.09;if(this.contact(p.x,p.y,p.x,p.y,.35,.94,live?4.8:0)&&live){p.hit=this.t;this.kick=.045;this.award(150,this.ui.pop_number.replace('{n}', p.i + 1));this.tone(170+p.i*40,42,.15)}}for(const f of this.flips)this.contact(f.x,f.y,f.u,f.v,.115,.72,0,f);if(this.skill&&b.x<1.05&&b.y<3.4){this.skill=false;this.tone(240,1260,.28,'triangle');this.award(this.launchPower>.55&&this.launchPower<.85?1000:250,this.launchPower>.55&&this.launchPower<.85?this.ui.skill_orbit:this.ui.orbit_complete)}for(const l of this.lamps){let near=Math.hypot(b.x-l.x,b.y-l.y)<.31;if(!this.tilt&&near&&!l.inside&&!l.on){l.on=true;this.award(200,this.ui.insert_lit);this.tone(550,880,.14);if(this.lamps.every(p=>p.on)){this.award(1500,this.ui.circuit_jackpot);[523,659,784,1047].forEach((v,i)=>this.tone(v,v*1.02,.24,'triangle',i*.085));this.lamps.forEach(p=>p.on=false)}}l.inside=near}if(this.mult>1&&this.t-this.lastHit>=2){this.mult=1;this.hud()}if(b.x>5.3&&b.y>9.18&&b.vy>0){this.newBall();return}if(b.y>10.4){this.restore=!this.saved&&this.t<this.saveUntil;this.state='lost';this.next=this.t+1.1;this.message(this.restore?this.ui.ball_save_returning:this.ui.drain_ball_lost);this.tone(240,48,.4,'triangle');this.persist()}}
 updateFlippers(dt) {
  const ready = (this.state === 'ready' || this.state === 'play') && !this.tilt;
  for (const flipper of this.flips) {
   const goal = ready && this.held(flipper.key) ? -.59 : .45;
   const change = Math.max(-16 * dt, Math.min(10 * dt, goal - flipper.a));
   flipper.omega = change / dt;
   flipper.a += change;
   this.tip(flipper);
  }
 }

 persist(){try{localStorage.setItem('afterglow.record.v1',String(this.best))}catch(_){}}
 graphics() {
  const g = this.gl = this.cv.getContext('webgl', {alpha: true, antialias: true, powerPreference: 'low-power'});
  if (!g) throw Error(this.ui.webgl_context_unavailable);
  this.pixelBudget = window.matchMedia('(pointer: coarse)').matches ? 480000 : 1700000;
  const shader = (type, source) => {
   const compiled = g.createShader(type);
   g.shaderSource(compiled, source);
   g.compileShader(compiled);
   if (!g.getShaderParameter(compiled, g.COMPILE_STATUS)) {
    const error = g.getShaderInfoLog(compiled);
    g.deleteShader(compiled);
    throw Error((type === g.VERTEX_SHADER ? 'Vertex' : 'Fragment') + ' shader: ' + error);
   }
   return compiled;
  };
  const vertexSource = `
   attribute vec3 P, N;
   uniform vec3 O, S;
   uniform float A, C, T, Pan;
   uniform vec2 F;
   varying vec3 normal, position;
   void main() {
    float c = cos(A), s = sin(A);
    mat2 rotation = mat2(c, s, -s, c);
    vec3 p = P * S;
    p.xy = rotation * p.xy;
    p += O;
    position = p;
    normal = N / S;
    normal.xy = rotation * normal.xy;
    normal = normalize(normal);
    float x = p.x - 3.0, y = p.y - 5.0, z = p.z;
    float depth = 1.0 - 0.021 * y - 0.047 * z;
    gl_Position = vec4((x + C * y) * F.x,
      (-y * 0.91 + z * 0.57 + T * x) * F.y + Pan * depth,
      (-z * 0.102 - y * 0.011) * depth, depth);
   }
  `;
  const fragmentSource = `
   precision mediump float;
   varying vec3 normal, position;
   uniform vec3 K;
   uniform float Material, E, BallOn;
   uniform vec2 Ball;
   uniform sampler2D Art;
   void main() {
    vec3 n = normalize(normal);
    vec3 v = normalize(vec3((3.0 - position.x) * 0.035, 0.46, 1.0));
    vec3 reflected = reflect(-v, n);
    vec3 color = K;
    float polished = step(1.5, Material) * (1.0 - step(2.5, Material));
    float acrylic = step(2.5, Material) * (1.0 - step(3.5, Material));
    float grain = fract(sin(dot(position.xy * 17.0, vec2(12.783, 49.823))) * 3597.123);
    if (Material < 0.5) {
     vec2 uv = (position.xy + vec2(0.25, 0.13)) / vec2(6.5, 10.26);
     color = pow(texture2D(Art, uv).rgb, vec3(2.12));
     vec2 offset = position.xy - Ball;
     float contact = exp(-dot(offset, offset) * 16.8) * BallOn;
     color *= 1.0 - 0.64 * contact;
    }
    if (Material > 3.5) {
     float weave = sin((position.x + position.y) * 48.0) * sin((position.x - position.y) * 43.0);
     color *= 0.92 + 0.075 * weave;
    }
    color *= 0.95 + grain * 0.095;
    vec3 light = normalize(vec3(-0.49, -0.43, 0.86));
    vec3 fill = normalize(vec3(0.54, 0.15, 0.61));
    float d = max(0.0, dot(n, light)), f = max(0.0, dot(n, fill));
    float shine = pow(max(0.0, dot(reflect(-light, n), v)), mix(43.0, 74.0, polished));
    float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.0);
    vec3 reflection = vec3(0.047, 0.078, 0.108) * (0.50 + 0.92 * max(reflected.z, 0.0));
    reflection += vec3(0.22, 0.87, 0.92) * exp(-15.5 * abs(reflected.x + 0.55));
    reflection += vec3(1.48, 0.46, 0.18) * exp(-13.0 * abs(reflected.x - 0.68));
    reflection += vec3(1.28, 1.65, 1.75) * smoothstep(0.68, 0.79, reflected.y) *
     (1.0 - smoothstep(0.42, 0.72, abs(reflected.x)));
    vec3 composed = color * (vec3(0.29) + d * vec3(0.91, 0.89, 0.79) + f * vec3(0.15, 0.30, 0.41));
    composed += reflection * (0.036 + polished * 0.79 + fresnel * (0.16 + acrylic * 0.30));
    composed += vec3(0.85, 0.92, 0.93) * shine * (0.27 + polished * 0.57 + acrylic * 0.30);
    composed += color * E * (0.72 + 0.28 * max(n.z, 0.0));
    composed = clamp(composed * (2.51 * composed + 0.03) / (composed * (2.43 * composed + 0.59) + 0.14), 0.0, 1.0);
    gl_FragColor = vec4(pow(composed, vec3(0.4545)), 1.0);
   }
  `;
  const program = this.prog = g.createProgram();
  let vertex, fragment;
  try {
   vertex = shader(g.VERTEX_SHADER, vertexSource);
   fragment = shader(g.FRAGMENT_SHADER, fragmentSource);
   g.attachShader(program, vertex);
   g.attachShader(program, fragment);
   g.linkProgram(program);
  } finally {
   if (vertex) g.deleteShader(vertex);
   if (fragment) g.deleteShader(fragment);
  }
  if (!g.getProgramParameter(program, g.LINK_STATUS)) throw Error('Program link: ' + g.getProgramInfoLog(program));
  g.useProgram(program);
  this.loc = Object.fromEntries(['O','S','A','C','T','Pan','F','K','Material','E','Ball','BallOn','Art']
   .map(name => [name, g.getUniformLocation(program, name)]));
  this.attr = ['P','N'].map(name => g.getAttribLocation(program, name));
  this.attr.forEach(index => g.enableVertexAttribArray(index));
  g.enable(g.DEPTH_TEST);
  g.clearColor(0, 0, 0, 0);
  g.uniform1i(this.loc.Art, 0);
  this.art = this.boardTexture();
  this.palette = {
   board: [0.012, 0.021, 0.035], body: [0.030, 0.044, 0.070], rubber: [0.020, 0.024, 0.033],
   steel: [0.085, 0.107, 0.129], chrome: [0.20, 0.27, 0.32], teal: [0.025, 0.49, 0.45],
   amber: [0.87, 0.37, 0.073], magenta: [0.65, 0.073, 0.22], bone: [0.60, 0.53, 0.39],
   frost: [0.41, 0.68, 0.70]
  };

  const shape = build => {
   const values = [];
   build((p, n) => values.push(...p, ...n));
   return this.meshBuffer(values);
  };
  const corners = [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]];
  this.box = shape(add => {
   for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
     for (const [u, v] of corners) {
      const p = [0,0,0], n = [0,0,0];
      p[axis] = n[axis] = sign;
      p[(axis + 1) % 3] = 2 * u - 1;
      p[(axis + 2) % 3] = 2 * v - 1;
      add(p, n);
     }
    }
   }
  });
  this.sphere = shape(add => {
   for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 20; col++) {
     for (const [u, v] of corners) {
      const a = (col + u) * Math.PI / 10, b = (row + v) * Math.PI / 12;
      const p = [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b)];
      add(p, p);
     }
    }
   }
  });
  this.disc = shape(add => {
   for (let col = 0; col < 28; col++) {
    const a = col * Math.PI / 14, b = (col + 1) * Math.PI / 14;
    const p = [Math.cos(a), Math.sin(a)], q = [Math.cos(b), Math.sin(b)];
    for (const [xy, z] of [[p,-1],[q,-1],[q,1],[p,-1],[q,1],[p,1]]) add([...xy, z], [...xy, 0]);
    for (const xy of [[0,0],p,q]) add([...xy, 1], [0,0,1]);
   }
  });
  this.ring = shape(add => {
   for (let major = 0; major < 24; major++) {
    for (let minor = 0; minor < 6; minor++) {
     for (const [u, v] of corners) {
      const a = (major + u) * Math.PI / 12, b = (minor + v) * Math.PI / 3;
      const p = Math.cos(a), q = Math.sin(a), r = Math.cos(b), s = Math.sin(b);
      add([(1 + 0.11 * r) * p, (1 + 0.11 * r) * q, 0.11 * s], [p * r, q * r, s]);
     }
    }
   }
  });
  this.bakeCabinet();
 }

 boardTexture() {
  const g = this.gl, art = document.createElement('canvas');
  art.width = 512;
  art.height = 1024;
  const ctx = art.getContext('2d');
  ctx.setTransform(512 / 6.5, 0, 0, 1024 / 10.26, 512 * .25 / 6.5, 1024 * .13 / 10.26);
  const paint = ctx.createLinearGradient(-.2, 0, 6.2, 10);
  paint.addColorStop(0, '#153244');
  paint.addColorStop(.47, '#101925');
  paint.addColorStop(1, '#1b3042');
  ctx.fillStyle = paint;
  ctx.fillRect(-.25, -.13, 6.5, 10.26);
  let seed = 41;
  const random = () => {
   seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
   return seed / 4294967296;
  };
  for (let i = 0; i < 4300; i++) {
   ctx.fillStyle = i % 4 ? '#b5ebd511' : '#eef3d41c';
   const x = random() * 6.45 - .22, y = random() * 10.18 - .09;
   ctx.fillRect(x, y, .012 + random() * .025, .009 + random() * .021);
  }
  ctx.strokeStyle = '#6dadb128';
  ctx.lineWidth = .012;
  for (let x = .17; x < 6.1; x += .25) {
   ctx.beginPath(); ctx.moveTo(x, .12); ctx.lineTo(x, 10); ctx.stroke();
  }
  for (let y = .11; y < 10; y += .25) {
   ctx.beginPath(); ctx.moveTo(.10, y); ctx.lineTo(6.05, y); ctx.stroke();
  }

  const orbit = ctx.createLinearGradient(.62, 1.42, 4.9, 6.45);
  orbit.addColorStop(0, '#8ef0d9');
  orbit.addColorStop(.51, '#55adaf');
  orbit.addColorStop(1, '#7b9aa3');
  ctx.lineWidth = .037;
  ctx.strokeStyle = orbit;
  for (const [rx, ry, tilt, arc] of [[1.89,2.38,-.24,2.31],[1.68,2.15,.42,4.14],[1.95,1.34,.42,1.24]]) {
   ctx.beginPath();
   ctx.ellipse(2.67, 3.76, rx, ry, tilt, arc, arc + Math.PI * 1.68);
   ctx.stroke();
  }
  ctx.fillStyle = '#87d7ca6b';
  for (let index = 0; index < 36; index++) {
   const angle = index * Math.PI / 18;
   const x = 2.67 + 2.10 * Math.cos(angle), y = 3.76 + 2.44 * Math.sin(angle);
   ctx.fillRect(x - .025, y - .025, .05, .05);
  }
  const sun = ctx.createLinearGradient(2.7, 2.25, 2.7, 4.84);
  sun.addColorStop(0, '#f4bc72');
  sun.addColorStop(.47, '#d58a81');
  sun.addColorStop(1, '#934d68');
  ctx.save();
  ctx.beginPath();
  ctx.arc(2.67, 3.47, 1.28, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = sun;
  for (let i = 0; i < 27; i++) {
   ctx.fillRect(1.35, 2.18 + i * .099, 2.64, .040 + Math.abs(12 - i) * .0035);
  }
  ctx.restore();

  const path = (points, color, width, dashed = false) => {
   ctx.strokeStyle = color;
   ctx.lineWidth = width;
   ctx.setLineDash(dashed ? [.12, .09] : []);
   ctx.beginPath();
   for (const [i, [x, y]] of points.entries()) {
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
   }
   ctx.stroke();
   ctx.setLineDash([]);
  };
  path([[.64,4.68],[.64,5.64],[1.82,6.92],[2.67,7.36],[3.57,6.92],[4.74,5.64],[4.74,4.68]], '#597f9f', .052);
  path([[.73,5.55],[1.92,6.82],[2.67,7.18],[3.47,6.82],[4.65,5.55]], '#ba668e70', .035, true);
  path([[5.60,2.97],[5.60,9.33]], '#75d9cf78', .049, true);
  path([[.43,7.31],[1.46,8.48],[2.72,8.98],[3.91,8.48],[4.95,7.31]], '#dca46f99', .043);
  for (let index = 0; index < 4; index++) {
   const y = 6.21 + index * .29;
   path([[2.26,y + .12],[2.68,y - .11],[3.10,y + .12]], index % 2 ? '#f6bc77bb' : '#65c9c389', .041);
  }
  ctx.fillStyle = '#253341';
  ctx.fillRect(1.80, 8.86, 1.76, 1.17);
  ctx.save();
  ctx.beginPath();
  ctx.rect(1.81, 8.89, 1.74, 1.04);
  ctx.clip();
  for (let i = -4; i < 12; i++) {
   path([[1.88 + i * .21, 8.85],[1.14 + i * .21, 10.05]], '#a07b5a40', .064);
  }
  ctx.restore();
  path([[.22,2.75],[.22,7.28],[1.48,8.69]], '#f0d7a47e', .029);
  path([[5.69,2.78],[5.69,9.54]], '#f0d7a47e', .028);
  const texture = g.createTexture();
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, texture);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, art);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.generateMipmap(g.TEXTURE_2D);
  return texture;
 }

 meshBuffer(values) {
  const g = this.gl, buffer = g.createBuffer();
  const vertices = new Float32Array(values);
  this.gpu.push(buffer);
  g.bindBuffer(g.ARRAY_BUFFER, buffer);
  g.bufferData(g.ARRAY_BUFFER, vertices, g.STATIC_DRAW);
  return {buffer, vertices, count: vertices.length / 6};
 }

 obj(mesh, x, y, z, sx, sy, sz, color, material = 1, emit = 0, angle = 0) {
  if (this.cabinetParts) {
   const key = color + ':' + material + ':' + emit;
   if (!this.cabinetParts.has(key)) this.cabinetParts.set(key, {color, material, emit, vertices: []});
   const target = this.cabinetParts.get(key).vertices, c = Math.cos(angle), s = Math.sin(angle), src = mesh.vertices;
   for (let i = 0; i < src.length; i += 6) {
    const px = src[i] * sx, py = src[i + 1] * sy, nx = src[i + 3] / sx, ny = src[i + 4] / sy;
    target.push(x + px * c - py * s, y + px * s + py * c, z + src[i + 2] * sz,
     nx * c - ny * s, nx * s + ny * c, src[i + 5] / sz);
   }
   return;
  }
  const g = this.gl, loc = this.loc;
  if (this.mesh !== mesh) {
   this.mesh = mesh;
   g.bindBuffer(g.ARRAY_BUFFER, mesh.buffer);
   this.attr.forEach((attribute, index) => g.vertexAttribPointer(attribute, 3, g.FLOAT, false, 24, 12 * index));
  }
  g.uniform3f(loc.O, x, y, z);
  g.uniform3f(loc.S, sx, sy, sz);
  g.uniform1f(loc.A, angle);
  g.uniform3fv(loc.K, this.palette[color]);
  g.uniform1f(loc.Material, material);
  g.uniform1f(loc.E, emit);
  g.drawArrays(g.TRIANGLES, 0, mesh.count);
 }

 beam(x, y, u, v, r, z, height, color, material = 1, emit = 0) {
  this.obj(this.box, (x + u) / 2, (y + v) / 2, z, Math.hypot(u - x, v - y) / 2 + .012,
   r, height, color, material, emit, Math.atan2(v - y, u - x));
 }

 bakeCabinet() {
  this.cabinetParts = new Map();
  this.obj(this.box, 3, 5.02, -.35, 3.20, 5.15, .31, 'body', 4);
  this.obj(this.box, 3, 5, -.045, 3.16, 5.02, .045, 'board', 0);
  for (const x of [-.22, 6.22]) {
   this.beam(x, .04, x, 10.02, .19, -.03, .31, 'body', 4);
   this.beam(x, .04, x, 10.02, .15, .25, .085, 'steel', 2);
   this.beam(x, .25, x, 9.94, .035, .343, .026, 'teal', 3, 0.55);
   for (const y of [.44,1.39,3.55,5.17,6.79,8.42,9.76]) {
    this.obj(this.disc, x, y, .33, .064, .064, .015, 'chrome', 2);
    this.obj(this.box, x, y, .348, .035, .011, .005, 'rubber', 1, 0, -.26);
   }
  }
  for (const y of [-.04, 10.05]) {
   this.beam(-.22, y, 6.22, y, .16, .01, .28, 'body', 4);
   this.beam(-.18, y, 6.18, y, .10, .25, .073, 'steel', 2);
   this.beam(.20, y, 5.80, y, .024, .334, .013, 'amber', 3, 0.40);
   for (const x of [-.22, 6.22]) {
    this.obj(this.disc, x, y, .22, .21, .21, .14, 'body', 4);
    this.obj(this.disc, x, y, .36, .12, .12, .02, 'chrome', 2);
   }
  }
  this.beam(.35, 9.82, 4.83, 9.82, .15, .014, .016, 'rubber');
  for (let index = 0; index < 15; index++) {
   this.obj(this.box, .65 + .275 * index, 9.83, .036, .075, .029, .013, 'chrome', 2);
  }
  for (const rail of this.rails) {
   const {x,y,u,v,r,type} = rail;
   if (type === 'sling') continue;
   this.beam(x,y,u,v,r + .033,.066,.059,'body',4);
   this.beam(x,y,u,v,r,.136,.092,'steel',2);
   this.beam(x,y,u,v,r * .34,.235,.009,type === 'orbit' ? 'teal' : 'bone',3,type === 'orbit' ? .86 : .43);
   if (type === 'rail') {
    this.obj(this.disc,x,y,.095,r + .046,r + .046,.055,'steel',2);
    this.obj(this.disc,x,y,.222,r * .61,r * .61,.025,'frost',2);
   }
  }
  for (const {x,y,u,v,r,type} of this.rails) {
   if (type !== 'sling') continue;
   this.beam(x,y,u,v,r + .048,.073,.072,'rubber');
   for (const [a,b] of [[x,y],[u,v]]) this.obj(this.disc,a,b,.101,r + .055,r + .055,.10,'steel',2);
  }
  for (const {x,y} of this.lamps) {
   this.obj(this.box,x,y,.017,.24,.24,.019,'rubber',1,0,.785);
   this.obj(this.box,x,y,.039,.191,.191,.012,'chrome',2,0,.785);
  }
  for (const {x,y} of this.pops) {
   this.obj(this.disc,x,y,.044,.46,.46,.052,'rubber',1);
   this.obj(this.disc,x,y,.097,.424,.424,.045,'steel',2);
   this.obj(this.ring,x,y,.145,.403,.403,.18,'chrome',2);
   for (const angle of [0, Math.PI / 3 * 2, Math.PI / 3 * 4]) {
    this.obj(this.disc,x + .33 * Math.cos(angle),y + .33 * Math.sin(angle),.155,.040,.040,.022,'teal',3,.88);
   }
  }
  for (const {x,y} of this.flips) {
   this.obj(this.disc,x,y,.065,.172,.172,.050,'rubber',1);
   this.obj(this.disc,x,y,.119,.130,.130,.041,'chrome',2);
  }
  this.beam(5.6,9.55,5.6,9.94,.137,.067,.039,'steel',2);
  this.cabinet = [...this.cabinetParts.values()].map(({color, material, emit, vertices}) => ({
   color, material, emit, mesh: this.meshBuffer(vertices)
  }));
  this.cabinetParts = null;
 }

 draw() {
  const g = this.gl, cv = this.cv;
  const width = Math.max(1, cv.clientWidth), height = Math.max(1, cv.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.62, Math.sqrt(this.pixelBudget / (width * height)));
  const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
  if (cv.width !== w || cv.height !== h) {
   cv.width = w;
   cv.height = h;
  }
  g.viewport(0, 0, w, h);
  g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
  const compact = width <= height * (4 / 3) || width <= 560 && height <= 450;
  const top = compact ? 112 : 8, bottom = compact ? 92 : 9;
  const scale = Math.min(w / 7.63, Math.max(height * .52, height - top - bottom) * dpr / 10.95);
  const {t, state} = this, ballVisible = state !== 'lost' && state !== 'end';
  g.uniform2f(this.loc.F, 2 * scale / w, 2 * scale / h);
  g.uniform1f(this.loc.Pan, (bottom - top) / height);
  g.uniform1f(this.loc.C, this.kick * Math.sin(t * 67));
  g.uniform1f(this.loc.T, this.kick * Math.cos(t * 51));
  g.uniform2f(this.loc.Ball, this.b.x + .05, this.b.y + .05);
  g.uniform1f(this.loc.BallOn, Number(ballVisible));
  for (const {mesh, color, material, emit} of this.cabinet) this.obj(mesh, 0,0,0,1,1,1, color, material, emit);
  for (const rail of this.rails) {
   const {x,y,u,v,r,type} = rail;
   if (type !== 'sling') continue;
   const age = t - (rail.hit ?? -10);
   this.beam(x,y,u,v,r,.139,.093,'magenta',3,.62 + Math.max(0, 1 - age * 5) * 2.7);
   this.beam(x,y,u,v,r*.33,.235,.013,'frost',2);
  }
  for (const l of this.lamps) {
   this.obj(this.box,l.x,l.y,.061,.153,.153,.014,l.on ? 'amber' : 'teal',3,
    l.on ? 2.1 : .16 + .14 * Math.sin(t * 4 + l.x),.785);
  }
  for (const p of this.pops) {
   const age = Math.max(0,t-p.hit), a = Math.exp(-13 * age) * Math.sin(29 * age), r = .35 + .032 * a;
   this.obj(this.disc,p.x,p.y,.183,.24,.24,.10,'chrome',2);
   this.obj(this.disc,p.x,p.y,.29-.057*a,r,r,.068,'magenta',3,.62 + Math.max(0, 1 - age * 5) * 2.1);
   this.obj(this.ring,p.x,p.y,.358-.062*a,r*.94,r*.94,.22,'amber',3,.31 + Math.max(0,a) * 1.6);
   this.obj(this.sphere,p.x,p.y,.366-.062*a,r*.77,r*.77,.092,'steel',2);
   this.obj(this.disc,p.x,p.y,.462-.062*a,.134,.134,.016,'frost',3,.53 + Math.max(0,a)*3);
  }
  for (const f of this.flips) {
   this.beam(f.x,f.y,f.u,f.v,.115,.15,.092,'magenta',3,.27);
   for (const [x,y] of [[f.x,f.y],[f.u,f.v]]) this.obj(this.disc,x,y,.15,.115,.115,.094,'magenta',3,.27);
   this.beam(f.x,f.y,f.u,f.v,.050,.247,.009,'frost',2);
   this.obj(this.disc,f.x,f.y,.259,.069,.069,.016,'steel',2);
  }
  const yy = 9.48 + this.power * .21;
  this.obj(this.box,5.6,yy,.13,.20,.080,.116,'amber',2);
  for (let i = 0; i < 5; i++) {
   this.obj(this.box,5.6,yy+(9.85-yy)*i/5,.10,.079,.014,.057,'chrome',2);
  }
  for (let i = 0; i < 8; i++) {
   const y = 3.1 + i * .69, ready = state === 'title' || state === 'ready';
   const power = this.power > (7 - i) / 8;
   this.obj(this.box,5.57,y,.020,.069,.032,.009,power ? 'amber' : 'teal',3,
    power ? 1.6 : ready ? .32 + .31 * Math.sin(t * 5 + y) : .15);
  }
  if (ballVisible) this.obj(this.sphere,this.b.x,this.b.y,.161,.142,.142,.142,'chrome',2);
 }
 onDispose(){
    this.localeDisposed = true;
    if (!this.widgetStarted) return;
cancelAnimationFrame(this.raf);(this.off||[]).forEach(fn=>fn());if(this.num)this.persist();if(this.ac)this.ac.close().catch(()=>{});if(this.gl){if(this.art)this.gl.deleteTexture(this.art);this.gpu.forEach(b=>this.gl.deleteBuffer(b));if(this.prog)this.gl.deleteProgram(this.prog)}}
}
