const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const dir = process.env.LANDSCAPE_PACKAGE || path.join(__dirname, '../../docs/widgets/weather-station-landscape');
const js = fs.readFileSync(path.join(dir, 'landscape.js'), 'utf8');

function fixture(size) {
    const units = {temperature:'C'};
    const Widget = vm.runInNewContext(js + '\nWeatherStationLandscape', {
        ControllerInstance: class {}, utils: {preferences:{units}},
        ResizeObserver: class { observe() {} disconnect() {} },
        document: {addEventListener() {}, removeEventListener() {}},
        setInterval() {}, clearInterval() {}
    });
    const w = new Widget();
    const nodes = {};
    const el = key => nodes[key] ??= {
        style: {setProperty(k,v) {this[k]=v;}},
        classList: {toggle(k,v) {this[k]=v;}},
        parentElement: {classList:{toggle() {}}},
        addEventListener() {}, removeEventListener() {},
        setAttribute(k,v) {this[k]=v;}
    };
    const t = {value:'0',timestamp:100000};
    const h = {value:'100',timestamp:200000};
    const options = {configuration:{size}};
    w.getBoundModule = () => ({name:'Outdoor', field:key => key === 'Sensor.Temperature' ? t : h});
    w.context = {options:() => options};
    w.view = () => ({on() {}});
    w.el = el;
    w.translate = () => ({subscribe() {}});
    w.subscribe = () => ({unsubscribe() {}});
    w.onCreate();
    return {w,el,units,t,h,options};
}

test('Zero, temperature preferences, partial readings and offline status', () => {
    const {w,el,units,t,h} = fixture();
    assert.equal(w.settings.defaultSize, 'big');
    assert.equal(el('temperature').textContent,'0.0');
    assert.equal(el('humidity').textContent,'100');
    assert.equal(el('clock').title,new Date(h.timestamp).toLocaleString());
    units.temperature='F';
    w.render();
    assert.equal(el('temperature').textContent,'32.0');
    units.temperature='K';
    t.value='-10,5';
    h.value='';
    w.render();
    assert.equal(el('temperature').textContent,'262.6');
    assert.equal(el('temperature_unit').textContent,'K');
    assert.equal(el('humidity_unit').textContent,'');
    assert.ok(el('status_dot').classList.partial);
    w.sensor.isOnline=false;
    w.render();
    assert.ok(el('status_dot').classList.unknown);
    w.sensor=null;
    w.render();
    assert.equal(el('last_update').textContent,'--:--');
    w.onDispose();
});

test('Local sky, forced night and migration from free size', () => {
    const {w,el,options} = fixture('');
    assert.equal(w.settings.defaultSize,'big');
    assert.equal(w.settings.dashboard,true);
    assert.deepEqual([...w.settings.sizeOptions],['small','medium','big']);
    assert.equal(fixture('dashboard').el('station').classList.dashboard,true);
    const sky = hour => {
        w.paint(new Date(2026,1,1,hour));
        return el('station').style['--top'];
    };
    assert.equal(new Set([0,6,12,19].map(sky)).size,4);
    w.toggle();
    assert.equal(sky(12),sky(0));
    assert.equal(options.configuration.widgetPreferences.landscapeNight,'on');
    w.toggle();
    assert.notEqual(sky(12),sky(0));
    w.onDispose();
});

test('All catalog languages have complete labels', () => {
    const translations = JSON.parse(fs.readFileSync(path.join(dir,'landscape.i18n.json')));
    for (const labels of Object.values(translations)) {
        for (const key of Object.keys(translations.en)) assert.ok(labels[key]?.trim());
    }
});