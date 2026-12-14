import { stateHash, replayPending } from "./pending-save";
import { fillHunt, huntBar, huntClick, huntPlaceChanged, paintHunt } from "./views/hunt";
// Ported from the approved mockup: string-rendered views on one root, event delegation, no framework.
// main.ts owns auth and server calls and hands them in through the bridge.
import "./styles.css";
import "./save-import.css";
import "./share.css";
import { loadShareStatuses, shareSheet } from "./share-owner";
import { withTimeout } from "./async";
import { SaveImport } from "./save-import";
import { mergeCaughtState, randomId, type SaveLink } from "../shared/save-import";
import { $, announce, esc, root, setRoot } from "./dom";
import { caughtCsv, fetchStates, jsonParts, playthroughCsv, saveFile } from "./export";
import {
  badgeName,
  bridge,
  byN,
  hasGenders,
  visibleForms,
  closeRun,
  dumpRun,
  eventDone,
  clearPick,
  EVENTS,
  forced,
  loaded,
  needLabel,
  nowTime,
  reconcileChoices,
  shoalTide,
  openRun,
  P,
  PALETTE,
  R,
  run,
  searching,
  setBridge,
  store,
  ui,
  unlocked,
  ver,
  verOf,
  ymd,
  isGuest,
  PK,
} from "./game";
import { guestRows, moveGuestAvatar, moveGuestRuns, withGuest } from "./guest";
import { SETTINGS_ICON, TAB_ICONS } from "./parts";
import { Bridge, PairingHandle, PairingLookup, RunRow } from "./types";
import { Devices, fillApprove, pairBody, pairErrorText, pairLetters, showCode, ttl } from "./views/devices";
import { Boxes, fillBoxSheet, fillMonSheet, saveMon, updateMonSprite } from "./views/boxes";
import { DEX_SIZES, Dex, dexGrid, fillSpecies, resetDexCache } from "./views/dex";
import { fillPkAreas, fillPkHabitat, fillPkHabitats, fillPkMon, filterPkHabitats, pkGrid, PokopiaDex, togglePokopia } from "./views/pokopia";
import { fillClock, fillCustom, fillOtherPlaces, Journey, untick } from "./views/journey";
import {
  confirmGame,
  confirmPair,
  dash,
  exportLabel,
  fillSignIn,
  fillStartDate,
  partner,
  Runs,
  Settings,
  switcher,
  trainerName,
} from "./views/runs";
import { fillJournal, fillJournalNote, saveJournalNote, sheetError } from "./views/journal";
import { gameNow } from "../shared/clock";
import { MAX_RUN_BYTES, runBytes } from "../shared/limits";

let creating = false;
let pickOpenedAt = 0;
let opening: string | null = null;
let openSeq = 0;
let sheetSeq = 0;
let saveImport: SaveImport;
let importPage: HTMLElement;
let pendingImport = false;
let refreshTarget: string | undefined;
const IMPORT_PATH = /^\/import\/?$/;
function useRun(row: RunRow, start = false, customize = false, ready?: () => void) {
  const v = verOf(row.version);
  clearTimeout(saveTimer);
  closeRun();
  ui.saveError = "";
  ui.recovery = false;
  ui.q = "";
  opening = row.id;
  const me = ++openSeq;
  Promise.all([
    loaded.get(v.pack) || v.pack.load(),
    bridge.getState(row.id),
  ]).then(
    ([d, state]) => {
      loaded.set(v.pack, d);
      if (me !== openSeq) return;
      opening = null;
      const latest = bridge.runs?.find((r) => r.id === row.id);
      if (latest) {
        const key = pendingKey(row.id);
        openRun(latest, d, state);
        saveSession = { raw: state, writer: randomId(), queued: 0 };
        const stored = store.get(key);
        const pending = bridge.auth.isLoading ? null : replayPending(state, stored) ?? replayPending(ui.saved, stored);
        if (pending !== null) {
          const base = ui.saved;
          openRun(latest, d, pending);
          ui.saved = base;
          scheduleSave();
        }
      }
      if (start && run) ui.tab = !isGuest() && run.view === "journey" ? "journey" : "dex";
      render();
      ready?.();
      if (customize && run) {
        if (PK) $("#sheet").close();
        else $("#sheetbody").innerHTML = confirmGame(run.version, true);
      }
    },
    () => {
      if (me !== openSeq) return;
      opening = null;
      ui.loadError = !!bridge.runs?.some((r) => r.id === row.id);
      render();
    },
  );
}

function fillSheet(s: any) {
  if (s.kind === "pick") {
    $("#sheetbody").innerHTML = s.pair ? confirmPair(s.id.split(",")) : confirmGame(s.id);
    return;
  }
  if (s.kind === "otherplaces") return fillOtherPlaces();
  if (s.kind === "pkhab") return fillPkHabitats();
  if (s.kind === "pkarea") return fillPkAreas();
  if (s.kind === "pkmon") return fillPkMon(s.n);
  if (s.kind === "pkhabitat") return fillPkHabitat(s.id);
  if (s.kind === "journal") return fillJournal();
  if (s.kind === "journalnote") return fillJournalNote(s.id);
  if (s.kind === "hunt") return fillHunt(s);
  typeof s === "number"
    ? fillSpecies(s)
    : s.kind === "signin"
      ? fillSignIn()
      : s.kind === "started"
        ? fillStartDate(s.id)
        : s.kind === "custom"
          ? fillCustom()
          : s.kind === "clock"
            ? fillClock(s.mode)
            : s.kind === "approve"
              ? fillApprove(s.p)
              : s.kind === "pair"
                ? void showPair()
                : s.kind === "box"
                  ? fillBoxSheet(s.b)
                  : fillMonSheet(s);
}
// A closed dialog fires "close" a task later; finish that sheet before showing the next one.
function showSheet(s: any, fill?: () => void) {
  sheetSeq++;
  const open = $("#sheet").open;
  if (!open) finishSheet();
  if (s.hist) pushSheet(s.kind);
  ui.sheet = s;
  $("#sheetbody").classList.toggle("share-sheet", s.kind === "share");
  fill?.();
  if (!open) $("#sheet").showModal();
}
const openSheet = (s: any) => {
  if (isGuest() && ["mon", "box", "journal", "journalnote"].includes(s.kind)) return;
  if (s.kind?.startsWith("pk")) s.runId = run?.id;
  if (["mon", "journal", "journalnote"].includes(s.kind)) {
    const previous = ui.sheet;
    s.personal = true;
    s.runId = run?.id;
    s.owner = bridge.auth.userId;
    s.scroll = previous?.personal ? previous.scroll : [scrollX, scrollY];
    s.k ||= previous?.personal ? previous.k : document.activeElement?.getAttribute("data-k");
  }
  showSheet(s, () => fillSheet(s));
  if (s.personal)
    root.querySelector<HTMLElement>("#sheetbody input, #sheetbody textarea, #sheetbody select, #sheetbody button")?.focus({ preventScroll: true });
};
function pushSheet(kind: string) {
  if (history.state?.sheet !== kind)
    history.pushState({ ...history.state, sheet: kind }, "", location.href);
}
function finishSheet() {
  const s = ui.sheet;
  if (!s) return;
  ui.sheet = null;
  if (s.kind === "signin")
    bridge.unmountSignIn($("#clerk-signin") as HTMLDivElement);
  if (s.kind === "pair") stopPair();
  if (s.hist && history.state?.sheet === s.kind) history.back();
  render();
  if (s.personal) {
    scrollTo(...s.scroll as [number, number]);
    const target = Array.from(root.querySelectorAll<HTMLElement>("[data-k]")).find(el => el.dataset.k === s.k);
    target?.focus({ preventScroll: true });
    return;
  }
  if (s.kind === "pick") {
    (root.querySelector(s.pair ? `[data-pair="${s.id}"]` : `[data-newrun="${s.id}"]`) as HTMLElement | null)?.focus();
    return;
  }
  (
    root.querySelector(
      `[data-k="${typeof s === "number" ? "d" + s : s.k ? s.k : s.id ? "m" + s.id : s.b ? "rb" + s.b : "x"}"]`,
    ) || (root.querySelector("[data-filter][aria-pressed=true], [data-pkfilter][aria-pressed=true], #pkq") as any)
  )?.focus();
}

/* ---- Wiring ---- */
const TABS = [
  ["playthroughs", "Dashboard"],
  ["journey", "Journey"],
  ["dex", "Dex"],
  ["boxes", "Boxes"],
];
const LOCKED: Record<string, [() => string, string]> = {
  boxes: [Boxes, "Sign in or create a free account to track your party, boxes and held items on the Boxes tab."],
};
function lockedView(tab: string) {
  const [view, why] = LOCKED[tab], label = TABS.find(([t]) => t === tab)![1], id = tab === "journey" ? "jl-h" : "bl-h";
  return isGuest() ? `<div class="pv">${run ? `<div class="ghost" inert aria-hidden="true">${view()}</div>` : ""}<div class="over"><section class="card" aria-labelledby="${id}"><h2 class="lg" id="${id}">${label}</h2><p class="jl-why">${why}</p><button class="app-primary" data-signinsheet="1" data-k="signin-${tab}">Sign in</button></section></div></div>` : view();
}
const tabButtons = (icons: boolean) =>
  TABS.filter(([t]) => PK ? t !== "journey" && t !== "boxes" : t !== "journey" || isGuest() || run?.view !== "dexonly").map(([t, l]) => {
    const locked = isGuest() && LOCKED[t];
    const icon = icons ? (locked ? `<span class="tlock">${TAB_ICONS[t]}<i>${LOCK}</i></span>` : TAB_ICONS[t]) : "";
    return `<button data-tab="${t}" ${locked ? `aria-label="${l}, sign in required"` : ""} ${ui.tab === t ? `aria-current="page"` : ""}>${icon}<span>${l}</span>${!icons && locked ? `<i class="tlock-top">${LOCK}</i>` : ""}</button>`;
  }).join("");
