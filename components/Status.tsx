"use client";
import { useEffect, useState } from "react";

export default function Status() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    addEventListener("online", update); addEventListener("offline", update);
    return () => { removeEventListener("online", update); removeEventListener("offline", update); };
  }, []);
  return offline ? <div className="netbar" role="alert">You’re offline. Check-ins and pledges need a connection.</div> : null;
}
