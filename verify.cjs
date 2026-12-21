const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    p.setDefaultTimeout(18000);
    const errors = [];
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
      console.log(m.text());
    });
    p.on('pageerror', (e) => {
      errors.push(e);
      console.error(e);
    });
    await p.goto('file://' + __dirname + '/dist/Equus.html');
    await p.waitForSelector('.ready', { state: 'attached' });
    async function snap(name, ms = 450) {
      await p.waitForTimeout(ms);
      await p.screenshot({ path: name + '.jpg', quality: 94 });
      console.log(name);
    }
    async function resize(width, height) {
      await p.setViewportSize({ width, height });
    }
    async function click(sel) {
      await p.locator(sel).click();
    }
    await snap('main', 900);
    assert.ok(await p.evaluate(() => document.querySelector('canvas').width === 1440));
    await click('#toggle');
    assert.equal(await p.locator('#toggle').getAttribute('aria-label'), 'Play');
    await click('#speed');
    await click('[data-rate=".5"]');
    await click('.brown');
    await snap('bay', 1400);
    await resize(390, 844);
    await click('.red');
    await snap('chestnut', 1300);
    await click('.silver');
    await snap('mobile', 1300);
    await resize(844, 390);
    await snap('landscape');
    await resize(1024, 768);
    await snap('ipad');
    await resize(1280, 800);
    await click('#about');
    await snap('help');
    await p.keyboard.press('Escape');
    await click('#audio');
    await p.keyboard.press('4');
    await snap('gallop', 3300);
    await click('#audio');
    await click('.coal');
    await p.keyboard.press('3');
    await snap('black', 2300);
    await click('.silver');
    await p.keyboard.press('2');
    await snap('walk2', 2300);
    await p.mouse.move(720, 340);
    await p.mouse.down();
    await p.mouse.move(480, 412, { steps: 8 });
    await p.mouse.up();
    await snap('turn', 1500);
    await p.mouse.move(500, 275);
    await p.mouse.down();
    await p.mouse.move(750, 615, { steps: 4 });
    await p.mouse.up();
    await snap('above', 1400);
    await click('#home');
    await p.waitForTimeout(1500);
    await p.mouse.move(440, 235);
    await p.mouse.wheel(0, -530);
    await snap('closeup', 1400);
    await click('#home');
    await p.keyboard.press('1');
    await p.waitForTimeout(1500);
    await p.mouse.click(560, 300);
    await snap('pet', 1050);
    await click('#orbit');
    await snap('orbit', 2300);
    await click('#home');
    await p.waitForTimeout(1500);
    const [download] = await Promise.all([p.waitForEvent('download'), click('#photo')]);
    await download.saveAs('photo.png');
    console.log('Downloaded', download.suggestedFilename());
    await click('#fullscreen');
    await p.waitForTimeout(500);
    console.log('fullscreen', await p.evaluate(() => !!document.fullscreenElement));
    await click('#fullscreen');
    await p.close();
    const touch = await b.newPage({
      viewport: { width: 375, height: 667 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    });
    touch.on('pageerror', (e) => errors.push(e.message));
    await touch.goto('file://' + __dirname + '/dist/Equus.html');
    await touch.waitForSelector('body.ready', { state: 'attached' });
    assert.equal(await touch.locator('#toggle').getAttribute('aria-label'), 'Play');
    await touch.locator('.red').tap();
    await touch.waitForTimeout(1300);
    await touch.screenshot({ path: 'touch.jpg' });
    await touch.touchscreen.tap(181, 327);
    assert.equal(await touch.locator('#toggle').getAttribute('aria-label'), 'Pause');
    await touch.locator('.gaits button').nth(2).tap();
    assert.equal(await touch.locator('.gaits [aria-pressed=true]').textContent(), 'Trot');
    await touch.locator('#home').tap();
    console.log('Touch and reduced motion OK');
    console.log('Errors', errors);
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})();
