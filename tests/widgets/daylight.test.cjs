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
const Controller = vm.runInNewContext(fs.readFileSync(path.join(catalog, 'daylight.js'), 'utf8') + '\nDaylight',
    {ControllerInstance: class {}});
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