const LOCK = `<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5.5" width="8" height="5.5" rx="1.2" fill="currentColor"/><path d="M4 5.5V4a2 2 0 014 0v1.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`;
const VIEWS: Record<string, () => string> = {
  journey: Journey,
  dex: () => (PK ? PokopiaDex() : Dex()),
  boxes: () => lockedView("boxes"),
  playthroughs: Runs,
  settings: Settings,
  devices: Devices,
};
const PATHS: Record<string, string> = {
  journey: "/journey/",
  dex: "/pokedex/",
  boxes: "/boxes/",
  settings: "/settings/",
  devices: "/settings/devices/",
};
const SETTINGS = ["settings", "devices"];
const APP_PATHS = ["/", ...Object.values(PATHS)];
function shell() {
  return `<header class="top">
    <button class="logo" data-tab="playthroughs" aria-label="Just One More Catch, your playthroughs"><span class="full">Just One More Catch</span></button>
    <nav class="toptabs" id="toptabs" aria-label="Sections"></nav>
    <span class="spacer"></span><span id="topright"></span>
  </header>
  <main id="view"></main>
  <footer class="ftr"><div id="footalert"></div>
  <div class="balls" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><path d="M2 12h7M15 12h7"/></svg><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><path d="M2 12h7M15 12h7"/></svg><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><path d="M2 12h7M15 12h7"/></svg></div>
  <div class="footer-brand"><a href="/about/" aria-label="About Just One More Catch">Just One More Catch</a></div>
  <p class="foot">Unofficial fan project, not affiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company. Free and non-commercial. Box art, sprites and badges © Nintendo, Creatures and GAME FREAK. Encounter data and sprites sourced from <a href="https://pokeapi.co" target="_blank" rel="noopener">PokeAPI</a>. Thank you!</p>
  <nav class="footnav" aria-label="About this site"><a href="/about/">About</a><a href="/resources/">Resources</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="/contact/">Contact</a><a href="/whats-new/">What's New</a></nav></footer>
  <div class="dock"><div id="guest-save-bar" class="toast guest-save-bar" hidden><span>Sign in to save</span><button data-signinsheet="1">Sign in</button></div><div id="toast"></div><div id="tabs"></div></div>
  <dialog class="sheet" id="sheet" aria-labelledby="sheet-title"><div class="sheetbody" id="sheetbody"></div></dialog>
  <div class="sr" aria-live="polite" id="live"></div>`;
}
let resultsTimer: ReturnType<typeof setTimeout> | undefined,
  typingTimer: ReturnType<typeof setTimeout> | undefined;
// Patches the toolbar in place so the focused search input survives typing.
function searchDexGrid(q: string, now = false) {
  clearTimeout(typingTimer);
  typingTimer = undefined;
  ui.q = q;
  const was = !!$("#dexgrid").querySelector(".q, [data-clearsearch]");
  $("#dexgrid").innerHTML = dexGrid();
  const active = !!searching();
  $(".dextop .filters").querySelectorAll("[data-filter]").forEach((b: HTMLElement) =>
    b.setAttribute("aria-pressed", String(!active && b.dataset.filter === ui.filter)),
  );
  $(".searchclear").hidden = !active;
  clearTimeout(resultsTimer);
  if (!active) return was && announce("Search cleared");
  const say = () => {
    const n = $("#dexgrid")?.querySelectorAll(".dt").length;
    if (n !== undefined) announce(n ? `${n} ${n === 1 ? "result" : "results"}` : "No matches");
  };
  if (now) say();
  else resultsTimer = setTimeout(say, 400);
}
let sampleLoading = false;
let guestPrompted = false;
let guestNudge = false;
const savesProgress = (d: DOMStringMap) =>
  !!(d.event || d.pick || d.badge || d.kit || d.yes || d.safari || ["pick", "start", "begin"].includes(d.hunt || ""));
let guestObserver: IntersectionObserver | undefined;
function observeGuestCard() {
  guestObserver?.disconnect();
  const card = root.querySelector(".gline");
  const bar = root.querySelector<HTMLElement>("#guest-save-bar");
  if (!bar) return;
  bar.hidden = true;
  if (!card) return;
  guestObserver = new IntersectionObserver(([entry]) => {
    bar.hidden = entry.isIntersecting || !guestNudge;
  });
  guestObserver.observe(card);
}
function nudgeGuest(t: HTMLElement) {
  if (!guestPrompted) {
    guestPrompted = true;
    openSheet({ kind: "signin" });
  } else {
    guestNudge = true;
    t.classList.remove("nope");
    void t.offsetWidth;
    t.classList.add("nope");
    setTimeout(() => t.classList.remove("nope"), 350);
    const card = root.querySelector(".gline");
    card?.classList.add("hi");
    setTimeout(() => card?.classList.remove("hi"), 1200);
    observeGuestCard();
  }
}
const shortLandscape = () => matchMedia("(orientation: landscape) and (max-height: 600px)").matches;
function rememberJourney() {
  if (!journeyPosition || !shortLandscape()) return;
  try {
    sessionStorage.setItem(journeyPosition, String(scrollY));
  } catch {
    // Storage is optional in private browsing.
  }
}

