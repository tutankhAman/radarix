import { useEffect, useRef, useState } from "react";
import type { Panel } from "./Details";

export function useDashboardPanel() {
  const [panel, setPanel] = useState<Panel | null>(null);
  // The current panel and trigger live only as long as this shortlist.
  const last = useRef<{
    key: string;
    panel: Panel;
    trigger: HTMLElement | null;
  } | null>(null);
  useEffect(() => {
    function navigate(event: PopStateEvent) {
      const saved = last.current;
      const active =
        saved && event.state?.panel === saved.key ? saved.panel : null;
      setPanel(active);
      if (!active && saved)
        requestAnimationFrame(() =>
          saved.trigger?.focus({ preventScroll: true }),
        );
    }
    window.addEventListener("popstate", navigate);
    return () => window.removeEventListener("popstate", navigate);
  }, []);
  function show(next: Panel | null) {
    if (!next) {
      if (panel && history.state?.panel === last.current?.key) history.back();
      else setPanel(null);
      return;
    }
    if (panel && last.current) last.current.panel = next;
    else {
      const key = crypto.randomUUID();
      const trigger = document.activeElement;
      last.current = {
        key,
        panel: next,
        trigger: trigger instanceof HTMLElement ? trigger : null,
      };
      history.pushState({ panel: key }, "");
    }
    setPanel(next);
  }
  return { panel, show };
}
