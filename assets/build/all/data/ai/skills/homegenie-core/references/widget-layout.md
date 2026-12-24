## HomeGenie layout
- CSS imports first. layout/self require assets/styles/flex-layout-attribute.min.css. Example: layout="row center-justify" self="stretch size-x1".
- Material Symbols require this first CSS line, even with custom styles: @import 'assets/styles/widget-ui.css'; <span class="material-symbols-outlined" aria-hidden="true">lightbulb</span>. Filled: material-symbols. No _fill suffix. Label icon buttons.
- Ordinary widget settings.defaultSize: small, medium, big or '' (CSS). Include default in sizeOptions when resizable. [] disables resizing. Full width: {defaultSize:'', sizeOptions:[], fillWidth:true}.
- Host owns outer spacing. No margins on :host or root. Use inner padding. New cards: settings.transparentCard=true. Preserve existing frame preferences.
- Fixed presets only: :host {display:block;height:100%} .card {height:100%;box-sizing:border-box;display:flex;flex-direction:column} .body {flex:1;min-height:0}. Adapt gaps or use a compact row at small height. Free size: intrinsic height.
