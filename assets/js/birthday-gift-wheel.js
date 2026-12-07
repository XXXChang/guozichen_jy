(function (root) {
    'use strict';

    const svgNamespace = 'http://www.w3.org/2000/svg';
    const mod = angle => ((angle % 360) + 360) % 360;

    // 扇区中心从正上方开始顺时针排列；停下时将获奖扇区中心对齐固定指针。
    function rotationForPrize(current, index, count, turns) {
        const target = mod(-index * 360 / count);
        return current + turns * 360 + mod(target - mod(current));
    }

    function create(options) {
        const {
            game, paper, dialog, wheel, sectors, pool, drawButton, result, resultName,
            status, count, trigger, jackpot, center, reduced, closeDialog, celebrate
        } = options;
        const cards = new Map();
        let state = game.read();
        let drawing = false;
        let timer = null;
        let round = 0;
        let rotation = 0;

        function svg(tag, attributes, text) {
            const element = document.createElementNS(svgNamespace, tag);
            Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
            if (text !== undefined) element.textContent = text;
            return element;
        }

        function point(angle, radius) {
            const radians = (angle - 90) * Math.PI / 180;
            return [200 + Math.cos(radians) * radius, 200 + Math.sin(radians) * radius];
        }

        const slice = 360 / game.prizes.length;
        game.prizes.forEach((prize, index) => {
            const start = point(index * slice - slice / 2, 178);
            const end = point(index * slice + slice / 2, 178);
            const group = svg('g', {
                class: `gift-sector${prize.isRetry ? ' is-retry' : ''}`,
                'data-prize-id': prize.id
            });
            group.append(svg('path', {
                class: 'gift-sector-shape',
                d: `M200 200L${start.join(' ')}A178 178 0 0 1 ${end.join(' ')}Z`,
                fill: prize.isRetry ? '#f4d9dc' : (index % 3 === 0 ? '#dcece0' : '#fff2d6')
            }));
            const label = svg('g', {
                transform: `translate(200 200) rotate(${index * slice}) translate(0 -119)`
            });
            label.append(
                svg('text', { class: 'gift-sector-ordinal', y: -14 }, prize.isRetry ? '♡' : '✦'),
                svg('text', { class: 'gift-sector-label', y: 10 },
                    prize.isRetry ? '下次好运' : prize.name)
            );
            group.append(label);
            sectors.append(group);
            cards.set(prize.id, group);
        });
        const prizeList = document.createElement('ul');
        prizeList.className = 'sr-only';
        game.prizes.forEach(prize => {
            const item = document.createElement('li');
            item.textContent = prize.name;
            prizeList.append(item);
        });
        pool.append(prizeList);

        function updateCount() {
            count.textContent = `已抽 ${state.history.length} / ${game.maxDraws} 次`;
        }

        function setRotation(angle, duration = 0) {
            wheel.style.transition = 'none';
            wheel.style.transform = `rotate(${rotation}deg)`;
            // 提交上一帧角度，连续两次抽取时也能从当前停点转动。
            void wheel.getBoundingClientRect();
            wheel.style.transition = duration && !reduced
                ? `transform ${duration}ms cubic-bezier(.12,.65,.16,1)` : 'none';
            rotation = angle;
            wheel.style.transform = `rotate(${rotation}deg)`;
        }

        function render(animate = false) {
            const prize = state.lastPrize;
            const all = state.surpriseUnlocked;
            paper.classList.remove('is-jackpot-reveal');
            paper.classList.toggle('has-jackpot', all);
            if (animate && all && !reduced) paper.classList.add('is-jackpot-reveal');
            jackpot.hidden = !all;
            center.textContent = all ? '∞' : '♥';
            result.hidden = !prize;
            resultName.textContent = prize?.name || '';
            updateCount();
            drawButton.disabled = !game.prizes.length;
            drawButton.textContent = state.remaining === 0
                ? '收好全部惊喜' : (prize ? '再转一次' : '转动生日好运');
            trigger.setAttribute('aria-label', prize
                ? (prize.isRetry ? '继续抽取生日礼物' : '查看抽中的生日礼物')
                : '抽取生日礼物');
            cards.forEach((card, id) => {
                const selected = all
                    ? !game.prizes.find(item => item.id === id).isRetry
                    : prize?.id === id;
                card.classList.toggle('is-winner', selected);
            });
            status.textContent = all ? '礼物1—6，全部送给你。'
                : (prize ? '再转一次，好运就在下一圈。' : '三次机会，转一份生日好运。');
            if (!state.saved && prize) status.textContent += ' 本次打开期间会保留进度。';
        }

        function finish(celebration = true) {
            root.clearTimeout(timer);
            timer = null;
            drawing = false;
            paper.classList.remove('is-drawing');
            pool.setAttribute('aria-busy', 'false');
            render(celebration && !dialog.hidden);
            if (celebration && !dialog.hidden) {
                const rect = (state.surpriseUnlocked ? jackpot : result).getBoundingClientRect();
                celebrate(rect.left + rect.width / 2, rect.top + rect.height / 2,
                    reduced ? 5 : (state.surpriseUnlocked ? 48 : 12));
            }
        }

        function draw() {
            if (drawing || !game.prizes.length) return;
            state = game.draw();
            if (!state.added) {
                render();
                closeDialog(dialog);
                return;
            }
            drawing = true;
            const activeRound = ++round;
            updateCount();
            result.hidden = true;
            jackpot.hidden = true;
            paper.classList.remove('has-jackpot', 'is-jackpot-reveal');
            cards.forEach(card => card.classList.remove('is-winner'));
            paper.classList.add('is-drawing');
            pool.setAttribute('aria-busy', 'true');
            drawButton.disabled = true;
            drawButton.textContent = '转盘转动中…';
            status.textContent = '指针转呀转，惊喜正在靠近…';
            const duration = state.isSurprise ? 10000 : 8000;
            const landing = state.isSurprise
                ? game.retryPrizes[Math.floor(Math.random() * game.retryPrizes.length)]
                : state.prize;
            const index = game.prizes.findIndex(prize => prize.id === landing.id);
            setRotation(rotationForPrize(rotation, index, game.prizes.length,
                state.isSurprise ? 12 : 9), duration);
            timer = root.setTimeout(() => {
                if (activeRound === round && drawing) finish();
            }, duration);
        }

        function reset() {
            round++;
            root.clearTimeout(timer);
            timer = null;
            drawing = false;
            state = game.reset();
            paper.classList.remove('is-drawing');
            pool.setAttribute('aria-busy', 'false');
            setRotation(0);
            render();
            paper.querySelector('.gift-content').scrollTop = 0;
            status.textContent = '已重置为 0 次，可以重新测试抽奖。';
        }

        function sync() {
            // 关闭或重新打开弹窗不会打断计时，也不会提前展示第三次结果。
            if (drawing) return;
            state = game.read();
            if (state.lastPrize && !state.surpriseUnlocked) {
                const index = game.prizes.findIndex(prize => prize.id === state.lastPrize.id);
                setRotation(mod(-index * slice));
            }
            render();
        }

        sync();
        return { draw, reset, sync, close: () => closeDialog(dialog) };
    }

    root.BirthdayGiftWheel = { create, rotationForPrize };
})(typeof window === 'undefined' ? globalThis : window);
