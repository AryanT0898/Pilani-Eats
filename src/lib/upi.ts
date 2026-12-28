/** Standard UPI link. Phones open it in GPay, PhonePe and similar; as a QR it fills in the amount. */
export function upiLink(p: { upiId: string; payee: string; paise: number; note: string }): string {
  const q = [
    ["pa", p.upiId],
    ["pn", p.payee],
    ["am", (p.paise / 100).toFixed(2)],
    ["cu", "INR"],
    ["tn", p.note],
  ].map(([k, v]) => `${k}=${encodeURIComponent(v).replace("%40", "@")}`);
  return `upi://pay?${q.join("&")}`;
}
