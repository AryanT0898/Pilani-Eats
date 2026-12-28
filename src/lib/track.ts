"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { readPoint, type Point } from "./geo";
import { supabase } from "./supabase";

const SEND_EVERY_MS = 5000;
const ASK_AGAIN_MS = 10000;
export type LivePoint = Point & { receivedAt: number };

/** One private channel per order. The database decides who may join and who may send. */
const openTrack = (orderId: string) => supabase.channel(`track:${orderId}`, { config: { private: true } });

/** Student and shop side: hear where the rider is. Nothing is stored anywhere. */
export function useRiderLocation(orderId: string | null) {
  const [heard, setHeard] = useState<{ orderId: string; point: LivePoint } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!orderId) return;
    let stopped = false;
    let channel: RealtimeChannel | null = null;
    void supabase.realtime.setAuth().then(() => {
      if (stopped) return;
      channel = openTrack(orderId)
        .on("broadcast", { event: "pos" }, ({ payload }) => {
          const p = readPoint(payload);
          if (p) setHeard({ orderId, point: { lat: p.lat, lng: p.lng, receivedAt: Date.now() - p.age } });
        })
        .subscribe((s) => setFailed(s === "CHANNEL_ERROR" || s === "TIMED_OUT"));
    });
    return () => {
      stopped = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [orderId]);
  return { point: heard && heard.orderId === orderId ? heard.point : null, failed };
}

/**
 * Rider side: watch the phone's GPS and send it to every order now on its way.
 * `ids` is a comma-separated list so the effect only restarts when the orders change.
 */
export function useShareLocation(ids: string, on: boolean) {
  const [me, setMe] = useState<Point | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!on || !ids) return;
    if (!("geolocation" in navigator)) {
      queueMicrotask(() => setProblem("This browser can't share location."));
      return;
    }
    let stopped = false;
    let last: Point | null = null;
    let lastAt = 0;
    let lock: WakeLockSentinel | null = null;
    const ready = new Set<RealtimeChannel>();
    const all: RealtimeChannel[] = [];

    const send = () => {
      // The age travels along, so an old position is never shown as a fresh one.
      if (last) for (const c of ready) void c.send({ type: "broadcast", event: "pos", payload: { ...last, age: Date.now() - lastAt } });
    };
    void supabase.realtime.setAuth().then(() => {
      if (stopped) return;
      for (const id of ids.split(",")) {
        const c = openTrack(id);
        all.push(c);
        c.subscribe((s) => {
          if (s === "SUBSCRIBED") {
            ready.add(c);
            send();
          } else ready.delete(c);
          setConnected(ready.size > 0);
        });
      }
    });

    const gps = { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 };
    const found = ({ coords }: GeolocationPosition) => {
      if (stopped) return;
      const first = !last;
      last = { lat: coords.latitude, lng: coords.longitude };
      lastAt = Date.now();
      setMe(last);
      setProblem(null);
      if (first) send();
    };
    const watch = navigator.geolocation.watchPosition(
      found,
      (e) => {
        last = null;
        setProblem(
          e.code === e.PERMISSION_DENIED
            ? "Location is blocked. Allow it for this site in your browser settings, then reload."
            : "Can't find your location. Move to an open area and check that location is on.",
        );
      },
      gps,
    );
    const timer = setInterval(() => {
      send();
      // Some phones report only movement, so ask again while the rider stands still.
      if (last && Date.now() - lastAt > ASK_AGAIN_MS) navigator.geolocation.getCurrentPosition(found, () => {}, gps);
    }, SEND_EVERY_MS);

    // Phones drop the "keep screen on" request whenever the page is hidden.
    const keepAwake = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (stopped) void lock.release();
      } catch {
        // Low battery mode can refuse this. The page still tells the rider to keep the screen on.
      }
    };
    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);

    return () => {
      stopped = true;
      navigator.geolocation.clearWatch(watch);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
      all.forEach((c) => void supabase.removeChannel(c));
      setConnected(false);
      setProblem(null);
    };
  }, [ids, on]);

  return { me, problem, connected };
}
