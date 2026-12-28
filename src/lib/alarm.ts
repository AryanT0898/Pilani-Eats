"use client";

import { useEffect, useState } from "react";

/** A repeating chime made in the browser. Browsers only allow sound after a tap, so it must be switched on. */
export function useAlarm(ringing: boolean) {
  const [audio, setAudio] = useState<AudioContext | null>(null);

  useEffect(() => {
    if (!audio || !ringing) return;
    const chime = () => {
      void audio.resume();
      [880, 660, 880].forEach((hz, i) => {
        const at = audio.currentTime + i * 0.22;
        const tone = audio.createOscillator();
        const gain = audio.createGain();
        tone.frequency.value = hz;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
        tone.connect(gain).connect(audio.destination);
        tone.start(at);
        tone.stop(at + 0.21);
      });
    };
    chime();
    const timer = setInterval(chime, 2000);
    return () => clearInterval(timer);
  }, [audio, ringing]);

  return {
    on: Boolean(audio),
    turnOn: () => {
      const a = new AudioContext();
      void a.resume();
      setAudio(a);
    },
  };
}
