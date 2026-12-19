'use strict';

const $ = id => document.getElementById(id);
const repo = 'https://github.com/genielabs/HomeGenie';
const catalogUrl = new URL('widgets/index.json', document.baseURI);
const featured = [
  'neon-district', 'radio-vulkan', 'toggle-switch-3d', 'weather-station', 'mini-smart-light',
  'energy', 'botanical', 'radio-casa', 'solar-marble'
];
const labels = {
  all: 'All',
  home: 'Home & Control',
  information: 'Information & Weather',
  games: 'Games',
  productivity: 'Productivity',
  seasonal: 'Seasonal'
};
const categoryName = id => Object.hasOwn(labels, id) ? labels[id] : id;
const text = value => typeof value === 'string' ? value : value?.en || '';
const normalize = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
let catalog;
let category = 'all';
let expanded = false;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function asset(item, path) {
  const url = new URL(item.base + path, catalogUrl);
  url.searchParams.set('v', item.version);
  return url.href;
}

function preview(item) {
  const image = element('img');
  image.alt = '';
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    image.replaceWith(element('div', 'Preview unavailable', 'missing'));
  });
  image.src = asset(item, item.preview);
  return image;
}

function renderCatalog() {
  const query = normalize($('search').value.trim());
  const matches = catalog.widgets.filter(item =>
    (category === 'all' || item.category === category) &&
    normalize([item.id, text(item.name), text(item.description), item.path, categoryName(item.category)].join(' ')).includes(query)
  );
  const highlight = !expanded && !query && category === 'all' && matches.length > featured.length;
  let visible = matches;
  if (highlight) {
    const chosen = featured.map(id => matches.find(item => item.id === id)).filter(Boolean);
    visible = [...new Set([...chosen, ...matches])].slice(0, featured.length);
  }
  $('grid').replaceChildren(...visible.map(item => {
    const card = element('button', '', 'card');
    const info = element('div');
    const arrow = element('span', '↗');
    arrow.setAttribute('aria-hidden', 'true');
    info.append(arrow, element('b', text(item.name)),
      element('small', (item.dashboard ? 'Dashboard' : 'Widget') + ' · ' + categoryName(item.category)));
    card.append(preview(item), info);
    card.onclick = () => showWidget(item);
    return card;
  }));
  $('more').hidden = !highlight;
  $('status').textContent = matches.length ? '' : 'No matching widgets.';
}

function renderFilters() {
  const categories = [...catalog.categories].sort((a, b) => a.order - b.order);
  const keys = new Set(['all', ...categories.map(c => c.id), ...catalog.widgets.map(i => i.category)]);
  $('tags').replaceChildren(...Array.from(keys, key => {
    const button = element('button', categoryName(key));
    button.dataset.key = key;
    button.classList.toggle('active', category === key);
    button.setAttribute('aria-pressed', category === key);
    button.onclick = () => {
      category = key;
      expanded = true;
      for (const tag of $('tags').children) {
        const active = tag.dataset.key === key;
        tag.classList.toggle('active', active);
        tag.setAttribute('aria-pressed', active);
      }
      renderCatalog();
    };
    return button;
  }));
  $('search').placeholder = 'Search ' + catalog.widgets.length + ' widgets';
  renderCatalog();
}

