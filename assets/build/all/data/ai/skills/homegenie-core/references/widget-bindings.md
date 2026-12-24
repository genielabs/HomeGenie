## settings.boundModules
One role per selectable module. Supply at least one typeFilter or fieldFilter. Required: label. Optional: labelKey, typeFilter, fieldFilter, includeDomains, defaultModule, defaultField. All strings. Never use type.
Match = (typeFilter AND fieldFilter) OR includeDomains. CSV per filter, any listed value, case-insensitive. Omitted type/field = unrestricted.
defaultModule: convert verified tool ID Domain/Address to 'Domain:Address' here only. Omit if unknown. defaultField checks only the default. User selection wins.
Example roles (replace IDs and fields with verified values):
boundModules: {
  lamp: {label:'Lamp', typeFilter:'Dimmer,Color', fieldFilter:'Status.Level'},
  room: {label:'Temperature', fieldFilter:'Sensor.Temperature'},
  weather: {label:'Weather', typeFilter:'Program', fieldFilter:'Conditions.Forecast.1.Description', defaultModule:'HomeAutomation.HomeGenie.Automation:34'}
}
