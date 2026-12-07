const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const catalog = process.env.DAYLIGHT_PACKAGE || (() => {
    const root = path.join(__dirname, '../../docs/widgets');
    const entry = JSON.parse(fs.readFileSync(path.join(root, 'index.json'))).widgets.find(w => w.id === 'daylight');
    return path.join(root, entry.base);
})();
function controller(window = {}) {
    return vm.runInNewContext(fs.readFileSync(path.join(catalog, 'daylight.js'), 'utf8') + '\nDaylight',
        {ControllerInstance: class {}, window});
}
const Controller = controller();
const now = new Date(2026, 11, 5, 15).getTime();

function widget(reply) {
    const w = new Controller();
    w.requests = [];
    w.visible = () => false;
    w.apiCall = command => ({subscribe(observer) {
        const parts = command.split('/');
        assert.deepEqual(parts.slice(0, 3), ['HomeAutomation.HomeGenie','Automation','Scheduling.ListOccurrences']);
        assert.equal(parts[3],'25');
        const date = decodeURIComponent(parts[4]);
        assert.match(date, /^\d{4}-\d{2}-\d{2} 00:00:00$/);
        const result = reply(date,parts[5]);
        if (result === null) observer.error();
        else observer.next({response:[{Occurrences:result}]});
        return {unsubscribe() {}};
    }});
    return w;
}

test('typed daily solar events support a Mini that only returns the starting day', () => {
    const calls = new Set();
    const w = widget((start,kind) => {
        calls.add(start+'/'+kind);
        const t = new Date(start.replace(' ', 'T'));
        const rise = kind === '@SolarTimes.Sunrise';
        t.setHours(rise ? 7 : 16, rise ? 0 : 45 - t.getDate());
        return [t.getTime()];
    });
    w.loadTimes(now);
    assert.equal(calls.size,10);
    assert.equal(w.events.length,10);
    assert.equal(w.sceneAt(now).day,true);
    assert.equal(w.sceneAt(now).diff,-1);
    assert.equal(w.sceneAt(now + 6*w.hour).target.rise,true);
    assert.equal(w.settings.boundModules,undefined);
});

test('YoT ignores a saved city and uses the server scheduler, Panel retains the city picker', () => {
    const html = fs.readFileSync(path.join(catalog, 'daylight.html'), 'utf8');
    assert.match(html, /<div #citySettings hidden>/);
    const daylightCity = JSON.stringify({name:'Rome', lat:41.9028, lon:12.4964, zone:'Europe/Rome'});
    const options = {configuration:{widgetPreferences:{daylightCity}}};
    let calls = 0;
    const yot = widget(() => { calls++; return []; });
    yot.optionsForInstance = options;
    yot.setupCity();
    assert.equal(yot.city, undefined);
    yot.loadTimes(now);
    assert.ok(calls > 0);

    const Panel = controller({HomeGenieModule:{}});
    const panel = new Panel();
    const fields = {citySettings:{hidden:true}, citySearch:{}, clearCity:{}};
    panel.el = name => fields[name];
    panel.listen = () => {};
    panel.optionsForInstance = options;
    panel.setupCity();
    assert.equal(fields.citySettings.hidden, false);
    assert.equal(panel.city.name, 'Rome');
});

test('local Panel waits for a city without querying the scheduler', () => {
    const w = widget(() => { throw Error('Unexpected request'); });
    w.localPanel = true;
    w.loadTimes(now);
    assert.equal(w.events.length, 0);
    assert.equal(w.sceneAt(now).demo, true);
    w.city = {name: 'Rome', lat: 41.9028, lon: 12.4964, zone: 'Europe/Rome'};
    w.loadTimes(now);
    assert.equal(w.sceneAt(now).day, true);
    assert.ok(!w.sceneAt(now).demo);
    w.city = null;
    w.loadTimes(now);
    assert.equal(w.sceneAt(now).demo, true);
});

test('missing location and interrupted requests show demo and recover', () => {
    let mode = 'empty';
    const w = widget((start, kind) => {
        if (mode === 'empty') return [];
        if (mode === 'error' && kind.endsWith('.Sunset')) return null;
        const day = new Date(start.replace(' ', 'T'));
        day.setHours(kind.endsWith('.Sunrise') ? 7 : 17);
        return [day.getTime()];
    });
    for (mode of ['empty','error','live']) {
        w.loadTimes(now);
        assert.equal(!!w.sceneAt(now).demo,mode !== 'live');
    }
});

test('choosing a city calculates solar times offline and uses its time zone', () => {
    const w=widget(() => { throw Error('Unexpected scheduler request'); });
    const date=Date.parse('2026-12-05T12:00:00Z');
    for (const [lat,lon,rise,set] of [[41.9028,12.4964,'06:21','15:39'],[38.81,16.56,'05:56','15:31']]) {
        w.city={lat,lon,zone:'Europe/Rome'};
        w.loadTimes(date);
        const state=w.sceneAt(date);
        assert.equal(state.day,true);
        const reference=time=>Date.parse('2026-12-05T'+time+':00.000Z');
        assert.ok(Math.abs(state.target.t-reference(set))<=120000);
        assert.ok(w.events.some(e=>e.rise && Math.abs(e.t-reference(rise))<=120000));
    }
    w.city={lat:78.22,lon:15.65,zone:'Arctic/Longyearbyen'};
    w.loadTimes(date);
    assert.equal(w.sceneAt(date).day,false);
    assert.ok(!w.sceneAt(date).demo);
});

test('city picker queries the connector, ignores obsolete responses and keeps the selected coordinates', () => {
    const buttons=[];
    const results={replaceChildren(){buttons.length=0;},appendChild(b){buttons.push(b);},get childElementCount(){return buttons.length;}};
    const message={};
    const C=vm.runInNewContext(fs.readFileSync(path.join(catalog,'daylight.js'),'utf8')+'\nDaylight',
        {ControllerInstance:class {},document:{createElement:()=>({})}});
    const w=new C();
    w.el=name=>name==='cityResults'?results:message;
    w.labels.notFound='No results';
    w.labels.searchError='Search unavailable';
    const calls=[];
    w.apiCall=path=>({subscribe(observer){calls.push({path,observer});return {unsubscribe(){}};}});
    w.chooseCity=city=>{w.city=city;};
    w.cityGeneration=0;
    w.searchCities('São Paulo',++w.cityGeneration);
    w.searchCities('Squillace',++w.cityGeneration);
    assert.ok(calls[0].path.endsWith('/Location.Search/S%C3%A3o%20Paulo'));
    const row={description:'Squillace Lido, Calabria, IT',weatherQuery:'Squillace Lido, IT',
        latitude:38.77781,longitude:16.57007,timeZoneId:'Europe/Rome'};
    calls[1].observer.next({response:[row]});
    calls[0].observer.next({response:[]});
    assert.equal(buttons.length,1);
    buttons[0].onclick();
    assert.equal(w.city.zone,row.timeZoneId);
    assert.equal(w.city.lat,row.latitude);
    assert.equal(w.city.lon,row.longitude);
    assert.equal(w.cityLabel(w.city),row.description);
    assert.equal(w.cityLabel({name:'Squillace Lido',country:'IT',area:'Calabria'}),'Squillace Lido · Calabria · IT');
    calls[1].observer.next({response:[]});
    assert.equal(message.textContent,'No results');
    calls[1].observer.next({response:[{...row,timeZoneId:undefined}]});
    assert.equal(message.textContent,'Search unavailable');
});
