class WeatherStation extends ControllerInstance {
  settings={defaultSize:'',sizeOptions:[],boundModules:{weather:{label: 'Weather station', labelKey: 'weather_station', fieldFilter:'Conditions.IconType,Conditions.DisplayLocation,Sensor.Temperature'}}};
  ui = {
    "humidity": "HUMIDITY",
    "no_station": "No station",
    "pressure": "PRESSURE",
    "rain": "RAIN",
    "update_time_unknown": "Update time unknown",
    "updated_just_now": "Updated just now",
    "weather_station": "WEATHER STATION",
    "wind_speed": "WIND SPEED",
    "weather_station_caption": "Weather station",
    "minutes_ago": "Updated {n} min ago",
    "hours_ago": "Updated {n} h ago",
    "days_ago": "Updated {n} d ago"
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
    const module=this.getBoundModule?.('weather') || this.boundModule;
    const display=(key,value)=>{this.field(key).get().textContent=value ?? '—';};
    const read=k=>module?.field(k)?.value;
    const decimal=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
    const metric=(key,unit)=>{
      const value=String(read(key) ?? '').trim();
      const number=Number(value.replace(',','.'));
      return value && Number.isFinite(number) ? decimal.format(number)+' '+unit : '—';
    };
    let observedAt = 0;
    const stamp = value => {
      if (!value) return 0;
      const n = Number(value);
      const time = Number.isFinite(n) ? (n < 1e11 ? n * 1000 : n) : Date.parse(value);
      return time > 0 ? time : 0;
    };
    const freshness=()=>{
      if(!module)return this.ui.no_station;
      if(!observedAt)return this.ui.update_time_unknown;
      const mins=Math.floor(Math.max(0,Date.now()-observedAt)/60000);
      if(!mins)return this.ui.updated_just_now;
      const amount=mins<60?mins:mins<1440?Math.floor(mins/60):Math.floor(mins/1440);
      const format = mins < 60 ? this.ui.minutes_ago : mins < 1440 ? this.ui.hours_ago : this.ui.days_ago;
      return format.replace('{n}', amount);
    };
    const paint=()=>{
      observedAt=stamp(read('Conditions.Timestamp')) || Math.max(...[
        'Sensor.Temperature','Sensor.Humidity','Conditions.Description','Conditions.IconType'
      ].map(key=>stamp(module?.field(key)?.timestamp)));
      const temp=read('Sensor.Temperature');
      display('city_name',read('Conditions.DisplayLocation') || read('Conditions.City') || module?.name || this.ui.weather_station);
      display('status_code',freshness());
      display('temp_val',temp==null || temp===''?'—':utils.format.fieldValue({key:'Sensor.Temperature',value:temp}));
      display('unit',utils.preferences?.units?.temperature==='F'?'℉':'℃');
      display('condition_text',read('Conditions.Description'));
      const icon=String(read('Conditions.IconType') || '');
      const code=icon.slice(0,2);
      display('weather_icon',({'01':icon.endsWith('n')?'☾':'☀','02':icon.endsWith('n')?'☁☾':'⛅','03':'☁','04':'☁','09':'☂','10':'☂','11':'ϟ','13':'❄','50':'≋'})[code] || '◌');
      display('humidity_val',metric('Sensor.Humidity','%'));
      display('wind_val',metric('Sensor.Wind.Speed','km/h'));
      display('pressure_val',metric('Sensor.Pressure','hPa'));
      display('rain_val',metric('Sensor.Precipitation.Rain','mm'));
    };
    this.clock=setInterval(()=>display('status_code',freshness()),30000);
    paint();if(module)this.subscription=this.subscribe(module,paint);
  }
  onDispose(){
    this.localeDisposed = true;
    if (!this.widgetStarted) return;
clearInterval(this.clock);this.subscription?.unsubscribe();}
}
