const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { createServer } = require('./serve.cjs');

(async () => {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/consulting/`;
  const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'msedge' });
  let failed = false;
  try {
    for (const lang of ['', 'jp/']) {
      const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce' });
      const page = await context.newPage();
      try {
        await page.goto(base + lang);
        const projects = page.locator('.project-list > details.project');
        assert.equal(await projects.count(), 5, 'all five projects need a row');
        assert.equal(await page.locator('#problems svg').count(), 0, 'projects are text only');
        const open = () => projects.evaluateAll(rows => rows.filter(row => row.open).map(row => row.id));
        assert.deepEqual(await open(), ['work-robotics'], 'the first project starts open');
        for (const project of await projects.all()) {
          assert.equal(await project.locator('summary .project-field').count(), 1, 'each row names its field');
          assert.ok((await project.locator('summary h3').innerText()).trim().length > 3);
          // Keyboard, without JavaScript: Enter on the row opens it and closes the others.
          await project.locator('summary').focus();
          if (!await project.evaluate(row => row.open)) await page.keyboard.press('Enter');
          assert.deepEqual(await open(), [await project.getAttribute('id')], 'one project open at a time');
          assert.equal(await project.locator('.project-steps > li').count(), 3, 'three steps per project');
          assert.equal(await project.locator('.project-outcome p').isVisible(), true, 'the result shows when open');
          assert.equal(await project.locator('a[data-topic]').count(), 1, 'each project links to the contact form');
        }
        for (const width of [1440, 1100, 800, 390, 320]) {
          await page.setViewportSize({ width, height: 900 });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}`);
          assert.ok(await projects.evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth + 1)), `no clipped text at ${width}`);
        }
        console.log(`PASS ${lang || 'en/'} five project rows open one at a time by keyboard, without JavaScript`);
      } catch (e) { failed = true; console.error('FAIL', lang || 'en/', e.message); }
      finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
  process.exitCode = failed ? 1 : 0;
})();
