'use strict';

// Each iframe gets a new set of modules. Nothing is persisted or sent to HG.
const trialModules = Object.create(null);
function addModule(id, name, type, fields, domain = 'HomeGenie.Local.Trial') {
    trialModules[id] = {name, type, fields, domain};
}

for (const [i, level] of [0.65, 0.4, 0, 0.8].entries()) {
    addModule('light' + (i + 1), ['Desk Lamp', 'Ambient Light', 'Reading Lamp', 'Kitchen'][i], 'Color', {
        'Status.Level': String(level), 'Status.ColorHsb': '0.52,0.8,' + level, 'Meter.Watts': '0'
    });
}
addModule('climate', 'Living room', 'Sensor', {
    'Sensor.Temperature': '21.5', 'Sensor.Humidity': '48', 'Sensor.Luminance': '320'
});
const weatherFields = {
    'Conditions.City': 'London', 'Conditions.DisplayLocation': 'London', 'Conditions.IconType': '02d',
    'Conditions.Timestamp': String(Date.now()), 'Sensor.Temperature': '18', 'Sensor.Humidity': '68',
    'Conditions.Description': 'Partly cloudy', 'Sensor.Wind.Speed': '12', 'Sensor.Pressure': '1016',
    'Sensor.Precipitation.Rain': '0'
};
for (let day = 1; day <= 3; day++) {
    const prefix = 'Conditions.Forecast.' + day + '.';
    weatherFields[prefix + 'Timestamp'] = String(Date.now() + day * 86400000);
    weatherFields[prefix + 'Temperature'] = String(17 + day);
    weatherFields[prefix + 'IconType'] = ['02d', '10d', '01d'][day - 1];
}
addModule('weather', 'Local weather', 'Sensor', weatherFields, 'HomeAutomation.HomeGenie.Automation');
addModule('power', 'Power', 'Sensor', {'Meter.Watts': '124', 'EnergyMonitor.WattLoad': '124'}, 'HomeAutomation.EnergyMonitor');
addModule('switch', 'Outlet', 'Switch', {'Status.Level': '0', 'Meter.Watts': '0'});
addModule('alarm', 'Alarm', 'Switch', {'Status.Level': '0', 'HomeGenie.SecurityArmed': 'Disarmed'});
for (let i = 1; i <= 2; i++) {
    addModule(String(i), 'Camera ' + i, 'VideoInput', {'VideoInput.ImageFeed': 'demo'}, 'Media.Video');
    addModule('contact' + i, 'Contact ' + i, 'DoorWindow', {'Sensor.DoorWindow': '0'});
    addModule('shutter' + i, 'Shutter ' + i, 'Shutter', {'Status.Level': '0.5'});
}
addModule('motion', 'Motion', 'Sensor', {'Sensor.MotionDetect': '0'});
addModule('thermostat', 'Thermostat', 'Thermostat', {
    'Thermostat.Mode': 'Heat', 'Thermostat.SetPoint.Heating': '21', 'Thermostat.SetPoint.Cooling': '24'
});
addModule('scene', 'Scene', 'Program', {});
addModule('dashboard', 'Dashboard', 'Generic', {});
addModule('tank', 'Rainwater', 'Sensor', {'Sensor.WaterLevel': '68'});
addModule('mini', 'LED Matrix', 'Sensor', {
    'LED.count': '256', 'LED.rows': '16', 'LED.vert': 'false', 'Status.Level': '0.8',
    }, 'HomeAutomation.HomeGenie');
addModule('C1', 'Smart Light', 'Color', {
    'Status.Level': '0.8', 'Status.ColorHsb': '0.53,0.85,0.8', 'FX.Style': 'Solid',
    'Widget.OptionField.FX.Style': 'select:Effect:Solid|Rainbow|Twinkle'
}, 'HomeAutomation.HomeGenie');
for (const axis of ['MT1', 'ST1']) {
    addModule(axis, axis, 'Motor', {'Widget.Preference.AutoHome': 'true', 'Status.Level': '0.5'}, 'Automation.Components');
}
addModule('1000', 'News Publisher', 'Program', {}, 'HomeAutomation.HomeGenie.Automation');

