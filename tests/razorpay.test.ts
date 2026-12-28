import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "./db";

let d: Awaited<ReturnType<typeof makeDb>>;
let admin: string, owner: string, other: string, asha: string, ravi: string, shop: string;
let item: string, loc: { id: number; lat: number; lng: number };
const total = 2 * 8000 + 2000;

const reply = (path: string, status: number, content: unknown) =>
  d.sql("insert into extensions.replies values ($1,$2,$3) on conflict (path) do update set status = $2, content = $3", [path, status, JSON.stringify(content)]);
const save = (u: string, id = "rzp_test_abcdefgh1234", secret = "secretsecret12") => d.as(u, "select save_razorpay($1,$2,$3)", [shop, id, secret]);
const place = async (u = asha) => (await d.as<{ id: string }>(u, "select place_order($1,$2,'RAZORPAY',$3,'Room 1',$4,$5,'',$6) as id",
  [shop, JSON.stringify([{ id: item, qty: 2 }]), loc.id, loc.lat, loc.lng, randomUUID()]))[0].id;
const start = async (id: string, u = asha) => (await d.as<{ r: Record<string, unknown> }>(u, "select razorpay_start($1) r", [id]))[0].r;
const check = async (id: string, u = asha) => {
  await d.sql("update private.razorpay_orders set checked_at = now() - interval '1 hour'");
  return (await d.as<{ r: boolean }>(u, "select razorpay_check($1) r", [id]))[0].r;
};
const payments = (...p: object[]) => reply("/orders/order_1/payments", 200, { items: p });
const good = { id: "pay_1", status: "captured", amount: total, currency: "INR" };
const get = async (id: string) => (await d.sql("select status, payment_status, refund_status, refund_ref, razorpay_payment_id from orders where id = $1", [id]))[0];

beforeAll(async () => {
  d = await makeDb();
  await d.sql("insert into staff_invites (email, role) values ('boss@gmail.com', 'ADMIN')");
  admin = await d.signUp("boss@gmail.com");
  const v = await d.sql<{ id: string }>("select id from vendors where name in ('Tawa Junction', 'Dosa Dispatch') order by name desc");
  shop = v[0].id;
  await d.as(admin, "select add_staff('o1@gmail.com', 'OWNER', $1, 'One', null)", [shop]);
  await d.as(admin, "select add_staff('o2@gmail.com', 'OWNER', $1, 'Two', null)", [v[1].id]);
  owner = await d.signUp("o1@gmail.com");
  other = await d.signUp("o2@gmail.com");
  asha = await d.signUp("f1@pilani.bits-pilani.ac.in");
  ravi = await d.signUp("f2@pilani.bits-pilani.ac.in");
  for (const u of [asha, ravi]) await d.as(u, "select set_my_profile('Test Student', '9876500003')");
  [loc] = await d.sql<typeof loc>("select id, lat, lng from campus_locations where name = 'Ram Bhawan'");
  [{ id: item }] = await d.sql<{ id: string }>("select id from menu_items where vendor_id = $1 limit 1", [shop]);
  await d.sql("update menu_items set price_paise = 8000 where id = $1", [item]);
}, 60000);

beforeEach(async () => {
  await d.sql("delete from orders");
  await d.sql("delete from extensions.calls");
  await d.sql("delete from extensions.replies");
  await d.sql("update menu_items set is_available = true");
  await d.sql("update vendors set is_open = true, delivery_fee_paise = 2000");
  await reply("/orders?count=1", 200, {});
  await reply("/orders", 200, { id: "order_1" });
  await save(owner);
});

describe("razorpay keys", () => {
  it("lets only the shop or admin save keys, and only ones Razorpay accepts", async () => {
    await expect(save(other)).rejects.toThrow(/Not your/);
    await expect(save(asha)).rejects.toThrow(/Not your/);
    await expect(save(owner, "hello")).rejects.toThrow(/rzp_test_/);
    await expect(save(owner, "rzp_live_abcdefgh1234")).rejects.toThrow(/Only test keys/);
    await reply("/orders?count=1", 401, {});
    await expect(save(owner)).rejects.toThrow(/did not accept/);
    await d.sql("delete from extensions.replies");
    await expect(save(owner)).rejects.toThrow(/Could not reach/);
  });
  it("never shows the secret to anyone", async () => {
    for (const u of [admin, owner, asha])
      for (const q of ["select * from private.razorpay_keys", "select * from private.razorpay_orders", "select * from vault.decrypted_secrets", "select private.razorpay_settle(gen_random_uuid())"])
        await expect(d.as(u, q)).rejects.toThrow(/permission denied/);
    await expect(d.as(owner, "update vendors set razorpay_mode = 'live' where id = $1", [shop])).rejects.toThrow(/permission denied/);
  });
  it("can be turned off", async () => {
    await d.as(owner, "select turn_off_razorpay($1)", [shop]);
    await expect(place()).rejects.toThrow(/does not accept/);
  });
});

