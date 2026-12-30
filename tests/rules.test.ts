import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "./db";

type Db = Awaited<ReturnType<typeof makeDb>>;
type Order = Record<string, unknown> & { status: string; payment_status: string; refund_status: string; total_paise: number };
let d: Db;
let admin: string, owner: string, owner2: string, rider: string, rider2: string, asha: string, ravi: string, guest: string;
let shop: string, shop2: string, loc: { id: number; lat: number; lng: number };
let items: { id: string; name: string; price_paise: number }[];

beforeAll(async () => {
  d = await makeDb();
  await d.sql("insert into staff_invites (email, role) values ('boss@gmail.com', 'ADMIN')");
  admin = await d.signUp("Boss@gmail.com");
  [{ id: shop }] = await d.sql<{ id: string }>("select id from vendors where name = 'Tawa Junction'");
  [{ id: shop2 }] = await d.sql<{ id: string }>("select id from vendors where name = 'Dosa Dispatch'");
  await d.as(admin, "select add_staff('Owner@gmail.com', 'OWNER', $1, 'Owner One', '9876543210')", [shop]);
  await d.as(admin, "select add_staff('owner2@gmail.com', 'OWNER', $1, 'Owner Two', null)", [shop2]);
  owner = await d.signUp("owner@gmail.com");
  owner2 = await d.signUp("owner2@gmail.com");
  await d.as(owner, "select add_staff('rider@gmail.com', 'RIDER', $1, 'Rider One', '9876500001')", [shop]);
  await d.as(owner2, "select add_staff('rider2@gmail.com', 'RIDER', $1, 'Rider Two', '9876500002')", [shop2]);
  for (const e of ["rider@gmail.com", "rider2@gmail.com"]) await d.as(admin, "select approve_staff($1)", [e]);
  rider = await d.signUp("rider@gmail.com");
  rider2 = await d.signUp("rider2@gmail.com");
  asha = await d.signUp("f20260001@pilani.bits-pilani.ac.in");
  ravi = await d.signUp("f20260002@pilani.bits-pilani.ac.in");
  guest = await d.signUp("stranger@gmail.com");
  for (const u of [asha, ravi]) await d.as(u, "select set_my_profile('Test Student', '+91 98765 00003')");
  for (const [o, s] of [[owner, shop], [owner2, shop2]])
    await d.as(o, "insert into vendor_payment (vendor_id, upi_id, payee_name) values ($1, 'shop@upi', 'Shop')", [s]);
  [loc] = await d.sql<typeof loc>("select id, lat, lng from campus_locations where name = 'Ram Bhawan'");
  items = await d.sql("select id, name, price_paise from menu_items where vendor_id = $1 order by price_paise desc", [shop]);
}, 60000);

beforeEach(async () => {
  await d.sql("delete from orders");
  await d.sql("update vendors set is_open = true, paused_until = null");
});

type Opt = { key?: string; cart?: unknown; vendor?: string; lat?: number; detail?: string };
const place = async (u: string, method = "CASH", o: Opt = {}) => {
  const cart = o.cart ?? [{ id: items[0].id, qty: 2 }];
  const [r] = await d.as<{ id: string }>(u, "select place_order($1,$2,$3::pay_method,$4,$5,$6,$7,'',$8) as id",
    [o.vendor ?? shop, JSON.stringify(cart), method, loc.id, o.detail ?? "Room 101", o.lat ?? loc.lat, loc.lng, o.key ?? randomUUID()]);
  return r.id;
};
const get = async (id: string) => (await d.sql<Order>("select * from orders where id = $1", [id]))[0];
const move = (u: string, id: string, to: string, reason: string | null = null, paid: boolean | null = null) =>
  d.as(u, "select owner_set_status($1, $2::order_status, $3, $4)", [id, to, reason, paid]);
const pinOf = async (id: string) => (await d.sql<{ pin: string }>("select pin from order_secrets where order_id = $1", [id]))[0].pin;
const finish = async (u: string, id: string, pin: string, cash = true) =>
  (await d.as<{ r: { ok: boolean; tries_left: number } }>(u, "select complete_with_pin($1, $2, $3) as r", [id, pin, cash]))[0].r;
