"use client";

import Link from "next/link";
import { useState } from "react";
import { DishArt, type Dish } from "@/components/DishArt";
import { PilaniScene } from "@/components/PilaniScene";
import { Button, FoodPic, Problem, TopBar } from "@/components/ui";
import { useLoad, useNow } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { isTakingOrders, stars } from "@/lib/order-state";
import { isConfigured, must, supabase } from "@/lib/supabase";
import type { MenuItem, Vendor } from "@/lib/types";

const cravings: [Dish, string][] = [
  ["paratha", "Paratha"], ["dosa", "Dosa"], ["pizza", "Pizza"], ["burger", "Burger"],
  ["noodles", "Noodles"], ["biryani", "Biryani"], ["roll", "Rolls"], ["chai", "Chai"],
];

/** Each restaurant keeps the same banner colour, always one from the site's palette. */
const banner = (name: string) =>
  ["bg-iris", "bg-lilac", "bg-navy"][[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 3];

export default function Home() {
  const [query, setQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [dish, setDish] = useState<Dish | null>(null);
  const now = useNow(30000);

  const { data, error } = useLoad(
    isConfigured ? "home" : null,
    async () => {
      const [vendors, items] = await Promise.all([
        supabase.from("vendors").select("*").eq("is_active", true).order("name"),
        supabase.from("menu_items").select("vendor_id, name, category, art, is_veg").eq("is_deleted", false).eq("is_available", true),
      ]);
      return { vendors: must(vendors) as Vendor[], items: must(items) as Pick<MenuItem, "vendor_id" | "name" | "category" | "art" | "is_veg">[] };
    },
    { everyMs: 60000 },
  );

  const q = query.trim().toLowerCase();
  const word = cravings.find(([d]) => d === dish)?.[1].replace(/s$/, "").toLowerCase();
  const shown = (data?.vendors ?? [])
    .map((v) => ({ v, open: isTakingOrders(v, now), items: data!.items.filter((i) => i.vendor_id === v.id) }))
    .filter(({ v }) => !vegOnly || v.is_pure_veg)
    .filter(({ items }) => !dish || items.some((i) => i.art === dish || i.name.toLowerCase().includes(word!)))
    .filter(({ v, items }) => !q || [v.name, v.serves, ...items.flatMap((i) => [i.name, i.category])].join(" ").toLowerCase().includes(q))
    .sort((a, b) => Number(b.open) - Number(a.open));

  return (
    <>
      <TopBar />
      <main>
        <section className="bg-navy text-ivory md:grid md:grid-cols-[2fr_3fr] md:items-center">
          <div className="pr-[max(16px,4vw,env(safe-area-inset-right))] pl-[max(16px,4vw,env(safe-area-inset-left))] pt-2 pb-5 md:py-10 md:pr-8 xl:pl-[max(4vw,calc((100vw-77.5rem)/2+4vw))]">
            <h1 className="font-display text-[2.1rem] leading-[1.05] font-extrabold sm:text-5xl">Hot food, right to your hostel</h1>
            <p className="mt-2 max-w-[24em] text-lg">Order from campus kitchens and watch your rider on the map.</p>
          </div>
          <PilaniScene className="block aspect-[16/9] w-full md:aspect-auto md:h-[clamp(18.75rem,34vw,26.875rem)]" />
        </section>

        <section aria-label="Find food" className="gutter mx-auto max-w-[77.5rem] pt-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="search" className="sr-only">Search restaurants or dishes</label>
            <input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dosa, biryani, a restaurant…"
              className="h-13 w-full min-w-0 flex-none rounded-full border-2 border-navy bg-ivory px-5 placeholder:text-iris sm:w-auto sm:flex-1" />
            <button type="button" aria-pressed={vegOnly} onClick={() => setVegOnly((x) => !x)}
              className={`flex h-13 items-center justify-center gap-2.5 rounded-full border-2 px-5 font-semibold ${vegOnly ? "border-navy bg-navy text-ivory" : "border-navy bg-ivory"}`}>
              <span className="grid size-4.5 place-items-center border-2 border-veg bg-ivory"><span className="size-2 rounded-full bg-veg" /></span>
              Pure veg only
            </button>
          </div>
          <div className="-mx-4 mt-5 flex gap-1 overflow-x-auto px-4 pb-2 sm:justify-between" role="group" aria-label="Filter by dish">
            {cravings.map(([d, label]) => (
              <button key={d} type="button" aria-pressed={dish === d} onClick={() => setDish(dish === d ? null : d)}
                className={`w-23 flex-none rounded-2xl px-2 pt-2 pb-1.5 text-center font-medium ${dish === d ? "bg-lilac" : "hover:bg-lilac"}`}>
                <DishArt dish={d} className="mx-auto size-16" />
                {label}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="kitchens" className="gutter mx-auto max-w-[77.5rem] pt-6 pb-14">
          <h2 id="kitchens" className="font-display text-3xl leading-tight font-bold">Restaurants</h2>
          {!isConfigured && <Problem>The database isn&apos;t connected yet, so there are no restaurants to show.</Problem>}
          <Problem>{error}</Problem>
          {isConfigured && !data && !error && <p>Loading restaurants…</p>}
          {data && <p className="text-iris" aria-live="polite">{shown.filter((s) => s.open).length} open now</p>}
          {data && shown.length === 0 && (
            <div className="mt-5 rounded-3xl bg-lilac p-8 text-center">
              <p className="mb-4 font-display text-xl font-bold">Nothing matches that</p>
              <Button onClick={() => { setQuery(""); setVegOnly(false); setDish(null); }}>Show all restaurants</Button>
            </div>
          )}
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map(({ v, open, items }) => {
              const second = items.find((i) => i.art && i.art !== v.art)?.art;
              return (
                <li key={v.id} className="min-w-0">
                  <Link href={`/r/${v.id}`} className="block h-full overflow-hidden rounded-3xl bg-ivory ring-2 ring-lilac">
                    <div className={`relative h-40 overflow-hidden ${open ? "" : "[&>img]:opacity-50 [&>svg]:opacity-50"} ${banner(v.name)}`}>
                      <FoodPic path={v.image_path} art={v.art} alt="" className={v.image_path ? "h-full w-full" : "absolute -bottom-7 left-4 size-44"} />
                      {!v.image_path && second && <DishArt dish={second} className="absolute -top-3 -right-5 size-36" />}
                      {!open && <span className="absolute bottom-3 left-3 rounded-full bg-ivory px-3 py-1 font-semibold text-navy">{v.is_open ? "Paused for a bit" : "Closed"}</span>}
                    </div>
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="min-w-0 font-display text-[1.35rem] leading-tight font-bold">{v.name}</h3>
                        <span className="flex-none font-semibold">{stars(v)}</span>
                      </div>
                      <p className="text-iris">{v.serves}{v.is_pure_veg && " · Pure veg"}</p>
                      <p className="mt-2 font-medium">{v.eta_min}–{v.eta_max} min · {v.delivery_fee_paise ? `${rupees(v.delivery_fee_paise)} delivery` : "Free delivery"}</p>
                      <p className="text-sm text-iris">Minimum order {rupees(v.min_order_paise)}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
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
