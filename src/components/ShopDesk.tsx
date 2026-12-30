"use client";

import { useEffect, useState } from "react";
import { useAlarm } from "@/lib/alarm";
import { useAction, useLoad, useNow } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { clock, isTakingOrders, paymentText, statusText, todayIST } from "@/lib/order-state";
import { useSession } from "@/lib/session";
import { must, rpc, supabase } from "@/lib/supabase";
import type { Invite, MenuItem, Order, Payment, Vendor } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { TrackMap } from "./TrackMap";
import { Button, Card, Check, Field, FoodPic, H2, inputLook, Problem, SideMenu, VegMark } from "./ui";

const tabs = [["orders", "Orders"], ["menu", "Menu"], ["riders", "Riders"], ["money", "Money"], ["settings", "Settings"]] as const;
type Tab = (typeof tabs)[number][0];
type Person = Invite & { id: string | null };

/** Everything a restaurant needs. Admin sees the same screen for any shop. */
export function ShopDesk({ vendorId }: { vendorId: string }) {
  const [tab, setTab] = useState<Tab>("orders");
  const now = useNow(1000);
  const act = useAction();

  const { data: vendor, error, reload } = useLoad(`shop-${vendorId}`, async () =>
    must(await supabase.from("vendors").select("*").eq("id", vendorId).single()) as Vendor, { everyMs: 60000 });

  const orders = useLoad(`desk-${vendorId}`, async () => {
    const [recent, refunds] = await Promise.all([
      supabase.from("orders").select("*, order_items(*)").eq("vendor_id", vendorId).neq("status", "AWAITING_PAYMENT").order("created_at", { ascending: false }).limit(80),
      supabase.from("orders").select("*, order_items(*)").eq("vendor_id", vendorId).eq("refund_status", "DUE").order("created_at"),
    ]);
    return { recent: must(recent) as Order[], refunds: must(refunds) as Order[] };
  }, { everyMs: 8000, live: true });

  const staff = useLoad(`staff-${vendorId}`, async () => {
    const [invites, people] = await Promise.all([
      supabase.from("staff_invites").select("*").eq("vendor_id", vendorId).eq("role", "RIDER").order("full_name"),
      rpc<{ id: string; email: string }[]>("shop_riders", { p_vendor: vendorId }),
    ]);
    const ids = new Map(people.map((p) => [p.email, p.id]));
    return (must(invites) as Invite[]).map((i): Person => ({ ...i, id: ids.get(i.email) ?? null }));
  }, { everyMs: 60000 });

  const fresh = orders.data?.recent.filter((o) => o.status === "PLACED") ?? [];
  const alarm = useAlarm(fresh.length);
  const title = vendor?.name ?? "My shop";
  useEffect(() => {
    document.title = fresh.length ? `(${fresh.length}) New order!` : `${title} | Pilani Eats`;
  }, [fresh.length, title]);

  if (!vendor) return error ? <Problem>{error}</Problem> : <p>Loading…</p>;
  const taking = isTakingOrders(vendor, now);
  const update = (change: Partial<Vendor>) => act.run(async () => {
    must(await supabase.from("vendors").update(change).eq("id", vendorId));
    reload();
  });

  return (
    <>
      <Card className={`grid gap-3 ${taking ? "" : "bg-lilac"}`}>
        <H2>{vendor.name}</H2>
        <p className="font-semibold">
          {!vendor.is_open ? "Closed. Students can't order." : taking ? "Open and taking orders" : `Paused until ${new Date(vendor.paused_until!).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button look={vendor.is_open ? "plain" : "good"} disabled={act.busy} onClick={() => update({ is_open: !vendor.is_open, paused_until: null })}>{vendor.is_open ? "Close shop" : "Open shop"}</Button>
          {vendor.is_open && (taking
            ? <Button look="quiet" disabled={act.busy} onClick={() => act.run(async () => { await rpc("pause_shop", { p_vendor: vendorId }); reload(); })}>Pause for 15 minutes</Button>
            : <Button look="good" disabled={act.busy} onClick={() => update({ paused_until: null })}>Resume now</Button>)}
          {alarm.on ? <span className="flex min-h-11 items-center font-semibold text-navy">Order sound is on</span> : <Button onClick={alarm.turnOn}>Turn on order sound</Button>}
        </div>
        <p className="text-sm">{alarm.on ? "Keep this page open and the screen on. A locked phone or another app stops the sound." : "Sound is off, so you could miss an order."}</p>
        {fresh.length > 0 && !alarm.on && <Problem>{fresh.length === 1 ? "An order is" : `${fresh.length} orders are`} waiting and the sound is off.</Problem>}
        <Problem>{act.error ?? orders.error ?? staff.error}</Problem>
      </Card>

      <SideMenu label="Shop sections" tabs={tabs.map(([id, label]) => [id, id === "orders" && fresh.length ? `Orders (${fresh.length} new)` : id === "money" && orders.data?.refunds.length ? `Money (${orders.data.refunds.length} refund due)` : label] as const)} value={tab} onChange={setTab}>

      {tab === "orders" && (orders.data ? <OrdersTab orders={orders.data.recent} riders={staff.data ?? []} now={now} reload={orders.reload} /> : <p>Loading orders…</p>)}
      {tab === "menu" && <MenuTab vendorId={vendorId} />}
      {tab === "riders" && <RidersTab vendorId={vendorId} riders={staff.data} reload={staff.reload} />}
      {tab === "money" && <MoneyTab vendorId={vendorId} refunds={orders.data?.refunds ?? []} reload={orders.reload} />}
      {tab === "settings" && <SettingsTab key={vendorId} vendor={vendor} reload={reload} />}
      </SideMenu>
    </>
  );
}

function OrdersTab({ orders, riders, now, reload }: { orders: Order[]; riders: Person[]; now: number; reload: () => void }) {
  const active = orders.filter((o) => ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"].includes(o.status)).reverse();
  const done = orders.filter((o) => !active.includes(o)).slice(0, 30);
  return (
    <>
      {active.length === 0 && <Card><p>No orders right now. New ones appear here by themselves.</p></Card>}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {active.map((o) => <OrderCard key={o.id} o={o} riders={riders} now={now} reload={reload} />)}
      </div>
      {done.length > 0 && (
        <Card>
          <H2>Finished</H2>
          <ul className="divide-y divide-lilac">
            {done.map((o) => (
              <li key={o.id} className="py-2.5">
                <p className="flex justify-between gap-3 font-semibold"><span>{o.order_code} · {statusText[o.status]}</span><span>{rupees(o.total_paise)}</span></p>
                <p className="text-sm">{clock(o.created_at)} · {paymentText(o)}{o.end_reason && ` · ${o.end_reason}`}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function OrderCard({ o, riders, now, reload }: { o: Order; riders: Person[]; now: number; reload: () => void }) {
  const { busy, error, run } = useAction();
  const call = (name: string, args: Record<string, unknown>) => run(async () => {
    try {
      await rpc(name, { p_order: o.id, ...args });
    } finally {
      reload();
    }
  });
  const to = (p_to: string, extra: Record<string, unknown> = {}) => call("owner_set_status", { p_to, ...extra });
  const stop = () => {
    const p_reason = prompt("Why? The student will see this.")?.trim();
    if (p_reason) void to("CANCELLED", { p_reason });
  };
  const [soldOut, setSoldOut] = useState<string[] | null>(null);
  const waited = o.placed_at ? Math.max(0, Math.floor((now - Date.parse(o.placed_at)) / 60000)) : 0;
  const upi = o.payment_method === "UPI";
  const { profile } = useSession();
  const me = profile?.role === "ADMIN" ? profile : null;
  const ready = riders.filter((r) => r.id);

  return (
    <Card className={`grid gap-3 ${o.status === "PLACED" ? "outline-4 outline-iris" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div><H2>{o.order_code}</H2><p className="font-semibold">{statusText[o.status]}{o.status === "PLACED" && waited > 0 && ` · ${waited} min`}</p></div>
        <p className="font-display text-2xl font-bold">{rupees(o.total_paise)}</p>
      </div>
      <ul>{o.order_items.map((i) => <li key={i.id} className="flex items-center gap-2 text-lg"><VegMark veg={i.is_veg} /><strong className="flex-none">{i.quantity} ×</strong> {i.item_name_snapshot}</li>)}</ul>
      {o.note && <p className="rounded-xl bg-lilac px-3 py-2 font-medium">Note: {o.note}</p>}
      <div>
        <p className="font-semibold">{o.customer_name} · <a className="text-iris underline" href={`tel:+91${o.customer_phone}`}>{o.customer_phone}</a></p>
        <p>{o.drop_name}, {o.drop_detail}</p>
        <p>{paymentText(o)}</p>
      </div>

      {o.status === "PLACED" && (
        <>
          {upi && <p className="rounded-xl bg-lilac px-3 py-2">Open your UPI app and look for <strong>{rupees(o.total_paise)}</strong> with reference <strong className="break-all">{o.upi_ref}</strong>. Accept only if the money is there.</p>}
          {o.payment_method === "RAZORPAY" && <p className="rounded-xl bg-lilac px-3 py-2 font-medium">{o.is_test ? "Test payment: no real money was paid. Don't cook this order." : "Razorpay has confirmed this payment. Nothing to check."}</p>}
          <div className="flex flex-wrap gap-2">
            <Button look="good" disabled={busy} onClick={() => to("ACCEPTED", { p_paid: upi || null })}>{upi ? "Money received, accept" : "Accept"}</Button>
            {upi && <Button look="plain" disabled={busy} onClick={() => confirm("Reject because the money didn't arrive? No refund will be recorded.") && to("REJECTED", { p_paid: false })}>Money not received</Button>}
            {!soldOut && <Button look="plain" disabled={busy} onClick={() => setSoldOut(o.order_items.length === 1 ? [o.order_items[0].menu_item_id] : [])}>Sold out</Button>}
          </div>
          {soldOut && (
            <div className="grid gap-1 rounded-2xl bg-lilac p-4">
              <p className="font-semibold">What is sold out?</p>
              {o.order_items.map((i) => <Check key={i.id} label={i.item_name_snapshot} checked={soldOut.includes(i.menu_item_id)}
                onChange={(e) => setSoldOut(e.target.checked ? [...soldOut, i.menu_item_id] : soldOut.filter((x) => x !== i.menu_item_id))} />)}
              <p className="text-sm">This rejects the whole order and marks these items sold out on your menu.{o.payment_method !== "CASH" && " The refund then shows up in Money."}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button look="good" disabled={busy || !soldOut.length} onClick={() => call("reject_sold_out", { p_items: soldOut })}>Reject order</Button>
                <Button look="plain" disabled={busy} onClick={() => setSoldOut(null)}>Go back</Button>
              </div>
            </div>
          )}
        </>
      )}

      {["ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"].includes(o.status) && (
        <div>
          <label htmlFor={`rider-${o.id}`} className="font-semibold">Rider</label>
          <select id={`rider-${o.id}`} className={inputLook} value={o.rider_id ?? ""} disabled={busy} onChange={(e) => e.target.value && call("assign_rider", { p_rider: e.target.value })}>
            <option value="">Choose a rider…</option>
            {me && <option value={me.id}>Me ({me.full_name || "admin"})</option>}
            {o.rider_id && o.rider_id !== me?.id && !ready.some((r) => r.id === o.rider_id) && <option value={o.rider_id}>{o.rider_name}</option>}
            {ready.map((r) => <option key={r.id} value={r.id!}>{r.full_name}</option>)}
          </select>
          {ready.length === 0 && !me && <p className="text-sm">No rider has signed in yet. Add one in the Riders tab, then ask them to sign in once.</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {o.status === "ACCEPTED" && <Button disabled={busy} onClick={() => to("PREPARING")}>Start cooking</Button>}
        {o.status === "PREPARING" && <Button disabled={busy || !o.rider_id} onClick={() => to("OUT_FOR_DELIVERY")}>Out for delivery</Button>}
        {["ACCEPTED", "PREPARING"].includes(o.status) && <Button look="plain" disabled={busy} onClick={stop}>Cancel order</Button>}
        {o.status === "OUT_FOR_DELIVERY" && <Button look="plain" disabled={busy} onClick={stop}>Couldn&apos;t deliver</Button>}
        {o.status === "OUT_FOR_DELIVERY" && <Button look="quiet" disabled={busy} onClick={() => confirm("Make a new PIN? Call the student first to check who has the food.") && call("reset_pin", {})}>Reset locked PIN</Button>}
      </div>
      {o.status === "OUT_FOR_DELIVERY" && <details><summary className="min-h-11 cursor-pointer py-2 font-semibold">Show rider on map</summary><LazyMap o={o} /></details>}
      <Problem>{error}</Problem>
    </Card>
  );
}

/** Joins the live map only once the section is opened. */
function LazyMap({ o }: { o: Order }) {
  const [open, setOpen] = useState(false);
  return open ? <TrackMap order={o} /> : <Button look="quiet" onClick={() => setOpen(true)}>Load map</Button>;
}

function MenuTab({ vendorId }: { vendorId: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  const act = useAction();
  const { data, error, reload } = useLoad(`desk-menu-${vendorId}`, async () =>
    must(await supabase.from("menu_items").select("*").eq("vendor_id", vendorId).eq("is_deleted", false).order("category").order("name")) as MenuItem[]);
  const change = (id: string, c: Partial<MenuItem>) => act.run(async () => { must(await supabase.from("menu_items").update(c).eq("id", id)); reload(); });
  const close = () => { setEditing(null); reload(); };
  return (
    <Card className="grid gap-3">
      <div className="flex items-center justify-between gap-3"><H2>Menu</H2>{editing !== "new" && <Button onClick={() => setEditing("new")}>Add item</Button>}</div>
      {editing === "new" && <ItemForm vendorId={vendorId} onDone={close} />}
      <Problem>{error ?? act.error}</Problem>
      <ul className="divide-y divide-lilac">
        {data?.map((i) => editing === i.id ? <li key={i.id} className="py-3"><ItemForm vendorId={vendorId} item={i} onDone={close} /></li> : (
          <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="size-14 flex-none overflow-hidden rounded-xl bg-lilac/30"><FoodPic path={i.image_path} art={i.art} alt="" className="size-full" /></div>
            <div className="min-w-40 flex-1">
              <p className="flex items-center gap-2 font-semibold"><VegMark veg={i.is_veg} />{i.name}</p>
              <p>{rupees(i.price_paise)} · {i.category}</p>
            </div>
            <Button look={i.is_available ? "quiet" : "good"} disabled={act.busy} onClick={() => change(i.id, { is_available: !i.is_available })}>{i.is_available ? "Mark sold out" : "Back in stock"}</Button>
            <Button look="plain" onClick={() => setEditing(i.id)}>Edit</Button>
            <Button look="plain" disabled={act.busy} onClick={() => confirm(`Remove ${i.name} from the menu?`) && change(i.id, { is_deleted: true })}>Remove</Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const toPaise = (text: string) => {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) throw new Error("Enter an amount in rupees, like 80 or 80.50.");
  return Math.round(Number(text) * 100);
};

function FilePick({ label, onPick }: { label: string; onPick: (f: File | null) => void }) {
  return <label className="grid gap-1 font-semibold">{label}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onPick(e.target.files?.[0] ?? null)} className={`${inputLook} font-normal`} /></label>;
}

function ItemForm({ vendorId, item, onDone }: { vendorId: string; item?: MenuItem; onDone: () => void }) {
  const [f, setF] = useState({ name: item?.name ?? "", category: item?.category ?? "", price: item ? String(item.price_paise / 100) : "", description: item?.description ?? "", veg: item?.is_veg ?? true });
  const [file, setFile] = useState<File | null>(null);
  const { busy, error, run } = useAction();
  return (
    <form className="grid gap-3 rounded-xl border-2 border-lilac p-4" onSubmit={(e) => {
      e.preventDefault();
      void run(async () => {
        const row = {
          name: f.name.trim(), category: f.category.trim(), price_paise: toPaise(f.price), description: f.description.trim(), is_veg: f.veg,
          ...(file ? { image_path: await uploadImage("images", vendorId, file) } : {}),
        };
        must(item ? await supabase.from("menu_items").update(row).eq("id", item.id) : await supabase.from("menu_items").insert({ ...row, vendor_id: vendorId }));
        onDone();
      });
    }}>
      <Field label="Item name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} maxLength={80} required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Section" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Rolls" minLength={2} maxLength={40} required />
        <Field label="Price (₹)" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} inputMode="decimal" required />
      </div>
      <Field label="Description (optional)" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={200} />
      <Check label="Veg" checked={f.veg} onChange={(e) => setF({ ...f, veg: e.target.checked })} />
      <FilePick label={item?.image_path ? "New photo (optional)" : "Photo (optional)"} onPick={setFile} />
      <Problem>{error}</Problem>
      <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save item"}</Button><Button look="plain" onClick={onDone}>Close</Button></div>
    </form>
  );
}

function RidersTab({ vendorId, riders, reload }: { vendorId: string; riders?: Person[]; reload: () => void }) {
  const [f, setF] = useState({ name: "", email: "", phone: "" });
  const add = useAction();
  const remove = useAction();
  return (
    <Card className="grid gap-4">
      <H2>Your riders</H2>
      {riders?.length === 0 && <p>No riders yet. Add the first one below.</p>}
      <ul className="divide-y divide-lilac">
        {riders?.map((r) => (
          <li key={r.email} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="font-semibold">{r.full_name} · {r.phone}</p><p className="break-all text-sm">{r.email} · {r.approved === false ? "Waiting for the admin to approve" : r.id ? "Ready" : "Hasn't signed in yet"}</p></div>
            <Button look="plain" disabled={remove.busy} onClick={() => confirm(`Remove ${r.full_name}?`) && remove.run(async () => { await rpc("remove_staff", { p_email: r.email }); reload(); })}>Remove</Button>
          </li>
        ))}
      </ul>
      <Problem>{remove.error}</Problem>
      <form className="grid gap-3 rounded-xl border-2 border-lilac p-4" onSubmit={(e) => {
        e.preventDefault();
        void add.run(async () => {
          await rpc("add_staff", { p_email: f.email, p_role: "RIDER", p_vendor: vendorId, p_name: f.name, p_phone: f.phone });
          setF({ name: "", email: "", phone: "" });
          reload();
        });
      }}>
        <p className="font-semibold">Add a rider</p>
        <Field label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} maxLength={60} required />
        <Field label="Google email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required hint="They log in with this account, after the admin approves it." />
        <Field label="Mobile number" type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" title="10-digit mobile number" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
        <Problem>{add.error}</Problem>
        <Button type="submit" className="justify-self-start" disabled={add.busy}>Add rider</Button>
      </form>
    </Card>
  );
}

function MoneyTab({ vendorId, refunds, reload }: { vendorId: string; refunds: Order[]; reload: () => void }) {
  const [day, setDay] = useState(todayIST);
  const { data, error } = useLoad(day ? `cash-${vendorId}-${day}` : null, () =>
    rpc<{ rider_id: string; rider_name: string; deliveries: number; cash_paise: number }[]>("rider_cash_summary", { p_vendor: vendorId, p_day: day }), { everyMs: 60000 });
  return (
    <>
      <Card className="grid gap-3">
        <H2>Refunds due</H2>
        {refunds.length === 0 && <p>None. Orders you cancel after an online payment show up here.</p>}
        {refunds.map((o) => <RefundRow key={o.id} o={o} reload={reload} />)}
      </Card>
      <Card className="grid gap-3">
        <H2>Cash with riders</H2>
        <Field label="Day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <Problem>{error}</Problem>
        {data?.length === 0 && <p>No deliveries on this day.</p>}
        <ul className="divide-y divide-lilac">
          {data?.map((r) => <li key={r.rider_id} className="flex justify-between gap-3 py-2.5"><span>{r.rider_name}, {r.deliveries} delivered</span><strong>{rupees(r.cash_paise)}</strong></li>)}
        </ul>
      </Card>
    </>
  );
}

function RefundRow({ o, reload }: { o: Order; reload: () => void }) {
  const [ref, setRef] = useState("");
  const { busy, error, run } = useAction();
  return (
    <form className="grid gap-2 rounded-xl border-2 border-lilac p-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await rpc("mark_refunded", { p_order: o.id, p_ref: ref }); reload(); }); }}>
      <p className="font-semibold">{o.order_code} · {rupees(o.total_paise)} to {o.customer_name}, {o.customer_phone}</p>
      {o.razorpay_payment_id && <Button className="justify-self-start" disabled={busy} onClick={() => confirm(`Send ${rupees(o.total_paise)} back to ${o.customer_name} through Razorpay?`) && run(async () => { await rpc("razorpay_refund", { p_order: o.id }); reload(); })}>Refund with Razorpay</Button>}
      <p className="text-sm">{o.razorpay_payment_id ? `Paid with Razorpay, ${o.razorpay_payment_id}. Only fill this in if you already refunded it in Razorpay.` : o.payment_status === "CLAIMED" ? `First check that ref ${o.upi_ref} reached you.` : `You confirmed this payment, ref ${o.upi_ref}.`} {o.end_reason}</p>
      {o.payment_status === "CLAIMED" && <Button look="plain" className="justify-self-start" disabled={busy} onClick={() => confirm(`Only if ${rupees(o.total_paise)} with reference ${o.upi_ref} never reached you. Close this refund?`) && run(async () => { await rpc("dismiss_refund", { p_order: o.id }); reload(); })}>Money never arrived</Button>}
      <Field label="Refund reference number" value={ref} onChange={(e) => setRef(e.target.value)} minLength={4} maxLength={40} required />
      <Problem>{error}</Problem>
      <Button type="submit" look="good" className="justify-self-start" disabled={busy}>I sent the refund</Button>
    </form>
  );
}

function SettingsTab({ vendor: v, reload }: { vendor: Vendor; reload: () => void }) {
  const [f, setF] = useState({ name: v.name, serves: v.serves, phone: v.phone ?? "", fee: String(v.delivery_fee_paise / 100), min: String(v.min_order_paise / 100), from: String(v.eta_min), to: String(v.eta_max), cash: v.allow_cash, upi: v.allow_upi, veg: v.is_pure_veg });
  const [photo, setPhoto] = useState<File | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const set = (c: Partial<typeof f>) => { setF({ ...f, ...c }); setSaved(false); };
  return (
    <>
      <Card>
        <form className="grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            must(await supabase.from("vendors").update({
              name: f.name.trim(), serves: f.serves.trim(), phone: f.phone.trim() || null, delivery_fee_paise: toPaise(f.fee), min_order_paise: toPaise(f.min),
              eta_min: Number(f.from), eta_max: Number(f.to), allow_cash: f.cash, allow_upi: f.upi, is_pure_veg: f.veg,
              ...(photo ? { image_path: await uploadImage("images", v.id, photo) } : {}),
            }).eq("id", v.id));
            setSaved(true);
            reload();
          });
        }}>
          <H2>Shop details</H2>
          <Field label="Name" value={f.name} onChange={(e) => set({ name: e.target.value })} minLength={2} maxLength={60} required />
          <Field label="What you serve" value={f.serves} onChange={(e) => set({ serves: e.target.value })} maxLength={120} />
          <Field label="Shop phone" type="tel" pattern="[6-9][0-9]{9}" title="10-digit mobile number" value={f.phone} onChange={(e) => set({ phone: e.target.value })} hint="Students can call this about an order." />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Delivery fee (₹)" inputMode="decimal" value={f.fee} onChange={(e) => set({ fee: e.target.value })} required />
            <Field label="Minimum order (₹)" inputMode="decimal" value={f.min} onChange={(e) => set({ min: e.target.value })} required />
            <Field label="Fastest (minutes)" type="number" min={5} max={180} value={f.from} onChange={(e) => set({ from: e.target.value })} required />
            <Field label="Slowest (minutes)" type="number" min={Number(f.from) || 5} max={240} value={f.to} onChange={(e) => set({ to: e.target.value })} required />
          </div>
          <Check label="Accept cash" checked={f.cash} onChange={(e) => set({ cash: e.target.checked })} />
          <Check label="Accept UPI" checked={f.upi} onChange={(e) => set({ upi: e.target.checked })} />
          <Check label="Pure veg shop" checked={f.veg} onChange={(e) => set({ veg: e.target.checked })} />
          <FilePick label="Shop photo (optional)" onPick={(x) => { setPhoto(x); setSaved(false); }} />
          <Problem>{error}</Problem>
          <Button type="submit" className="justify-self-start" disabled={busy}>{busy ? "Saving…" : saved ? "Saved ✓" : "Save details"}</Button>
        </form>
      </Card>
      <RazorpaySettings vendor={v} reload={reload} />
      <PaymentSettings vendorId={v.id} />
    </>
  );
}