function tabFromUrl() {
  if (IMPORT_PATH.test(location.pathname)) return "import";
  const path = Object.keys(PATHS).find((t) => PATHS[t] === location.pathname);
  const t = path || new URLSearchParams(location.search).get("tab");
  return t === "journey" && !isGuest() && run?.view === "dexonly" ? "dex" : t && Object.hasOwn(VIEWS, t) ? t : "playthroughs";
}
function render() {
  if (run?.id === "guest-sample" && ui.tab !== "journey") closeRun();
  if (isGuest() && !guestRows().length && ui.tab === "journey" && !run && !opening && !sampleLoading && !ui.loadError) {
    sampleLoading = true;
    const v = verOf("gold");
    void (loaded.get(v.pack) ? Promise.resolve(loaded.get(v.pack)!) : v.pack.load()).then(data => {
      loaded.set(v.pack, data);
      if (isGuest() && !run && !opening) openRun({ id: "guest-sample", version: "gold", summary: { badges: [], caught: 0, party: [] }, createdAt: new Date().toISOString() }, data, "{}");
      sampleLoading = false;
      render();
    }, () => { sampleLoading = false; ui.loadError = true; });
  }
  loadShareStatuses(render);
  clearTimeout(resultsTimer);
  clearTimeout(typingTimer);
  typingTimer = undefined;
  resetDexCache();
  if (ui.tab !== "playthroughs") dash.slot = undefined;
  if (ui.tab === "journey" && !isGuest() && run?.view === "dexonly") ui.tab = "dex";
  if (PK && (ui.tab === "journey" || ui.tab === "boxes")) ui.tab = "dex";
  const a = bridge.auth,
    signedIn = a.isAuthenticated;
  if (signedIn) guestPrompted = guestNudge = false;
  const k =(document.activeElement as HTMLElement)?.dataset?.k;
  const onImport = ui.tab === "import";
  const needsGame = !(isGuest() && LOCKED[ui.tab]) && !["playthroughs", "import", ...SETTINGS].includes(ui.tab);
  const loading = a.isLoading || !bridge.runs || (needsGame && !!opening);
  root.classList.toggle("loading", loading);
  const url = new URL(location.href);
  if (onImport) url.pathname = "/import/";
  else if (PATHS[ui.tab] || APP_PATHS.includes(url.pathname) || IMPORT_PATH.test(url.pathname))
    url.pathname = PATHS[ui.tab] || "/";
  if (onImport || PATHS[ui.tab] || ui.tab === "playthroughs") url.searchParams.delete("tab");
  else url.searchParams.set("tab", ui.tab);
  if (url.href !== location.href) {
    const from = tabFromUrl();
    if (ui.tab === from) history.replaceState(history.state, "", url);
    else history.pushState({ from }, "", url);
  }
  document.title = onImport ? `${refreshTarget || saveImport.refreshing ? "Refresh from a save" : "Import a save"} | Just One More Catch` : "Just One More Catch";
  if (!signedIn) ui.devices = ui.devicesError = undefined;
  else if (
    SETTINGS.includes(ui.tab) &&
    (!SETTINGS.includes(shownTab) ||
      (ui.devicesError && ui.tab !== shownTab) ||
      (ui.devices === undefined && !ui.devicesError))
  )
    void loadDevices();
  const position = !loading && ui.tab === "journey" && run && !ui.loadError
    ? JSON.stringify(["jomc.journey", run.id, run.here, run.journeyFocus])
    : "";
  const enteringJourney = position && position !== journeyPosition;
  if (position !== journeyPosition) rememberJourney();
  journeyPosition = position;
  shownTab = ui.tab;
  const leftImport = !onImport && saveImport.isOpen && importPage.contains(document.activeElement);
  const leftRefresh = leftImport && saveImport.refreshing;
  if (!onImport) closeImport();
  const importLive = onImport && saveImport.isOpen;
  if (onImport && !importLive && !loading) {
    $("#view").replaceChildren(importPage);
    saveImport.open(refreshTarget);
    refreshTarget = undefined;
  } else if (!importLive) $("#view").innerHTML = loading
    ? `<p class="muted" style="text-align:center;padding-top:40px">Loading…</p>`
    : needsGame && ui.loadError
      ? `<p class="small" role="alert" style="text-align:center;padding-top:40px;color:var(--coral)">This game didn't load. Check your connection and reload the page.</p>`
      : (ui.saveError
          ? `<p class="small" role="alert" style="text-align:center;margin:4px 0 16px;color:var(--coral)">${esc(ui.saveError)}${ui.recovery ? '<span class="chips" style="justify-content:center;margin-top:8px"><button class="chip" data-download="json">Download my data</button><button class="chip" data-discard="1">Load saved version</button></span>' : ""}</p>`
          : "") + VIEWS[ui.tab]();
  if (isGuest() && ui.tab === "journey") observeGuestCard();
  else {
    guestObserver?.disconnect();
    const bar = root.querySelector<HTMLElement>("#guest-save-bar");
    if (bar) bar.hidden = true;
  }
  const here = SETTINGS.includes(ui.tab) ? ` aria-current="page"` : "";
  const avatar = `<button class="avatar" data-tab="settings" data-k="avatar" aria-label="Settings and avatar, ${esc(trainerName())}"${here}>${partner("")}</button>`;
  $("#topright").innerHTML =
    (run?.id === "guest-sample" ? "" : switcher(run?.id ?? opening)) +
    (a.isLoading
      ? ""
      : signedIn
        ? avatar
        : `<span class="acct">${avatar}<button class="signin" data-signinsheet="1" data-k="signin">Sign in</button></span>`);
  $("#footalert").innerHTML =
    a.isLoading || signedIn
      ? ""
      : `<div class="falert" role="note">Saved only in this browser<button data-signinsheet="1" data-k="signin-foot">Sign in</button></div>`;
  $("#toptabs").innerHTML = a.isLoading ? "" : tabButtons(false);
  $("#tabs").innerHTML = !a.isLoading
    ? `<nav class="tabbar${PK ? " three" : !isGuest() && run?.view === "dexonly" ? " four" : ""}" aria-label="Sections">${tabButtons(true)}<button class="tab-settings" data-tab="settings" data-k="tab-settings"${here}>${SETTINGS_ICON}<span>Settings</span></button></nav>`
    : "";
  const bar = run && !loading ? huntBar() : "";
  root.querySelector(".dock > .huntbar")?.remove();
  if (bar) $("#tabs").insertAdjacentHTML("beforebegin", bar);
  renderToast();
  closeStalePkSheet();
  if (
    (typeof ui.sheet === "number" ||
      ["custom", "pkmon", "pkhabitat"].includes(ui.sheet?.kind)) &&
    $("#sheet").open
  )
    fillSheet(ui.sheet);
  if (leftRefresh) focusCard(leftRefresh);
  else if (leftImport) root.querySelector<HTMLElement>('[data-k="import-save"]')?.focus({ preventScroll: true });
  if (k)
    (
      root.querySelector(`[data-k="${k}"]`) ||
      (root.querySelector("[data-undo]") as any)
    )?.focus();
  if (enteringJourney && shortLandscape()) {
    let top = 0;
    try {
      top = Number(sessionStorage.getItem(position)) || 0;
    } catch {
      // Start at the top when storage is unavailable.
    }
    scrollTo(0, top);
  }
}

let journeyPosition = "";
let updateAvailable = false;
function renderToast() {
  $("#toast").innerHTML = ui.undo
    ? `<div class="toast"><span id="toast-msg">${ui.undo.msg}</span>${ui.undo.restore || ui.undo.set || ui.undo.n ? `<button data-undo="1" data-k="toast-undo" aria-describedby="toast-msg">Undo</button>` : ""}</div>`
    : updateAvailable
      ? `<div class="toast"><span id="toast-msg">A new version is out!</span><button data-reload="1" data-k="toast-reload" aria-describedby="toast-msg">Reload</button></div>`
      : "";
}
let saveTimer: any, undoTimer: any, undoing = false;
if (import.meta.env.PROD) {
  const current = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/main-"]')?.getAttribute("src");
  let checking = false;
  const checkUpdate = async () => {
    if (!current || updateAvailable || checking) return;
    checking = true;
    try {
      const response = await fetch("/", { cache: "no-store" });
      if (!response.ok) return;
      const latest = (await response.text()).match(/src=["'](\/assets\/main-[^"']+\.js)["']/)?.[1];
      if (latest && latest !== current) {
        updateAvailable = true;
        renderToast();
      }
    } catch {} finally {
      checking = false;
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void checkUpdate();
  });
  setInterval(checkUpdate, 60 * 60 * 1000);
}

let saveSession: { raw: string; writer: string; queued: number };
let pendingSave: Promise<unknown> = Promise.resolve();
function replayPendingEntry(key: string): { state: string; base: string; writer?: string } | null {
  try { return JSON.parse(store.get(key) || "null"); } catch { return null; }
}
function pendingKey(id: string, owner = bridge.auth.userId ?? "guest") {
  return "jomc.pending." + JSON.stringify([owner, id]);
}
function dropPending(id?: string, owner = bridge.auth.userId ?? "guest") {
  const prefix = id ? pendingKey(id, owner) : pendingKey("", owner).slice(0, -2);
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(prefix)).forEach(store.del);
  } catch {}
}
function saveState(id: string, state: string) {
  const save = bridge.saveRun.bind(bridge), user = bridge.auth.userId;
  const key = pendingKey(id), session = saveSession;
  session.queued++;
  const next = pendingSave.catch(() => {}).then(async () => {
    await save(id, state, user, session.raw);
    session.raw = state;
    if (saveSession === session && run?.id === id) ui.saved = state;
    const pending = replayPendingEntry(key);
    if (pending?.writer !== session.writer) return;
    if (pending.state === state) store.del(key);
    else store.set(key, JSON.stringify({ ...pending, base: stateHash(state) }));
  }).finally(() => session.queued--);
  pendingSave = next;
  return next;
}
let shareAction: ((action: string) => Promise<void>) | undefined;
function hideToast() {
  const n = ui.undo?.n,
    refreshed = ui.undo?.run,
    inToast = $("#toast").contains(document.activeElement);
  ui.undo = null;
  renderToast();
  if (inToast && refreshed) focusCard(refreshed);
  else if (inToast) ($(`[data-k="d${n}"]`) || $("#dexq") || $("#pkq"))?.focus();
}
function focusCard(id: string) {
  const summary = $(`[data-refresh="${id}"]`)?.closest("details")?.querySelector("summary");
  if (summary) return summary.focus();
  const h1 = $("#view h1");
  h1?.setAttribute("tabindex", "-1");
  h1?.focus();
}
function showSaveError(msg: string) {
  ui.saveError = msg;
  render();
}
function saveFailed(error: unknown) {
  const code = error instanceof Error ? ("data" in error ? error.data : error.message) : undefined;
  if (code === "SAVE_CONFLICT" || code === "STORAGE_FULL") {
    ui.recovery = true;
    showSaveError(code === "SAVE_CONFLICT"
      ? "This playthrough changed in another tab or on another device. Your changes here haven’t been saved."
      : "Your browser couldn’t save this playthrough. Check your storage space and browser settings.");
    $("#view [role=alert]")?.scrollIntoView({ block: "center" });
    return;
  }
  showSaveError("Couldn't save. Trying again.");
  scheduleSave(5000);
}
function dirty() {
  return run && run.id !== "guest-sample" && (saveSession.queued || dumpRun(run) !== ui.saved);
}
function scheduleSave(delay = 800) {
  if (!run || run.id === "guest-sample") return;
  const id = run.id, state = dumpRun(run), key = pendingKey(id);
  clearTimeout(saveTimer);
  if (state === ui.saved && !saveSession.queued) {
    if (replayPendingEntry(key)?.writer === saveSession.writer) store.del(key);
    if (ui.recovery) {
      ui.recovery = false;
      showSaveError("");
    }
    return;
  }
  if (bridge.auth.isAuthenticated && runBytes(state) > MAX_RUN_BYTES)
    return showSaveError(
      "This playthrough is too big to save. Try shortening some notes.",
    );
  if (!bridge.auth.isLoading)
    store.set(key, JSON.stringify({ state, base: stateHash(saveSession.raw), writer: saveSession.writer }));
  saveTimer = setTimeout(flushSave, delay);
}
async function flushSave() {
  clearTimeout(saveTimer);
  if (!run || !dirty()) return true;
  const current = run;
  const state = dumpRun(current);
  if (bridge.auth.isAuthenticated && runBytes(state) > MAX_RUN_BYTES) {
    showSaveError("This playthrough is too big to save. Try shortening some notes.");
    return false;
  }
  try {
    await saveState(current.id, state);
    if (run !== current) return false;
    if (ui.saveError) {
      ui.recovery = false;
      showSaveError("");
    }
    return !dirty();
  } catch (error) {
    if (run === current) saveFailed(error);
    return false;
  }
}
async function saveBeforeLeaving() {
  const current = run;
  try {
    return await withTimeout(flushSave(), 3000, "Saving timed out");
  } catch {
    if (current === run) {
      showSaveError("Still saving. Check your connection and try again.");
      $("#view [role=alert]")?.scrollIntoView({ block: "center" });
    }
    return false;
  }
}
async function saveBeforeImport() {
  if (!await withTimeout(flushSave(), 30000, "Saving timed out")) throw new Error("Couldn't save playthrough");
}
async function undoRefresh(id: string, added: number[], previousStart?: number, previousLink?: SaveLink, expectedUserId?: string) {
  await saveBeforeImport();
  await bridge.undoRefresh(id, added, previousStart, previousLink, expectedUserId);
  const row = bridge.runs?.find((r) => r.id === id);
  if (row && (run?.id === id || opening === id)) useRun(row);
}
function toggleCaught(n: number) {
  const p = byN[n],
    r = R(),
    had = r.caught.has(n);
  had ? r.caught.delete(n) : r.caught.add(n);
  ui.undo = { n, had, msg: `${p.name} ${had ? "not caught" : "caught"}` };
  $("#live").textContent = ui.undo.msg;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideToast, 5000);
}