const outForDelivery = async (method = "CASH") => {
  const id = await place(asha, method);
  if (method === "UPI") await d.as(asha, "select submit_upi_ref($1, '123456789012')", [id]);
  await move(owner, id, "ACCEPTED", null, true);
  await d.as(owner, "select assign_rider($1, $2)", [id, rider]);
  await move(owner, id, "PREPARING");
  await move(owner, id, "OUT_FOR_DELIVERY");
  return id;
};

describe("accounts", () => {
  it("gives each person the right role", async () => {
    const rows = await d.sql<{ id: string; role: string }>("select id, role from profiles");
    const role = Object.fromEntries(rows.map((r) => [r.id, r.role]));
    expect([admin, owner, rider, asha, guest].map((u) => role[u])).toEqual(["ADMIN", "OWNER", "RIDER", "USER", "GUEST"]);
  });
  it("ignores an unverified email, even the admin's", async () => {
    const fake = await d.signUp("later@gmail.com", false);
    expect(await d.sql("select 1 from profiles where id = $1", [fake])).toHaveLength(0);
  });
  it("does not accept lookalike domains", async () => {
    const u = await d.signUp("x@pilani.bits-pilani.ac.in.evil.com");
    expect((await d.sql<{ role: string }>("select role from profiles where id=$1", [u]))[0].role).toBe("GUEST");
  });
  it("stops people changing their own role", async () => {
    await expect(d.as(asha, "update profiles set role = 'ADMIN'")).rejects.toThrow(/permission denied/);
    await expect(d.as(asha, "select add_staff('a@b.com', 'ADMIN', null, '', null)")).rejects.toThrow(/not allowed/);
    await expect(d.as(owner, "select add_staff('a@b.com', 'OWNER', $1, '', null)", [shop])).rejects.toThrow(/not allowed/);
    await expect(d.as(owner, "select add_staff('a@b.com', 'RIDER', $1, 'x', '9876543210')", [shop2])).rejects.toThrow(/not allowed/);
    await expect(d.as(asha, "select private.sync_profile($1, 'boss@gmail.com', 'x')", [asha])).rejects.toThrow(/permission denied/);
  });
  it("removes a rider's access", async () => {
    const [{ id }] = [{ id: await d.signUp("temp@gmail.com") }];
    await d.as(owner, "select add_staff('temp@gmail.com', 'RIDER', $1, 'Temp', '9876500009')", [shop]);
    await d.as(admin, "select approve_staff('temp@gmail.com')");
    expect((await d.sql<{ role: string }>("select role from profiles where id=$1", [id]))[0].role).toBe("RIDER");
    await d.as(owner, "select remove_staff('temp@gmail.com')");
    expect((await d.sql<{ role: string }>("select role from profiles where id=$1", [id]))[0].role).toBe("GUEST");
  });
});

