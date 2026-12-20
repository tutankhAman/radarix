import { useLayoutEffect, useRef } from "react";
import type { Run } from "../../archive/api";

const entry = "cubic-bezier(0.2,0,0,1)";
const shift = "cubic-bezier(0.4,0,0.2,1)";
const played = new WeakSet<Run>();
const placements = new WeakMap<Element, Map<string, number>>();

function timeline() {
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const animations: Animation[] = [];
  function cancel() {
    for (const animation of animations) animation.cancel();
    window.removeEventListener("resize", cancel);
    preference.removeEventListener("change", cancel);
  }
  function play(
    element: Element,
    id: string,
    frames: Keyframe[],
    duration: number,
    delay = 0,
    easing = entry,
  ) {
    if (preference.matches || !element.animate) return;
    const animation = element.animate(frames, {
      id: `radar-${id}`,
      duration,
      delay,
      easing,
      fill: "backwards",
    });
    animations.push(animation);
    window.addEventListener("resize", cancel);
    preference.addEventListener("change", cancel);
  }
  return { play, cancel };
}

export function revealSheet(sheet: HTMLDialogElement) {
  const { play, cancel } = timeline();
  play(
    sheet,
    "sheet",
    [
      { opacity: 0, transform: "translateY(12px)" },
      { opacity: 1, transform: "none" },
    ],
    180,
  );
  return cancel;
}
const enter = [
  { opacity: 0, transform: "translateY(10px)" },
  { opacity: 1, transform: "none" },
];
export function useBriefingMotion(run: Run, animate: boolean) {
  const list = useRef<HTMLOListElement>(null);
  const decisions = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const ol = list.current;
    const host = ol?.parentElement?.parentElement;
    if (!ol || !host) return;
    const ranked = Array.from(ol.children);
    const previous = placements.get(host);
    const positions = new Map<string, number>();
    const detailed = run.records.length <= 80;
    if (detailed) {
      for (const row of ranked) {
        const key = row.getAttribute("data-key");
        if (key) positions.set(key, row.getBoundingClientRect().top);
      }
    }
    placements.set(host, positions);
    if (!animate || played.has(run)) return;
    played.add(run);
    const { play, cancel } = timeline();
    if (detailed) {
      for (const mirror of ol.querySelectorAll("[data-mirror]")) {
        const target =
          mirror.parentElement?.parentElement?.querySelector("[data-chosen]");
        if (!target) continue;
        const from = mirror.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const dx = to.left - from.left + (to.width - from.width) / 2;
        play(
          mirror,
          "merge",
          [
            { transform: "translateX(0) scale(1)", opacity: 1 },
            {
              transform: `translateX(${dx * 0.8}px) scale(.93)`,
              opacity: 1,
              offset: 0.62,
            },
            { transform: `translateX(${dx}px) scale(.84)`, opacity: 0 },
          ],
          320,
          0,
          shift,
        );
      }
      ranked.forEach((row, index) => {
        const key = row.getAttribute("data-key") ?? "";
        const top = positions.get(key);
        const old = previous?.get(key);
        const delta = old !== undefined && top !== undefined ? old - top : 0;
        if (delta)
          play(
            row,
            "rank",
            [{ transform: `translateY(${delta}px)` }, { transform: "none" }],
            280,
            0,
            shift,
          );
        else play(row, "rank", enter, 240, Math.min(index * 40, 180));
      });
    } else play(ol, "group", enter, 240);
    const groups = decisions.current?.querySelectorAll("[data-outcome]");
    groups?.forEach((group, i) => {
      play(group, "decision", enter, 240, 60 * i);
    });
    return cancel;
  }, [run, animate]);
  return { list, decisions };
}
