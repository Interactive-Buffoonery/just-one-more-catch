import { action, internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { ConvexError, v } from "convex/values";
import { MAX_RUN_BYTES, MAX_RUNS, runBytes } from "../shared/limits";
import { summarize } from "../shared/summary";
import { VERSION_IDS } from "../shared/versions";
import { isAvatar } from "../shared/avatars";
import { importCaughtState, validateImportId, validateImportStart, validateSaveLink, mergeSaveLink, mergeCaughtState, sameSaveLink, unmergeCaughtState, DIFFERENT_SAVE, RUN_MOVED, POKOPIA_SAVE_UNSUPPORTED } from "../shared/save-import";
import { saveLink } from "./schema";

import { sendContact } from "./contactSpam";
import { verifiedVisitor } from "./verification";
import { accountOf, identityOf, rememberIdentity } from "./auth";
import { preserveJournal, validateJournal } from "../shared/journal";
// Each run can carry up to MAX_RUN_BYTES, so batches stay well under the 16 MiB per-call read limit
const BATCH = 16;
const linkValidator = v.optional(saveLink);

async function owner(ctx: QueryCtx, expectedUserId?: string) {
  const me = await identityOf(ctx);
  if (!me) throw new Error("Sign in first");
  if (expectedUserId !== undefined && me.subject !== expectedUserId) throw new Error("Account changed");
  if ((await accountOf(ctx, me.tokenIdentifier))?.deleting) throw new Error("Account is being deleted");
  return me.tokenIdentifier;
}

const ownedBy = (ctx: QueryCtx, who: string) =>
  ctx.db
    .query("runs")
    .withIndex("by_owner", (q) => q.eq("owner", who))
    .take(MAX_RUNS);

const existingImport = (ctx: QueryCtx, who: string, importId: string) =>
  ctx.db
    .query("runs")
    .withIndex("by_owner_importId", (q) => q.eq("owner", who).eq("importId", importId))
    .unique();

const stateOf = (ctx: QueryCtx, run: Id<"runs">) =>
  ctx.db
    .query("states")
    .withIndex("by_run", (q) => q.eq("run", run))
    .unique();

async function putState(ctx: MutationCtx, run: Doc<"runs">, state: string, fields: { updatedAt?: number } = {}) {
  await rememberIdentity(ctx);
  const old = await stateOf(ctx, run._id);
  state = preserveJournal(state, old?.state ?? "{}");
  validateJournal(JSON.parse(state));
  if (runBytes(state) > MAX_RUN_BYTES) throw new Error("Playthrough is too large");
  if (old) await ctx.db.patch(old._id, { state });
  else await ctx.db.insert("states", { run: run._id, state });
  await ctx.db.patch(run._id, { ...fields, summary: summarize(state) });
}

async function dropRun(ctx: MutationCtx, run: Id<"runs">) {
  const share = await ctx.db.query("shares").withIndex("by_runId", q => q.eq("runId", run)).unique();
  if (share) await ctx.db.delete(share._id);
  const s = await stateOf(ctx, run);
  if (s) await ctx.db.delete(s._id);
  await ctx.db.delete(run);
}

export async function mine(ctx: QueryCtx, id: string, expectedUserId?: string, missing = new Error("Not your playthrough")) {
  const who = await owner(ctx, expectedUserId);
  const runId = ctx.db.normalizeId("runs", id);
  const run = runId && (await ctx.db.get(runId));
  if (!run || run.owner !== who) throw missing;
  return run;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const me = await identityOf(ctx);
    if (!me) return [];
    return (await ownedBy(ctx, me.tokenIdentifier)).map((r) => ({
      id: r._id as string,
      ...(r.importId?.startsWith("guest:") ? { guestId: r.importId.slice("guest:".length) } : {}),
      version: r.version,
      summary: r.summary,
      createdAt: new Date(r.startedAt ?? r._creationTime).toISOString(),
      updatedAt: new Date(r.updatedAt ?? r._creationTime).toISOString(),
    }));
  },
});

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const run = await mine(ctx, id);
    return (await stateOf(ctx, run._id))?.state ?? "{}";
  },
});

