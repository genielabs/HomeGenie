// Browser adapter based on Panel's hg-widget.js. No native or network command transport.
const bridge = window.demoBridge;
// The simulator follows the browser independently of the English catalog and audio picker.
const preferredLanguages = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
document.documentElement.lang = preferredLanguages[0];
window.utils.preferences.ui.language = preferredLanguages[0];
const widgetLocales = new Set();
for (const tag of preferredLanguages) {
    const widgetLanguage = tag.toLowerCase();
    const language = widgetLanguage.split('-')[0];
    widgetLocales.add(widgetLanguage).add(language);
    if (language === 'zh') widgetLocales.add(/-(hant|tw|hk|mo)(-|$)/.test(widgetLanguage) ? 'zh-tw' : 'zh-cn');
    if (language === 'nb' || language === 'nn') widgetLocales.add('no');
    if (language === 'iw') widgetLocales.add('he');
    if (language === 'fil') widgetLocales.add('tl');
}
widgetLocales.add('en');
const standardRoleLabel = /^(light|scene)_[1-5]$/;
const translationRequests = new Map();
function loadTranslations(url) {
    if (!translationRequests.has(url)) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const request = fetch(url, {signal: controller.signal})
            .then(response => response.ok ? response.json() : {})
            .catch(() => ({}))
            .finally(() => clearTimeout(timer));
        translationRequests.set(url, request);
    }
    return translationRequests.get(url);
}

function widgetCatalog(component) {
    const url = new URL(component, document.baseURI);
    if (url.origin !== location.origin || !url.pathname.startsWith(new URL('../widgets/', document.baseURI).pathname)) return Promise.resolve({});
    url.pathname += '.i18n.json';
    url.search = '';
    url.hash = '';
    return loadTranslations(url.href);
}

function translatedString(catalog, key, fallback = key) {
    for (const locale of widgetLocales) {
        const messages = catalog?.[locale];
        if (messages && Object.prototype.hasOwnProperty.call(messages, key) && typeof messages[key] === 'string') {
            return messages[key];
        }
    }
    return fallback;
}
const modules = new Map();
const snapshots = new Map();
const subscriptions = new Map();
const moduleReferences = new WeakMap();
const pendingCommands = new Map();
let nextRequestId = 0;
const runProgramCommand = Symbol('runProgram');

function decimalValue(value) {
    if (value == null || String(value).trim() === '') return NaN;
    return Number(String(value).replace(',', '.'));
}

window.onFieldUpdate = (reference, field) => {
    snapshots.get(reference)?.fields.set(field.key, field);
    for (const {key, callback} of subscriptions.get(reference) || []) {
        if (key == null || key === field.key) {
            callback({...field, decimalValue: decimalValue(field.value)});
        }
    }
};

window.onWidgetControlResult = (id, success, code, body) => {
    const finish = pendingCommands.get(id);
    if (!finish) return;
    let response = body;
    try { response = JSON.parse(body); } catch { /* Text response */ }
    // WebSocket receipts have no HTTP status; the native callback carries the outcome.
    finish(success, {code: code === 0 ? undefined : code, response});
};

function statisticsPoints(response) {
    const parsed = typeof response === 'string' ? JSON.parse(response) : response;
    const samples = parsed?.History ?? parsed;
    if (!Array.isArray(samples)) throw new Error('Invalid statistics response.');
    return samples
        .filter(sample => Number.isFinite(sample?.UnixTimestamp) && Number.isFinite(sample?.Value))
        .map(sample => ({x: sample.UnixTimestamp, y: sample.Value}));
}

