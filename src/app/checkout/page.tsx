"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PinPicker } from "@/components/LiveMap";
import { PhoneForm } from "@/components/PhoneForm";
import { ShopPicture } from "@/components/ShopPicture";
import { btn, Button, Card, Check, Field, H2, inputLook, Only, Page, Problem, Stepper, VegMark } from "@/components/ui";
import { clearCart, setQty, useCart } from "@/lib/cart";
import type { Point } from "@/lib/geo";
import { useAction, useLoad, useNow } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { isTakingOrders } from "@/lib/order-state";
import { savePlaceId, usePlaceId } from "@/lib/search";
import { useSession } from "@/lib/session";
import { must, rpc, supabase } from "@/lib/supabase";
import type { Address, MenuItem, PayMethod, Place, Vendor } from "@/lib/types";

export default function CheckoutPage() {
  const cart = useCart();
  return (
    <Page title="Checkout">
      {cart ? <Only><Checkout /></Only> : <Card className="grid justify-items-start gap-3"><p>Your cart is empty.</p><Link href="/food" className={btn()}>Find food</Link></Card>}
    </Page>
  );
}

function Checkout() {
  const cart = useCart();
  const router = useRouter();
  const { profile, canOrder } = useSession();
  // Until they pick one here, use the hostel chosen in the top bar.
  const savedPlace = usePlaceId();
  const [picked, setPicked] = useState<Place | null>();
  const [moved, setPin] = useState<Point | null>(null);
  const [mapKey, setMapKey] = useState("");
  const [detail, setDetail] = useState("");
  const [note, setNote] = useState("");
  const [remember, setRemember] = useState(false);
  const [chosen, setChosen] = useState<PayMethod | null>(null);
  const order = useAction();
  const clock = useNow(30000);

  const vendorId = cart?.vendorId;
  const { data, error, reload } = useLoad(vendorId ? `checkout-${vendorId}` : null, async () => {
    const [vendor, places, addresses, items] = await Promise.all([
      supabase.from("vendors").select("*").eq("id", vendorId!).single(),
      supabase.from("campus_locations").select("*").eq("is_active", true).order("name"),
      supabase.from("addresses").select("*").order("created_at"),
      supabase.from("menu_items").select("id, price_paise, is_available").eq("vendor_id", vendorId!).eq("is_deleted", false),
    ]);
    return { vendor: must(vendor) as Vendor, places: must(places) as Place[], addresses: must(addresses) as Address[], items: must(items) as Pick<MenuItem, "id" | "price_paise" | "is_available">[] };
  }, { everyMs: 20000 });

  if (!cart) return null;
  if (!canOrder) return <Card><p>Only BITS Pilani student emails can place orders. You&apos;re signed in as {profile?.email}.</p></Card>;
  if (!data) return error ? <Problem>{error}</Problem> : <p>Loading…</p>;

  const { vendor, places, addresses, items } = data;
  const place = picked === undefined ? places.find((p) => p.id === savedPlace) ?? null : picked;
  const pin = moved ?? place;
  // The cart may be days old, so prices and stock always come from the menu.
  const lines = cart.lines.map((l) => {
    const now = items.find((i) => i.id === l.id);
    return { ...l, price: now?.price_paise ?? l.pricePaise, gone: !now?.is_available };
  });
  const taking = isTakingOrders(vendor, clock);
  const blocked = !taking ? `${vendor.name} is not taking orders right now.` : lines.some((l) => l.gone) ? "Something in your cart is sold out. Remove it to continue." : null;
  const method = chosen ?? (vendor.razorpay_mode === "live" ? "RAZORPAY" : vendor.allow_upi ? "UPI" : "CASH");
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const short = vendor.min_order_paise - subtotal;

  const choose = (p: Place | null, at?: Address) => {
    setPicked(p);
    savePlaceId(p?.id ?? null);
    setPin(at ?? p);
    setMapKey(`${p?.id}-${at?.id}`);
    if (at) setDetail(at.detail);
  };

  const submit = () => order.run(async () => {
    if (!place || !pin) throw new Error("Choose where to deliver.");
    if (!detail.trim()) throw new Error("Add your room number or a landmark.");
    reload();
    const id = await rpc<string>("place_order", {
      p_expected: subtotal + vendor.delivery_fee_paise,
      p_vendor: cart.vendorId, p_items: cart.lines.map((l) => ({ id: l.id, qty: l.qty })), p_method: method,
      p_location: place.id, p_detail: detail, p_lat: pin.lat, p_lng: pin.lng, p_note: note, p_key: cart.key,
    });
    // The order is already placed, so a failure to save the address must not look like a failed order.
    if (remember) await supabase.from("addresses").insert({ label: place.name.slice(0, 30), location_id: place.id, detail: detail.trim(), lat: pin.lat, lng: pin.lng });
    router.push(`/orders/${id}`);
    clearCart();
  });

  const option = "rounded-lg border-2 border-lilac px-3 has-checked:border-iris has-checked:bg-lilac/30";
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:gap-8">
      <Card className="grid gap-3 lg:sticky lg:top-6 lg:self-start">
        <Link href={`/r/${vendor.id}`} className="flex items-center gap-4 rounded-lg">
          <ShopPicture v={vendor} items={[]} open={taking} className="size-18 flex-none [&>span]:hidden" />
          <span className="min-w-0"><H2>{vendor.name}</H2><span className="text-iris">{vendor.eta_min}–{vendor.eta_max} min</span></span>
        </Link>
        <ul className="divide-y divide-lilac/60 border-t border-lilac/60">
          {lines.map((l) => {
            const set = (n: number) => setQty({ id: cart.vendorId, name: cart.vendorName }, { id: l.id, name: l.name, price_paise: l.pricePaise, is_veg: l.isVeg }, n);
            return (
              <li key={l.id} className="flex flex-wrap items-center gap-3 py-3">
                <VegMark veg={l.isVeg} />
                <span className="min-w-28 flex-1 font-medium">{l.name}{l.gone ? <strong> · Sold out</strong> : l.price !== l.pricePaise && <span className="text-sm text-iris"> · price changed</span>}</span>
                <div className="ml-auto flex flex-none flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                  {l.gone
                    ? <button type="button" className="min-h-11 px-1 font-semibold text-iris underline" aria-label={`Remove ${l.name}`} onClick={() => set(0)}>Remove</button>
                    : <Stepper name={l.name} qty={l.qty} onChange={set} />}
                  <span className="min-w-16 text-right font-medium">{rupees(l.price * l.qty)}</span>
                </div>
              </li>
            );
          })}
        </ul>
        <Link href={`/r/${vendor.id}`} className="inline-flex min-h-11 items-center font-semibold text-iris underline">Add more food</Link>
        <Field label="Note for the restaurant (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </Card>

      <div className="grid content-start gap-5">
        <Card className="grid gap-3">
          <H2>Delivery address</H2>
          {addresses.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {addresses.map((a) => {
                const p = places.find((x) => x.id === a.location_id);
                return p && <Button key={a.id} look="plain" onClick={() => choose(p, a)}>{a.label}, {a.detail}</Button>;
              })}
            </div>
          )}
          <div>
            <label htmlFor="place" className="font-semibold">Hostel or campus spot</label>
            <select id="place" className={inputLook} value={place?.id ?? ""} onChange={(e) => choose(places.find((p) => p.id === Number(e.target.value)) ?? null)}>
              <option value="">Choose…</option>
              {[...new Set(places.map((p) => p.kind))].map((kind) => (
                <optgroup key={kind} label={kind}>{places.filter((p) => p.kind === kind).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
              ))}
            </select>
          </div>
          <Field label="Room number or landmark" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={120} placeholder="Room 214, or near the main gate" />
          {place && pin && (
            <div>
              <p className="font-semibold">Move the pin if it isn&apos;t in the right spot</p>
              <PinPicker key={mapKey} start={pin} onMove={setPin} />
            </div>
          )}
          <Check label="Save this address" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        </Card>

        <Card className="grid gap-3">
          <H2>Your details</H2>
          {profile?.phone ? <p>{profile.full_name}, {profile.phone} <Link href="/account" className="font-semibold text-iris underline">Change</Link></p> : (
            <><p>Add your phone number to order. You only do this once.</p><PhoneForm /></>
          )}
        </Card>

        <Card className="grid gap-3">
          <H2>Pay with</H2>
          {vendor.razorpay_mode && <div className={option}><Check type="radio" name="pay" label="UPI, card or netbanking with Razorpay" checked={method === "RAZORPAY"} onChange={() => setChosen("RAZORPAY")} /></div>}
          {vendor.razorpay_mode === "test" && method === "RAZORPAY" && <p className="rounded-lg bg-lilac px-4 py-2.5 font-medium">Test mode: no real money moves, so this is only for trying the site.</p>}
          {vendor.allow_upi && <div className={option}><Check type="radio" name="pay" label="UPI, straight to the restaurant" checked={method === "UPI"} onChange={() => setChosen("UPI")} /></div>}
          {vendor.allow_cash && <div className={option}><Check type="radio" name="pay" label="Cash when it arrives" checked={method === "CASH"} onChange={() => setChosen("CASH")} /></div>}
        </Card>

        <Card className="grid gap-3">
          <H2>Your bill</H2>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1.5">
            <dt>Food</dt><dd className="text-right">{rupees(subtotal)}</dd>
            <dt>Delivery</dt><dd className="text-right">{rupees(vendor.delivery_fee_paise)}</dd>
            <dt className="border-t border-lilac pt-2 text-xl font-bold">Total</dt><dd className="border-t border-lilac pt-2 text-right text-xl font-bold">{rupees(subtotal + vendor.delivery_fee_paise)}</dd>
          </dl>
          {short > 0 && <p className="font-semibold">Add {rupees(short)} more to reach the minimum order.</p>}
          <Problem>{order.error ?? blocked}</Problem>
          <Button className="min-h-13 text-lg" disabled={order.busy || Boolean(blocked) || short > 0 || !profile?.phone} onClick={submit}>
            {order.busy ? "Placing order…" : method === "CASH" ? "Place order" : "Continue to payment"}
          </Button>
        </Card>
      </div>
    </div>
  );
}
