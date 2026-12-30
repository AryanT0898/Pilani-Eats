"use client";

import Link from "next/link";
import { useState } from "react";
import { DishArt } from "@/components/DishArt";
import { TopBar } from "@/components/TopBar";
import { Button, FoodPic, Problem, VegMark } from "@/components/ui";
import { useLoad, useNow } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { isTakingOrders } from "@/lib/order-state";
import { addRecent, setQuery, useQuery } from "@/lib/search";
import { useSession } from "@/lib/session";
import { isConfigured, must, supabase } from "@/lib/supabase";
import type { MenuItem, Vendor } from "@/lib/types";

type Item = Pick<MenuItem, "vendor_id" | "name" | "category" | "art" | "is_veg">;

/** Each restaurant keeps the same banner colour, always one from the site's palette. */
const banner = (name: string) =>
  ["bg-iris", "bg-lilac", "bg-navy"][[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 3];
const minutes = (v: Vendor) => `${v.eta_min}–${v.eta_max} min`;

/** The shop's photo, or drawings of its food until it has one. */
function Picture({ v, items, open, className }: { v: Vendor; items: Item[]; open: boolean; className: string }) {
  const second = items.find((i) => i.art && i.art !== v.art)?.art;
  return (
    <div className={`relative overflow-hidden rounded-2xl ${banner(v.name)} ${className}`}>
      <div className={`size-full ${open ? "" : "opacity-50 grayscale"}`}>
        <FoodPic path={v.image_path} art={v.art} alt="" className={v.image_path ? "size-full" : "absolute -bottom-[10%] left-[5%] h-[92%] w-auto"} />
        {!v.image_path && second && <DishArt dish={second} className="absolute -top-[4%] -right-[3%] h-[58%] w-auto" />}
      </div>
      {!open && <span className="absolute bottom-3 left-3 rounded-lg bg-ivory px-3 py-1 font-semibold text-navy">{v.is_open ? "Paused for a bit" : "Closed"}</span>}
    </div>
  );
}

export default function Food() {
  const query = useQuery();
  const [vegOnly, setVegOnly] = useState(false);
  const now = useNow(30000);
  const { userId } = useSession();

  const { data, error } = useLoad(
    isConfigured ? "home" : null,
    async () => {
      const [vendors, items] = await Promise.all([
        supabase.from("vendors").select("*").eq("is_active", true).order("name"),
        supabase.from("menu_items").select("vendor_id, name, category, art, is_veg").eq("is_deleted", false).eq("is_available", true),
      ]);
      return { vendors: must(vendors) as Vendor[], items: must(items) as Item[] };
    },
    { everyMs: 60000 },
  );
  // The shops this person has had food from, newest first.
  const past = useLoad(userId ? `again-${userId}` : null, async () => {
    const rows = must(await supabase.from("orders").select("vendor_id").eq("user_id", userId!).eq("status", "DELIVERED").order("created_at", { ascending: false }).limit(60)) as { vendor_id: string }[];
    return [...new Set(rows.map((r) => r.vendor_id))];
  });

  const all = (data?.vendors ?? []).map((v) => ({ v, open: isTakingOrders(v, now), items: data!.items.filter((i) => i.vendor_id === v.id) }));
  const q = query.trim().toLowerCase();
  const shown = all
    .filter(({ v }) => !vegOnly || v.is_pure_veg)
    .filter(({ v, items }) => !q || [v.name, v.serves, ...items.flatMap((i) => [i.name, i.category])].join(" ").toLowerCase().includes(q))
    .sort((a, b) => Number(b.open) - Number(a.open));
  const again = q || vegOnly ? [] : (past.data ?? []).flatMap((id) => all.filter((s) => s.v.id === id)).slice(0, 4);

  return (
    <>
      <TopBar />
      <main>
        <h1 className="sr-only">Order food</h1>
        <div className="gutter mx-auto flex max-w-[77.5rem] flex-wrap items-center gap-3 py-4 sm:py-5">
          <button type="button" aria-pressed={vegOnly} onClick={() => setVegOnly((x) => !x)}
            className={`flex min-h-11 items-center gap-2.5 rounded-lg border-2 px-3.5 font-medium ${vegOnly ? "border-iris bg-lilac" : "border-lilac bg-ivory hover:bg-lilac/40"}`}>
            <span aria-hidden="true" className="flex"><VegMark veg /></span>
            Pure veg
            {vegOnly && <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3 fill-none stroke-navy stroke-2 [stroke-linecap:round]"><path d="m2 2 12 12M14 2 2 14" /></svg>}
          </button>
        </div>

        {again.length > 0 && (
          <section aria-labelledby="again" className="bg-lilac/30">
            <div className="gutter mx-auto max-w-[77.5rem] pt-6 pb-8">
              <h2 id="again" className="font-display text-2xl leading-tight font-bold sm:text-3xl">Order again</h2>
              <ul className="-mx-4 mt-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-4 md:gap-6 md:overflow-visible md:px-0">
                {again.map(({ v, open, items }) => (
                  <li key={v.id} className="w-44 flex-none snap-start md:w-auto">
                    <Link href={`/r/${v.id}`} className="block rounded-2xl">
                      <Picture v={v} items={items} open={open} className="aspect-3/2" />
                      <h3 className="mt-2.5 truncate text-lg leading-snug font-semibold">{v.name}</h3>
                      <p className="text-iris">{minutes(v)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section aria-labelledby="kitchens" className="gutter mx-auto max-w-[77.5rem] pt-6 pb-14">
          <h2 id="kitchens" className="font-display text-2xl leading-tight font-bold sm:text-3xl">{q ? <>Results for “{query.trim()}”</> : "Restaurants on campus"}</h2>
          {!isConfigured && <Problem>The database isn&apos;t connected yet, so there are no restaurants to show.</Problem>}
          <Problem>{error}</Problem>
          {data && <p className="text-iris" aria-live="polite">{shown.filter((s) => s.open).length} open now</p>}
          {isConfigured && !data && !error && (
            <div role="status" aria-label="Loading restaurants" className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => <div key={n} className="h-72 rounded-2xl bg-lilac/40 motion-safe:animate-pulse" />)}
            </div>
          )}
          {data && shown.length === 0 && (
            <div className="mt-5 rounded-2xl bg-lilac p-8 text-center">
              <p className="mb-4 font-display text-xl font-bold">Nothing matches that</p>
              <Button onClick={() => { setQuery(""); setVegOnly(false); }}>Show all restaurants</Button>
            </div>
          )}
          <ul className="-mx-2.5 mt-2 grid gap-x-3 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map(({ v, open, items }) => (
              <li key={v.id} className="min-w-0">
                <Link href={`/r/${v.id}`} onClick={() => addRecent(userId, query)} className="block h-full rounded-3xl border-2 border-transparent p-2 transition-colors hover:border-lilac hover:bg-lilac/15">
                  <Picture v={v} items={items} open={open} className="aspect-3/2" />
                  <div className="px-1 pt-3 pb-1">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="min-w-0 text-xl leading-snug font-semibold">{v.name}</h3>
                      <span className="mt-0.5 flex-none rounded-lg bg-iris px-2 pt-0.5 font-semibold text-ivory">{v.rating_count ? `${(v.rating_sum / v.rating_count).toFixed(1)} ★` : "New"}</span>
                    </div>
                    <div className="mt-0.5 flex justify-between gap-3 text-iris"><p className="min-w-0 truncate">{v.serves}</p><p className="flex-none">{rupees(v.min_order_paise)} minimum</p></div>
                    <div className="mt-2 flex justify-between gap-3 border-t border-lilac pt-2 font-medium">
                      <p>{minutes(v)}{v.is_pure_veg && " · Pure veg"}</p>
                      <p>{v.delivery_fee_paise ? `${rupees(v.delivery_fee_paise)} delivery` : "Free delivery"}</p>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="bg-navy text-ivory">
        <div className="gutter mx-auto max-w-[77.5rem] py-8">
          <p className="font-display text-xl font-bold">Pilani Eats</p>
          <p className="max-w-[60ch]">A student project in demo mode with made-up restaurants. Not an official BITS Pilani service.</p>
        </div>
      </footer>
    </>
  );
}
