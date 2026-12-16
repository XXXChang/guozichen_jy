const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/data/birthday-gifts.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/js/birthday-gifts.js'), 'utf8'), context);
const config = JSON.parse(JSON.stringify(context.window.BIRTHDAY_GIFTS));
const create = context.window.BirthdayGiftDraw.create;
const key = 'jy-gzc-birthday-gift';
const retryId = config.prizes.find(prize => prize.isRetry).id;

function memoryStorage() {
    const values = new Map();
    return {
        getItem: name => values.get(name) || null,
        setItem: (name, value) => values.set(name, value)
    };
}

let checks = 0;
function check(name, run) {
    run();
    checks++;
    console.log(`OK: ${name}`);
}

check('nine wheel sectors repeat two gifts followed by a retry', () => {
    assert.equal(config.prizes.length, 9);
    assert.deepEqual(config.prizes.map(prize => Boolean(prize.isRetry)),
        [false, false, true, false, false, true, false, false, true]);
    assert.deepEqual(config.prizes.filter(prize => !prize.isRetry).map(prize => prize.name),
        Array.from({ length: 6 }, (_, index) => `礼物${index + 1}`));
    assert.equal(new Set(config.prizes.map(prize => prize.id)).size, 9);
    assert.equal(config.surprisePrize.name, '超级神秘大箱子');
    assert.equal(config.surprisePrize.id, 'gift-mystery-box');
    assert.ok(!config.prizes.some(prize => prize.id === config.surprisePrize.id));
});

check('first two draws always return retry; third returns the mystery box', () => {
    const game = create(config, memoryStorage());
    assert.equal(game.read().surpriseUnlocked, false);
    assert.ok(game.draw().prize.isRetry);
    const second = game.draw();
    assert.ok(second.prize.isRetry);
    assert.equal(second.surpriseUnlocked, false);
    const third = game.draw();
    assert.equal(third.prize.id, config.surprisePrize.id);
    assert.equal(third.drawNumber, 3);
    assert.equal(third.isSurprise, true);
    assert.equal(third.surpriseUnlocked, true);
    assert.equal(third.remaining, 0);
    assert.equal(game.draw().added, false);
    assert.equal(game.read().history.length, 3);
});

check('refreshing after each draw preserves the count and results', () => {
    const storage = memoryStorage();
    create(config, storage).draw();
    const next = create(config, storage);
    assert.equal(next.read().history.length, 1);
    next.draw();
    const third = create(config, storage);
    assert.equal(third.read().history.length, 2);
    third.draw();
    const done = create(config, storage).read();
    assert.equal(done.lastPrize.id, config.surprisePrize.id);
    assert.equal(done.remaining, 0);
});

check('the previous wheel keeps its draw count and converts a completed prize to the box', () => {
    const oldConfig = { ...config, surprisePrize: { id: 'gift-all', name: '以上全部选项' } };
    for (let draws = 1; draws <= 3; draws++) {
        const storage = memoryStorage();
        const oldGame = create(oldConfig, storage);
        for (let i = 0; i < draws; i++) oldGame.draw();
        const game = create(config, storage);
        const restored = game.read();
        assert.equal(restored.remaining, 3 - draws);
        assert.equal(restored.surpriseUnlocked, draws === 3);
        if (draws === 3) {
            assert.equal(restored.lastPrize.name, '超级神秘大箱子');
            assert.equal(game.draw().added, false);
        } else {
            assert.equal(restored.lastPrize.id, oldGame.read().lastPrize.id);
            assert.equal(game.draw().drawNumber, draws + 1);
        }
    }
});

check('a previous single-draw record is retained as the first draw', () => {
    const storage = memoryStorage();
    storage.setItem(key, JSON.stringify({
        signature: JSON.stringify([config.version, config.prizes]),
        prizeId: retryId
    }));
    const game = create(config, storage);
    assert.equal(game.read().history.length, 1);
    assert.equal(game.read().lastPrize.id, retryId);
    assert.equal(game.draw().drawNumber, 2);
    assert.equal(game.draw().prize.id, config.surprisePrize.id);
});

