## settings.boundModules
One key per device in the settings class field. Example (replace Domain:Address with the verified selection, omit defaultModule if unresolved):
settings = {boundModules:{lamp:{label:'Lamp',typeFilter:'Dimmer,Color',fieldFilter:'Status.Level',defaultModule:'Domain:Address'}}};
In onCreate(): const lamp=this.getBoundModule('lamp'); const level=lamp?.field('Status.Level');
Use the role key, independent of label. this.boundModule is the primary module. Filter = (typeFilter AND fieldFilter) OR includeDomains. CSV strings. At least one type or field filter.
Missing module/field: disable controls. Use lamp.name. Example for <span #percent></span> in onCreate():
if(level){ const show=f=>{const n=f.decimalValue; this.model().percent=Number.isFinite(n)?Math.round(n*100)+'%':'--';}; show(level); this.subscribe(level,show); }
Update all related fields in the same callback. Match each displayed model key to its exact HTML #field.
Check Number.isFinite(field.decimalValue). Raw field.value, field.timestamp in Unix ms. No field.unit or field.module.
Dimmer Status.Level 0..1, >0 on. Only on user input: lamp.control('Control.Level',percent) 0..100 or Control.On / Control.Off. Follow actual state. Keep simulated data separate. Request widgets.bindings for detailed examples.
Sensor.Temperature defaults to Celsius. Use utils.format.fieldValue(field) and utils.preferences.units.temperature (default C). Respect explicit units, convert once, hide missing readings.
