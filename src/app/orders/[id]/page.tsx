"use client";

import { useParams } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { HelpForm } from "@/components/HelpForm";
import { TrackMap } from "@/components/TrackMap";
import { btn, Button, Card, Field, H2, Only, Page, Problem, VegMark } from "@/components/ui";
import { useAction, useLoad, useNow } from "@/lib/hooks";
import { rupees } from "@/lib/money";
import { checkPayment, openRazorpay } from "@/lib/razorpay";
import { clock, journey, paymentText, statusText } from "@/lib/order-state";
import { useSession } from "@/lib/session";
import { must, rpc, supabase } from "@/lib/supabase";
import type { Order, Payment } from "@/lib/types";
import { upiLink } from "@/lib/upi";

export default function OrderPage() {
  return <Page title="Your order"><Only><OrderView /></Only></Page>;
}

function OrderView() {
  const { id } = useParams<{ id: string }>();
  const { userId } = useSession();
  const cancel = useAction();
  const { data, error, reload } = useLoad(`order-${id}`, async () => {
    const [order, secret, ratings] = await Promise.all([
      supabase.from("orders").select("*, order_items(*)").eq("id", id).eq("user_id", userId!).maybeSingle(),
      supabase.from("order_secrets").select("pin").eq("order_id", id).maybeSingle(),
      supabase.from("ratings").select("menu_item_id, stars").eq("order_id", id),
    ]);
    if (!must(order)) throw new Error("Order not found.");
    const waiting = (order.data as Order).status === "AWAITING_PAYMENT";
    const stop = waiting ? await rpc<string | null>("why_not_pay", { p_order: id }) : null;
    return { stop, o: order.data as Order, pin: secret.data?.pin as string | undefined, ratings: must(ratings) as { menu_item_id: string; stars: number }[] };
  }, { everyMs: 10000, live: true });

  if (!data) return error ? <Problem>{error}</Problem> : <p>Loading…</p>;
  const { o, pin, ratings, stop } = data;
  const at = journey.indexOf(o.status);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-8">
      <div className="grid content-start gap-5">
        <Problem>{error}</Problem>
        <Card className="grid gap-3">
          <div aria-live="polite">
            <H2>{statusText[o.status]}</H2>
            <p>{o.order_code} from {o.vendor_name}</p>
            {o.end_reason && <p className="font-semibold">{o.end_reason}</p>}
          </div>
          {at >= 0 && (
            <ol className="grid grid-cols-5 gap-1.5" aria-label="Order progress">
              {journey.map((s, i) => (
                <li key={s} aria-current={i === at ? "step" : undefined} className={`relative text-sm leading-tight ${i <= at ? "font-semibold" : "text-iris"}`}>
                  <span className={`mb-1 block h-2 rounded-full ${i <= at ? "bg-iris" : "bg-lilac"}`} />
                  {/* No room for five words on a phone, where the heading above already says the step. */}
                  <span className="max-[479px]:sr-only">{["Placed", "Accepted", "Cooking", "On the way", "Delivered"][i]}</span>
                </li>
              ))}
            </ol>
          )}
          {o.status === "PLACED" && <p>The restaurant has been alerted. You can cancel until it accepts.</p>}
          {o.refund_status === "DUE" && <p className="rounded-xl bg-lilac px-4 py-2.5 font-semibold">Refund due: {rupees(o.total_paise)}. {o.payment_method === "RAZORPAY" ? "The restaurant sends it back through Razorpay." : "The restaurant sends it back to your UPI after checking your payment."} If it doesn&apos;t arrive, use the help form below.</p>}
          {o.refund_status === "DONE" && <p className="font-semibold">Refund sent. Reference {o.refund_ref}</p>}
          {(o.status === "AWAITING_PAYMENT" || o.status === "PLACED") && (
            <Button look="plain" className="justify-self-start" disabled={cancel.busy}
              onClick={() => confirm("Cancel this order?") && cancel.run(async () => { await rpc("cancel_order", { p_order: o.id }); reload(); })}>Cancel order</Button>
          )}
          <Problem>{cancel.error}</Problem>
        </Card>

        {o.status === "AWAITING_PAYMENT" && stop && (
          <Card className="grid gap-3">
            <p className="font-semibold">{stop} Please don&apos;t pay for this order. Cancel it and choose something else.</p>
            {o.payment_method === "UPI" && <details><summary className="min-h-11 cursor-pointer py-2 font-semibold">I already paid</summary><RefForm id={o.id} onDone={reload} /></details>}
          </Card>
        )}
        {o.status === "AWAITING_PAYMENT" && !stop && (o.payment_method === "RAZORPAY" ? <PayByRazorpay o={o} onDone={reload} /> : <PayByUpi o={o} onDone={reload} />)}
        {["EXPIRED", "CANCELLED"].includes(o.status) && o.payment_method === "UPI" && o.payment_status === "UNPAID" && (
          <Card className="grid gap-3"><p className="font-semibold">Did you pay already? Enter the reference so the restaurant can refund you.</p><RefForm id={o.id} onDone={reload} /></Card>
        )}

        {o.status === "OUT_FOR_DELIVERY" && (
          <Card className="grid gap-4">
            <TrackMap order={o} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>Your rider is <strong>{o.rider_name}</strong></p>
              {o.rider_phone && <a className={btn("good")} href={`tel:+91${o.rider_phone}`}>Call rider</a>}
            </div>
            <div className="rounded-2xl bg-lilac p-4 text-center">
              <p className="font-semibold">Give this PIN to the rider when you get your food</p>
              <p className="font-display text-5xl font-extrabold tracking-[0.2em]">{pin}</p>
              {o.payment_method === "CASH" && <p className="font-semibold">Keep {rupees(o.total_paise)} ready in cash</p>}
            </div>
          </Card>
        )}

        {o.status === "DELIVERED" && <Rate o={o} ratings={ratings} onDone={reload} />}

      </div>
      <div className="grid content-start gap-5">
        <Card className="grid gap-2">
          <H2>{o.vendor_name}</H2>
          <ul>
            {o.order_items.map((i) => (
              <li key={i.id} className="flex items-center gap-2 py-1"><VegMark veg={i.is_veg} /><span className="min-w-0 flex-1">{i.quantity} × {i.item_name_snapshot}</span>{rupees(i.unit_price_paise * i.quantity)}</li>
            ))}
            <li className="flex justify-between py-1"><span>Delivery</span>{rupees(o.delivery_fee_paise)}</li>
            <li className="mt-1 flex justify-between border-t border-lilac pt-2 text-lg font-bold"><span>Total</span>{rupees(o.total_paise)}</li>
          </ul>
          <p>{paymentText(o)}</p>
          <p>To {o.drop_name}, {o.drop_detail}</p>
          <p className="text-sm text-iris">{clock(o.created_at)}</p>
          {o.vendor_phone && <a className={`${btn("quiet")} justify-self-start`} href={`tel:+91${o.vendor_phone}`}>Call restaurant</a>}
        </Card>
        <Card className="grid gap-3"><H2>Need help?</H2><HelpForm orderId={o.id} /></Card>
      </div>
    </div>
  );
}

