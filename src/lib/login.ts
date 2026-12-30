import { homeFor, signIn } from "./session";
import type { Role } from "./types";

export type Who = Exclude<Role, "GUEST">;
export type Ask = { who: Who; next?: string };

/** Everyone who can sign in. The choice only decides which page opens; the email decides what they may do. */
export const people: { who: Who; name: string; about: string; use: string; icon: string }[] = [
  { who: "USER", name: "Customer", about: "Order food with your BITS email", use: "Use your BITS Pilani student email.", icon: "M3 13 16 7l13 6-13 6ZM9 16v6q7 5 14 0v-6M29 13v8" },
  { who: "OWNER", name: "Restaurant", about: "See and accept your shop's orders", use: "Use the email the admin added for your shop.", icon: "M5 14v13h22V14M4 12l3-7h18l3 7q-3 5-6 0-3 5-6 0-3 5-6 0-3 5-6 0ZM13 27v-7h6v7" },
  { who: "RIDER", name: "Rider", about: "Deliver orders and share your location", use: "Use the email your restaurant added. The admin has to approve it first.", icon: "M4 23a4 4 0 1 0 8 0 4 4 0 1 0-8 0M21 23a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 23h7q1-7 5-8L21 7h-4M4 17h11M5 9h8v8H5Z" },
  { who: "ADMIN", name: "Admin", about: "Look after every shop and order", use: "Only approved admin emails can enter.", icon: "M16 4l11 4v7q0 9-11 13Q5 24 5 15V8ZM11 16l4 4 7-8" },
];

const EVENT = "pilani-login";
const whoFor = (next?: string): Who => (next?.startsWith("/owner") ? "OWNER" : next?.startsWith("/rider") ? "RIDER" : next?.startsWith("/admin") ? "ADMIN" : "USER");

/** Opens the login popup from anywhere on the site. */
export const openLogin = (next?: string, who: Who = whoFor(next)) => window.dispatchEvent(new CustomEvent<Ask>(EVENT, { detail: { who, next } }));
export function onOpenLogin(f: (ask: Ask) => void) {
  const go = (e: Event) => f((e as CustomEvent<Ask>).detail);
  window.addEventListener(EVENT, go);
  return () => window.removeEventListener(EVENT, go);
}

/** Remembers who they said they are, so the page after Google can explain a mismatch. */
export function signInAs(who: Who, next?: string) {
  sessionStorage.setItem("who", who);
  return signIn(next ?? homeFor(who));
}