async function download(kind: "json" | "csv" | "playthrough" | "journal", id?: string) {
  const rows = (bridge.runs || []).filter(row => (!id || row.id === id) && (kind !== "csv" || row.version !== "pokopia"));
  if (ui.export || !rows.length) return;
  const auth = bridge.auth;
  const current = () => bridge.auth === auth;
  const available = () => {
    if (!current()) return false;
    const ids = new Set(bridge.runs?.map(row => row.id));
    if (!rows.every(row => ids.has(row.id))) throw new Error("Playthrough deleted");
    return true;
  };
  ui.export = { kind, done: 0, total: rows.length };
  ui.exportError = "";
  render();
  try {
    const states = await fetchStates(rows, (done) => {
      ui.export.done = done;
      const b = document.querySelector(`[data-download="${kind}"]`);
      if (b) b.textContent = exportLabel();
    }, current);
    if (!available()) return;
    if (kind === "json")
      saveFile(
        "just-one-more-catch.json",
        "application/json",
        jsonParts(rows, states),
      );
    else if (kind === "playthrough" || kind === "journal") {
      const contents = await playthroughCsv(rows[0], states[0], kind === "journal");
      if (!available()) return;
      saveFile(`just-one-more-catch-${rows[0].id}-${kind}.csv`, "text/csv;charset=utf-8", [contents]);
    }
    else {
      const contents = await caughtCsv(rows, states);
      if (!available()) return;
      saveFile("just-one-more-catch-caught.csv", "text/csv", [contents]);
    }
  } catch {
    if (bridge.auth === auth) ui.exportError =
      "Couldn't download your data. Check your connection and try again.";
  } finally {
    ui.export = null;
    render();
  }
}
async function onClick(e: MouseEvent) {
  const link = (e.target as HTMLElement).closest("a[data-nav]") as HTMLAnchorElement | null;
  if (link && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
    e.preventDefault();
    if (link.dataset.nav === "settings" && history.state?.from === "settings") history.back();
    else {
      ui.tab = link.dataset.nav;
      ui.undo = null;
      render();
      scrollTo(0, 0);
      focusTitle();
    }
    return;
  }
  const t = (e.target as HTMLElement).closest(
    "button, a[data-tab]",
  ) as HTMLButtonElement | null;
  if (!t || t.disabled || (t.type === "submit" && t.form)) return;
  if (t instanceof HTMLAnchorElement) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
  }
  const d = t.dataset;
  if (isGuest() && savesProgress(d)) return nudgeGuest(t);
  if (d.act === "share" && d.run) {
    root.querySelectorAll<HTMLDetailsElement>("details.ptmenu[open]").forEach(el => el.open = false);
    showSheet({ kind: "share", id: d.run, owner: bridge.auth.userId, k: d.k }, () => {
      $("#sheetbody").innerHTML = `<h2 class="lg" id="sheet-title">Share progress</h2>`;
    });
    shareAction = shareSheet(d.run, saveBeforeImport, render, flash);
    return;
  }
  if (d.shareaction) {
    await shareAction?.(d.shareaction);
    return;
  }
  if (d.hunt || d.huntmethod) {
    huntClick(t, {
      show: (s) => showSheet(s, () => fillSheet(s)),
      changed: () => {
        scheduleSave();
        render();
      },
      counted: () => {
        scheduleSave();
        paintHunt();
      },
      close: () => $("#sheet").close(),
      caught: (h) => {
        if (isGuest()) {
          if (!R().caught.has(h.species)) toggleCaught(h.species);
          if (!h.kind) R().hunt = undefined;
          scheduleSave();
          return $("#sheet").open ? $("#sheet").close() : render();
        }
        openSheet({ kind: "mon", n: h.species, hunt: h });
        $("#f-shiny").checked = true;
        $("#f-note").value = `${h.count.toLocaleString("en-US")} ${h.count === 1 ? h.unit.slice(0, -1) : h.unit}`;
        $("#sheetbody details.more").open = true;
        updateMonSprite();
      },
    });
    return;
  }
  if (d.dexsize && Object.hasOwn(DEX_SIZES, d.dexsize)) {
    ui.dexSize = d.dexsize;
    store.set("jomc.dexSize", ui.dexSize);
    render();
    return;
  }
  if (d.clearsearch) {
    $("#dexq").value = "";
    searchDexGrid("", true);
    $("#dexq").focus();
    return;
  }
  if (d.boxlayout === "list" || d.boxlayout === "grid") {
    ui.boxLayout = d.boxlayout;
    store.set("jomc.boxLayout", ui.boxLayout);
    render();
    return;
  }
  if (d.look || d.mode) {
    setLocalTheme(d.look || ui.look, d.mode || ui.mode);
    if (raw.auth.isAuthenticated)
      raw
        .setTheme(ui.look, ui.mode)
        .catch(() => flash("Couldn't save your theme. Try again."));
    render();
    return;
  }
  if (d.tab) {
    if (d.tab === "import") {
      ui.sheet = null;
      $("#sheet").close();
    }
    ui.tab = d.tab;
    ui.undo = null;
    render();
    if (d.sec) root.querySelector("#" + d.sec)?.scrollIntoView();
    else if (d.tab !== "journey" || !shortLandscape()) scrollTo(0, 0);
    return;
  }
  if (d.close) {
    if (ui.sheet?.journal) openSheet({ ...ui.sheet, kind: "journal", id: undefined, journal: false });
    else $("#sheet").close();
    return;
  }
  if (d.pairstart) {
    void startPair();
    return;
  }
  if (d.revokeask || d.revokecancel) {
    ui.revoking = d.revokeask || null;
    render();
    (root.querySelector(
      d.revokeask ? `[data-revokecancel="${d.revokeask}"]` : `[data-revokeask="${d.revokecancel}"]`,
    ) as HTMLElement | null)?.focus();
    return;
  }
  if (d.devretry) {
    await loadDevices();
    if (!ui.devicesError) $("#devs-title")?.focus();
    return;
  }
  if (d.revoke) {
    await revoke(d.revoke);
    return;
  }
  if (d.approve || d.deny) {
    await answerPair(!!d.approve);
    return;
  }
  if (d.signinsheet) {
    if (!await saveBeforeLeaving()) return;
    openSheet({ kind: "signin", k: d.k });
    return;
  }
  if (d.signout) {
    $("#sheet").close();
    if (!await saveBeforeLeaving()) return;
    closeRun();
    bridge.signOut();
    return;
  }
  if (d.download) {
    await download(d.download === "playthrough" || d.download === "journal" ? d.download : d.download === "csv" ? "csv" : "json", d.exportRun);
    return;
  }
  if (d.delaccount) {
    if (
      !confirm(
        "Delete your account and all your playthroughs? This can't be undone.",
      )
    )
      return;
    $("#sheet").close();
    const owner = bridge.auth.userId;
    if (!owner) return;
    try {
      await bridge.deleteAccount();
      dropPending(undefined, owner);
      if (bridge.auth.userId === owner) {
        closeRun();
        bridge.signOut();
      }
    } catch {
      if (bridge.auth.userId === owner)
        flash("Couldn't delete your account. Your playthroughs are still here. Try again.");
    }
    return;
  }
  if (d.slot || d.shelf) {
    if (d.slot) dash.slot = d.slot;
    if (d.shelf) dash.shelf = d.shelf;
    render();
    return;
  }
  if (d.pair) {
    if (creating) return;
    pickOpenedAt = performance.now();
    openSheet({ kind: "pick", id: d.pair, pair: true });
    $(".vc").focus();
    return;
  }
  if (d.newrun) {
    if (creating) return;
    pickOpenedAt = performance.now();
    openSheet({ kind: "pick", id: d.newrun });
    $("[data-confirmrun]").focus();
    return;
  }
  if (d.confirmrun) {
    if (creating || performance.now() - pickOpenedAt < 350) return;
    t.disabled = true;
    creating = true;
    try {
      if (!await saveBeforeLeaving()) {
        $("#sheet").close();
        return;
      }
      pendingRun = await bridge.createRun(d.confirmrun);
      refresh();
    } catch (error) {
      t.disabled = false;
      if (error instanceof Error && error.message === "STORAGE_FULL") {
        $("#sheet").close();
        flash("Your browser couldn’t save a new playthrough. Check your storage space and browser settings.");
      } else flash(`${verOf(d.confirmrun).name} playthrough didn't start. Try again.`);
    } finally {
      creating = false;
    }
    return;
  }
  if (d.switch) {
    if (!await saveBeforeLeaving()) return;
    const row = bridge.runs?.find((r) => r.id === d.switch);
    if (row) {
      if (row.id !== run?.id) useRun(row, !d.stay);
      if (d.stay) ui.undo = null;
      else ui.tab = !isGuest() && run?.view === "journey" ? "journey" : "dex";
      render();
    }
    return;
  }
  if (d.refresh) {
    if (!await saveBeforeLeaving()) return;
    refreshTarget = d.refresh;
    ui.tab = "import";
    ui.undo = null;
    render();
    scrollTo(0, 0);
    return;
  }
  if (d.discard && run && ui.recovery) {
    const row = bridge.runs?.find(r => r.id === run?.id);
    if (!row || !confirm("Discard your unsaved changes and load the saved version?")) return;
    const key = pendingKey(row.id);
    if (replayPendingEntry(key)?.writer === saveSession.writer) store.del(key);
    useRun(row);
    render();
    return;
  }
  if (d.reload) {
    if (!await saveBeforeLeaving()) return;
    location.reload();
    return;
  }
  if (d.undo && ui.undo?.restore) {
    if (undoing) return;
    const { restore, run: id } = ui.undo;
    undoing = true;
    clearTimeout(undoTimer);
    try {
      await restore();
      if (ui.undo?.restore === restore) hideToast();
      announce("Undone");
    } catch {
      flash("Couldn't undo the refresh.", restore, id);
    } finally {
      undoing = false;
    }
    return;
  }
  if (d.journal) {
    if (isGuest()) return;
    const row = bridge.runs?.find(row => row.id === d.journal);
    if (!row) return;
    root.querySelectorAll<HTMLDetailsElement>("details.ptmenu[open]").forEach(el => el.open = false);
    const owner = bridge.auth.userId, tab = ui.tab, intent = sheetSeq;
    const ready = () => {
      if (sheetSeq === intent && run?.id === row.id && bridge.auth.userId === owner && ui.tab === tab && !isGuest())
        openSheet({ kind: "journal", k: tab === "journey" ? "journal" : `run-options-${row.id}` });
    };
    if (run?.id === row.id) ready();
    else if (await saveBeforeLeaving() && owner === bridge.auth.userId) useRun(row, false, false, ready);
    return;
  }
  if (d.startsheet) {
    openSheet({ kind: "started", id: d.startsheet });
    return;
  }
  if (d.savestart) {
    const day = ($("#started") as HTMLInputElement).value,
      row = bridge.runs?.find((x) => x.id === d.savestart);
    if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > ymd(new Date()))
      return;
    $("#sheet").close();
    const [y, m, dd] = day.split("-").map(Number);
    try {
      await bridge.setStart(row.id, new Date(y, m - 1, dd).getTime());
    } catch {
      showSaveError("Couldn't change the start date. Try again.");
    }
    return;
  }
  if (d.delrun) {
    const row = bridge.runs?.find((r) => r.id === d.delrun);
    if (
      !row ||
      !confirm(
        `Delete this ${verOf(row.version).name} playthrough? This can't be undone.`,
      )
    )
      return;
    const owner = bridge.auth.userId ?? "guest";
    t.disabled = true;
    try {
      await bridge.deleteRun(row.id);
      dropPending(row.id, owner);
      if (run?.id === row.id) {
        clearTimeout(saveTimer);
        closeRun();
        syncRuns();
        render();
      }
    } catch {
      if ((bridge.auth.userId ?? "guest") === owner)
        showSaveError("Couldn’t delete this playthrough. Try again.");
    } finally {
      t.disabled = false;
    }
    return;
  }
  if (!run) return;
  const r = R();
  if (d.open) {
    openSheet(+d.open);
    return;
  }
  if (d.otherPlaces) return openSheet({ kind: "otherplaces" });
  if (d.addPlace || d.removePlace || d.herePlace) {
    const r = R();
    if (d.addPlace) r.addedPlaces = [...new Set([...r.addedPlaces, d.addPlace])].slice(-30);
    else r.addedPlaces = r.addedPlaces.filter(p => p !== (d.removePlace || d.herePlace));
    if (d.herePlace) r.here = d.herePlace;
    if (d.addPlace) $("#sheet").close();
    scheduleSave();
    render();
    return;
  }
  if (d.gate !== undefined) {
    // A double tap would otherwise mark the next requirement unread.
    const now = performance.now();
    if (now - (ui.askedAt ?? -Infinity) < 600) return;
    ui.askedAt = now;
  }
  if (d.custom) {
    openSheet({ kind: "custom", k: "custom" });
    return;
  }
  if (d.clock) {
    openSheet({ kind: "clock", mode: r.clock.mode, k: "clock" });
    return;
  }
  if (d.clockmode) {
    ui.sheet.mode = d.clockmode;
    fillSheet(ui.sheet);
    $(`[data-clockmode="${d.clockmode}"]`)?.focus();
    return;
  }
  if (d.saveclock) {
    if (ui.sheet.mode === "manual") {
      const [h, m] = ($("#c-time").value || "").split(":").map(Number);
      if (isNaN(h) || isNaN(m)) return;
      r.clock = {
        mode: "manual",
        min: +$("#c-day").value * 1440 + h * 60 + m,
        at: Date.now(),
      };
    } else r.clock = { mode: "device", tz: $("#c-tz").value || undefined };
    r.skip.clear();
    $("#sheet").close();
    scheduleSave();
    return;
  }
  if (isGuest() && (d.editmon || d.addmon || d.renamebox || d.savemon || d.savebox || d.delmon)) return;
  if (d.acquisitionplace) {
    $("#f-place").value = d.acquisitionplace;
    return;
  }
  if (d.today) {
    const field = $("#" + d.today);
    if (field) field.value = ymd(new Date());
    return;
  }
  if (!isGuest() && d.journalnote) {
    openSheet({ ...ui.sheet, kind: "journalnote", id: d.journalnote === "new" ? undefined : d.journalnote, journal: true });
    return;
  }
  if (!isGuest() && (d.journalback || d.savejournalnote || d.deletejournalnote)) {
    try {
      if (d.savejournalnote && !saveJournalNote()) return;
      if (d.deletejournalnote) {
        if (!confirm("Delete this journal note?")) return;
        r.journalEntries = r.journalEntries.filter(entry => entry.id !== d.deletejournalnote);
      }
      if (!d.journalback) scheduleSave();
      openSheet({ ...ui.sheet, kind: "journal", id: undefined, journal: false });
    } catch (error) { sheetError(error); }
    return;
  }
  if (d.editmon) {
    openSheet({ ...ui.sheet, kind: "mon", id: +d.editmon, journal: ui.sheet?.kind === "journal" });
    return;
  }
  if (d.addmon) {
    openSheet({ kind: "mon", n: +d.addmon });
    return;
  }
  if (d.renamebox) {
    openSheet({ kind: "box", b: +d.renamebox });
    return;
  }
  if (d.gender && d.species) {
    const p = byN[+d.species],
      g = d.gender;
    if (!r.trackGenders || !p || !hasGenders(p) || (g !== "m" && g !== "f")) return;
    if (r.mons.some((m) => m.n === p.n && m.g === g)) return;
    const genders = r.genders[p.n] ||= new Set();
    genders.has(g) ? genders.delete(g) : genders.add(g);
    r.caught.add(p.n);
    scheduleSave();
    render();
    fillSpecies(p.n);
    return;
  }
  if (d.form && d.species) {
    const p = byN[+d.species];
    if (!r.trackForms || (!p || !visibleForms(p).some((f) => f.id === d.form))) return;
    r.forms.has(d.form) ? r.forms.delete(d.form) : r.forms.add(d.form);
    r.caught.add(p.n);
    scheduleSave();
    render();
    fillSpecies(p.n);
    return;
  }
  if (d.savemon) {
    try {
      const hunt = ui.sheet.hunt;
      if (!saveMon()) return;
      if (hunt && !hunt.kind && R().hunt === hunt) R().hunt = undefined;
      scheduleSave();
      if (ui.sheet.journal) openSheet({ ...ui.sheet, kind: "journal", id: undefined, journal: false });
      else $("#sheet").close();
    } catch (error) { sheetError(error); }
    return;
  }
  if (d.savebox) {
    const b = ui.sheet.b;
    r.boxNames[b - 1] = $("#f-boxname").value.trim().slice(0, 8) || `Box ${b}`;
    $("#sheet").close();
    scheduleSave();
    return;
  }
  if (d.delmon) {
    if (r.mons.find(m => m.id === +d.delmon!)?.acquisition && !confirm("Remove this Pokémon and its journal details? Your separate notes will stay.")) return;
    r.mons = r.mons.filter((m) => m.id !== +(d.delmon as string));
    $("#live").textContent = "Removed from your boxes";
    if (ui.sheet.journal) openSheet({ ...ui.sheet, kind: "journal", id: undefined, journal: false });
    else $("#sheet").close();
    scheduleSave();
    return;
  }
  if (d.pktoggle) {
    ui.undo = togglePokopia(+d.pktoggle);
    $("#live").textContent = ui.undo.msg;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideToast, 5000);
  } else if (d.pkdex) {
    ui.pk = { ...ui.pk, dex: d.pkdex, hab: "", area: "" };
  } else if (d.pkfilter) {
    ui.pk.filter = d.pkfilter;
    ui.pk.q = "";
  } else if (d.pkbulk) {
    ui.pk.bulk = !ui.pk.bulk;
    if (ui.pk.bulk) ui.pk.filter = "all";
  } else if (d.pkhabs || d.pkareas) {
    return openSheet({ kind: d.pkhabs ? "pkhab" : "pkarea", k: d.pkhabs ? "pk-hab" : "pk-area" });
  } else if (d.pkopen) {
    return openSheet({ kind: "pkmon", n: +d.pkopen, k: `o${d.pkopen}` });
  } else if (d.pkhabitat) {
    openSheet({ kind: "pkhabitat", id: d.pkhabitat, k: ui.sheet?.k || d.k });
    $("#sheet").scrollTop = 0;
    return $("#sheet-title").focus();
  } else if (d.pkbest) {
    const best = (r.pk!.best as Record<string, Set<number>>)[ui.pk.dex];
    best.has(+d.pkbest) ? best.delete(+d.pkbest) : best.add(+d.pkbest);
  } else if (d.pkhab || d.pkarea) {
    ui.pk = { ...ui.pk, dex: d.pkd || ui.pk.dex, hab: d.pkhab || "", area: d.pkarea || "", q: d.pkd ? "" : ui.pk.q, filter: d.pkd ? "all" : ui.pk.filter };
    $("#sheet").close();
  } else if (d.pkclear) {
    ui.pk = { ...ui.pk, hab: "", area: "" };
  } else if (d.toggle || d.catch) {
    const n = +(d.toggle || (d.catch as string));
    toggleCaught(n);
    scheduleSave();
  } else if (d.skip) r.skip.add(+d.skip);
  else if (d.unskip) r.skip.clear();
  else if (d.undo) {
    const u = ui.undo;
    if (u.set) u.set(u.had);
    else u.had ? r.caught.add(u.n) : r.caught.delete(u.n);
    if (u.monId) r.mons = r.mons.filter((m) => m.id !== u.monId || !!m.acquisition);
    ui.undo = null;
    $("#live").textContent = "Undone";
    if (PK && u.set && document.activeElement === t) {
      clearTimeout(undoTimer);
      scheduleSave();
      render();
      const row = ui.pk.dex === u.dex && $(`#dexgrid [data-k="d${u.n}"]`);
      (row || $("#pkq"))?.focus();
      return;
    }
  } else if (d.time) {
    if (d.time === "auto") r.timeAuto = true;
    else {
      r.timeAuto = false;
      r.time = d.time;
    }
    r.skip.clear();
    if ($("#sheet").open && ui.sheet?.kind === "clock") fillSheet(ui.sheet);
  } else if (d.hide) {
    r.hidden.has(d.hide) ? r.hidden.delete(d.hide) : r.hidden.add(d.hide);
  } else if (d.journeytab) {
    r.view = r.view === "dexonly" ? r.startView : "dexonly";
  } else if (d.journeyfocus) {
    r.journeyFocus = d.journeyfocus === "catch" ? "catch" : "story";
  } else if (d.startview) {
    r.view = r.startView = d.startview === "dex" ? "dex" : "journey";
  } else if (d.dexoption === "trackForms" || d.dexoption === "trackGenders" || d.dexoption === "trackTraded" || d.dexoption === "trackShinyHunts") {
    r[d.dexoption] = !r[d.dexoption];
  } else if (d.showlater) r.showLater = !r.showLater;
  else if (d.pick) {
    const n = Number(d.option);
    if (!EVENTS[d.pick]?.pick?.options.includes(n)) return;
    const selected = r.events.has(`pick:${d.pick}:${n}`);
    clearPick(d.pick);
    if (selected) untick(d.pick);
    else {
      r.events.add(`pick:${d.pick}:${n}`);
      r.events.add(d.pick);
    }
  } else if (d.gate !== undefined) {
    const next = Number(d.gate);
    const events = new Set(r.events), badges = new Set(r.badges);
    if (d.badge) r.badges.add(d.badge);
    else if (d.event) r.events.add(d.event);
    reconcileChoices(r);
    const msg = unlocked(next)
      ? `Chapter ${next + 1} unlocked`
      : d.badge ? `${badgeName(d.badge)} marked` : `${needLabel(d.event!)} done`;
    ui.undo = { msg, set: () => {
      r.events = events;
      r.badges = badges;
      reconcileChoices(r);
    } };
    announce(msg);
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideToast, 5000);
  } else if (d.event) {
    if (forced(d.event)) return;
    eventDone(d.event) ? untick(d.event) : r.events.add(d.event);
    reconcileChoices(r);
  } else if (d.yes || d.snooze || d.unsnooze) {
    // A double tap would otherwise answer the next question unread.
    if (performance.now() - (ui.askedAt || 0) < 600) return;
    ui.askedAt = performance.now();
    const e = EVENTS[d.yes || d.snooze || ""];
    if (d.yes) {
      r.events.add(d.yes);
      reconcileChoices(r);
    } else if (d.snooze) ui.snooze.add(d.snooze);
    else ui.snooze.clear();
    render();
    (
      (root.querySelector("#ask-q") ||
        root.querySelector('[data-k="ask-now"]') ||
        root.querySelector("#here")) as HTMLElement | null
    )?.focus();
    announce(
      e
        ? d.yes
          ? `${e.label}: done`
          : `${e.label}: asking later`
        : "Asking again",
    );
    if (d.yes) scheduleSave();
    return;
  } else if (d.goevent) {
    if (isGuest()) {
      ui.tab = "journey";
      if ($("#sheet").open) $("#sheet").close();
      render();
      (root.querySelector('[data-k="signin-journey"]') as HTMLElement | null)?.focus();
      return;
    }
    ui.open.add(String(EVENTS[d.goevent].chap));
    ui.shut.delete(String(EVENTS[d.goevent].chap));
    ui.tab = "journey";
    if ($("#sheet").open) $("#sheet").close();
    render();
    const b = root.querySelector("#ev-" + d.goevent) as HTMLElement | null;
    b?.scrollIntoView({ block: "center" });
    b?.focus({ preventScroll: true });
    announce(`Showing ${EVENTS[d.goevent].label} in Your journey`);
    return;
  } else if (d.badge) {
    r.badges.has(d.badge) ? r.badges.delete(d.badge) : r.badges.add(d.badge);
    reconcileChoices(r);
  } else if (d.safari) {
    r.safari.has(d.safari) ? r.safari.delete(d.safari) : r.safari.add(d.safari);
  } else if (d.kit) {
    r.kit.has(d.kit) ? r.kit.delete(d.kit) : r.kit.add(d.kit);
  } else if (d.filter) {
    clearTimeout(resultsTimer);
    ui.filter = d.filter;
    ui.q = "";
  }
  else if (d.boxfilter) ui.boxFilter = d.boxfilter;
  else if (d.bulk) {
    ui.bulk = !ui.bulk;
    if (ui.bulk) ui.filter = "all";
  } else return;
  scheduleSave();
  render();
}

