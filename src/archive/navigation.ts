import { useEffect, useRef } from "react";
import type { Item, Reply, Run } from "./api";
export type View = "Briefing" | "Review" | "History";
type Destination = {
  view: View;
  sheet: Item | "json" | null;
  reply: Reply | null;
  baseline: Run | null;
  original: Run | null;
};

// Only opaque navigation IDs reach browser history. Locking discards all snapshots.
export function useNavigation(restore: (destination: Destination) => void) {
  const locations = useRef(new Map<string, Destination>());
  const latest = useRef(restore);
  useEffect(() => {
    latest.current = restore;
  });
  useEffect(() => {
    function back(event: PopStateEvent) {
      const destination = locations.current.get(event.state?.radar);
      if (destination) latest.current(destination);
    }
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  function push(destination: Destination) {
    const radar = crypto.randomUUID();
    locations.current.set(radar, destination);
    history.pushState({ radar }, "");
  }
  return { push, clear: () => locations.current.clear() };
}
