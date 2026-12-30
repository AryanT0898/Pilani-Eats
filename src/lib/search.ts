"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
function subscribe(f: () => void) {
  listeners.add(f);
  window.addEventListener("storage", f);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", f);
  };
}

/** What is typed in the search box. The top bar writes it and the food page reads it. */
let query = "";
export const useQuery = () => useSyncExternalStore(subscribe, () => query, () => "");
export function setQuery(q: string) {
  query = q;
  changed();
}

const useSaved = (name: string) => useSyncExternalStore(subscribe, () => localStorage.getItem(name), () => null);
function save(name: string, value: string | null) {
  if (value) localStorage.setItem(name, value);
  else localStorage.removeItem(name);
  changed();
}

/** The hostel or campus spot chosen in the top bar, kept on this phone or laptop. */
const PLACE = "pilani-place";
export const usePlaceId = () => Number(useSaved(PLACE)) || null;
export const savePlaceId = (id: number | null) => save(PLACE, id ? String(id) : null);

/** Recent searches stay on this device, separately for each person who uses it. */
const recentName = (user: string | null) => `pilani-searches-${user ?? "guest"}`;
function parse(raw: string | null): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export const useRecent = (user: string | null) => parse(useSaved(recentName(user)));
export function addRecent(user: string | null, text: string) {
  const q = text.trim().slice(0, 40);
  if (q.length < 2) return;
  const old = parse(localStorage.getItem(recentName(user))).filter((x) => x.toLowerCase() !== q.toLowerCase());
  save(recentName(user), JSON.stringify([q, ...old].slice(0, 6)));
}
export const clearRecent = (user: string | null) => save(recentName(user), null);