const MODES = ["auto", "light", "dark"];
function setLocalTheme(look: string, mode: string) {
  if (PALETTE[look]) store.set("jomc.look", (ui.look = look));
  if (MODES.includes(mode)) store.set("jomc.mode", (ui.mode = mode));
  applyTheme();
}
// Adopt the account's theme only when it changes, so a pending save never snaps back
let seenTheme: string | undefined;
function syncTheme() {
  const t = raw.theme;
  if (!raw.auth.isAuthenticated) seenTheme = undefined;
  if (!raw.auth.isAuthenticated || t === undefined) return;
  const key = t ? t.look + "/" + t.mode : "";
  if (key === seenTheme) return;
  seenTheme = key;
  if (t) setLocalTheme(t.look, t.mode);
  else void raw.setTheme(ui.look, ui.mode).catch(() => {});
}

const darkMQ = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const dark = ui.mode === "dark" || (ui.mode === "auto" && darkMQ.matches);
  document.documentElement.dataset.theme =
    PALETTE[ui.look][dark ? "dark" : "light"];
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute(
      "content",
      getComputedStyle(document.documentElement)
        .getPropertyValue("--bg")
        .trim(),
    );
}

let raw: Bridge;
const refresh = () => queueMicrotask(() => update(raw));

function flash(msg: string, restore?: () => Promise<void>, run?: string) {
  ui.undo = { msg, restore, run };
  $("#live").textContent = msg;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideToast, 8000);
  render();
}
let pendingRun: string | null = null;
function closeImport() {
  saveImport.close();
  refreshTarget = undefined;
  if (pendingImport) {
    pendingImport = false;
    pendingRun = null;
  }
}
const closeStalePkSheet = () => {
  if (ui.sheet?.kind?.startsWith("pk") && (!PK || ui.sheet.runId !== run?.id) && $("#sheet").open) $("#sheet").close();
};

