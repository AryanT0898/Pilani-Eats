"use client";

import { useEffect, useId, useRef } from "react";
import { openLogin } from "@/lib/login";
import { useSession } from "@/lib/session";
import { isConfigured, supabase } from "@/lib/supabase";
import type { Role } from "@/lib/types";
import { DishArt, type Dish } from "./DishArt";
import { TopBar } from "./TopBar";

const looks = {
  main: "bg-iris text-ivory hover:bg-navy",
  good: "bg-navy text-ivory hover:bg-iris",
  plain: "border-2 border-lilac bg-ivory hover:bg-lilac/40",
  quiet: "bg-lilac hover:bg-lilac/60",
};
export const btn = (look: keyof typeof looks = "main") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2 text-center font-semibold disabled:opacity-50 ${looks[look]}`;

export function Button({ look = "main", className = "", ...p }: React.ComponentProps<"button"> & { look?: keyof typeof looks }) {
  return <button type="button" {...p} className={`${btn(look)} ${className}`} />;
}

export const inputLook = "min-h-12 w-full min-w-0 rounded-lg border-2 border-lilac bg-ivory px-3 py-2 focus:border-navy";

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
  return <section {...p} className={`min-w-0 rounded-2xl bg-ivory p-4 ring-2 ring-lilac/60 sm:p-6 ${className}`} />;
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

/** Sections in a list on the left. On phones it is a row that slides sideways. */
export function SideMenu<T extends string>({ label, tabs, value, onChange, children }: {
  label: string; tabs: readonly (readonly [T, string])[]; value: T; onChange: (t: T) => void; children: React.ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  // Keeps the chosen section in view on a narrow phone.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (on) row.current!.scrollTo({ left: on.offsetLeft - 40 });
  }, [value]);
  return (
    <div className="grid gap-5 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-8">
      <div ref={row} role="group" aria-label={label} className="sticky top-0 z-10 -mx-4 flex overflow-x-auto border-b-2 border-lilac bg-ivory px-4 lg:top-6 lg:mx-0 lg:max-h-[calc(100svh-7rem)] lg:flex-col lg:self-start lg:overflow-y-auto lg:border-r-2 lg:border-b-0 lg:px-0">
        {tabs.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
            className={`min-h-12 flex-none border-b-4 px-4 pt-1 text-left font-medium focus-visible:-outline-offset-3 lg:border-r-4 lg:border-b-0 lg:py-2 ${value === id ? "border-iris bg-lilac/30 font-semibold" : "border-transparent text-iris hover:bg-lilac/20"}`}>
            {name}
          </button>
        ))}
      </div>
      <div className="grid min-w-0 content-start gap-5">{children}</div>
    </div>
  );
}

/** The small "4.3 ★" badge, or "New" before anyone has rated it. */
export const Rating = ({ of: r }: { of: { rating_sum: number; rating_count: number } }) => (
  <span className="mt-0.5 flex-none self-start rounded-lg bg-iris px-2 pt-0.5 font-semibold text-ivory">{r.rating_count ? `${(r.rating_sum / r.rating_count).toFixed(1)} ★` : "New"}</span>
);

/** One less, how many, one more. */
export function Stepper({ name, qty, onChange, className = "" }: { name: string; qty: number; onChange: (n: number) => void; className?: string }) {
  return (
    <div className={`flex flex-none items-center justify-between rounded-lg bg-iris font-bold text-ivory ${className}`}>
      <button type="button" className="h-11 w-9 text-xl" aria-label={`One less ${name}`} onClick={() => onChange(qty - 1)}>−</button>
      <span className="min-w-6 text-center" aria-live="polite">{qty}</span>
      <button type="button" className="h-11 w-9 text-xl" aria-label={`One more ${name}`} disabled={qty >= 20} onClick={() => onChange(qty + 1)}>+</button>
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

export function Page({ title, heading, children, narrow = false }: { title: string; heading?: React.ReactNode; children: React.ReactNode; narrow?: boolean }) {
  useEffect(() => {
    document.title = `${title} | Pilani Eats`;
  }, [title]);
  return (
    <>
      <TopBar />
      <main className={`gutter mx-auto grid grid-cols-[minmax(0,1fr)] gap-5 pt-5 pb-28 sm:pt-7 ${narrow ? "max-w-[45rem]" : "max-w-[77.5rem]"}`}>
        {heading ?? <h1 className="font-display text-3xl leading-tight font-extrabold">{title}</h1>}
        {!isConfigured && <Problem>The database isn&apos;t connected yet.</Problem>}
        {children}
      </main>
    </>
  );
}

export function SignInButton({ next }: { next?: string }) {
  return <Button className="justify-self-start" disabled={!isConfigured} onClick={() => openLogin(next)}>Log in</Button>;
}

/** Shows the page only to people with one of these roles. The database checks again on every request. */
export function Only({ roles, children }: { roles?: Role[]; children: React.ReactNode }) {
  const { ready, userId, profile, error } = useSession();
  if (!ready) return <p>Loading…</p>;
  if (error) return <Problem>{error}</Problem>;
  if (!userId || !profile)
    return (
      <Card className="grid gap-3">
        <p>Please log in to see this page.</p>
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
