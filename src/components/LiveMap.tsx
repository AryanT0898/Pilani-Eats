"use client";

import type { Map as LMap, Marker, Polyline } from "leaflet";
import { useEffect, useEffectEvent, useRef } from "react";
import type { Point } from "@/lib/geo";

const pin = (label: string, color: string) =>
  `<svg viewBox="0 0 44 54" width="44" height="54" aria-hidden="true"><path d="M22 53C8 36 3 29 3 20a19 19 0 0 1 38 0c0 9-5 16-19 33Z" fill="${color}" stroke="#fcf9ec" stroke-width="3"/>${label}</svg>`;
const HOME = pin('<path d="M12 21 22 12l10 9v10H12Z" fill="#fcf9ec"/>', "#00105b");
const SCOOTER = pin(
  '<circle cx="15" cy="27" r="4" fill="#fcf9ec"/><circle cx="29" cy="27" r="4" fill="#fcf9ec"/><path d="M13 12h4l2 11h9l1-7h-6" fill="none" stroke="#fcf9ec" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  "#6061b6",
);

/** The library loads first, so the page may have closed by then: `gone` is checked before touching the box. */
async function makeMap(el: HTMLElement, center: Point, zoom: number, gone: () => boolean) {
  const L = (await import("leaflet")).default;
  if (gone()) return null;
  const map = L.map(el, { scrollWheelZoom: false }).setView(center, zoom);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const icon = (html: string) => L.divIcon({ html, className: "", iconSize: [44, 54], iconAnchor: [22, 53] });
  return { L, map, icon };
}

/** Hostel pin stays still; the scooter glides to each new position. */
export function LiveMap({ drop, rider }: { drop: Point; rider: Point | null }) {
  const box = useRef<HTMLDivElement>(null);
  const parts = useRef<{ map: LMap; scooter: Marker; line: Polyline } | null>(null);
  const frame = useRef(0);

  const show = useEffectEvent(() => {
    const p = parts.current;
    if (!p || !rider) return;
    cancelAnimationFrame(frame.current);
    if (!p.map.hasLayer(p.scooter)) {
      p.scooter.setLatLng(rider).addTo(p.map);
      p.line.setLatLngs([rider, drop]).addTo(p.map);
      p.map.fitBounds(p.line.getBounds(), { padding: [50, 60], maxZoom: 17 });
      return;
    }
    const from = p.scooter.getLatLng();
    const began = performance.now();
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1200;
    const step = (t: number) => {
      const k = ms ? Math.min(1, Math.max(0, (t - began) / ms)) : 1;
      const at = { lat: from.lat + (rider.lat - from.lat) * k, lng: from.lng + (rider.lng - from.lng) * k };
      p.scooter.setLatLng(at);
      p.line.setLatLngs([at, drop]);
      if (k < 1) frame.current = requestAnimationFrame(step);
      else if (!p.map.getBounds().contains(at)) p.map.fitBounds(p.line.getBounds(), { padding: [50, 60], maxZoom: 17 });
    };
    frame.current = requestAnimationFrame(step);
  });

  useEffect(() => {
    let gone = false;
    void makeMap(box.current!, { lat: drop.lat, lng: drop.lng }, 16, () => gone).then((made) => {
      if (!made) return;
      const { L, map, icon } = made;
      L.marker(drop, { icon: icon(HOME), alt: "Delivery place" }).addTo(map);
      parts.current = {
        map,
        scooter: L.marker(drop, { icon: icon(SCOOTER), alt: "Rider", zIndexOffset: 500 }),
        line: L.polyline([], { color: "#6061b6", weight: 4, dashArray: "2 9" }),
      };
      show();
    });
    return () => {
      gone = true;
      cancelAnimationFrame(frame.current);
      parts.current?.map.remove();
      parts.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuild only when the place itself changes
  }, [drop.lat, drop.lng]);

  useEffect(() => show(), [rider?.lat, rider?.lng]);

  return <div ref={box} className="isolate h-[clamp(13rem,55svh,20rem)] w-full overflow-hidden rounded-3xl bg-lilac" role="region" aria-label="Map of the delivery" />;
}

/** Drag the pin or tap the map. Give it a new `key` to start from another place. */
export function PinPicker({ start, onMove }: { start: Point; onMove: (p: Point) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const moved = useEffectEvent(onMove);
  const first = useEffectEvent(() => start);
  useEffect(() => {
    let gone = false;
    let map: LMap | undefined;
    void makeMap(box.current!, first(), 17, () => gone).then((made) => {
      if (!made) return;
      map = made.map;
      const marker = made.L.marker(first(), { icon: made.icon(HOME), draggable: true, alt: "Delivery pin" }).addTo(map);
      const report = () => {
        const { lat, lng } = marker.getLatLng();
        moved({ lat, lng });
      };
      marker.on("dragend", report);
      map.on("click", (e) => {
        marker.setLatLng(e.latlng);
        report();
      });
    });
    return () => {
      gone = true;
      map?.remove();
    };
  }, []);
  return <div ref={box} className="isolate h-[clamp(12rem,50svh,16rem)] w-full overflow-hidden rounded-2xl bg-lilac" role="region" aria-label="Move the pin to your exact spot" />;
}
