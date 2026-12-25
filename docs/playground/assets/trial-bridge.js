// Each preview owns a disposable snapshot of the local connector's demo modules.
(() => {
    const modules = new Map(Object.entries(trialModules));
    const timestamps = new Map();
    const lastBrightness = new Map();
    const started = Date.now();
    function address(reference) {
        if (typeof reference === 'string' && reference.includes(':')) {
            const id = reference.split(':').pop();
            if (reference === modules.get(id)?.domain + ':' + id) return id;
        }
        if (reference === 'Media.Video:1' || reference === 'Media.Video:2')
            return reference.slice('Media.Video:'.length);
        if (reference === 'HomeAutomation.HomeGenie.Automation:34') return 'weather';
        return reference === '' ? 'dashboard' : String(reference).replace(/^HomeGenie\.Local\.Trial:/, '');
    }
    function read(reference, key) {
        const id = address(reference);
        const fields = modules.get(id)?.fields;
        if (!fields || !Object.prototype.hasOwnProperty.call(fields, key)) return null;
        return {key, value: fields[key], timestamp: timestamps.get(id + ':' + key) ?? started};
    }
    function write(reference, key, value) {
        const id = address(reference);
        const module = modules.get(id);
        if (!module || !key || ['constructor','__proto__','prototype'].includes(key)) return;
        // Also remember the level when the slider or a simulated field update turns a light off.
        if (key === 'Status.Level' && Number(value) === 0 &&
            (module.type === 'Dimmer' || module.type === 'Color')) {
            const previous = Number(module.fields[key]);
            if (previous > 0 && previous <= 1) lastBrightness.set(id, previous);
        }
        module.fields[key] = String(value);
        timestamps.set(id + ':' + key, Date.now());
        const field = read(id, key);
        window.onFieldUpdate?.(id, field);
        window.onFieldUpdate?.('HomeGenie.Local.Trial:' + id, field);
        if (id === 'weather') window.onFieldUpdate?.('HomeAutomation.HomeGenie.Automation:34', field);
    }
    const ratedWatts = {light1: 9, light2: 7, light3: 12, light4: 8, switch: 65};
    const minute = 60000;
    const day = 1440 * minute;
    const devices = Object.keys(ratedWatts);
    const levels = new Map(devices.map(id => [id, [
        {time: started, level: Number(read(id, 'Status.Level')?.value || 0)}
    ]]));

    function rememberLevel(id, time) {
        const changes = levels.get(id);
        const level = Number(read(id, 'Status.Level').value);
        const last = changes[changes.length - 1];
        if (last.level === level) return;
        // Keep the last known level at the start of the window.
        if (last.time === time) last.level = level;
        else changes.push({time, level});
        while (changes.length > 1 && changes[1].time <= time - day) changes.shift();
    }

    function usage(id, time, hour) {
        if (time < started) {
            const i = devices.indexOf(id);
            if (id === 'switch') return hour >= 7 && hour < 22 && hour % 3 < 0.7 ? 1 : 0;
            return (hour >= 6.5 + i / 5 && hour < 8 + i / 4)
                || (hour >= 17 + i / 2 && hour < 23 - i / 3) ? 1 : 0;
        }
        const changes = levels.get(id);
        let lo = 0, hi = changes.length;
        while (lo + 1 < hi) {
            const mid = (lo + hi) >>> 1;
            if (changes[mid].time <= time) lo = mid;
            else hi = mid;
        }
        return changes[lo].level;
    }

    function simulatedValue(id, field, time) {
        const date = new Date(time);
        const hour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
        const phase = Math.PI * (hour - 9) / 12;
        const ripple = Math.sin(time / 830000);
        const oneDecimal = value => Math.round(value * 10) / 10;
        const watts = device => oneDecimal(ratedWatts[device] * usage(device, time, hour) * (1 + 0.035 * ripple));
        if (field === 'Meter.Watts' && levels.has(id)) return watts(id);
        if (id === 'power' && (field === 'Meter.Watts' || field === 'EnergyMonitor.WattLoad')) {
            // Standby, refrigerator cycles, breakfast and evening cooking, plus the visible devices.
            let total = 83 + 4 * ripple + (Math.floor(time / minute) % 43 < 13 ? 58 : 0);
            for (const [peak, duration, load] of [[7.6, 0.16, 720], [12.7, 0.35, 480], [19.4, 0.42, 910]])
                total += load * Math.exp(-((hour - peak) ** 2) / (2 * duration ** 2));
            for (const device of devices) total += watts(device);
            return oneDecimal(total);
        }
        if (id === 'climate' || id === 'weather') {
            const outside = id === 'weather';
            if (field === 'Sensor.Temperature') return oneDecimal((outside ? 17 : 21) + (outside ? 4 : 1.3) * Math.sin(phase) + 0.2 * ripple);
            if (field === 'Sensor.Humidity') return oneDecimal((outside ? 67 : 48) - (outside ? 12 : 4) * Math.sin(phase) - ripple);
            if (!outside && field === 'Sensor.Luminance') return Math.round(8 + 505 * Math.max(0, Math.sin(Math.PI * (hour - 6) / 13)));
        }
        return null;
    }

    function updatePower(time) {
        for (const id of devices) write(id, 'Meter.Watts', simulatedValue(id, 'Meter.Watts', time));
        const total = simulatedValue('power', 'Meter.Watts', time);
        write('power', 'Meter.Watts', total);
        write('power', 'EnergyMonitor.WattLoad', total);
    }

    function updateClimate(id, time) {
        const fields = ['Sensor.Temperature', 'Sensor.Humidity'];
        if (id === 'climate') fields.push('Sensor.Luminance');
        for (const field of fields) write(id, field, simulatedValue(id, field, time));
    }

    function history(reference, field, start, end, width) {
        const now = Date.now();
        start = Math.max(start, now - day);
        end = Math.min(end, now);
        const id = address(reference);
        const current = read(id, field);
        if (start > end || width < 1 || !current || simulatedValue(id, field, end) == null) return [];
        const sample = time => ({
            UnixTimestamp: time,
            Value: simulatedValue(id, field, time)
        });
        if (width === 1 || start === end) return [sample(end)];
        const rows = [sample(start)];
        if (width > 2) {
            const stride = Math.max(1, Math.ceil((end - start) / ((width - 2) * minute))) * minute;
            for (let t = (Math.floor(start / stride) + 1) * stride; t < end; t += stride) rows.push(sample(t));
        }
        rows.push(sample(end));
        return rows;
    }
    function command(reference, name, value) {
        const id = address(reference);
        const device = modules.get(id);
        if (!device) return false;
        const old = Number(read(reference, 'Status.Level')?.value || 0);
        const onLevel = device.type === 'Dimmer' || device.type === 'Color'
            ? (old > 0 ? old : lastBrightness.get(id) ?? 1) : 1;
        switch (name) {
            case 'Control.On': write(reference, 'Status.Level', onLevel); break;
            case 'Shutter.Open': write(reference, 'Status.Level', 1); break;
            case 'Control.Off': case 'Shutter.Close': write(reference, 'Status.Level', 0); break;
            case 'Control.ArmHome': case 'Control.ArmAway': case 'Control.Disarm':
                write(reference, 'HomeGenie.SecurityArmed', name === 'Control.ArmHome' ? 'Home' :
                    name === 'Control.ArmAway' ? 'Away' : 'Disarmed');
                write(reference, 'Status.Level', name === 'Control.Disarm' ? 0 : 1);
                break;
            case 'Control.Toggle': write(reference, 'Status.Level', old > 0 ? 0 : onLevel); break;
            case 'Control.Level': write(reference, 'Status.Level', Math.max(0, Math.min(100, Number(value))) / 100); break;
            case 'Control.ColorHsb': write(reference, 'Status.ColorHsb', value); break;
            case 'Thermostat.ModeSet': write(reference, 'Thermostat.Mode', value); break;
            case 'Thermostat.SetPointSet': {
                const [mode, temperature] = value.split('/');
                write(reference, 'Thermostat.SetPoint.' + mode, temperature);
                break;
            }
            case 'Programs.Run': command('light1','Control.Toggle'); break;
            case 'Shutter.Stop': break;
            default: return false;
        }
        if (levels.has(address(reference))) {
            const now = Date.now();
            rememberLevel(address(reference), now);
            updatePower(now);
        }
        return true;
    }
    function reply(id, ok, result) {
        queueMicrotask(() => window.onWidgetControlResult(id, ok, ok ? 200 : 400, JSON.stringify(result)));
    }
    const bridgeUrl = document.currentScript.src;
    const cameraFrames = new Map();
    function cameraFrame(camera) {
        if (!cameraFrames.has(camera)) {
            const url = new URL('camera-' + camera + '.jpg', bridgeUrl);
            const frame = fetch(url).then(response => {
                if (!response.ok) throw new Error('Camera frame unavailable');
                return response.arrayBuffer();
            }).then(buffer => {
                let binary = '';
                for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
                return btoa(binary);
            }).catch(error => {
                cameraFrames.delete(camera);
                throw error;
            });
            cameraFrames.set(camera, frame);
        }
        return cameraFrames.get(camera);
    }
    const demo = {
        isModuleAvailable: reference => modules.has(address(reference)),
        getModuleData(reference) {
            const id = address(reference);
            const m = modules.get(id);
            return m ? JSON.stringify({Name:m.name, Domain:m.domain, Address:id, DeviceType:m.type,
                Properties:Object.entries(m.fields).map(([Name, Value]) => ({Name, Value}))}) : 'null';
        },
        getField: (ref, key) => JSON.stringify(read(ref, key)),
        setFieldValue: write,
        sendControl(ref, name, value, id) {
            const camera = address(ref);
            if (name === 'Camera.GetPicture' && modules.get(camera)?.type === 'VideoInput') {
                cameraFrame(camera).then(jpeg => reply(id, true, jpeg), () => reply(id, false, null));
            } else if (name === 'Events.List') reply(id, true, []);
            else reply(id, command(ref, name, value), {});
        },
        runProgram(ref, id) { reply(id, command(ref, 'Programs.Run'), {}); },
        sendStatisticsRequest(ref, field, start, end, width, filter, id) {
            reply(id, true, history(ref, field, start, end, width));
        },
    };
    window.demoBridge = demo;
    let timer;
    let lastWeather = started;
    function tick() {
        const now = Date.now();
        const t = (now - started) / 30000;
        updatePower(now);
        updateClimate('climate', now);
        write('motion', 'Sensor.MotionDetect', Math.floor(t) % 2);
        write('contact1', 'Sensor.DoorWindow', Math.floor(t / 2) % 2);
        if (now - lastWeather >= 60000) {
            lastWeather = now;
            updateClimate('weather', now);
            write('weather', 'Conditions.IconType', ['10d', '02d', '01d'][Math.floor(t / 10) % 3]);
            write('weather', 'Conditions.Timestamp', now);
        }
    }
    function stop() { clearInterval(timer); timer = undefined; }
    function syncTimer() {
        if (document.hidden) stop();
        else if (timer === undefined) timer = setInterval(tick, 30000);
    }
    document.addEventListener('visibilitychange', syncTimer);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', syncTimer);
    updatePower(started);
    updateClimate('climate', started);
    updateClimate('weather', started);
    syncTimer();
})();
