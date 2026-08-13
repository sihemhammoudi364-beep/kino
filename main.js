/* ═══════════════════════════════════════════════════════════
   KINO — motion layer
   GSAP (ScrollTrigger · SplitText · Flip) + Lenis, all local.

   · Lenis inertia scroll, driven by the GSAP ticker
   · SplitText char reveal on the wordmark, word reveal on headings
   · floating search bar that rises once the hero is passed
   · scattered media that resolves from blurred/desaturated to sharp
   · pinned horizontal block with a scrubbed heading translation
   · circular clip-path reveals between light and dark sections
   · Flip-driven billing toggle, staggered tiers, journal filters

   Easing convention: power3.out for entrances, power2.inOut for
   anything scrubbed. Staggers stay in the 0.05–0.1s range.
   Every effect is gated behind prefers-reduced-motion.
   ═══════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGSAP = typeof window.gsap !== 'undefined';

  const hasSplit = typeof window.SplitText !== 'undefined';
  const hasFlip = typeof window.Flip !== 'undefined';

  /* ── wordmark → characters (SplitText, with a manual fallback) ── */
  const mark = document.querySelector('[data-split]');
  if (mark && !(hasGSAP && hasSplit && !reduced)) {
    mark.innerHTML = [...mark.textContent]
      .map(c => `<span class="ch">${c}</span>`).join('');
  }

  /* ── wrap heading lines so they can mask upward ───────── */
  document.querySelectorAll('[data-lines]').forEach(el => {
    el.innerHTML = el.innerHTML.split(/<br\s*\/?>/i)
      .map(part => `<span class="ln"><span>${part.trim()}</span></span>`).join('');
  });
  const stmt = document.querySelector('.statement');
  if (stmt && !stmt.querySelector('.ln')) {
    stmt.innerHTML = `<span class="ln"><span>${stmt.textContent.trim()}</span></span>`;
  }

  /* ── mobile menu ──────────────────────────────────────── */
  const toggle = document.querySelector('.nav-toggle');
  const panel = document.getElementById('navPanel');
  if (toggle && panel) {
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      panel.hidden = open;
    });
    panel.addEventListener('click', e => {
      if (e.target.tagName === 'A') {
        toggle.setAttribute('aria-expanded', 'false');
        panel.hidden = true;
      }
    });
  }

  /* ── video: only attach + play the demo if the file exists ─ */
  document.querySelectorAll('video.demo').forEach(v => {
    v.addEventListener('error', () => { v.setAttribute('data-missing', ''); }, { once: true });
    if (!reduced) {
      const io = new IntersectionObserver(entries => {
        entries.forEach(e => {
          if (e.isIntersecting) { v.play().catch(() => {}); } else { v.pause(); }
        });
      }, { threshold: 0.25 });
      io.observe(v);
    }
  });

  /* ── reduced motion: show everything, wire nothing ────── */
  if (reduced || !hasGSAP) {
    document.querySelectorAll('.ch, .ln > span, .hero-tag .line > span')
      .forEach(el => { el.style.transform = 'none'; el.style.opacity = '1'; });
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  if (hasSplit) gsap.registerPlugin(SplitText);
  if (hasFlip) gsap.registerPlugin(Flip);

  const EASE_IN = 'power3.out';        // entrances
  const EASE_SCRUB = 'power2.inOut';   // pinned / scrubbed

  /* ── Lenis smooth scroll, driven by the GSAP ticker ─────
     ScrollTrigger.update runs off Lenis's scroll event, and Lenis's
     rAF is handed to gsap.ticker so both share one loop. */
  /* ignoreMobileResize stops the address bar showing/hiding from
     re-measuring pinned sections mid-scroll. */
  ScrollTrigger.config({ ignoreMobileResize: true });

  let lenis = null;
  if (typeof window.Lenis !== 'undefined') {
    /* syncTouch hands touch scrolling to Lenis as well, so the pinned
       horizontal block behaves the same on phone as on desktop instead
       of fighting the browser's native touch scroll. */
    lenis = new Lenis({
      duration: 1.1,
      smoothWheel: true,
      syncTouch: true,
      syncTouchLerp: 0.09,
      touchInertiaMultiplier: 12
    });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    window.lenis = lenis;               // handy for debugging
  }

  /* ── SplitText: wordmark into chars, headings into words ── */
  let markChars = '.wordmark .ch';
  if (hasSplit && mark) {
    const s = new SplitText(mark, { type: 'chars', charsClass: 'ch' });
    markChars = s.chars;
  }
  document.querySelectorAll('[data-split-words]').forEach(el => {
    if (!hasSplit) return;
    const s = new SplitText(el, { type: 'lines,words', linesClass: 'ln' });
    el.__words = s.words;
  });

  /* ═══ 1. load reveal ═══════════════════════════════════ */
  const intro = gsap.timeline({ defaults: { ease: EASE_IN } });

  intro.from('.nav-inner > *', { y: -14, opacity: 0, duration: .7, stagger: .05 })
    .from(markChars, {
      yPercent: 118, opacity: 0, duration: 1.15, stagger: .07, ease: 'expo.out'
    }, .1)
    .from('.hero-tag .line > span', {
      yPercent: 110, duration: .95, stagger: .08
    }, .42)
    .from('.cta', { y: 22, opacity: 0, duration: .8 }, .72);

  /* ═══ 2. scattered media resolves into focus ═══════════
     Every thumbnail gets a small random rotation and offset so the
     grid reads as scattered rather than ruled, then each one is
     given its OWN trigger at "top 80%" — no scrub — that lifts it
     from blurred/desaturated/faint to sharp, full colour, opaque.
     Neighbours share a trigger batch so they stagger in together. */
  const scatter = gsap.utils.toArray('.thumb');
  scatter.forEach(el => {
    gsap.set(el, {
      rotation: gsap.utils.random(-4.5, 4.5),
      xPercent: gsap.utils.random(-2, 2),
      yPercent: gsap.utils.random(-2, 2)
    });
  });

  const resolveMedia = (els, stagger) => {
    els.forEach(el => el.classList.add('js-dim'));
    ScrollTrigger.batch(els, {
      start: 'top 80%',
      once: true,
      onEnter: batch => {
        gsap.to(batch, {
          opacity: 1, y: 0, scale: 1, duration: .9, ease: EASE_IN,
          stagger, overwrite: 'auto'
        });
        batch.forEach((b, i) => {
          const img = b.querySelector('img');
          if (!img) { b.classList.remove('js-dim'); return; }
          gsap.to(img, {
            filter: 'saturate(1) blur(0px)', opacity: 1,
            duration: 1.0, ease: EASE_IN, delay: i * stagger,
            onComplete() { b.classList.remove('js-dim'); }
          });
        });
      }
    });
  };

  gsap.set(scatter, { y: 26, scale: .94 });
  resolveMedia(scatter, .06);

  const cells = gsap.utils.toArray('.archive-grid .cell');
  gsap.set(cells, { y: 20, scale: .95 });
  resolveMedia(cells, .05);

  /* ═══ 3. logo marquee ══════════════════════════════════ */
  const track = document.getElementById('marqueeTrack');
  if (track) {
    track.innerHTML += track.innerHTML;             // seamless loop needs a second copy
    const half = () => track.scrollWidth / 2;
    gsap.to(track, {
      x: () => -half(),
      duration: 34,
      ease: 'none',
      repeat: -1,
      modifiers: { x: gsap.utils.unitize(x => parseFloat(x) % half()) }
    });
  }

  /* ═══ 4. line reveals on every masked heading ══════════
     Slides inside the horizontal block are excluded — they are
     driven by containerAnimation in section 6 instead, and running
     both would fight over the same nodes. */
  gsap.utils.toArray('.statement, .mega, .h-md')
    .filter(h => !h.closest('.slide-copy')).forEach(h => {
    const lines = h.querySelectorAll('.ln > span');
    gsap.from(lines.length ? lines : h, {
      yPercent: lines.length ? 108 : 0,
      opacity: lines.length ? 1 : 0,
      y: lines.length ? 0 : 24,
      duration: 1.05,
      ease: 'expo.out',
      stagger: .09,
      scrollTrigger: { trigger: h, start: 'top 86%' }
    });
  });

  gsap.utils.toArray('.eyebrow, .lede, .link-arrow, .btn-solid, .chips, .archive-bar')
    .filter(el => !el.closest('.slide-copy')).forEach(el => {
      gsap.from(el, {
        y: 20, opacity: 0, duration: .85, ease: 'expo.out',
        scrollTrigger: { trigger: el, start: 'top 92%' }
      });
    });

  /* ═══ 5. floating search bar ═══════════════════════════
     Hidden at load, rises once the hero is scrolled past, then
     stays pinned for the rest of the page. onLeaveBack tucks it
     away again if the user returns to the top. */
  const bar = document.querySelector('.searchbar');
  if (bar) {
    gsap.set(bar, { yPercent: 150, opacity: 0, xPercent: -50 });
    const show = () => gsap.to(bar, { yPercent: 0, opacity: 1, duration: .8, ease: EASE_IN, overwrite: true });
    const hide = () => gsap.to(bar, { yPercent: 150, opacity: 0, duration: .5, ease: 'power2.in', overwrite: true });
    ScrollTrigger.create({
      trigger: '.hero',
      start: 'bottom 85%',
      onEnter: show,
      onLeaveBack: hide
    });
  }

  /* ═══ 5b. idle floating loops on decorative shapes ═════
     Slow, offset, infinite — enough to keep the page breathing
     without competing with anything the user is reading. */
  gsap.utils.toArray('.decor, .ghost-chip, .spark').forEach((el, i) => {
    gsap.to(el, {
      y: gsap.utils.random(-13, -7),
      rotation: gsap.utils.random(-3, 3),
      duration: gsap.utils.random(2.8, 4.2),
      ease: 'sine.inOut',
      repeat: -1, yoyo: true, delay: i * .22
    });
  });

  /* ═══ 6. pinned horizontal block ═══════════════════════
     The reference pins .intro-horizontal-block and translates a
     3-slide track sideways: 2880px of travel across 1350px of
     scroll — a 0.47 scroll-to-travel ratio, reproduced below.
     This is scrub #1 of the two on the page. */
  const hTrack = document.getElementById('htrack');
  const hscroll = document.getElementById('hscroll');
  let hTween = null;

  /* Scroll distance per slide is derived from the viewport rather than
     hardcoded, so a slide takes the same FELT amount of scrolling on
     every device. A fixed 0.47 is tuned to a wide screen: on a 390px
     phone it burns all three slides in under half a screen.
     At 1440×900 this returns 0.469 — the reference's exact ratio. */
  const scrollRatio = () => (0.75 * window.innerHeight) / window.innerWidth;

  const buildHorizontal = () => {
    if (hTween) { hTween.scrollTrigger && hTween.scrollTrigger.kill(); hTween.kill(); hTween = null; }
    if (!hTrack) return;
    gsap.set(hTrack, { x: 0 });

    const travel = () => Math.max(0, hTrack.scrollWidth - window.innerWidth);
    hTween = gsap.to(hTrack, {
      x: () => -travel(),
      ease: 'none',
      scrollTrigger: {
        trigger: hscroll,
        start: 'top top',
        end: () => '+=' + travel() * scrollRatio(),
        pin: true,
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true
      }
    });
  };
  buildHorizontal();
  ScrollTrigger.addEventListener('refreshInit', () => { if (hTrack) gsap.set(hTrack, { x: 0 }); });

  /* Rebuild on WIDTH changes only. On phones a resize fires every time
     the URL bar slides away, which is a height-only change — rebuilding
     there would restart the pin mid-scroll. */
  let lastW = window.innerWidth, resizeT;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      buildHorizontal();
      buildSlideMotion();      // re-bind to the new containerAnimation
      ScrollTrigger.refresh();
    }, 200);
  });

  /* Slide reveals + heading drift.
     Built as a function because both hang off hTween's containerAnimation
     — when buildHorizontal() recreates that tween on a width change, these
     have to be rebuilt too or they keep pointing at a dead animation. */
  let slideTweens = [];
  const buildSlideMotion = () => {
    slideTweens.forEach(t => { t.scrollTrigger && t.scrollTrigger.kill(); t.kill(); });
    slideTweens = [];

    /* The drift is a percentage of the heading's OWN width. On a wide
       slide 12% sits inside the padding; on a 390px phone the heading
       fills the column, so the same 12% shoves it off the left edge. */
    const drift = window.innerWidth < 700 ? 3.5 : 12;

    gsap.utils.toArray('.slide-copy').forEach(slide => {
      const bits = slide.querySelectorAll('.eyebrow, .ln > span, .lede, .btn-solid');
      slideTweens.push(gsap.from(bits, {
        y: 26, opacity: 0, duration: .8, ease: EASE_IN, stagger: .06,
        scrollTrigger: {
          trigger: slide,
          containerAnimation: hTween || undefined,
          start: hTween ? 'left 72%' : 'top 84%'
        }
      }));

      const head = slide.querySelector('.mega');
      if (head && hTween) {
        gsap.set(head, { xPercent: 0 });
        slideTweens.push(gsap.fromTo(head,
          { xPercent: drift },
          {
            xPercent: -drift, ease: EASE_SCRUB,
            scrollTrigger: {
              trigger: slide,
              containerAnimation: hTween,
              start: 'left right', end: 'right left', scrub: true
            }
          }));
      }
    });
  };
  buildSlideMotion();

  /* ═══ 6b. physics stage ════════════════════════════════
     The reference runs its stat pills through a physics container
     rather than parallax — they drop in, collide and settle. Bodies
     are simulated by Matter.js and mirrored onto the DOM nodes.
     Falls back to the static flex cluster if Matter is unavailable. */
  const stage = document.getElementById('physicsStage');
  if (stage && typeof window.Matter !== 'undefined') {
    const { Engine, World, Bodies, Body, Runner } = Matter;
    let engine = null, runner = null, items = [], started = false;

    const boot = () => {
      if (started) return;
      const W = stage.clientWidth, H = stage.clientHeight;
      if (!W || !H) return;
      started = true;

      // measure every child while the static layout still applies
      const nodes = [...stage.children];
      const boxes = nodes.map(n => {
        const r = n.getBoundingClientRect();
        return { w: Math.max(r.width, 24), h: Math.max(r.height, 24) };
      });

      stage.classList.add('is-live');           // switch to absolute positioning

      engine = Engine.create();
      engine.gravity.y = 1.4;

      /* The bin is narrower than the stage and its floor sits above the
         bottom edge, so the bodies stack several rows deep and fill the
         frame the way the reference's do, instead of settling into one
         flat line along the bottom. */
      /* 17% a side is right on a wide stage but strangles a 390px one —
         the widest pill is ~230px, so the pile ends up single-file and
         off-centre. Narrow screens get a much smaller inset. */
      const wall = 200;
      const inset = W < 700 ? W * 0.04 : W * 0.17;
      const floorY = H * 0.9;
      World.add(engine.world, [
        Bodies.rectangle(W / 2, floorY + wall / 2, W * 3, wall, { isStatic: true }),
        Bodies.rectangle(inset - wall / 2, H / 2, wall, H * 6, { isStatic: true }),
        Bodies.rectangle(W - inset + wall / 2, H / 2, wall, H * 6, { isStatic: true })
      ]);

      items = nodes.map((node, i) => {
        const { w, h } = boxes[i];
        const isRound = node.classList.contains('circle') || node.classList.contains('eye');
        const x = gsap.utils.random(inset + w / 2 + 8, W - inset - w / 2 - 8);
        const y = gsap.utils.random(-H * 0.55, -h);     // start just above the stage, drop in
        const opts = { restitution: .35, friction: .4, frictionAir: .008, density: .001 };
        const body = isRound
          ? Bodies.circle(x, y, Math.max(w, h) / 2, opts)
          : Bodies.rectangle(x, y, w, h, { ...opts, chamfer: { radius: Math.min(h / 2, 24) } });

        if (node.classList.contains('bubble')) {
          /* Text pills are given one fixed readable tilt and infinite
             inertia, so they collide as angled rectangles but never spin
             to upside-down where the label becomes unreadable. */
          Body.setAngle(body, gsap.utils.random(-0.28, 0.28));
          Body.setInertia(body, Infinity);
        } else {
          Body.setAngularVelocity(body, gsap.utils.random(-.06, .06));
        }
        World.add(engine.world, body);
        node.style.width = w + 'px';
        node.style.height = h + 'px';
        return { node, body, w, h };
      });

      // step the sim forward before it's on screen so the pile has
      // already begun settling by the time the slide is reached
      for (let i = 0; i < 90; i++) Engine.update(engine, 1000 / 60);

      runner = Runner.create();
      Runner.run(runner, engine);
      gsap.ticker.add(sync);
      sync();

      /* Pills spring in as they enter, then the simulation owns them.
         sync() rewrites `transform` every frame, so the scale is tweened
         on the item record and composed there rather than set by GSAP
         directly on the node — otherwise it would be overwritten. */
      items.forEach(it => { it.s = 0; it.node.style.opacity = '0'; });
      gsap.to(items, {
        s: 1, duration: .7, ease: 'back.out(1.7)', stagger: .05,
        onUpdate() { items.forEach(it => { it.node.style.opacity = String(Math.min(1, it.s * 2)); }); }
      });
    };

    const sync = () => {
      for (const it of items) {
        const { x, y } = it.body.position;
        const s = it.s === undefined ? 1 : it.s;
        it.node.style.transform =
          `translate(${x - it.w / 2}px, ${y - it.h / 2}px) rotate(${it.body.angle}rad) scale(${s})`;
      }
    };

    // boot when the stage is first reached, and only once
    ScrollTrigger.create({
      trigger: hscroll || stage,
      start: 'top bottom',
      once: true,
      onEnter: boot
    });
  }

  /* ═══ 7. light → dark section transition ═══════════════
     A circular mask grows from the centre of the colour panel and
     swallows the section, instead of the block cutting in hard.
     Scrubbed over a short range so it resolves quickly rather than
     dragging the whole way down the section. */
  gsap.utils.toArray('.takeover').forEach(sec => {
    const panel = sec.querySelector('.takeover-left');
    const disc = sec.querySelector('.disc');

    gsap.fromTo(panel,
      { clipPath: 'circle(0% at 50% 50%)' },
      {
        clipPath: 'circle(150% at 50% 50%)',
        ease: EASE_SCRUB,
        scrollTrigger: { trigger: sec, start: 'top 92%', end: 'top 35%', scrub: true }
      });

    if (disc) {
      gsap.from(disc, {
        scale: .55, opacity: 0, duration: 1.1, ease: EASE_IN,
        scrollTrigger: { trigger: sec, start: 'top 70%' }
      });
    }
  });

  /* ═══ 8. panels & boards ═══════════════════════════════ */
  gsap.utils.toArray('.panel-media, .board').forEach(el => {
    gsap.from(el, {
      y: 56, opacity: 0, duration: 1, ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 85%' }
    });
  });
  gsap.utils.toArray('.pin').forEach((el, i) => {
    gsap.from(el, {
      scale: .82, opacity: 0, rotate: i % 2 ? 4 : -4,
      duration: .8, ease: 'back.out(1.5)', delay: i * .06,
      scrollTrigger: { trigger: el.closest('.board'), start: 'top 76%' }
    });
  });
  gsap.utils.toArray('.cursor').forEach((el, i) => {
    gsap.to(el, {
      x: i ? -26 : 30, y: i ? 18 : -22,
      duration: 2.6 + i, ease: 'sine.inOut', repeat: -1, yoyo: true
    });
  });

  /* ═══ 9. footer wordmark ═══════════════════════════════
     Scrub #2 of two — the reference scrubs its footer logo the
     same way (footer-logo-i-door, 10352→10712). */
  gsap.fromTo('.foot-mark',
    { yPercent: 22 },
    { yPercent: 0, ease: 'none',
      scrollTrigger: { trigger: '.footer', start: 'top 85%', end: 'bottom bottom', scrub: true } });

  /* ═══ 10. pricing ══════════════════════════════════════ */

  /* headline: SplitText word stagger on scroll into view */
  const priceHead = document.querySelector('.pricing-head .mega');
  if (priceHead) {
    gsap.from(priceHead.__words || priceHead, {
      yPercent: 100, opacity: 0, duration: .8, ease: EASE_IN, stagger: .05,
      scrollTrigger: { trigger: priceHead, start: 'top 82%' }
    });
  }

  /* tiers stagger in; the popular card lifts a touch further */
  gsap.from('.tier', {
    y: 46, opacity: 0, duration: .85, ease: EASE_IN, stagger: .08,
    scrollTrigger: { trigger: '.tiers', start: 'top 82%' }
  });
  const popular = document.querySelector('.tier.is-popular');
  if (popular) {
    gsap.fromTo(popular,
      { scale: .97 },
      {
        scale: 1.03, duration: .7, ease: 'back.out(1.6)', delay: .35,
        scrollTrigger: { trigger: '.tiers', start: 'top 82%' }
      });
  }

  /* billing toggle — the active pill is moved with Flip */
  const billing = document.getElementById('billingToggle');
  const pill = document.getElementById('togglePill');
  if (billing && pill) {
    const opts = [...billing.querySelectorAll('.toggle-opt')];

    const placePill = (btn, animate) => {
      const state = hasFlip && animate ? Flip.getState(pill) : null;
      pill.style.width = btn.offsetWidth + 'px';
      pill.style.left = btn.offsetLeft + 'px';
      if (state) Flip.from(state, { duration: .45, ease: EASE_IN, absolute: true });
      else if (animate) gsap.fromTo(pill, { scale: .9 }, { scale: 1, duration: .3, ease: EASE_IN });
    };

    const setPeriod = (btn, animate) => {
      opts.forEach(o => {
        const on = o === btn;
        o.classList.toggle('is-active', on);
        o.setAttribute('aria-pressed', String(on));
      });
      placePill(btn, animate);

      // swap the amounts, with a quick fade so the numbers don't just pop
      const key = btn.dataset.period === 'yearly' ? 'yearly' : 'monthly';
      document.querySelectorAll('.tier-price .amount').forEach(a => {
        const next = a.dataset[key];
        if (!next || next === a.textContent) return;
        gsap.to(a, {
          yPercent: -18, opacity: 0, duration: .16, ease: 'power2.in',
          onComplete() {
            a.textContent = next;
            gsap.fromTo(a, { yPercent: 18, opacity: 0 },
              { yPercent: 0, opacity: 1, duration: .28, ease: EASE_IN });
          }
        });
      });
    };

    opts.forEach(o => o.addEventListener('click', () => setPeriod(o, true)));
    setPeriod(opts[0], false);
    window.addEventListener('resize', () => {
      placePill(billing.querySelector('.toggle-opt.is-active'), false);
    });
  }

  /* ═══ 11. journal ══════════════════════════════════════ */
  gsap.from('.post', {
    y: 42, opacity: 0, duration: .8, ease: EASE_IN, stagger: .07,
    scrollTrigger: { trigger: '.posts', start: 'top 82%' }
  });

  /* image zoom on card hover */
  gsap.utils.toArray('.post').forEach(post => {
    const img = post.querySelector('.post-media img');
    if (!img) return;
    post.addEventListener('mouseenter', () =>
      gsap.to(img, { scale: 1.05, duration: .5, ease: EASE_IN }));
    post.addEventListener('mouseleave', () =>
      gsap.to(img, { scale: 1, duration: .5, ease: EASE_IN }));
  });

  /* filter pills — animated active state, filtered cards restagger */
  const filters = [...document.querySelectorAll('.filter')];
  const posts = [...document.querySelectorAll('.post')];
  if (filters.length) {
    filters.forEach(f => {
      f.addEventListener('click', () => {
        filters.forEach(o => {
          const on = o === f;
          o.classList.toggle('is-active', on);
          o.setAttribute('aria-pressed', String(on));
          gsap.to(o, {
            backgroundColor: on ? '#141414' : 'rgba(0,0,0,0)',
            color: on ? '#ffffff' : 'rgba(20,20,20,.6)',
            scale: on ? 1.06 : 1,
            duration: .35, ease: EASE_IN
          });
        });

        const want = f.dataset.filter;
        const keep = posts.filter(p => want === 'all' || p.dataset.topic === want);
        const drop = posts.filter(p => !keep.includes(p));

        gsap.to(drop, {
          opacity: 0, y: 14, duration: .22, ease: 'power2.in',
          onComplete() { drop.forEach(p => p.classList.add('is-hidden')); }
        });
        keep.forEach(p => p.classList.remove('is-hidden'));
        gsap.fromTo(keep,
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: .5, ease: EASE_IN, stagger: .05, delay: .12 });
      });
    });
    // paint the initial active pill so it matches the animated states
    gsap.set(filters[0], { backgroundColor: '#141414', color: '#ffffff' });
  }

  /* keyboard shortcut for the search field, like the reference */
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === '/') {
      e.preventDefault();
      document.getElementById('q')?.focus();
    }
  });

  ScrollTrigger.refresh();
})();
