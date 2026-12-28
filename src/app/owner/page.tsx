"use client";

import { ShopDesk } from "@/components/ShopDesk";
import { Only, Page } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function OwnerPage() {
  const { profile } = useSession();
  return <Page title="My shop"><Only roles={["OWNER"]}>{profile?.vendor_id && <ShopDesk vendorId={profile.vendor_id} />}</Only></Page>;
}