function syncRuns() {
  if (bridge.avatar === ui.avatar) ui.avatar = undefined;
  const rows = bridge.runs;
  if (bridge.auth.isLoading || !rows) return;
  if (bridge.auth.isAuthenticated) {
    if (ui.undo?.run?.startsWith("local-")) hideToast();
    void moveGuestRuns(raw, flash, (guestId, id) => {
      if (store.get("jomc.run") === guestId) pendingRun = id;
    });
    moveGuestAvatar(raw);
  }
  if (run && !rows.some((r) => r.id === run!.id)) {
    clearTimeout(saveTimer);
    ui.recovery = false;
    ui.saveError = "";
    closeRun();
  }
  const want = pendingRun && rows.find((r) => r.id === pendingRun);
  if (want) {
    pendingRun = null;
    if (pendingImport) {
      pendingImport = false;
      if (IMPORT_PATH.test(location.pathname)) history.replaceState(null, "", "/pokedex/");
      ui.tab = "dex";
      ui.filter = "caught";
      useRun(want);
    } else useRun(want, true, true);
    return;
  }
  if (!run && !opening && !ui.loadError && rows.length)
    useRun(
      rows.find((r) => r.id === store.get("jomc.run")) || rows[rows.length - 1],
    );
}

export function mount(el: HTMLElement, b: Bridge) {
  if (new URLSearchParams(location.search).get("tab") === "about") {
    location.replace("/about/");
    return;
  }
  setRoot(el);
  ui.tab = tabFromUrl();
  addEventListener("popstate", () => {
    if (ui.sheet?.hist && history.state?.sheet !== ui.sheet.kind)
      $("#sheet").close();
    if (tabFromUrl() === ui.tab) return;
    ui.tab = tabFromUrl();
    ui.undo = null;
    render();
    if (SETTINGS.includes(ui.tab)) focusTitle();
  });
  raw = b;
  setBridge(withGuest(b, refresh));
  el.className = "app";
  el.innerHTML = shell();
  importPage = document.createElement("div");
  importPage.className = "import-page";
  importPage.innerHTML = `<a class="import-back" href="/" data-tab="playthroughs" data-k="import-back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M5 12l6 6M5 12l6-6"/></svg>Back to Dashboard</a><section class="import-card" aria-labelledby="import-title"></section>`;
  saveImport = new SaveImport({
    host: importPage.querySelector<HTMLElement>(".import-card")!,
    bridge: () => bridge,
    flush: saveBeforeImport,
    complete: (id, current) => {
      if (current) {
        pendingImport = true;
        pendingRun = id;
        refresh();
      }
      flash(!current ? "Caught Pokémon imported." : bridge.auth.isAuthenticated ? "Caught Pokémon imported. Saved to your account." : "Caught Pokémon imported. Saved only in this browser.");
    },
    refreshed: (id, added, previousStart, previousLink, current) => {
      const row = bridge.runs?.find((r) => r.id === id);
      if (run?.id === id && dirty()) {
        if (added.length) saveSession.raw = mergeCaughtState(saveSession.raw, run.version, added).state;
        for (const n of added) run.caught.add(n);
        scheduleSave(0);
      } else if (row && (run?.id === id || opening === id || current)) useRun(row);
      if (current) {
        if (IMPORT_PATH.test(location.pathname)) history.replaceState(null, "", "/");
        ui.tab = "playthroughs";
        scrollTo(0, 0);
      }
      const refreshedBy = bridge.auth.userId;
      flash(added.length ? `Added ${added.length} caught Pokémon` : "Start date updated", () => undoRefresh(id, added, previousStart, previousLink, refreshedBy), id);
      if (current) $("[data-undo]")?.focus();
    },
    dismiss: () => {
      ui.tab = "playthroughs";
      ui.undo = null;
      render();
      scrollTo(0, 0);
    },
  });
  addEventListener("pagehide", rememberJourney);
  addEventListener("beforeunload", (event) => {
    if (ui.recovery && dirty()) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  // A page restored from the back/forward cache starts a fresh import; file bytes never persist.
  addEventListener("pagehide", closeImport);
  addEventListener("pageshow", (e) => { if (e.persisted) render(); });
  const dexSize = store.get("jomc.dexSize");
  ui.dexSize = Object.hasOwn(DEX_SIZES, dexSize || "") ? dexSize : matchMedia("(max-height:480px)").matches ? "compact" : "tiles";
  ui.boxLayout = store.get("jomc.boxLayout") === "grid" ? "grid" : "list";
  ui.look = PALETTE[store.get("jomc.look") || ""]
    ? store.get("jomc.look")
    : "blossom";
  ui.mode = MODES.includes(store.get("jomc.mode") || "")
    ? store.get("jomc.mode")
    : "auto";
  applyTheme();
  darkMQ.addEventListener("change", applyTheme);
  el.addEventListener("click", onClick);
  const toast = $("#toast") as HTMLElement;
  const holdToast = () => ui.undo?.restore && clearTimeout(undoTimer);
  const releaseToast = (e: Event) => {
    if (!ui.undo?.restore || undoing || toast.matches(":hover") ||
      toast.contains(e.type === "focusout" ? ((e as FocusEvent).relatedTarget as Node) : document.activeElement)) return;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideToast, 8000);
  };
  toast.addEventListener("mouseenter", holdToast);
  toast.addEventListener("focusin", holdToast);
  toast.addEventListener("mouseleave", releaseToast);
  toast.addEventListener("focusout", releaseToast);
  el.addEventListener(
    "toggle",
    (e) => {
      const d = e.target as HTMLDetailsElement,
        c = d.dataset?.chap,
        def = d.dataset?.def != null;
      if (c == null) return;
      if (d.open) {
        ui.shut.delete(c);
        if (!def) ui.open.add(c);
      } else {
        ui.open.delete(c);
        if (def) ui.shut.add(c);
      }
    },
    true,
  );
  el.addEventListener("keydown", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id !== "dexq" || e.isComposing || e.repeat) return;
    if (e.key === "Escape") {
      if (!t.value && !searching()) return;
      e.preventDefault();
      t.value = "";
      searchDexGrid("", true);
    } else if (e.key === "Enter" && searching()) {
      if (typingTimer) searchDexGrid(t.value);
      const results = el.querySelectorAll<HTMLButtonElement>("#dexgrid button.dt");
      e.preventDefault();
      clearTimeout(resultsTimer);
      if (results.length === 1) results[0].click();
      else if (results.length) results[0].focus();
      else announce("No matches");
    }
  });
  el.addEventListener("input", (e) => {
    const search = e.target as HTMLInputElement;
    if (search.id === "hunt-search") {
      document.querySelectorAll<HTMLElement>("[data-huntname]").forEach(row => row.hidden = !row.dataset.huntname!.includes(search.value.toLowerCase()));
      return;
    }

    const t = e.target as HTMLInputElement;
    if (t.id === "paircode") {
      const letters = pairLetters(t.value);
      ui.pairInput = letters;
      t.value = showCode(letters);
      ($("#pairgo") as HTMLButtonElement).disabled = letters.length < 8;
      t.form?.parentElement?.querySelector("[role=alert]")?.remove();
      ui.pairError = undefined;
      return;
    }
    if (t.id === "pkhab-q") return filterPkHabitats(t.value);
    if (t.id === "pkq") {
      ui.pk.q = t.value;
      $("#dexgrid").innerHTML = pkGrid();
      const active = !!t.value.trim();
      $(".dextop .filters").querySelectorAll("[data-pkfilter]").forEach((b: HTMLElement) =>
        b.setAttribute("aria-pressed", String(!active && b.dataset.pkfilter === ui.pk.filter)),
      );
      return;
    }
    if (t.id !== "dexq") return;
    ui.q = t.value;
    $(".searchclear").hidden = !searching();
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => searchDexGrid(t.value), 80);
  });
  el.addEventListener("submit", (e) => {
    if ((e.target as HTMLElement).id !== "pairform") return;
    e.preventDefault();
    if (pairLetters(ui.pairInput || "").length === 8) void lookupPair(ui.pairInput);
  });
  el.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === "f-how") {
      const verb = t.value === "caught" ? "Caught" : "Obtained";
      $("#acquisition-day-label").textContent = `${verb} on`;
      $("#acquisition-place-label").textContent = `${verb} at`;
    }
    if (t.name === "hunt-place") return huntPlaceChanged();
    if (t.id === "f-form" || t.id === "f-shiny") {
      updateMonSprite();
      return;
    }
    if (t.name === "avatar") {
      const n = Number(t.value);
      ui.avatar = n;
      render();
      bridge.setAvatar(n).then(
        () => {
          if (bridge.avatar === n && ui.avatar === n) ui.avatar = undefined;
        },
        () => {
          if (ui.avatar === n) ui.avatar = undefined;
          flash("Couldn't save your avatar. Try again.");
        },
      );
      return;
    }
    if ((e.target as HTMLElement).id === "here" && run) {
      run.here = (e.target as HTMLSelectElement).value;
      scheduleSave();
      render();
    }
  });
  const menus = () =>
    root.querySelectorAll<HTMLDetailsElement>(
      "details.gsw[open],details.ptmenu[open]",
    );
  document.addEventListener("click", (e) =>
    menus().forEach((m) => {
      if (!m.contains(e.target as Node)) m.open = false;
    }),
  );
  el.addEventListener("keydown", (e) => {
    if (
      e.repeat &&
      (e.key === "Enter" || e.key === " ") &&
      (e.target as HTMLElement).closest("[data-confirmrun]")
    ) e.preventDefault();
    if (e.key !== "Escape") return;
    menus().forEach((m) => {
      m.open = false;
      m.querySelector("summary")?.focus();
    });
  });
  $("#sheet").addEventListener("click", (e: Event) => {
    if ((e.target as HTMLElement).id === "sheet") {
      if (ui.sheet?.kind === "pick" && performance.now() - pickOpenedAt < 350) return;
      if (ui.sheet?.journal) openSheet({ ...ui.sheet, kind: "journal", id: undefined, journal: false });
      else $("#sheet").close();
    }
  });
  $("#sheet").addEventListener("cancel", (e: Event) => {
    if (ui.sheet?.journal) {
      e.preventDefault();
      openSheet({ ...ui.sheet, kind: "journal", id: undefined, journal: false });
    }
  });
  $("#sheet").addEventListener("close", () => {
    if (!$("#sheet").open) finishSheet();
  });
  const timeKey = () => (run ? `${P().tidePlace ? shoalTide() : nowTime()} ${gameNow(R().clock).day}` : "");
  let shownTime = timeKey();
  const refreshTime = () => {
    if (
      !run ||
      ui.tab !== "journey" ||
      $("#sheet").open ||
      timeKey() === shownTime
    )
      return;
    shownTime = timeKey();
    render();
  };
  setInterval(refreshTime, 60000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushSave();
    else refreshTime();
  });
  syncRuns();
  render();
  queueMicrotask(checkPairCode);
}
export function update(b: Bridge) {
  if (
    !bridge.auth.isLoading &&
    !bridge.auth.isAuthenticated &&
    (b.auth.isLoading || b.auth.isAuthenticated)
  )
    flushSave();
  raw = b;
  setBridge(withGuest(b, refresh));
  saveImport.accountChanged();
  syncRuns();
  syncTheme();
  if (ui.sheet?.kind === "share" && ui.sheet.owner !== b.auth.userId) {
    $("#sheetbody").innerHTML = "";
    $("#sheet").close();
  }
  if (ui.sheet?.personal && (!b.auth.isAuthenticated || b.auth.userId !== ui.sheet.owner || run?.id !== ui.sheet.runId)) {
    $("#sheetbody").innerHTML = "";
    $("#sheet").close();
  }
  if (b.auth.isAuthenticated && ["signin", "pair"].includes(ui.sheet?.kind))
    $("#sheet").close();
  closeStalePkSheet();
  if (!$("#sheet").open) render();
  checkPairCode();
}

