"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ShopPicture } from "@/components/ShopPicture";
import { btn, Button, FoodPic, Page, Problem, Rating, SideMenu, Stepper, VegMark } from "@/components/ui";
import { cartCount, setQty, useCart } from "@/lib/cart";
import { useAction, useLoad, useNow } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { isTakingOrders, stars } from "@/lib/order-state";
import { useSession } from "@/lib/session";
import { must, supabase } from "@/lib/supabase";
import type { MenuItem, Vendor } from "@/lib/types";

export default function Restaurant() {
  const { id } = useParams<{ id: string }>();
  const { userId } = useSession();
  const now = useNow(30000);
  const cart = useCart();
  const [vegOnly, setVegOnly] = useState(false);
  const save = useAction();

  const { data, error, reload } = useLoad(`menu-${id}-${userId}`, async () => {
    const [vendor, items, saved] = await Promise.all([
      supabase.from("vendors").select("*").eq("id", id).maybeSingle(),
      supabase.from("menu_items").select("*").eq("vendor_id", id).eq("is_deleted", false).order("category").order("name"),
      userId ? supabase.from("saved_kitchens").select("vendor_id").eq("vendor_id", id) : null,
    ]);
    if (!must(vendor)) throw new Error("This restaurant isn't available.");
    return { vendor: vendor.data as Vendor, items: must(items) as MenuItem[], saved: Boolean(saved?.data?.length) };
  }, { everyMs: 60000 });

  if (!data) return <Page title="Menu">{error ? <Problem>{error}</Problem> : <p>Loading menu…</p>}</Page>;
  const { vendor, items, saved } = data;
  const open = isTakingOrders(vendor, now);
  const shown = items.filter((i) => !vegOnly || i.is_veg);
  const mine = cart?.vendorId === id ? cart : null;
  const total = mine?.lines.reduce((sum, l) => sum + (items.find((i) => i.id === l.id)?.price_paise ?? l.pricePaise) * l.qty, 0) ?? 0;
  const change = (item: MenuItem, qty: number) => {
    if (cart && cart.vendorId !== id && !confirm(`Your cart has food from ${cart.vendorName}. Empty it and start here?`)) return;
    setQty(vendor, item, qty);
  };

  return (
    <Page title={vendor.name} heading={
      <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_27rem]">
        <ShopPicture v={vendor} items={items} open={open} className="h-40 sm:h-60 lg:col-start-2 lg:row-span-2 lg:row-start-1" />
        <div className="flex items-start justify-between gap-x-6 gap-y-3 max-[374px]:flex-wrap">
          <div className="min-w-0">
            <h1 className="font-display text-3xl leading-tight font-extrabold sm:text-4xl">{vendor.name}</h1>
            <p className="text-lg text-iris">{vendor.serves}</p>
            <p className="mt-1"><strong className={open ? "text-iris" : ""}>{open ? "Open now" : vendor.is_open ? "Paused for a bit" : "Closed"}</strong> · {vendor.eta_min}–{vendor.eta_max} min</p>
            <p>{vendor.delivery_fee_paise ? `${rupees(vendor.delivery_fee_paise)} delivery` : "Free delivery"} · {rupees(vendor.min_order_paise)} minimum</p>
          </div>
          <p className="flex flex-none items-center gap-2 sm:text-lg"><Rating of={vendor} />{vendor.rating_count > 0 && <span className="text-iris">{vendor.rating_count} {vendor.rating_count === 1 ? "rating" : "ratings"}</span>}</p>
        </div>
        <div className="flex flex-wrap gap-3 lg:col-start-1 lg:self-end">
          <button type="button" aria-pressed={vegOnly} onClick={() => setVegOnly((x) => !x)} className={`${btn("plain")} px-4! ${vegOnly ? "border-iris! bg-lilac!" : ""}`}>
            <span aria-hidden="true" className="flex"><VegMark veg /></span>Veg only
          </button>
          {userId && (
            <Button look="plain" aria-pressed={saved} disabled={save.busy} onClick={() => save.run(async () => {
              must(saved
                ? await supabase.from("saved_kitchens").delete().eq("vendor_id", id)
                : await supabase.from("saved_kitchens").insert({ vendor_id: id }));
              reload();
            })}>{saved ? "Saved ✓" : "Save kitchen"}</Button>
          )}
        </div>
      </div>
    }>
      {!open && <p className="rounded-lg bg-navy px-4 py-2.5 font-medium text-ivory">Not taking orders right now. You can still look at the menu.</p>}
      <Problem>{save.error ?? error}</Problem>
      {shown.length === 0 ? <p>{vegOnly ? "Nothing veg on this menu yet." : "Nothing on the menu here yet."}</p> : (
        <Menu items={shown} open={open} qtyOf={(item) => mine?.lines.find((l) => l.id === item)?.qty ?? 0} change={change} />
      )}

      {mine && (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-navy pt-3 pb-[max(12px,env(safe-area-inset-bottom))] text-ivory">
          <div className="gutter mx-auto flex max-w-[77.5rem] items-center justify-between gap-4">
            <p className="font-semibold">{cartCount(mine)} {cartCount(mine) === 1 ? "item" : "items"} · {rupees(total)}</p>
            <Link href="/checkout" className={btn()}>View cart</Link>
          </div>
        </div>
      )}
    </Page>
  );
}

