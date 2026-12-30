"use client";

import { useRouter } from "next/navigation";
import { PilaniScene } from "@/components/PilaniScene";
import { Brand, Problem } from "@/components/ui";
import { openLogin, people } from "@/lib/login";
import { homeFor, useSession } from "@/lib/session";
import { isConfigured } from "@/lib/supabase";

/** The first page everyone sees: choose who you are, then log in. */
export default function Landing() {
  const router = useRouter();
  const { ready, profile, error: sessionError } = useSession();
  return (
    <main className="flex min-h-svh flex-col bg-navy lg:flex-row pt-[env(safe-area-inset-top)] text-ivory">
      <div className="gutter mx-auto w-full max-w-[60rem] pt-8 pb-6 sm:pt-12 lg:my-auto lg:w-1/2 lg:max-w-[44rem] lg:py-10">
        <h1><Brand className="text-[length:min(3rem,calc((100vw-2rem)/6.6))] sm:text-6xl" /></h1>
        <p className="mt-2 text-lg">Hot food from campus kitchens, right to your hostel.</p>
        <ul className="mt-6 grid grid-cols-2 gap-3 max-[339px]:grid-cols-1 sm:gap-4">
          {people.map(({ who, name, about, icon }) => {
            const mine = profile?.role === who;
            return (
              <li key={who} className="min-w-0">
                <button type="button" disabled={!ready || !isConfigured}
                  onClick={() => (mine ? router.push(homeFor(who)) : openLogin(undefined, who))}
                  className="flex h-full w-full flex-col items-start gap-1 rounded-3xl bg-ivory p-4 text-left text-navy hover:bg-lilac sm:p-5">
                  <svg viewBox="0 0 32 32" aria-hidden="true" className="mb-1 size-10 fill-none stroke-iris stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"><path d={icon} /></svg>
                  <span className="font-display text-xl leading-tight font-bold sm:text-2xl">{name} login</span>
                  <span className="max-w-full text-sm sm:text-base">{mine ? `Continue as ${profile.email}` : about}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 empty:hidden [&>p]:bg-ivory [&>p]:text-navy"><Problem>{sessionError ?? (isConfigured ? null : "The database isn't connected yet.")}</Problem></div>
      </div>
      <div className="relative min-h-[max(13rem,56vw)] flex-1 lg:min-h-0"><PilaniScene className="absolute inset-x-0 bottom-0 size-full lg:aspect-video lg:h-auto lg:max-h-full" /></div>
    </main>
  );
}