const focusTitle = () => (root.querySelector("#view .pgtitle") as HTMLElement | null)?.focus();

/* ---- Devices ---- */
let shownTab = "";
let devicesLoading = false;
async function loadDevices() {
  if (devicesLoading) return;
  devicesLoading = true;
  try {
    ui.devices = await bridge.listDevices();
    ui.devicesError = undefined;
  } catch {
    ui.devicesError = "Load failed";
  } finally {
    devicesLoading = false;
    render();
  }
}
const revokeButtons = () =>
  [...root.querySelectorAll<HTMLElement>("[data-revokeask],[data-revoke]")];
async function revoke(id: string) {
  const at = revokeButtons().findIndex((b) => b.dataset.revoke === id);
  let done = false;
  try {
    await bridge.revokeDevice(id);
    ui.revoking = null;
    done = true;
    flash("Device signed out");
  } catch {
    flash("Sign-out failed");
  }
  await loadDevices();
  if (!done) return;
  const left = revokeButtons();
  (left[Math.min(at, left.length - 1)] || $("#devs-title"))?.focus();
}

let pairLooking = false;
async function lookupPair(letters: string) {
  if (pairLooking) return;
  pairLooking = true;
  ui.pairError = undefined;
  try {
    const r = await bridge.lookupPairing(showCode(pairLetters(letters)));
    if (r.status === "ok") {
      ui.pairInput = "";
      render();
      openApprove(r);
    } else ui.pairError = pairErrorText(r);
  } catch {
    ui.pairError = "Code check failed";
  } finally {
    pairLooking = false;
  }
  if (ui.pairError) render();
}
function openApprove(p: Extract<PairingLookup, { status: "ok" }>) {
  openSheet({ kind: "approve", p, k: "paircode", hist: true });
  ($("#sheet [data-deny]") as HTMLElement).focus();
}
async function answerPair(approve: boolean) {
  const s = ui.sheet;
  if (s?.kind !== "approve" || s.busy) return;
  s.busy = true;
  const status = $("#approve-status");
  status.textContent = approve ? "Approving…" : "Denying…";
  try {
    const r = await (approve ? bridge.approvePairing : bridge.denyPairing)(s.p.code);
    const shown = ui.sheet === s;
    if (r.status === "limited") {
      if (shown) status.textContent = pairErrorText(r);
      return;
    }
    if (shown) $("#sheet").close();
    flash(r.status === "missing" ? "Code expired" : approve ? "Device approved" : "Sign-in denied");
    void loadDevices();
  } catch {
    if (ui.sheet === s) status.textContent = "Connection failed";
  } finally {
    s.busy = false;
  }
}
let pairPrompted = false,
  pairLooked = false;
