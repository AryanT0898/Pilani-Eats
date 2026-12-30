"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ShopDesk } from "@/components/ShopDesk";
import { ShopOwners } from "@/components/ShopOwners";
import { Only, Page } from "@/components/ui";

export default function AdminShopPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Page title="Shop">
      <Only roles={["ADMIN"]}>
        <Link href="/admin" className="inline-flex min-h-11 items-center justify-self-start font-semibold text-iris underline">Back to admin</Link>
        <ShopOwners vendorId={id} />
        <ShopDesk vendorId={id} />
      </Only>
    </Page>
  );
}
