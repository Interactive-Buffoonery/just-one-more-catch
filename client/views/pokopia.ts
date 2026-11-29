import { $, esc } from "../dom";
import { imageUrl } from "../image-url";
import { PK, R, ui } from "../game";
import type { PokopiaArea, PokopiaDex, PokopiaHabitat, PokopiaPairing, PokopiaPokemon, PokopiaSlot } from "../data/pokopia";

const SEARCH_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const TABS: [PokopiaDex, string][] = [["main", "Main"], ["basin", "Bubbly Basin"], ["event", "Events"]];
const FILTERS: [string, string, (on: boolean) => boolean][] = [
  ["notyet", "Not yet", (on) => !on],
  ["reg", "Befriended", (on) => on],
  ["all", "All", () => true],
];

const DONE = `<button type="button" class="app-quiet done" data-close="1">Done</button>`;
const pad = (n: number) => String(n).padStart(3, "0");
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const pkHave = (dex: PokopiaDex) => (dex === "main" ? R().caught : R().pk![dex]);
const slots = (dex: PokopiaDex = ui.pk.dex) => PK!.dex[dex];
const habitat = (id: string) => PK!.habitats.find((h) => h.id === id);
const habNumber = (h: PokopiaHabitat) => h.id.match(/\d+/)![0];
const pairings = (s: PokopiaSlot) => {
  const seen = new Map<string, PokopiaPairing>();
  for (const e of s.entries) for (const p of e.habitats) if (!seen.has(p.habitat)) seen.set(p.habitat, p);
  return [...seen.values()];
};
const onlyIn = (e: PokopiaPokemon) => {
  const only = e.habitats[0]?.only;
  return only && e.habitats.every((p) => p.only === only) ? only : undefined;
};
const slotNote = (s: PokopiaSlot, e = s.entries[0]) => e.note || (s.entries.every((e) => onlyIn(e) === onlyIn(s.entries[0])) && onlyIn(s.entries[0]) ? `Only in ${onlyIn(s.entries[0])}` : "");
const sprite = (e: PokopiaPokemon, cls = "sprite") =>
  `<img class="${cls}" src="${imageUrl(`/sprites/${e.sprite}`)}" alt="" width="96" height="96" loading="lazy">`;

