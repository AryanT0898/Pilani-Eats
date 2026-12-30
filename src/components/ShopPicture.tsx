import type { MenuItem, Vendor } from "@/lib/types";
import { DishArt } from "./DishArt";
import { FoodPic } from "./ui";

/** Each restaurant keeps the same banner colour, always one from the site's palette. */
const banner = (name: string) =>
  ["bg-iris", "bg-lilac", "bg-navy"][[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 3];

/** The shop's photo, or drawings of its food until it has one. */
export function ShopPicture({ v, items, open, className }: { v: Vendor; items: Pick<MenuItem, "art">[]; open: boolean; className: string }) {
  const second = items.find((i) => i.art && i.art !== v.art)?.art;
  return (
    <div className={`relative overflow-hidden rounded-2xl ${banner(v.name)} ${className}`}>
      <div className={`size-full ${open ? "" : "opacity-50 grayscale"}`}>
        <FoodPic path={v.image_path} art={v.art} alt="" className={v.image_path ? "size-full" : "absolute -bottom-[10%] left-[5%] h-[92%] w-auto"} />
        {!v.image_path && second && <DishArt dish={second} className="absolute -top-[4%] -right-[3%] h-[58%] w-auto" />}
      </div>
      {!open && <span className="absolute bottom-3 left-3 rounded-lg bg-ivory px-3 py-1 font-semibold text-navy">{v.is_open ? "Paused for a bit" : "Closed"}</span>}
    </div>
  );
}
