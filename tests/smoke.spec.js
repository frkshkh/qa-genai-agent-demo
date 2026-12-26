// Smoke tests: each page loads at the current build with no console errors and no sideways scroll.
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
  ['guided demo', '/', 'body.ready header'],
  ['3D live page', '/live/', '#gl'],
  ['case study', '/case-study/', '.hero'],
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
  for (const f of ['index.html', 'autopilot.html', 'live/index.html', 'case-study/index.html', 'README.md']) {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const stale = [...s.matchAll(/\?v=(\d+)/g)].map((m) => m[1]).filter((v) => v !== BUILD);
    expect(stale, f).toEqual([]);
  }
});

test(`#go opens GO, and GO starts the ${STEPS}-step autopilot`, async ({ page }) => {
  const errors = await open(page, '/#go');
  const go = page.locator('#go-btn');
  await expect(go).toBeVisible();
  await go.click();
  await expect(page.locator('#ap-step')).toHaveText(`1 / ${STEPS}`, { timeout: 10_000 });
  await expect(page.locator('#j-title')).toHaveText(DEMO.journey[0].title, { timeout: 10_000 });
  expect(errors).toEqual([]);
});

for (const id of ['jira-panel', 'rules', 'done']) {
  test(`deep link opens the ${id} step`, async ({ page }) => {
    const errors = await open(page, `/#step=${id}`);
    const i = DEMO.journey.findIndex((j) => j.id === id);
    await expect(page.locator('#ap-step')).toHaveText(`${i + 1} / ${STEPS}`);
    await expect(page.locator('#j-title')).toHaveText(DEMO.journey[i].title);
    await noSidewaysScroll(page);
    expect(errors).toEqual([]);
  });
}

test('3D page: one wheel gesture moves exactly one scene', async ({ page, isMobile }) => {
  test.skip(isMobile, 'wheel paging is a desktop gesture');
  await open(page, '/live/');
  await page.waitForFunction(() => window.__liveOk === true, null, { timeout: 20_000 }).catch(() => {});
  const seg = () => page.evaluate(() => {
    const film = document.getElementById('film');
    return (scrollY - film.offsetTop) / (innerHeight * 0.9);
  });
  await page.evaluate(() => scrollTo(0, document.getElementById('film').offsetTop));
  await page.waitForTimeout(600);
  const before = await seg();
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(1500);
  const after = await seg();
  expect(Math.round(after - before)).toBe(1);
  expect(Math.abs(after - Math.round(after))).toBeLessThan(0.05);
});