check('an interrupted animation already has a saved result', () => {
    const storage = memoryStorage();
    create(config, storage).draw();
    create(config, storage).draw();
    create(config, storage).draw();
    const restored = create(config, storage);
    assert.equal(restored.read().lastPrize.id, config.surprisePrize.id);
    assert.equal(restored.draw().added, false);
});

check('multiple open pages read the latest count before drawing', () => {
    const storage = memoryStorage();
    const first = create(config, storage);
    const second = create(config, storage);
    first.draw();
    assert.equal(second.draw().drawNumber, 2);
    assert.equal(first.draw().prize.id, config.surprisePrize.id);
});

check('blocked browser storage keeps all three draws in memory', () => {
    const storage = {
        getItem() { throw new Error('Storage denied'); },
        setItem() { throw new Error('Storage denied'); }
    };
    const game = create(config, storage);
    game.draw();
    game.draw();
    const third = game.draw();
    assert.equal(third.prize.id, config.surprisePrize.id);
    assert.equal(third.history.length, 3);
    assert.equal(third.saved, false);
});

check('failed writes do not roll progress back to an older saved result', () => {
    const storage = memoryStorage();
    create(config, storage).draw();
    storage.setItem = () => { throw new Error('Storage full'); };
    const game = create(config, storage);
    assert.equal(game.draw().drawNumber, 2);
    assert.equal(game.draw().prize.id, config.surprisePrize.id);
    assert.equal(game.read().history.length, 3);
});

check('corrupt or invalid saved progress is ignored', () => {
    const storage = memoryStorage();
    storage.setItem(key, '{broken');
    assert.equal(create(config, storage).read().history.length, 0);
    const valid = memoryStorage();
    create(config, valid).draw();
    const record = JSON.parse(valid.getItem(key));
    record.history = [config.surprisePrize.id];
    valid.setItem(key, JSON.stringify(record));
    assert.equal(create(config, valid).read().history.length, 0);
    record.history = ['gift-01'];
    valid.setItem(key, JSON.stringify(record));
    assert.equal(create(config, valid).read().history.length, 0);
});

check('updating the pool or version starts a new round', () => {
    const storage = memoryStorage();
    create(config, storage).draw();
    assert.equal(create({ ...config, version: 'new-version' }, storage).read().history.length, 0);
    const renamed = JSON.parse(JSON.stringify(config));
    renamed.prizes[0].name = '新的礼物名称';
    assert.equal(create(renamed, storage).read().history.length, 0);
});

check('reset clears all three draws and permits repeating the surprise', () => {
    const storage = memoryStorage();
    const game = create(config, storage);
    for (let cycle = 0; cycle < 3; cycle++) {
        const reset = game.reset();
        assert.equal(reset.history.length, 0);
        assert.equal(reset.lastPrize, null);
        assert.equal(reset.surpriseUnlocked, false);
        assert.equal(create(config, storage).read().remaining, 3);
        assert.ok(game.draw().prize.isRetry);
        assert.ok(game.draw().prize.isRetry);
        assert.equal(game.draw().prize.id, config.surprisePrize.id);
    }
});

check('other open pages accept the lower count after a reset', () => {
    const storage = memoryStorage();
    const first = create(config, storage);
    const second = create(config, storage);
    first.draw();
    first.draw();
    first.draw();
    assert.equal(second.read().history.length, 3);
    first.reset();
    assert.equal(second.read().history.length, 0);
    assert.equal(second.draw().drawNumber, 1);
});

check('reset still works if saved storage becomes unwritable', () => {
    const storage = memoryStorage();
    const game = create(config, storage);
    game.draw();
    game.draw();
    game.draw();
    storage.setItem = () => { throw new Error('Storage full'); };
    assert.equal(game.reset().history.length, 0);
    assert.equal(game.read().history.length, 0);
    assert.equal(game.draw().drawNumber, 1);
    assert.equal(game.draw().drawNumber, 2);
    assert.equal(game.draw().prize.id, config.surprisePrize.id);
});

