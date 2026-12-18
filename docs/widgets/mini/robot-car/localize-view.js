// Called before the controller populates the template with module names or readings.
export async function localizeView(widget, view) {
  const english = widget.ui;
  const entries = await Promise.all(Object.entries(english).map(([key, fallback]) =>
    new Promise(resolve => widget.translate(key, {scope: 'widget', fallback}).subscribe({
      next: value => resolve([key, typeof value === 'string' && value ? value : fallback]),
      error: () => resolve([key, fallback]),
      complete: () => resolve([key, fallback])
    }))
  ));
  if (widget.localeDisposed) return;
  widget.ui = Object.fromEntries(entries);
  const bySource = new Map(entries.map(([key, value]) => [english[key], value]));
  for (const element of [view, ...view.querySelectorAll('*')]) {
    for (const attr of ['title', 'aria-label', 'alt', 'placeholder']) {
      const source = element.getAttribute(attr);
      if (bySource.has(source)) element.setAttribute(attr, bySource.get(source));
    }
    for (const child of element.childNodes) {
      if (child.nodeType !== Node.TEXT_NODE) continue;
      const source = child.textContent.trim();
      if (bySource.has(source)) child.textContent = child.textContent.replace(source, () => bySource.get(source));
    }
  }
}
