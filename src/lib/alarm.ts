"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const WANTED = "order-sound";

/**
 * A repeating chime while orders are waiting. Browsers allow sound only after a tap, so it is
 * switched on once; after a refresh the first tap anywhere brings it back. While it is on, the
 * screen is kept awake, because a locked phone goes silent.
 */
export function useAlarm(waiting: number) {
  const audio = useRef<AudioContext | null>(null);
  const [on, setOn] = useState(false);
  const ringing = waiting > 0;

  const start = useCallback(() => {
    let a = audio.current;
    if (!a) {
      const made = new AudioContext();
      made.onstatechange = () => setOn(made.state === "running");
      audio.current = a = made;
    }
    void a.resume().catch(() => {});
  }, []);

  useEffect(() => {
    const revive = () => {
      if (audio.current?.state !== "running" && localStorage.getItem(WANTED)) start();
    };
    document.addEventListener("click", revive);
    document.addEventListener("keydown", revive);
    return () => {
      document.removeEventListener("click", revive);
      document.removeEventListener("keydown", revive);
      if (audio.current) {
        audio.current.onstatechange = null;
        void audio.current.close();
        audio.current = null;
      }
    };
  }, [start]);

  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let lock: WakeLockSentinel | null = null;
    const keepAwake = async () => {
      if (document.visibilityState !== "visible") return;
      void audio.current?.resume().catch(() => {});
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
        if (stopped) void lock?.release();
      } catch {
        // Low battery mode can refuse this. The page asks the owner to keep the screen on too.
      }
    };
    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
    };
  }, [on]);

  useEffect(() => {
    if (!on || !ringing) return;
    const chime = () => {
      const a = audio.current;
      if (a?.state !== "running") return void a?.resume().catch(() => {});
      [880, 660, 880].forEach((hz, i) => {
        const at = a.currentTime + i * 0.22;
        const tone = a.createOscillator();
        const gain = a.createGain();
        tone.frequency.value = hz;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
        tone.connect(gain).connect(a.destination);
        tone.start(at);
        tone.stop(at + 0.21);
      });
    };
    chime();
    const timer = setInterval(chime, 2000);
    return () => clearInterval(timer);
  }, [on, ringing]);

  // A pop-up for when this tab is behind another one. Computers show it; most phones don't.
  const before = useRef(waiting);
  useEffect(() => {
    const more = waiting > before.current;
    before.current = waiting;
    if (!more || !document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
    try {
      new Notification("New order", { body: "Open Pilani Eats to accept it.", tag: "new-order" });
    } catch {
      // Android allows pop-ups only from installed apps.
    }
  }, [waiting]);

  return {
    on,
    turnOn: () => {
      localStorage.setItem(WANTED, "on");
      start();
      if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    },
  };
}
