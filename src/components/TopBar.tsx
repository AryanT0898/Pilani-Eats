"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cartCount, useCart } from "@/lib/cart";
import { useLoad } from "@/lib/hooks";
import { openLogin } from "@/lib/login";
import { addRecent, clearRecent, savePlaceId, setQuery, usePlaceId, useQuery, useRecent } from "@/lib/search";
import { homeFor, useSession } from "@/lib/session";
import { isConfigured, must, supabase } from "@/lib/supabase";
import type { Place, Profile } from "@/lib/types";
import { Brand } from "./ui";

const line = "fill-none stroke-2 [stroke-linecap:round] [stroke-linejoin:round]";

function CartButton({ count }: { count: number }) {
  return (
    <Link href="/checkout" aria-label={count ? `Cart, ${count} ${count === 1 ? "item" : "items"}` : "Cart, empty"} className="relative flex size-11 flex-none items-center justify-center rounded-full border-2 border-ivory hover:bg-iris">
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 stroke-ivory ${line}`}><path d="M2.5 4H5l2.4 10.5h10.2L20 7H5.8" /><circle cx="9" cy="18.7" r="1.3" /><circle cx="16.2" cy="18.7" r="1.3" /></svg>
      {/* The new key restarts the pop each time the number changes. */}
      {count > 0 && <span key={count} className="cart-pop absolute -top-1.5 -right-1.5 flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-lilac px-1 pt-px text-xs leading-none font-bold text-navy ring-2 ring-navy">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}

/** The person's name, opening a small menu. */
function Me({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const name = profile.full_name.trim().split(/\s+/)[0] || "Profile";
  const item = "flex min-h-11 w-full items-center px-5 text-left font-medium hover:bg-lilac focus-visible:-outline-offset-3";
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-label={`${name}, open menu`} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-1.5 rounded-full font-semibold hover:bg-iris sm:gap-2 sm:pr-3">
        <span aria-hidden="true" className="grid size-11 flex-none place-items-center rounded-full bg-lilac pt-0.5 text-lg font-bold text-navy uppercase">{name[0]}</span>
        <span className="hidden max-w-28 truncate sm:block">{name}</span>
        <svg viewBox="0 0 16 16" aria-hidden="true" className={`size-3.5 flex-none stroke-ivory ${line} ${open ? "rotate-180" : ""}`}><path d="m3 6 5 5 5-5" /></svg>
      </button>
      {open && (
        <div className="absolute top-full right-0 z-40 mt-2 w-48 overflow-hidden rounded-xl bg-ivory py-2 text-navy ring-2 ring-lilac">
          <Link href="/orders" onClick={() => setOpen(false)} className={item}>Orders</Link>
          <Link href="/account" onClick={() => setOpen(false)} className={item}>Profile</Link>
          <button type="button" onClick={() => { setOpen(false); void supabase.auth.signOut({ scope: "local" }); }} className={`${item} border-t border-lilac`}>Log out</button>
        </div>
      )}
    </div>
  );
}

/** One long box: where to deliver on the left, search on the right. */
function SearchBar({ onFood }: { onFood: boolean }) {
  const router = useRouter();
  const { userId } = useSession();
  const query = useQuery();
  const recent = useRecent(userId);
  const placeId = usePlaceId();
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { data: places } = useLoad(isConfigured ? "places" : null, async () =>
    must(await supabase.from("campus_locations").select("*").eq("is_active", true).order("name")) as Place[]);
  const place = places?.find((p) => p.id === placeId);
  const go = (text: string) => {
    setQuery(text);
    addRecent(userId, text);
    setOpen(false);
    input.current?.blur();
    if (!onFood) router.push("/food");
  };
  return (
    <div className="relative order-3 mt-1 mb-2 flex h-13 w-full items-stretch rounded-xl bg-ivory text-navy has-[input:focus]:ring-3 has-[input:focus]:ring-lilac lg:order-2 lg:my-0 lg:w-auto lg:max-w-[42rem] lg:flex-1">
      <label className="relative flex w-[46%] max-w-52 flex-none items-center gap-1 rounded-l-xl pr-2 pl-2.5 sm:gap-1.5 sm:pr-2.5 sm:pl-3 focus-within:outline-3 focus-within:outline-lilac">
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-5 flex-none stroke-iris ${line}`}><path d="M12 21.5q-7-7.5-7-12a7 7 0 0 1 14 0q0 4.5-7 12Z" /><circle cx="12" cy="9.5" r="2.3" /></svg>
        <span className="min-w-0 flex-1 truncate pt-0.5">{place?.name ?? "Your hostel"}</span>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3 flex-none fill-navy"><path d="M2 5h12l-6 7z" /></svg>
        {/* The phone's own list opens on top of the text above. */}
        <select aria-label="Deliver to" value={place?.id ?? ""} onChange={(e) => savePlaceId(Number(e.target.value) || null)} className="absolute inset-0 size-full cursor-pointer text-navy opacity-0">
          <option value="">Choose your hostel…</option>
          {[...new Set(places?.map((p) => p.kind))].map((kind) => (
            <optgroup key={kind} label={kind}>{places!.filter((p) => p.kind === kind).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
          ))}
        </select>
      </label>
      <span className="my-3 w-0.5 flex-none bg-lilac" />
      <form role="search" className="relative min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); go(query); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 stroke-iris ${line}`}><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
        <input ref={input} type="search" enterKeyHint="search" aria-label="Search for a restaurant or a dish" placeholder="Search for food" value={query} maxLength={40}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          className="size-full rounded-r-xl bg-transparent pt-0.5 pr-3 pl-10 text-ellipsis outline-none! placeholder:text-iris" />
      </form>
      {open && !query && recent.length > 0 && (
        // Keeps the search box active, so a tap here isn't lost when the panel closes.
        <div onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} className="absolute top-full right-0 left-0 z-30 mt-2 rounded-xl bg-ivory p-4 ring-2 ring-lilac sm:left-52">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recently searched</h2>
            <button type="button" className="min-h-11 px-1 font-semibold text-iris underline" onClick={() => clearRecent(userId)}>Clear</button>
          </div>
          <ul className="mt-1 flex flex-wrap gap-2">
            {recent.map((r) => (
              <li key={r} className="max-w-full">
                <button type="button" onClick={() => go(r)} className="flex min-h-11 max-w-full items-center gap-2 rounded-lg border-2 border-lilac px-3 hover:bg-lilac">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-4.5 flex-none stroke-iris ${line}`}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></svg>
                  <span className="truncate">{r}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function TopBar() {
  const path = usePathname();
  const { ready, profile } = useSession();
  const count = cartCount(useCart());
  const work = profile && !["USER", "GUEST"].includes(profile.role) ? { OWNER: "My shop", RIDER: "Deliveries", ADMIN: "Admin" }[profile.role as "OWNER"] : null;
  // Owners and riders can't order, so they only see a cart if something is in it.
  const showCart = !work || profile?.role === "ADMIN" || count > 0;
  const pill = "flex min-h-11 flex-none items-center rounded-full border-2 border-ivory px-3 pt-0.5 font-semibold whitespace-nowrap hover:bg-iris sm:px-5";
  // On phones the name shrinks just enough to share one line with the buttons.
  const size = !work ? "text-[length:clamp(1rem,calc((100vw-11.5rem)/6.4),1.75rem)]"
    : showCart ? "text-[length:clamp(1rem,calc((100vw-17.5rem)/6.4),1.75rem)]"
    : "text-[length:clamp(1rem,calc((100vw-14.5rem)/6.4),1.75rem)]";
  return (
    <header className="-mb-px bg-navy pt-[env(safe-area-inset-top)] text-ivory">
      <div className="gutter mx-auto flex max-w-[77.5rem] flex-wrap items-center justify-between gap-x-3 py-2 lg:gap-x-8">
        <Link href={profile ? "/food" : "/"} onClick={() => setQuery("")} className="flex min-h-11 items-center"><Brand className={`md:text-[2rem] ${size}`} /></Link>
        {(path === "/food" || path.startsWith("/r/")) && <SearchBar onFood={path === "/food"} />}
        <nav aria-label="Main" className="order-2 flex items-center gap-2 sm:gap-3 lg:order-3">
          {work && <Link href={homeFor(profile!.role)} className={pill}>{work}</Link>}
          {showCart && <CartButton count={count} />}
          {ready && (profile ? <Me profile={profile} /> : <button type="button" onClick={() => openLogin()} className={pill}>Log in</button>)}
        </nav>
      </div>
    </header>
  );
}
