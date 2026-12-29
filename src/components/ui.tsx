"use client";

import Link from "next/link";
import { useEffect, useId } from "react";
import { homeFor, signIn, useSession } from "@/lib/session";
import { isConfigured, supabase } from "@/lib/supabase";
import type { Role } from "@/lib/types";
import { cartCount, useCart } from "@/lib/cart";
import { useAction } from "@/lib/hooks";
import { DishArt, type Dish } from "./DishArt";

const looks = {
  main: "bg-iris text-ivory hover:bg-navy",
  good: "bg-navy text-ivory",
  plain: "border-2 border-navy bg-ivory",
  quiet: "bg-lilac",
};
export const btn = (look: keyof typeof looks = "main") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 text-center font-semibold disabled:opacity-50 ${looks[look]}`;

export function Button({ look = "main", className = "", ...p }: React.ComponentProps<"button"> & { look?: keyof typeof looks }) {
  return <button type="button" {...p} className={`${btn(look)} ${className}`} />;
}

export const inputLook = "min-h-11 w-full min-w-0 rounded-xl border-2 border-iris bg-ivory px-3 py-2 focus:border-navy";

export function Field({ label, hint, ...p }: React.ComponentProps<"input"> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input id={id} {...p} className={inputLook} aria-describedby={hint ? `${id}-h` : undefined} />
      {hint && <p id={`${id}-h`} className="text-sm text-iris">{hint}</p>}
    </div>
  );
}

export function Check({ label, ...p }: React.ComponentProps<"input"> & { label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
      <input type="checkbox" {...p} className="size-5 flex-none accent-iris" />
      {label}
    </label>
  );
}

export function Problem({ children }: { children?: React.ReactNode }) {
  return children ? <p role="alert" className="rounded-xl bg-navy px-4 py-2.5 font-medium text-ivory">{children}</p> : null;
}

export function Card({ className = "", ...p }: React.ComponentProps<"section">) {
  return <section {...p} className={`min-w-0 rounded-3xl bg-ivory p-4 ring-2 ring-lilac sm:p-5 ${className}`} />;
}

export const H2 = ({ children }: { children: React.ReactNode }) => (
  <h2 className="font-display text-2xl leading-tight font-bold">{children}</h2>
);

export function VegMark({ veg }: { veg: boolean }) {
  const tone = veg ? "border-veg" : "border-nonveg";
  return (
    <span role="img" aria-label={veg ? "Veg" : "Non-veg"} className={`inline-grid size-4.5 flex-none place-items-center border-2 bg-ivory ${tone}`}>
      <span className={`size-2 rounded-full ${veg ? "bg-veg" : "bg-nonveg"}`} />
    </span>
  );
}

export const imageUrl = (path: string) => supabase.storage.from("images").getPublicUrl(path).data.publicUrl;

/** A real photo if there is one, otherwise the drawn stand-in. */
export function FoodPic({ path, art, alt, className }: { path: string | null; art: Dish | null; alt: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- photos are resized before upload
  if (path) return <img src={imageUrl(path)} alt={alt} loading="lazy" className={`object-cover ${className}`} />;
  return art ? <DishArt dish={art} className={className} /> : null;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly (readonly [T, string])[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="group" aria-label="Sections" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {tabs.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`min-h-11 flex-none rounded-full px-4 font-semibold ${value === id ? "bg-navy text-ivory" : "bg-lilac"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** The clock tower presenting the name. Sizes are in em, so it lines up the same at any text size. */
export function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-[0.2em] font-display leading-none font-extrabold whitespace-nowrap ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already saved at the two sizes needed */}
      <img src="/tower-280.webp" srcSet="/tower-280.webp 1x, /tower-560.webp 3x" alt="" width={162} height={280} className="-translate-y-[3%] h-[2.5em] w-auto max-w-none" />
      <span>Pilani Eats</span>
    </span>
  );
}

