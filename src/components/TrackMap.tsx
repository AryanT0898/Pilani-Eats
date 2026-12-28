"use client";

import { distanceText, metresBetween } from "@/lib/geo";
import { useNow } from "@/lib/hooks";
import { useRiderLocation } from "@/lib/track";
import type { Order } from "@/lib/types";
import { LiveMap } from "./LiveMap";

/** The live map for the student and the shop. */
export function TrackMap({ order }: { order: Order }) {
  const { point, failed } = useRiderLocation(order.status === "OUT_FOR_DELIVERY" ? order.id : null);
  const now = useNow();
  const drop = { lat: order.drop_lat, lng: order.drop_lng };
  const age = point ? Math.max(0, Math.round((now - point.receivedAt) / 1000)) : 0;
  return (
    <div className="grid gap-2">
      <LiveMap drop={drop} rider={point} />
      <p className="font-medium">
        {!point
          ? failed ? "Reconnecting to the live map…" : "Waiting for the rider's location…"
          : age > 20
            ? `Location is out of date. Last seen ${age < 60 ? `${age} seconds` : `${Math.floor(age / 60)} min`} ago, ${distanceText(metresBetween(point, drop))} away.`
            : `${distanceText(metresBetween(point, drop))} away in a straight line · updated ${age} s ago`}
      </p>
    </div>
  );
}
