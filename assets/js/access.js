(() => {
    const authCode = '7263';
    const wheelCount = authCode.length;
    // 授权独立于资源版本，升级界面不清除已解锁设备的状态。
    const storageKey = 'our-diary:identity:v1';
    const root = new URL('../../', document.currentScript.src);
    const privatePages = new Set(['photos', 'story', 'birthday', 'wishes'].map(page =>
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
            const form = $('identityForm'), group = $('identityWheels'), error = $('identityError');
            const digits = Array(wheelCount).fill(0);
            function setDigit(index, value, animate = true) {
                const previous = digits[index];
                digits[index] = (value % 10 + 10) % 10;
                const wheel = wheels[index];
                wheel.setAttribute('aria-valuenow', digits[index]);
                [...wheel.children].forEach((digit, row) => {
                    digit.textContent = (digits[index] + row + 9) % 10;
                    digit.getAnimations?.().forEach(animation => animation.cancel());
                    if (animate && digits[index] !== previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
                        digit.animate?.([{ opacity: .2 }, {}],
                            { duration: 140, easing: 'ease-out' });
                    }
                });
                error.textContent = '';
                group.removeAttribute('aria-invalid');
            }
            const wheels = digits.map((_, index) => {
                const wheel = document.createElement('div');
                wheel.className = 'identity-wheel';
                wheel.tabIndex = 0;
                wheel.setAttribute('role', 'spinbutton');
                wheel.setAttribute('aria-label', `身份密码第 ${index + 1} 位`);
                wheel.setAttribute('aria-valuemin', '0');
                wheel.setAttribute('aria-valuemax', '9');
                wheel.setAttribute('aria-describedby', 'identityError');
                for (let row = 0; row < 3; row++) {
                    const digit = document.createElement('span');
                    digit.setAttribute('aria-hidden', 'true');
                    wheel.append(digit);
                }
                let wheelDrag = null, wheelDragged = false, wheelScroll = 0;
                wheel.addEventListener('click', event => {
                    event.stopPropagation();
                    if (wheelDragged) { wheelDragged = false; return; }
                    const rect = wheel.getBoundingClientRect();
                    setDigit(index, digits[index] + (event.detail && event.clientY < rect.top + rect.height / 3 ? -1 : 1));
                    wheel.focus({ preventScroll: true });
                });
                wheel.addEventListener('wheel', event => {
                    event.stopPropagation();
                    event.preventDefault();
                    wheelScroll += event.deltaY * (event.deltaMode === 1 ? 24 : 1);
                    if (Math.abs(wheelScroll) < 26) return;
                    setDigit(index, digits[index] + Math.sign(wheelScroll));
                    wheelScroll = 0;
                }, { passive: false });
                wheel.addEventListener('pointerdown', event => {
                    event.stopPropagation();
                    if (!event.isPrimary || event.button !== 0) return;
                    wheelDrag = { id: event.pointerId, y: event.clientY, value: digits[index] };
                    wheelDragged = false;
                    wheel.setPointerCapture(event.pointerId);
                });
                wheel.addEventListener('pointermove', event => {
                    if (!wheelDrag || event.pointerId !== wheelDrag.id) return;
                    const steps = Math.trunc((wheelDrag.y - event.clientY) / 22);
                    if (!steps && !wheelDragged) return;
                    wheelDragged = true;
                    setDigit(index, wheelDrag.value + steps);
                });
                wheel.addEventListener('pointerup', () => { wheelDrag = null; });
                wheel.addEventListener('pointercancel', () => { wheelDrag = null; wheelDragged = false; });
                wheel.addEventListener('lostpointercapture', () => { wheelDrag = null; });
                wheel.addEventListener('keydown', event => {
                    if (/^[0-9]$/.test(event.key)) {
                        event.preventDefault();
                        setDigit(index, Number(event.key));
                        wheels[Math.min(wheelCount - 1, index + 1)].focus();
                    } else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
                        event.preventDefault();
                        setDigit(index, event.key === 'Home' ? 0 : event.key === 'End' ? 9 :
                            digits[index] + (event.key === 'ArrowUp' ? 1 : -1));
                    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                        event.preventDefault();
                        wheels[Math.max(0, Math.min(wheelCount - 1,
                            index + (event.key === 'ArrowRight' ? 1 : -1)))].focus();
                    } else if (event.key === 'Enter') {
                        event.preventDefault();
                        form.requestSubmit();
                    }
                });
                group.append(wheel);
                return wheel;
            });
            let drag = null, dragged = false, scroll = 0;
            function wheelAtPoint(clientX, clientY) {
                const rect = group.getBoundingClientRect();
                const radius = Math.hypot(clientX - (rect.left + rect.width / 2),
                    clientY - (rect.top + rect.height / 2));
                return wheels.reduce((best, wheel, index) => {
                    const distance = Math.abs(wheel.getBoundingClientRect().width / 2 - radius);
                    return distance < best.distance ? { index, distance } : best;
                }, { index: 0, distance: Infinity }).index;
            }
            group.addEventListener('click', event => {
                if (dragged) { dragged = false; return; }
                const index = wheelAtPoint(event.clientX, event.clientY);
                const rect = group.getBoundingClientRect();
                setDigit(index, digits[index] + (event.detail && event.clientY < rect.top + rect.height / 2 ? -1 : 1));
                wheels[index].focus({ preventScroll: true });
            });
            group.addEventListener('wheel', event => {
                event.preventDefault();
                const index = wheelAtPoint(event.clientX, event.clientY);
                scroll += event.deltaY * (event.deltaMode === 1 ? 24 : 1);
                if (Math.abs(scroll) < 26) return;
                setDigit(index, digits[index] + Math.sign(scroll));
                scroll = 0;
                wheels[index].focus({ preventScroll: true });
            }, { passive: false });
            group.addEventListener('pointerdown', event => {
                if (!event.isPrimary || event.button !== 0) return;
                const index = wheelAtPoint(event.clientX, event.clientY);
                drag = { id: event.pointerId, y: event.clientY, value: digits[index], index };
                dragged = false;
                group.setPointerCapture(event.pointerId);
            });
            group.addEventListener('pointermove', event => {
                if (!drag || event.pointerId !== drag.id) return;
                const steps = Math.trunc((drag.y - event.clientY) / 22);
                if (!steps && !dragged) return;
                dragged = true;
                setDigit(drag.index, drag.value + steps);
            });
            group.addEventListener('pointerup', () => { drag = null; });
            group.addEventListener('pointercancel', () => { drag = null; dragged = false; });
            group.addEventListener('lostpointercapture', () => { drag = null; });
            function refreshDialog() {
                const verified = isVerified();
                form.hidden = verified;
                $('identityVerified').hidden = !verified;
                digits.forEach((_, index) => setDigit(index, 0, false));
            }
            trigger.addEventListener('click', () => {
                refreshDialog();
                dialog.showModal();
                if (!form.hidden) wheels[0].focus();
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
            form.addEventListener('submit', event => {
                event.preventDefault();
                if (digits.join('') !== authCode) {
                    error.textContent = '暗号不对，再想想。';
                    group.setAttribute('aria-invalid', 'true');
                    wheels[0].focus();
                    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
                        group.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' },
                            { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 240 });
                    }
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
                notify('Welcome to our little world.', trigger, true);
            });
            $('identityLock').addEventListener('click', () => {
                for (const name of storageNames) {
                    try { window[name].removeItem(storageKey); } catch {}
                }
                refreshDialog();
                wheels[0].focus();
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
