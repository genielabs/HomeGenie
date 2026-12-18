class AiGenieSetupWidget extends ControllerInstance {
  onCreate() {
    const fields = ['intro', 'guide', 'label', 'advanced', 'provider', 'about', 'details',
      'icon', 'status', 'configure', 'optional', 'feedback', 'retry'];
    this.key = 'ConfigureOptions.DefaultProvider';
    this.providers = [];
    this.fields = Object.fromEntries(fields.map(name => [name, this.field(name).get()]));
    this.messages = {};
    this.moduleSubscriptions = new Map();
    this.listeners = new AbortController();
    const {signal} = this.listeners;
    this.fields.advanced.addEventListener('click', () => this.openSettings(this.data?.SettingsModuleId), {signal});
    this.fields.configure.addEventListener('click', () => this.openSettings(this.current()?.ModuleId), {signal});
    this.fields.provider.addEventListener('change', () => this.saveProvider(this.fields.provider.value), {signal});
    this.fields.retry.addEventListener('click', () => this.loadProviders(), {signal});
    const defaults = {
      "intro": "Use your voice or type a message to control your home, schedule actions and create widgets and dashboards with AI Genie.",
      "configure": "Configure",
      "cloud": "Your requests go to the selected cloud service. Get a personal API key from the provider to use it. Charges may apply.",
      "local": "Lailama processes requests on your HomeGenie server. Your chat data stays on your local network.",
      "hasKey": "Key configured",
      "missingKey": "API key needed",
      "disabled": "Program disabled",
      "modelReady": "Model ready",
      "modelDownload": "Downloading model",
      "modelStarting": "Starting model",
      "modelError": "Model error",
      "modelSelected": "Model selected",
      "modelMissing": "Choose a model",
      "noProviders": "No providers installed.",
      "settings": "Settings",
      "settingsUnavailable": "The program settings are not available yet.",
      "loading": "Loading providers…",
      "listFailed": "Could not load the providers.",
      "retry": "Retry",
      "guide": "Choose the service that will respond to your requests. You can change it at any time.",
      "label": "Default provider",
      "advanced": "Advanced AI Genie settings",
      "edit": "Edit settings",
      "optional": "AI is optional. You can skip setup and still use simple commands such as “Which lights are on?”",
      "unavailable": "Provider unavailable",
      "saveFailed": "Could not save your choice. Please try again."
    };
    this.translations = Object.entries(defaults).map(([key, fallback]) =>
      this.translate(key, {scope: 'widget', fallback}).subscribe(message => {
        this.messages[key] = message;
        if (['intro', 'guide', 'label', 'optional', 'retry'].includes(key)) this.fields[key].textContent = message;
        if (key === 'advanced') {
          this.fields.advanced.title = message;
          this.fields.advanced.setAttribute('aria-label', message);
        }
        if (this.data) this.renderProviders();
      }));
    this.feedback = 'loading';
    this.loadProviders();
  }

  loadProviders() {
    this.request?.unsubscribe();
    clearTimeout(this.requestTimer);
    const receive = data => {
      clearTimeout(this.requestTimer);
      if (data?.Status === 'Ok') {
        this.data = data;
        this.settings = this.getModule(data.SettingsModuleId);
        this.providers = [
          ...data.LocalProviders.map(p => ({...p, local: true})),
          ...data.Providers.slice().sort((a, b) => a.Name.localeCompare(b.Name))
        ].map(p => ({...p, id: p.ModuleId.split(':').pop()}));
        this.watchPrograms([...this.providers, {ModuleId: data.SettingsModuleId}]);
        const selected = this.settings?.field(this.key)?.value;
        if (selected == null) {
          this.readSelection();
          return;
        }
        this.selected = String(selected);
        this.feedback = null;
      } else {
        this.feedback = 'listFailed';
      }
      this.renderProviders();
    };
    this.requestTimer = setTimeout(() => {
      this.request?.unsubscribe();
      receive(null);
    }, 12000);
    this.request = this.apiCall('System.Utility/AiGenie/Setup.Providers', undefined, {}).subscribe({
      next: ({response}) => receive(response),
      error: () => receive(null)
    });
    this.renderFeedback();
  }

  watchPrograms(providers) {
    for (const provider of providers) {
      const id = provider.ModuleId;
      if (!id || this.moduleSubscriptions.has(id)) continue;
      const module = this.getModule(id);
      if (!module) continue;
      const subscription = this.subscribe(module, field => {
        if (![this.key, 'Status.Init', 'Program.Status', 'ConfigureOptions.ApiKey', 'ConfigureOptions.ModelFile'].includes(field.key)) return;
        clearTimeout(this.refreshTimer);
        this.refreshTimer = setTimeout(() => this.loadProviders(), 200);
      });
      this.moduleSubscriptions.set(id, subscription);
    }
  }

  openSettings(id) {
    if (id && this.getModule(id)) {
      this.feedback = null;
      this.showSettings(id);
    } else {
      this.feedback = 'settingsUnavailable';
    }
    this.renderFeedback();
  }

  readSelection() {
    this.optionsRequest?.unsubscribe();
    clearTimeout(this.optionsTimer);
    const failed = () => {
      clearTimeout(this.optionsTimer);
      this.optionsRequest?.unsubscribe();
      this.feedback = 'settingsUnavailable';
      this.renderProviders();
    };
    const options = this.settings?.control('Options.Get');
    if (!options) return failed();
    this.optionsTimer = setTimeout(failed, 12000);
    this.optionsRequest = options.subscribe({
      next: result => {
        clearTimeout(this.optionsTimer);
        const field = result?.items?.find(item => item.field.key === this.key)?.field;
        if (!field) return failed();
        this.selected = String(field.value);
        this.feedback = null;
        this.renderProviders();
      },
      error: failed
    });
  }

  saveProvider(id) {
    if (this.saving || id === this.selected || !this.providers.some(p => p.id === id)) return;
    this.saving = true;
    this.feedback = null;
    this.renderProviders();
    const finish = ok => {
      clearTimeout(this.saveTimer);
      this.saving = false;
      if (ok) this.selected = id;
      else this.feedback = 'saveFailed';
      this.renderProviders();
    };
    this.saveTimer = setTimeout(() => {
      this.saveRequest?.unsubscribe();
      finish(false);
    }, 12000);
    const save = this.settings.control('Options.Set', {[this.key]: id});
    if (!save) return finish(false);
    this.saveRequest = save.subscribe({
      next: result => finish(result?.response?.Status === 'Ok'),
      error: () => finish(false)
    });
  }

  current() {
    return this.providers.find(p => p.id === this.selected);
  }

  state(p) {
    if (!p.Enabled) return 'disabled';
    if (!p.local) return p.HasKey ? 'hasKey' : 'missingKey';
    return {Ready: 'modelReady', Download: 'modelDownload', Starting: 'modelStarting',
      WarmingUp: 'modelStarting', Error: 'modelError'}[p.ModelState] || (p.HasModel ? 'modelSelected' : 'modelMissing');
  }

  renderProviders() {
    const f = this.fields, m = this.messages;
    const provider = this.current();
    const options = this.providers.map(p => new Option(p.Name + ' · ' + m[this.state(p)], p.id));
    if (!provider) {
      const empty = new Option(options.length ? m.unavailable : m.noProviders, '');
      empty.disabled = true;
      options.unshift(empty);
    }
    f.provider.replaceChildren(...options);
    f.provider.value = provider?.id || '';
    f.provider.disabled = !!this.saving || !this.settings || !this.providers.length;
    f.advanced.disabled = !!this.saving || !this.settings;
    f.details.hidden = !provider;
    if (provider) {
      const state = this.state(provider);
      f.about.textContent = provider.local ? m.local : m.cloud;
      f.status.textContent = m[state];
      f.icon.classList.toggle('warn', state === 'missingKey' || state === 'modelMissing');
      f.icon.textContent = {hasKey:'check_circle', modelReady:'check_circle', modelError:'error_outline',
        modelDownload:'downloading', modelStarting:'hourglass_top', missingKey:'vpn_key_alert'}[state] || 'info';
      f.configure.disabled = !!this.saving;
      f.configure.textContent = (provider.local ? provider.HasModel : provider.HasKey)
        ? m.edit : m.configure + ' ' + provider.Name;
    }
    this.renderFeedback();
  }

  renderFeedback() {
    this.fields.feedback.hidden = !this.feedback;
    this.fields.feedback.textContent = this.messages[this.feedback] || '';
    this.fields.retry.hidden = this.feedback !== 'listFailed' && this.feedback !== 'settingsUnavailable';
  }

  onDispose() {
    this.listeners?.abort();
    clearTimeout(this.optionsTimer);
    clearTimeout(this.saveTimer);
    this.optionsRequest?.unsubscribe();
    this.saveRequest?.unsubscribe();
    clearTimeout(this.requestTimer);
    clearTimeout(this.refreshTimer);
    this.request?.unsubscribe();
    this.moduleSubscriptions?.forEach(subscription => subscription.unsubscribe());
    this.translations?.forEach(subscription => subscription.unsubscribe());
  }
}
