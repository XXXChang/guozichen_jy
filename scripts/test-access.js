const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const scriptPath = path.resolve(__dirname, '../assets/js/access.js');
const storageKey = 'our-diary:identity:v1';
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
    const wheels = ids.identityWheels.children;
    function key(index, value) {
        const event = { type: 'keydown', key: value };
        wheels[index].dispatchEvent(event);
        return event;
    }
    function setCode(code) {
        assert.match(code, /^\d{6}$/);
        [...code].forEach((digit, index) => key(index, digit));
    }
    function submit(code) {
        if (code !== undefined) setCode(code);
        const event = { type: 'submit', target: ids.identityForm };
        ids.identityForm.dispatchEvent(event);
        return event;
    }
    return {
        ids, html, body, document, context, local, session, redirects, historyUpdates, click, submit, key, setCode, wheels,
        values: () => wheels.map(wheel => wheel.getAttribute('aria-valuenow')).join(''),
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

test('the hidden heart opens six accessible wheels and wrong codes do not grant access', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.ids.identityDialog.open, true);
    assert.equal(app.values(), '000000');
    assert.equal(app.wheels.length, 6);
    app.wheels.forEach((wheel, index) => {
        assert.equal(wheel.getAttribute('role'), 'spinbutton');
        assert.equal(wheel.getAttribute('aria-valuemin'), '0');
        assert.equal(wheel.getAttribute('aria-valuemax'), '9');
        assert.match(wheel.getAttribute('aria-label'), new RegExp(String(index + 1)));
    });
    assert.equal(app.submit('202609').defaultPrevented, true);
    assert.equal(app.local.getItem(storageKey), null);
    assert.equal(app.ids.identityDialog.open, true);
    assert.ok(app.ids.identityError.textContent.length > 0);
    assert.equal(app.ids.identityWheels.getAttribute('aria-invalid'), 'true');
    app.key(0, 'ArrowUp');
    assert.equal(app.ids.identityError.textContent, '');
    assert.equal(app.ids.identityWheels.hasAttribute('aria-invalid'), false);
    assert.equal(app.click('pages/photos.html').defaultPrevented, true);
});

test('the correct code is persisted, permits navigation and can be locked again', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.submit('726388').defaultPrevented, true);
    assert.equal(app.local.getItem(storageKey), 'verified');
    assert.equal(app.ids.identityDialog.open, false);
    assert.equal(app.notice().dataset.kind, 'success');
    assert.match(app.notice().textContent, /^Welcome home/);
    assert.notEqual(app.click('pages/birthday.html').defaultPrevented, true);
    assert.notEqual(app.click('pages/story.html').defaultPrevented, true);
    assert.notEqual(app.click('pages/wishes.html').defaultPrevented, true);
    const next = boot({ local: app.local, session: storage(), page: 'pages/photos.html' });
    assert.deepEqual(next.redirects, []);
    assert.equal(next.html.hasAttribute('data-diary-verified'), true);
    next.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(next.ids.identityForm.hidden, true);
    assert.equal(next.ids.identityVerified.hidden, false);
    assert.equal(next.session.getItem(storageKey), null, 'fresh session still uses permanent local authorization');
    app.ids.identityLock.dispatchEvent({ type: 'click' });
    assert.equal(app.local.getItem(storageKey), null);
    assert.equal(app.session.getItem(storageKey), null);
    assert.equal(app.click('pages/story.html').defaultPrevented, true);
    assert.equal(app.click('pages/wishes.html').defaultPrevented, true);
    assert.equal(app.values(), '000000');
});

test('blocked local storage falls back to session storage across page visits', () => {
    const local = storage(null, true);
    const session = storage();
    const app = boot({ local, session });
    app.submit('726388');
    assert.equal(session.getItem(storageKey), 'verified');
    assert.notEqual(app.click('pages/photos.html').defaultPrevented, true);
    const next = boot({ local, session, page: 'pages/photos.html' });
    assert.deepEqual(next.redirects, []);
    assert.equal(next.html.hasAttribute('data-diary-verified'), true);
    app.ids.identityLock.dispatchEvent({ type: 'click' });
    assert.equal(session.getItem(storageKey), null);
    assert.equal(app.click('pages/photos.html').defaultPrevented, true);
});

test('browser history restores and cross-tab locking recheck access', () => {
    for (const event of [{ type: 'pageshow' }, { type: 'storage', key: storageKey }, { type: 'storage', key: null }]) {
        const app = boot({ local: storage('verified'), page: 'pages/story.html' });
        app.local.removeItem(storageKey);
        app.context.dispatchEvent(event);
        assert.equal(app.html.hasAttribute('data-diary-verified'), false, event.type);
        assert.deepEqual(app.redirects, [`${origin}index.html?access=denied`], event.type);
    }
});

test('blocked local and session storage fail closed', () => {
    const app = boot({ local: storage(null, true), session: storage(null, true) });
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    app.submit('726388');
    assert.equal(app.ids.identityDialog.open, true);
    assert.ok(app.ids.identityError.textContent.length > 0);
    assert.equal(app.click('pages/photos.html').defaultPrevented, true);
});