describe("paying with razorpay", () => {
  it("sends the order to the shop only after a real, full payment", async () => {
    const id = await place();
    expect(await get(id)).toMatchObject({ status: "AWAITING_PAYMENT", payment_status: "UNPAID" });
    expect(await start(id)).toEqual({ key_id: "rzp_test_abcdefgh1234", razorpay_order_id: "order_1", amount: total });
    await start(id);
    const made = await d.sql<{ auth: string; content: string }>("select auth, content from extensions.calls where uri like '%/v1/orders' and method = 'POST'");
    expect(made).toHaveLength(1);
    expect(JSON.parse(made[0].content)).toMatchObject({ amount: total, currency: "INR" });
    expect(made[0].auth).toBe(`Basic ${Buffer.from("rzp_test_abcdefgh1234:secretsecret12").toString("base64")}`);

    expect(await check(id)).toBe(false);
    await payments({ ...good, status: "failed" }, { ...good, amount: 100 }, { ...good, currency: "USD" }, { ...good, status: "created" });
    expect(await check(id)).toBe(false);
    expect((await get(id)).status).toBe("AWAITING_PAYMENT");
    await payments(good);
    expect(await check(id)).toBe(true);
    expect(await get(id)).toMatchObject({ status: "PLACED", payment_status: "CONFIRMED", razorpay_payment_id: "pay_1" });
    await d.as(owner, "select owner_set_status($1, 'ACCEPTED')", [id]);
    expect(await check(id)).toBe(true);
    expect((await get(id)).status).toBe("ACCEPTED");
  });
  it("won't start a payment for sold-out food", async () => {
    const id = await place();
    await d.as(owner, "update menu_items set is_available = false where id = $1", [item]);
    await expect(start(id)).rejects.toThrow(/just sold out/);
  });
  it("collects a payment that is only reserved", async () => {
    const id = await place();
    await start(id);
    await payments({ ...good, status: "authorized" });
    expect(await check(id)).toBe(false);
    await reply("/payments/pay_1/capture", 200, { status: "captured" });
    expect(await check(id)).toBe(true);
  });
  it("can't be faked with a UPI reference or by someone else", async () => {
    const id = await place();
    await expect(d.as(asha, "select submit_upi_ref($1, '123456789012')", [id])).rejects.toThrow(/not waiting/);
    await expect(start(id, ravi)).rejects.toThrow(/not found/);
    await expect(check(id, ravi)).rejects.toThrow(/not found/);
    await expect(d.as(asha, "update orders set payment_status = 'CONFIRMED' where id = $1", [id])).rejects.toThrow(/permission denied/);
  });
  it("finds a payment after the student closed the page, and returns late ones", async () => {
    const id = await place();
    await start(id);
    await payments(good);
    await d.sql("update private.razorpay_orders set checked_at = now() - interval '1 hour'");
    await d.sql("select private.razorpay_sweep()");
    expect((await get(id)).status).toBe("PLACED");
    expect((await d.sql("select is_test from orders where id = $1", [id]))[0].is_test).toBe(true);
    await d.as(asha, "select cancel_order($1)", [id]);
    expect(await get(id)).toMatchObject({ status: "CANCELLED", refund_status: "DUE" });

    await d.sql("delete from orders");
    const late = await place();
    await start(late);
    await d.as(asha, "select cancel_order($1)", [late]);
    await d.sql("update private.razorpay_orders set checked_at = now() - interval '1 hour'");
    await d.sql("select private.razorpay_sweep()");
    expect(await get(late)).toMatchObject({ status: "CANCELLED", payment_status: "CONFIRMED", refund_status: "DUE" });
  });
  it("refunds once, and only by the shop", async () => {
    const id = await place();
    await start(id);
    await payments(good);
    await check(id);
    await expect(d.as(owner, "select razorpay_refund($1)", [id])).rejects.toThrow(/No refund/);
    await d.as(owner, "select reject_sold_out($1, $2::uuid[])", [id, [item]]);
    for (const u of [other, asha]) await expect(d.as(u, "select razorpay_refund($1)", [id])).rejects.toThrow(/No refund/);
    await reply("/payments/pay_1/refund", 400, { error: { description: "Not enough balance" } });
    await expect(d.as(owner, "select razorpay_refund($1)", [id])).rejects.toThrow(/Not enough balance/);
    await reply("/payments/pay_1/refund", 200, { id: "rfnd_1" });
    await d.as(owner, "select razorpay_refund($1)", [id]);
    expect(await get(id)).toMatchObject({ refund_status: "DONE", refund_ref: "rfnd_1" });
    await expect(d.as(owner, "select razorpay_refund($1)", [id])).rejects.toThrow(/No refund/);
  });
});
