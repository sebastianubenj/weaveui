import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";

type CollectionState<T> = { owner: string | null; data: T; status: "loading" | "ready" | "error"; pending: boolean; error: string | null };

export function useAccountCollection<T, A>(guestInitial: T, storageKey: string, isGuestSnapshot: (value: unknown) => value is T, load: (userId: string) => Promise<T>, remoteChange: (action: A, userId: string) => Promise<T>, localChange: (current: T, action: A) => T) {
  const { ready, userId } = useAuth();
  const [state, setState] = useState<CollectionState<T>>(() => {
    let data = guestInitial;
    try { const saved = sessionStorage.getItem(storageKey); if (saved) { const parsed: unknown = JSON.parse(saved); if (isGuestSnapshot(parsed)) data = parsed; } } catch { /* Storage may be unavailable. */ }
    return { owner: null, data, status: "ready", pending: false, error: null };
  });
  const [attempt, setAttempt] = useState(0);
  const version = useRef(0);
  const busy = useRef(false);
  const wasAuthenticated = useRef(false);

  useEffect(() => {
    const current = ++version.current;
    const versionRef = version;
    busy.current = false;
    if (!ready) return;
    if (!userId) {
      // Never carry a previous account's data into the anonymous session.
      const resetGuest = wasAuthenticated.current;
      wasAuthenticated.current = false;
      queueMicrotask(() => { if (version.current === current) setState(previous => previous.owner === null && !resetGuest ? previous : { owner: null, data: guestInitial, status: "ready", pending: false, error: null }); });
      return () => { versionRef.current++; };
    }
    wasAuthenticated.current = true;
    try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be unavailable. */ }
    void load(userId).then(data => {
      if (version.current === current) setState({ owner: userId, data, status: "ready", pending: false, error: null });
    }).catch(() => {
      if (version.current === current) setState({ owner: userId, data: guestInitial, status: "error", pending: false, error: "Unable to load your saved information. Please try again." });
    });
    return () => { versionRef.current++; };
  }, [ready, userId, attempt, guestInitial, load, storageKey]);

  const active = ready && state.owner === userId && state.status === "ready";
  useEffect(() => {
    if (!active || userId) return;
    try { sessionStorage.setItem(storageKey, JSON.stringify(state.data)); } catch { /* Continue in memory if storage is unavailable. */ }
  }, [active, userId, storageKey, state.data]);
  const mutate = useCallback(async (action: A): Promise<boolean> => {
    if (!active || busy.current) return false;
    if (!userId) { setState(previous => ({ ...previous, data: localChange(previous.data, action), error: null })); return true; }
    const current = version.current;
    busy.current = true;
    setState(previous => ({ ...previous, pending: true, error: null }));
    try {
      const data = await remoteChange(action, userId);
      if (version.current !== current) return false;
      setState(previous => ({ ...previous, data, pending: false }));
      return true;
    } catch {
      if (version.current === current) setState(previous => ({ ...previous, pending: false, error: "Couldn’t save your changes. Please try again." }));
      return false;
    } finally { if (version.current === current) busy.current = false; }
  }, [active, userId, localChange, remoteChange]);

  return {
    data: active ? state.data : guestInitial,
    loading: !ready || state.owner !== userId || state.status === "loading",
    loadError: state.owner === userId && state.status === "error",
    pending: active && state.pending,
    error: state.owner === userId ? state.error : null,
    retry: () => { setState(previous => ({ ...previous, status: "loading", error: null })); setAttempt(value => value + 1); },
    clearError: () => setState(previous => ({ ...previous, error: null })),
    mutate,
  };
}
