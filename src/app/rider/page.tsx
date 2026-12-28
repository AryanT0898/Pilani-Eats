"use client";

import { useState } from "react";
import { LiveMap } from "@/components/LiveMap";
import { btn, Button, Card, Check, Field, H2, Only, Page, Problem } from "@/components/ui";
import type { Point } from "@/lib/geo";
import { useAction, useLoad } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { statusText } from "@/lib/order-state";
import { useSession } from "@/lib/session";
import { must, rpc, supabase } from "@/lib/supabase";
import { useShareLocation } from "@/lib/track";
import type { Order } from "@/lib/types";

export default function RiderPage() {
  return <Page title="Deliveries" narrow><Only roles={["RIDER", "ADMIN"]}><Rider /></Only></Page>;
}

function Rider() {
  const { userId } = useSession();
  const [sharing, setSharing] = useState(false);
  const { data, error, reload } = useLoad(`rides-${userId}`, async () =>
    must(await supabase.from("orders").select("*, order_items(*)").eq("rider_id", userId!).order("created_at")) as Order[],
    { everyMs: 8000, live: true });
  const onWay = data?.filter((o) => o.status === "OUT_FOR_DELIVERY") ?? [];
  const cooking = data?.filter((o) => o.status === "ACCEPTED" || o.status === "PREPARING") ?? [];
  const done = data?.filter((o) => o.status === "DELIVERED") ?? [];
  const cash = done.filter((o) => o.payment_method === "CASH").reduce((s, o) => s + o.total_paise, 0);
  const live = useShareLocation(onWay.map((o) => o.id).join(","), sharing);

  return (
    <>
      <Problem>{error}</Problem>
      <Card className={`grid gap-3 ${sharing ? "" : "bg-lilac"}`}>
        <H2>{sharing ? "Location sharing is on" : "Turn on location to start"}</H2>
        {sharing ? (
          <>
            <p>{!onWay.length ? "Students see you only while an order is on the way." : live.problem ? null : live.connected && live.me ? "The student can see you on the map." : "Connecting…"}</p>
            <p className="font-semibold">Keep this page open and the screen on. Locking the phone or switching apps stops the map.</p>
            <Problem>{live.problem}</Problem>
            <Button look="plain" className="justify-self-start" onClick={() => setSharing(false)}>Stop sharing</Button>
          </>
        ) : (
          <>
            <p>The student sees where you are only while their order is on the way. It is not saved.</p>
            <Button className="justify-self-start" onClick={() => setSharing(true)}>Share my location</Button>
          </>
        )}
      </Card>

      {data && !onWay.length && !cooking.length && <Card><p>No deliveries for you right now. New ones appear here by themselves.</p></Card>}
      {onWay.map((o) => <Delivery key={o.id} o={o} me={sharing ? live.me : null} reload={reload} />)}
      {cooking.map((o) => (
        <Card key={o.id}><H2>{o.order_code}</H2><p className="font-semibold">Next up · {statusText[o.status]}</p><p>{o.drop_name}, {o.drop_detail}</p></Card>
      ))}
      <Card>
        <H2>Recent deliveries</H2>
        <p>{done.length} in the last 18 hours · <strong>{rupees(cash)}</strong> cash collected for the shop</p>
      </Card>
    </>
  );
}

function Delivery({ o, me, reload }: { o: Order; me: Point | null; reload: () => void }) {
  const [pin, setPin] = useState("");
  const [paid, setPaid] = useState(false);
  const { busy, error, run } = useAction();
  const cash = o.payment_method === "CASH";
  const drop = { lat: o.drop_lat, lng: o.drop_lng };
  return (
    <Card className="grid gap-4">
      <div>
        <H2>{o.order_code} · {o.customer_name}</H2>
        <p className="text-lg font-semibold">{o.drop_name}, {o.drop_detail}</p>
        <p>{o.order_items.map((i) => `${i.quantity} × ${i.item_name_snapshot}`).join(", ")}</p>
        {o.note && <p>Note: {o.note}</p>}
      </div>
      <LiveMap drop={drop} rider={me} />
      <div className="flex flex-wrap gap-2">
        <a className={`${btn("good")} max-w-full [overflow-wrap:anywhere]`} href={`tel:+91${o.customer_phone}`}>Call {o.customer_name.split(" ")[0]}</a>
        <a className={btn("quiet")} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${drop.lat},${drop.lng}`}>Directions</a>
      </div>
      <p className={`rounded-xl px-4 py-3 text-lg font-bold ${cash ? "bg-navy text-ivory" : "bg-lilac"}`}>{cash ? `Collect ${rupees(o.total_paise)} in cash` : "Already paid online. Don't collect money."}</p>
      <form className="grid gap-3" onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const r = await rpc<{ ok: boolean; tries_left: number }>("complete_with_pin", { p_order: o.id, p_pin: pin, p_cash_collected: paid });
          if (!r.ok) {
            setPin("");
            throw new Error(r.tries_left ? `Wrong PIN. ${r.tries_left} ${r.tries_left === 1 ? "try" : "tries"} left.` : "Too many wrong PINs. Call the shop to unlock it.");
          }
          reload();
        });
      }}>
        {cash && <Check label={`I collected ${rupees(o.total_paise)}`} checked={paid} onChange={(e) => setPaid(e.target.checked)} />}
        <Field label="Student's 4-digit PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" title="4 digits" maxLength={4} required />
        <Problem>{error}</Problem>
        <Button type="submit" look="good" disabled={busy || (cash && !paid)}>{busy ? "Checking…" : "Food delivered"}</Button>
      </form>
    </Card>
  );
}
