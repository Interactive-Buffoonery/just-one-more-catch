// Run with node scripts/check_guest_saves.mjs and a local Chrome installation.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
  const url = server.resolvedUrls.local[0] + "pokedex/";
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const errors = [];
  context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
  context.setDefaultTimeout(8000);
  const phone = await context.newPage();
  await phone.addInitScript(() => {
    if (!localStorage.getItem("jomc.guest")) localStorage.setItem("jomc.guest", JSON.stringify([
      { id: "local-test", movedTo: "cloud-1", moveOwner: "A", version: "red", createdAt: "2026-01-01T00:00:00Z", state: "{}" },
    ]));
  });
  await phone.goto(url);
  const mark = async (page, n) => {
    await page.waitForSelector("#dexq");
    if (!await page.locator("[data-toggle]").count()) await page.click("[data-bulk]");
    await page.click(`[data-k="d${n}"]`);
  };
  const caught = page => page.evaluate(() => JSON.parse(JSON.parse(localStorage["jomc.guest"])[0].state).caught ?? []);
  await mark(phone, 1);
  await phone.click("[data-undo]");
  await phone.reload();
  assert.equal(await phone.innerText(".dexcount b"), "0");
  console.log("Undo survived reload");

  const desktop = await context.newPage();
  await desktop.setViewportSize({ width: 1280, height: 900 });
  await desktop.goto(url);
  await desktop.waitForSelector("#dexq");
  await phone.evaluate(() => new Promise(ready => {
    navigator.locks.request("jomc.guest", () => new Promise(resolve => {
      window.releaseLock = resolve;
      ready();
    }));
  }));
  await mark(phone, 4);
  await phone.locator("[data-signinsheet]:visible").first().click();
  await phone.getByText(/still saving/i).waitFor();
  await phone.evaluate(() => window.releaseLock());
  await phone.waitForFunction(() => JSON.parse(JSON.parse(localStorage["jomc.guest"])[0].state).caught?.includes(4));
  await phone.getByText(/still saving/i).waitFor({state:"hidden"});
  assert.equal(await phone.locator("#sheet[open]").count(), 0);
  console.log("Delayed save completed without opening sign-in after timeout");
  await mark(desktop, 7);
  await desktop.getByText(/changed in another tab/).waitFor();
  assert.deepEqual(await caught(desktop), [4]);
  const downloading = desktop.waitForEvent("download");
  await desktop.click("[data-download=json]");
  const backup = JSON.parse(await readFile(await (await downloading).path(), "utf8"));
  assert.deepEqual(backup.runs[0].caught, [7]);
  desktop.once("dialog", dialog => dialog.accept());
  await desktop.click("[data-discard]");
  await desktop.waitForSelector('[data-k="d4"][aria-pressed="true"]');
  console.log("Stale tab kept the newer save and exported its own changes");

  await phone.evaluate(() => {
    for (let i = 18; i >= 0; i--) {
      try {
        while (true) localStorage.setItem("pad" + localStorage.length, "x".repeat(2 ** i));
      } catch (error) {
        if (error.name !== "QuotaExceededError") throw error;
      }
    }
    for (let i = 16; i >= 0; i--) {
      try { localStorage.setItem("a", "x".repeat(i)); break; } catch {}
    }
  });
  await mark(phone, 100);
  await phone.getByText(/browser couldn’t save/).waitFor();
  assert.deepEqual(await caught(phone), [4]);
  assert.equal(await phone.innerText(".dexcount b"), "2");
  assert.deepEqual(errors, []);
  console.log("Full storage showed a warning and kept the unsaved catch on screen");
} finally {
  await browser.close();
  await server.close();
}
