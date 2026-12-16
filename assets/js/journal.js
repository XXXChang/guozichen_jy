function icon(name) {
    return `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${journalIcons[name]}</svg>`;
}

function scatterHearts(x, y, count = 4) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < count; i++) {
        const mark = document.createElement('i');
        mark.className = 'petal';
        mark.innerHTML = icon('Heart');
        mark.style.left = x + 'px';
        mark.style.top = y + 'px';
        mark.style.color = ['#e45e60', '#eea13d', '#e6889c', '#519d91'][i % 4];
        document.body.append(mark);
        const angle = 2 * Math.PI * i / count;
        const radius = 38 + Math.random() * (count > 10 ? 140 : 36);
        mark.animate([
            { transform: 'scale(.5)' },
            { transform: `translate(${Math.cos(angle) * radius}px, ${Math.sin(angle) * radius - 65}px) rotate(${angle * 40}deg)`, opacity: 0 }
        ], { duration: 900, easing: 'ease-out' }).onfinish = () => mark.remove();
    }
}

(() => {
    const current = document.body.dataset.page;
    const prefix = current === 'home' ? '' : '../';
    const pages = { home: '首页', days: '纪念日', photos: '相册', story: '故事', birthday: '生日' };
    const today = new Date();
    const date = today.toLocaleDateString('sv-SE');
    const nav = document.querySelector('.page-nav');
    nav.innerHTML = `
        <a class="brand" href="${prefix}index.html" aria-label="Our Diary 首页">Our Diary ${icon('Heart')}</a>
        <div class="chapters">${Object.entries(pages).map(([key, label]) =>
            `<a href="${prefix}${key === 'home' ? 'index' : 'pages/' + key}.html" ${key === current ? 'aria-current="page"' : ''}>${key === 'birthday' ? icon('Cake') : ''}${label}</a>`
        ).join('')}</div>
        <time datetime="${date}">${icon('CalendarDays')}${date.replaceAll('-', '.')} 周${'日一二三四五六'[today.getDay()]}</time>`;
    document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
    if (current !== 'birthday') {
        document.addEventListener('click', e => {
            if (e.detail && !e.target.closest('a,button,[role="button"],[role="dialog"]')) scatterHearts(e.clientX, e.clientY);
        });
    }

    if (location.protocol !== 'file:' && 'serviceWorker' in navigator) {
        async function cacheJournal() {
            if (!navigator.onLine) return;
            try {
                await navigator.serviceWorker.register(`${prefix}sw.js`);
                const { active } = await navigator.serviceWorker.ready;
                function warm() {
                    const { photos = [], introImages = [] } = window.MEMORY_DATA || {};
                    active.postMessage({
                        type: 'warm',
                        loaded: performance.getEntriesByType('resource').map(entry => entry.name),
                        previews: [...photos.map(p => p.thumbnailSrc).reverse(), ...introImages.map(p => p.src)]
                    });
                }
                warm();
                // 生日页先保存自身，等相册清单到达再补预览图。
                if (!window.MEMORY_DATA) await import('../data/memories.js').then(warm);
            } catch (error) {
                console.warn('离线缓存暂不可用', error);
            }
        }
        window.addEventListener('DOMContentLoaded', cacheJournal);
        window.addEventListener('online', cacheJournal);
    }
})();
