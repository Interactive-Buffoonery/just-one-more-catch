/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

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
