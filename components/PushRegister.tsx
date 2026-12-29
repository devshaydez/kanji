"use client";
import { useEffect } from "react";

/** Registers the push service worker. No permission is asked here. */
export default function PushRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