function CartButton({ count }: { count: number }) {
  return (
    <Link href="/checkout" aria-label={count ? `Cart, ${count} ${count === 1 ? "item" : "items"}` : "Cart, empty"} className="relative flex size-11 flex-none items-center justify-center rounded-full border-2 border-ivory hover:bg-iris">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 fill-none stroke-ivory stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"><path d="M2.5 4H5l2.4 10.5h10.2L20 7H5.8" /><circle cx="9" cy="18.7" r="1.3" /><circle cx="16.2" cy="18.7" r="1.3" /></svg>
      {/* The new key restarts the pop each time the number changes. */}
      {count > 0 && <span key={count} className="cart-pop absolute -top-1.5 -right-1.5 flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-lilac px-1 pt-px text-xs leading-none font-bold text-navy ring-2 ring-navy">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}

export function TopBar() {
  const { ready, profile } = useSession();
  const count = cartCount(useCart());
  const link = "flex min-h-11 items-center rounded-full border-2 border-ivory px-2 pt-[3px] text-sm font-semibold hover:bg-iris sm:px-5 sm:pt-0.5 sm:text-base";
  const work = profile && !["USER", "GUEST"].includes(profile.role) ? { OWNER: "My shop", RIDER: "Deliveries", ADMIN: "Admin" }[profile.role as "OWNER"] : null;
  // Owners and riders can't order, so they only see a cart if something is in it.
  const showCart = !work || profile?.role === "ADMIN" || count > 0;
  // On phones the name shrinks just enough to share one line with the buttons.
  const size = !work ? "text-[length:clamp(1rem,calc((100vw-13.75rem)/6.4),1.75rem)]"
    : showCart ? "text-[length:clamp(1rem,calc((100vw-19rem)/6.4),1.75rem)]"
    : "text-[length:clamp(1rem,calc((100vw-16rem)/6.4),1.75rem)]";
  return (
    <header className="-mb-px bg-navy pt-[env(safe-area-inset-top)] text-ivory">
      <div className="gutter mx-auto flex max-w-[77.5rem] flex-wrap items-center justify-between gap-x-3 py-2">
        <Link href={profile ? "/food" : "/"} className="flex min-h-11 items-center"><Brand className={`md:text-[2rem] ${size}`} /></Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-1 sm:gap-3">
          {work && <Link href={homeFor(profile!.role)} className={link}>{work}</Link>}
          {showCart && <CartButton count={count} />}
          {profile && <Link href="/orders" className={link}>Orders</Link>}
          {ready && <Link href={profile ? "/account" : "/"} className={link}>{profile ? "Profile" : "Sign in"}</Link>}
        </nav>
      </div>
    </header>
  );
}

export function Page({ title, children, narrow = false }: { title: string; children: React.ReactNode; narrow?: boolean }) {
  useEffect(() => {
    document.title = `${title} | Pilani Eats`;
  }, [title]);
  return (
    <>
      <TopBar />
      <main className={`gutter mx-auto grid grid-cols-[minmax(0,1fr)] gap-5 pt-5 pb-28 ${narrow ? "max-w-[45rem]" : "max-w-[77.5rem]"}`}>
        <h1 className="font-display text-3xl leading-tight font-extrabold">{title}</h1>
        {!isConfigured && <Problem>The database isn&apos;t connected yet.</Problem>}
        {children}
      </main>
    </>
  );
}

export function SignInButton({ next }: { next?: string }) {
  const { busy, error, run } = useAction();
  return (
    <div className="grid justify-items-start gap-3">
      <Button disabled={busy || !isConfigured} onClick={() => run(() => signIn(next))}>Sign in with Google</Button>
      <Problem>{error}</Problem>
    </div>
  );
}

/** Shows the page only to people with one of these roles. The database checks again on every request. */
export function Only({ roles, children }: { roles?: Role[]; children: React.ReactNode }) {
  const { ready, userId, profile, error } = useSession();
  if (!ready) return <p>Loading…</p>;
  if (error) return <Problem>{error}</Problem>;
  if (!userId || !profile)
    return (
      <Card className="grid gap-3">
        <p>Please sign in to see this page.</p>
        <SignInButton next={typeof location === "undefined" ? undefined : location.pathname} />
      </Card>
    );
  if (roles && !roles.includes(profile.role)) return (
      <Card className="grid justify-items-start gap-3">
        <p>This page isn&apos;t for your account ({profile.email}).</p>
        <Button look="plain" onClick={() => supabase.auth.signOut({ scope: "local" })}>Use another account</Button>
      </Card>
    );
  return <>{children}</>;
}
