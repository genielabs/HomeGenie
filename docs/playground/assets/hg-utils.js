window.utils = {
    format: {
      fieldValue: function(field) {
        if (!field || field.value === undefined || field.value === null) return '';
        const val = field.value;
        if (typeof val === 'number' || typeof val === 'string' && val.trim() !== '') {
            const number = typeof val === 'number' ? val : Number(val.trim().replace(',', '.'));
            if (Number.isFinite(number)) {
                const fahrenheit = /(?:^|\.)Temperature(?:\.|$)/.test(field.key)
                    && window.utils.preferences.units.temperature === 'F';
                const display = fahrenheit ? number * 9 / 5 + 32 : number;
                return display.toLocaleString(undefined, {maximumFractionDigits: fahrenheit ? 0 : 1});
            }
        }
        return String(val);
      },
      fieldName: function(field) {
        if (!field || !field.key) return '';
        const parts = field.key.split('.');
        return parts.length > 1 ? parts[parts.length - 1] : field.key;
      }
    },
    filter: {
      stripHTML: function(s) {
        if (!s) return '';
        return s.replace(/<[^>]*>?/gm, '');
      }
    },
    preferences: {
      ui: {
        theme: 'dark',
        drawer: { open: false },
        language: 'it'
      },
      units: {
        current: 'A',
        digital: 'MB',
        energy: 'kWh',
        illuminance: 'lx',
        power: 'W',
        pressure: 'mbar',
        speed: 'km/h',
        temperature: document.currentScript?.dataset.temperatureUnit || 'C',
        voltage: 'V'
      }
    },
    ui: {
      notify: function(title, message, options) {
        console.log('NOTIFY:', title, message);
        // TODO: ...
      },
      tooltip: function(message, options) {
        console.log('TOOLTIP:', message);
        // TODO: ...
      }
    },
    convert: window.converter
};
