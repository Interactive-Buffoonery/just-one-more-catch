import { $, esc } from "../dom";
import { imageUrl } from "../image-url";
import { CHEV } from "../parts";
import { PK, R, ui } from "../game";
import type { PokopiaArea, PokopiaDex, PokopiaHabitat, PokopiaPairing, PokopiaPokemon, PokopiaSlot, PokopiaTime, PokopiaWeather } from "../data/pokopia";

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
const art = (h: PokopiaHabitat, cls: string) =>
  h.picture ? `<img class="habart ${cls}" src="${imageUrl(`/${h.picture}`)}" alt="" width="300" height="209" loading="lazy">` : cls === "th" ? `<span class="habart th"></span>` : "";
const DEXES: PokopiaDex[] = ["main", "basin", "event"];
const TIMES: PokopiaTime[] = ["Morning", "Day", "Evening", "Night"];
const WEATHER: PokopiaWeather[] = ["Sun", "Cloud", "Rain"];
const STATES = { lit: "Lit", powered: "Powered", sun: "Sun", rain: "Rain" };
const tag = (text: string, cls = "") => `<span class="tag${cls}">${esc(text)}</span>`;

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
  return `<div class="pkrow q${on ? "" : " dim"}">${ui.pk.bulk ? `<button type="button" class="pkmain" data-pktoggle="${s.number}" data-k="b${s.number}" aria-pressed="${on}">${main}</button>` : `<button type="button" class="pkmain" data-pkopen="${s.number}" data-k="o${s.number}">${main}</button>`}<button type="button" class="ck" data-pktoggle="${s.number}" data-k="d${s.number}" aria-pressed="${on}" aria-label="${esc(first.name)}, Befriended">✓</button></div>`;
}

