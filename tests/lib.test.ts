import { expect, it } from "vitest";
import { distanceText, metresBetween, readPoint } from "../src/lib/geo";
import { rupees } from "../src/lib/money";
import { upiLink } from "../src/lib/upi";

it("formats money", () => {
  expect([rupees(10000), rupees(12550), rupees(12345600)]).toEqual(["₹100", "₹125.50", "₹1,23,456"]);
});
it("builds a UPI link with the exact amount", () => {
  expect(upiLink({ upiId: "shop@upi", payee: "Tom & Co", paise: 18050, note: "ORD-1042" })).toBe(
    "upi://pay?pa=shop@upi&pn=Tom%20%26%20Co&am=180.50&cu=INR&tn=ORD-1042");
});
it("measures distance and rejects bad locations", () => {
  const m = metresBetween({ lat: 28.36404, lng: 75.58694 }, { lat: 28.35741, lng: 75.58554 });
  expect(m).toBeGreaterThan(700);
  expect(m).toBeLessThan(800);
  expect(distanceText(1234)).toBe("1.2 km");
  expect([readPoint({ lat: "28", lng: 75 }), readPoint(null), readPoint({ lat: 200, lng: 0 }), readPoint({ lat: NaN, lng: 0 })]).toEqual([null, null, null, null]);
});
