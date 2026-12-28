"use client";

import { useState } from "react";
import { useAction } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { rpc } from "@/lib/supabase";
import { Button, Field, Problem } from "./ui";

/** Name and phone. No order can be placed until this is filled in. */
export function PhoneForm() {
  const { profile, reload } = useSession();
  const [name, setName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const { busy, error, run } = useAction();
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      void run(async () => {
        await rpc("set_my_profile", { p_name: name, p_phone: phone });
        reload();
      });
    }}>
      <Field label="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} required />
      <Field label="Mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number" required
        hint="The restaurant and your rider see this so they can call you." />
      <Problem>{error}</Problem>
      <Button type="submit" disabled={busy} className="justify-self-start">{busy ? "Saving…" : "Save"}</Button>
    </form>
  );
}
