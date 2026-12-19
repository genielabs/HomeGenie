'use strict';

const statusBox = document.getElementById('status');
const deadline = setTimeout(() => signal('error'), 20000);

function signal(state) {
    clearTimeout(deadline);
    statusBox.hidden = state === 'ready';
    if (state === 'error') statusBox.textContent = 'Could not load this preview. Close it and try again.';
    parent.postMessage({type: 'playground', state}, location.origin);
}

async function start() {
    // Only the catalog can provide a component path. Never load a URL from a query parameter.
    if (parent === window || window.origin !== 'null') throw new Error('Sandbox required');
    const id = new URLSearchParams(location.search).get('id');
    const base = new URL('../widgets/', location.href);
    const response = await fetch(new URL('index.json', base), {cache: 'no-cache'});
    if (!response.ok) throw new Error('Catalog unavailable');
    const item = (await response.json()).widgets.find(entry => entry.id === id);
    if (!item || !/^[\w-]+(?:\/[\w-]+)*$/.test(item.base + item.path)) throw new Error('Invalid entry');
    // Resolve imports from a package as if it were installed under HG's widget root.
    zuix.hook('css:parse', css => {
        css.content = css.content.replaceAll('/widgets/repository/', base.href);
    });
    const host = zuix.field('widget');
    host.get().classList.toggle('dashboard-page', item.dashboard);
    mountWidget(host, new URL(item.base + item.path, base).href, {configuration: {boundModules: {}}});
}

start().catch(error => {
    console.error(error);
    signal('error');
});

window.addEventListener('keydown', event => {
    if (event.key === 'Escape') signal('close');
});