/** The secret goes straight into the database's encrypted store. Nobody can read it back, including the shop. */
function RazorpaySettings({ vendor: v, reload }: { vendor: Vendor; reload: () => void }) {
  const [keyId, setKeyId] = useState("");
  const [secret, setSecret] = useState("");
  const { busy, error, run } = useAction();
  return (
    <Card>
      <form className="grid gap-3" onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await rpc("save_razorpay", { p_vendor: v.id, p_key_id: keyId, p_secret: secret });
          setKeyId("");
          setSecret("");
          reload();
        });
      }}>
        <H2>Razorpay</H2>
        <p>{v.razorpay_mode ? `On, in ${v.razorpay_mode} mode. Paid orders arrive already confirmed.` : "Off. Turn it on so paid orders arrive already confirmed."}</p>
        <Field label="Key ID" value={keyId} onChange={(e) => setKeyId(e.target.value)} placeholder="rzp_test_…" autoComplete="off" autoCapitalize="none" spellCheck={false} required />
        <Field label="Key Secret" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="new-password" required hint="Stored encrypted. It is never shown again, not even here." />
        <Problem>{error}</Problem>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>{busy ? "Checking with Razorpay…" : v.razorpay_mode ? "Replace keys" : "Turn on Razorpay"}</Button>
          {v.razorpay_mode && <Button look="plain" disabled={busy} onClick={() => run(async () => { await rpc("turn_off_razorpay", { p_vendor: v.id }); reload(); })}>Turn off</Button>}
        </div>
      </form>
    </Card>
  );
}

