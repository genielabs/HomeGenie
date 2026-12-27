## HomeGenie layout
- CSS imports first. Material Symbols: @import 'assets/styles/widget-ui.css'; <span class="material-symbols-outlined">lightbulb</span>. layout/self require assets/styles/flex-layout-attribute.min.css.
- Include defaultSize in sizeOptions. [] disables resizing. Full width: {defaultSize:'',sizeOptions:[],fillWidth:true}. New cards: transparentCard:true. Keep existing frame choices.
- No outer margins. Use inner padding. Center grouped controls on both axes unless requested otherwise.
