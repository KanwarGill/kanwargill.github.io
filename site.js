(function () {
    'use strict';

    const root = document.documentElement;
    const $ = (s, el = document) => el.querySelector(s);
    const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

    const clean = root.classList.contains('clean');

    // Swap versions. The page is reloaded because each one sets up its own motion.
    const swap = $('.switch');
    const other = clean ? 'terminal' : 'clean';
    swap.hidden = false;
    swap.title = `Switch to the ${other} version`;
    swap.setAttribute('aria-label', swap.title);
    swap.addEventListener('click', () => {
        const url = new URL(location.href);
        url.searchParams.set('v', other);
        try {
            localStorage.setItem('version', other);
            url.searchParams.delete('v');
        } catch (e) { /* storage blocked: keep the choice in the link */ }
        history.replaceState(null, '', url);
        location.reload();
    });

    // Easter eggs in the terminal version, checked every minute.
    function checkClock() {
        const now = new Date();
        const h = now.getHours();
        root.classList.toggle('night', h >= 23 || h < 5);
        root.classList.toggle('leet', (h === 1 || h === 13) && now.getMinutes() === 37);
    }
    if (!clean) {
        checkClock();
        setInterval(checkClock, 60000);
    }

    // Mobile menu
    const toggle = $('.nav-toggle');
    const links = $('.nav-links');
    const setMenu = (open) => {
        toggle.setAttribute('aria-expanded', String(open));
        links.classList.toggle('open', open);
    };
    toggle.addEventListener('click', () => setMenu(!links.classList.contains('open')));
    links.addEventListener('click', () => setMenu(false));
    document.addEventListener('click', (e) => { if (!e.target.closest('.nav')) setMenu(false); });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); toggle.focus(); }
    });

    // Highlight the section in view
    const spy = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            const link = $(`.nav-links a[href="#${entry.target.id}"]`);
            if (!link) return;
            if (entry.isIntersecting) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        });
    }, { rootMargin: '-45% 0px -54% 0px' });
    $$('main section').forEach((s) => spy.observe(s));

    // Commit graph: one path for main, one for the teaching branch.
    const log = $('#log');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'graph');
    svg.setAttribute('aria-hidden', 'true');
    const mainPath = svg.appendChild(document.createElementNS(NS, 'path'));
    const teachPath = svg.appendChild(document.createElementNS(NS, 'path'));
    teachPath.setAttribute('class', 'teaching');
    const graphItem = document.createElement('li');
    graphItem.setAttribute('role', 'presentation');
    graphItem.appendChild(svg);
    log.prepend(graphItem);

    function drawGraph() {
        const at = (el) => {
            const n = $('.node', el);
            return { x: n.offsetLeft + n.offsetWidth / 2, y: el.offsetTop + n.offsetTop + n.offsetHeight / 2 };
        };
        const main = $$('.commit[data-lane="main"]').map(at);
        const teach = $$('.commit[data-lane="teaching"]').map(at);
        const merge = at($('#merge'));
        const fork = at($('#fork'));
        const first = teach[0];
        const last = teach[teach.length - 1];
        const bend = 44;
        mainPath.setAttribute('d', `M${main[0].x} ${main[0].y}V${main[main.length - 1].y}`);
        teachPath.setAttribute('d',
            `M${merge.x} ${merge.y}C${merge.x} ${merge.y + bend / 2} ${first.x} ${merge.y + bend / 2} ${first.x} ${merge.y + bend}` +
            `V${Math.max(last.y, fork.y - bend)}` +
            `C${first.x} ${fork.y - bend / 2} ${fork.x} ${fork.y - bend / 2} ${fork.x} ${fork.y}`);
    }
    if (!clean) {
        drawGraph();
        new ResizeObserver(drawGraph).observe(log);
    }

    // Everything below is motion. Without GSAP the page is already complete.
    if (!window.gsap || !window.ScrollTrigger || !window.ScrambleTextPlugin) {
        root.classList.remove('boot');
        return;
    }
    gsap.registerPlugin(ScrollTrigger, ScrambleTextPlugin);

    const format = {
        time: (v) => (v >= 60 ? `${Math.round(v / 60)} min` : `${Math.round(v)} sec`),
        rows: (v) => (v >= 1000 ? `${Math.round(v / 1000)}B` : `${Math.round(v)}M`),
        percent: (v) => `${Math.round(v)}%`,
        count: (v) => (v >= 100 ? '100+' : `${Math.round(v)}`)
    };

    // Reveal a command one character at a time, with a caret riding along.
    function typeIn(el) {
        const text = $('.type-text', el);
        const n = text.textContent.length;
        let caret = $('.caret', el);
        if (!caret) {
            caret = document.createElement('span');
            caret.className = 'caret';
            caret.setAttribute('aria-hidden', 'true');
            el.appendChild(caret);
        }
        const run = { duration: n * 0.045, ease: `steps(${n})` };
        return gsap.timeline()
            .set(caret, { autoAlpha: 1 })
            .fromTo(text, { clipPath: 'inset(-10% 100% -10% 0%)' }, { clipPath: 'inset(-10% 0% -10% 0%)', ...run }, 0)
            .fromTo(caret, { left: '0%' }, { left: '100%', ...run }, 0);
    }

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Hero. Skipped if the failsafe already showed it or the visitor landed further down.
        const intro = root.classList.contains('boot') && window.scrollY < 100;
        if (intro && clean) {
            gsap.fromTo('[data-boot]', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.1, ease: 'power2.out' });
        } else if (intro) {
            const cmd = $('.hero .type');
            const names = $$('h1 span');
            gsap.set('[data-hero-cmd]', { opacity: 1 });
            gsap.set('[data-boot]', { opacity: 0 });
            const tl = gsap.timeline({ delay: 0.15 }).add(typeIn(cmd));
            names.forEach((el, i) => {
                tl.to(el, { duration: 0.9, scrambleText: { text: el.textContent, chars: '01/_$#*+=', speed: 0.6 } }, i * 0.15);
            });
            tl.to('[data-boot]', { opacity: 1, duration: 0.01, stagger: 0.14 }, 0.85);
            tl.add(() => $('.caret', cmd).classList.add('idle'));
            const skip = () => tl.progress(1);
            ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, skip, { once: true, passive: true }));
        }
        root.classList.remove('boot');

        // Section headings type themselves, then their output prints line by line.
        if (!clean) $$('h2 .type').forEach((el) => {
            const tl = typeIn(el).pause(0);
            tl.to($('.caret', el), { autoAlpha: 0, duration: 0.01 }, '+=0.5');
            ScrollTrigger.create({ trigger: el, start: 'top 85%', once: true, onEnter: () => tl.play() });
        });
        const print = (lines, trigger) => gsap.from(lines, {
            ...(clean ? { opacity: 0, y: 16, duration: 0.6, stagger: 0.08 } : { opacity: 0, x: -10, duration: 0.25, stagger: 0.06 }),
            ease: 'power1.out',
            scrollTrigger: { trigger, start: 'top 82%', once: true }
        });
        $$('[data-print]').forEach((el) => print(Array.from(el.children), el));
        $$('.commit').forEach((el) => print($$(':scope > :not(.node):not(ul), :scope > ul > li', el), el));

        // Before / after: the new bar starts at the old size and collapses to scale.
        $$('.diff').forEach((el) => {
            const out = $('[data-count]', el);
            const final = out.textContent;
            const [from, to] = out.dataset.count.split(',').map(Number);
            const n = { v: from };
            gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 92%', once: true }, onComplete: () => { out.textContent = final; } })
                .from($('.after i', el), { width: '100%', duration: 1.3, ease: 'power3.inOut' }, 0.2)
                .to(n, { v: to, duration: 1.3, ease: 'power3.inOut', onUpdate: () => { out.textContent = format[out.dataset.format](n.v); } }, 0.2);
            out.textContent = format[out.dataset.format](from);
        });

        const finish = () => ScrollTrigger.getAll().forEach((t) => t.animation && t.animation.progress(1));
        addEventListener('beforeprint', finish);
        const stop = () => removeEventListener('beforeprint', finish);
        if (clean) return stop;

        // The graph is drawn by scrolling, and nodes light up as the line reaches them.
        log.classList.add('scrubbed');
        gsap.fromTo(svg, { clipPath: 'inset(0% -20% 100% -20%)' }, {
            clipPath: 'inset(0% -20% 0% -20%)', ease: 'none',
            scrollTrigger: { trigger: log, start: 'top 60%', end: 'bottom 60%', scrub: true }
        });
        const years = $('#side-years');
        const ref = $('#side-ref');
        const show = (el) => {
            if (years.dataset.now === el.dataset.years) return;
            years.dataset.now = el.dataset.years;
            ref.classList.toggle('teaching', el.dataset.lane === 'teaching');
            gsap.to(years, { duration: 0.45, overwrite: true, scrambleText: { text: el.dataset.years, chars: '0123456789', speed: 1 } });
            gsap.to(ref, { duration: 0.45, overwrite: true, scrambleText: { text: el.dataset.lane, chars: 'lowerCase', speed: 1 } });
        };
        const commits = $$('.commit');
        commits.forEach((el, i) => ScrollTrigger.create({
            trigger: $('.node', el), start: 'center 60%',
            onEnter: () => { el.classList.add('lit'); show(el); },
            onLeaveBack: () => { el.classList.remove('lit'); if (i) show(commits[i - 1]); }
        }));

        return () => {
            stop();
            log.classList.remove('scrubbed');
        };
    });
    root.classList.remove('boot');

    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
}());