describe("rider approval", () => {
  const roleOf = async (id: string) => (await d.sql<{ role: string; vendor_id: string | null }>("select role, vendor_id from profiles where id=$1", [id]))[0];
  const waits = async (u: string) => (await d.as<{ w: boolean }>(u, "select waiting_for_approval() as w"))[0].w;
  it("gives a shop's rider nothing until the admin approves", async () => {
    await d.as(owner, "select add_staff('new@gmail.com', 'RIDER', $1, 'New', '9876500011')", [shop]);
    const id = await d.signUp("new@gmail.com");
    expect(await roleOf(id)).toEqual({ role: "GUEST", vendor_id: null });
    expect(await waits(id)).toBe(true);
    expect(await waits(guest)).toBe(false);
    const order = await place(asha);
    await move(owner, order, "ACCEPTED");
    await expect(d.as(owner, "select assign_rider($1, $2)", [order, id])).rejects.toThrow(/does not work/);
    for (const u of [owner, id, asha]) await expect(d.as(u, "select approve_staff('new@gmail.com')")).rejects.toThrow(/Admins/);
    await expect(d.as(owner, "update staff_invites set approved = true")).rejects.toThrow(/permission denied/);
    await d.as(admin, "select approve_staff('New@gmail.com')");
    expect(await roleOf(id)).toEqual({ role: "RIDER", vendor_id: shop });
    expect(await waits(id)).toBe(false);
    await d.as(owner, "select assign_rider($1, $2)", [order, id]);
    await move(owner, order, "CANCELLED", "Test over");
    // Adding them again needs a new approval.
    await d.as(owner, "select remove_staff('new@gmail.com')");
    await d.as(owner, "select add_staff('new@gmail.com', 'RIDER', $1, 'New', '9876500011')", [shop]);
    expect((await roleOf(id)).role).toBe("GUEST");
    await d.as(admin, "select remove_staff('new@gmail.com')");
    expect(await waits(id)).toBe(false);
  });
  it("lets a student keep ordering while they wait, and needs no approval for the admin's own riders", async () => {
    await d.as(owner, "select add_staff('f20260002@pilani.bits-pilani.ac.in', 'RIDER', $1, 'Ravi', '9876500012')", [shop]);
    expect((await roleOf(ravi)).role).toBe("USER");
    await d.as(admin, "select remove_staff('f20260002@pilani.bits-pilani.ac.in')");
    await d.as(admin, "select add_staff('mine@gmail.com', 'RIDER', $1, 'Mine', '9876500013')", [shop]);
    expect((await roleOf(await d.signUp("mine@gmail.com"))).role).toBe("RIDER");
    await d.as(admin, "select remove_staff('mine@gmail.com')");
  });
});

describe("misuse", () => {
  it("never lets a shop change or read a student's details", async () => {
    const row = async () => (await d.sql("select full_name, phone from profiles where id=$1", [ravi]))[0];
    const before = await row();
    await d.as(owner, "select add_staff('f20260002@pilani.bits-pilani.ac.in', 'RIDER', $1, 'Hacked', '9999999999')", [shop]);
    await d.as(admin, "select approve_staff('f20260002@pilani.bits-pilani.ac.in')");
    expect(await row()).toEqual(before);
    expect(await d.as(owner, "select phone from profiles where id=$1", [ravi])).toHaveLength(0);
    const id = await place(asha);
    await move(owner, id, "ACCEPTED");
    await d.as(owner, "select assign_rider($1, $2)", [id, ravi]);
    expect(await get(id)).toMatchObject({ rider_name: "Hacked", rider_phone: "9999999999" });
    await move(owner, id, "CANCELLED", "Test over");
    await d.as(owner, "select remove_staff('f20260002@pilani.bits-pilani.ac.in')");
    expect(await row()).toEqual(before);
  });
  it("slows down prank orders", async () => {
    for (let i = 0; i < 3; i++) await d.as(asha, "select cancel_order($1)", [await place(asha)]);
    await expect(place(asha)).rejects.toThrow(/cancelled 3 orders/);
    await place(ravi);
    await d.sql("delete from orders");
    for (const ref of ["100000000001", "100000000002", "100000000003"]) {
      const id = await place(asha, "UPI");
      await d.as(asha, "select submit_upi_ref($1, $2)", [id, ref]);
      await move(owner, id, "REJECTED", null, false);
    }
    await expect(place(asha, "UPI")).rejects.toThrow(/could not find 3/);
    await place(asha);
  });
  it("lets only the admin block a student", async () => {
    for (const u of [asha, owner]) await expect(d.as(u, "select admin_set_blocked($1, true)", [ravi])).rejects.toThrow(/Admins/);
    await d.as(admin, "select admin_set_blocked($1, true)", [ravi]);
    await expect(place(ravi)).rejects.toThrow(/contact the admin/);
    await d.as(admin, "select admin_set_blocked($1, false)", [ravi]);
    await place(ravi);
  });
  it("refuses a total the student wasn't shown", async () => {
    const total = items[0].price_paise * 2 + 2000;
    const go = (expected: number) => d.as(asha, "select place_order($1,$2,'CASH',$3,'R',$4,$5,'',$6,$7)",
      [shop, JSON.stringify([{ id: items[0].id, qty: 2 }]), loc.id, loc.lat, loc.lng, randomUUID(), expected]);
    await expect(go(total - 100)).rejects.toThrow(/price has changed/);
    await go(total);
  });
});

