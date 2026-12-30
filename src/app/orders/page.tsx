"use client";

import Link from "next/link";
import { Card, FoodPic, Only, Page, Problem } from "@/components/ui";
import { useLoad } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { clock, isRunning, paymentText, statusText } from "@/lib/order-state";
import { useSession } from "@/lib/session";
import { must, supabase } from "@/lib/supabase";
import type { Order, Vendor } from "@/lib/types";

/** The picture is missing if the admin has hidden the shop since. */
type Row = Order & { vendors: Pick<Vendor, "image_path" | "art"> | null };

export default function OrdersPage() {
  return <Page title="Your orders"><Only><Orders /></Only></Page>;
}

function Orders() {
  const { userId } = useSession();
  const { data, error } = useLoad(userId && `mine-${userId}`, async () =>
    must(await supabase.from("orders").select("*, order_items(*), vendors(image_path, art)").eq("user_id", userId!).order("created_at", { ascending: false }).limit(50)) as Row[],
    { everyMs: 30000, live: true });
  if (!data) return error ? <Problem>{error}</Problem> : <p>Loading…</p>;
  if (!data.length) return <Card><p>No orders yet. <Link href="/food" className="font-semibold text-iris underline">Find something to eat</Link></p></Card>;
  return (
    <ul className="grid gap-5 lg:grid-cols-2">
      {data.map((o) => (
        <li key={o.id} className="min-w-0">
          <Link href={`/orders/${o.id}`} className="flex h-full flex-col rounded-2xl p-4 ring-2 ring-lilac/60 hover:bg-lilac/15 sm:p-5">
            <div className="flex items-start gap-4">
              <div className="flex size-16 flex-none items-center justify-center overflow-hidden rounded-xl bg-lilac/30"><FoodPic path={o.vendors?.image_path ?? null} art={o.vendors?.art ?? null} alt="" className="size-full" /></div>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-x-4 gap-y-1.5 sm:flex-row sm:justify-between">
                <div className="min-w-0">
                  <h2 className="text-xl leading-snug font-semibold">{o.vendor_name}</h2>
                  <p className="text-iris">To {o.drop_name}</p>
                </div>
                <span className={`flex-none rounded-lg px-2.5 pt-1 pb-0.5 text-sm font-semibold ${isRunning(o.status) ? "bg-iris text-ivory" : "bg-lilac/50"}`}>{statusText[o.status]}</span>
              </div>
            </div>
            <p className="mt-3 border-t border-lilac/60 pt-3">{o.order_items.map((i) => `${i.quantity} × ${i.item_name_snapshot}`).join(", ")}</p>
            <div className="mt-auto flex justify-between gap-3 pt-3"><p className="text-sm text-iris">{o.order_code} · {clock(o.created_at)}<br />{paymentText(o)}</p><p className="text-lg font-semibold">{rupees(o.total_paise)}</p></div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
