"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, Field, H2, inputLook, Only, Page, Problem, Tabs } from "@/components/ui";
import { useAction, useLoad } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { clock, paymentText, statusText, todayIST } from "@/lib/order-state";
import { useSession } from "@/lib/session";
import { must, rpc, supabase } from "@/lib/supabase";
import type { Invite, Order, Place, Profile, Ticket, Vendor } from "@/lib/types";

const tabs = [["shops", "Shops"], ["orders", "Orders"], ["help", "Help tickets"], ["totals", "Daily totals"], ["people", "Staff"], ["places", "Places"]] as const;

export default function AdminPage() {
  return <Page title="Admin"><Only roles={["ADMIN"]}><Desk /></Only></Page>;
}

function Desk() {
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("shops");
  const { data: staff, error, reload } = useLoad("admin-people", async () => {
    const [shops, people] = await Promise.all([loadShops(), supabase.from("staff_invites").select("*").order("role")]);
    return { shops, people: must(people) as Invite[] };
  }, { everyMs: 60000 });
  const waiting = staff?.people.filter((p) => p.approved === false).length ?? 0;
  return (
    <>
      <Card className="grid gap-3">
        <H2>Every part of the site</H2>
        <ul className="grid gap-2">
          <li><strong>Student:</strong> <Link href="/food" className="font-semibold text-iris underline">open the food page</Link>. Ordering needs a BITS account.</li>
          <li><strong>Restaurant:</strong> press Manage next to a shop below. There you can also add its owner, who signs in at <Link href="/owner" className="font-semibold text-iris underline">the restaurant page</Link> and sees only that shop.</li>
          <li><strong>Rider:</strong> <Link href="/rider" className="font-semibold text-iris underline">open the deliveries page</Link>. To deliver an order yourself, choose &quot;Me&quot; as its rider.</li>
        </ul>
      </Card>
      {waiting > 0 && tab !== "people" && (
        <Card className="flex flex-wrap items-center justify-between gap-3 bg-lilac">
          <p className="font-semibold">{waiting === 1 ? "1 rider is" : `${waiting} riders are`} waiting for your approval.</p>
          <Button onClick={() => setTab("people")}>Review</Button>
        </Card>
      )}
      <Tabs tabs={tabs.map(([id, label]) => [id, id === "people" && waiting ? `Staff (${waiting} waiting)` : label] as const)} value={tab} onChange={setTab} />
      {tab === "shops" && <Shops />}
      {tab === "orders" && <Orders />}
      {tab === "help" && <Tickets />}
      {tab === "totals" && <Totals />}
      {tab === "people" && <People data={staff} error={error} reload={reload} />}
      {tab === "places" && <Places />}
    </>
  );
}

const loadShops = async () => must(await supabase.from("vendors").select("*").order("name")) as Vendor[];

function Shops() {
  const [f, setF] = useState({ name: "", serves: "" });
  const { data, error, reload } = useLoad("admin-shops", loadShops);
  const act = useAction();
  return (
    <>
      <Card className="grid gap-3">
        <H2>Shops</H2>
        <Problem>{error ?? act.error}</Problem>
        <ul className="divide-y divide-lilac">
          {data?.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-semibold">{v.name}</p><p className="text-sm">{!v.is_active ? "Hidden from students" : v.is_open ? "Open" : "Closed"}</p></div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/admin/shop/${v.id}`} className="inline-flex min-h-11 items-center rounded-full bg-iris px-5 font-semibold text-ivory">Manage</Link>
                <Button look="plain" disabled={act.busy} onClick={() => act.run(async () => { await rpc("admin_set_vendor_active", { p_vendor: v.id, p_active: !v.is_active }); reload(); })}>{v.is_active ? "Hide" : "Show"}</Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void act.run(async () => { must(await supabase.from("vendors").insert({ name: f.name.trim(), serves: f.serves.trim() })); setF({ name: "", serves: "" }); reload(); }); }}>
          <H2>Add a shop</H2>
          <Field label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} maxLength={60} required />
          <Field label="What it serves" value={f.serves} onChange={(e) => setF({ ...f, serves: e.target.value })} maxLength={120} />
          <Button type="submit" className="justify-self-start" disabled={act.busy}>Add shop</Button>
          <p className="text-sm">It starts closed. Add its owner in Staff, and its menu and QR with Manage.</p>
        </form>
      </Card>
    </>
  );
}

