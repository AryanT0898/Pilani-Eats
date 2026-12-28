"use client";

import { useState } from "react";
import { useAction, useLoad } from "@/lib/hooks";
import { must, rpc, supabase } from "@/lib/supabase";
import type { Invite } from "@/lib/types";
import { Button, Card, Field, H2, Problem } from "./ui";

/** Admin only: which Google accounts can sign in as this shop. */
export function ShopOwners({ vendorId }: { vendorId: string }) {
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", email: "" });
  const { busy, error, run } = useAction();
  const { data, error: loadError, reload } = useLoad(`owners-${vendorId}`, async () =>
    must(await supabase.from("staff_invites").select("*").eq("vendor_id", vendorId).eq("role", "OWNER").order("full_name")) as Invite[]);
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <H2>Who can sign in to this shop</H2>
        {!adding && <Button onClick={() => setAdding(true)}>Add owner</Button>}
      </div>
      {data?.length === 0 && <p>Nobody yet, apart from the admin.</p>}
      <ul className="divide-y divide-lilac empty:hidden">
        {data?.map((p) => (
          <li key={p.email} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <p className="min-w-0"><strong>{p.full_name}</strong> {p.email}</p>
            <Button look="plain" disabled={busy} onClick={() => confirm(`Remove ${p.email}? They won't be able to open this shop.`) && run(async () => { await rpc("remove_staff", { p_email: p.email }); reload(); })}>Remove</Button>
          </li>
        ))}
      </ul>
      {adding && (
        <form className="grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await rpc("add_staff", { p_email: f.email, p_role: "OWNER", p_vendor: vendorId, p_name: f.name, p_phone: null });
            setF({ name: "", email: "" });
            setAdding(false);
            reload();
          });
        }}>
          <Field label="Owner's name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} maxLength={60} required />
          <Field label="Owner's Google email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required hint="One email can run one shop. An admin's email can't be used." />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add owner"}</Button>
            <Button look="plain" onClick={() => setAdding(false)}>Close</Button>
          </div>
        </form>
      )}
      <Problem>{error ?? loadError}</Problem>
      <p className="text-sm">Owners sign in at <strong className="break-all">{typeof location === "undefined" ? "" : location.host}/owner</strong> and see only this shop.</p>
    </Card>
  );
}
