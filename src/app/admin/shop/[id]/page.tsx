"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ShopDesk } from "@/components/ShopDesk";
import { Only, Page } from "@/components/ui";

export default function AdminShopPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Page title="Shop">
      <Only roles={["ADMIN"]}>
        <Link href="/admin" className="font-semibold text-tomato underline">Back to admin</Link>
        <ShopDesk vendorId={id} />
      </Only>
    </Page>
  );
}
