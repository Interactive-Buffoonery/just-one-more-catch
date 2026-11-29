import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";

const game = readFileSync(new URL("../client/game.ts", import.meta.url), "utf8");
const load = runInNewContext(stripTypeScriptTypes(game.slice(game.indexOf("function loadRun("), game.indexOf("export const dumpRun"))) + "\nloadRun", {
  verOf: () => ({pack: {start: "Start", boxes: [1]}}), MON_DEFAULTS: {}, parseHunt: () => undefined,
});
for (const [view, expected] of [[undefined, "journey"], ["unknown", "journey"], ["journey", "journey"], ["dex", "dex"], ["dexonly", "dexonly"]]) {
  assert.equal(load({id: "guest", version: "example"}, JSON.stringify({view})).view, expected);
}
const app = readFileSync(new URL("../client/app.ts", import.meta.url), "utf8");
const start = app.match(/if \(start && run\) (ui.tab = .*?);/)[1];
const IMPORT_PATH = runInNewContext(app.match(/const IMPORT_PATH = (.*);/)[1]);
const PATHS = Function(`return ${app.match(/const PATHS[^=]*= (\{[^}]*\});/)[1]}`)();
const tabAt = (pathname, search, view, VIEWS = {journey: true}) => runInNewContext(app.slice(app.indexOf("function tabFromUrl()"), app.indexOf("function render()")) + "\ntabFromUrl", {
  isGuest: () => false, URLSearchParams, IMPORT_PATH, PATHS, location: {pathname, search}, run: {view}, VIEWS,
})();
for (const pathname of ["/import/", "/import"]) assert.equal(tabAt(pathname, "?tab=journey", "journey"), "import");
assert.equal(tabAt("/importer/", "", "journey"), "playthroughs");
for (const view of ["journey", "dex", "dexonly"]) {
  const ui = {};
  runInNewContext(start, {ui, run: {view}, isGuest: () => false});
  assert.equal(ui.tab, view === "journey" ? "journey" : "dex");
  assert.equal(tabAt("/journey/", "", view), view === "dexonly" ? "dex" : "journey");
  assert.equal(tabAt("/", "?tab=journey", view), view === "dexonly" ? "dex" : "journey");
}
for (const [pathname, search, tab] of [["/settings/", "", "settings"], ["/settings/devices/", "?tab=dex", "devices"], ["/", "?tab=settings", "settings"], ["/", "", "playthroughs"]]) {
  assert.equal(tabAt(pathname, search, "journey", {settings: true, devices: true}), tab, pathname + search);
}
console.log("playthrough view ok");

for (const destination of ["stay", "dashboard", "fresh-import"]) {
  const old = {id: "old"}, imported = {id: "imported"}, opened = [];
  const ui = {tab: "import", avatar: undefined, undo: null};
  const bridge = {auth: {isLoading: false, isAuthenticated: true}, runs: [old]};
  const location = {href: "https://example.test/import/", pathname: "/import/", search: ""};
  const move = (_state, _title, url) => Object.assign(location, {
    href: new URL(url, location.href).href,
    pathname: new URL(url, location.href).pathname,
    search: new URL(url, location.href).search,
  });
  const element = {innerHTML: "", open: false, replaceChildren() {}, remove() {}};
  const importer = {isOpen: true, close() { this.isOpen = false; }, open() { this.isOpen = true; }};
  const lifecycle = stripTypeScriptTypes(
    app.slice(app.indexOf("function tabFromUrl()"), app.indexOf("let saveTimer:")) +
    app.slice(app.indexOf("let pendingRun:"), app.indexOf("export function mount(")),
  );
  const page = runInNewContext(lifecycle + `
    pendingImport = true;
    pendingRun = "imported";
    ({render, syncRuns, pending: () => ({pendingRun, pendingImport})});`, {
    loadShareStatuses() {}, isGuest: () => false, URL, URLSearchParams, IMPORT_PATH, PATHS, SETTINGS: ["settings", "devices"], APP_PATHS: ["/", ...Object.values(PATHS)], shownTab: "import", loadDevices() {},
    guestObserver: undefined,
    location, ui, bridge, raw: bridge,
    run: old, PK: null, opening: null, pendingImport: false, saveImport: importer,
    importPage: {contains: () => false}, document: {activeElement: null},
    history: {pushState: move, replaceState: move},
    root: {classList: {toggle() {}}, querySelector: () => null}, $: () => element,
    VIEWS: {playthroughs: () => "", dex: () => ""}, dash: {},
    partner: () => "", esc: value => value, trainerName: () => "Trainer",
    huntBar: () => "", switcher: () => "", tabButtons: () => "", SETTINGS_ICON: "",
    fillSheet() {}, moveGuestRuns() {}, moveGuestAvatar() {}, flash() {},
    clearTimeout() {}, resetDexCache() {}, resultsTimer: undefined, typingTimer: undefined,
    store: {get: () => "old"}, closeRun() {}, useRun: row => opened.push(row.id),
  });
  if (destination !== "stay") {
    ui.tab = "playthroughs";
    page.render();
    if (destination === "fresh-import") {
      ui.tab = "import";
      page.render();
    }
  }
  bridge.runs = [old, imported];
  page.syncRuns();
  assert.equal(ui.tab, destination === "stay" ? "dex" : destination === "dashboard" ? "playthroughs" : "import", `${destination}: a delayed account row must respect leaving the import visit`);
  assert.deepEqual(opened, destination === "stay" ? ["imported"] : []);
  assert.equal(ui.filter, destination === "stay" ? "caught" : undefined);
  assert.equal(page.pending().pendingRun, null);
  assert.equal(page.pending().pendingImport, false);
}
console.log("delayed import navigation ok");

