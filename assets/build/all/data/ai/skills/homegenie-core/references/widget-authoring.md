#use-kb homegenie-core/references/widget-basics.md
#use-kb homegenie-core/references/widget-layout.md

### 2.3 Bind real devices only when needed

When a widget reads or controls a device, make the device selectable with `settings.moduleSelect` and use `this.boundModule`. Use real values and show missing data as unavailable. Simulate only when requested. Widgets with no device can omit the selector. An embedded widget leaves configuration to its host. An ordinary widget can open its settings with `this.configure()`.

When a widget uses a specific companion automation program, give it a named role in `settings.boundModules`. Set the role's `defaultModule` to the confirmed `HomeAutomation.HomeGenie.Automation:<PID>` from the program save or lookup, use `typeFilter: 'program'` and a field exposed by that program, then read it with `this.getBoundModule(role)`. The user can change the selection. Use the same role even if the program is the widget's only binding.

Example from the shipped temperature display, inside `onCreate()`:

```javascript
const field = this.boundModule?.field('Sensor.Temperature');
const model = this.model();
if (field) {
  const render = () => { model.temperature = utils.format.fieldValue(field); };
  render();
  this.subscribe(field, render);
}
```

Pair it with `<span #temperature></span>`. For a control, capture the resolved module with `const module = this.boundModule;`, then declare the click handler with `this.declare({toggle: () => module?.control('Control.Toggle')});`. Render device state from the initial field value and subscription updates.

- Use comma-separated filter values without spaces. Types within `typeFilter` and fields within `fieldFilter` are OR lists. With both filters set, both must match. The selector lists online modules and needs at least one active filter. Valid types are `dimmer,color,doorlock,doorwindow,generic,light,mediareceiver,mediatransmitter,program,sensor,switch,shutter,motor,thermostat,videoinput`.
- For a level display, use `fieldFilter: 'Status.Level'`. For lighting, include `Color` if RGB lights are supported. Read brightness as `module?.field('Status.Level')?.decimalValue` on a 0–1 scale. Treat zero as off, positive values as on and missing or invalid values as unknown. Display it as a percentage and send percentage commands separately, e.g. `module.control('Control.Level', 42)`. Read the initial value and update ON/OFF and brightness from `Status.Level` events. An HTTP 2xx command reply may omit `response.Status`. Its absence alone should show neither an error nor an unconfirmed warning.
- For a power meter, use `fieldFilter: 'EnergyMonitor.WattLoad,Meter.Watts'` and `includeDomains: 'HomeAutomation.EnergyMonitor'`. Prefer `EnergyMonitor.WattLoad` when present for both live readings and history. `module.control('Statistics.Field.GetData', options)` takes Unix milliseconds for `rangeStart` and `rangeEnd` and emits `{x, y}[]` directly. Sort samples oldest first and merge real live readings. Show an empty state if no data is available.
- `this.apiCall(path, payload)` returns an Observable of `{code, response}`. Read `.response` for the payload. `this.showSettings(moduleId?)` opens module options. `this.translate(key)` returns an Observable for the `WIDGETS.` translation key. Subscribe to get its text.
