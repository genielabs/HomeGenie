class ToggleWidget extends ControllerInstance {
  settings={defaultSize:'',sizeOptions:[],boundModules:{switch:{label: 'Light or switch', labelKey: 'light_or_switch', typeFilter:'Light,Dimmer,Color,Switch'}}};
  ui = {
    "light_or_switch": "Light or switch",
    "local_switch": "Local switch",
    "off": "OFF",
    "on": "ON",
    "toggle_switch": "Toggle switch",
    "unknown_state": "Unknown state"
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
    const module=this.getBoundModule?.('switch') || this.boundModule;
    const button=this.field('toggle_btn').get(),label=this.field('status_text').get();
    const title = this.field('module_name').get();
    const locale = document.documentElement.lang || navigator.language;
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
      const name = module?.name || module?.address || this.ui.local_switch;
      const status = value === null ? this.ui.unknown_state : value ? this.ui.on : this.ui.off;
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
  onDispose(){
    this.localeDisposed = true;
    if (!this.widgetStarted) return;
this.closed=true;clearTimeout(this.timeout);this.subscription?.unsubscribe();this.request?.unsubscribe();}
}
