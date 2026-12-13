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
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      if (!localStorage.getItem("jomc.guest")) localStorage.setItem("jomc.guest", JSON.stringify([
        { id: "local-emerald", version: "emerald", createdAt: "2026-01-01T00:00:00Z", state: "{}" },
      ]));
    });
    await page.goto(server.resolvedUrls.local[0] + "?tab=journey");
    await page.waitForSelector("#where-h");
    assert.equal(await page.textContent("#where-h"), "Littleroot Town");
    if (width === 390) {
      await page.click('[data-journeyfocus="catch"]');
      await page.selectOption("#here", "Route 101");
    }
    const choices = page.getByRole("region", { name: /Choose your starter/ });
    for (const name of ["Treecko", "Torchic", "Mudkip"])
      await choices.getByRole("button", { name: "Choose " + name }).waitFor();
    await choices.getByRole("button", { name: "Choose Mudkip" }).click();
    await page.waitForFunction(() => JSON.parse(JSON.parse(localStorage["jomc.guest"])[0].state).caught?.includes(258));
    await page.reload();
    await page.selectOption("#here", "Route 101");
    await page.locator(".pl.here").getByText("One-time and special", { exact: false }).first().click();
    assert.equal(await page.locator(".pl.here").getByText("Trade only").count(), 2);
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Emerald starter selection passed at", width);
  }
} finally {
  await browser.close();
  await server.close();
}
