"use client";

import Link from "next/link";
import { ShopDesk } from "@/components/ShopDesk";
import { btn, Button, Card, H2, Page, Problem, SignInButton } from "@/components/ui";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

/** The restaurant's own way in: sign-in when signed out, the shop's orders when signed in. */
export default function OwnerPage() {
  const { ready, userId, profile, error } = useSession();
  if (profile?.role === "OWNER" && profile.vendor_id) return <Page title="My shop"><ShopDesk vendorId={profile.vendor_id} /></Page>;
  return (
    <Page title="Restaurant sign in" narrow>
      <Problem>{error}</Problem>
      {!ready ? <p>Loading…</p> : (
        <Card className="grid gap-4">
          {!userId ? (
            <>
              <H2>Run your shop on Pilani Eats</H2>
              <p>See new orders, accept them, update your menu and manage your riders.</p>
              <p>Use the Google account that the admin added for your shop.</p>
              <SignInButton next="/owner" />
            </>
          ) : (
            <>
              <p>{profile?.role === "ADMIN"
                ? "You're signed in as the admin. Open any shop from Admin, or sign in here with an owner's account to see only that shop."
                : `${profile?.email ?? "This account"} isn't linked to a shop. Ask the admin to add it as the owner, then open this page again.`}</p>
              <div className="flex flex-wrap gap-2">
                {profile?.role === "ADMIN" && <Link href="/admin" className={btn()}>Open Admin</Link>}
                <Button look="plain" onClick={() => supabase.auth.signOut({ scope: "local" })}>Use another account</Button>
              </div>
            </>
          )}
        </Card>
      )}
    </Page>
  );
}
