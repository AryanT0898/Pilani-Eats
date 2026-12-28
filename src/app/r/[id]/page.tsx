"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { btn, Button, Card, Check, FoodPic, H2, Page, Problem, VegMark } from "@/components/ui";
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
  const qtyOf = (item: string) => (cart?.vendorId === id ? cart.lines.find((l) => l.id === item)?.qty ?? 0 : 0);

  const total = cart?.lines.reduce((sum, l) => sum + (items.find((i) => i.id === l.id)?.price_paise ?? l.pricePaise) * l.qty, 0) ?? 0;
  const change = (item: MenuItem, qty: number) => {
    if (cart && cart.vendorId !== id && !confirm(`Your cart has food from ${cart.vendorName}. Empty it and start here?`)) return;
    setQty(vendor, item, qty);
  };

  return (
    <Page title={vendor.name}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p>{vendor.serves} · {stars(vendor)}</p>
          <p className="font-medium">{vendor.eta_min}–{vendor.eta_max} min · {rupees(vendor.delivery_fee_paise)} delivery · minimum {rupees(vendor.min_order_paise)}</p>
        </div>
        {userId && (
          <Button look="quiet" aria-pressed={saved} disabled={save.busy} onClick={() => save.run(async () => {
            must(saved
              ? await supabase.from("saved_kitchens").delete().eq("vendor_id", id)
              : await supabase.from("saved_kitchens").insert({ vendor_id: id }));
            reload();
          })}>{saved ? "Saved ✓" : "Save kitchen"}</Button>
        )}
      </div>
      {!open && <p className="rounded-xl bg-navy px-4 py-2.5 font-medium text-ivory">Not taking orders right now. You can still look at the menu.</p>}
      <Problem>{save.error ?? error}</Problem>
      <Check label="Show only veg" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
      {shown.length === 0 && <p>Nothing on the menu here yet.</p>}

      {[...new Set(shown.map((i) => i.category))].map((category) => (
        <Card key={category}>
          <H2>{category}</H2>
          <ul className="divide-y divide-lilac">
            {shown.filter((i) => i.category === category).map((i) => (
              <li key={i.id} className={`flex flex-wrap items-center gap-3 py-4 sm:gap-4 ${i.is_available ? "" : "opacity-60"}`}>
                <FoodPic path={i.image_path} art={i.art} alt="" className="size-14 flex-none rounded-2xl min-[430px]:size-20" />
                <div className="min-w-26 flex-1">
                  <p className="flex items-start gap-2 font-semibold"><span className="mt-0.5 flex"><VegMark veg={i.is_veg} /></span>{i.name}</p>
                  <p>{rupees(i.price_paise)} <span className="text-sm text-iris">{stars(i)}</span></p>
                  {i.description && <p className="text-sm text-iris">{i.description}</p>}
                </div>
                {!i.is_available ? <span className="ml-auto flex-none font-semibold">Sold out</span> : qtyOf(i.id) === 0 ? (
                  <Button look="plain" className="ml-auto" disabled={!open} onClick={() => change(i, 1)} aria-label={`Add ${i.name}`}>Add</Button>
                ) : <Stepper name={i.name} qty={qtyOf(i.id)} onChange={(n) => change(i, n)} />}
              </li>
            ))}
          </ul>
        </Card>
      ))}

      {cart && cart.vendorId === id && (
        <div className="fixed inset-x-0 bottom-0 z-10 bg-navy pt-3 pr-[max(16px,env(safe-area-inset-right))] pb-[max(12px,env(safe-area-inset-bottom))] pl-[max(16px,env(safe-area-inset-left))] text-ivory">
          <div className="mx-auto flex max-w-[77.5rem] items-center justify-between gap-4">
            <p className="font-semibold">{cartCount(cart)} {cartCount(cart) === 1 ? "item" : "items"} · {rupees(total)}</p>
            <Link href="/checkout" className={btn()}>View cart</Link>
          </div>
        </div>
      )}
    </Page>
  );
}

function Stepper({ name, qty, onChange }: { name: string; qty: number; onChange: (n: number) => void }) {
  return (
    <div className="ml-auto flex flex-none items-center rounded-full bg-iris font-bold text-ivory">
      <button type="button" className="size-11" aria-label={`One less ${name}`} onClick={() => onChange(qty - 1)}>−</button>
      <span className="min-w-6 text-center" aria-live="polite">{qty}</span>
      <button type="button" className="size-11" aria-label={`One more ${name}`} disabled={qty >= 20} onClick={() => onChange(qty + 1)}>+</button>
    </div>
  );
}
