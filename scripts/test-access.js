const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const scriptPath = path.resolve(__dirname, '../assets/js/access.js');
const storageKey = 'our-diary:identity:v2';
const origin = 'https://example.test/diary/';

function storage(initial = null, blocked = false) {
    const values = new Map(initial ? [[storageKey, initial]] : []);
    return {
        getItem(key) {
            if (blocked) throw new Error('Storage unavailable');
            return values.get(key) ?? null;
        },
        setItem(key, value) {
            if (blocked) throw new Error('Storage unavailable');
            values.set(key, String(value));
        },
        removeItem(key) {
            if (blocked) throw new Error('Storage unavailable');
            values.delete(key);
        }
    };
}

function target() {
    const listeners = new Map();
    return {
        listeners,
        addEventListener(type, listener, options) {
            const list = listeners.get(type) || [];
            list.push({ listener, options });
            listeners.set(type, list);
        },
        removeEventListener(type, listener) {
            listeners.set(type, (listeners.get(type) || []).filter(item => item.listener !== listener));
        },
        dispatchEvent(event) {
            event.target ??= this;
            event.currentTarget = this;
            event.preventDefault ??= () => { event.defaultPrevented = true; };
            event.stopPropagation ??= () => { event.propagationStopped = true; };
            event.stopImmediatePropagation ??= () => { event.immediatePropagationStopped = true; };
            for (const { listener } of listeners.get(event.type) || []) {
                listener.call(this, event);
                if (event.immediatePropagationStopped) break;
            }
            return !event.defaultPrevented;
        }
    };
}

function element(tagName = 'div', id = '') {
    const attributes = new Map();
    const node = Object.assign(target(), {
        id,
        tagName: tagName.toUpperCase(),
        dataset: {},
        children: [],
        classList: {
            values: new Set(),
            add(...names) { names.forEach(name => this.values.add(name)); },
            remove(...names) { names.forEach(name => this.values.delete(name)); },
            contains(name) { return this.values.has(name); }
        },
        style: {},
        hidden: false,
        value: '',
        textContent: '',
        open: false,
        setAttribute(name, value) {
            attributes.set(name, String(value));
            if (name.startsWith('data-')) {
                this.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = String(value);
            }
        },
        getAttribute(name) {
            if (name.startsWith('data-')) {
                return this.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] ?? null;
            }
            return attributes.get(name) ?? null;
        },
        hasAttribute(name) { return this.getAttribute(name) !== null; },
        removeAttribute(name) {
            attributes.delete(name);
            if (name.startsWith('data-')) {
                delete this.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())];
            }
        },
        toggleAttribute(name, force) {
            const enable = force ?? !this.hasAttribute(name);
            if (enable) this.setAttribute(name, ''); else this.removeAttribute(name);
            return enable;
        },
        append(...children) {
            children.forEach(child => { child.parentElement = this; });
            this.children.push(...children);
        },
        closest(selector) {
            if (selector === 'a' || selector === 'a[href]') {
                return this.tagName === 'A' ? this : this.parentElement?.closest(selector) ?? null;
            }
            return selector === `#${this.id}` ? this : this.parentElement?.closest(selector) ?? null;
        },
        getBoundingClientRect() { return { left: 100, top: 200, right: 300, bottom: 400, width: 200, height: 200 }; },
        focus() { this.focused = true; },
        select() { this.selected = true; },
        reset() { this.resetCalled = true; },
        requestSubmit() { this.dispatchEvent({ type: 'submit' }); },
        setPointerCapture(pointerId) { this.capturedPointer = pointerId; },
        showModal() { this.open = true; },
        close() { this.open = false; this.dispatchEvent({ type: 'close' }); },
        animate() {}
    });
    let text = '';
    Object.defineProperty(node, 'textContent', {
        get() { return text + this.children.map(child => child.textContent).join(''); },
        set(value) { text = String(value); this.children = []; }
    });
    return node;
}

