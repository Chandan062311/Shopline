"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { clientGetStoreState } from "./client";
import type { StoreSnapshotPayload } from "./store-types";

interface StoreContextValue {
  data: StoreSnapshotPayload | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  setData: (updater: (draft: StoreSnapshotPayload) => StoreSnapshotPayload) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  children,
  initial = null,
}: {
  children: ReactNode;
  initial?: StoreSnapshotPayload | null;
}) {
  const [data, setDataState] = useState<StoreSnapshotPayload | null>(initial);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await clientGetStoreState();
      setDataState(next);
      setError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load your store.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const safeRefresh = () => {
      if (!cancelled) void refresh();
    };
    const initialTimer = setTimeout(safeRefresh, 0);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") safeRefresh();
    }, 7000);
    const onFocus = () => safeRefresh();
    const onRefreshEvent = () => safeRefresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") safeRefresh();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("shopline:refresh", onRefreshEvent);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("shopline:refresh", onRefreshEvent);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  const setData = useCallback((updater: (draft: StoreSnapshotPayload) => StoreSnapshotPayload) => {
    setDataState((prev) => (prev ? updater(prev) : prev));
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({ data, loading, error, refresh, setData }),
    [data, loading, error, refresh, setData]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStoreData(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStoreData must be used inside <StoreProvider>.");
  return ctx;
}
