import { withTimeout } from "./async";
import { replayPending, transferBase } from "./pending-save";
import { bridge, store } from "./game";
import { Bridge, RunRow } from "./types";
import { isAvatar } from "../shared/avatars";
import { preserveJournal } from "../shared/journal";
import { MAX_RUNS } from "../shared/limits";
import { summarize } from "../shared/summary";
import { randomId, importCaughtState, validateImportId, validateImportStart, validateSaveLink, mergeSaveLink, mergeCaughtState, sameSaveLink, unmergeCaughtState, validLink, RUN_MOVED, type SaveLink } from "../shared/save-import";

/* ---- Guest runs live in this browser until sign-in ---- */
type GuestRow = Omit<RunRow, "summary"> & { state: string; saveLink?: SaveLink; movedTo?: string; moveOwner?: string; moveAttempt?: { base: string; sent: string }; importStartedAt?: number };
const GUEST = "jomc.guest";
const readGuestRows = (): GuestRow[] => {
  try {
    const rows = JSON.parse(store.get(GUEST, true) ?? "[]");
    if (!Array.isArray(rows)) throw new Error("Invalid guest playthroughs");
    return rows;
  } catch {
    throw new Error("STORAGE_FULL");
  }
};
export const guestRows = (): GuestRow[] => {
  try {
    return readGuestRows();
  } catch {
    return [];
  }
};
const setGuestRows = (rows: GuestRow[], preserveError = false) => {
  try {
    store.set(GUEST, JSON.stringify(rows), true);
  } catch (error) {
    if (preserveError) throw error;
    throw new Error("STORAGE_FULL");
  }
};
const withGuestLock = <T>(name: string, change: () => T | Promise<T>): Promise<T> =>
  typeof document !== "undefined" && window.navigator?.locks
    ? window.navigator.locks.request(name, change)
    : Promise.resolve().then(change);
const changeGuestRows = <T>(change: () => T | Promise<T>) => withGuestLock(GUEST, change);
const AVATAR = "jomc.avatar";
const guestAvatar = () => {
  const n = Number(store.get(AVATAR));
  return isAvatar(n) ? n : null;
};

