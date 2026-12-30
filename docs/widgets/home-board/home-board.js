class HomeBoard extends ControllerInstance {
  settings = {defaultSize:'medium', sizeOptions:['medium','large']};
  key = 'homeBoard.v1';
  page = 'card';
  labels = {title:'Home board', demo:'Demo', add:'Add', list:'Reminders', back:'Back', note:'Reminder', due:'Due date',
    interval:'Repeat after (days)', done:'Mark done', save:'Save', cancel:'Cancel', remove:'Delete', confirm:'Confirm deletion',
    pin:'Pin as next reminder', unpin:'Unpin', empty:'Your board is clear', today:'Today', late:'Overdue', every:'Every {n} days',
    completed:'Reminder completed', sample:'Clean the dehumidifier filter', daily:'Every day',
    prev:'Previous reminder', next:'Next reminder'};
  el(name) {return this.field(name).get();}
  day(date = new Date()) {
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  }
  after(day, days) {
    const date = new Date(day+'T12:00:00');
    date.setDate(date.getDate()+days);
    return this.day(date);
  }
  ordered() {
    return this.data.notes.slice().sort((a,b)=>a.due.localeCompare(b.due)||a.id.localeCompare(b.id));
  }
  cards(today=this.day()) {
    return this.ordered().filter(n=>n.id===this.data.pin || n.id===this.browsedId || !n.days || !n.lastDone || n.due<=today);
  }
  current(cards=this.cards()) {
    return cards.find(n=>n.id===this.browsedId) || cards.find(n=>n.id===this.data.pin) || cards[0];
  }
  persist() {
    const stored=JSON.stringify(this.data);
    if(this.editorKey) localStorage.setItem(this.editorKey,stored);
    else this.options.setWidgetPreference?.(this.key,stored);
  }
  onCreate() {
    this.options=this.context.options();
    // The editor previews the definition, outside any saved dashboard instance.
    if(location.pathname.includes('/widgets-edit/')) this.editorKey=this.key+':editor:'+location.pathname;
    const stored=this.editorKey ? localStorage.getItem(this.editorKey) : this.options.configuration?.widgetPreferences?.[this.key];
    this.data=stored ? JSON.parse(stored) : {notes:[],pin:null};
    this.demo=!this.editorKey && typeof this.options.setWidgetPreference!=='function';
    if(this.demo && !stored) this.data.notes.push({id:'demo',sample:true,due:this.day(),days:30});
    this.events = e=>{
      const b=e.target.closest('button[data-act]');
      if(b) this.action(b.dataset.act,b.dataset.id);
    };
    this.submit=e=>{e.preventDefault();this.saveForm();};
    this.el('board').addEventListener('click',this.events);
    this.el('editor').addEventListener('submit',this.submit);
    this.tick=()=>{
      const today=this.day();
      if(this.lastDay!==today) this.render();
    };
    this.timer=setInterval(this.tick,60000);
    document.addEventListener('visibilitychange',this.tick);
    this.render();
    this.translations=Object.entries(this.labels).map(([key,fallback])=>
      this.translate(key,{scope:'widget',fallback}).subscribe(value=>{
        if(value && value!==key && value!==this.labels[key]) {this.labels[key]=value;this.render();}
      }));
  }
  titleOf(note) {return note.sample ? this.labels.sample : note.text;}
  formatted(day) {
    const date=new Date(day+'T12:00:00');
    return date.toLocaleDateString(undefined,{day:'numeric',month:'short',...(date.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})});
  }
  dueText(day,today) {
    if(day===today) return this.labels.today;
    return (day<today ? this.labels.late+' · ' : '')+this.formatted(day);
  }
  render() {
    const l=this.labels, today=this.lastDay=this.day(), cards=this.cards(today), current=this.current(cards);
    const root=this.el('board');
    for(const node of root.querySelectorAll('[data-label]')) node.textContent=l[node.dataset.label];
    this.el('demo').hidden=!this.demo;
    this.el('sheet').hidden=this.page!=='card';
    this.el('list').hidden=this.page!=='list';
    this.el('editor').hidden=this.page!=='edit';
    this.el('bar').hidden=this.page==='edit';
    this.el('listButton').textContent=this.page==='list'?l.back:l.list+' · '+this.data.notes.length;
    this.el('arrows').hidden=this.page!=='card' || cards.length<2;
    const position=this.el('position');
    position.hidden=this.page!=='card' || !current;
    position.textContent=position.hidden?'':(cards.indexOf(current)+1)+'/'+cards.length;
    for(const key of ['prev','next']){
      const arrow=this.el(key);
      arrow.title=l[key];arrow.setAttribute('aria-label',l[key]);
    }
    this.el('done').hidden=this.el('pin').hidden=!current;
    this.el('text').textContent=current?this.titleOf(current):l.empty;
    this.el('date').textContent=current?this.dueText(current.due,today):'';
    this.el('date').classList.toggle('late',!!current && current.due<today);
    this.el('repeat').textContent=current?.days===1?l.daily:current?.days?l.every.replace('{n}',current.days):'';
    const pinned=!!current && this.data.pin===current.id;
    this.el('pin').setAttribute('aria-pressed',String(pinned));
    this.el('pin').setAttribute('aria-label',pinned?l.unpin:l.pin);
    this.el('pin').title=pinned?l.unpin:l.pin;
    if(this.page==='list') this.renderList(today);
    if(this.page==='edit') this.el('remove').textContent=this.confirmDelete?l.confirm:l.remove;
  }
  renderList(today) {
    const list=this.el('list');list.replaceChildren();
    if(!this.data.notes.length) {list.textContent=this.labels.empty;return;}
    for(const note of this.ordered()) {
      const row=document.createElement('div');row.className='list-row';
      const star=document.createElement('button');star.type='button';star.className='pick';
      star.dataset.act='pin';star.dataset.id=note.id;
      const pinned=this.data.pin===note.id;
      star.textContent=pinned?'★':'☆';star.setAttribute('aria-pressed',String(pinned));
      star.setAttribute('aria-label',(pinned?this.labels.unpin:this.labels.pin)+' · '+this.titleOf(note));
      const edit=document.createElement('button');edit.type='button';edit.className='edit';
      edit.dataset.act='edit';edit.dataset.id=note.id;edit.textContent=this.titleOf(note);
      const date=document.createElement('small');date.textContent=this.dueText(note.due,today);
      edit.append(date);row.append(star,edit);list.append(row);
    }
  }
  edit(note) {
    this.returnTo=this.page;this.page='edit';this.editId=note?.id;this.confirmDelete=false;
    this.el('note').value=note?this.titleOf(note):'';
    this.el('due').value=note?.due||this.day();
    this.el('interval').value=note?.days||'';
    this.el('remove').hidden=!note;this.render();this.el('note').focus();
  }
  saveForm() {
    const input=this.el('note'),text=input.value.trim();
    if(!text){input.value='';input.reportValidity();return;}
    if(!this.el('editor').reportValidity())return;
    const due=this.el('due').value,days=this.el('interval').valueAsNumber||0;
    let note=this.data.notes.find(n=>n.id===this.editId);
    if(!note){note={id:crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)};this.data.notes.push(note);}
    Object.assign(note,{text,due,days});delete note.sample;
    this.persist();this.page=this.returnTo;this.render();
  }
  action(act,id) {
    const cards=this.cards();
    const note=id?this.data.notes.find(n=>n.id===id):this.current(cards);
    if(act==='prev' || act==='next'){
      if(this.page!=='card' || cards.length<2)return;
      const step=act==='next'?1:-1;
      this.browsedId=cards[(cards.indexOf(note)+step+cards.length)%cards.length].id;
      this.render();return;
    }
    if(act==='add')return this.edit(null);
    if(act==='edit' && note)return this.edit(note);
    if(act==='list')this.page=this.page==='list'?'card':'list';
    if(act==='back')this.page=this.returnTo;
    if(act==='pin' && note){
      this.browsedId=note.id;
      this.data.pin=this.data.pin===note.id?null:note.id;this.persist();this.page='card';
    }
    if(act==='done' && note){
      this.browsedId=null;
      const today=this.day();
      if(note.days){note.lastDone=today;note.due=this.after(today,note.days);}
      else this.data.notes=this.data.notes.filter(n=>n.id!==note.id);
      if(this.data.pin===note.id)this.data.pin=null;
      this.persist();this.el('notice').textContent=this.labels.completed;
      const sheet=this.el('sheet');sheet.classList.remove('arrive');void sheet.offsetWidth;sheet.classList.add('arrive');
    }
    if(act==='delete'){
      if(!this.confirmDelete){this.confirmDelete=true;this.render();return;}
      this.data.notes=this.data.notes.filter(n=>n.id!==this.editId);
      if(this.data.pin===this.editId)this.data.pin=null;
      this.persist();this.page=this.returnTo;
    }
    this.render();
  }
  onDispose() {
    clearInterval(this.timer);document.removeEventListener('visibilitychange',this.tick);
    this.el('board').removeEventListener('click',this.events);this.el('editor').removeEventListener('submit',this.submit);
    this.translations?.forEach(sub=>sub?.unsubscribe?.());
  }
}