test('returning after a denied direct visit displays the English notice and clears only its marker', () => {
    const app = boot({ page: 'index.html?intro=0&access=denied#home' });
    assert.ok(app.body.children.some(node => /permission/i.test(node.textContent)));
    assert.equal(app.historyUpdates.length, 1);
    assert.equal(app.historyUpdates[0][2], `${origin}index.html?intro=0#home`);
});

test('wheel keyboard controls wrap, expose adjacent digits, move focus and submit explicitly', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.key(0, 'ArrowDown').defaultPrevented, true);
    assert.equal(app.values(), '900000');
    assert.deepEqual(app.wheels[0].children.map(child => child.textContent), ['8', '9', '0']);
    app.key(0, 'ArrowUp');
    assert.equal(app.values(), '000000');
    app.key(0, 'End');
    assert.equal(app.values(), '900000');
    app.key(0, 'Home');
    assert.equal(app.values(), '000000');
    app.key(0, 'ArrowRight');
    assert.equal(app.wheels[1].focused, true);
    app.key(1, 'ArrowLeft');
    assert.equal(app.wheels[0].focused, true);
    assert.notEqual(app.key(0, 'Tab').defaultPrevented, true);
    app.setCode('726388');
    assert.equal(app.local.getItem(storageKey), null, 'setting digits alone does not submit');
    assert.equal(app.wheels[5].focused, true);
    assert.equal(app.key(5, 'Enter').defaultPrevented, true);
    assert.equal(app.local.getItem(storageKey), 'verified');
    assert.equal(app.ids.identityDialog.open, false);
});

test('wheel clicks and scroll steps adjust only the selected digit', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    const wheel = app.wheels[2];
    wheel.dispatchEvent({ type: 'click', detail: 1, clientY: 210 });
    assert.equal(app.values(), '009000', 'upper adjacent digit decrements with wrap');
    wheel.dispatchEvent({ type: 'click', detail: 1, clientY: 300 });
    assert.equal(app.values(), '000000');
    wheel.dispatchEvent({ type: 'click', detail: 0 });
    assert.equal(app.values(), '001000', 'assistive click increments');
    const scroll = { type: 'wheel', deltaY: 20, deltaMode: 0 };
    wheel.dispatchEvent(scroll);
    assert.equal(scroll.defaultPrevented, true);
    assert.equal(app.values(), '001000', 'small scroll waits for threshold');
    wheel.dispatchEvent({ type: 'wheel', deltaY: 10, deltaMode: 0 });
    assert.equal(app.values(), '002000');
    wheel.dispatchEvent({ type: 'wheel', deltaY: -30, deltaMode: 0 });
    assert.equal(app.values(), '001000');
});

test('dragging steps by distance, ignores secondary pointers and avoids an accidental extra click', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    const wheel = app.wheels[1];
    wheel.dispatchEvent({ type: 'pointerdown', pointerId: 1, isPrimary: false, button: 0, clientY: 300 });
    wheel.dispatchEvent({ type: 'pointermove', pointerId: 1, clientY: 234 });
    assert.equal(app.values(), '000000');
    wheel.dispatchEvent({ type: 'pointerdown', pointerId: 2, isPrimary: true, button: 0, clientY: 300 });
    assert.equal(wheel.capturedPointer, 2);
    wheel.dispatchEvent({ type: 'pointermove', pointerId: 3, clientY: 234 });
    assert.equal(app.values(), '000000', 'another pointer cannot move the captured wheel');
    wheel.dispatchEvent({ type: 'pointermove', pointerId: 2, clientY: 234 });
    assert.equal(app.values(), '030000');
    wheel.dispatchEvent({ type: 'pointerup', pointerId: 2 });
    wheel.dispatchEvent({ type: 'click', detail: 1, clientY: 234 });
    assert.equal(app.values(), '030000', 'drag release does not add a click step');
    wheel.dispatchEvent({ type: 'click', detail: 0 });
    assert.equal(app.values(), '040000', 'a later click still works');
});

test('pointer cancellation clears drag state and leaves the next tap usable', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    const wheel = app.wheels[0];
    wheel.dispatchEvent({ type: 'pointerdown', pointerId: 2, isPrimary: true, button: 0, clientY: 300 });
    wheel.dispatchEvent({ type: 'pointermove', pointerId: 2, clientY: 256 });
    assert.equal(app.values(), '200000');
    wheel.dispatchEvent({ type: 'pointercancel', pointerId: 2 });
    wheel.dispatchEvent({ type: 'pointermove', pointerId: 2, clientY: 212 });
    assert.equal(app.values(), '200000');
    wheel.dispatchEvent({ type: 'click', detail: 0 });
    assert.equal(app.values(), '300000');
});

test('closing and reopening resets the wheel values and error state', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    app.submit('123456');
    assert.equal(app.ids.identityWheels.hasAttribute('aria-invalid'), true);
    app.ids.identityClose.dispatchEvent({ type: 'click' });
    assert.equal(app.ids.identityDialog.open, false);
    assert.equal(app.values(), '000000');
    assert.equal(app.ids.identityError.textContent, '');
    assert.equal(app.ids.identityWheels.hasAttribute('aria-invalid'), false);
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.ids.identityDialog.open, true);
    assert.equal(app.ids.identityForm.hidden, false);
    assert.equal(app.values(), '000000');
});