function Countdown({ to, text }: { to: string; text: string }) {
  const left = Math.max(0, Math.ceil((Date.parse(to) - useNow()) / 1000));
  return <p>{text}: <strong className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</strong></p>;
}

function PayByRazorpay({ o, onDone }: { o: Order; onDone: () => void }) {
  const { profile } = useSession();
  const [unpaid, setUnpaid] = useState(false);
  const { busy, error, run } = useAction();
  const check = async (tries?: number) => {
    const paid = await checkPayment(o.id, tries);
    setUnpaid(!paid);
    if (paid) onDone();
  };
  // Someone who paid and then reloaded the page shouldn't have to press anything.
  useEffect(() => {
    void checkPayment(o.id, 1).then((paid) => paid && onDone(), () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per order
  }, [o.id]);
  return (
    <Card className="grid gap-3">
      <div>
        <H2>Pay {rupees(o.total_paise)} to {o.vendor_name}</H2>
        {o.pay_by && <Countdown to={o.pay_by} text="Time left to pay" />}
      </div>
      <p>Your order goes to the restaurant by itself once you&apos;ve paid.</p>
      {unpaid && <p role="status" className="rounded-xl bg-lilac px-4 py-2.5 font-medium">No payment has arrived yet. If money left your account, don&apos;t pay again. We keep checking for you.</p>}
      <Problem>{error}</Problem>
      <Button disabled={busy} onClick={() => run(async () => { await openRazorpay(o, profile!.email); await check(); })}>{busy ? "Waiting for Razorpay…" : `Pay ${rupees(o.total_paise)}`}</Button>
      <Button look="plain" disabled={busy} onClick={() => run(() => check(1))}>I have paid, check again</Button>
    </Card>
  );
}

function PayByUpi({ o, onDone }: { o: Order; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const { data, error } = useLoad(`pay-${o.id}`, async () => {
    const pay = must(await supabase.from("vendor_payment").select("*").eq("vendor_id", o.vendor_id).single()) as Payment;
    const link = pay.upi_id ? upiLink({ upiId: pay.upi_id, payee: pay.payee_name || o.vendor_name, paise: o.total_paise, note: o.order_code }) : null;
    const [qr, photo] = await Promise.all([
      link ? QRCode.toDataURL(link, { width: 480, margin: 2, color: { dark: "#00105b", light: "#fcf9ec" } }) : null,
      pay.qr_path ? supabase.storage.from("qr").createSignedUrl(pay.qr_path, 1800) : null,
    ]);
    return { pay, link, qr, photo: photo?.data?.signedUrl ?? null };
  });
  if (!data) return error ? <Problem>{error}</Problem> : <p>Getting payment details…</p>;
  const { pay, link, qr, photo } = data;
  return (
    <Card className="grid gap-4">
      <div>
        <H2>Pay {rupees(o.total_paise)} to {pay.payee_name || o.vendor_name}</H2>
        {o.pay_by && <Countdown to={o.pay_by} text="Time left to pay" />}
      </div>
      {link && <a href={link} className={`${btn()} sm:hidden`}>Pay {rupees(o.total_paise)} in a UPI app</a>}
      {qr && (
        <figure className="grid justify-items-center gap-2 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- made in the browser */}
          <img src={qr} alt={`QR code to pay ${rupees(o.total_paise)}`} className="w-60 rounded-2xl" />
          <figcaption>Scan with any UPI app. The amount is already filled in.</figcaption>
          <a href={qr} download={`${o.order_code}-qr.png`} className="font-semibold text-iris underline">Save QR to pay from this phone</a>
        </figure>
      )}
      {pay.upi_id && (
        <p className="flex flex-wrap items-center gap-3">UPI ID: <strong className="break-all">{pay.upi_id}</strong>
          <Button look="quiet" onClick={() => void navigator.clipboard.writeText(pay.upi_id!).then(() => setCopied(true))}>{copied ? "Copied" : "Copy"}</Button></p>
      )}
      {photo && (
        <details open={!qr}>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Show the restaurant&apos;s own QR</summary>
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link */}
          <img src={photo} alt="The restaurant's payment QR code" className="mx-auto w-72 rounded-2xl" />
          <p>With this QR you type the amount yourself: <strong>{rupees(o.total_paise)}</strong></p>
        </details>
      )}
      <RefForm id={o.id} onDone={onDone} />
    </Card>
  );
}

function RefForm({ id, onDone }: { id: string; onDone: () => void }) {
  const [ref, setRef] = useState("");
  const { busy, error, run } = useAction();
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { await rpc("submit_upi_ref", { p_order: id, p_ref: ref }); onDone(); }); }}>
      <Field label="12-digit UPI reference number" value={ref} onChange={(e) => setRef(e.target.value)} inputMode="numeric" autoComplete="off" required
        hint='After paying, open the payment in your UPI app and look for "UTR" or "UPI Ref No".' />
      <Problem>{error}</Problem>
      <Button type="submit" look="good" disabled={busy}>{busy ? "Sending…" : "I have paid"}</Button>
    </form>
  );
}

function Rate({ o, ratings, onDone }: { o: Order; ratings: { menu_item_id: string; stars: number }[]; onDone: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Card className="grid gap-3">
      <H2>How was the food?</H2>
      {o.order_items.map((i) => {
        const given = ratings.find((r) => r.menu_item_id === i.menu_item_id)?.stars ?? 0;
        return (
          <div key={i.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>{i.item_name_snapshot}</span>
            <span role="group" aria-label={`Rate ${i.item_name_snapshot}`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" disabled={busy || given > 0} aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={given === n}
                  className={`size-11 text-3xl leading-none ${n <= given ? "text-navy" : "text-lilac"}`}
                  onClick={() => run(async () => { await rpc("rate_item", { p_order: o.id, p_item: i.menu_item_id, p_stars: n }); onDone(); })}>★</button>
              ))}
            </span>
          </div>
        );
      })}
      <Problem>{error}</Problem>
    </Card>
  );
}
