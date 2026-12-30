"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { subscribeToTheme } from "@/components/public/theme-toggle";

// Loaded on demand, so phones never download it.
const SwarmCursor = dynamic(() => import("@/components/public/swarm-cursor"), { ssr: false });

const MOUSE_WITH_MOTION = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

function subscribe(callback: () => void) {
  const media = window.matchMedia(MOUSE_WITH_MOTION);
  media.addEventListener("change", callback);
  const unsubscribeTheme = subscribeToTheme(callback);
  return () => {
    media.removeEventListener("change", callback);
    unsubscribeTheme();
  };
}

/** Theme colour for the swarm, or null when the visitor should not see it. */
const getColor = () =>
  window.matchMedia(MOUSE_WITH_MOTION).matches
    ? getComputedStyle(document.documentElement).getPropertyValue("--primary").trim()
    : null;

/** Swarm that follows the mouse on public pages, behind the text. */
export function SiteCursor() {
  const color = useSyncExternalStore(subscribe, getColor, () => null);
  if (!color) return null;

  return (
    <SwarmCursor
      aria-hidden="true"
      className="pointer-events-none"
      // Faded so small text stays readable with the swarm behind it.
      style={{ position: "fixed", inset: 0, zIndex: 1, opacity: 0.4 }}
      color={color}
      idle="hide"
      lightMode
    />
  );
}