function boot({
    page = 'index.html',
    local = storage(),
    session = storage(),
    ready = true
} = {}) {
    const ids = {};
    for (const [id, tag] of Object.entries({
        identityTrigger: 'button', identityDialog: 'dialog', identityForm: 'form',
        identityWheels: 'div', identityError: 'p', identityVerified: 'div',
        identityClose: 'button', identityLock: 'button'
    })) ids[id] = element(tag, id);
    ids.identityVerified.hidden = true;
    ids.identityError.hidden = true;
    const html = element('html');
    const body = element('body');
    body.dataset.page = page === 'index.html' ? 'home' : path.basename(page, '.html');
    const document = Object.assign(target(), {
        documentElement: html, body, readyState: 'loading',
        currentScript: { src: new URL('assets/js/access.js', origin).href },
        getElementById: id => ids[id] || null,
        querySelector: selector => selector.startsWith('#') ? ids[selector.slice(1)] || null : null,
        querySelectorAll: () => [],
        createElement: tag => element(tag)
    });
    const url = new URL(page, origin);
    const redirects = [];
    const historyUpdates = [];
    const location = {
        href: url.href, pathname: url.pathname, search: url.search,
        origin: url.origin, protocol: url.protocol,
        replace: destination => redirects.push(new URL(destination, url).href)
    };
    const context = Object.assign(target(), {
        document, location, localStorage: local, sessionStorage: session,
        history: { state: {}, replaceState: (...args) => historyUpdates.push(args) },
        URL, URLSearchParams, console,
        matchMedia: () => ({ matches: false }),
        setTimeout: () => 1, clearTimeout() {},
        innerWidth: 390, innerHeight: 844
    });
    context.window = context;
    vm.runInNewContext(fs.readFileSync(scriptPath, 'utf8'), context, { filename: scriptPath });
    if (ready) {
        document.readyState = 'interactive';
        document.dispatchEvent({ type: 'DOMContentLoaded' });
    }
    function click(href, type = 'click') {
        const anchor = element('a');
        anchor.href = new URL(href, url).href;
        anchor.setAttribute('href', href);
        const child = element('span');
        anchor.append(child);
        const event = { type, target: child, button: type === 'auxclick' ? 1 : 0, clientX: 180, clientY: 300 };
        document.dispatchEvent(event);
        return event;
    }
    const buttons = ids.identityWheels.children;
    function clickDigit(digit) {
        const button = [...buttons].find(item => item.dataset.digit === String(digit));
        assert.ok(button, `key ${digit} exists`);
        const event = { type: 'click', target: button };
        button.dispatchEvent(event);
        return event;
    }
    function setCode(code) {
        assert.match(code, /^\d{6}$/);
        [...code].forEach(digit => clickDigit(digit));
    }
    return {
        ids, html, body, document, context, local, session, redirects, historyUpdates, click, clickDigit, setCode, buttons,
        values: () => ids.identityWheels.getAttribute('data-progress') || '',
        notice: () => body.children.find(node => node.id === 'accessNotice')
    };
}

test('restricted links are intercepted before navigation, including nested targets and queries', () => {
    const app = boot();
    for (const page of ['story', 'photos', 'birthday', 'wishes']) {
        assert.equal(app.click(`pages/${page}.html?photo=latest`).defaultPrevented, true, page);
        assert.equal(app.click(`pages/${page}.html`, 'auxclick').defaultPrevented, true, `${page} middle click`);
    }
    assert.ok(app.body.children.some(node => /permission/i.test(node.textContent)), 'English permission notice is visible');
    assert.equal(app.notice().dataset.kind, 'denied');
    assert.match(app.notice().textContent, /^Access denied/);
    for (const type of ['click', 'auxclick']) {
        assert.ok(app.document.listeners.get(type).some(({ options }) => options === true || options?.capture),
            `${type} uses capture`);
    }
});

test('public pages and other origins keep normal navigation', () => {
    const app = boot();
    for (const href of ['pages/days.html', 'pages/newyear.html', 'https://other.test/diary/pages/story.html']) {
        assert.notEqual(app.click(href).defaultPrevented, true, href);
    }
});

test('direct restricted visits redirect home without revealing the page', () => {
    for (const page of ['story', 'photos', 'birthday', 'wishes']) {
        const app = boot({ page: `pages/${page}.html?from=link`, ready: false });
        assert.deepEqual(app.redirects, [`${origin}index.html?access=denied`], page);
        assert.equal(app.html.hasAttribute('data-diary-verified'), false, page);
    }
});

test('persisted verification permits direct page visits and protected links', () => {
    const local = storage('verified');
    for (const page of ['story', 'photos', 'birthday', 'wishes']) {
        const app = boot({ local, page: `pages/${page}.html` });
        assert.deepEqual(app.redirects, [], page);
        assert.equal(app.html.hasAttribute('data-diary-verified'), true, page);
        assert.notEqual(app.click('wishes.html').defaultPrevented, true);
    }
});

test('the hidden heart opens ten accessible cream keys including zero', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.ids.identityDialog.open, true);
    assert.equal(app.buttons.length, 10);
    assert.deepEqual([...app.buttons].map(button => button.dataset.digit), [...'1234567890']);
    app.buttons.forEach(button => {
        assert.equal(button.tagName, 'BUTTON');
        assert.equal(button.getAttribute('type'), null);
        assert.equal(button.getAttribute('aria-pressed'), 'false');
        assert.match(button.getAttribute('aria-label'), /输入数字/);
    });
    assert.equal(app.values(), '');
    assert.equal(app.local.getItem(storageKey), null);
});

