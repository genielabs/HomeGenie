## Widget refresh lifecycle
Timers/rendering: in onCreate() bind this.view().on('refresh:active', ...) and 'refresh:inactive' to set viewActive true/false. Static view without refresh directives or script: add @set="void 0" to visible root.
On each event and document visibilitychange, run iff viewActive && !document.hidden && !disposed. Pause cancels timers/frames without changing viewActive. Resume syncs immediately, starts once.
onDispose(): mark disposed, cancel pending work, detach external listeners, release resources. Host removes view handlers.
