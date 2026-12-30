"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { PilaniScene } from "@/components/PilaniScene";
import { Brand, Problem } from "@/components/ui";
import { openLogin, people } from "@/lib/login";
import { homeFor, useSession } from "@/lib/session";
import { isConfigured } from "@/lib/supabase";

/** The first page everyone sees: one big picture and Order now, with every login below it. */
export default function Landing() {
  const router = useRouter();
  const { ready, profile, error: sessionError } = useSession();
  return (
    <main>
      <section className="relative flex min-h-svh flex-col overflow-hidden bg-navy pt-[env(safe-area-inset-top)] text-ivory lg:min-h-[max(100svh,48vw)]">
        <div className="gutter relative z-10 flex h-19 w-full items-center justify-end">
          {ready && (
            <button type="button" disabled={!isConfigured} onClick={() => (profile ? router.push(homeFor(profile.role)) : openLogin())}
              className="flex min-h-11 items-center rounded-full border-2 border-ivory px-5 pt-0.5 font-semibold hover:bg-iris">
              {profile ? "Continue" : "Log in"}
            </button>
          )}
        </div>
        <div className="gutter relative z-10 flex w-full flex-col items-center pt-2 pb-6 text-center lg:items-start lg:pt-0 lg:text-left">
          <h1><Brand className="text-[length:min(4rem,calc((100vw-2rem)/6.6))] lg:text-[min(5rem,5.6vw)]" /></h1>
          <p className="mt-3 max-w-[22ch] text-xl leading-snug text-balance sm:max-w-none sm:text-2xl lg:max-w-[24ch]">Hot food from campus kitchens, right to your hostel.</p>
          <Link href="/food" className="mt-6 inline-flex min-h-14 items-center justify-center rounded-xl bg-ivory px-10 pt-0.5 text-xl font-semibold text-navy hover:bg-lilac">Order now</Link>
        </div>
        <div className="relative min-h-[56vw] flex-1 lg:absolute lg:inset-0 lg:min-h-0"><PilaniScene className="absolute inset-0 size-full" /></div>
      </section>

      <section aria-labelledby="logins" className="gutter mx-auto max-w-[77.5rem] pt-10 pb-6 sm:pt-14">
        <h2 id="logins" className="font-display text-2xl leading-tight font-bold sm:text-3xl">Log in to Pilani Eats</h2>
        <ul className="mt-5 grid grid-cols-2 gap-3 max-[339px]:grid-cols-1 sm:gap-5 lg:grid-cols-4">
          {people.map(({ who, name, about, icon }) => {
            const mine = profile?.role === who;
            return (
              <li key={who} className="min-w-0">
                <button type="button" disabled={!ready || !isConfigured}
                  onClick={() => (mine ? router.push(homeFor(who)) : openLogin(undefined, who))}
                  className="flex h-full w-full flex-col items-start gap-1 rounded-2xl border-2 border-lilac p-4 text-left hover:bg-lilac/30 sm:p-5">
                  <svg viewBox="0 0 32 32" aria-hidden="true" className="mb-1 size-10 fill-none stroke-iris stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"><path d={icon} /></svg>
                  <span className="text-lg leading-tight font-semibold sm:text-xl">{name} login</span>
                  <span className="max-w-full text-sm text-iris sm:text-base">{mine ? `Continue as ${profile.email}` : about}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 empty:hidden"><Problem>{sessionError ?? (isConfigured ? null : "The database isn't connected yet.")}</Problem></div>
      </section>
    </main>
  );
}