// Resolve the same boundModules declarations used by the dashboard hosts.
function bindRoles(roles) {
    const used = new Set();
    const bindings = Object.create(null);
    for (const [role, spec] of Object.entries(roles)) {
        const types = filterValues(spec.typeFilter);
        const fields = filterValues(spec.fieldFilter);
        const domains = filterValues(spec.includeDomains);
        const exclude = filterValues(spec.excludeDomains);
        let best = -1;
        for (const [id, module] of Object.entries(trialModules)) {
            const domain = module.domain.toLowerCase();
            if (types.length && !types.includes(module.type.toLowerCase())) continue;
            if ((domains.length && !domains.includes(domain)) || exclude.includes(domain)) continue;
            const keys = Object.keys(module.fields).map(key => key.toLowerCase());
            const hits = fields.filter(f => keys.includes(f)).length;
            if (fields.length && hits === 0) continue;
            const score = hits * 10 + (role === id ? 3 : 0) + (used.has(id) ? 0 : 1)
                + (fields.length === 1 && fields[0].startsWith('sensor.') && id === 'climate' ? 2 : 0);
            if (score > best) {
                best = score;
                bindings[role] = id;
            }
        }
        used.add(bindings[role]);
    }
    return bindings;
}

async function localApi(path, data, options) {
    if (Object.hasOwn(responses, path)) return responses[path];
    const news = 'System.Utility/RadioVulkan/News.';
    if (path.startsWith(news)) return radioRequest(path.slice(news.length));
    let id = options?.module?.address;
    if (!trialModules[id]) return;
    if (path.endsWith('/Config/Modules.List')) return [];
    if (path.endsWith('/Automation/Script.Run')) return {ResponseText: 'OK'};
    const match = path.match(/Modules\.Parameter(Get|Set)\/[^/]+\/[^/]+\/([\w.]+)(?:\/(.*))?$/);
    if (match) {
        const [, action, field, value] = match;
        const address = match[0].split('/')[2];
        if (trialModules[address]) id = address;
        if (action === 'Set') bridge.setFieldValue(id, field, decodeURIComponent(value || ''));
        return {Name: field, Value: trialModules[id].fields[field] ?? ''};
    }
    if (path.includes('/Control.Level/')) {
        const axis = path.split('/').at(-3);
        if (trialModules[axis]) id = axis;
        const level = Number(path.split('/').pop());
        if (Number.isFinite(level)) {
            bridge.setFieldValue(id, 'Status.Level', level / 100);
            return {ResponseText: "OK"};
        }
    }
}

function chooseColor(color = '#ffffff') {
    return new Promise(resolve => {
        const input = document.createElement('input');
        input.type = 'color';
        input.value = color;
        const finish = value => { input.remove(); resolve(value); };
        input.onchange = () => finish(input.value);
        input.oncancel = () => finish(null);
        input.hidden = true;
        document.body.append(input);
        input.click();
    });
}

// Keep scores and widget preferences inside this frame, including on opaque origins.
for (const name of ['localStorage', 'sessionStorage']) {
    const values = new Map();
    Object.defineProperty(window, name, {value: {
        get length() { return values.size; },
        key: index => [...values.keys()][index] ?? null,
        getItem: key => values.get(String(key)) ?? null,
        setItem: (key, value) => { values.set(String(key), String(value)); },
        removeItem: key => { values.delete(String(key)); },
        clear: () => values.clear()
    }});
}

const responses = {
    'HomeAutomation.HomeGenie/Automation/Programs.Implements/@Multimedia:NewsPublisher': [{
        Program: {Domain: trialModules['1000'].domain, Address: '1000', IsEnabled: true},
        ImplementedInterface: {ApiUrl: 'System.Utility/RadioVulkan'}
    }],
    'System.Utility/RadioVulkan/News.Status': {
        state: 'idle', dependencies: {ready: false, voiceReady: true}, message: 'Local demo'
    },
    'System.Utility/RadioVulkan/News.Sources': {sources: []}
};

let demoEdition, audioFolder;
async function radioRequest(path) {
    if (!demoEdition) {
        const lang = new URLSearchParams(location.search).get('lang');
        audioFolder = lang && lang !== 'en' && /^[a-z]{2}(-[A-Z]{2})?$/.test(lang) ? lang + '/' : '';
        const response = await fetch('radio/' + audioFolder + 'edition.json');
        if (!response.ok) throw new Error('Edition unavailable');
        demoEdition = await response.json();
        parent.postMessage({type: 'playground', state: 'audio-language'}, location.origin);
    }
    const {day, tracks} = demoEdition;
    if (path === 'Editions') return {editions: [day]};
    if (path === 'Edition/' + day) return demoEdition;
    for (const track of tracks) {
        for (const kind of ['Audio', 'Image']) {
            const file = track[kind.toLowerCase()];
            if (path !== kind + '/' + day + '/' + file) continue;
            const response = await fetch('radio/' + (kind === 'Audio' ? audioFolder : '') + file);
            if (!response.ok) throw new Error('Sample unavailable');
            return response.blob();
        }
    }
    throw new Error('Unavailable in the demo');
}
