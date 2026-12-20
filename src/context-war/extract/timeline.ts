import type { Fact } from "../types";
import { numeric, pending } from "./numeric";

// Keep assertions separate from historical context and explicit revisions. An
// unresolved revision withdraws the old value. Two ordinary assertions are
// retained so the proof layer can still detect a conflict.
const retracted =
  /\b(?:incorrectly|wrongly|mistakenly|erroneous(?:ly)?|in error|was wrong|was incorrect|incorrect (?:entry|value|record|cgpa)|typo|clerical error)\b/i;
const historical =
  /\b(?:(?:last|previous|prior|earlier|past) (?:term|semester|year|session)|formerly|previously had|used to have|initially had)\b/i;
const oldBacklog =
  /\b(?:past|historic(?:al)?|previous|earlier|formerly|old|(?:backlogs?|arrears?) cleared)\b/i;
const explicitRevision =
  /\b(?:current(?:ly)?|now|today|as of|still|remains?|correct(?:ed|ion)?|revised|actual|updated)\b/i;
const replacesValue =
  /\b(?:(?:correct(?:ed)?|actual|revised|updated|new|current) (?:figure|value|result|number|score|grade|count|one)|should (?:read|be)|now (?:reads?|stands at|is)|corrected to)\b/i;
const clearance =
  /\b(?:all|both|it|they|these|each|none|no)\b[^.;]{0,35}\b(?:cleared|clear|resolved|remain(?:ing|s)?)\b/i;

export class Timeline {
  private previous?: string;
  private readonly byKey = new Map<string, Set<Fact["value"]>>();
  private add(key: string, value: Fact["value"], replace: boolean) {
    const recorded = this.byKey.get(key);
    if (!recorded || replace) {
      this.byKey.set(key, new Set([value]));
    } else if (value !== null) {
      recorded.delete(null);
      recorded.add(value);
    }
  }

  observe(key: string, piece: string, value: number | null) {
    this.previous = key;
    if (retracted.test(piece) && !/\b(?:corrected|revised) to\b/i.test(piece)) {
      this.add(key, null, false);
      return;
    }
    const revision = explicitRevision.test(piece);
    if (!revision && historical.test(piece)) return;
    if (
      key === "backlogs" &&
      oldBacklog.test(piece) &&
      !/\ball (?:backlogs?|arrears?) cleared\b|\bactive\b/i.test(piece)
    )
      return;
    this.add(key, value, revision);
  }

  // A follow-up without an attribute can only refer to the immediately
  // preceding quantity. In particular, "all were cleared" is not evidence
  // about backlogs unless the antecedent was itself a backlog count.
  continueWith(piece: string) {
    const key = this.previous;
    if (!key || !piece.trim()) return;
    if (retracted.test(piece)) {
      this.add(key, null, true);
      return;
    }
    if (replacesValue.test(piece)) {
      this.add(key, numeric(piece, key), true);
      return;
    }
    if (key === "backlogs") {
      if (
        pending.test(piece) &&
        /\b(?:clearance|verification|status)\b/i.test(piece)
      ) {
        this.add(key, null, true);
        return;
      }
      if (
        /\ball but\b/i.test(piece) ||
        /\b(?:remain(?:s|ing)?|still (?:active|outstanding))\b/i.test(piece)
      ) {
        const count = numeric(piece, key);
        if (count !== null) {
          this.add(key, count, true);
          return;
        }
      }
      if (
        clearance.test(piece) &&
        !/\b(?:not|never|yet to|will|pending|if)\b/i.test(piece)
      ) {
        this.add(key, 0, true);
        return;
      }
    }
    this.forget();
  }
  forget() {
    delete this.previous;
  }
  facts(): Fact[] {
    return Array.from(this.byKey, ([key, values]) =>
      Array.from(values, (value) => ({ key, value })),
    ).flat();
  }
}