function PaymentSettings({ vendorId }: { vendorId: string }) {
  const { data, error, reload } = useLoad(`payment-${vendorId}`, async () => {
    const pay = await supabase.from("vendor_payment").select("*").eq("vendor_id", vendorId).maybeSingle();
    if (pay.error) throw new Error(pay.error.message);
    const row = pay.data as Payment | null;
    const url = row?.qr_path ? (await supabase.storage.from("qr").createSignedUrl(row.qr_path, 1800)).data?.signedUrl : null;
    return { row, url: url ?? null };
  });
  return (
    <Card className="grid gap-3">
      <H2>UPI payments</H2>
      <p>Student payments go straight to this UPI ID. Check it carefully.</p>
      <Problem>{error}</Problem>
      {data && <PaymentForm vendorId={vendorId} row={data.row} url={data.url} reload={reload} />}
    </Card>
  );
}

function PaymentForm({ vendorId, row, url, reload }: { vendorId: string; row: Payment | null; url: string | null; reload: () => void }) {
  const [upi, setUpi] = useState(row?.upi_id ?? "");
  const [payee, setPayee] = useState(row?.payee_name ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <form className="grid gap-3" onChange={() => setSaved(false)} onSubmit={(e) => {
      e.preventDefault();
      void run(async () => {
        must(await supabase.from("vendor_payment").upsert({
          vendor_id: vendorId, upi_id: upi.trim() || null, payee_name: payee.trim() || null,
          qr_path: file ? await uploadImage("qr", vendorId, file) : row?.qr_path ?? null,
        }));
        setSaved(true);
        reload();
      });
    }}>
      <Field label="UPI ID" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@bank" pattern="[A-Za-z0-9._\-]{2,}@[A-Za-z0-9.\-]{2,}" title="Looks like name@bank" autoCapitalize="none" hint="Used for the Pay button and the QR with the amount filled in." />
      <Field label="Name shown in the UPI app" value={payee} onChange={(e) => setPayee(e.target.value)} maxLength={60} />
      <FilePick label={row?.qr_path ? "Replace QR photo" : "Shop's QR photo"} onPick={setFile} />
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link */}
      {url && <img src={url} alt="Current payment QR" className="w-48 rounded-xl" />}
      <Problem>{error}</Problem>
      <Button type="submit" className="justify-self-start" disabled={busy}>{busy ? "Saving…" : saved ? "Saved ✓" : "Save payment details"}</Button>
    </form>
  );
}