const parts = readFileSync(new URL("../client/parts.ts", import.meta.url), "utf8");
const placeCard = runInNewContext(stripTypeScriptTypes(parts.slice(parts.indexOf("export function placeCard("), parts.indexOf("// Places in a chapter"))).replace("export ", "") + "\nplaceCard", {
  esc: value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;"),
  isHere: () => false, fold: () => "", R: () => ({}),
  monRow: () => "", subFold: () => "", strip: () => "", CHEV: "",
});
const card = placeCard("Route 29", {now: [], later: [{}, {}, {}], got: 4, caught: [], once: []});
assert(!card.includes("donepl") && !card.includes("quietpl"));
assert(card.includes("mini-meter") && card.includes("<b>4</b> / 7") && card.includes("3 later"));

for (const [tab, path] of [["journey", "/journey/"], ["dex", "/pokedex/"], ["boxes", "/boxes/"], ["settings", "/settings/"], ["playthroughs", "/"]]) {
  const location = {href: "https://example.test/?tab=" + tab, pathname: "/", search: "?tab=" + tab};
  const replaced = [];
  const routing = app.slice(app.indexOf("  const url = new URL(location.href);"), app.indexOf("  document.title = onImport"));
  runInNewContext(routing, {URL, location, ui: {tab}, onImport: false, PATHS, APP_PATHS: ["/", ...Object.values(PATHS)], IMPORT_PATH, tabFromUrl: () => tab, history: {state: null, replaceState: (_s, _t, url) => replaced.push(url.pathname + url.search), pushState: () => assert.fail("legacy links must replace history")}});
  assert.deepEqual(replaced, [path]);
}

const guestRoute = runInNewContext(app.slice(app.indexOf("function tabFromUrl()"), app.indexOf("function render()")) + "\ntabFromUrl()", {
  URLSearchParams, IMPORT_PATH, PATHS, location: {pathname: "/journey/", search: ""},
  run: {view: "dexonly"}, VIEWS: {journey: true}, isGuest: () => true,
});
assert.equal(guestRoute, "journey");

{
  const sheets = [];
  const classes = () => { const set = new Set(); return {set, add: c => set.add(c), remove: c => set.delete(c)}; };
  const card = {classList: classes()};
  const bar = {hidden: false};
  const gate = runInNewContext(stripTypeScriptTypes(app.slice(app.indexOf("let guestPrompted"), app.indexOf("function tabFromUrl()"))) + "\n({savesProgress, nudgeGuest, state: () => ({guestPrompted, guestNudge})})", {
    openSheet: s => sheets.push(s.kind), setTimeout() {}, IntersectionObserver: class { observe() {} disconnect() {} },
    root: {querySelector: s => s === ".gline" ? card : s === "#guest-save-bar" ? bar : null},
  });
  for (const d of [{event: "1"}, {pick: "1"}, {badge: "1"}, {kit: "1"}, {yes: "1"}, {safari: "1"}, {hunt: "start"}]) assert(gate.savesProgress(d), JSON.stringify(d));
  for (const d of [{tab: "dex"}, {hunt: "stop"}, {signinsheet: "1"}, {}]) assert(!gate.savesProgress(d), JSON.stringify(d));
  const tick = {classList: classes(), offsetWidth: 0};
  gate.nudgeGuest(tick);
  assert.deepEqual(sheets, ["signin"]);
  assert(!tick.classList.set.has("nope") && !gate.state().guestNudge);
  gate.nudgeGuest(tick);
  assert.deepEqual(sheets, ["signin"], "only the first saving tap opens the sheet");
  assert(tick.classList.set.has("nope") && card.classList.set.has("hi") && gate.state().guestNudge);
  assert(app.includes("if (signedIn) guestPrompted = guestNudge = false;"));
}

