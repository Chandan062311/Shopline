"use client";

import { useSyncExternalStore } from "react";
import { createSeedState } from "./seed";
import type { StoreState } from "./types";

const KEY = "shopline:store:v1";
const CHANNEL_NAME = "shopline-sync";

let current: StoreState | null = null;
let channel: BroadcastChannel | null = null;
let globalsAttached = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function parseStored(raw: string | null): StoreState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoreState;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.products)) return parsed;
  } catch {
    // ignore corrupt storage
  }
  return null;
}

function readFromDisk(): StoreState {
  if (typeof window === "undefined") return createSeedState();
  const stored = parseStored(window.localStorage.getItem(KEY));
  if (stored) return stored;
  const seed = createSeedState();
  try {
    window.localStorage.setItem(KEY, JSON.stringify(seed));
  } catch {
    // storage unavailable; still works in memory
  }
  return seed;
}

function ensureChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!channel) channel = new BroadcastChannel(CHANNEL_NAME);
  return channel;
}

function save(next: StoreState) {
  current = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // localStorage quota reached (voice audio is the heavy part).
      // Keep the newest messages intact and drop audio from older ones.
      try {
        const msgs = next.chat.messages;
        const trimmed: StoreState = {
          ...next,
          chat: {
            ...next.chat,
            messages: msgs.map((m, i) =>
              i >= msgs.length - 5 ? m : { ...m, audio: undefined }
            ),
          },
        };
        window.localStorage.setItem(KEY, JSON.stringify(trimmed));
      } catch {
        // give up on persistence silently — in-memory state still works
      }
    }
  }
  try {
    ensureChannel()?.postMessage({ type: "store-updated", at: Date.now() });
  } catch {
    // ignore
  }
  emit();
}

export function getStoreState(): StoreState {
  if (!current) current = readFromDisk();
  return current;
}

export function updateStore(mutator: (draft: StoreState) => StoreState | void): StoreState {
  const snapshot = getStoreState();
  const draft = JSON.parse(JSON.stringify(snapshot)) as StoreState;
  const result = mutator(draft);
  const next = (result ?? draft) as StoreState;
  save(next);
  return next;
}

export function resetStoreState(): StoreState {
  const seed = createSeedState();
  save(seed);
  return seed;
}

function attachGlobalListeners() {
  if (globalsAttached || typeof window === "undefined") return;
  globalsAttached = true;

  const ch = ensureChannel();
  ch?.addEventListener("message", () => {
    current = readFromDisk();
    emit();
  });

  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === KEY) {
      current = readFromDisk();
      emit();
    }
  });
}

function subscribe(callback: () => void): () => void {
  attachGlobalListeners();
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): StoreState {
  return getStoreState();
}

function getServerSnapshot(): StoreState | null {
  return null;
}

export function useStore(): {
  state: StoreState | null;
  update: typeof updateStore;
  reset: typeof resetStoreState;
} {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { state, update: updateStore, reset: resetStoreState };
}
