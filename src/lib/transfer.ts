// "Move to app": the website parks a save under a short code for a day; the app claims it once.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
export const CODE_LENGTH = 6;
export const CODE_TTL_SECONDS = 24 * 60 * 60;
export const MAX_SAVE_BYTES = 900_000; // under Upstash's 1 MB request cap
export const TRIES_PER_HOUR = 5;
const COLLISION_RETRIES = 5;

export interface TransferStore {
  /** Store the save under a code unless the code is taken; true when stored. */
  put(code: string, save: string, ttl: number): Promise<boolean>;
  /** Return the save without deleting it; null when missing or expired. */
  peek(code: string): Promise<string | null>;
  /** Return the save and delete it in one step; null when missing or expired. */
  take(code: string): Promise<string | null>;
  /** Count a try against a key for the next hour; returns the count. */
  hit(key: string): Promise<number>;
}

export function makeCode(rand: () => number): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  return code;
}

/** Uppercase, drop spaces and dashes; null unless it's a well-formed code. */
export function normalizeCode(input: string): string | null {
  const code = String(input).toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null;
  return code;
}

export type PutResult = { ok: true; code: string } | { ok: false; status: "invalid" | "too-big" | "slow-down" };
export type TakeResult = { ok: true; save: string } | { ok: false; status: "invalid" | "gone" | "slow-down" };

const tooMany = async (store: TransferStore, ip: string) => (await store.hit(`transfer:tries:${ip}`)) > TRIES_PER_HOUR;

export async function putSave(store: TransferStore, body: unknown, ip: string, rand: () => number = Math.random): Promise<PutResult> {
  if (await tooMany(store, ip)) return { ok: false, status: "slow-down" };
  const save = (body as { save?: unknown } | null)?.save;
  if (typeof save !== "string") return { ok: false, status: "invalid" };
  if (new TextEncoder().encode(save).length > MAX_SAVE_BYTES) return { ok: false, status: "too-big" };
  try {
    const parsed: unknown = JSON.parse(save);
    if (!parsed || typeof parsed !== "object") return { ok: false, status: "invalid" };
  } catch {
    return { ok: false, status: "invalid" };
  }
  for (let i = 0; i < COLLISION_RETRIES; i++) {
    const code = makeCode(rand);
    if (await store.put(code, save, CODE_TTL_SECONDS)) return { ok: true, code };
  }
  throw new Error("no free transfer code");
}

async function readSave(store: TransferStore, input: string, ip: string, how: "peek" | "take"): Promise<TakeResult> {
  if (await tooMany(store, ip)) return { ok: false, status: "slow-down" };
  const code = normalizeCode(input);
  if (!code) return { ok: false, status: "invalid" };
  const save = await store[how](code);
  return save === null ? { ok: false, status: "gone" } : { ok: true, save };
}

/** Look at a parked save without using up its code (the app asks before replacing). */
export const peekSave = (store: TransferStore, input: string, ip: string) => readSave(store, input, ip, "peek");
/** Claim a parked save: the code is deleted as it's read. */
export const takeSave = (store: TransferStore, input: string, ip: string) => readSave(store, input, ip, "take");
