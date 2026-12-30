import type { Dish } from "@/components/DishArt";

export type Role = "GUEST" | "USER" | "OWNER" | "RIDER" | "ADMIN";
export type OrderStatus =
  | "AWAITING_PAYMENT" | "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY"
  | "DELIVERED" | "REJECTED" | "CANCELLED" | "EXPIRED";
export type PayMethod = "UPI" | "CASH" | "RAZORPAY";

export type Profile = { id: string; email: string; full_name: string; phone: string | null; role: Role; vendor_id: string | null; is_blocked: boolean };

export type Vendor = {
  id: string; name: string; serves: string; phone: string | null; is_pure_veg: boolean; image_path: string | null;
  art: Dish; color: string; is_active: boolean; is_open: boolean; paused_until: string | null;
  delivery_fee_paise: number; min_order_paise: number; eta_min: number; eta_max: number;
  allow_cash: boolean; allow_upi: boolean; razorpay_mode: "test" | "live" | null; rating_sum: number; rating_count: number;
};

export type MenuItem = {
  id: string; vendor_id: string; name: string; description: string; category: string; price_paise: number;
  is_veg: boolean; is_available: boolean; is_deleted: boolean; image_path: string | null; art: Dish | null;
  rating_sum: number; rating_count: number;
};

export type Place = { id: number; name: string; kind: string; lat: number; lng: number };
export type Address = { id: string; label: string; location_id: number; detail: string; lat: number; lng: number };
export type Payment = { vendor_id: string; upi_id: string | null; payee_name: string | null; qr_path: string | null };

export type OrderItem = { id: string; menu_item_id: string; item_name_snapshot: string; unit_price_paise: number; quantity: number; is_veg: boolean };
export type Order = {
  id: string; order_code: string; user_id: string; vendor_id: string; rider_id: string | null; status: OrderStatus;
  payment_method: PayMethod; payment_status: "UNPAID" | "CLAIMED" | "CONFIRMED" | "NOT_RECEIVED"; upi_ref: string | null; razorpay_payment_id: string | null;
  refund_status: "NONE" | "DUE" | "DONE"; refund_ref: string | null; vendor_name: string; vendor_phone: string | null;
  customer_name: string; customer_phone: string; rider_name: string | null; rider_phone: string | null;
  drop_name: string; drop_detail: string; drop_lat: number; drop_lng: number; note: string;
  subtotal_paise: number; delivery_fee_paise: number; total_paise: number; end_reason: string | null;
  created_at: string; pay_by: string | null; placed_at: string | null; is_test: boolean; delivered_at: string | null;
  order_items: OrderItem[];
};
export type Ticket = { id: string; user_id: string; order_id: string | null; message: string; reply: string | null; is_open: boolean; created_at: string };
export type Invite = { email: string; role: Role; vendor_id: string | null; full_name: string; phone: string | null; approved: boolean };