describe("placing an order", () => {
  it("calculates the total itself and copies prices", async () => {
    const id = await place(asha);
    const o = await get(id);
    expect(o.total_paise).toBe(items[0].price_paise * 2 + 2000);
    expect(o.order_code).toMatch(/^ORD-\d{4,}$/);
    await d.as(owner, "update menu_items set price_paise = 9900 where id = $1", [items[0].id]);
    expect((await d.sql("select unit_price_paise from order_items where order_id=$1", [id]))[0].unit_price_paise).toBe(items[0].price_paise);
    await d.as(owner, "update menu_items set price_paise = $2 where id = $1", [items[0].id, items[0].price_paise]);
  });
  it("needs a BITS email and a phone number", async () => {
    await expect(place(guest)).rejects.toThrow(/student emails/);
    await d.sql("update profiles set phone = null where id = $1", [ravi]);
    await expect(place(ravi)).rejects.toThrow(/phone number/);
    await expect(d.as(ravi, "select set_my_profile('Ravi', '12345')")).rejects.toThrow(/10-digit/);
    await d.as(ravi, "select set_my_profile('Ravi', '09876500004')");
    await place(ravi);
  });
  it("makes one order from a double tap", async () => {
    const key = randomUUID();
    expect(await place(asha, "CASH", { key })).toBe(await place(asha, "CASH", { key }));
  });
  it("refuses bad carts", async () => {
    const chai = items.find((i) => i.name === "Masala chai")!;
    const other = (await d.sql<{ id: string }>("select id from menu_items where vendor_id=$1 limit 1", [shop2]))[0].id;
    await expect(place(asha, "CASH", { cart: [{ id: chai.id, qty: 1 }] })).rejects.toThrow(/minimum order here is ₹100\./);
    await expect(place(asha, "CASH", { cart: [] })).rejects.toThrow(/empty/);
    await expect(place(asha, "CASH", { cart: [{ id: items[0].id, qty: -5 }] })).rejects.toThrow(/1 to 20/);
    await expect(place(asha, "CASH", { cart: [{ id: items[0].id }] })).rejects.toThrow(/1 to 20/);
    await expect(place(asha, "CASH", { cart: [{ id: items[0].id, qty: 2 }, { id: other, qty: 1 }] })).rejects.toThrow(/sold out/);
    await expect(place(asha, "CASH", { cart: [{ id: items[0].id, qty: 2 }, { id: items[0].id, qty: 2 }] })).rejects.toThrow(/twice/);
    await d.as(owner, "update menu_items set is_available = false where id = $1", [items[0].id]);
    await expect(place(asha)).rejects.toThrow(/sold out/);
    await d.as(owner, "update menu_items set is_available = true where id = $1", [items[0].id]);
  });
  it("refuses closed shops, paused shops and far-away pins", async () => {
    await expect(place(asha, "CASH", { lat: 28.5 })).rejects.toThrow(/too far/);
    await d.as(owner, "update vendors set paused_until = now() + interval '15 minutes' where id = $1", [shop]);
    await expect(place(asha)).rejects.toThrow(/not taking orders/);
    await d.as(owner, "update vendors set paused_until = null, is_open = false where id = $1", [shop]);
    await expect(place(asha)).rejects.toThrow(/not taking orders/);
  });
  it("limits running cash orders", async () => {
    await place(asha); await place(asha);
    await expect(place(asha)).rejects.toThrow(/2 cash orders/);
  });
});

