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
        const projects = page.locator('.project-grid > .project');
        assert.equal(await projects.count(), 5, 'all five projects need a column');
        assert.equal(await page.locator('#problems svg').count(), 0, 'projects are text only');
        for (const project of await projects.all()) {
          assert.equal(await project.locator('h3 span').count(), 1, 'each title names its field first');
          assert.ok((await project.locator('h3').innerText()).trim().length > 8);
          assert.ok(await project.locator('ul > li').count() >= 3, 'each project lists what was done');
          assert.equal(await project.locator('a[data-topic]').count(), 1, 'each project links to the contact form');
        }
        // Columns per row at each width: five across on a desktop, one on a phone.
        for (const [width, columns] of [[1440, 5], [1100, 3], [800, 2], [390, 1], [320, 1]]) {
          await page.setViewportSize({ width, height: 900 });
          const tops = await projects.evaluateAll(nodes => nodes.map(n => Math.round(n.getBoundingClientRect().top)));
          assert.equal(tops.filter(top => top === tops[0]).length, columns, `${columns} columns at ${width}`);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}`);
          assert.ok(await projects.evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth + 1)), `no clipped text at ${width}`);
        }
        console.log(`PASS ${lang || 'en/'} five text-only project columns at every width, without JavaScript`);
      } catch (e) { failed = true; console.error('FAIL', lang || 'en/', e.message); }
      finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
  process.exitCode = failed ? 1 : 0;
})();
