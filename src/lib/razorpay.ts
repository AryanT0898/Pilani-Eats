import { rpc } from "./supabase";
import type { Order } from "./types";

type Options = Record<string, unknown>;
declare global {
  interface Window {
    Razorpay?: new (options: Options) => { open: () => void };
  }
}

/** Razorpay's own payment window, loaded only when someone pays with it. */
const loadScript = () =>
  new Promise<void>((done, fail) => {
    if (window.Razorpay) return done();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => done();
    s.onerror = () => {
      s.remove();
      fail(new Error("Razorpay didn't load. Check your internet and try again."));
    };
    document.head.append(s);
  });

/** Opens the window and finishes when it closes. Whether the money arrived is decided by `checkPayment`. */
export async function openRazorpay(o: Order, email: string) {
  const [start] = await Promise.all([
    rpc<{ key_id: string; razorpay_order_id: string; amount: number }>("razorpay_start", { p_order: o.id }),
    loadScript(),
  ]);
  await new Promise<void>((closed) => {
    new window.Razorpay!({
      key: start.key_id,
      order_id: start.razorpay_order_id,
      amount: start.amount,
      currency: "INR",
      name: o.vendor_name,
      description: o.order_code,
      prefill: { name: o.customer_name, email, contact: `+91${o.customer_phone}` },
      theme: { color: "#00105b" },
      handler: () => closed(),
      modal: { ondismiss: () => closed() },
    }).open();
  });
}

/** The database asks Razorpay. A payment can take a few seconds to show, so ask a few times. */
export async function checkPayment(orderId: string, tries = 4): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, 2500));
    if (await rpc<boolean>("razorpay_check", { p_order: orderId })) return true;
  }
  return false;
}