async function loadCatalog() {
  $('retry').hidden = true;
  $('status').textContent = 'Loading widgets…';
  try {
    const response = await fetch(catalogUrl, {cache: 'no-cache'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    if (data.schemaVersion !== 1 || !Array.isArray(data.categories) || !Array.isArray(data.widgets)) {
      throw new Error('Unsupported widget catalog');
    }
    const localPath = value => typeof value === 'string' && /^[\w./-]+$/.test(value) &&
      !value.startsWith('/') && !value.split('/').includes('..');
    data.widgets = data.widgets.filter(item => item?.id && item.name && item.category &&
      localPath(item.base) && localPath(item.preview) && (!item.archive || localPath(item.archive)));
    if (!data.widgets.length) throw new Error('Empty widget catalog');
    catalog = data;
    renderFilters();
    $('search').disabled = false;
  } catch (error) {
    console.error(error);
    $('status').textContent = 'Could not load the catalog.';
    $('retry').hidden = false;
  }
}

function link(label, url, primary = false) {
  const a = element('a', label, primary ? 'pill dark' : '');
  a.href = url;
  return a;
}

function show(title, ...nodes) {
  $('heading').textContent = title;
  $('details').replaceChildren(...nodes);
  if (!$('modal').open) $('modal').showModal();
  $('modal').scrollTop = 0;
}

function embedHtml(item) {
  const tag = item.embedTag ?? item.id;
  if (item.standalone !== true || !/^[a-z][a-z0-9]*(-[a-z0-9]+)+$/.test(tag) ||
      !/^[\w-]+$/.test(item.path)) return '';

  const widget = document.createElement(tag);
  for (const [name, value] of Object.entries(item.embedOptions ?? {})) {
    if (!/^[a-z][a-z0-9-]*$/.test(name) || typeof value !== 'string') return '';
    widget.setAttribute(':' + name, JSON.stringify(value));
  }

  // Copied HTML must also work outside the Playground and local preview server.
  const moduleUrl = new URL(item.base + item.path + '.module.js', 'https://genielabs.github.io/HomeGenie/widgets/');
  moduleUrl.searchParams.set('v', item.version);
  return [
    '<script src="https://cdn.jsdelivr.net/npm/zuix-dist@1.2.7/js/zuix.min.js"></script>',
    widget.outerHTML,
    '<script type="module" src="' + moduleUrl.href + '"></script>'
  ].join('\n');
}

function showEmbed(item, html) {
  const back = element('button', '← Details', 'embed-back');
  back.onclick = () => {
    showWidget(item);
    $('details').querySelector('.embed-button').focus();
  };
  const snippet = element('textarea', '', 'embed-code');
  snippet.readOnly = true;
  snippet.spellcheck = false;
  snippet.value = html;
  snippet.setAttribute('aria-label', 'HTML to embed ' + text(item.name));
  const copy = element('button', 'Copy code', 'pill dark');
  const status = element('span', '', 'meta');
  status.setAttribute('role', 'status');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(html);
      status.textContent = 'Copied!';
    } catch {
      snippet.focus();
      snippet.select();
      status.textContent = 'Copy the selected HTML manually.';
    }
  };
  const dependencies = [];
  if (item.embedDependencies?.length) {
    dependencies.push(element('h3', 'External dependencies', 'embed-dependencies'));
    for (const dep of item.embedDependencies) {
      const library = dep.name + ' ' + dep.version;
      const note = dep.global
        ? 'The widget uses ' + library + ' from window.' + dep.global +
          ' when available. Otherwise it loads the library from ' + dep.cdn + '.'
        : 'The widget loads ' + library + ' from ' + dep.cdn + '.';
      const addons = dep.addons?.length ? ' Included modules: ' + dep.addons.join(', ') + '.' : '';
      dependencies.push(element('p', note + addons, 'meta'));
    }
  }
  show(text(item.name), back,
    element('p', 'Paste this HTML where you want the widget on your site. If your page already loads zuix.js, omit the first script.'),
    snippet, copy, status, ...dependencies,
    element('p', 'No HomeGenie Server or Panel required. Allow scripts from cdn.jsdelivr.net and genielabs.github.io, and content from genielabs.github.io.', 'meta'));
  copy.focus();
}


