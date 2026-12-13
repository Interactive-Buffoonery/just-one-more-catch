import { beforeEach, expect, test } from "vitest";
import { byN, eventDone, openRun, R, rowStatus } from "../client/game";
import { spots } from "../client/parts";
import emerald from "../client/data/emerald";

const open = (events: string[] = [], badges = ["Balance", "Mind", "Heat"]) =>
  openRun({ id: "emerald", version: "emerald", createdAt: "2026-01-01", summary: { badges, caught: 0, party: [] } },
    emerald, JSON.stringify({ badges, events, kit: ["surf", "dive", "strength"] }));
const row = (n: number, place: string, method?: string) =>
  byN[n].rows.find(r => r.place === place && (!method || r.m === method))!;

beforeEach(() => open());

test("Safari entry requires the case even with a bike and the League cleared", () => {
  open(["scope"], ["Balance", "Elite Four"]);
  R().kit.add("acro-bike");
  R().kit.add("mach-bike");
  const safari = Object.values(byN).flatMap(p => p.rows.filter(r => r.place.startsWith("Safari Zone") && r.m === "walk"));
  expect(new Set(safari.map(r => r.place)).size).toBe(6);
  expect(new Set(safari.map(r => rowStatus(r).need))).toEqual(new Set(["pokeblock-case"]));
  R().events.add("pokeblock-case");
  expect(safari.every(r => rowStatus(r).s === "now")).toBe(true);
});

test("New Mauville only has wild Electrode and Steven’s cave opens after the League", () => {
  expect(byN[101].rows.filter(r => r.place === "New Mauville").map(r => r.m)).toEqual(["walk"]);
  expect(row(101, "Team Aqua Hideout", "static").lo).toBe(30);
  expect(row(42, "Meteor Falls Steven’s cave").c).toBe(65);
  expect(rowStatus(row(338, "Meteor Falls Steven’s cave")).need).toBe("Elite Four");
});

test("Steven reveals the bridge Kecleon before giving you the Scope", () => {
  open(["weather-institute"]);
  const first = row(352, "Route 120", "steven-scope");
  const scopeMethods = () => spots()["Route 120"].once.filter(({ p }) => p.n === 352).map(({ r }) => r.m);
  expect(scopeMethods()).toEqual(["steven-scope"]);
  expect(rowStatus(first).s).toBe("now");
  expect(rowStatus(row(352, "Route 120", "devon-scope")).need).toBe("scope");
  R().events.add("scope");
  expect(rowStatus(first).s).toBe("special");
  expect(scopeMethods()).toEqual(["devon-scope"]);
});

test("outbreaks require the League and an active TV report", () => {
  const outbreaks = Object.values(byN).flatMap(p => p.rows.filter(r => r.cond.includes("tv-outbreak")));
  expect(outbreaks).toHaveLength(5);
  R().kit.add("rock-smash");
  R().badges.add("Dynamo");
  expect(rowStatus(outbreaks.find(r => r.place === "Route 114")!).need).toBe("Elite Four");
  open(["weather-institute", "museum", "briney", "stern"], ["Balance", "Dynamo", "Elite Four"]);
  R().kit.add("rock-smash");
  expect(outbreaks.every(r => rowStatus(r).s === "special")).toBe(true);
});

test("Magma Hideout encounters start before the boulders", () => {
  open(["scope", "magma-emblem"]);
  R().kit.delete("strength");
  expect(rowStatus(row(74, "Magma Hideout")).s).toBe("now");
});

test("Shoal Cave’s ice room requires low tide and Strength", () => {
  open(["aqua-hideout"]);
  const ice = row(361, "Shoal Cave B3F");
  R().clock = { mode: "manual", at: Date.now(), min: 9 * 60 };
  expect(rowStatus(ice).s).toBe("wrongtime");
  R().clock.min = 15 * 60;
  expect(rowStatus(ice).s).toBe("now");
  R().kit.delete("strength");
  expect(rowStatus(ice).need).toBe("strength");
});

test("the crisis pauses Sootopolis encounters until Rayquaza intervenes", () => {
  const water = row(129, "Sootopolis City", "old-rod");
  R().kit.add("old-rod");
  expect(rowStatus(water).s).toBe("now");
  R().events.add("seafloor");
  expect(rowStatus(water).need).toBe("rayquaza");
  R().events.add("rayquaza");
  expect(rowStatus(water).s).toBe("now");
});

test("Birch’s Johto reward is independent of the Hoenn starter", () => {
  open(["johto-starter", "pick:johto-starter:155"], ["Elite Four"]);
  R().caught.add(258);
  expect(rowStatus(row(155, "Littleroot Town")).kind).toBe("starter");
  expect(rowStatus(row(152, "Littleroot Town")).kind).toBe("trade");
});

test("conflicting saved choices keep the last answer and the tower stays closed", () => {
  open(["tv-red", "tv-blue", "goggles", "root-fossil", "claw-fossil"]);
  expect(eventDone("tv-red")).toBe(false);
  expect(eventDone("tv-blue")).toBe(true);
  expect(eventDone("root-fossil")).toBe(false);
  expect(rowStatus(row(27, "Mirage Tower")).s).toBe("special");
  open(["root-fossil", "claw-fossil"], ["Elite Four"]);
  expect(eventDone("root-fossil") && eventDone("claw-fossil")).toBe(true);
});
