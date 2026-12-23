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
        showModal() { this.open = true; },
        close() { this.open = false; this.dispatchEvent({ type: 'close' }); },
        animate() {}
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
        identityCode: 'input', identityError: 'p', identityVerified: 'div',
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
    function submit(code) {
        ids.identityCode.value = code;
        const event = { type: 'submit', target: ids.identityForm };
        ids.identityForm.dispatchEvent(event);
        return event;
    }
    return { ids, html, body, document, context, local, session, redirects, historyUpdates, click, submit };
}

test('restricted links are intercepted before navigation, including nested targets and queries', () => {
    const app = boot();
    for (const page of ['story', 'photos', 'birthday']) {
        assert.equal(app.click(`pages/${page}.html?photo=latest`).defaultPrevented, true, page);
        assert.equal(app.click(`pages/${page}.html`, 'auxclick').defaultPrevented, true, `${page} middle click`);
    }
    assert.ok(app.body.children.some(node => /permission/i.test(node.textContent)), 'English permission notice is visible');
    for (const type of ['click', 'auxclick']) {
        assert.ok(app.document.listeners.get(type).some(({ options }) => options === true || options?.capture),
            `${type} uses capture`);
    }
});

test('public pages and other origins keep normal navigation', () => {
    const app = boot();
    for (const href of ['pages/days.html', 'pages/wishes.html', 'pages/newyear.html', 'https://other.test/diary/pages/story.html']) {
        assert.notEqual(app.click(href).defaultPrevented, true, href);
    }
});

test('direct restricted visits redirect home without revealing the page', () => {
    for (const page of ['story', 'photos', 'birthday']) {
        const app = boot({ page: `pages/${page}.html?from=link`, ready: false });
        assert.deepEqual(app.redirects, [`${origin}index.html?access=denied`], page);
        assert.equal(app.html.hasAttribute('data-diary-verified'), false, page);
    }
});

test('persisted verification permits direct page visits and protected links', () => {
    const local = storage('verified');
    const app = boot({ local, page: 'pages/story.html' });
    assert.deepEqual(app.redirects, []);
    assert.equal(app.html.hasAttribute('data-diary-verified'), true);
    assert.notEqual(app.click('photos.html').defaultPrevented, true);
});

test('the hidden heart opens verification and wrong codes do not grant access', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.ids.identityDialog.open, true);
    assert.equal(app.submit('incorrect').defaultPrevented, true);
    assert.equal(app.local.getItem(storageKey), null);
    assert.equal(app.ids.identityDialog.open, true);
    assert.ok(app.ids.identityError.textContent.length > 0);
    assert.equal(app.ids.identityCode.getAttribute('aria-invalid'), 'true');
    app.ids.identityCode.dispatchEvent({ type: 'input' });
    assert.equal(app.ids.identityError.textContent, '');
    assert.equal(app.ids.identityCode.hasAttribute('aria-invalid'), false);
    assert.equal(app.click('pages/photos.html').defaultPrevented, true);
});

test('the correct code is persisted, permits navigation and can be locked again', () => {
    const app = boot();
    app.ids.identityTrigger.dispatchEvent({ type: 'click' });
    assert.equal(app.submit('20260912').defaultPrevented, true);
    assert.equal(app.local.getItem(storageKey), 'verified');
    assert.equal(app.ids.identityDialog.open, false);
    assert.notEqual(app.click('pages/birthday.html').defaultPrevented, true);
    assert.notEqual(app.click('pages/story.html').defaultPrevented, true);
    const next = boot({ local: app.local, page: 'pages/photos.html' });
    assert.deepEqual(next.redirects, []);
    assert.equal(next.html.hasAttribute('data-diary-verified'), true);
    app.ids.identityLock.dispatchEvent({ type: 'click' });
    assert.equal(app.local.getItem(storageKey), null);
    assert.equal(app.session.getItem(storageKey), null);
    assert.equal(app.click('pages/story.html').defaultPrevented, true);
});

test('blocked local storage falls back to session storage across page visits', () => {
    const local = storage(null, true);
    const session = storage();
    const app = boot({ local, session });
    app.submit('20260912');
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
    app.submit('20260912');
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