export const create = mutation({
  args: { version: v.string(), expectedUserId: v.optional(v.string()), link: linkValidator, guestId: v.optional(v.string()) },
  handler: async (ctx, { version, expectedUserId, link, guestId }) => {
    if (link) validateSaveLink(link);
    const who = await owner(ctx, expectedUserId);
    await rememberIdentity(ctx);
    if (!(VERSION_IDS as readonly string[]).includes(version)) throw new Error("Unknown game");
    let importId: string | undefined;
    if (guestId !== undefined) {
      if (!/^local-[a-zA-Z0-9_-]{1,100}$/.test(guestId)) throw new Error("Invalid guest playthrough");
      importId = "guest:" + guestId;
      const existing = await existingImport(ctx, who, importId);
      if (existing) {
        if (existing.version !== version) throw new ConvexError("SAVE_CONFLICT");
        if (!sameSaveLink(existing.saveLink, link)) {
          if (existing.startedAt !== undefined || await stateOf(ctx, existing._id))
            throw new ConvexError("SAVE_CONFLICT");
          let merged;
          try { merged = mergeSaveLink(existing.saveLink, link); }
          catch { throw new ConvexError("SAVE_CONFLICT"); }
          if (!sameSaveLink(merged, link)) throw new ConvexError("SAVE_CONFLICT");
          await ctx.db.patch(existing._id, { saveLink: merged });
        }
        return existing._id as string;
      }
    }
    if ((await ownedBy(ctx, who)).length >= MAX_RUNS) throw new Error("Too many playthroughs");
    return (await ctx.db.insert("runs", { owner: who, version, importId, saveLink: link, summary: summarize("{}") })) as string;
  },
});

export const importCaught = mutation({
  args: { version: v.string(), caught: v.array(v.number()), importId: v.string(), link: linkValidator, startedAt: v.optional(v.number()) },
  returns: v.string(),
  handler: async (ctx, { version, caught, importId, startedAt, link }) => {
    const who = await owner(ctx);
    if (link) validateSaveLink(link);
    await rememberIdentity(ctx);
    validateImportId(importId);
    validateImportStart(startedAt);
    const state = importCaughtState(version, caught);
    const existing = await existingImport(ctx, who, importId);
    if (existing) {
      if (!sameSaveLink(existing.saveLink, link) || existing.version !== version || (await stateOf(ctx, existing._id))?.state !== state || existing.startedAt !== startedAt)
        throw new Error("Import ID already used for another playthrough");
      return existing._id as string;
    }
    if ((await ownedBy(ctx, who)).length >= MAX_RUNS) throw new Error("Too many playthroughs");
    const id = await ctx.db.insert("runs", { owner: who, version, importId, startedAt, saveLink: link, summary: summarize(state) });
    await ctx.db.insert("states", { run: id, state });
    return id as string;
  },
});

export const save = mutation({
  args: { id: v.string(), state: v.string(), expectedUserId: v.optional(v.string()), expectedState: v.optional(v.string()) },
  handler: async (ctx, { id, state, expectedUserId, expectedState }) => {
    if (runBytes(state) > MAX_RUN_BYTES) throw new Error("Playthrough is too large");
    JSON.parse(state);
    const run = await mine(ctx, id, expectedUserId);
    if (expectedState !== undefined) {
      const current = (await stateOf(ctx, run._id))?.state ?? "{}";
      if (preserveJournal(state, current) === current) return;
      if (expectedState !== current) throw new ConvexError("SAVE_CONFLICT");
    }
    await putState(ctx, run, state, { updatedAt: Date.now() });
  },
});

export const setStart = mutation({
  args: { id: v.string(), startedAt: v.number(), expectedUserId: v.optional(v.string()) },
  handler: async (ctx, { id, startedAt, expectedUserId }) => {
    if (!Number.isFinite(startedAt) || startedAt > Date.now() + 864e5) throw new Error("Pick a past date");
    const run = await mine(ctx, id, expectedUserId);
    await ctx.db.patch(run._id, { startedAt });
  },
});

