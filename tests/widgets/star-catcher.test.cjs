const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');
const catalogRoot = path.join(__dirname, '../../docs/widgets');
const repository = JSON.parse(fs.readFileSync(path.join(catalogRoot, 'index.json'), 'utf8'));
const entry = repository.widgets.find(widget => widget.id === 'star-catcher');
const folder = process.env.STAR_CATCHER_PACKAGE || path.join(catalogRoot, entry.base);
const source = fs.readFileSync(path.join(folder, 'game.js'), 'utf8');
const translations = JSON.parse(fs.readFileSync(path.join(folder, 'game.i18n.json'), 'utf8'));
const Game = vm.runInNewContext(source + '\nStarCatcherController', {ControllerInstance: class {}});

test('all repository languages include the complete game UI and score placeholders', () => {
    const keys = Object.keys(new Game().ui).sort();
    assert.deepEqual(Object.keys(translations).sort(), Object.keys(entry.description).sort());
    for (const [locale, text] of Object.entries(translations)) {
        assert.deepEqual(Object.keys(text).sort(), keys, locale);
        assert.ok(Object.values(text).every(value => typeof value === 'string' && value.trim()), locale);
        for (const token of ['{score}', '{best}']) assert.ok(text.round_summary.includes(token), locale + token);
    }
});

test('the game-over screen uses translations and saves a score that includes bonus points', () => {
    const game = new Game();
    Object.assign(game, {
        ui: translations.it, _score: 7, _best: 3,
        _overlayTitle: {}, _overlaySubtitle: {}, _startBtn: {},
        _overlay: {classList: {remove() {}}}, _renderHud() {}, _playTone() {},
        _saveBest(value) {this.saved = value;}
    });
    game._endGame();
    assert.equal(game._state, 'gameover');
    assert.equal(game.saved, 7);
    assert.equal(game._overlayTitle.textContent, 'La notte è finita');
    assert.equal(game._overlaySubtitle.textContent, 'Punteggio: 7. Record: 7.');
    assert.equal(game._startBtn.textContent, 'Gioca ancora');
});

test('muting prevents game effects from creating audio nodes', () => {
    const game = new Game();
    let created = 0;
    game._audioCtx = {createOscillator() {created++; throw new Error('Muted audio must not run');}};
    game._soundEnabled = false;
    game._playTone(587.33, .11, 'sine', .08, 880);
    assert.equal(created, 0);
});

test('the published package contains every declared file and its preview', () => {
    if (process.env.STAR_CATCHER_PACKAGE) return;
    for (const file of [...entry.files, entry.preview]) assert.ok(fs.statSync(path.join(folder, file)).size > 0, file);
    assert.equal(entry.dashboard, true);
    assert.equal(new Game().settings.defaultSize, 'dashboard');
});
