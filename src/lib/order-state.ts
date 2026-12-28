import type { Order, OrderStatus, Vendor } from "./types";

export const statusText: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "Waiting for payment",
  PLACED: "Waiting for the restaurant",
  ACCEPTED: "Accepted",
  PREPARING: "Being prepared",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  EXPIRED: "Timed out",
};

export const journey: OrderStatus[] = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
export const isRunning = (s: OrderStatus) => s === "AWAITING_PAYMENT" || (journey.includes(s) && s !== "DELIVERED");

export function paymentText(o: Order): string {
  if (o.refund_status === "DUE") return "Refund due";
  if (o.refund_status === "DONE") return `Refunded, ref ${o.refund_ref}`;
  if (o.payment_method === "CASH") return o.payment_status === "CONFIRMED" ? "Cash paid" : "Cash on delivery";
  if (o.payment_method === "RAZORPAY") return o.payment_status === "CONFIRMED" ? `Paid with Razorpay${o.is_test ? " (test, no real money)" : ""}` : "Razorpay, not paid";
  return { UNPAID: "UPI not paid", CLAIMED: "UPI, being checked", CONFIRMED: "Paid by UPI", NOT_RECEIVED: "UPI not received" }[o.payment_status];
}

export const isTakingOrders = (v: Vendor, now: number) =>
  v.is_open && !(v.paused_until && Date.parse(v.paused_until) > now);

export const stars = (r: { rating_sum: number; rating_count: number }) =>
  r.rating_count ? `★ ${(r.rating_sum / r.rating_count).toFixed(1)} (${r.rating_count})` : "New";

export const clock = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Today's date in Pilani as YYYY-MM-DD. */
export const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
