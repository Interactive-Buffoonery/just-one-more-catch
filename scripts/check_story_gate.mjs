import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const server = await createServer({
  envDir: false,
  define: { "import.meta.env.VITE_CONVEX_URL": JSON.stringify("https://localhost:3210") },
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
try {
  async function journey(t, state) {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.addInitScript(state => {
      localStorage.setItem("jomc.guest", JSON.stringify([
        { id: "local-gold", version: "gold", createdAt: "2026-01-01", state: JSON.stringify(state) },
      ]));
    }, state);
    await page.goto(server.resolvedUrls.local[0] + "journey/");
    await page.waitForSelector(".gate button");
    await page.evaluate(async () => {
      // The guest preview prompts for sign-in on story edits. Keep its local
      // storage bridge while exercising the signed-in Journey controls.
      const { bridge } = await import("/client/game.ts");
      bridge.auth.isAuthenticated = true;
    });
    return page;
  }

  await test("Undo restores the chapter lock and the previous events and badges", async t => {
    const previous = { badges: ["Zephyr"], events: ["pick:example:1", "alph-puzzle"] };
    const page = await journey(t, previous);
    await page.locator('.gate [data-event="elm-egg"]').click();
    assert.equal(await page.locator("#toast-msg").textContent({ timeout: 1000 }), "Chapter 2 unlocked");
    await page.locator("#toast [data-undo]").click();
    const actual = await page.evaluate(async () => {
      const { R, unlocked } = await import("/client/game.ts");
      return { badges: [...R().badges], events: [...R().events], unlocked: unlocked(1) };
    });
    assert.deepEqual(actual, { ...previous, unlocked: false });
  });

  await test("A second gate tap within 600 ms cannot mark the next requirement", async t => {
    const page = await journey(t, { here: "New Bark Town" });
    const nextNeed = await page.evaluate(() => {
      document.querySelector('.gate [data-badge="Zephyr"]').click();
      document.querySelector('.gate [data-event="elm-egg"]').click();
      return document.querySelector(".gate button").dataset.event;
    });
    assert.equal(nextNeed, "elm-egg");
  });
} finally {
  await browser.close();
  await server.close();
}