// Dispatch immediately, including for widgets that use a command without subscribing.
function widgetRequest(dispatch, transform, cleanups, timeoutMs = 15000) {
    const id = ++nextRequestId;
    const observers = new Set();
    let result;
    const deliver = observer => {
        if (result.success) {
            observer.next?.(result.value);
            observer.complete?.();
        } else {
            observer.error?.(result.value);
        }
    };
    const finish = (success, value) => {
        clearTimeout(timer);
        pendingCommands.delete(id);
        if (cleanups) cleanups.delete(cancel);
        if (success && transform) {
            try {
                value = transform(value);
            } catch (error) {
                success = false;
                value = error;
            }
        }
        result = {success, value};
        const listeners = [...observers];
        observers.clear();
        for (const observer of listeners) deliver(observer);
    };
    const cancel = () => {
        observers.clear();
        finish(false, new Error('Widget disposed.'));
    };
    const timer = setTimeout(() => finish(false, new Error('Widget request timed out.')), timeoutMs);
    pendingCommands.set(id, finish);
    cleanups?.add(cancel);
    try {
        dispatch(id, finish);
    } catch (error) {
        finish(false, error);
    }
    return {
        subscribe(observer) {
            if (typeof observer === 'function') observer = {next: observer};
            if (result) deliver(observer);
            else observers.add(observer);
            return {unsubscribe: () => observers.delete(observer)};
        }
    };
}

function securityEvents(reference, rows) {
    if (!Array.isArray(rows)) throw new Error('Invalid security events response.');
    const source = reference?.startsWith('panel-module:/') ? reference.split('/')[1] : '';
    return rows.flatMap(row => {
        const address = row?.Source ?? row?.Address;
        const key = row?.Property ?? row?.Parameter;
        const timestamp = Number(row?.UnixTimestamp) || Date.parse(row?.Timestamp);
        if (!row?.Domain || address == null || !key || !Number.isFinite(timestamp)) return [];
        const id = source ? 'panel-module:/' + source + '/' + encodeURIComponent(row.Domain) + '/' + encodeURIComponent(address)
            : row.Domain + ':' + address;
        const module = moduleFor(id) || {name: row.Description || id};
        return [{module, field: {key, value: row.Value, timestamp}}];
    });
}

function sendControl(reference, command, options) {
    const statistics = command === 'Statistics.Field.GetData';
    return widgetRequest((id, finish) => {
        if (statistics) {
            const {field, rangeStart, rangeEnd, chartWidth, dataApi, dataFilter, storage} = options ?? {};
            if (typeof field !== 'string' || !field.trim()
                || !Number.isSafeInteger(rangeStart) || !Number.isSafeInteger(rangeEnd)
                || rangeStart < 0 || rangeEnd <= rangeStart
                || !Number.isInteger(chartWidth) || chartWidth < 1 || chartWidth > 2147483647
                || (dataApi && dataApi !== 'DataProcessing.Filters/Series')
                || (dataFilter != null && typeof dataFilter !== 'string') || storage) {
                finish(false, new Error('Unsupported statistics options.'));
            } else {
                bridge.sendStatisticsRequest(reference, field, rangeStart, rangeEnd, chartWidth,
                    dataApi ? dataFilter || 'RawData' : '', id);
            }
        } else if (command === runProgramCommand) {
            if (reference == null || !bridge.runProgram) finish(false, new Error('HomeGenie program required.'));
            else bridge.runProgram(reference, id);
        } else if (options != null && typeof options === 'object') {
            finish(false, new Error('This module command requires options not supported in this demo.'));
        } else {
            bridge.sendControl(reference, command, options == null ? '' : String(options), id);
        }
    }, statistics ? value => statisticsPoints(value.response)
        : command === 'Events.List' ? value => securityEvents(reference, value.response) : null);
}

