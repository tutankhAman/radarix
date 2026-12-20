import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Packet, RecordInfo, Review } from "../types";
import "./explorer.css";

type Props = { packet: Packet; result: Review; inspect: (id: string) => void };
const decisions = {
  eligible: "Eligible",
  ineligible: "Ineligible",
  insufficient_info: "Insufficient information",
};
const kinds: Record<RecordInfo["kind"], string> = {
  final: "Final policy",
  amendment: "Amendments",
  draft: "Drafts",
  official: "Official records",
  correction: "Corrections",
  other: "Other records",
};
type Point = { x: number; y: number };
type Node = Point & {
  width: number;
  id: string;
  compact: boolean;
  kind: RecordInfo["kind"];
};
function layout(result: Review, width: number, proofOnly: boolean) {
  const records = result.records.filter(
    (r) => !proofOnly || result.evidence.includes(r.id),
  );
  const byId = new Map(records.map((r) => [r.id, r]));
  const edges = new Map<string, { from: string; to: string }>();
  function connect(from: string, to: string) {
    if (from !== to && byId.has(from) && byId.has(to))
      edges.set(JSON.stringify([from, to]), { from, to });
  }
  for (const r of records) {
    for (const next of r.replacedBy ?? []) connect(r.id, next);
    for (const prev of r.supersedes ?? []) connect(prev, r.id);
  }
  const linked = new Set(
    Array.from(edges.values()).flatMap((e) => [e.from, e.to]),
  );
  const mobile = width < 565;
  const x = edges.size ? (mobile ? 29 : 42) : 14;
  const lane = mobile ? width - x - 36 : Math.round(width * 0.49) - x;
  const cols = Math.max(1, Math.floor((lane + 7) / 72));
  const groups: { label: string; y: number }[] = [];
  const nodes: Node[] = [];
  let y = 14;
  for (const [type, title] of Object.entries(kinds)) {
    const items = records.filter((r) => (r.kind ?? "other") === type);
    if (!items.length) continue;
    groups.push({ label: `${title} · ${items.length}`, y });
    y += 27;
    const pack = items.length > 3;
    let col = 0;
    for (const item of items) {
      const compact =
        pack && !linked.has(item.id) && !result.evidence.includes(item.id);
      if (!compact && col) {
        y += 52;
        col = 0;
      }
      const w = compact ? (lane + 7) / cols - 7 : lane;
      nodes.push({
        id: item.id,
        x: x + col * (w + 7),
        y,
        width: w,
        compact,
        kind: item.kind ?? "other",
      });
      if (!compact || ++col === cols) {
        y += 52;
        col = 0;
      }
    }
    if (col) y += 52;
    y += 9;
  }
  const cited = nodes.filter((n) => result.evidence.includes(n.id));
  const cy =
    cited.reduce((a, node) => a + node.y + 22, 0) / (cited.length || 1);
  const targetWidth = Math.min(216, width * 0.34);
  const target = mobile
    ? { x: 14, y: y + 20, width: width - 28 }
    : {
        x: width - targetWidth - 18,
        y: Math.max(18, Math.min(y - 85, cy - 42)),
        width: targetWidth,
      };
  return {
    edges: Array.from(edges.values()),
    groups,
    nodes,
    cited,
    target,
    x,
    mobile,
    height: mobile ? target.y + 104 : Math.max(y, 124),
  };
}
function proofPath(
  node: Node,
  width: number,
  graph: ReturnType<typeof layout>,
) {
  const { target, mobile } = graph;
  const x = node.x + node.width,
    y = node.y + 22;
  if (mobile) {
    const right = width - 16;
    const bottom = target.y - 13;
    return `M${x} ${y} H${right - 9} Q${right} ${y} ${right} ${y + 9} V${bottom - 9} Q${right} ${bottom} ${right - 9} ${bottom} H${width / 2 + 9} Q${width / 2} ${bottom} ${width / 2} ${target.y}`;
  }
  const mid = (x + target.x) / 2;
  return `M${x} ${y} C${mid} ${y},${mid} ${target.y + 42},${target.x} ${target.y + 42}`;
}
export function Explorer({ packet, result, inspect }: Props) {
  const [proofOnly, setProofOnly] = useState(false);
  const [hover, setHover] = useState("");
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  const uid = useId();
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const graph = layout(result, width, proofOnly);
  const positions = new Map(graph.nodes.map((n) => [n.id, n]));
  const sources = new Map(packet.documents.map((d) => [d.id, d.text]));
  const focus = positions.get(hover);
  const reason = result.records.find((r) => r.id === focus?.id)?.reason;
  const relations = (id: string) =>
    graph.edges
      .flatMap((e) =>
        e.from === id
          ? [`Replaced by ${e.to}`]
          : e.to === id
            ? [`Replaces ${e.from}`]
            : [],
      )
      .join(" · ");
  return (
    <section className="explorer-card" aria-label="Evidence map">
      <div className="explorer-head">
        <div>
          <h2>Evidence map</h2>
          <p>
            {result.evidence.length} cited · {packet.documents.length} records
            reviewed
          </p>
        </div>
        <div className="explorer-switch">
          {[false, true].map((only) => (
            <button
              key={String(only)}
              type="button"
              aria-pressed={proofOnly === only}
              onClick={() => {
                setHover("");
                setProofOnly(only);
              }}
            >
              {only ? "Minimal proof" : "All records"}
            </button>
          ))}
        </div>
      </div>
      <div
        className="explorer-frame"
        ref={frame}
        style={{ height: graph.height }}
      >
        <svg
          aria-hidden="true"
          className="explorer-links"
          width={width}
          height={graph.height}
          fill="none"
        >
          <defs>
            <marker
              id={uid}
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0 0L6 3 0 6Z" fill="#795ab5" />
            </marker>
          </defs>
          {graph.cited.map((n) => (
            <path
              key={n.id}
              d={proofPath(n, width, graph)}
              stroke={n === focus ? "#006556" : "#67a79c"}
              strokeWidth={n === focus ? 3 : 1.7}
            />
          ))}
          {graph.edges.map(({ from, to }, i) => {
            const start = positions.get(from),
              end = positions.get(to);
            if (!start || !end) return null;
            const a = start.y + 22,
              b = end.y + 22,
              side = graph.x;
            const turn = 6 + (i % 4) * 3;
            return (
              <path
                key={JSON.stringify([from, to])}
                d={`M${side} ${a} H${turn + 6} Q${turn} ${a} ${turn} ${a + Math.sign(b - a) * 6} V${b - Math.sign(b - a) * 6} Q${turn} ${b} ${turn + 6} ${b} H${side - 2}`}
                stroke="#795ab5"
                strokeDasharray="4 3"
                markerEnd={`url(#${uid})`}
                strokeWidth={focus === start || focus === end ? 2.2 : 1.45}
              />
            );
          })}
        </svg>
        {graph.groups.map((g) => (
          <strong
            key={g.label}
            className="explorer-group"
            style={{ left: graph.x, top: g.y }}
          >
            {g.label}
          </strong>
        ))}
        {graph.nodes.map((n) => {
          const cited = result.evidence.includes(n.id);
          return (
            <button
              className="explorer-node"
              key={n.id}
              type="button"
              data-kind={n.kind}
              data-cited={cited}
              aria-label={`View record ${n.id}`}
              aria-description={`${kinds[n.kind]}. ${cited ? "Cited" : "Not cited"}. ${relations(n.id)}. ${sources.get(n.id)}`}
              style={{ left: n.x, top: n.y, width: n.width }}
              onFocus={() => setHover(n.id)}
              onBlur={() => setHover("")}
              onMouseEnter={() => setHover(n.id)}
              onMouseLeave={() => setHover("")}
              onClick={(e) => {
                e.currentTarget.focus();
                inspect(n.id);
              }}
            >
              <b>{n.id}</b>
              {!n.compact && <span>{sources.get(n.id)}</span>}
              {cited && (
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                >
                  <circle cx="8" cy="8" r="8" fill="#006556" />
                  <path
                    d="M4 8l3 3 5-6"
                    fill="none"
                    stroke="white"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </button>
          );
        })}
        <div
          className="explorer-result"
          style={{
            left: graph.target.x,
            top: graph.target.y,
            width: graph.target.width,
          }}
          data-result={result.decision}
        >
          <span>Decision</span>
          <b>{decisions[result.decision]}</b>
        </div>
      </div>
      <div className="explorer-meta">
        {focus ? (
          <>
            <b>
              {focus.id} ·{" "}
              {result.evidence.includes(focus.id) ? "Cited" : "Not cited"}{" "}
              {relations(focus.id)}
            </b>
            <p>{reason || sources.get(focus.id)}</p>
          </>
        ) : (
          <>
            <div className="explorer-legend">
              <span>Supports decision</span>
              {graph.edges.length > 0 && <span>Replaced by</span>}
            </div>
            <p>
              Select any record to inspect its source and role in this decision.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
