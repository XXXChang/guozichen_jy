(() => {
    const authCodes = Object.freeze({
        full: '726388',
        limited: '258000'
    });
    const keypadDigits = '1234567890';
    // 授权独立于资源版本，升级界面不清除已解锁设备的状态。
    const storageKey = 'our-diary:identity:v2';
    const root = new URL('../../', document.currentScript.src);
    const pagePaths = new Map(['photos', 'story', 'birthday', 'wishes'].map(page => [
        new URL(`pages/${page}.html`, root).pathname, page
    ]));
    const privatePages = new Set(pagePaths.keys());
    const storageNames = ['localStorage', 'sessionStorage'];

    function normalizeLevel(value) {
        if (value === 'verified' || value === 'full') return 'full';
        if (value === 'limited') return 'limited';
        return '';
    }

    function getAccessLevel() {
        let level = '';
        for (const name of storageNames) {
            try {
                const stored = normalizeLevel(window[name].getItem(storageKey));
                if (stored === 'full') return 'full';
                if (stored === 'limited') level = 'limited';
            } catch { /* 继续检查另一个存储。 */ }
        }
        return level;
    }

    function canAccessPath(pathname, level = getAccessLevel()) {
        const page = pagePaths.get(pathname);
        if (!page) return true;
        return level === 'full' || (level === 'limited' && ['photos', 'birthday'].includes(page));
    }

    function canOpenLetter(letterId, level = getAccessLevel()) {
        return level === 'full' || (level === 'limited' && letterId === 'lizheng');
    }

    function guardPage() {
        if (!privatePages.has(location.pathname)) return;
        const level = getAccessLevel();
        document.documentElement.toggleAttribute('data-diary-verified', canAccessPath(location.pathname, level));
        if (!canAccessPath(location.pathname, level)) location.replace(new URL('index.html?access=denied', root).href);
    }
    guardPage();
    window.addEventListener('pageshow', guardPage);
    window.addEventListener('storage', event => {
        if (event.key === storageKey || event.key === null) guardPage();
    });

    let notice, noticeTitle, noticeText, noticeMark, noticeTimer;
    function notify(text, anchor, success = false) {
        if (!notice) {
            notice = document.createElement('div');
            notice.id = 'accessNotice';
            notice.className = 'access-notice';
            notice.setAttribute('role', 'status');
            notice.setAttribute('aria-live', 'polite');
            notice.setAttribute('aria-atomic', 'true');
            noticeMark = document.createElement('span');
            noticeMark.className = 'access-notice-mark';
            noticeMark.setAttribute('aria-hidden', 'true');
            const copy = document.createElement('span');
            copy.className = 'access-notice-copy';
            noticeTitle = document.createElement('strong');
            noticeText = document.createElement('span');
            copy.append(noticeTitle, noticeText);
            notice.append(noticeMark, copy);
            document.body.append(notice);
        }
        clearTimeout(noticeTimer);
        notice.getAnimations?.().forEach(animation => animation.cancel());
        notice.dataset.kind = success ? 'success' : 'denied';
        noticeTitle.textContent = success ? 'Welcome home' : 'Access denied';
        noticeText.textContent = text;
        noticeMark.innerHTML = typeof icon === 'function' ? icon(success ? 'Heart' : 'LockKeyhole') : '';
        notice.hidden = false;
        const rect = anchor?.getBoundingClientRect();
        const width = Math.min(332, window.innerWidth - 32);
        notice.style.width = width + 'px';
        const height = notice.offsetHeight || 78;
        notice.style.left = Math.max(16, Math.min(window.innerWidth - width - 16,
            rect ? rect.left + rect.width / 2 - width / 2 : (window.innerWidth - width) / 2)) + 'px';
        notice.style.top = Math.max(16, Math.min(window.innerHeight - height - 16,
            rect ? (rect.top > height + 28 ? rect.top - height - 14 : rect.bottom + 12) : window.innerHeight - height - 32)) + 'px';
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            notice.animate?.([
                { opacity: 0, transform: 'translateY(9px)' },
                { opacity: 1, transform: 'translateY(0)', offset: .12 },
                { opacity: 1, transform: 'translateY(-4px)', offset: .82 },
                { opacity: 0, transform: 'translateY(-14px)' }
            ], { duration: 3000, easing: 'ease-out' });
        }
        noticeTimer = setTimeout(() => { notice.hidden = true; }, 3000);
    }

    function guardLink(event) {
        if (event.type === 'auxclick' && event.button !== 1) return;
        const link = event.target.closest?.('a[href]');
        if (!link) return;
        const url = new URL(link.href, location.href);
        if (url.origin !== root.origin || !privatePages.has(url.pathname) || canAccessPath(url.pathname)) return;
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
            const form = $('identityForm'), group = $('identityWheels'), error = $('identityError');
            const buttons = [];
            let entered = '';

            function clearAttempt(message = '') {
                entered = '';
                group.setAttribute('data-progress', '');
                buttons.forEach(button => {
                    button.classList.remove('is-active', 'is-wrong');
                    button.setAttribute('aria-pressed', 'false');
                });
                error.textContent = message;
                if (message) group.setAttribute('aria-invalid', 'true');
                else group.removeAttribute('aria-invalid');
            }

            function persistVerification(level) {
                const value = level === 'full' ? 'verified' : level;
                for (const name of storageNames) {
                    try {
                        window[name].setItem(storageKey, value);
                        if (getAccessLevel() === level) return true;
                    } catch { /* 本地存储不可用时，尝试本次会话。 */ }
                }
                return getAccessLevel() === level;
            }

            function completeVerification(level) {
                if (!persistVerification(level)) {
                    error.textContent = '请允许浏览器保存网站数据后重试。';
                    group.setAttribute('aria-invalid', 'true');
                    return;
                }
                dialog.close();
                notify(level === 'limited' ? 'Album and birthday are unlocked.' : 'Welcome to our little world.', trigger, true);
            }

            function pressDigit(button) {
                if (form.hidden) return;
                const digit = button.dataset.digit;
                const next = entered + digit;
                const matchingLevel = Object.entries(authCodes).find(([, code]) => code.startsWith(next));
                if (!matchingLevel) {
                    button.classList.add('is-wrong');
                    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
                        group.animate?.([
                            { transform: 'translateX(0)' },
                            { transform: 'translateX(-4px)' },
                            { transform: 'translateX(4px)' },
                            { transform: 'translateX(0)' }
                        ], { duration: 240 });
                    }
                    clearAttempt('顺序不对，再试一次。');
                    return;
                }
                entered += digit;
                group.setAttribute('data-progress', entered);
                button.classList.add('is-active');
                button.setAttribute('aria-pressed', 'true');
                error.textContent = '';
                group.removeAttribute('aria-invalid');
                const completed = Object.entries(authCodes).find(([, code]) => code === entered);
                if (completed) completeVerification(completed[0]);
            }

            keypadDigits.split('').forEach(digit => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'identity-keypad-key identity-key';
                button.dataset.digit = digit;
                button.textContent = digit;
                button.tabIndex = 0;
                button.setAttribute('aria-label', `输入数字 ${digit}`);
                button.setAttribute('aria-pressed', 'false');
                button.addEventListener('click', () => pressDigit(button));
                button.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        pressDigit(button);
                    }
                });
                group.append(button);
                buttons.push(button);
            });

            function refreshDialog() {
                const level = getAccessLevel();
                form.hidden = Boolean(level);
                $('identityVerified').hidden = !level;
                const verifiedText = $('identityVerifiedText');
                if (verifiedText) {
                    verifiedText.textContent = level === 'limited' ? '相册和生日已解锁。' : '是你呀，宝宝。';
                }
                clearAttempt();
            }
            trigger.addEventListener('click', () => {
                refreshDialog();
                dialog.showModal();
                if (!form.hidden) buttons[0].focus();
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
            $('identityLock').addEventListener('click', () => {
                for (const name of storageNames) {
                    try { window[name].removeItem(storageKey); } catch {}
                }
                refreshDialog();
                buttons[0].focus();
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

    window.DiaryAccess = Object.freeze({
        getLevel: getAccessLevel,
        canAccessPath,
        canOpenLetter
    });
})();
