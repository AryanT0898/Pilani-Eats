"use client";

import { useSyncExternalStore } from "react";
import type { MenuItem, Vendor } from "./types";

export type CartLine = { id: string; name: string; pricePaise: number; isVeg: boolean; qty: number };
/** `key` stays the same until the order goes through, so a retry can't create a second order. */
export type Cart = { vendorId: string; vendorName: string; key: string; lines: CartLine[] };

const NAME = "pilani-cart";
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let cached: Cart | null = null;

function read(): Cart | null {
  const now = localStorage.getItem(NAME);
  if (now !== raw) {
    raw = now;
    try {
      cached = now ? (JSON.parse(now) as Cart) : null;
    } catch {
      cached = null;
    }
  }
  return cached;
}
function write(cart: Cart | null) {
  if (cart && cart.lines.length) localStorage.setItem(NAME, JSON.stringify(cart));
  else localStorage.removeItem(NAME);
  listeners.forEach((f) => f());
}
function subscribe(f: () => void) {
  listeners.add(f);
  window.addEventListener("storage", f);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", f);
  };
}

export const useCart = () => useSyncExternalStore(subscribe, read, () => null);
export const clearCart = () => write(null);
export const cartTotal = (c: Cart) => c.lines.reduce((sum, l) => sum + l.pricePaise * l.qty, 0);
export const cartCount = (c: Cart | null) => c?.lines.reduce((sum, l) => sum + l.qty, 0) ?? 0;

/** Set how many of an item are in the cart. Starting at another restaurant replaces the cart. */
export function setQty(vendor: Pick<Vendor, "id" | "name">, item: Pick<MenuItem, "id" | "name" | "price_paise" | "is_veg">, qty: number) {
  const old = read();
  const lines = old?.vendorId === vendor.id ? old.lines : [];
  const line: CartLine = { id: item.id, name: item.name, pricePaise: item.price_paise, isVeg: item.is_veg, qty: Math.min(20, qty) };
  const next = lines.some((l) => l.id === item.id) ? lines.map((l) => (l.id === item.id ? line : l)) : [...lines, line];
  write({ vendorId: vendor.id, vendorName: vendor.name, key: crypto.randomUUID(), lines: next.filter((l) => l.qty > 0) });
}