/** The food, with its sections listed on the left. The list follows along as you scroll. */
function Menu({ items, open, qtyOf, change }: { items: MenuItem[]; open: boolean; qtyOf: (id: string) => number; change: (i: MenuItem, qty: number) => void }) {
  const names = [...new Set(items.map((i) => i.category))];
  const [active, setActive] = useState(names[0]);
  const box = useRef<HTMLDivElement>(null);
  const pressedAt = useRef(0);
  useEffect(() => {
    const follow = () => {
      // Leave the pressed section chosen while the page is still moving to it.
      if (Date.now() - pressedAt.current < 900) return;
      const all = [...(box.current?.querySelectorAll<HTMLElement>("section") ?? [])];
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
      const now = atEnd ? all.at(-1) : all.findLast((s) => s.getBoundingClientRect().top < 140) ?? all[0];
      if (now) setActive(now.dataset.name!);
    };
    addEventListener("scroll", follow, { passive: true });
    return () => removeEventListener("scroll", follow);
  }, []);
  const jump = (name: string) => {
    pressedAt.current = Date.now();
    setActive(name);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    [...box.current!.querySelectorAll<HTMLElement>("section")].find((s) => s.dataset.name === name)?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  };
  return (
    <SideMenu label="Menu sections" value={names.includes(active) ? active : names[0]} onChange={jump}
      tabs={names.map((n) => [n, `${n} (${items.filter((i) => i.category === n).length})`] as const)}>
      <div ref={box} className="grid gap-8">
        {names.map((name) => (
          <section key={name} data-name={name} className="scroll-mt-18 lg:scroll-mt-6">
            <h2 className="font-display text-2xl leading-tight font-bold">{name}</h2>
            <ul className="divide-y divide-lilac/60">
              {items.filter((i) => i.category === name).map((i) => {
                const qty = qtyOf(i.id);
                return (
                  <li key={i.id} className="flex items-start gap-4 pt-5 pb-8 sm:gap-5">
                    <div className="relative size-26 flex-none sm:size-32">
                      <div className={`flex size-full items-center justify-center overflow-hidden rounded-xl bg-lilac/30 ${i.is_available ? "" : "opacity-50 grayscale"}`}>
                        <FoodPic path={i.image_path} art={i.art} alt="" className="size-full" />
                      </div>
                      <div className="absolute inset-x-1 -bottom-4 flex sm:inset-x-3 justify-center">
                        {!i.is_available ? <span className="rounded-lg bg-ivory px-2 py-1.5 font-semibold ring-2 ring-lilac">Sold out</span>
                          : qty > 0 ? <Stepper name={i.name} qty={qty} onChange={(n) => change(i, n)} className="w-full" />
                          : <button type="button" disabled={!open} onClick={() => change(i, 1)} aria-label={`Add ${i.name}`} className="min-h-11 w-full rounded-lg border-2 border-iris bg-ivory font-semibold text-iris hover:bg-iris hover:text-ivory disabled:border-lilac disabled:hover:bg-ivory disabled:hover:text-iris">Add</button>}
                      </div>
                    </div>
                    <div className={`min-w-0 flex-1 ${i.is_available ? "" : "opacity-60"}`}>
                      <h3 className="flex items-start gap-2 text-lg leading-snug font-semibold"><span className="mt-0.5 flex"><VegMark veg={i.is_veg} /></span><span className="min-w-0">{i.name}</span></h3>
                      <p className="text-sm text-iris">{stars(i)}</p>
                      <p className="mt-0.5 font-medium">{rupees(i.price_paise)}</p>
                      {i.description && <p className="mt-1 text-iris">{i.description}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </SideMenu>
  );
}