test('wrong key resets the sequence and keeps protected links blocked', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    app.clickDigit('7');
    app.clickDigit('2');
    app.clickDigit('6');
    app.clickDigit('4');
    assert.equal(app.values(), '');
    assert.equal(app.ids.identityWheels.getAttribute('aria-invalid'), 'true');
    assert.match(app.ids.identityError.textContent, /顺序不对/);
    assert.equal(app.local.getItem(storageKey), null);
    assert.equal(app.click('pages/photos.html').defaultPrevented, true);
});

test('the six-key sequence unlocks immediately and persists authorization', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    app.setCode('726388');
    assert.equal(app.local.getItem(storageKey), 'verified');
    assert.equal(app.ids.identityDialog.open, false);
    assert.equal(app.notice().dataset.kind, 'success');
    assert.match(app.notice().textContent, /^Welcome home/);
    assert.notEqual(app.click('pages/birthday.html').defaultPrevented, true);
    assert.notEqual(app.click('pages/story.html').defaultPrevented, true);
    assert.notEqual(app.click('pages/wishes.html').defaultPrevented, true);
});

test('the limited six-key sequence unlocks only photos and birthday', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    app.setCode('258000');
    assert.equal(app.local.getItem(storageKey), 'limited');
    assert.equal(app.context.DiaryAccess.getLevel(), 'limited');
    assert.notEqual(app.click('pages/photos.html').defaultPrevented, true);
    assert.notEqual(app.click('pages/birthday.html').defaultPrevented, true);
    assert.equal(app.click('pages/story.html').defaultPrevented, true);
    assert.equal(app.click('pages/wishes.html').defaultPrevented, true);
});

test('limited authorization redirects direct story and wishes visits', () => {
    const local = storage('limited');
    for (const page of ['photos', 'birthday']) {
        const allowed = boot({ local, page: `pages/${page}.html` });
        assert.deepEqual(allowed.redirects, [], page);
        assert.equal(allowed.html.hasAttribute('data-diary-verified'), true, page);
    }
    for (const page of ['story', 'wishes']) {
        const blocked = boot({ local, page: `pages/${page}.html` });
        assert.deepEqual(blocked.redirects, [`${origin}index.html?access=denied`], page);
        assert.equal(blocked.html.hasAttribute('data-diary-verified'), false, page);
    }
});

test('verified state skips the keypad and relocking clears both stores', () => {
    const local = storage('verified');
    const session = storage();
    const app = boot({ local, session });
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.ids.identityForm.hidden, true);
    assert.equal(app.ids.identityVerified.hidden, false);
    app.ids.identityLock.dispatchEvent({ type: 'click' });
    assert.equal(local.getItem(storageKey), null);
    assert.equal(session.getItem(storageKey), null);
    assert.equal(app.ids.identityForm.hidden, false);
    assert.equal(app.values(), '');
});

test('blocked local storage falls back to session storage across page visits', () => {
    const local = storage(null, true);
    const session = storage();
    const app = boot({ local, session });
    app.setCode('726388');
    assert.equal(session.getItem(storageKey), 'verified');
    assert.notEqual(app.click('pages/photos.html').defaultPrevented, true);
    const next = boot({ local, session, page: 'pages/photos.html' });
    assert.deepEqual(next.redirects, []);
    assert.equal(next.html.hasAttribute('data-diary-verified'), true);
    app.ids.identityLock.dispatchEvent({ type: 'click' });
    assert.equal(session.getItem(storageKey), null);
    assert.equal(app.click('pages/photos.html').defaultPrevented, true);
});

test('blocked local and session storage fail closed after the full key sequence', () => {
    const app = boot({ local: storage(null, true), session: storage(null, true) });
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    app.setCode('726388');
    assert.equal(app.ids.identityDialog.open, true);
    assert.ok(app.ids.identityError.textContent.length > 0);
    assert.equal(app.click('pages/photos.html').defaultPrevented, true);
});

test('closing and reopening clears a partial or invalid keypad attempt', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    app.clickDigit('7');
    app.clickDigit('4');
    assert.equal(app.ids.identityWheels.hasAttribute('aria-invalid'), true);
    app.ids.identityClose.dispatchEvent({ type: 'click' });
    assert.equal(app.ids.identityDialog.open, false);
    assert.equal(app.values(), '');
    assert.equal(app.ids.identityError.textContent, '');
    assert.equal(app.ids.identityWheels.hasAttribute('aria-invalid'), false);
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.ids.identityDialog.open, true);
    assert.equal(app.ids.identityForm.hidden, false);
    assert.equal(app.values(), '');
});