describe("the journey of an order", () => {
  it("lets the admin deliver personally, and nobody else hand it to them", async () => {
    const id = await place(asha);
    await move(owner, id, "ACCEPTED");
    await expect(d.as(owner, "select assign_rider($1, $2)", [id, admin])).rejects.toThrow(/does not work/);
    await expect(d.as(admin, "select assign_rider($1, $2)", [id, asha])).rejects.toThrow(/does not work/);
    await d.as(admin, "select assign_rider($1, $2)", [id, admin]);
    await move(admin, id, "PREPARING");
    await move(admin, id, "OUT_FOR_DELIVERY");
    const send = (u: string) => d.as(u, "insert into realtime.messages (extension) values ('broadcast')", [], `track:${id}`);
    await send(admin);
    await expect(send(rider)).rejects.toThrow(/row-level security/);
    await expect(finish(rider, id, await pinOf(id))).rejects.toThrow(/not found/);
    expect((await finish(admin, id, await pinOf(id))).ok).toBe(true);
  });
  it("cash: placed to delivered, only in order", async () => {
    const id = await place(asha);
    await expect(move(owner, id, "PREPARING")).rejects.toThrow(/can't move/);
    await expect(move(owner, id, "DELIVERED")).rejects.toThrow(/can't move/);
    await move(owner, id, "ACCEPTED");
    await expect(move(owner, id, "ACCEPTED")).rejects.toThrow(/can't move/);
    await move(owner, id, "PREPARING");
    await expect(move(owner, id, "OUT_FOR_DELIVERY")).rejects.toThrow(/rider first/);
    await expect(d.as(owner, "select assign_rider($1, $2)", [id, rider2])).rejects.toThrow(/does not work/);
    await d.as(owner, "select assign_rider($1, $2)", [id, rider]);
    await move(owner, id, "OUT_FOR_DELIVERY");
    const pin = await pinOf(id);
    await expect(finish(rider2, id, pin)).rejects.toThrow(/not found/);
    await expect(finish(rider, id, pin, false)).rejects.toThrow(/cash first/);
    expect((await finish(rider, id, pin)).ok).toBe(true);
    expect(await get(id)).toMatchObject({ status: "DELIVERED", payment_status: "CONFIRMED" });
    await d.as(asha, "select rate_item($1, $2, 4)", [id, items[0].id]);
    await d.as(asha, "select rate_item($1, $2, 1)", [id, items[0].id]);
    expect((await d.sql("select rating_sum, rating_count from menu_items where id=$1", [items[0].id]))[0]).toEqual({ rating_sum: 4, rating_count: 1 });
    const today = (await d.sql<{ t: string }>("select (now() at time zone 'Asia/Kolkata')::date::text t"))[0].t;
    const [cash] = await d.as(owner, "select * from rider_cash_summary($1, $2::date)", [shop, today]);
    expect(Number(cash.cash_paise)).toBe((await get(id)).total_paise);
    await expect(d.as(owner2, "select * from rider_cash_summary($1, $2::date)", [shop, today])).rejects.toThrow(/Not your/);
    expect(await d.as(admin, "select * from admin_day_totals($1::date)", [today])).toHaveLength(5);
    await expect(d.as(owner, "select * from admin_day_totals($1::date)", [today])).rejects.toThrow(/Admins/);
  });
  it("UPI: the shop must confirm the money before accepting", async () => {
    const id = await place(asha, "UPI");
    expect((await get(id)).status).toBe("AWAITING_PAYMENT");
    await expect(move(owner, id, "ACCEPTED", null, true)).rejects.toThrow(/can't move/);
    await expect(d.as(asha, "select submit_upi_ref($1, 'hello')", [id])).rejects.toThrow(/12-digit/);
    await expect(d.as(ravi, "select submit_upi_ref($1, '123456789012')", [id])).rejects.toThrow(/not found/);
    await d.as(asha, "select submit_upi_ref($1, '1234 5678 9012')", [id]);
    await expect(move(owner, id, "ACCEPTED")).rejects.toThrow(/Check that the money/);
    await move(owner, id, "ACCEPTED", null, true);
    expect(await get(id)).toMatchObject({ status: "ACCEPTED", payment_status: "CONFIRMED" });
    const again = await place(ravi, "UPI");
    await expect(d.as(ravi, "select submit_upi_ref($1, '123456789012')", [again])).rejects.toThrow(/already used/);
  });
  it("tracks refunds", async () => {
    const claim = async (ref: string) => { const id = await place(asha, "UPI"); await d.as(asha, "select submit_upi_ref($1, $2)", [id, ref]); return id; };
    const unpaid = await claim("111111111111");
    await move(owner, unpaid, "REJECTED", "Payment not received", false);
    expect(await get(unpaid)).toMatchObject({ payment_status: "NOT_RECEIVED", refund_status: "NONE" });
    const paid = await claim("222222222222");
    await d.as(owner, "select reject_sold_out($1, $2::uuid[])", [paid, [items[0].id]]);
    await d.sql("update menu_items set is_available = true");
    expect((await get(paid)).refund_status).toBe("DUE");
    await expect(d.as(owner2, "select mark_refunded($1, '333344445555')", [paid])).rejects.toThrow(/No refund/);
    await d.as(owner, "select mark_refunded($1, '333344445555')", [paid]);
    expect((await get(paid)).refund_status).toBe("DONE");
    const accepted = await claim("444444444444");
    await move(owner, accepted, "ACCEPTED", null, true);
    await move(owner, accepted, "CANCELLED", "Ran out of gas", false);
    expect(await get(accepted)).toMatchObject({ payment_status: "CONFIRMED", refund_status: "DUE" });
    const mine = await claim("555555555555");
    await d.as(asha, "select cancel_order($1)", [mine]);
    expect((await get(mine)).refund_status).toBe("DUE");
  });
  it("never times out a placed order, only an unpaid one", async () => {
    const cash = await place(asha);
    const claimed = await place(asha, "UPI");
    await d.as(asha, "select submit_upi_ref($1, '666666666666')", [claimed]);
    const unpaid = await place(asha, "UPI");
    await d.sql("update orders set created_at = now() - interval '3 hours', placed_at = placed_at - interval '3 hours', pay_by = now() - interval '1 second'");
    await d.sql("select private.expire_orders()");
    expect((await get(claimed)).status).toBe("PLACED");
    expect(await get(unpaid)).toMatchObject({ status: "EXPIRED", refund_status: "NONE" });
    await move(owner, cash, "ACCEPTED");
    await d.as(asha, "select submit_upi_ref($1, '777777777777')", [unpaid]);
    expect(await get(unpaid)).toMatchObject({ status: "EXPIRED", refund_status: "DUE" });
  });
  it("lets the shop reject only sold-out food, and updates its menu", async () => {
    const id = await place(asha, "UPI");
    await d.as(asha, "select submit_upi_ref($1, '888888888888')", [id]);
    const reject = (u: string, list: string[]) => d.as(u, "select reject_sold_out($1, $2::uuid[])", [id, list]);
    await expect(move(owner, id, "REJECTED", "Too busy")).rejects.toThrow(/only if something in it is sold out/);
    await expect(reject(owner2, [items[0].id])).rejects.toThrow(/not found/);
    await expect(reject(asha, [items[0].id])).rejects.toThrow(/not found/);
    await expect(reject(owner, [items[1].id])).rejects.toThrow(/Choose what/);
    await reject(owner, [items[0].id]);
    expect(await get(id)).toMatchObject({ status: "REJECTED", refund_status: "DUE", end_reason: `Sold out: ${items[0].name}` });
    await expect(place(ravi)).rejects.toThrow(/sold out/);
    await expect(reject(owner, [items[0].id])).rejects.toThrow(/already been answered/);
    await d.sql("update menu_items set is_available = true");
    const cash = await place(ravi);
    await expect(move(owner, cash, "REJECTED", "No", false)).rejects.toThrow(/only if something/);
  });
  it("can end a delivery when the student doesn't turn up", async () => {
    const id = await outForDelivery("UPI");
    await expect(move(owner2, id, "CANCELLED", "No show")).rejects.toThrow(/not found/);
    await expect(move(owner, id, "CANCELLED")).rejects.toThrow(/reason/);
    await move(owner, id, "CANCELLED", "Student did not answer");
    expect(await get(id)).toMatchObject({ status: "CANCELLED", refund_status: "DUE" });
    await expect(finish(rider, id, await pinOf(id))).rejects.toThrow(/not out for delivery/);
    const cash = await outForDelivery();
    await move(admin, cash, "CANCELLED", "No show");
    expect((await get(cash)).refund_status).toBe("NONE");
  });
  it("closes a refund only when the claimed money never came", async () => {
    const id = await place(asha, "UPI");
    await d.as(asha, "select submit_upi_ref($1, '999999999999')", [id]);
    await d.as(asha, "select cancel_order($1)", [id]);
    for (const u of [owner2, asha]) await expect(d.as(u, "select dismiss_refund($1)", [id])).rejects.toThrow();
    await d.as(owner, "select dismiss_refund($1)", [id]);
    expect(await get(id)).toMatchObject({ payment_status: "NOT_RECEIVED", refund_status: "NONE" });
    const real = await outForDelivery("UPI");
    await move(owner, real, "CANCELLED", "No show");
    await expect(d.as(owner, "select dismiss_refund($1)", [real])).rejects.toThrow(/already confirmed/);
  });
  it("warns before paying for sold-out food or a paused shop", async () => {
    const id = await place(asha, "UPI");
    const why = async (u = asha) => (await d.as<{ r: string | null }>(u, "select why_not_pay($1) r", [id]))[0].r;
    expect(await why()).toBeNull();
    await expect(why(ravi)).rejects.toThrow(/not found/);
    await d.as(owner, "update menu_items set is_available = false where id = $1", [items[0].id]);
    expect(await why()).toMatch(/just sold out/);
    await d.as(owner, "update menu_items set is_available = true where id = $1", [items[0].id]);
    await expect(d.as(owner2, "select pause_shop($1)", [shop])).rejects.toThrow(/Not your/);
    await d.as(owner, "select pause_shop($1)", [shop]);
    expect(await why()).toMatch(/stopped taking orders/);
    await expect(place(ravi)).rejects.toThrow(/not taking orders/);
  });
  it("lets a student cancel only before the shop accepts", async () => {
    const id = await place(asha);
    await expect(d.as(ravi, "select cancel_order($1)", [id])).rejects.toThrow();
    await move(owner, id, "ACCEPTED");
    await expect(d.as(asha, "select cancel_order($1)", [id])).rejects.toThrow(/already started/);
  });
  it("locks the PIN after 5 wrong tries until the shop resets it", async () => {
    const id = await outForDelivery();
    const pin = await pinOf(id);
    const wrong = pin === "0000" ? "1111" : "0000";
    for (const left of [4, 3, 2, 1, 0]) expect(await finish(rider, id, wrong)).toEqual({ ok: false, tries_left: left });
    expect((await finish(rider, id, pin)).ok).toBe(false);
    await expect(d.as(rider, "select reset_pin($1)", [id])).rejects.toThrow(/not found/);
    await d.as(owner, "select reset_pin($1)", [id]);
    expect((await finish(rider, id, await pinOf(id))).ok).toBe(true);
  });
});

describe("privacy", () => {
  it("shows an order only to the people in it", async () => {
    const id = await outForDelivery();
    const sees = async (u: string | null, table: string, col = "order_id") =>
      u ? (await d.as(u, `select * from ${table} where ${col} = $1`, [id])).length : 0;
    for (const u of [asha, owner, rider, admin]) {
      expect(await sees(u, "orders", "id")).toBe(1);
      expect(await sees(u, "order_items")).toBe(1);
    }
    for (const u of [ravi, owner2, rider2, guest]) {
      expect(await sees(u, "orders", "id")).toBe(0);
      expect(await sees(u, "order_items")).toBe(0);
    }
    expect(await sees(asha, "order_secrets")).toBe(1);
    for (const u of [ravi, owner, rider, owner2, rider2, admin]) expect(await sees(u, "order_secrets")).toBe(0);
    await expect(d.as(null, "select * from orders")).rejects.toThrow(/permission denied/);
    await d.sql("update orders set status='DELIVERED', delivered_at = now() - interval '2 days' where id=$1", [id]);
    expect(await sees(rider, "orders", "id")).toBe(0);
  });
  it("hides profiles and staff lists", async () => {
    expect(await d.as(asha, "select * from profiles")).toHaveLength(1);
    expect(await d.as(asha, "select * from staff_invites")).toHaveLength(0);
    const seen = await d.as<{ email: string }>(owner, "select email from profiles order by email");
    expect(seen.map((p) => p.email)).toEqual(["owner@gmail.com"]);
    expect(await d.as(owner, "select * from shop_riders($1)", [shop])).toEqual([{ id: rider, email: "rider@gmail.com" }]);
    await expect(d.as(owner2, "select * from shop_riders($1)", [shop])).rejects.toThrow(/Not your/);
  });
  it("shows a UPI ID only while paying that shop", async () => {
    expect(await d.as(asha, "select * from vendor_payment")).toHaveLength(0);
    await place(asha, "UPI");
    expect(await d.as(asha, "select * from vendor_payment")).toHaveLength(1);
    expect(await d.as(ravi, "select * from vendor_payment")).toHaveLength(0);
  });
  it("lets the live location reach only that order's people, only on the way", async () => {
    const id = await outForDelivery();
    const topic = `track:${id}`;
    const send = (u: string) => d.as(u, "insert into realtime.messages (extension, payload) values ('broadcast', '{}')", [], topic);
    await send(rider);
    for (const u of [asha, owner, rider2, ravi]) await expect(send(u)).rejects.toThrow(/row-level security/);
    const hears = async (u: string) => (await d.as(u, "select * from realtime.messages", [], topic)).length > 0;
    for (const u of [asha, owner, rider, admin]) expect(await hears(u)).toBe(true);
    for (const u of [ravi, owner2, rider2, guest]) expect(await hears(u)).toBe(false);
    await finish(rider, id, await pinOf(id));
    expect(await hears(asha)).toBe(false);
    await expect(send(rider)).rejects.toThrow(/row-level security/);
  });
  it("blocks direct writes and other shops' menus", async () => {
    const id = await place(asha);
    for (const u of [asha, owner, admin]) await expect(d.as(u, "update orders set total_paise = 1 where id=$1", [id])).rejects.toThrow(/permission denied/);
    await expect(d.as(asha, "insert into menu_items (vendor_id, name, price_paise) values ($1, 'Free food', 100)", [shop])).rejects.toThrow(/row-level security/);
    await d.as(owner2, "update menu_items set price_paise = 100 where vendor_id = $1", [shop]);
    expect((await d.sql("select price_paise from menu_items where id=$1", [items[0].id]))[0].price_paise).toBe(items[0].price_paise);
    await expect(d.as(owner, "update vendors set rating_sum = 500 where id=$1", [shop])).rejects.toThrow(/permission denied/);
    await d.as(owner2, "update vendor_payment set upi_id = 'thief@upi' where vendor_id = $1", [shop]);
    expect((await d.sql("select upi_id from vendor_payment where vendor_id=$1", [shop]))[0].upi_id).toBe("shop@upi");
    await expect(d.as(owner2, "insert into storage.objects (bucket_id, name) values ('qr', $1)", [`${shop}/qr.png`])).rejects.toThrow(/row-level security/);
    await d.as(owner, "insert into storage.objects (bucket_id, name) values ('qr', $1)", [`${shop}/qr.png`]);
    expect(await d.as(ravi, "select * from storage.objects")).toHaveLength(0);
  });
});