function showWidget(item) {
  const platforms = item.panel === false ? 'HomeGenie Server' : 'HomeGenie Server · Panel';
  const launch = element('button', '▶ Try it', 'pill dark');
  launch.onclick = () => runWidget(item);
  const controls = element('div', '', 'widget-actions');
  controls.append(launch);
  const actions = [controls];
  const html = embedHtml(item);
  if (html) {
    const embed = element('button', '</> Embed it', 'pill embed-button');
    embed.onclick = () => showEmbed(item, html);
    controls.append(embed);
  }
  if (item.archive) {
    const download = link('Download ZIP ↓', asset(item, item.archive));
    download.download = item.id + '-' + item.version + '.zip';
    download.className = 'pill secondary';
    controls.append(download);
  } else {
    actions.push(element('p', 'Install from the widget catalog in HomeGenie or Panel.', 'meta'));
  }
  actions.push(link('Source files ↗', repo + '/tree/master/docs/widgets/' + item.base));
  show(text(item.name), element('p', 'v' + item.version + ' · ' + platforms, 'meta'),
    preview(item), element('p', text(item.description)), ...actions);
}

async function runWidget(item) {
  await languageReady;
  stopDemo();
  const back = element('button', '← Details');
  back.onclick = () => {
    $('modal').classList.remove('simulator');
    showWidget(item);
    $('details').querySelector('button').focus();
  };
  const reset = element('button', 'Restart');
  reset.onclick = () => runWidget(item);
  const note = element('span', 'Local simulation · No devices connected');
  const tools = element('div', '', 'tools');
  tools.append(back, note, reset);
  const frame = element('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.title = text(item.name) + ' simulation';
  const url = new URL('playground/runner.html', document.baseURI);
  url.searchParams.set('id', item.id);
  url.searchParams.set('lang', radioLanguage);
  frame.src = url.href;
  $('modal').classList.add('simulator');
  show(text(item.name), tools, frame);
  frame.focus();
}

$('modal').addEventListener('close', () => {
  stopDemo();
  $('modal').classList.remove('simulator');
  $('details').replaceChildren();
});

window.addEventListener('message', event => {
  const frame = $('details').querySelector('iframe');
  if (!frame || event.source !== frame.contentWindow || event.data?.type !== 'playground') return;
  if (event.data.state === 'audio-language' && !$('details').querySelector('.radio-language')) {
    const picker = languagePicker(lang => {
      radioLanguage = lang;
      const url = new URL(frame.src);
      url.searchParams.set('lang', lang);
      frame.src = url.href;
    });
    $('details').querySelector('.tools').before(picker);
  }
  if (event.data.state === 'close') $('modal').close();
});

$('close').onclick = () => $('modal').close();
$('ai').onclick = () => show('AI Genie',
  element('p', 'Use natural language to control your home, check sensors and schedule automations.'),
  link('Explore the knowledge base ↗', repo + '/blob/master/docs/ai-genie-knowledge.md'));
const radioBase = new URL('playground/radio/', document.baseURI);
let radioLanguage;
let languages;
async function getLanguages() {
  const response = await fetch(new URL('languages.json', radioBase));
  if (!response.ok) throw new Error('Language list unavailable');
  languages = await response.json();
  const supported = Object.keys(languages);
  for (const tag of navigator.languages || [navigator.language]) {
    const code = tag.toLowerCase();
    const match = supported.find(lang => lang.toLowerCase() === code) ||
      supported.find(lang => lang.split('-')[0] === code.split('-')[0]);
    if (match) return match;
  }
  return 'en';
}
const languageReady = getLanguages().catch(() => {
  languages = {en: 'English'};
  return 'en';
}).then(lang => { radioLanguage = lang; });

function languagePicker(change) {
  const select = element('select', '', 'radio-language');
  select.setAttribute('aria-label', 'Audio language');
  for (const [lang, name] of Object.entries(languages)) {
    const option = new Option(name, lang);
    option.lang = lang;
    select.add(option);
  }
  select.value = radioLanguage;
  select.onchange = () => change(select.value);
  return select;
}

async function loadDemo(lang) {
  const directory = lang === 'en' ? radioBase : new URL(lang + '/', radioBase);
  const response = await fetch(new URL('edition.json', directory));
  if (!response.ok) throw new Error('Edition unavailable');
  const data = await response.json();
  if (!data.tracks?.length) throw new Error('Empty edition');
  return data.tracks.map(track => ({...track, audio: new URL(track.audio, directory)}));
}
function stopDemo() {
  const player = $('details').querySelector('audio');
  if (player) {
    player.onended = null;
    player.onerror = null;
    if (player.src.startsWith('blob:')) URL.revokeObjectURL(player.src);
    player.pause();
    player.removeAttribute('src');
    player.load();
  }
  $('modal').classList.remove('broadcast');
}

$('listen').onclick = async () => {
  await languageReady;
  let tracks;
  try { tracks = await loadDemo(radioLanguage); }
  catch {
    show('Radio Vulkan', element('p', 'The demo is unavailable. Please try again.'));
    return;
  }
  if ($('modal').open) return;
  const art = element('img');
  art.alt = '';
  const chapter = element('h3');
  chapter.setAttribute('aria-live', 'polite');
  const deck = element('p');
  const tabs = element('div', '', 'sections');
  const player = element('audio');
  player.controls = true;
  const transcript = element('details');
  const words = element('p');
  transcript.append(element('summary', 'Transcript'), words);
  const notice = element('p', '', 'notice');
  notice.setAttribute('role', 'status');
  let current;
  let request = 0;
  async function play(i, autoplay = true) {
    const token = ++request;
    player.pause();
    if (player.src.startsWith('blob:')) URL.revokeObjectURL(player.src);
    player.removeAttribute('src');
    player.load();
    const track = tracks[i];
    current = i;
    notice.textContent = '';
    art.src = new URL(track.image, radioBase);
    chapter.textContent = track.title;
    deck.textContent = track.deck;
    words.textContent = track.text;
    Array.from(tabs.children).forEach((button, n) =>
      button.setAttribute('aria-pressed', String(n === i)));
    try {
      // Blob playback also supports seeking on static hosts without byte ranges.
      const response = await fetch(new URL(track.audio, radioBase));
      if (!response.ok) throw new Error('Audio unavailable');
      const wav = await response.blob();
      if (token !== request || !player.isConnected) return;
      player.src = URL.createObjectURL(wav);
      if (autoplay) await player.play();
    } catch (error) {
      if (token !== request || error.name === 'AbortError') return;
      notice.textContent = error.name === 'NotAllowedError' ? 'Press play to listen.' :
        'Audio unavailable. Choose a section to retry or read the transcript.';
    }
  }
  const picker = languagePicker(async lang => {
    picker.disabled = true;
    const resume = !player.paused;
    player.pause();
    ++request;
    try {
      tracks = await loadDemo(lang);
      if (!picker.isConnected) return;
      radioLanguage = lang;
      renderTracks();
      play(current, resume);
    } catch {
      picker.value = radioLanguage;
      notice.textContent = 'This edition is unavailable.';
    } finally { picker.disabled = false; }
  });
  function renderTracks() {
    for (const node of [chapter, deck, words, tabs]) node.lang = radioLanguage;
    tabs.replaceChildren();
    for (const [i, track] of tracks.entries()) {
      const button = element('button', track.tab);
      button.onclick = () => play(i);
      tabs.append(button);
    }
  }
  renderTracks();
  player.onended = () => {
    if (current + 1 < tracks.length) play(current + 1);
  };
  player.onerror = () => { notice.textContent = 'Audio unavailable. Choose a section to retry or read the transcript.'; };
  $('modal').classList.add('broadcast');
  show('Radio Vulkan', picker, art, chapter, deck, tabs, player, notice, transcript);
  play(0);
};
window.addEventListener('pagehide', stopDemo);

$('more').onclick = () => {
  expanded = true;
  renderCatalog();
  $('widgets').scrollIntoView();
  $('grid').firstElementChild?.focus({preventScroll: true});
};
$('search').oninput = renderCatalog;
$('retry').onclick = loadCatalog;
for (const height of [7, 14, 20, 11, 17, 7]) {
  const bar = element('i');
  bar.style.height = height + 'px';
  bar.style.animationDelay = -height / 7 + 's';
  document.querySelector('.waves').append(bar);
}
loadCatalog();
