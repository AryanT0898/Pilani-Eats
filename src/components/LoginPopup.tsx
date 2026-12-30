"use client";

import { useEffect, useRef, useState } from "react";
import { useAction } from "@/lib/hooks";
import { type Ask, onOpenLogin, people, signInAs } from "@/lib/login";
import { isConfigured } from "@/lib/supabase";
import { Problem } from "./ui";

export function LoginPopup() {
  const box = useRef<HTMLDialogElement>(null);
  const [ask, setAsk] = useState<Ask>({ who: "USER" });
  const [who, setWho] = useState(ask.who);
  const { busy, error, run, setError } = useAction();
  useEffect(() => onOpenLogin((a) => {
    setAsk(a);
    setWho(a.who);
    setError(null);
    if (!box.current?.open) box.current?.showModal();
  }), [setError]);
  const chosen = people.find((p) => p.who === who)!;

  return (
    <dialog ref={box} aria-labelledby="login-title" onClick={(e) => e.target === e.currentTarget && box.current?.close()}
      className="m-auto w-[calc(100%-2rem)] max-w-[30rem] rounded-2xl bg-ivory text-navy backdrop:bg-navy/85">
      <div className="p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h2 id="login-title" className="font-display text-3xl leading-tight font-bold">Login</h2>
          <button type="button" aria-label="Close" onClick={() => box.current?.close()} className="-mr-2.5 grid size-11 place-items-center rounded-full hover:bg-lilac">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 fill-none stroke-navy stroke-[2.5] [stroke-linecap:round]"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <fieldset className="mt-4">
          <legend className="mb-2">I am a</legend>
          <div className="grid grid-cols-2 gap-2 min-[430px]:grid-cols-4">
            {people.map((p) => (
              <label key={p.who} className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-lilac px-1 py-2.5 text-center font-semibold hover:bg-lilac/40 has-checked:border-iris has-checked:bg-lilac has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-navy">
                <input type="radio" name="who" className="sr-only" checked={who === p.who} onChange={() => setWho(p.who)} />
                <svg viewBox="0 0 32 32" aria-hidden="true" className="size-8 fill-none stroke-iris stroke-2 [stroke-linecap:round] [stroke-linejoin:round] [:checked+&]:stroke-navy"><path d={p.icon} /></svg>
                {p.name}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="mt-4 min-h-12" aria-live="polite">{chosen.use}</p>
        <button type="button" disabled={busy || !isConfigured} onClick={() => run(() => signInAs(who, who === ask.who ? ask.next : undefined))}
          className="mt-2 flex min-h-13 w-full items-center justify-center gap-3 rounded-xl bg-iris px-4 font-semibold text-ivory hover:bg-navy disabled:opacity-50">
          <span className="grid size-7 place-items-center rounded-full bg-white">
            <svg viewBox="0 0 48 48" aria-hidden="true" className="size-4.5"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 32 47 24.6z" /><path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-8-6.2C1 16.5 0 20.1 0 24s1 7.500 2.600 10.800z" /><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" /></svg>
          </span>
          {busy ? "Opening Google…" : "Continue with Google"}
        </button>
        <div className="mt-3 empty:hidden"><Problem>{error}</Problem></div>
      </div>
    </dialog>
  );
}
