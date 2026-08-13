/* Verification harness — drives the real page in Chromium.
   Run: node verify.mjs   (server must be on :8123)
   Not part of the site; delete freely. */
import { chromium } from 'playwright';

const URL = 'http://localhost:8123/index.html';
const out = {};
const browser = await chromium.launch();

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const page = await ctx.newPage();
  const errors = [], failures = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) failures.push(r.status() + ' ' + r.url().split('/').pop()); });
  return { page, ctx, errors, failures };
}

/* ── 1. desktop: plugins, triggers, layout ───────────────── */
{
  const { page, ctx, errors, failures } = await newPage();
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  out.desktop = await page.evaluate(() => {
    const all = ScrollTrigger.getAll();
    return {
      plugins: {
        gsap: gsap.version,
        ScrollTrigger: typeof ScrollTrigger !== 'undefined',
        SplitText: typeof SplitText !== 'undefined',
        Flip: typeof Flip !== 'undefined',
        Lenis: typeof Lenis !== 'undefined',
        Matter: typeof Matter !== 'undefined'
      },
      lenisAttached: document.documentElement.classList.contains('lenis'),
      triggers: all.length,
      scrubbed: all.filter(s => s.vars.scrub).length,
      pinned: all.filter(s => s.pin).length,
      splitChars: document.querySelectorAll('.wordmark .ch').length,
      splitWords: document.querySelectorAll('.pricing-head .mega [class*=word], .pricing-head .mega div').length,
      tiers: document.querySelectorAll('.tier').length,
      posts: document.querySelectorAll('.post').length,
      filters: document.querySelectorAll('.filter').length,
      decor: document.querySelectorAll('.decor').length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      docHeight: document.documentElement.scrollHeight
    };
  });
  out.desktopErrors = errors; out.desktopHttp = failures;

  /* searchbar must be hidden at top, shown after hero */
  out.searchbar = {};
  out.searchbar.atTop = await page.evaluate(() => {
    const b = document.querySelector('.searchbar');
    return { opacity: +getComputedStyle(b).opacity.slice(0, 4) };
  });
  await page.evaluate(() => window.scrollTo(0, 1600));
  await page.waitForTimeout(1400);
  out.searchbar.afterHero = await page.evaluate(() => {
    const b = document.querySelector('.searchbar');
    return { opacity: +getComputedStyle(b).opacity.slice(0, 4) };
  });

  /* media must resolve from blurred/desaturated to sharp */
  out.mediaResolve = await page.evaluate(() => {
    // "saturate(1) blur(0px)" contains the word blur — read the actual px
    const blurPx = el => {
      const m = /blur\(([\d.]+)px\)/.exec(getComputedStyle(el).filter);
      return m ? parseFloat(m[1]) : 0;
    };
    const opacityOf = el => parseFloat(getComputedStyle(el).opacity);
    const thumbs = [...document.querySelectorAll('.thumb img')];
    const cells = [...document.querySelectorAll('.cell img')];
    return {
      thumbs: { total: thumbs.length, stillBlurred: thumbs.filter(i => blurPx(i) > 0.5).length,
                stillFaint: thumbs.filter(i => opacityOf(i) < 0.9).length },
      cells: { total: cells.length, stillBlurred: cells.filter(i => blurPx(i) > 0.5).length },
      dimClassLeft: document.querySelectorAll('.js-dim').length
    };
  });

  /* clip-path transition present on the takeover panels */
  await page.evaluate(() => { const s = document.querySelector('.takeover'); s.scrollIntoView(); });
  await page.waitForTimeout(1500);
  out.clipPath = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.takeover-left')).clipPath);

  await page.screenshot({ path: 'shot-pricing.png' });
  await ctx.close();
}

/* ── 2. pricing toggle + journal filters (interaction) ───── */
{
  const { page, ctx, errors } = await newPage();
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  await page.locator('.tier').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  const before = await page.evaluate(() => ({
    amounts: [...document.querySelectorAll('.tier-price .amount')].map(a => a.textContent),
    pillLeft: document.getElementById('togglePill').style.left
  }));
  await page.locator('.toggle-opt[data-period="yearly"]').click();
  await page.waitForTimeout(900);
  const after = await page.evaluate(() => ({
    amounts: [...document.querySelectorAll('.tier-price .amount')].map(a => a.textContent),
    pillLeft: document.getElementById('togglePill').style.left,
    activeIsYearly: document.querySelector('.toggle-opt.is-active').dataset.period
  }));
  out.pricingToggle = { before, after };

  await page.locator('.posts').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  const postsBefore = await page.evaluate(() =>
    [...document.querySelectorAll('.post')].filter(p => !p.classList.contains('is-hidden')).length);
  await page.locator('.filter[data-filter="craft"]').click();
  await page.waitForTimeout(900);
  const postsAfter = await page.evaluate(() => ({
    visible: [...document.querySelectorAll('.post')].filter(p => !p.classList.contains('is-hidden')).length,
    active: document.querySelector('.filter.is-active').dataset.filter
  }));
  out.journalFilter = { visibleBefore: postsBefore, ...postsAfter };
  out.interactionErrors = errors;
  await ctx.close();
}

/* ── 3. reduced motion ───────────────────────────────────── */
{
  const { page, ctx, errors } = await newPage({ reducedMotion: 'reduce' });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  out.reducedMotion = await page.evaluate(() => {
    const b = document.querySelector('.searchbar');
    const imgs = [...document.querySelectorAll('.thumb img, .cell img')];
    return {
      triggers: window.ScrollTrigger ? ScrollTrigger.getAll().length : 'n/a',
      searchbarOpacity: +getComputedStyle(b).opacity.slice(0, 4),
      blurredImages: imgs.filter(i => /blur\(([\d.]+)px\)/.test(getComputedStyle(i).filter)
        && parseFloat(/blur\(([\d.]+)px\)/.exec(getComputedStyle(i).filter)[1]) > 0.5).length,
      physicsLive: document.getElementById('physicsStage').classList.contains('is-live'),
      hiddenPosts: document.querySelectorAll('.post.is-hidden').length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth
    };
  });
  out.reducedMotionErrors = errors;
  await ctx.close();
}

/* ── 4. mobile ───────────────────────────────────────────── */
{
  const { page, ctx, errors } = await newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  out.mobile = await page.evaluate(() => ({
    triggers: ScrollTrigger.getAll().length,
    pinned: ScrollTrigger.getAll().filter(s => s.pin).length,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth
  }));
  out.mobileErrors = errors;
  await page.locator('.tiers').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'shot-mobile.png' });
  await ctx.close();
}

await browser.close();
console.log(JSON.stringify(out, null, 1));