export const remove = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const run = await mine(ctx, id);
    await dropRun(ctx, run._id);
  },
});

const profileOf = (ctx: QueryCtx, who: string) =>
  ctx.db
    .query("profiles")
    .withIndex("by_owner", (q) => q.eq("owner", who))
    .take(2);

export const avatar = query({
  args: {},
  handler: async (ctx) => {
    const me = await identityOf(ctx);
    return (me && (await profileOf(ctx, me.tokenIdentifier))[0]?.avatar) ?? null;
  },
});

export const setAvatar = mutation({
  args: { avatar: v.number() },
  handler: async (ctx, { avatar }) => {
    if (!isAvatar(avatar)) throw new Error("Unknown avatar");
    const who = await owner(ctx);
    const [first, ...extras] = await profileOf(ctx, who);
    if (first) await ctx.db.patch(first._id, { avatar });
    else await ctx.db.insert("profiles", { owner: who, avatar });
    for (const p of extras) await ctx.db.delete(p._id);
  },
});

export const theme = query({
  args: {},
  handler: async (ctx) => {
    const me = await identityOf(ctx);
    const p = me && (await profileOf(ctx, me.tokenIdentifier))[0];
    return p?.look && p.mode ? { look: p.look, mode: p.mode } : null;
  },
});

export const setTheme = mutation({
  args: { look: v.string(), mode: v.union(v.literal("auto"), v.literal("light"), v.literal("dark")) },
  handler: async (ctx, { look, mode }) => {
    if (!/^[a-z-]{1,32}$/.test(look)) throw new Error("Unknown look");
    const who = await owner(ctx);
    const [first] = await profileOf(ctx, who);
    if (first) await ctx.db.patch(first._id, { look, mode });
    else await ctx.db.insert("profiles", { owner: who, look, mode });
  },
});

async function purgeRuns(ctx: MutationCtx, who: string) {
  const runs = await ctx.db
    .query("runs")
    .withIndex("by_owner", (q) => q.eq("owner", who))
    .take(BATCH);
  for (const r of runs) await dropRun(ctx, r._id);
  return runs.length === BATCH;
}

export const prepareAccountDeletion = mutation({
  args: { expectedUserId: v.string() },
  returns: v.null(),
  handler: async (ctx, { expectedUserId }) => {
    await owner(ctx, expectedUserId);
    await rememberIdentity(ctx);
    return null;
  },
});

export const deleteAccount = mutation({
  args: { expectedUserId: v.optional(v.string()) },
  handler: async (ctx, { expectedUserId }) => {
    const me = await identityOf(ctx);
    if (!me) throw new Error("Sign in first");
    if (expectedUserId !== undefined && me.subject !== expectedUserId) throw new Error("Account changed");
    const who = me.tokenIdentifier;
    if ((await accountOf(ctx, who))?.deleting) return;
    await rememberIdentity(ctx);
    await markDeleting(ctx, who);
    await cleanupAccount(ctx, who);
  },
});

export async function markDeleting(ctx: MutationCtx, who: string) {
  const account = await accountOf(ctx, who);
  if (!account) throw new Error("Account mapping missing");
  if (account.deleting) return false;
  await ctx.db.patch(account._id, { deleting: true });
  return true;
}

async function cleanupAccount(ctx: MutationCtx, who: string) {
  const moreRuns = await purgeRuns(ctx, who);
  const moreEvents = await purgeEventsFor(ctx, who);
  for (const p of await profileOf(ctx, who)) await ctx.db.delete(p._id);
  const devices = await ctx.db
    .query("deviceLabels")
    .withIndex("by_owner", (q) => q.eq("owner", who))
    .take(100);
  for (const d of devices) await ctx.db.delete(d._id);
  const sent = await ctx.db
    .query("messages")
    .withIndex("by_sender", (q) => q.eq("sender", who))
    .take(BATCH);
  for (const m of sent) await ctx.db.delete(m._id);
  if (moreRuns || moreEvents || sent.length === BATCH || devices.length === 100)
    await ctx.scheduler.runAfter(0, internal.runs.cleanup, { owner: who });
  else {
    const account = await accountOf(ctx, who);
    if (account) await ctx.db.delete(account._id);
  }
}

