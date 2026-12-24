#use-topic widgets.fundamentals

## Controller and view
- Shadow DOM. One class extending ControllerInstance. End at its closing brace. No export, registration or static import. Dynamic import() in methods only.
- HTML: <span #status_text></span>. JS: this.model().status_text = value; model() is a method. Use snake_case. No Mustache interpolation.
- <div #items></div> → this.field('items'); id="items" → this.view().find('#items'). ZxQuery has no .text(). Set plain text with this.field('name').get().textContent = value; check .get() first.
- HTML cannot see locals. In onCreate() before early returns: @hide-if="hasLamp()" → this.declare({hasLamp:()=>!!lamp}). (change)="dim(event)" passes event. Arrows retain this.
- View: this = element, $this = ZxQuery, context = ComponentContext. Directives are attributes. @set on refresh; @hide-if for visibility; @if requires @then or @else. @active is a valueless flag for hidden refresh, never an event handler.
- onInit() preload; onCreate() setup; always define onDispose(). Reserved: init, create, dispose, update, log.
- :host { display:block; } Full-width root, background and body. Never apply menu padding to :host, root or body.
- Host menu overlays top right. Keep controls clear. Header only: .header { padding-right:var(--widget-menu-space,0px); } No header or dashboard: omit menu padding.
- Prefer CSS layout. Use local assets. External JS only on explicit request.