function moduleFor(reference) {
    if (modules.has(reference)) return modules.get(reference);
    const data = JSON.parse(bridge.getModuleData(reference) || 'null');
    if (!data) return null;
    // Repeated reads during one render share a single synchronous bridge call.
    function currentSnapshot() {
        let snapshot = snapshots.get(reference);
        if (!snapshot) {
            snapshot = {fields: new Map()};
            snapshots.set(reference, snapshot);
            Promise.resolve().then(() => snapshots.delete(reference));
        }
        return snapshot;
    }
    function readField(key) {
        const fields = currentSnapshot().fields;
        if (!fields.has(key)) fields.set(key, JSON.parse(bridge.getField(reference, key)));
        return fields.get(key);
    }
    function writeField(key, value) {
        bridge.setFieldValue(reference, key, String(value));
        snapshots.get(reference)?.fields.delete(key);
    }
    const createField = key => {
        const field = {
            key,
            get value() { return readField(key)?.value ?? null; },
            set value(value) { writeField(key, value); },
            get decimalValue() {
                const value = decimalValue(this.value);
                return reference === '' && !Number.isFinite(value) ? 0 : value;
            },
            get timestamp() { return readField(key)?.timestamp ?? 0; },
            toString() { return String(this.value); }
        };
        moduleReferences.set(field, reference);
        return field;
    };
    const module = {
        data,
        id: reference || data.Domain + ':' + data.Address,
        name: data.Name,
        domain: data.Domain,
        address: data.Address,
        type: data.DeviceType,
        get isOnline() {
            const state = currentSnapshot();
            return state.online ?? (state.online = bridge.isModuleAvailable?.(reference) ?? true);
        },
        control: (command, options) => sendControl(reference, command, options),
        get fields() { return (data.Properties || []).map(field => createField(field.Name)); },
        field(key, value) {
            if (value === undefined) return createField(key);
            writeField(key, value);
            return this;
        }
    };
    moduleReferences.set(module, reference);
    modules.set(reference, module);
    return module;
}

function filterValues(filter) {
    return (typeof filter === 'string' ? filter : '').split(',')
        .map(value => value.trim().toLowerCase()).filter(value => value && value !== 'any');
}

const widgetEnvironments = new WeakMap();

const effectiveBindings = new WeakMap();
function resolveRole(settings, role, parent) {
    if (parent?.definesRole(role)) return parent.getBoundModule(role);
    if (!settings?.boundModules) return;
    if (!effectiveBindings.has(settings)) {
        effectiveBindings.set(settings, bindRoles(settings.boundModules));
    }
    const id = effectiveBindings.get(settings)[role];
    return id ? moduleFor(id) : undefined;
}

