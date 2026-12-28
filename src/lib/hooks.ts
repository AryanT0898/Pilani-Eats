"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { errorText, supabase } from "./supabase";

type State<T> = { key: string | null; data?: T; error?: string };

/**
 * Load something and keep it fresh. `key` names what is loaded; null means "not yet".
 * `live` also reloads the moment an order this person may see changes. The slower
 * timer is a safety net for when the live connection drops.
 */
export function useLoad<T>(key: string | null, load: () => Promise<T>, opts: { everyMs?: number; live?: boolean } = {}) {
  const [state, setState] = useState<State<T>>({ key: null });
  const { everyMs = 0, live = false } = opts;
  const run = useEffectEvent(load);
  const [nudge, setNudge] = useState(0);
  const reload = useCallback(() => setNudge((n) => n + 1), []);

  useEffect(() => {
    if (key === null) return;
    let current = true;
    let latest = 0;
    const go = async () => {
      const mine = ++latest;
      try {
        const data = await run();
        if (current && mine === latest) setState({ key, data });
      } catch (e) {
        if (current && mine === latest) setState((s) => ({ key, data: s.key === key ? s.data : undefined, error: errorText(e) }));
      }
    };
    void go();
    const onShow = () => document.visibilityState === "visible" && void go();
    document.addEventListener("visibilitychange", onShow);
    const timer = everyMs ? setInterval(go, everyMs) : undefined;
    const channel = live
      ? supabase.channel(`orders-${key}-${crypto.randomUUID()}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => void go())
          .subscribe()
      : null;
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", onShow);
      clearInterval(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [key, everyMs, live, nudge]);

  const mine = state.key === key;
  return { data: mine ? state.data : undefined, error: mine ? state.error : undefined, reload };
}

/** For buttons: tracks "working" and the error, and blocks a second tap while busy. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

export function useNow(everyMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