export const cleanup = internalMutation({
  args: { owner: v.string() },
  returns: v.null(),
  handler: async (ctx, { owner }) => { await cleanupAccount(ctx, owner); return null; },
});

const contactArgs = { email: v.string(), message: v.string(), website: v.optional(v.string()) };
const contactResult = v.object({ ok: v.boolean(), retryAfterSeconds: v.optional(v.number()) });
export const contact = action({
  args: { ...contactArgs, token: v.optional(v.string()) },
  returns: contactResult,
  handler: async (ctx, { token, ...input }): Promise<{ ok: boolean; retryAfterSeconds?: number }> => {
    if (input.website) return { ok: true };
    const visitor = await verifiedVisitor(ctx, token, "contact");
    return ctx.runMutation(internal.runs.acceptContact, { ...input, visitor });
  },
});
export const acceptContact = internalMutation({
  args: { ...contactArgs, visitor: v.optional(v.string()) },
  returns: contactResult,
  handler: sendContact,
});

async function purgeEventsFor(ctx: MutationCtx, who: string) {
  const rows = await ctx.db.query("events").withIndex("by_owner", (q) => q.eq("owner", who)).take(BATCH);
  for (const row of rows) await ctx.db.delete(row._id);
  return rows.length === BATCH;
}

export const saveLinks = query({
  args: { version: v.string() },
  returns: v.array(saveLink.extend({ id: v.string() })),
  handler: async (ctx, { version }) => {
    const me = await identityOf(ctx);
    if (!me) return [];
    return (await ownedBy(ctx, me.tokenIdentifier)).filter((r) => r.version === version && r.saveLink)
      .map((r) => ({ id: r._id as string, ...r.saveLink! }));
  },
});

export const refreshCaught = mutation({
  args: { id: v.string(), caught: v.array(v.number()), link: linkValidator, startedAt: v.optional(v.number()) },
  returns: v.object({ added: v.array(v.number()) }),
  handler: async (ctx, { id, caught, link, startedAt }) => {
    const run = await mine(ctx, id, undefined, new ConvexError(RUN_MOVED));
    validateImportStart(startedAt);
    let merged;
    try { merged = mergeSaveLink(run.saveLink, link); }
    catch (error) { throw (error as Error).message === DIFFERENT_SAVE ? new ConvexError(DIFFERENT_SAVE) : error; }
    const result = mergeCaughtState((await stateOf(ctx, run._id))?.state ?? "{}", run.version, caught);
    if (result.added.length) await putState(ctx, run, result.state, { updatedAt: Date.now() });
    if (!sameSaveLink(merged, run.saveLink) || (startedAt !== undefined && startedAt !== run.startedAt))
      await ctx.db.patch(run._id, { saveLink: merged, ...(startedAt !== undefined ? { startedAt } : {}) });
    return { added: result.added };
  },
});

export const undoRefresh = mutation({
  args: { id: v.string(), added: v.array(v.number()), startedAt: v.optional(v.number()), link: linkValidator, expectedUserId: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { id, added, startedAt, link, expectedUserId }) => {
    const run = await mine(ctx, id, expectedUserId);
    if (run.version === "pokopia") throw new ConvexError(POKOPIA_SAVE_UNSUPPORTED);
    validateImportStart(startedAt);
    if (link) validateSaveLink(link);
    const state = unmergeCaughtState((await stateOf(ctx, run._id))?.state ?? "{}", added);
    await putState(ctx, run, state, { updatedAt: Date.now() });
    await ctx.db.patch(run._id, { saveLink: link, ...(startedAt !== undefined ? { startedAt } : {}) });
    return null;
  },
});
