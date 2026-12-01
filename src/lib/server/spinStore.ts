import fs from "fs";
import path from "path";
import os from "os";
import type { SpinClaim } from "@/lib/wheel/types";

export interface SpinStore {
  getByKeys(keys: string[]): Promise<SpinClaim | null>;
  saveForKeys(keys: string[], claim: SpinClaim): Promise<void>;
  acquireInFlightLock(keys: string[]): boolean;
  releaseInFlightLock(keys: string[]): void;
}

const STORE_FILE = path.join(os.tmpdir(), "stw-promo-claims-v1.json");
const CLAIM_TTL_SECONDS = 60 * 60 * 24 * 365; // 1 year

type GlobalSpinState = {
  memoryMap: Map<string, SpinClaim>;
  inFlightLocks: Set<string>;
  hydratedFromDisk: boolean;
};

const globalRef = globalThis as unknown as {
  __stwSpinStoreState?: GlobalSpinState;
};

function getGlobalState(): GlobalSpinState {
  if (!globalRef.__stwSpinStoreState) {
    globalRef.__stwSpinStoreState = {
      memoryMap: new Map<string, SpinClaim>(),
      inFlightLocks: new Set<string>(),
      hydratedFromDisk: false,
    };
  }
  return globalRef.__stwSpinStoreState;
}

function hydrateMemoryFromDisk(state: GlobalSpinState): void {
  if (state.hydratedFromDisk) return;
  state.hydratedFromDisk = true;
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw) as Record<string, SpinClaim>;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.prizeId === "string" && typeof v.claimCode === "string") {
        state.memoryMap.set(k, v);
      }
    }
  } catch {
    // Non-fatal: continue with empty in-memory map
  }
}

function persistMemoryToDisk(state: GlobalSpinState): void {
  try {
    const obj: Record<string, SpinClaim> = {};
    for (const [k, v] of state.memoryMap.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(obj), "utf8");
  } catch {
    // Non-fatal on read-only filesystems
  }
}

/**
 * Optional Upstash Redis / Vercel KV REST adapter.
 * Automatically activates when KV_REST_API_URL + KV_REST_API_TOKEN (or
 * UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN) are configured.
 */
class UpstashRestSpinStore implements SpinStore {
  private readonly restUrl: string;
  private readonly restToken: string;

  constructor(restUrl: string, restToken: string) {
    this.restUrl = restUrl.replace(/\/+$/, "");
    this.restToken = restToken;
  }

  private async runCommand<T>(command: (string | number)[]): Promise<T | null> {
    try {
      const response = await fetch(this.restUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(command),
        cache: "no-store",
      });
      if (!response.ok) return null;
      const json = (await response.json()) as { result?: T };
      return json.result ?? null;
    } catch {
      return null;
    }
  }

  async getByKeys(keys: string[]): Promise<SpinClaim | null> {
    for (const key of keys) {
      const raw = await this.runCommand<string>(["GET", `stw:claim:${key}`]);
      if (raw) {
        try {
          return JSON.parse(raw) as SpinClaim;
        } catch {
          continue;
        }
      }
    }
    return null;
  }

  async saveForKeys(keys: string[], claim: SpinClaim): Promise<void> {
    const serialized = JSON.stringify(claim);
    await Promise.all(
      keys.map((key) =>
        this.runCommand([
          "SET",
          `stw:claim:${key}`,
          serialized,
          "EX",
          CLAIM_TTL_SECONDS,
        ])
      )
    );
  }

  acquireInFlightLock(keys: string[]): boolean {
    const state = getGlobalState();
    for (const key of keys) {
      if (state.inFlightLocks.has(key)) return false;
    }
    for (const key of keys) {
      state.inFlightLocks.add(key);
    }
    return true;
  }

  releaseInFlightLock(keys: string[]): void {
    const state = getGlobalState();
    for (const key of keys) {
      state.inFlightLocks.delete(key);
    }
  }
}

/**
 * Zero-config process memory + `/tmp` JSON fallback store.
 * Works immediately in `npm run dev`, tests, and warm Vercel serverless instances
 * without provisioning an external database.
 */
class LocalHybridSpinStore implements SpinStore {
  async getByKeys(keys: string[]): Promise<SpinClaim | null> {
    const state = getGlobalState();
    hydrateMemoryFromDisk(state);
    for (const key of keys) {
      const found = state.memoryMap.get(key);
      if (found) return found;
    }
    return null;
  }

  async saveForKeys(keys: string[], claim: SpinClaim): Promise<void> {
    const state = getGlobalState();
    hydrateMemoryFromDisk(state);
    for (const key of keys) {
      state.memoryMap.set(key, claim);
    }
    persistMemoryToDisk(state);
  }

  acquireInFlightLock(keys: string[]): boolean {
    const state = getGlobalState();
    for (const key of keys) {
      if (state.inFlightLocks.has(key)) return false;
    }
    for (const key of keys) {
      state.inFlightLocks.add(key);
    }
    return true;
  }

  releaseInFlightLock(keys: string[]): void {
    const state = getGlobalState();
    for (const key of keys) {
      state.inFlightLocks.delete(key);
    }
  }
}

export function getSpinStore(): SpinStore {
  const restUrl =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const restToken =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (restUrl && restToken) {
    return new UpstashRestSpinStore(restUrl, restToken);
  }
  return new LocalHybridSpinStore();
}

/** Test utility to clear in-memory/tmp state during unit tests. */
export function __resetLocalSpinStoreForTests(): void {
  const state = getGlobalState();
  state.memoryMap.clear();
  state.inFlightLocks.clear();
  state.hydratedFromDisk = true;
  try {
    if (fs.existsSync(STORE_FILE)) {
      fs.unlinkSync(STORE_FILE);
    }
  } catch {
    // Ignore cleanup errors
  }
}
