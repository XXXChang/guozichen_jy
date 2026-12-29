const root = self.registration.scope;
const cacheName = `jy-diary:${root}:identity-v12`;
const pages = ['index.html', 'pages/days.html', 'pages/story.html', 'pages/photos.html', 'pages/birthday.html', 'pages/newyear.html', 'pages/wishes.html'];
const essentials = [
    ...pages,
    ...['journal', 'home', 'days', 'story', 'photos', 'birthday', 'birthday-gifts'].map(name => `assets/css/${name}.css`),
    'assets/js/icons.js', 'assets/js/journal.js', 'assets/js/utils.js', 'assets/js/access.js?v=heart-5',
    'assets/data/memories.js', 'assets/data/story.js', 'assets/data/birthday-letters.js',
    'assets/data/birthday-gifts.js?v=20261216-box', 'assets/js/birthday-gifts.js?v=20261216-box',
    'assets/js/birthday-gift-wheel.js?v=20261216-stars',
    'assets/fonts/caveat-latin-700-normal.woff2', 'assets/fonts/wenkai-subset.woff2',
    'assets/gzc_jy_Img/grain.png', 'assets/gzc_jy_Img/HeadIcon2.jpg',
    'assets/gzc_jy_Img/AvatarImg/HeadIcon1.jpg?v=1', 'assets/gzc_jy_Img/AvatarImg/HeadIcon2.jpg?v=1',
    ...['cake', 'gift', 'age', 'balloons', 'garland', 'letter'].map(name => `assets/gzc_jy_Img/birthday-${name}.svg`)
];

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

// 页面参数由前端读取，静态资源的版本参数则要分别缓存。
function keyFor(url) {
    if (!url.startsWith(root)) return;
    const relative = url.slice(root.length);
    const path = relative.split(/[?#]/)[0] || 'index.html';
    if (pages.includes(path)) return root + path;
    if (relative.startsWith('assets/')) return url;
}

function cacheable(response, key) {
    return response.status === 200 && !response.redirected &&
        (key.endsWith('.html') || !response.headers.get('content-type')?.includes('text/html'));
}

// 优先保存本页已加载的资源，再用四个低优先级请求并行补齐其他页面。
async function warm({ loaded, previews }, current) {
    const cache = await caches.open(cacheName);
    const saved = new Set((await cache.keys()).map(request => request.url));
    const files = [current, ...loaded, ...essentials, ...previews.filter(Boolean)];
    const keys = new Set(files.map(path => keyFor(new URL(path, root).href)));
    const missing = [...keys].filter(key => key && !saved.has(key));
    async function download() {
        while (missing.length && navigator.onLine) {
            const key = missing.shift();
            try {
                const url = keyFor(current) === key ? current : key;
                const response = await fetch(url, { priority: 'low', signal: AbortSignal.timeout?.(15000) });
                if (cacheable(response, key)) await cache.put(key, response);
            } catch { /* 重新联网或下次打开时补齐。 */ }
        }
    }
    await Promise.all(Array.from({ length: 4 }, download));
}

let warming = Promise.resolve();
self.addEventListener('message', event => {
    if (event.data?.type !== 'warm' || !event.source?.url.startsWith(root)) return;
    warming = warming.then(() => warm(event.data, event.source.url)).catch(() => {});
    event.waitUntil(warming);
});

async function serve(event, key) {
    const cache = await caches.open(cacheName).catch(() => null);
    if (!cache) return fetch(event.request);
    const hit = await cache.match(key).catch(() => null);
    if (hit) {
        // 页面和数据在后台更新，图片与字体每天至多重新检查一次。
        const age = Date.now() - Date.parse(hit.headers.get('date'));
        if (navigator.onLine && (/\.(html|css|js)(\?|$)/.test(key) || age > 86400000)) {
            event.waitUntil(fetch(event.request, { cache: 'no-cache', priority: 'low' }).then(response => {
                if (cacheable(response, key)) return cache.put(key, response);
            }).catch(() => {}));
        }
        return hit;
    }
    const response = await fetch(event.request);
    if (cacheable(response, key)) event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    return response;
}

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET' || request.headers.has('range')) return;
    const key = keyFor(request.url);
    if (key) event.respondWith(serve(event, key));
});