// 运行实际转盘控制器，用虚拟时钟检查揭晓时机和复开、重置等交互。
const wheelSource = fs.readFileSync(path.join(root, 'assets/js/birthday-gift-wheel.js'), 'utf8');

function testElement() {
    const classes = new Set();
    return {
        children: [], hidden: false, disabled: false, textContent: '', attributes: {}, style: {},
        classList: {
            add(...names) { names.forEach(name => classes.add(name)); },
            remove(...names) { names.forEach(name => classes.delete(name)); },
            contains(name) { return classes.has(name); },
            toggle(name, enabled = !classes.has(name)) {
                if (enabled) classes.add(name);
                else classes.delete(name);
            }
        },
        append(...nodes) { nodes.forEach(node => { node.parent = this; this.children.push(node); }); },
        querySelector(selector) { return this.children.find(node => node.classList.contains(selector.slice(1))); },
        setAttribute(name, value) {
            this.attributes[name] = String(value);
            if (name === 'class') String(value).split(/\s+/).forEach(item => classes.add(item));
        },
        getBoundingClientRect() { return { left: 0, top: 0, width: 20, height: 20 }; }
    };
}

function animationHarness(reduced = false) {
    let now = 0;
    let nextId = 0;
    const timers = new Map();
    const clock = {
        setTimeout(callback, delay) {
            const id = ++nextId;
            timers.set(id, { at: now + delay, callback });
            return id;
        },
        clearTimeout(id) { timers.delete(id); }
    };
    const game = create(config, memoryStorage());
    const ui = {};
    for (const name of ['paper', 'dialog', 'wheel', 'sectors', 'pool', 'drawButton', 'result',
        'resultName', 'status', 'count', 'trigger', 'jackpot', 'title']) ui[name] = testElement();
    ui.title.textContent = '转一份生日好运';
    const content = testElement();
    content.classList.add('gift-content');
    ui.paper.append(content);
    const browser = vm.createContext({
        window: clock,
        document: { createElement: testElement, createElementNS: testElement }
    });
    vm.runInContext(wheelSource, browser);
    const celebrations = [];
    const controller = clock.BirthdayGiftWheel.create({
        ...ui, game, reduced, closeDialog(dialog) { dialog.hidden = true; },
        celebrate(...args) { celebrations.push(args); }
    });
    function tick(to) {
        let calls = 0;
        while (true) {
            const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
            if (!next || next[1].at > to + 0.000001) break;
            assert.ok(++calls < 1000, 'Animation timers must terminate');
            timers.delete(next[0]);
            now = next[1].at;
            next[1].callback();
        }
        now = to;
    }
    return { ui, game, controller, tick, timers, celebrations,
        rotationForPrize: clock.BirthdayGiftWheel.rotationForPrize };
}

