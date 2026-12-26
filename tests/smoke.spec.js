// Smoke tests: each page (the classic backup included) loads at the current build with no console
// errors and no sideways scroll; the main flows work.
// The view counter and analytics are blocked, so test runs never count as visits.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const BUILD = String(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'version.json'), 'utf8')).v);
const DEMO = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'demo.json'), 'utf8'));
const STEPS = DEMO.journey.length;

test.beforeEach(async ({ page }) => {
  await page.route(/abacus\.jasoncameron\.dev|goatcounter\.com|gc\.zgo\.at/, (route) => route.abort());
});

async function open(page, url) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/net::|ERR_FAILED|Failed to load resource/.test(t)) return; // blocked counter calls
    errors.push(t);
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  const res = await page.goto(url);
  expect(res.status()).toBe(200);
  return errors;
}

async function noSidewaysScroll(page) {
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(sw).toBeLessThanOrEqual(iw);
}

for (const [name, url, ready] of [
  ['guided demo', '/', '#stage'],
  ['3D flight', '/live/', '#gl'],
  ['case study', '/case-study/', '.cs-hero'],
  ['classic guided demo', '/classic/', 'body.ready header'],
  ['classic 3D page', '/classic/live/', '#gl'],
  ['classic case study', '/classic/case-study/', '.hero'],
]) {
  test(`${name} loads clean at build ${BUILD}`, async ({ page }) => {
    const errors = await open(page, url);
    await expect(page.locator('meta[name="build"]')).toHaveAttribute('content', BUILD);
    await expect(page.locator(ready).first()).toBeVisible();
    await page.waitForTimeout(1200);
    await noSidewaysScroll(page);
    expect(errors).toEqual([]);
  });
}

test('autopilot.html redirects to the autopilot', async ({ page }) => {
  await page.goto('/autopilot.html');
  await expect(page).toHaveURL(/#go$/);
});

test('no page carries a stale ?v= build', async () => {
  const files = ['index.html', 'autopilot.html', 'live/index.html', 'case-study/index.html', 'README.md',
    'classic/index.html', 'classic/live/index.html', 'classic/case-study/index.html'];
  for (const f of files) {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const stale = [...s.matchAll(/\?v=(\d+)/g)].map((m) => m[1]).filter((v) => v !== BUILD);
    expect(stale, f).toEqual([]);
  }
});

const pad = (n) => String(n).padStart(2, '0');

test(`#go starts the ${STEPS}-step autopilot`, async ({ page }) => {
  const errors = await open(page, '/#go');
  await expect(page.locator('#play')).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 });
  await expect(page.locator('#counter')).toHaveText(`STEP 01 / ${STEPS}`);
  await expect(page.locator('#st-title')).toHaveText(DEMO.journey[0].title);
  expect(errors).toEqual([]);
});

for (const id of ['mcp-generate', 'jira-panel', 'rules', 'done']) {
  test(`deep link opens the ${id} step`, async ({ page }) => {
    const errors = await open(page, `/#step=${id}`);
    const i = DEMO.journey.findIndex((j) => j.id === id);
    await expect(page.locator('#counter')).toHaveText(`STEP ${pad(i + 1)} / ${STEPS}`);
    await expect(page.locator('#st-title')).toHaveText(DEMO.journey[i].title);
    await noSidewaysScroll(page);
    expect(errors).toEqual([]);
  });
}

test('a step card is at most 560 px tall and its controls fit on screen', async ({ page }) => {
  await open(page, '/#step=generate');
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const b = document.getElementById('stage').getBoundingClientRect(); return { h: b.height, bottom: b.bottom, ih: innerHeight }; });
  expect(r.h).toBeLessThanOrEqual(561);
  expect(r.bottom).toBeLessThanOrEqual(r.ih);
});

test('the Claude connector chat runs the whole journey', async ({ page }) => {
  await open(page, '/');
  const chat = page.locator('#p-mcp-claude');
  await expect(chat.locator('[data-st]')).toHaveCount(4);
  await expect(chat.locator('.p-card.bug')).toHaveCount(1);
  await expect(chat.locator('.p-card.bug .p-ev li')).toHaveCount(4);
});

test('3D flight: one wheel push moves exactly one chapter', async ({ page, isMobile }) => {
  test.skip(isMobile, 'wheel paging is a desktop gesture');
  await open(page, '/live/');
  await expect(page).toHaveURL(/#start$/, { timeout: 10_000 });
  await page.waitForTimeout(800);
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 120);
  await expect(page).toHaveURL(/#ingest$/, { timeout: 5_000 });
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/#ingest$/);
});

test('the classic demo stays reachable: GO still starts its autopilot', async ({ page }) => {
  const errors = await open(page, '/classic/#go');
  const go = page.locator('#go-btn');
  await expect(go).toBeVisible();
  await go.click();
  await expect(page.locator('#ap-step')).toHaveText(`1 / ${STEPS}`, { timeout: 10_000 });
  await expect(page.locator('#j-title')).toHaveText(DEMO.journey[0].title, { timeout: 10_000 });
  expect(errors).toEqual([]);
});

test('a playing run keeps the screen awake, and lets go when paused', async ({ page }) => {
  // stand-in for the Screen Wake Lock API that records each take and release
  await page.addInitScript(() => {
    window.__wl = [];
    const lock = () => {
      const t = new EventTarget();
      t.release = async () => { window.__wl.push('release'); t.dispatchEvent(new Event('release')); };
      return t;
    };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wl.push('request'); return lock(); } } });
  });
  await open(page, '/live/?me=1');
  await page.locator('[data-play]').first().click();
  await expect.poll(() => page.evaluate(() => window.QA.isAwake())).toBe(true);
  await page.locator('#play').click();
  await expect.poll(() => page.evaluate(() => window.QA.isAwake())).toBe(false);
  expect(await page.evaluate(() => window.__wl.join(','))).toBe('request,release');
});
