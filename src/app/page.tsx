"use client";

import { useRouter } from "next/navigation";
import { PilaniScene } from "@/components/PilaniScene";
import { Brand, Problem } from "@/components/ui";
import { useAction } from "@/lib/hooks";
import { homeFor, signIn, useSession } from "@/lib/session";
import { isConfigured } from "@/lib/supabase";
import type { Role } from "@/lib/types";

const choices: { role: Role; who: string; about: string; icon: string }[] = [
  { role: "USER", who: "student", about: "Order food with your BITS email", icon: "M3 13 16 7l13 6-13 6ZM9 16v6q7 5 14 0v-6M29 13v8" },
  { role: "ADMIN", who: "admin", about: "Look after every shop and order", icon: "M16 4l11 4v7q0 9-11 13Q5 24 5 15V8ZM11 16l4 4 7-8" },
  { role: "RIDER", who: "rider", about: "Deliver orders and share your location", icon: "M4 23a4 4 0 1 0 8 0 4 4 0 1 0-8 0M21 23a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 23h7q1-7 5-8L21 7h-4M4 17h11M5 9h8v8H5Z" },
  { role: "OWNER", who: "restaurant", about: "See and accept your shop's orders", icon: "M5 14v13h22V14M4 12l3-7h18l3 7q-3 5-6 0-3 5-6 0-3 5-6 0-3 5-6 0ZM13 27v-7h6v7" },
];

/** The first page everyone sees: choose who you are, then sign in with Google. */
export default function Landing() {
  const router = useRouter();
  const { ready, profile, error: sessionError } = useSession();
  const { busy, error, run } = useAction();
  return (
    <main className="flex min-h-svh flex-col bg-navy lg:flex-row pt-[env(safe-area-inset-top)] text-ivory">
      <div className="gutter mx-auto w-full max-w-[60rem] pt-8 pb-6 sm:pt-12 lg:my-auto lg:w-1/2 lg:max-w-[44rem] lg:py-10">
        <h1><Brand className="text-[length:min(3rem,calc((100vw-2rem)/6.6))] sm:text-6xl" /></h1>
        <p className="mt-2 text-lg">Hot food from campus kitchens, right to your hostel.</p>
        <ul className="mt-6 grid grid-cols-2 gap-3 max-[339px]:grid-cols-1 sm:gap-4">
          {choices.map(({ role, who, about, icon }) => {
            const mine = profile?.role === role;
            return (
              <li key={role} className="min-w-0">
                <button type="button" disabled={!ready || busy || !isConfigured}
                  onClick={() => (mine ? router.push(homeFor(role)) : run(() => signIn(homeFor(role))))}
                  className="flex h-full w-full flex-col items-start gap-1 rounded-3xl bg-ivory p-4 text-left text-navy hover:bg-lilac sm:p-5">
                  <svg viewBox="0 0 32 32" aria-hidden="true" className="mb-1 size-10 fill-none stroke-iris stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"><path d={icon} /></svg>
                  <span className="font-display text-xl leading-tight font-bold sm:text-2xl">Sign in as {who}</span>
                  <span className="max-w-full text-sm sm:text-base">{mine ? `Continue as ${profile.email}` : about}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 empty:hidden [&>p]:bg-ivory [&>p]:text-navy"><Problem>{error ?? sessionError ?? (isConfigured ? null : "The database isn't connected yet.")}</Problem></div>
      </div>
      <div className="relative min-h-[max(13rem,56vw)] flex-1 lg:min-h-0"><PilaniScene className="absolute inset-x-0 bottom-0 size-full lg:aspect-video lg:h-auto lg:max-h-full" /></div>
    </main>
  );
}
