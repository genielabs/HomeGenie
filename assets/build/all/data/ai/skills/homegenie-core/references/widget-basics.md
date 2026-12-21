#use-topic widgets.fundamentals

# SECTION 2: CUSTOM WIDGET DEVELOPMENT (ZUIX.JS FRONTEND)

Widgets run in Shadow DOM.

Write the complete controller as a class declaration, e.g. `class MyWidget extends ControllerInstance { ... }`. The host registers it. End after the closing brace. Do not add `export default`, any other `export`, or static `import` statements. Use dynamic `import()` inside a method if a local library is needed.

- `this.model()` returns the reactive model. Set `model.status_text` to update the text in `#status_text`. An `id="status_text"` alone does not bind the text.
- `(click)="activate()"` calls the declared function directly. Use arrow callbacks to capture the controller or the model. Use `event` in the directive when passing the event.
- Use snake_case for `#` field names. `this.field('status_text')` and `this.view().find('.selector')` return ZxQuery wrappers. Use `.css({...})` for styling or `.get()` for the native element.
- In a view expression, `this` is the HTML element, `$this` is its ZxQuery wrapper and `context` is the ComponentContext. In controller methods, `this` is the controller. Use `@set` for work on view refresh and `(click)` for interaction. Never use Mustache interpolation. `@if` needs `@then` or `@else` and does not hide the element. Use `@hide-if` for visibility. Use the bare `@active` flag for directives that must run while hidden.

### 2.2 Style and host settings

- Put CSS imports before style rules. When HTML uses `layout` or `self`, import `assets/styles/flex-layout-attribute.min.css`. When it uses Material Symbols, import `assets/styles/widget-ui.css`. Import both if both are used. Without layout attributes, define the layout in CSS.
- Use `<span class="material-symbols-outlined" aria-hidden="true">lightbulb</span>` for an outlined icon or `class="material-symbols"` for filled. Use standard icon names without a `_fill` suffix. Give icon-only controls an accessible name. Shared CSS hides spans inside disabled buttons, so override that rule locally if a disabled button must retain its icon.
- Valid layout examples include `row center-left`, `row center-justify`, `row center-right`, `column top-stretch` and `column center-center`. Set sizing separately with `self="stretch size-x1"`.
- Define `settings` with `defaultSize` (`small`, `medium`, `big` or `''` for CSS-driven sizing). Include the default in `sizeOptions` when resizing is enabled. Use `sizeOptions: []` to disable resizing. Size charts and canvases to the actual view.
- Use `:host { display: block; }` and explicit root layout. Let the host supply the card background and configuration menu. On ordinary widgets, apply `padding-right: var(--widget-menu-space, 0px)` only to the top header row (40px high). Keep the body as a sibling that uses the full content width. Never put menu spacing on `:host`, the root wrapper, or the body. Dashboard containers need no menu space.
- Load CSS, fonts, icons and bundled libraries locally. Chart.js, Anime.js and Three.js are available locally. Load other external JavaScript libraries only when explicitly requested.

Use `onInit()` for preloading and `onCreate()` for view setup. Include `onDispose()` to clean up timers, animation frames, manually owned subscriptions and listeners registered outside the widget view. It may be empty for a simple widget. Leave the reserved methods `init()`, `create()`, `dispose()`, `update()` and `log()` to the framework.