{
  const sampleStart = stripTypeScriptTypes(app.slice(app.indexOf("function render() {"), app.indexOf("  loadShareStatuses(render);")) + "}");
  const startSample = async ({rows = [], tab = "journey", current = null} = {}) => {
    const opened = [];
    let closed = false;
    const ctx = {
      run: current, opening: null, sampleLoading: false, ui: {tab}, isGuest: () => true, guestRows: () => rows,
      verOf: () => ({pack: {load: async () => ({gold: true})}}), loaded: new Map(),
      openRun: (row, data, state) => { opened.push({id: row.id, version: row.version, data, state}); ctx.run = row; },
      closeRun: () => { closed = true; ctx.run = null; },
    };
    const render = runInNewContext(sampleStart + "\nrender", ctx);
    ctx.render = () => {};
    render();
    await new Promise(r => setImmediate(r));
    return {opened, closed};
  };
  assert.deepEqual((await startSample()).opened, [{id: "guest-sample", version: "gold", data: {gold: true}, state: "{}"}]);
  assert.deepEqual((await startSample({rows: [{id: "guest-1"}]})).opened, [], "guests with playthroughs see their own");
  assert.deepEqual((await startSample({tab: "dex"})).opened, []);
  const left = await startSample({tab: "dex", current: {id: "guest-sample"}});
  assert(left.closed, "leaving Journey closes the sample");
}
console.log("guest journey ok");
const tabs = runInNewContext(stripTypeScriptTypes(app.slice(app.indexOf("const tabButtons"), app.indexOf("const VIEWS"))) + "\ntabButtons(true)", {
  LOCKED: {journey: true, boxes: true}, TABS: [["journey", "Journey"], ["boxes", "Boxes"]], TAB_ICONS: {journey: "<svg></svg>"},
  run: {view: "dexonly"}, PK: null, ui: {tab: "journey"}, isGuest: () => true,
});
assert(tabs.includes('aria-label="Journey, sign in required"') && tabs.includes('class="tlock"'));
const topTabs = runInNewContext(stripTypeScriptTypes(app.slice(app.indexOf("const tabButtons"), app.indexOf("const VIEWS"))) + "\ntabButtons(false)", {
  LOCKED: {journey: true}, TABS: [["journey", "Journey"]], TAB_ICONS: {}, run: null, PK: null, ui: {}, isGuest: () => true,
});
assert(topTabs.includes('class="tlock-top"'));
const dex = readFileSync(new URL("../client/views/dex.ts", import.meta.url), "utf8");
assert(!dex.includes("R().view"));
assert(dex.includes('k !== "now" || viewOf(R()) !== "dexonly"'));

assert(tabs.includes('aria-label="Boxes, sign in required"'));
const locked = runInNewContext(stripTypeScriptTypes(app.slice(app.indexOf("const LOCKED"), app.indexOf("const tabButtons"))) + '\nlockedView("boxes")', {
  Journey: () => "journey", Boxes: () => "boxes ghost", TABS: [["boxes", "Boxes"]], run: null, isGuest: () => true,
});
assert(locked.includes('id="bl-h"') && locked.includes('data-k="signin-boxes"'));
assert(locked.includes('Sign in or create a free account to track your party, boxes and held items on the Boxes tab.'));
assert(!locked.includes('class="ghost"'));

assert.equal(runInNewContext(app.slice(app.indexOf("function tabFromUrl()"), app.indexOf("function render()")) + "\ntabFromUrl()", {
  URLSearchParams, IMPORT_PATH, PATHS, location: {pathname: "/boxes/", search: ""}, run: null, VIEWS: {boxes: true}, isGuest: () => true,
}), "boxes");
const signedTabs = runInNewContext(stripTypeScriptTypes(app.slice(app.indexOf("const tabButtons"), app.indexOf("const VIEWS"))) + "\ntabButtons(true)", {
  LOCKED: {journey: true, boxes: true}, TABS: [["journey", "Journey"], ["boxes", "Boxes"]], TAB_ICONS: {}, run: null, PK: null, ui: {}, isGuest: () => false,
});
assert(!signedTabs.includes('tlock') && !signedTabs.includes('sign in required'));

assert(!placeCard('<img src=x onerror="alert(1)">', {now: [], later: [], got: 0, caught: [], once: []}).includes("<img"));
