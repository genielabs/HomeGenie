class ToggleWidget extends ControllerInstance {
  settings={defaultSize:'',sizeOptions:[],boundModules:{switch:{label:'Light or switch',typeFilter:'Light,Dimmer,Color,Switch'}}};
  onCreate(){
    const module=this.getBoundModule?.('switch') || this.boundModule;
    const button=this.field('toggle_btn').get(),label=this.field('status_text').get();
    const title = this.field('module_name').get();
    const locale = document.documentElement.lang || navigator.language;
    const it = locale.toLowerCase().startsWith('it');
    const wattsFormat = new Intl.NumberFormat(locale, {maximumFractionDigits: 1});
    let local=false;
    const reading = key => {
      const raw = module.field(key)?.value;
      if (raw == null || String(raw).trim() === '') return null;
      const value = Number(String(raw).replace(',', '.'));
      return Number.isFinite(value) ? value : null;
    };
    const state=()=>{
      if(!module)return local;
      if(module.isOnline===false)return null;
      const level = reading('Status.Level');
      return level === null ? null : level > 0;
    };
    let pending=null;
    const paint=()=>{
      const value=state();
      button.classList.toggle('active',value===true);
      button.dataset.unknown=String(value===null);
      button.setAttribute('aria-checked',String(value===true));
      button.disabled=value===null || pending!==null;
      const name = module?.name || module?.address || (it ? 'Interruttore locale' : 'Local switch');
      const status = value === null ? (it ? 'Stato sconosciuto' : 'Unknown state') : value ? 'ON' : 'OFF';
      const watts = module && module.isOnline !== false ? reading('Meter.Watts') : null;
      title.textContent = name;
      title.title = name;
      label.textContent = watts === null ? status : status + ' · ' + wattsFormat.format(watts) + ' W';
      button.setAttribute('aria-label', value === null ? name + ' · ' + status : name);
    };
    const finish=operation=>{
      if(this.closed || pending!==operation)return;
      clearTimeout(this.timeout);pending=null;paint();
    };
    const refresh=()=>{
      if(this.closed)return;
      if(pending && state()===pending.target)finish(pending);
      else paint();
    };
    paint();if(module)this.subscription=this.subscribe(module,refresh);
    button.onclick=()=>{
      if(!module){local=!local;paint();return;}
      const value=state();
      if(pending || value===null)return;
      const operation={target:!value};
      pending=operation;paint();
      const failed=()=>finish(operation);
      this.timeout=setTimeout(failed,8000);
      try{this.request=module.control(operation.target?'Control.On':'Control.Off').subscribe({
        next:r=>{if(r?.code>=400)failed();else refresh();},error:failed
      });}catch{failed();}
    };
  }
  onDispose(){this.closed=true;clearTimeout(this.timeout);this.subscription?.unsubscribe();this.request?.unsubscribe();}
}