for (const reduced of [false, true]) {
    check(`8s spins then a 10s spin reveal only the mystery box (reduced motion: ${reduced})`, () => {
        const { ui, game, controller, tick, timers } = animationHarness(reduced);
        assert.equal(ui.sectors.children.length, 9);
        assert.equal(ui.pool.children[0].children.length, 9);
        assert.equal(ui.jackpot.hidden, true);
        for (let draw = 0; draw < 2; draw++) {
            controller.draw();
            controller.draw(); // 连点不会多消耗一次机会。
            assert.equal(game.read().history.length, draw + 1);
            assert.equal(ui.wheel.style.transition.includes('8000ms'), !reduced);
            tick(draw * 8000 + 7999);
            assert.ok(ui.paper.classList.contains('is-drawing'));
            assert.equal(ui.drawButton.disabled, true);
            assert.equal(ui.jackpot.hidden, true);
            assert.equal(ui.pool.hidden, false);
            tick((draw + 1) * 8000);
            assert.equal(ui.paper.classList.contains('is-drawing'), false);
            assert.equal(ui.drawButton.disabled, false);
            const winner = ui.sectors.children.filter(card => card.classList.contains('is-winner'));
            assert.equal(winner.length, 1);
            const prizeIndex = config.prizes.findIndex(prize => prize.id === winner[0].attributes['data-prize-id']);
            assert.ok(config.prizes[prizeIndex].isRetry);
            const angle = Number(ui.wheel.style.transform.match(/rotate\(([^)]+)deg\)/)[1]);
            assert.ok(Math.abs((angle + prizeIndex * 40) % 360) < 0.00001);
        }
        controller.draw();
        assert.equal(ui.wheel.style.transition.includes('10000ms'), !reduced);
        tick(25999);
        controller.sync();
        assert.equal(ui.jackpot.hidden, true);
        assert.equal(ui.pool.hidden, false);
        assert.equal(ui.result.hidden, true);
        assert.ok(ui.paper.classList.contains('is-drawing'));
        tick(26000);
        assert.equal(ui.resultName.textContent, '超级神秘大箱子');
        assert.equal(ui.result.hidden, false);
        assert.equal(ui.jackpot.hidden, false);
        assert.equal(ui.pool.hidden, true);
        assert.equal(ui.drawButton.textContent, '收下礼盒');
        assert.equal(ui.status.textContent, '');
        assert.ok(ui.paper.classList.contains('has-jackpot'));
        assert.equal(ui.paper.classList.contains('is-jackpot-reveal'), !reduced);
        const winners = ui.sectors.children.filter(card => card.classList.contains('is-winner'));
        assert.equal(winners.length, 0);
        assert.equal(ui.sectors.children.length, 9, 'Surprise must not add a tenth sector');
        assert.equal(timers.size, 0);
        controller.draw();
        assert.equal(game.read().history.length, 3);
        assert.equal(ui.dialog.hidden, true);
        controller.sync();
        assert.equal(ui.jackpot.hidden, false);
        assert.equal(ui.pool.hidden, true);
        assert.equal(ui.paper.classList.contains('is-jackpot-reveal'), false);
        controller.reset();
        assert.equal(ui.title.textContent, '转一份生日好运');
        assert.equal(ui.pool.hidden, false);
        assert.equal(ui.jackpot.hidden, true);
        assert.equal(ui.result.hidden, true);
        assert.equal(ui.resultName.textContent, '');
    });
}

check('pointer alignment holds for every sector across consecutive multi-turn spins', () => {
    const { rotationForPrize } = animationHarness();
    let current = 0;
    for (let cycle = 0; cycle < 3; cycle++) {
        for (let index = 0; index < 9; index++) {
            const next = rotationForPrize(current, index, 9, 9);
            assert.ok(next - current >= 9 * 360);
            assert.ok(Math.abs((next + index * 40) % 360) < 0.00001);
            current = next;
        }
    }
});

check('closing and reopening cannot shorten normal or surprise timing; reset cancels old callbacks', () => {
    const { ui, game, controller, tick, timers, celebrations } = animationHarness();
    controller.draw();
    tick(2000);
    controller.close();
    controller.sync();
    assert.ok(ui.paper.classList.contains('is-drawing'));
    tick(7999);
    assert.equal(ui.result.hidden, true);
    tick(8000);
    assert.equal(ui.resultName.textContent, '下次好运~');
    assert.equal(celebrations.length, 0);
    game.draw(); // 第二次，接下来测试第三次。
    ui.dialog.hidden = false;
    controller.draw();
    tick(10000);
    controller.close();
    ui.dialog.hidden = false;
    controller.sync();
    tick(17999);
    assert.equal(ui.jackpot.hidden, true);
    tick(18000);
    assert.equal(ui.jackpot.hidden, false);
    controller.reset();
    game.draw();
    game.draw();
    controller.draw();
    tick(20000);
    controller.reset();
    controller.draw();
    tick(28000);
    assert.equal(ui.resultName.textContent, '下次好运~');
    assert.equal(ui.jackpot.hidden, true);
    assert.equal(ui.paper.classList.contains('has-jackpot'), false);
    assert.equal(game.read().history.length, 1);
    assert.equal(timers.size, 0);
});

console.log(`${checks} birthday gift checks passed.`);