function matches(s: PokopiaSlot) {
  const { hab, area, q } = ui.pk;
  if (hab && !pairings(s).some((p) => p.habitat === hab)) return false;
  if (area && !s.entries.some((e) => onlyIn(e) === area)) return false;
  const raw = (q || "").trim().replace(/^#/, "");
  if (!raw) return true;
  const digits = raw.replace(/^0+(?=\d)/, "");
  return /^\d+$/.test(digits) ? String(s.number).startsWith(digits) : s.entries.some((e) => norm(e.name).includes(norm(raw)) || norm(e.form || "").includes(norm(raw)));
}

function row(s: PokopiaSlot) {
  const dex: PokopiaDex = ui.pk.dex,
    on = pkHave(dex).has(s.number),
    { hab, area } = ui.pk,
    first = s.entries.find((e) => (!hab || e.habitats.some((p) => p.habitat === hab)) && (!area || onlyIn(e) === area)) ?? s.entries[0],
    habs = pairings(s).sort((a, b) => Number(b.habitat === hab) - Number(a.habitat === hab)),
    note = slotNote(s, first),
    where = habs.length ? `${esc(habitat(habs[0].habitat)?.name ?? "")}${habs.length > 1 ? ` <span class="more">+${habs.length - 1}</span>` : ""}` : "",
    sub = on ? "" : [note && esc(note), where].filter(Boolean).join(" · "),
    main = `<span class="mon" aria-hidden="true"><b>${sprite(first)}</b></span><span class="grow"><span class="name">${esc(first.name)}${(hab || area) && s.entries.length > 1 && first.form ? ` <small>${esc(first.form)}</small>` : ""}${R().pk!.best[dex].has(s.number) ? `<span class="bf" aria-label="Best Friend">★</span>` : ""}<span class="num">#${pad(s.number)}</span></span>${sub ? `<span class="sub">${sub}</span>` : ""}</span>`;
  return `<div class="pkrow q${on ? "" : " dim"}">${ui.pk.bulk ? `<button type="button" class="pkmain" data-pktoggle="${s.number}" data-k="b${s.number}" aria-pressed="${on}">${main}</button>` : `<div class="pkmain">${main}</div>`}<button type="button" class="ck" data-pktoggle="${s.number}" data-k="d${s.number}" aria-pressed="${on}" aria-label="${esc(first.name)}, Befriended">✓</button></div>`;
}

const fmtDay = (d: string) => new Date(`${d}T00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function pkGrid() {
  const keep = FILTERS.find((f) => f[0] === ui.pk.filter)![2],
    have = pkHave(ui.pk.dex),
    list = slots().filter((s) => (ui.pk.q?.trim() || keep(have.has(s.number))) && matches(s)),
    rows = (l: PokopiaSlot[]) => `<div class="pklist">${l.map(row).join("")}</div>`;
  let head = "";
  const h = ui.pk.hab && habitat(ui.pk.hab);
  if (h) head = `<div class="filthead"><span class="grow"><span class="k">Habitat No. ${habNumber(h)}</span><span class="hn">${esc(h.name)}</span></span></div>`;
  else if (ui.pk.area) head = `<div class="filthead"><span class="grow"><span class="k">Only in</span><span class="hn">${esc(ui.pk.area)}</span></span></div>`;
  if (!list.length) return head + `<div class="dexnone"><p class="muted">${ui.pk.q?.trim() ? "No matches" : "Nothing here"}</p></div>`;
  if (ui.pk.dex !== "event") return head + rows(list);
  const groups = new Map<string, PokopiaSlot[]>();
  for (const s of list) {
    const key = s.entries[0].event!.title;
    groups.set(key, [...(groups.get(key) || []), s]);
  }
  return head + [...groups].map(([title, l]) => {
    const e = l[0].entries[0].event!;
    return `<section class="dexsec"><div class="sec-h"><h2 class="lg">${esc(title)}<small>${fmtDay(e.start)} – ${fmtDay(e.end)}</small></h2></div>${rows(l)}</section>`;
  }).join("");
}

export function PokopiaDex() {
  const dex: PokopiaDex = ui.pk.dex,
    have = pkHave(dex),
    all = slots(),
    n = all.filter((s) => have.has(s.number)).length,
    h = ui.pk.hab && habitat(ui.pk.hab),
    q = (ui.pk.q || "").trim();
  return `<section class="pk" aria-labelledby="dex-h">
    <div class="where-k">Pokopia</div>
    <div class="dexhead"><h1 class="lg" id="dex-h">Pokédex</h1><div class="dexcount"><b>${n}</b> of ${all.length} registered</div></div>
    <div class="bar"><i style="width:${(n / all.length) * 100}%"></i></div>
    <div class="seg3 dexmode" role="group" aria-label="Pokédex">${TABS.map(([k, l]) => {
      const total = slots(k).length, got = slots(k).filter((s) => pkHave(k).has(s.number)).length;
      return `<button type="button" data-pkdex="${k}" data-k="pkdex-${k}" aria-pressed="${dex === k}">${l}<small>${got} / ${total}</small></button>`;
    }).join("")}</div>
    <div class="dextop">
      <div class="filters three" role="group" aria-label="Show">${FILTERS.map(([k, l, f]) =>
        `<button type="button" data-pkfilter="${k}" data-k="f-${k}" aria-pressed="${!q && ui.pk.filter === k}"><b>${all.filter((s) => f(have.has(s.number))).length}</b>${l}</button>`,
      ).join("")}</div>
      <div class="dextools pk3">
        <div class="search"><label><span class="sr">Search the Pokédex</span>${SEARCH_ICON}<input id="pkq" data-k="pkq" type="search" placeholder="Name or number" autocomplete="off" value="${esc(ui.pk.q || "")}"></label></div>
        <div class="toolrow">${dex === "event" ? "" : h
          ? `<button type="button" class="quietbtn chip" data-pkclear="1" data-k="pk-hab" aria-pressed="true" aria-label="${esc(h.name)}, clear"><span class="cut">${esc(h.name)}</span><span aria-hidden="true">✕</span></button>`
          : `<button type="button" class="quietbtn" data-pkhabs="1" data-k="pk-hab">Habitat</button>`}${dex !== "main" ? "" : ui.pk.area
          ? `<button type="button" class="quietbtn chip" data-pkclear="1" data-k="pk-area" aria-pressed="true" aria-label="${esc(ui.pk.area)}, clear"><span class="cut">${esc(ui.pk.area)}</span><span aria-hidden="true">✕</span></button>`
          : `<button type="button" class="quietbtn" data-pkareas="1" data-k="pk-area">Area</button>`}<button type="button" class="quietbtn many" data-pkbulk="1" data-k="bulk" aria-pressed="${ui.pk.bulk}">${ui.pk.bulk ? "Done marking" : "Mark many"}</button></div>
      </div>
    </div>
    <div id="dexgrid">${pkGrid()}</div>
  </section>`;
}

const minis = (list: [PokopiaPokemon, boolean][]) =>
  `<span class="minis">${list.map(([e, on]) => sprite(e, `mini${on ? "" : " off"}`)).join("")}</span>`;
const pickRow = (attr: string, name: string, list: [PokopiaPokemon, boolean][], k: string, extra = "") => {
  const got = list.filter(([, on]) => on).length;
  return `<button type="button" class="habrow" ${attr} data-k="${k}"${list.length ? "" : " disabled"}${extra}><span class="grow"><span class="hn">${esc(name)}</span>${minis(list)}</span><span class="hc">${list.length ? `<b>${got}</b> / ${list.length}` : "0"}</span></button>`;
};

export function fillPkHabitats() {
  const dex: PokopiaDex = ui.pk.dex,
    have = pkHave(dex),
    all = slots(dex),
    habs = PK!.habitats
      .map((h) => ({ h, list: all.flatMap((s) => {
        const entry = s.entries.find((e) => e.habitats.some((p) => p.habitat === h.id));
        return entry ? [[entry, have.has(s.number)] as [PokopiaPokemon, boolean]] : [];
      }) }))
      .filter((x) => x.list.length)
      .sort((a, b) => Number(a.list.every(([, on]) => on)) - Number(b.list.every(([, on]) => on)));
  $("#sheetbody").innerHTML = `<div class="dexsheet pksheet"><h2 class="lg" id="sheet-title">Habitat</h2><div class="search"><label><span class="sr">Search habitats</span>${SEARCH_ICON}<input type="search" id="pkhab-q" autocomplete="off"></label></div><div class="card habs">${habs
    .map(({ h, list }) => pickRow(`data-pkhab="${esc(h.id)}"`, h.name, list, `pkhab-${h.id}`, ` data-name="${esc(norm(h.name))}"`))
    .join("")}</div>${DONE}</div>`;
}

export function fillPkAreas() {
  const have = pkHave("main");
  $("#sheetbody").innerHTML = `<div class="dexsheet pksheet"><h2 class="lg" id="sheet-title">Area</h2><h3>Only here</h3><div class="card habs areas">${PK!.areas
    .map((a: PokopiaArea) => ({ a, list: slots("main").flatMap((s) => s.entries.filter((e) => onlyIn(e) === a).map((e) => [e, have.has(s.number)] as [PokopiaPokemon, boolean])) }))
    .filter((x) => x.list.length)
    .map(({ a, list }) => pickRow(`data-pkarea="${esc(a)}"`, a, list, `pkarea-${norm(a)}`))
    .join("")}</div>${DONE}</div>`;
}

export const filterPkHabitats = (q: string) =>
  document.querySelectorAll<HTMLElement>("#sheetbody [data-pkhab]").forEach((el) => (el.hidden = !el.dataset.name!.includes(norm(q))));

export function togglePokopia(n: number) {
  const dex: PokopiaDex = ui.pk.dex,
    have = pkHave(dex),
    had = have.has(n),
    name = slots(dex).find((s) => s.number === n)!.entries[0].name,
    set = (on: boolean) => (on ? have.add(n) : have.delete(n));
  set(!had);
  return { n, dex, had, msg: `${name}: ${had ? "Not yet" : "Befriended"}`, set };
}