const fmtDay = (d: string) => new Date(`${d}T00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function pkGrid() {
  const keep = FILTERS.find((f) => f[0] === ui.pk.filter)![2],
    have = pkHave(ui.pk.dex),
    list = slots().filter((s) => (ui.pk.q?.trim() || keep(have.has(s.number))) && matches(s)),
    rows = (l: PokopiaSlot[]) => `<div class="pklist">${l.map(row).join("")}</div>`;
  let head = "";
  const h = ui.pk.hab && habitat(ui.pk.hab);
  if (h) head = `<button type="button" class="filthead" data-pkhabitat="${esc(h.id)}" data-k="pk-filthead">${art(h, "th")}<span class="grow"><span class="k">Habitat No. ${habNumber(h)}</span><span class="hn">${esc(h.name)}</span></span>${CHEV}</button>`;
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
const pickRow = (attr: string, name: string, list: [PokopiaPokemon, boolean][], k: string, extra = "", pic = "") => {
  const got = list.filter(([, on]) => on).length;
  return `<button type="button" class="habrow" ${attr} data-k="${k}"${list.length ? "" : " disabled"}${extra}>${pic}<span class="grow"><span class="hn">${esc(name)}</span>${minis(list)}</span><span class="hc">${list.length ? `<b>${got}</b> / ${list.length}` : "0"}</span></button>`;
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
    .map(({ h, list }) => pickRow(`data-pkhab="${esc(h.id)}"`, h.name, list, `pkhab-${h.id}`, ` data-name="${esc(norm(h.name))}"`, art(h, "th")))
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

const habSpot = (p: PokopiaPairing, form: string) => {
  const h = habitat(p.habitat)!,
    tags = [form && tag(form, " plain"), p.rarity && tag(p.rarity), ...p.times.map((x) => tag(x, " time")), ...p.weather.map((x) => tag(x, " muted")), p.only && tag(`Only in ${p.only}`, " warn")];
  return `<button type="button" class="spot habspot" data-pkhabitat="${esc(h.id)}" data-k="pkh-${esc(h.id)}">${art(h, "th")}<span class="grow"><span class="pn">${esc(h.name)}</span><span class="tags">${tags.filter(Boolean).join("")}</span></span>${CHEV}</button>`;
};

export function fillPkMon(n: number) {
  const dex: PokopiaDex = ui.pk.dex,
    s = slots(dex).find((x) => x.number === n)!,
    first = s.entries[0],
    on = pkHave(dex).has(n),
    best = R().pk!.best[dex].has(n),
    multi = s.entries.length > 1,
    notes = s.entries.flatMap((e) => (e.note ? [e.note] : [])),
    habs = s.entries.flatMap((e) => e.habitats.map((p) => habSpot(p, multi ? e.form || e.name : "")));
  $("#sheetbody").innerHTML = `<div class="dexsheet pksheet">
    <div class="grab" aria-hidden="true"></div>
    <section class="next" style="--t1:var(--teal)">
      <div class="band">${sprite(first, "sprite hv-sprite")}<div class="k">#${pad(n)}</div><h2 class="lg" id="sheet-title">${esc(first.name)}</h2></div>
      <div class="hv-actions"><button type="button" class="app-primary grow" data-pktoggle="${n}" data-k="pkt${n}" aria-pressed="${on}">${on ? "✓ Befriended" : "Befriended"}</button><button type="button" class="quietbtn bfbtn" data-pkbest="${n}" data-k="pkb${n}" aria-pressed="${best}"><span class="bf" aria-hidden="true">★</span> Best Friend</button></div>
    </section>
    ${multi ? `<h3>Forms</h3><div class="card pkforms">${s.entries.map((e) => `<span class="pkform">${sprite(e)}<span>${esc(e.form || e.name)}</span></span>`).join("")}</div>` : ""}
    ${notes.length ? `<h3>Note</h3><div class="card">${notes.map((x) => `<p class="spot">${esc(x)}</p>`).join("")}</div>` : ""}
    ${habs.length ? `<h3>Habitats</h3><div class="card habcard">${habs.join("")}</div>` : ""}
    <button type="button" class="app-quiet done" data-close="1">Done</button>
  </div>`;
}

export function fillPkHabitat(id: string) {
  const h = habitat(id)!,
    mons = DEXES.flatMap((dex) => slots(dex).flatMap((s) => s.entries.filter((e) => h.pokemon.includes(e.id)).map((e) => ({ dex, s, e, p: e.habitats.find((x) => x.habitat === id)!, on: pkHave(dex).has(s.number) })))),
    slotsIn = (list: typeof mons) => new Set(list.map((m) => `${m.dex}${m.s.number}`)).size,
    got = slotsIn(mons.filter((m) => m.on)),
    areas = mons.every((m) => m.p.only) ? [...new Set(mons.map((m) => m.p.only!))] : ["Any area"],
    show = ui.pk.dex !== "event" && mons.some((m) => m.dex === ui.pk.dex) ? ui.pk.dex : mons.find((m) => m.dex !== "event")?.dex,
    cond = (label: string, list: string[], cls: string) => `<div class="spot condrow"><span class="ck">${label}</span><span class="tags">${list.map((x) => tag(x, cls)).join("")}</span></div>`;
  $("#sheetbody").innerHTML = `<div class="dexsheet pksheet">
    <div class="grab" aria-hidden="true"></div>
    ${art(h, "hero")}
    <div class="habhead"><div><div class="k">Habitat No. ${habNumber(h)}</div><h2 class="lg" id="sheet-title" tabindex="-1">${esc(h.name)}</h2></div><span class="hc"><b>${got}</b> / ${slotsIn(mons)}</span></div>
    <h3>Build</h3><div class="card ings">${h.recipe.map((r) => `<div class="ingrow"><span class="grow">${esc(r.item)}${r.state ? ` ${tag(STATES[r.state], " time")}` : ""}</span><b>×${r.quantity}</b></div>`).join("")}</div>
    <h3>Pokémon</h3><div class="card habmons">${mons.map(({ s, e, p, on }) => `<div class="pkrow${on ? "" : " dim"}"><span class="mon" aria-hidden="true"><b>${sprite(e)}</b></span><span class="grow"><span class="name">${esc(e.name)}${e.form ? ` <small>${esc(e.form)}</small>` : ""}<span class="num">#${pad(s.number)}</span></span>${p.rarity || p.only ? `<span class="sub">${[p.rarity, p.only && `Only in ${p.only}`].filter(Boolean).map((x) => esc(x as string)).join(" · ")}</span>` : ""}</span>${on ? `<span class="got" role="img" aria-label="Befriended">✓</span>` : ""}</div>`).join("")}</div>
    <h3>Appears</h3><div class="card">${cond("Time", TIMES.filter((x) => mons.some((m) => m.p.times.includes(x))), " time")}${cond("Weather", WEATHER.filter((x) => mons.some((m) => m.p.weather.includes(x))), " muted")}${cond("Area", areas, " plain")}</div>
    <div class="hv-actions habacts">${show ? `<button type="button" class="app-primary grow" data-pkhab="${esc(id)}" data-pkd="${show}" data-k="pkshow">Show in Dex</button>` : ""}<button type="button" class="app-quiet${show ? "" : " grow"}" data-close="1">Done</button></div>
  </div>`;
}