function Orders() {
  const act = useAction();
  const { data, error, reload } = useLoad("admin-orders", async () => {
    const [orders, blocked] = await Promise.all([
      supabase.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }).limit(100),
      supabase.from("profiles").select("*").eq("is_blocked", true).order("full_name"),
    ]);
    return { orders: must(orders) as Order[], blocked: must(blocked) as Profile[] };
  }, { everyMs: 15000, live: true });
  const block = (id: string, name: string, on: boolean) =>
    (!on || confirm(`Stop ${name} from placing orders?`)) && act.run(async () => { await rpc("admin_set_blocked", { p_user: id, p_blocked: on }); reload(); });
  return (
    <>
      {Boolean(data?.blocked.length) && (
        <Card className="grid gap-3">
          <H2>Blocked from ordering</H2>
          <ul className="divide-y divide-lilac">
            {data!.blocked.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <p className="min-w-0">{p.full_name}, {p.email}</p>
                <Button look="plain" disabled={act.busy} onClick={() => block(p.id, p.full_name, false)}>Unblock</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <H2>Last 100 orders</H2>
        <Problem>{error ?? act.error}</Problem>
        {data?.orders.length === 0 && <p>No orders yet.</p>}
        <ul className="divide-y divide-lilac">
          {data?.orders.map((o) => (
            <li key={o.id} className={`py-2.5 ${o.refund_status === "DUE" ? "bg-lilac px-3" : ""}`}>
              <p className="flex justify-between gap-3 font-semibold"><span>{o.order_code} · {o.vendor_name} · {statusText[o.status]}</span><span>{rupees(o.total_paise)}</span></p>
              <p className="text-sm">{clock(o.created_at)} · {o.customer_name}, {o.customer_phone} · {paymentText(o)}{o.end_reason && ` · ${o.end_reason}`}</p>
              {!data.blocked.some((p) => p.id === o.user_id) && (
                <button type="button" className="min-h-11 text-sm font-semibold text-iris underline" disabled={act.busy} onClick={() => block(o.user_id, o.customer_name, true)}>Block this student</button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

type FullTicket = Ticket & { profiles: { full_name: string; phone: string | null; email: string } | null; orders: { order_code: string } | null };
function Tickets() {
  const { data, error, reload } = useLoad("admin-tickets", async () =>
    must(await supabase.from("support_tickets").select("*, profiles(full_name, phone, email), orders(order_code)").order("is_open", { ascending: false }).order("created_at", { ascending: false }).limit(100)) as unknown as FullTicket[], { everyMs: 30000 });
  return (
    <>
      <Problem>{error}</Problem>
      {data?.length === 0 && <Card><p>No help requests.</p></Card>}
      {data?.map((t) => <TicketCard key={t.id} t={t} reload={reload} />)}
    </>
  );
}
function TicketCard({ t, reload }: { t: FullTicket; reload: () => void }) {
  const [reply, setReply] = useState(t.reply ?? "");
  const act = useAction();
  return (
    <Card className="grid gap-3">
      <p className="font-semibold">{t.is_open ? "Open" : "Closed"} · {t.profiles?.full_name} {t.profiles?.phone} {t.orders && `· ${t.orders.order_code}`}</p>
      <p>{t.message}</p>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void act.run(async () => { must(await supabase.from("support_tickets").update({ reply: reply.trim(), is_open: false }).eq("id", t.id)); reload(); }); }}>
        <Field label="Reply" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={1000} required />
        <Problem>{act.error}</Problem>
        <Button type="submit" className="justify-self-start" disabled={act.busy}>{t.is_open ? "Reply and close" : "Update reply"}</Button>
      </form>
    </Card>
  );
}

function Totals() {
  const [day, setDay] = useState(todayIST);
  const { data, error } = useLoad(day ? `totals-${day}` : null, () =>
    rpc<{ vendor_id: string; vendor_name: string; delivered: number; upi_paise: number; cash_paise: number; refunds_due: number }[]>("admin_day_totals", { p_day: day }));
  return (
    <Card className="grid gap-3">
      <H2>Delivered orders by shop</H2>
      <Field label="Day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
      <Problem>{error}</Problem>
      <ul className="divide-y divide-lilac">
        {data?.map((r) => (
          <li key={r.vendor_id} className="py-2.5">
            <p className="font-semibold">{r.vendor_name}: {r.delivered} delivered</p>
            <p>Online {rupees(r.upi_paise)} · Cash {rupees(r.cash_paise)}{r.refunds_due > 0 && ` · ${r.refunds_due} refund due (all days)`}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function People({ data, error, reload }: { data?: { shops: Vendor[]; people: Invite[] }; error?: string; reload: () => void }) {
  const { profile } = useSession();
  const [f, setF] = useState({ name: "", email: "", phone: "", role: "OWNER", vendor: "" });
  const act = useAction();
  const shopOf = (p: Invite) => data?.shops.find((s) => s.id === p.vendor_id)?.name;
  const waiting = data?.people.filter((p) => p.approved === false) ?? [];
  return (
    <>
      {waiting.length > 0 && (
        <Card className="grid gap-3 bg-lilac">
          <H2>Waiting for your approval</H2>
          <p>A restaurant added these riders. They can&apos;t log in as a rider until you approve them.</p>
          <ul className="grid gap-3">
            {waiting.map((p) => (
              <li key={p.email} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ivory p-4">
                <div className="min-w-0">
                  <p className="font-semibold">{p.full_name}, {shopOf(p)}</p>
                  <p className="break-all">{p.email} {p.phone}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={act.busy} onClick={() => act.run(async () => { await rpc("approve_staff", { p_email: p.email }); reload(); })}>Approve</Button>
                  <Button look="plain" disabled={act.busy} onClick={() => confirm(`Reject ${p.email}?`) && act.run(async () => { await rpc("remove_staff", { p_email: p.email }); reload(); })}>Reject</Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="grid gap-3">
        <H2>Staff</H2>
        <Problem>{error ?? act.error}</Problem>
        <ul className="divide-y divide-lilac">
          {data?.people.filter((p) => p.approved !== false).map((p) => (
            <li key={p.email} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{{ OWNER: "Owner", RIDER: "Rider", ADMIN: "Admin" }[p.role as "OWNER"]}{p.vendor_id && `, ${shopOf(p)}`}</p>
                <p className="break-all">{p.full_name} {p.email} {p.phone}</p>
              </div>
              {p.email !== profile?.email && <Button look="plain" disabled={act.busy} onClick={() => confirm(`Remove ${p.email}?`) && act.run(async () => { await rpc("remove_staff", { p_email: p.email }); reload(); })}>Remove</Button>}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <form className="grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          void act.run(async () => {
            await rpc("add_staff", { p_email: f.email, p_role: f.role, p_vendor: f.role === "ADMIN" ? null : f.vendor || null, p_name: f.name, p_phone: f.phone || null });
            setF({ ...f, name: "", email: "", phone: "" });
            reload();
          });
        }}>
          <H2>Add a person</H2>
          <div>
            <label htmlFor="role" className="font-semibold">Role</label>
            <select id="role" className={inputLook} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
              <option value="OWNER">Restaurant owner</option><option value="RIDER">Rider</option><option value="ADMIN">Admin (full control)</option>
            </select>
          </div>
          {f.role !== "ADMIN" && (
            <div>
              <label htmlFor="shop" className="font-semibold">Shop</label>
              <select id="shop" className={inputLook} value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} required>
                <option value="">Choose…</option>{data?.shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
          <Field label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} required />
          <Field label="Google email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
          <Field label="Mobile number" type="tel" pattern="[6-9][0-9]{9}" title="10-digit mobile number" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required={f.role === "RIDER"} />
          <Button type="submit" className="justify-self-start" disabled={act.busy}>Add person</Button>
        </form>
      </Card>
    </>
  );
}

function Places() {
  const act = useAction();
  const [f, setF] = useState({ name: "", kind: "Hostel", at: "" });
  const { data, error, reload } = useLoad("admin-places", async () => must(await supabase.from("campus_locations").select("*").order("name")) as (Place & { is_active: boolean })[]);
  return (
    <>
      <Card className="grid gap-3">
        <H2>Delivery places</H2>
        <Problem>{error ?? act.error}</Problem>
        <ul className="divide-y divide-lilac">
          {data?.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <a className="flex min-h-11 items-center font-semibold underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=18/${p.lat}/${p.lng}`}>{p.name}</a>
              <Button look="plain" disabled={act.busy} onClick={() => act.run(async () => { must(await supabase.from("campus_locations").update({ is_active: !p.is_active }).eq("id", p.id)); reload(); })}>{p.is_active ? "Hide" : "Show"}</Button>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <form className="grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          void act.run(async () => {
            const [lat, lng] = f.at.split(",").map((x) => Number(x.trim() || NaN));
            if (!(Math.abs(lat - 28.364) < 0.1 && Math.abs(lng - 75.587) < 0.1)) throw new Error("That position isn't near Pilani. Paste it like 28.3640, 75.5869.");
            must(await supabase.from("campus_locations").insert({ name: f.name.trim(), kind: f.kind, lat, lng }));
            setF({ ...f, name: "", at: "" });
            reload();
          });
        }}>
          <H2>Add a place</H2>
          <Field label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} maxLength={60} required />
          <div>
            <label htmlFor="kind" className="font-semibold">Type</label>
            <select id="kind" className={inputLook} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option>Hostel</option><option>Campus spot</option></select>
          </div>
          <Field label="Position" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} placeholder="28.3640, 75.5869" required hint="In Google Maps, press and hold the spot, then copy the two numbers." />
          <Button type="submit" className="justify-self-start" disabled={act.busy}>Add place</Button>
        </form>
      </Card>
    </>
  );
}
