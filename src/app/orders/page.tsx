"use client";

import Link from "next/link";
import { Card, Only, Page, Problem } from "@/components/ui";
import { useLoad } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { clock, isRunning, paymentText, statusText } from "@/lib/order-state";
import { useSession } from "@/lib/session";
import { must, supabase } from "@/lib/supabase";
import type { Order } from "@/lib/types";

export default function OrdersPage() {
  return <Page title="Your orders" narrow><Only><Orders /></Only></Page>;
}

function Orders() {
  const { userId } = useSession();
  const { data, error } = useLoad(userId && `mine-${userId}`, async () =>
    must(await supabase.from("orders").select("*, order_items(*)").eq("user_id", userId!).order("created_at", { ascending: false }).limit(50)) as Order[],
    { everyMs: 30000, live: true });
  if (!data) return error ? <Problem>{error}</Problem> : <p>Loading…</p>;
  if (!data.length) return <Card><p>No orders yet. <Link href="/food" className="font-semibold text-iris underline">Find something to eat</Link></p></Card>;
  return (
    <ul className="grid gap-4">
      {data.map((o) => (
        <li key={o.id}>
          <Link href={`/orders/${o.id}`} className={`block rounded-3xl p-4 ${isRunning(o.status) ? "bg-lilac" : "bg-ivory ring-2 ring-lilac"}`}>
            <p className="flex justify-between gap-3 font-display text-xl font-bold"><span>{o.vendor_name}</span><span>{rupees(o.total_paise)}</span></p>
            <p>{o.order_items.map((i) => `${i.quantity} × ${i.item_name_snapshot}`).join(", ")}</p>
            <p className="font-semibold">{statusText[o.status]} · {paymentText(o)}</p>
            <p className="text-sm">{o.order_code} · {clock(o.created_at)}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
