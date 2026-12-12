import { expect, test } from "vitest";
import { api } from "./_generated/api";
import { setup } from "./setup.testing";

test("deletion preparation records legacy identity and preserves progress", async () => {
  const t = setup();
  const identity = { subject: "clerk-A", tokenIdentifier: "https://issuer.example|canonical-A", sid: "sess_A" };
  const state = JSON.stringify({ caught: [1, 4] });
  const runId = await t.run(async ctx => {
    const id = await ctx.db.insert("runs", { owner: identity.tokenIdentifier, version: "red", summary: { badges: [], caught: 2, party: [] } });
    await ctx.db.insert("states", { run: id, state });
    return id;
  });
  const account = t.withIdentity(identity);
  await account.mutation(api.runs.prepareAccountDeletion, { expectedUserId: identity.subject });
  expect(await account.query(api.runs.get, { id: runId })).toBe(state);
  expect(await t.run(ctx => ctx.db.query("accounts").first())).toMatchObject({ owner: identity.tokenIdentifier, subject: identity.subject });
  expect((await t.run(ctx => ctx.db.query("accounts").first()))?.deleting).toBeUndefined();
});
