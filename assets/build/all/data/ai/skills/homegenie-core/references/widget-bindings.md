## settings.boundModules
One role per selectable module. Supply at least one typeFilter or fieldFilter. Required: label. Optional: labelKey, typeFilter, fieldFilter, includeDomains, defaultField. All strings. Never use type.
Match = (typeFilter AND fieldFilter) OR includeDomains. CSV per filter, any listed value, case-insensitive. Omitted type/field = unrestricted.
Required when the user selects a module or tools verify a unique target: set defaultModule to 'Domain:Address' from Domain/Address. Omit for unresolved targets. defaultField checks only the default. User selection wins.
Example roles (replace IDs and fields with verified values):
boundModules: {
  lamp: {label:'Lamp', typeFilter:'Dimmer,Color', fieldFilter:'Status.Level'},
  room: {label:'Temperature', fieldFilter:'Sensor.Temperature', defaultModule:'HomeAutomation.Demo:1'},
  weather: {label:'Weather', typeFilter:'Program', fieldFilter:'Conditions.Forecast.1.Description', defaultModule:'HomeAutomation.HomeGenie.Automation:34'}
}
Sensor.Temperature defaults to Celsius. Use utils.format.fieldValue(field) and utils.preferences.units.temperature (default C). Respect explicit units, convert once, hide missing readings.
