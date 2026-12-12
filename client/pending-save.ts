export function stateHash(state: string): string {
  let hash = 2166136261;
  for (let i = 0; i < state.length; i++) hash = Math.imul(hash ^ state.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

export function replayPending(loaded: string, raw: string | null): string | null {
  try {
    const pending = JSON.parse(raw || "null");
    return typeof pending?.state === "string" && pending.base === stateHash(loaded)
      ? pending.state : null;
  } catch { return null; }
}

// A lost response leaves either the previous state or the submitted state in the cloud.
export function transferBase(attempt: { base: string; sent: string }, cloud: string): string {
  if (cloud !== attempt.base && cloud !== attempt.sent) throw new Error("SAVE_CONFLICT");
  return cloud;
}
