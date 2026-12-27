#use-topic widgets.fundamentals

## Controller and view
- Shadow DOM. One controller class. End at its closing brace. No exports, registration or static imports. onInit() preloads, onCreate() sets up. Define onDispose(). Reserved: init, create, dispose, update, log.
- <span #score>0</span> → this.model().score = n; model() is a method. Match snake_case keys. No Mustache interpolation.
- Do not use HTML id attributes for fields. <div #name></div> → const el=this.field('name').get(); if(el) el.textContent=String(value); Style by class. ZxQuery has no .text(), .set(), .prop() or .toggleClass().
- <button (click)="start()" @hide-if="playing()">Start</button> → in onCreate before returns: this.declare({start:()=>this.startGame(),playing:()=>!!this.running}); implement startGame. @if needs @then or @else. @set refreshes. @active is a valueless flag.
- :host {display:block} Fixed: host and card height:100%. Free: intrinsic. Never apply menu padding to :host, root or body. Card header only: .header { padding-right:var(--widget-menu-space,0px); }
- External JS only on explicit request. Examples: widgets.zuix.
