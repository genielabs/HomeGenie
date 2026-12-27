## level
Use the verified Status.Level for both rendering and toggle. Read it again on click. If missing or non-finite, disable the action.
const level = lamp.field('Status.Level');
if (level && Number.isFinite(level.decimalValue)) lamp.control(level.decimalValue > 0 ? 'Control.Off' : 'Control.On');
## device
Read only properties verified for that role. A control command is not a readable field. Remove unsupported reads, subscriptions and dependent branches.
## range
Sync the existing range input on initial render and every update. For a 0..100 dimmer, use the actual #field name and a finite reading.
const input = this.field('slider').get();
if (input && level && Number.isFinite(level.decimalValue)) input.value = String(Math.round(level.decimalValue * 100));
Send Control.Level only from the user's input/change handler.
## model
Each displayed model key must match its HTML #field exactly. For <span #status>, write this.model().status. Keep the existing markup.
## bindings
Use a settings.boundModules object keyed by role. Pass the role key to this.getBoundModule, preserve the selected Domain:Address and handle a missing module.
## events
Expose HTML handlers in onCreate before early returns, e.g. this.declare({dim:e=>this.dim(e)}). Define every method you call.
## live
Use a single updater for the initial value and changes. If the field exists, call update(field) then this.subscribe(field, update). The returned Subscription has unsubscribe().
## dom
this.field('name') and this.view(selector) return query wrappers. Get the native element with .get() and check it before accessing DOM properties.

## zx
For ZxQuery use const el = query.get(); check el first. Use el.classList.toggle("on", isOn), el.value = pct or el.textContent = text. Native elements use classList.add/remove. Keep unrelated objects unchanged.