function mountWidget(host, component, options = {}, root, parent, reference = '') {
    const node = host.get ? host.get() : host;
    const cleanups = new Set();
    let settle;
    const ready = new Promise(resolve => { settle = resolve; });
    let controller;
    let disposed = false;
    const environment = {
        ready,
        reference,
        definesRole: role => Object.prototype.hasOwnProperty.call(controller?.settings?.boundModules || {}, role)
            || Boolean(parent?.definesRole(role)),
        getBoundModule: role => resolveRole(controller?.settings, role, parent)
    };
    widgetEnvironments.set(node, environment);


    node.classList.add('visible-on-ready');
    const shadow = root || node.shadowRoot;
    if (shadow instanceof ShadowRoot) {
        const style = document.createElement('style');
        style.textContent = `
            [z-load].visible-on-ready:not([z-ready="true"]) { opacity: 0; visibility: hidden; }
            [z-ready="true"].visible-on-ready { transition: var(--panel-widget-reveal); }`;
        shadow.appendChild(style);
        cleanups.add(() => style.remove());
    }
    zuix.loadComponent(host, component, null, {
        ...options,
        ...(root ? {container: root} : {}),
        controllerMembers: {
            resource(path) { return zuix.getResourcePath(component) + '/' + path; },

            setGameActive(active) { node.classList.toggle('playing', !!active); },
            getBoundDashboard() {},
            openDashboard: async () => false,
            canShowSettings: () => false,
            showSettings() {},
            configure() {},
            pickColor: chooseColor,
            get boundModule() { return reference == null ? undefined : moduleFor(reference); },
            getBoundModule(role) { return resolveRole(this.settings, role, parent); },
            runProgram: module => sendControl(disposed ? undefined : moduleReferences.get(module), runProgramCommand),
            getModule(id) { return typeof id === 'string' && id ? moduleFor(id) : undefined; },
            subscribe(target, callback) {
                const reference = moduleReferences.get(target);
                if (disposed || reference == null || typeof callback !== 'function') return;
                if (!subscriptions.has(reference)) subscriptions.set(reference, new Set());
                const listeners = subscriptions.get(reference);
                const listener = {key: target.key, callback};
                listeners.add(listener);
                const unsubscribe = () => {
                    listeners.delete(listener);
                    if (!listeners.size && subscriptions.get(reference) === listeners) subscriptions.delete(reference);
                    cleanups.delete(unsubscribe);
                };
                cleanups.add(unsubscribe);
                return {unsubscribe};
            },
            translate(key, {scope, fallback = key} = {}) {
                return {
                    subscribe(observer) {
                        let active = true;
                        const next = typeof observer === 'function' ? observer : value => observer.next?.(value);
                        const catalog = scope === 'widget' ? widgetCatalog(component) :
                            standardRoleLabel.test(key) ? loadTranslations('assets/standard-widget-labels.json') : Promise.resolve({});
                        catalog.then(messages => {
                            if (active && !disposed) next(translatedString(messages, key, fallback));
                        });
                        return {unsubscribe() { active = false; }};
                    }
                };
            },

            apiCall: (path, data, options) => widgetRequest((id, finish) => {
                localApi(path, data, options).then(result => {
                    if (result === undefined) finish(false, new Error('Requires a connected HomeGenie service.'));
                    else finish(true, {code: 200, response: result});
                }, error => finish(false, error));
            }, null, cleanups)
        },
        loaded(ctx) {
            controller = ctx.controller();
            if (!parent) node.dataset.size = controller?.settings?.defaultSize || '';
            if (!Object.prototype.hasOwnProperty.call(ctx['_'] || {}, 'bm')) {
                const declaringController = typeof controller?.declare === 'function' ? controller : ctx['_c'];
                declaringController?.declare('bm', environment.getBoundModule);
            }
        },

        ready(ctx) {
            settle(ctx);
            if (!parent) signal('ready');
        },
        error(error) {
            settle(undefined);
            console.error('Widget failed to load', component, error);
            if (!parent) signal('error');
        }
    });

    return () => {
        disposed = true;
        settle(undefined);
        for (const unsubscribe of cleanups) unsubscribe();
        widgetEnvironments.delete(node);
    };
}

function parentWidgetEnvironment(host) {
    for (let node = host.parentNode; node; node = node.parentNode || node.host) {
        const environment = widgetEnvironments.get(node);
        if (environment) return environment;
    }
}

if (!customElements.get('zx-widget')) {
    customElements.define('zx-widget', class extends HTMLElement {
        static mount(host, component, options, root) {
            const parent = parentWidgetEnvironment(host);
            if (!parent) return;
            let disposed = false;
            let cleanup;
            parent.ready.then(ctx => {
                if (disposed || !host.isConnected || !ctx) return;
                try {
                    let reference = parent.reference;
                    const explicit = host.hasAttribute(':module') || Object.prototype.hasOwnProperty.call(options, 'module');
                    if (explicit) {
                        const module = host.hasAttribute(':module')
                            ? zuix.runScriptlet('(' + host.getAttribute(':module') + ')', zuix.$(host), zuix.$(ctx.view()))
                            : options.module;
                        reference = typeof module === 'string' ? module : moduleReferences.get(module) ?? module?.id ?? null;
                        if (reference === '' && typeof module === 'string') reference = null;
                        host.removeAttribute(':module');
                    }
                    const childOptions = {...options};
                    delete childOptions.module;
                    cleanup = mountWidget(host, component, childOptions, root, parent, reference);
                } catch (error) {
                    console.error('Could not initialize embedded widget', component, error);
                }
            });
            return {dispose() { disposed = true; cleanup?.(); }};
        }
    });
}
