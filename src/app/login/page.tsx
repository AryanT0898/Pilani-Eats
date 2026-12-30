"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button, Card, Page, Problem, SignInButton } from "@/components/ui";
import { useLoad } from "@/lib/hooks";
import { people } from "@/lib/login";
import { homeFor, useSession } from "@/lib/session";
import { rpc, supabase } from "@/lib/supabase";

/** Google sends people back here. Their email decides where they go next. */
export default function LoginPage() {
  const router = useRouter();
  const { ready, userId, profile, canOrder, error } = useSession();
  const who = profile ? sessionStorage.getItem("who") : null;
  const role = profile?.role;
  const wrong = role === "GUEST" || Boolean(who && role && role !== "ADMIN" && (who === "USER" ? !canOrder : who !== role));
  const { data: waiting } = useLoad(wrong ? `waiting-${userId}` : null, () => rpc<boolean>("waiting_for_approval", {}));

  useEffect(() => {
    if (!role || wrong) return;
    const next = sessionStorage.getItem("next");
    sessionStorage.removeItem("next");
    sessionStorage.removeItem("who");
    // Only paths inside this site.
    router.replace(next && /^\/(?![/\\])/.test(next) && next !== "/login" ? next : homeFor(role));
  }, [role, wrong, router]);

  const reason = waiting && who !== "USER"
    ? "Your restaurant has added you. The admin still has to approve you, so please try again later."
    : who === "OWNER" || who === "RIDER" || who === "ADMIN"
      ? `This email hasn't been approved for ${people.find((p) => p.who === who)!.name.toLowerCase()} login. ${who === "OWNER" ? "Ask the admin to add it." : who === "RIDER" ? "Ask your restaurant to add it." : ""}`
      : "Only BITS Pilani student emails can order food.";

  return (
    <Page title={wrong ? "You can't log in here yet" : "Login"} narrow>
      <Card className="grid gap-4">
        <Problem>{error}</Problem>
        {!ready || (profile && !wrong) ? <p>Logging you in…</p> : userId ? (
          <>
            {profile && <p className="font-semibold break-all">{profile.email}</p>}
            <p>{profile ? reason : "Your Google account has no confirmed email, so it can't be used here."}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => supabase.auth.signOut({ scope: "local" })}>Use another account</Button>
              {role && role !== "GUEST" && <Button look="plain" onClick={() => { sessionStorage.removeItem("who"); router.replace(homeFor(role)); }}>Continue as {people.find((p) => p.who === role)!.name.toLowerCase()}</Button>}
            </div>
          </>
        ) : (
          <>
            <p>Log in to order food, run your shop or deliver.</p>
            <SignInButton />
          </>
        )}
      </Card>
    </Page>
  );
}
