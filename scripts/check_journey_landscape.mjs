import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const server = await createServer({
  envDir: false,
  define: { "import.meta.env.VITE_CONVEX_URL": JSON.stringify("https://localhost:3210") },
  server: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  await server.listen();
  for (const [width, height] of [[640, 480], [960, 540], [390, 844], [1280, 900]]) {
    const handheld = height <= 540;
    const page = await browser.newPage({
      viewport: { width, height }, deviceScaleFactor: handheld ? 2 : 1,
      isMobile: handheld, hasTouch: handheld,
    });
    page.setDefaultTimeout(5000);
    await page.addInitScript(() => {
      if (!localStorage.getItem("jomc.guest")) localStorage.setItem("jomc.guest", JSON.stringify([
        { id: "local-emerald", version: "emerald", createdAt: "2026-01-01",
          state: JSON.stringify({ caught: [258], here: "Route 101" }) },
      ]));
    });
    await page.goto(server.resolvedUrls.local[0] + "journey/");
    await page.waitForSelector(".gate");
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator(".chap[open] .gate").count(), 1);
    assert.equal(await page.locator('[data-event="briney"]').count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (handheld) {
      await page.evaluate(() => window.scrollTo(0, document.querySelector(".gate").getBoundingClientRect().top -
        document.querySelector(".seg3.focus").offsetHeight - 8));
      const last = page.locator(".pl.here .row").filter({ hasText: "Zigzagoon" });
      const box = await last.boundingBox();
      const bottom = await page.evaluate(() => document.querySelector(".tabbar").getBoundingClientRect().top || innerHeight);
      assert.ok(box.y + box.height <= bottom, "all three catches fit below the task");
      // Wide layouts have navigation at the page top, so reaching it scrolls away from the route.
      if (await page.locator(".tabbar").isVisible()) {
        await page.locator('[data-tab="dex"]:visible').first().click();
        await page.locator('[data-tab="journey"]:visible').first().click();
        assert.ok(Math.abs((await last.boundingBox()).y - box.y) < 5, "return to the same catch");
      }
      await page.reload();
      await page.waitForSelector(".gate");
      await page.evaluate(() => document.fonts.ready);
      assert.ok(Math.abs((await last.boundingBox()).y - box.y) < 5, "reload preserves the route position");
    }
    await page.close();
    console.log("Journey passed at", width, height);
  }
} finally {
  await browser.close();
  await server.close();
}
