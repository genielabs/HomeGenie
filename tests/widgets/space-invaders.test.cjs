const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '../../docs/widgets');
const folder = process.env.INVADERS_PACKAGE || path.join(root,
    JSON.parse(fs.readFileSync(path.join(root, 'index.json'))).widgets.find(w => w.id === 'space-invaders-3d').base);
const source = fs.readFileSync(path.join(folder, 'game.js'), 'utf8');

function setup() {
    let time = 0;
    const events = {addEventListener() {}};
    const Game = vm.runInNewContext(source + '\nSpaceInvaders3D', {
        ControllerInstance: class {}, window: events, document: events, performance: {now: () => time}
    });
    const surface = {setPointerCapture() {}, getBoundingClientRect: () => ({left: 0, width: 220})};
    const game = new Game();
    game.field = () => ({get: () => surface});
    game.state.playing = true;
    game.player = {position: {x: 0, y: 0}};
    game.three = {BoxGeometry: class {}, MeshBasicMaterial: class {}, Mesh: class {
        position = {copy(p) { Object.assign(this, p); }};
    }};
    game.scene = {add() {}};
    game.setupPointerControls(surface);
    return {game, surface, advance(ms) { time += ms; }};
}

function finger(id, x) {
    return {pointerId: id, isPrimary: id === 1, clientX: x, button: 0, pointerType: 'touch'};
}

test('a second finger fires from the ship while the first keeps steering', () => {
    const {game, surface} = setup();
    surface.onpointerdown(finger(1, 150));
    game.movePlayer(finger(1, 170));
    assert.equal(game.player.position.x, 10);
    surface.onpointerdown(finger(2, 35));
    assert.equal(game.playerBullets.length, 2);
    assert.equal(game.playerBullets[1].mesh.position.x, 10);
    game.movePlayer(finger(2, 95));
    assert.equal(game.player.position.x, 10);
    surface.onpointerup(finger(2, 95));
    surface.onlostpointercapture(finger(2, 95));
    game.movePlayer(finger(1, 160));
    assert.equal(game.player.position.x, 5);
    surface.onpointerdown(finger(3, 10));
    surface.onpointerdown(finger(4, 20));
    assert.equal(game.playerBullets.length, game.config.maxPlayerBullets);
    surface.onpointercancel(finger(1, 160));
    game.movePlayer(finger(1, 220));
    assert.equal(game.player.position.x, 5);
});

test('tilt hold keeps its repeat interval and releasing the second finger does not stop it', () => {
    const {game, surface, advance} = setup();
    game.tiltEnabled = true;
    surface.onpointerdown(finger(1, 100));
    surface.onpointerdown(finger(2, 5));
    surface.onpointerup(finger(2, 5));
    assert.equal(game.controlPointer, 1);
    game.shootPlayer(true);
    assert.equal(game.playerBullets.length, 2);
    advance(200);
    game.shootPlayer(true);
    assert.equal(game.playerBullets.length, 3);
    surface.onpointerup(finger(1, 100));
    assert.equal(game.controlPointer, null);
});
