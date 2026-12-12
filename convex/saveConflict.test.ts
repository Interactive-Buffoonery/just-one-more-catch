/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { transferBase } from "../client/pending-save";

const modules = import.meta.glob("./**/*.ts");

it("rejects a stale save while allowing a retry of the saved state", async () => {
  const account = convexTest(schema, modules).withIdentity({ sid: "sess_a", subject: "a" });
  const id = await account.mutation(api.runs.create, { version: "red" });
  const state = '{"caught":[4]}';
  const save = { id, state, expectedState: "{}" };
  await account.mutation(api.runs.save, save);
  await account.mutation(api.runs.save, save);
  await expect(account.mutation(api.runs.save, {
    id, state: '{"caught":[7]}', expectedState: "{}",
  })).rejects.toMatchObject({ data: "SAVE_CONFLICT" });
  expect(await account.query(api.runs.get, { id })).toBe(state);
});

it("resumes a guest transfer after a lost response without duplicating or resetting progress", async () => {
  const t = convexTest(schema, modules);
  const a = t.withIdentity({ sid: "sess_a", subject: "a" });
  const b = t.withIdentity({ sid: "sess_b", subject: "b" });
  const args = { version: "red", guestId: "local-a", expectedUserId: "a" };
  const id = await a.mutation(api.runs.create, args);
  await a.mutation(api.runs.save, { id, state: '{"caught":[4]}' });
  expect(await a.mutation(api.runs.create, args)).toBe(id);
  expect(await a.query(api.runs.get, { id })).toBe('{"caught":[4]}');
  expect(await b.mutation(api.runs.create, { ...args, expectedUserId: "b" })).not.toBe(id);
});

it("resumes guest edits only when the last transfer explains the cloud state", async () => {
  const account = convexTest(schema, modules).withIdentity({ sid: "sess_a", subject: "a" });
  const id = await account.mutation(api.runs.create, { version: "red", guestId: "local-red" });
  const attempt = { base: '{"caught":[1]}', sent: '{"caught":[1,4]}' };
  const read = () => account.query(api.runs.get, { id });
  await account.mutation(api.runs.save, { id, state: attempt.base });
  expect(transferBase(attempt, await read())).toBe(attempt.base);
  await account.mutation(api.runs.save, { id, state: attempt.sent, expectedState: attempt.base });
  const edited = '{"caught":[1,4,7]}';
  await account.mutation(api.runs.save, { id, state: edited, expectedState: transferBase(attempt, await read()) });
  expect(await read()).toBe(edited);
  expect(() => transferBase(attempt, edited)).toThrow("SAVE_CONFLICT");
});

it("reuses an empty guest transfer after a save refresh but protects cloud edits", async () => {
  const account = convexTest(schema, modules).withIdentity({ sid: "sess_a", subject: "a" });
  const args = { version: "red", guestId: "local-refresh" };
  const id = await account.mutation(api.runs.create, args);
  const link = { salt: "a".repeat(32), fingerprint: "b".repeat(64), playSeconds: 30 };
  expect(await account.mutation(api.runs.create, { ...args, link })).toBe(id);
  const newer = { ...link, playSeconds: 60 };
  expect(await account.mutation(api.runs.create, { ...args, link: newer })).toBe(id);
  expect(await account.query(api.runs.list, {})).toMatchObject([{ id, guestId: args.guestId }]);
  await account.mutation(api.runs.save, { id, state: '{"caught":[4]}' });
  await expect(account.mutation(api.runs.create, { ...args, link: { ...link, playSeconds: 90 } }))
    .rejects.toMatchObject({ data: "SAVE_CONFLICT" });
  expect(await account.query(api.runs.saveLinks, { version: "red" })).toEqual([{ id, ...newer }]);
});
