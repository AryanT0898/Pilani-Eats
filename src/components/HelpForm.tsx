"use client";

import { useId, useState } from "react";
import { useAction } from "@/lib/hooks";
import { must, supabase } from "@/lib/supabase";
import { Button, inputLook, Problem } from "./ui";

export function HelpForm({ orderId, onDone }: { orderId?: string; onDone?: () => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  if (sent) return <p>Sent. You&apos;ll see the reply on your Profile page.</p>;
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      void run(async () => {
        must(await supabase.from("support_tickets").insert({ message: text.trim(), order_id: orderId ?? null }));
        setSent(true);
        onDone?.();
      });
    }}>
      <label htmlFor={id} className="font-semibold">What went wrong?</label>
      <textarea id={id} value={text} onChange={(e) => setText(e.target.value)} rows={3} minLength={5} maxLength={1000} required className={inputLook} />
      <Problem>{error}</Problem>
      <Button type="submit" look="plain" className="justify-self-start" disabled={busy}>Send</Button>
    </form>
  );
}
