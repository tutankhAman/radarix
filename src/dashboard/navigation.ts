import { useEffect, useRef, useState } from "react";
import { type Filter, filters } from "./Board";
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

const key = "radarix.board.v1";
export function clearBoard() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Browsing still works without storage. */
  }
}

export function useBoard(sample: boolean) {
  const [initial] = useState(() => {
    try {
      const session = sessionStorage.getItem("sprout.demo.session");
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (
        session &&
        saved?.session === session &&
        saved.sample === sample &&
        typeof saved.query === "string" &&
        typeof saved.expanded === "boolean" &&
        filters.includes(saved.filter) &&
        Number.isFinite(saved.offset)
      )
        return {
          query: String(saved.query),
          filter: saved.filter as Filter,
          expanded: Boolean(saved.expanded),
          offset: Number(saved.offset),
        };
    } catch {
      /* Ignore invalid or inaccessible tab data. */
    }
    return { query: "", filter: "All" as Filter, expanded: false, offset: 0 };
  });
  const [filter, setFilter] = useState(initial.filter);
  const [query, setQuery] = useState(initial.query);
  const [expanded, setExpanded] = useState(initial.expanded);
  useEffect(() => {
    clearBoard();
    if (initial.offset) {
      const frame = requestAnimationFrame(() =>
        window.scrollTo(0, initial.offset),
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [initial]);
  useEffect(() => {
    // Save only for deliberate same-tab navigation between discovery modes.
    function remember(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element) ||
        !event.target.closest('a[href="/discover"]')
      )
        return;
      try {
        const session = sessionStorage.getItem("sprout.demo.session");
        if (session)
          sessionStorage.setItem(
            key,
            JSON.stringify({
              session,
              sample,
              query,
              filter,
              expanded,
              offset: window.scrollY,
            }),
          );
      } catch {
        /* A full or blocked store must not prevent navigation. */
      }
    }
    document.addEventListener("click", remember);
    return () => document.removeEventListener("click", remember);
  }, [query, filter, expanded, sample]);
  return { filter, setFilter, query, setQuery, expanded, setExpanded };
}
