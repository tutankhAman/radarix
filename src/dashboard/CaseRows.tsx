import {
  ArrowUpRight,
  FileCheck2,
  FileText,
  GitCompareArrows,
  Network,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { type Entry, labels } from "../app/workspace";
import { type CaseActions, describeCase, formatDate } from "./cases";

const themes = [FileCheck2, GitCompareArrows, Network, ShieldCheck, FileText];
export function CaseRows({
  items,
  open,
  remove,
  history,
}: {
  items: Entry[];
  open: CaseActions["open"];
  remove?: (entry: Entry) => void;
  history?: boolean;
}) {
  return (
    <div className="queue-rows">
      {items.map((item, i) => {
        const { title, subtitle } = describeCase(item);
        const Badge = themes[i % themes.length] ?? FileText;
        return (
          <div key={item.key} className="queue-line">
            <button
              type="button"
              onClick={() => open(item)}
              className="queue-row"
            >
              <span className={`case-icon tint-${i % 5}`}>
                <Badge size={21} />
              </span>
              <span className="case-name">
                <strong>{title}</strong>
                <small>
                  {subtitle} · {item.packet.documents.length} records
                  {history && ` · ${formatDate(item.at)}`}
                </small>
              </span>
              <span className={`outcome tone-${item.result.decision}`}>
                {labels[item.result.decision]}
              </span>
              <span className="proof-count">
                {item.result.evidence.length} cited
              </span>
              <ArrowUpRight className="queue-arrow" size={15} />
            </button>
            {remove && !item.sample && (
              <button
                type="button"
                className="round-btn"
                aria-label={`Delete ${item.packet.case_id}`}
                onClick={() => remove(item)}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
