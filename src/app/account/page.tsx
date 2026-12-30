"use client";

import Link from "next/link";
import { HelpForm } from "@/components/HelpForm";
import { PhoneForm } from "@/components/PhoneForm";
import { Button, Card, H2, Only, Page, Problem } from "@/components/ui";
import { useAction, useLoad } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { must, supabase } from "@/lib/supabase";
import type { Address, Ticket } from "@/lib/types";

export default function AccountPage() {
  return <Page title="Profile"><Only><Account /></Only></Page>;
}

function Account() {
  const { profile, userId } = useSession();
  const act = useAction();
  const { data, error, reload } = useLoad(`account-${userId}`, async () => {
    const [saved, addresses, tickets] = await Promise.all([
      supabase.from("saved_kitchens").select("vendor_id, vendors(name)"),
      supabase.from("addresses").select("*").order("created_at"),
      supabase.from("support_tickets").select("*").eq("user_id", userId!).order("created_at", { ascending: false }),
    ]);
    return {
      saved: must(saved) as unknown as { vendor_id: string; vendors: { name: string } | null }[],
      addresses: must(addresses) as Address[],
      tickets: must(tickets) as Ticket[],
    };
  });
  return (
    <div className="gap-5 lg:columns-2 [&>*]:mb-5 [&>*]:break-inside-avoid">
      <Card className="grid gap-3">
        <H2>Your details</H2>
        <p>Signed in as <strong className="break-all">{profile?.email}</strong></p>
        <PhoneForm />
      </Card>
      <div className="empty:hidden"><Problem>{error ?? act.error}</Problem></div>
      {data && (
        <>
          <Card className="grid gap-2">
            <H2>Saved kitchens</H2>
            {data.saved.length === 0 && <p>Tap &quot;Save kitchen&quot; on a restaurant to keep it here.</p>}
            {data.saved.map((s) => s.vendors && <Link key={s.vendor_id} href={`/r/${s.vendor_id}`} className="flex min-h-11 items-center font-semibold text-iris underline">{s.vendors.name}</Link>)}
          </Card>
          <Card className="grid gap-2">
            <H2>Saved addresses</H2>
            {data.addresses.length === 0 && <p>Tick &quot;Save this address&quot; at checkout to add one.</p>}
            {data.addresses.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3">
                <span>{a.label}, {a.detail}</span>
                <Button look="quiet" disabled={act.busy} onClick={() => act.run(async () => { must(await supabase.from("addresses").delete().eq("id", a.id)); reload(); })}>Delete</Button>
              </div>
            ))}
          </Card>
          <Card className="grid gap-3">
            <H2>Help and support</H2>
            {data.tickets.map((t) => (
              <div key={t.id} className="rounded-xl border-2 border-lilac/60 p-3">
                <p>{t.message}</p>
                <p className="font-semibold">{t.reply ? `Reply: ${t.reply}` : t.is_open ? "Waiting for a reply" : "Closed"}</p>
              </div>
            ))}
            <HelpForm onDone={reload} />
          </Card>
        </>
      )}
      <Button look="plain" className="justify-self-start" onClick={() => supabase.auth.signOut({ scope: "local" })}>Log out</Button>
    </div>
  );
}
