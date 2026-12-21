"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Tells /api/hit which page was opened, for the owner's anonymous page-view counts.
export default function Visit() {
  const path = usePathname();
  useEffect(() => {
    navigator.sendBeacon?.("/api/hit", new Blob([JSON.stringify({ path })], { type: "application/json" }));
  }, [path]);
  return null;
}