function checkPairCode() {
  const code = bridge.pairCode;
  if (!code || bridge.auth.isLoading || $("#sheet").open) return;
  const signedIn = bridge.auth.isAuthenticated;
  if (signedIn ? pairLooked : pairPrompted) return;
  if (signedIn) pairLooked = true;
  else pairPrompted = true;
  if (ui.tab !== "devices") {
    ui.tab = "devices";
    render();
  }
  if (signedIn) void lookupPair(code);
  else openSheet({ kind: "signin", k: "signin-devices" });
}

/* ---- Device side: show a code, wait for approval ---- */
let pairing: PairingHandle | null = null,
  pairTick: any;
function stopPair() {
  pairing?.cancel();
  pairing = null;
  clearInterval(pairTick);
}
async function startPair() {
  const prev = ui.sheet;
  if (prev?.kind === "signin")
    bridge.unmountSignIn($("#clerk-signin") as HTMLDivElement);
  stopPair();
  const s = { kind: "pair", k: prev?.k, hist: true, v: { state: "starting" } as any };
  showSheet(s);
  void showPair();
  try {
    const h = await bridge.startPairing((state) => {
      if (state === "pending" || ui.sheet !== s) return;
      s.v = { ...s.v, state };
      void showPair();
    });
    if (ui.sheet !== s) return h.cancel();
    pairing = h;
    if (s.v.state === "starting") {
      s.v = { state: "pending", code: h.code, url: h.url, expiresAt: h.expiresAt };
      void showPair();
    }
    pairTick = setInterval(() => {
      const el = $("#pairttl");
      if (el) el.textContent = ttl(h.expiresAt);
    }, 1000);
  } catch {
    if (ui.sheet !== s) return;
    s.v = { state: "failed" };
    void showPair();
  }
}
async function showPair() {
  const s = ui.sheet;
  if (s?.kind !== "pair") return;
  const v = s.v;
  const html = await pairBody(v);
  if (ui.sheet !== s || s.v !== v) return;
  if (!$("#pairbody"))
    $("#sheetbody").innerHTML =
      `<div class="grab" aria-hidden="true"></div><div class="dev"><h2 id="sheet-title" class="lg" tabindex="-1">Sign in</h2><div id="pairbody"></div></div><p class="sr" aria-live="polite" id="pairlive"></p>`;
  $("#pairbody").innerHTML = html;
  $("#pairlive").textContent = $("#pairbody .big")?.textContent || $("#pairbody .pcode")?.getAttribute("aria-label") || "";
  ($("#pairbody [data-autofocus]") || $("#sheet-title"))?.focus();
}

document.addEventListener("focusin", (event) => {
  const box = (event.target as HTMLElement).closest(".gb");
  if (box?.matches(":focus-visible"))
    box.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" });
});

document.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.id !== "other-place-search") return;
  const query = input.value.trim().toLowerCase();
  document.querySelectorAll<HTMLElement>("[data-add-place]").forEach(el => el.hidden = !el.dataset.addPlace!.toLowerCase().includes(query));
  document.querySelectorAll<HTMLDetailsElement>("#sheetbody details.fold").forEach(el => {
    el.hidden = !el.querySelector("[data-add-place]:not([hidden])");
    el.open = query ? true : el.hasAttribute("data-next");
  });
});
