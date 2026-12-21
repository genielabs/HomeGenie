## Widget refresh lifecycle

Widgets with periodic updates, repeated calculations, timers, animation frames, Canvas or Three.js rendering MUST suspend their work when inactive. Register `this.view().on('refresh:inactive', ...)` to pause and `this.view().on('refresh:active', ...)` to resume and synchronize current data. Resume must not create duplicate loops. Also pause while `document.hidden` is true, using a `visibilitychange` listener and separate viewport/page visibility flags.

In `onDispose()`, permanently cancel owned timers/animation frames, remove the document listener and release owned rendering resources. Events registered with `this.view().on(...)` are automatically unregistered by the framework. Follow the detailed widget lifecycle reference; pausing is separate from final disposal.
