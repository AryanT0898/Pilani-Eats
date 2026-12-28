"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button, Card, Page, Problem, SignInButton } from "@/components/ui";
import { homeFor, useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const { ready, userId, profile, error } = useSession();
  const guest = profile?.role === "GUEST";
  useEffect(() => {
    if (!profile || profile.role === "GUEST") return;
    const next = sessionStorage.getItem("next");
    sessionStorage.removeItem("next");
    // Only paths inside this site.
    router.replace(next && /^\/(?![/\\])/.test(next) && next !== "/login" ? next : homeFor(profile.role));
  }, [profile, router]);

  return (
    <Page title="Sign in" narrow>
      <Card className="grid gap-4">
        <Problem>{error}</Problem>
        {!ready || (profile && !guest) ? <p>Signing you in…</p> : userId ? (
          <>
            <p>{guest ? `${profile.email} can't order here. Use your BITS Pilani student email.` : "Your Google account has no confirmed email, so it can't be used here."}</p>
            <p>Restaurant owners and riders: ask to be added with this email first.</p>
            <Button look="plain" className="justify-self-start" onClick={() => supabase.auth.signOut({ scope: "local" })}>Use another account</Button>
          </>
        ) : (
          <>
            <p>Students: use your BITS Pilani email. Restaurant owners and riders: use the email that was added for you.</p>
            <SignInButton />
          </>
        )}
      </Card>
    </Page>
  );
}