export function withGuest(b: Bridge, refresh: () => void): Bridge {
  if (b.auth.isLoading || b.auth.isAuthenticated) return b;
  return {
    ...b,
    get avatar() {
      return guestAvatar();
    },
    async setAvatar(n) {
      try {
        localStorage.setItem(AVATAR, String(n));
      } catch {
        throw new Error("STORAGE_FULL");
      }
    },
    get runs() {
      return guestRows().map((g) => ({ ...g, summary: summarize(g.state) }));
    },
    async getState(id) {
      const row = readGuestRows().find(g => g.id === id);
      if (!row) throw new Error(RUN_MOVED);
      return row.state;
    },
    async createRun(version, _expectedUserId, link) {
      if (link) validateSaveLink(link);
      const id = await changeGuestRows(() => {
        const rows = readGuestRows();
        if (rows.length >= MAX_RUNS) throw new Error("Too many playthroughs");
        const id = "local-" + randomId();
        setGuestRows([
          ...rows,
          { id, version, saveLink: link, state: "{}", createdAt: new Date().toISOString() },
        ]);
        return id;
      });
      b.track("guest_run_created", version);
      refresh();
      return id;
    },
    async importRun(version, caught, importId, startedAt, link) {
      if (link) validateSaveLink(link);
      validateImportId(importId);
      validateImportStart(startedAt);
      const state = importCaughtState(version, caught);
      let created = false;
      const id = await changeGuestRows(() => {
        const rows = readGuestRows();
        const id = "local-import-" + importId;
        const existing = rows.find((row) => row.id === id);
        if (existing) {
          if (!sameSaveLink(existing.saveLink, link) || existing.version !== version || existing.state !== state ||
              existing.importStartedAt !== startedAt)
            throw new Error("Import ID already used for another playthrough");
          return id;
        }
        if (rows.length >= MAX_RUNS) throw new Error("Too many playthroughs");
        setGuestRows([
          ...rows,
          { id, version, state, saveLink: link, importStartedAt: startedAt, createdAt: new Date(startedAt ?? Date.now()).toISOString() },
        ], true);
        created = true;
        return id;
      });
      if (created) {
        b.track("guest_run_created", version);
        refresh();
      }
      return id;
    },
    async saveLinks(version) {
      return guestRows().filter((r) => r.version === version && validLink(r.saveLink) && !r.movedTo)
        .map((r) => ({ id: r.id, ...r.saveLink! }));
    },
    async refreshRun(id, caught, link, startedAt) {
      const result = await changeGuestRows(() => {
        const rows = readGuestRows();
        const row = rows.find((r) => r.id === id);
        if (!row || row.movedTo) throw new Error(RUN_MOVED);
        validateImportStart(startedAt);
        const saveLink = mergeSaveLink(validLink(row.saveLink), link);
        const result = mergeCaughtState(row.state, row.version, caught);
        setGuestRows(rows.map((r) => r.id === id ? {
          ...r, saveLink, ...(result.added.length ? { state: result.state, updatedAt: new Date().toISOString() } : {}),
          ...(startedAt !== undefined ? { createdAt: new Date(startedAt).toISOString() } : {}),
        } : r), true);
        return { added: result.added };
      });
      refresh();
      return result;
    },
    async undoRefresh(id, added, startedAt, link) {
      await changeGuestRows(() => {
        const rows = readGuestRows();
        const row = rows.find((r) => r.id === id);
        if (!row || row.movedTo) throw new Error(RUN_MOVED);
        validateImportStart(startedAt);
        if (link) validateSaveLink(link);
        const state = unmergeCaughtState(row.state, added);
        setGuestRows(rows.map((r) => r.id === id ? {
          ...r, state, saveLink: link, updatedAt: new Date().toISOString(),
          ...(startedAt !== undefined ? { createdAt: new Date(startedAt).toISOString() } : {}),
        } : r), true);
      });
      refresh();
    },
    async saveRun(id, state, _expectedUserId, expectedState) {
      await changeGuestRows(() => {
        const rows = readGuestRows();
        const row = rows.find((r) => r.id === id);
        if (!row) throw new Error("SAVE_CONFLICT");
        if (expectedState !== undefined && row.state !== expectedState && row.state !== state)
          throw new Error("SAVE_CONFLICT");
        const updatedAt = new Date().toISOString();
        setGuestRows(rows.map((r) => r.id === id ? { ...r, state: preserveJournal(state, r.state), updatedAt } : r));
      });
    },
    async setStart(id, startedAt) {
      const createdAt = new Date(startedAt).toISOString();
      await changeGuestRows(() => {
        const rows = readGuestRows();
        if (!rows.some((r) => r.id === id && !r.movedTo)) throw new Error(RUN_MOVED);
        setGuestRows(rows.map((r) => r.id === id ? { ...r, createdAt, updatedAt: r.updatedAt || r.createdAt } : r));
      });
      refresh();
    },
    async deleteRun(id) {
      await changeGuestRows(() => setGuestRows(readGuestRows().filter((r) => r.id !== id)));
      refresh();
    },
  };
}
let movingAvatar = false;
export function moveGuestAvatar(raw: Bridge) {
  const n = guestAvatar();
  if (movingAvatar || n === null || raw.avatar === undefined) return;
  if (raw.avatar !== null) return store.del(AVATAR);
  movingAvatar = true;
  raw
    .setAvatar(n)
    .then(
      () => store.del(AVATAR),
      () => {},
    )
    .finally(() => (movingAvatar = false));
}
// ponytail: runs one at a time; retries on the next update after a failure
export let moving = false;
let lastLeft = 0;
const plural = (n: number) => `${n} playthrough${n === 1 ? "" : "s"}`;
export async function moveGuestRuns(
  raw: Bridge,
  flash: (msg: string) => void,
  moved1: (guestId: string, id: string) => void,
) {
  const target = raw.auth.userId;
  if (moving || !target || !guestRows().length) return;
  const current = () => bridge.auth.isAuthenticated && bridge.auth.userId === target;
  moving = true;
  let moved = 0;
  let storageFailed = false, conflict = false;
  try {
    await withGuestLock(GUEST + ".migration", async () => {
      if (!current()) return;
      const owned = new Set(bridge.runs?.map(r => r.id));
      const transfers = new Set(bridge.runs?.map(r => r.guestId));
      await changeGuestRows(() => setGuestRows(readGuestRows().map((g) => ({
        ...g,
        state: replayPending(g.state, store.get("jomc.pending." + JSON.stringify(["guest", g.id]))) ?? g.state,
        moveOwner: g.moveOwner ?? (!g.movedTo || owned.has(g.movedTo) ? target : undefined),
      }))));
      for (const initial of guestRows()) {
        if (!current()) break;
        const g = readGuestRows().find((r) => r.id === initial.id);
        if (!g || g.moveOwner !== target) continue;
        if (!g.movedTo && owned.size >= MAX_RUNS && !transfers.has(g.id)) continue;
        try {
          const link = validLink(g.saveLink);
          const id = g.movedTo || await (raw.createGuestRun
            ? raw.createGuestRun(g.id, g.version, target, link)
            : raw.createRun(g.version, target, link));
          owned.add(id);
          let base = "{}";
          if (g.movedTo && g.moveAttempt) {
            const attempt = g.moveAttempt;
            base = attempt.base === attempt.sent ? attempt.base
              : transferBase(attempt, await withTimeout(raw.getState(id), 30000, "Moving timed out"));
          }
          if (!current()) break;
          await changeGuestRows(() => {
            const rows = readGuestRows();
            const latest = rows.find((r) => r.id === g.id);
            if (!latest || latest.state !== g.state || latest.moveOwner !== target || latest.createdAt !== g.createdAt ||
                !sameSaveLink(validLink(latest.saveLink), link))
              throw new Error("SAVE_CONFLICT");
            const moveAttempt = { base, sent: g.state };
            setGuestRows(rows.map((r) => r.id === g.id ? { ...r, movedTo: id, moveAttempt } : r));
          });
          if (!current()) break;
          const save = base === "{}" ? raw.saveRun(id, g.state, target) : raw.saveRun(id, g.state, target, base);
          await withTimeout(save, 30000, "Moving timed out");
          if (!current()) break;
          await withTimeout(raw.setStart(id, Date.parse(g.createdAt), target), 30000, "Moving timed out");
          if (!current()) break;
          await changeGuestRows(() => {
            const rows = readGuestRows();
            const latest = rows.find((r) => r.id === g.id);
            if (!latest || latest.state !== g.state || latest.moveOwner !== target || latest.movedTo !== id || latest.createdAt !== g.createdAt)
              throw new Error("SAVE_CONFLICT");
            setGuestRows(rows.filter((r) => r.id !== g.id));
            store.del("jomc.pending." + JSON.stringify(["guest", g.id]));
          });
          raw.track("guest_run_moved", g.version);
          moved1(g.id, id);
          moved++;
        } catch (error) {
          const code = error instanceof Error ? ("data" in error ? error.data : error.message) : undefined;
          if (code !== "SAVE_CONFLICT") throw error;
          conflict = true;
        }
      }
    });
  } catch (error) {
    storageFailed = error instanceof Error && error.message === "STORAGE_FULL";
  }
  moving = false;
  const left = guestRows().length;
  if (current() && (moved || left !== lastLeft)) {
    const reason = storageFailed
      ? "Your browser couldn't save the move. Free some space and try again. Your local playthroughs are still here."
      : conflict
        ? "A playthrough changed during the move. We kept both copies."
        : waitingNote(left);
    const progress = moved ? `Moved ${moved} of ${moved + left} playthroughs to your account. ` : "";
    flash(left ? progress + reason : `Moved ${plural(moved)} to your account.`);
  }
  lastLeft = left;
}
export const waitingNote = (left: number) =>
  (bridge.runs?.length || 0) >= MAX_RUNS
    ? `${plural(left)} from this browser didn't fit. Your account holds up to ${MAX_RUNS} playthroughs, so delete some on the Dashboard to make room and the rest will move over.`
    : `${plural(left)} from this browser couldn't move yet. We'll keep trying.`;
