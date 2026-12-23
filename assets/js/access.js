(() => {
    // 修改暗号时，也更新 storageKey 的版本，让旧的验证状态失效。
    const authCode = '20260912';
    const storageKey = 'our-diary:identity:v1';
    const root = new URL('../../', document.currentScript.src);
    const privatePages = new Set(['photos', 'story', 'birthday'].map(page =>
        new URL(`pages/${page}.html`, root).pathname));
    const storageNames = ['localStorage', 'sessionStorage'];

    function isVerified() {
        return storageNames.some(name => {
            try { return window[name].getItem(storageKey) === 'verified'; } catch { return false; }
        });
    }

    function guardPage() {
        if (!privatePages.has(location.pathname)) return;
        const verified = isVerified();
        document.documentElement.toggleAttribute('data-diary-verified', verified);
        if (!verified) location.replace(new URL('index.html?access=denied', root).href);
    }
    guardPage();
    window.addEventListener('pageshow', guardPage);
    window.addEventListener('storage', event => {
        if (event.key === storageKey || event.key === null) guardPage();
    });

    let notice, noticeTimer;
    function notify(text, anchor) {
        if (!notice) {
            notice = document.createElement('div');
            notice.id = 'accessNotice';
            notice.className = 'access-notice';
            notice.setAttribute('role', 'status');
            notice.setAttribute('aria-live', 'polite');
            notice.setAttribute('aria-atomic', 'true');
            document.body.append(notice);
        }
        clearTimeout(noticeTimer);
        notice.getAnimations?.().forEach(animation => animation.cancel());
        notice.textContent = text;
        notice.hidden = false;
        const rect = anchor?.getBoundingClientRect();
        const width = Math.min(308, window.innerWidth - 32);
        notice.style.width = width + 'px';
        notice.style.left = Math.max(16, Math.min(window.innerWidth - width - 16,
            rect ? rect.left + rect.width / 2 - width / 2 : (window.innerWidth - width) / 2)) + 'px';
        notice.style.top = Math.max(16, Math.min(window.innerHeight - 76,
            rect ? (rect.top > 70 ? rect.top - 58 : rect.bottom + 12) : window.innerHeight - 100)) + 'px';
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            notice.animate?.([
                { opacity: 0, transform: 'translateY(9px)' },
                { opacity: 1, transform: 'translateY(0)', offset: .12 },
                { opacity: 1, transform: 'translateY(-4px)', offset: .82 },
                { opacity: 0, transform: 'translateY(-14px)' }
            ], { duration: 2800, easing: 'ease-out' });
        }
        noticeTimer = setTimeout(() => { notice.hidden = true; }, 2800);
    }

    function guardLink(event) {
        if (event.type === 'auxclick' && event.button !== 1) return;
        const link = event.target.closest?.('a[href]');
        if (!link) return;
        const url = new URL(link.href, location.href);
        if (url.origin !== root.origin || !privatePages.has(url.pathname) || isVerified()) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        notify("You don't have permission to enter.", link);
    }
    document.addEventListener('click', guardLink, true);
    document.addEventListener('auxclick', guardLink, true);

    document.addEventListener('DOMContentLoaded', () => {
        const $ = id => document.getElementById(id);
        const trigger = $('identityTrigger'), dialog = $('identityDialog');
        if (trigger && dialog) {
            const form = $('identityForm'), code = $('identityCode'), error = $('identityError');
            function refreshDialog() {
                const verified = isVerified();
                form.hidden = verified;
                $('identityVerified').hidden = !verified;
                form.reset();
                error.textContent = '';
                code.removeAttribute('aria-invalid');
            }
            trigger.addEventListener('click', () => {
                refreshDialog();
                dialog.showModal();
                if (!form.hidden) code.focus();
            });
            $('identityClose').addEventListener('click', () => dialog.close());
            dialog.addEventListener('click', event => {
                if (event.target !== dialog) return;
                const rect = dialog.getBoundingClientRect();
                if (event.clientX < rect.left || event.clientX > rect.right ||
                    event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
            });
            dialog.addEventListener('close', () => {
                refreshDialog();
                trigger.focus({ preventScroll: true });
            });
            code.addEventListener('input', () => {
                error.textContent = '';
                code.removeAttribute('aria-invalid');
            });
            form.addEventListener('submit', event => {
                event.preventDefault();
                if (code.value.trim() !== authCode) {
                    error.textContent = '暗号不对，再想想。';
                    code.setAttribute('aria-invalid', 'true');
                    code.focus();
                    code.select();
                    return;
                }
                for (const name of storageNames) {
                    try {
                        window[name].setItem(storageKey, 'verified');
                        if (isVerified()) break;
                    } catch { /* 本地存储不可用时，尝试本次会话。 */ }
                }
                if (!isVerified()) {
                    error.textContent = '请允许浏览器保存网站数据后重试。';
                    return;
                }
                dialog.close();
                notify('Welcome to our little world.', trigger);
            });
            $('identityLock').addEventListener('click', () => {
                for (const name of storageNames) {
                    try { window[name].removeItem(storageKey); } catch {}
                }
                refreshDialog();
                code.focus();
            });
        }

        const url = new URL(location.href);
        if (url.searchParams.get('access') !== 'denied') return;
        url.searchParams.delete('access');
        history.replaceState(history.state, '', url.href);
        const showNotice = () => notify("You don't have permission to enter.");
        const welcome = $('welcome');
        if (welcome?.open) welcome.addEventListener('close', showNotice, { once: true });
        else showNotice();
    });
})();
