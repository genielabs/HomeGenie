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
    for (const button of document.querySelectorAll('[data-demo]')) {
      const item = data.widgets.find(widget => widget.id === button.dataset.demo);
      button.hidden = !item;
      if (item) button.onclick = () => runWidget(item);
    }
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
  const customize = element('button', 'Customize in HomeGenie', 'pill outline');
  customize.onclick = () => customizeWidget(item);
  const create = element('button', 'Create your own with AI', 'pill purple');
  create.onclick = () => createWidget(item);
  const actions = [controls, customize, create];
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
function promptBox(value) {
  const box = element('div', '', 'ai-example');
  const prompt = element('p', value);
  const copy = element('button', 'Copy prompt', 'pill dark');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(value);
      copy.textContent = 'Copied ✓';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(prompt);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = 'Text selected · Copy manually';
    }
  };
  copy.setAttribute('aria-live', 'polite');
  box.append(element('strong', 'AI Genie prompt', 'kicker'), prompt, copy);
  return box;
}

function returnToWidget(item) {
  const back = element('button', '← ' + text(item.name), 'embed-back');
  back.onclick = () => showWidget(item);
  return back;
}

function customizeWidget(item) {
  const steps = element('ol', '', 'steps');
  for (const step of [
    'In HomeGenie, open Widgets. Find “' + text(item.name) + '” in the repository and install it if needed.',
    'Open Installed and search for “' + item.base + item.path + '”. Open the widget in the editor.',
    'Keep a copy of the original. Try a colour change in CSS and check the preview before saving. Use JavaScript to change the behaviour.'
  ]) steps.append(element('li', step));
  show('Customize in HomeGenie', returnToWidget(item), steps,
    link('Open the widget guide ↗', 'https://homegenie.it/server/programming/widgets/'),
    link('View source files ↗', repo + '/tree/master/docs/widgets/' + item.base));
}

function createWidget(item) {
  const idea = 'Create an original HomeGenie widget inspired by “' + text(item.name) +
    '”. ' + text(item.description) +
    ' Start with a simple interactive prototype using sample data. Fit the available space and explain what I can change in the code.';
  show('Create your own with AI', returnToWidget(item),
    element('p', 'Copy this starting point into AI Genie in HomeGenie with widget creation enabled. Add your own colours and features.'),
    promptBox(idea), element('p', 'Test the preview, ask for a change and save your version to a dashboard.'),
    link('Learn with AI ↗', 'https://homegenie.it/learn/ai'));
}

const projects = [
  ['Neon clock', 'Time & animation',
    'Create a neon analogue clock widget with glowing hands, a dark dial and a colour picker. Show the local time below it.',
    'Ask for smooth motion. Compare the code that updates the hands before and after the change.'],
  ['Room monitor', 'Live data',
    'Create a room climate widget with temperature and humidity. Let me select compatible sensors and show a dash when a reading is missing.',
    'Choose your sensors. Ask AI Genie to change the background when the temperature exceeds 25 °C.'],
  ['Memory game', 'Game logic',
    'Create a playable memory game widget with six pairs of face-down cards, a move counter and a restart button. Use simple geometric shapes.',
    'Play a round. Ask for a timer, then find the code that stops it when you match the final pair.'],
  ['Reading timer', 'Events & state',
    'Create a reading timer widget with a circular progress indicator. Start at 15 minutes and add pause, resume and reset controls.',
    'Pause and resume the countdown. Ask AI Genie to explain how the widget remembers the remaining time.']
];
function selectProject(index) {
  const [title, , prompt, challenge] = projects[index];
  for (const button of $('lessons').children) {
    button.setAttribute('aria-pressed', button.dataset.title === title);
  }
  $('lesson').replaceChildren(promptBox(prompt), element('h3', 'Try a change'), element('p', challenge));
}
projects.forEach(([title, topic], index) => {
  const button = element('button', title);
  button.dataset.title = title;
  button.append(element('small', topic));
  button.onclick = () => selectProject(index);
  $('lessons').append(button);
});
selectProject(0);

// Keep each pixel as a palette index so the exported pattern matches the editor.
const pattern = [
  '0000000000000',
  '0001000001000',
  '0000111110000',
  '0001111111000',
  '0011044401100',
  '0111111111110',
  '0101111111010',
  '0002200022000',
  '0000000000000'
];
const colours = ['#242440', '#61f3cc', '#ff8b67', '#b398ff', '#fff39c', '#fc77b3'];
let paint = 1;
const cells = [];
const columns = pattern[0].length;
const initialPixels = Array.from(pattern.join(''), Number);
function setPixel(cell, value) {
  cell.dataset.value = value;
  cell.style.setProperty('--ink', colours[value]);
  cell.setAttribute('aria-label', cell.title + ', ' + $('palette').children[value].title);
}
['Erase', 'Mint', 'Coral', 'Lilac', 'Yellow', 'Pink'].forEach((name, i) => {
  const button = element('button', i ? '' : '×');
  button.title = name;
  button.setAttribute('aria-label', name);
  button.style.setProperty('--ink', colours[i]);
  button.onclick = () => {
    paint = i;
    for (const swatch of $('palette').children) swatch.setAttribute('aria-pressed', swatch === button);
  };
  $('palette').append(button);
});
$('palette').children[paint].click();
function focusCell(index) {
  for (const cell of cells) cell.tabIndex = -1;
  cells[index].tabIndex = 0;
  cells[index].focus({preventScroll: true});
}
initialPixels.forEach((value, i) => {
  const cell = element('button');
  cell.tabIndex = i === 0 ? 0 : -1;
  cell.title = 'Row ' + (Math.floor(i / columns) + 1) + ', column ' + (i % columns + 1);
  cell.onclick = () => {
    focusCell(i);
    setPixel(cell, Number(cell.dataset.value) === paint ? 0 : paint);
  };
  cell.onkeydown = event => {
    const delta = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns}[event.key];
    if (!delta) return;
    event.preventDefault();
    if (cells[i + delta]) focusCell(i + delta);
  };
  cells.push(cell);
  $('pixels').append(cell);
  setPixel(cell, value);
});
$('reset-art').onclick = () => cells.forEach((cell, i) => setPixel(cell, initialPixels[i]));
$('art-prompt').onclick = () => {
  const rows = pattern.map((_, row) => cells.slice(row * columns, (row + 1) * columns).map(cell => cell.dataset.value).join(''));
  const prompt = 'Create a pixel art widget in HomeGenie. Draw this 13 × 9 image on a dark background with square LEDs. Use these palette indices: ' +
    colours.map((hex, i) => i + '=' + hex).join(', ') + '. Rows from top to bottom:\n' + rows.join('\n') +
    '\nAdd a button to toggle a soft glow.';
  show('Make your pixel widget', element('p', 'Your drawing is in the prompt. Copy it into AI Genie in HomeGenie with widget creation enabled, then try the preview.'),
    promptBox(prompt), link('Get HomeGenie ↗', 'https://homegenie.it/server/'));
};
document.querySelector('.canvas').hidden = false;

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
