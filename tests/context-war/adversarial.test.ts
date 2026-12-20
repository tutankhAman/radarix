import { expect, test } from "vitest";
import { analyze } from "../../src/context-war/analyze";
import type { Decision } from "../../src/context-war/types";

function check(
  name: string,
  decision: Decision,
  ids: string,
  ...texts: string[]
) {
  test(name, async () => {
    const documents = texts.map((text, i) => ({ id: `R${i + 1}`, text }));
    for (const order of [documents, [...documents].reverse()]) {
      const result = await analyze(
        {
          case_id: name,
          question: "Does Riya qualify for the Orion drive?",
          documents: order,
        },
        "",
        false,
      );
      expect([result?.decision, result?.evidence.slice().sort()]).toEqual([
        decision,
        ids.split("").map((i) => `R${i}`),
      ]);
    }
  });
}
check(
  "five",
  "eligible",
  "12345",
  "Orion drive final policy: minimum CGPA 7.5, no active backlogs, CSE only, class of 2027.",
  "Official transcript, Riya: CGPA 7.5.",
  "Exam cell record, Riya: no active backlogs.",
  "Registrar, Riya: branch CSE.",
  "Registrar, Riya: graduation year 2027.",
);
check(
  "amendother",
  "ineligible",
  "12",
  "Orion drive policy (final): CGPA of at least 7.5 and zero active backlogs.",
  "Official transcript, Riya: CGPA 7.49.",
  "Official amendment to Orion final policy: one active backlog is now allowed.",
);
check(
  "attendance",
  "ineligible",
  "12",
  "Orion final drive policy: attendance must be at least 80%.",
  "Official attendance record, Riya: 79%.",
);
check(
  "school",
  "ineligible",
  "13",
  "Orion final drive policy: at least 70% in both Class X and Class XII.",
  "Official Class X marksheet, Riya: 78%.",
  "Official Class XII marksheet, Riya: 69%.",
);
check(
  "partial",
  "ineligible",
  "12",
  "Orion drive policy (final): CGPA of at least 7.5 and zero active backlogs.",
  "Exam cell record, Riya: CGPA 7.1, no active backlogs.",
  "Official correction to the exam cell record for Riya: active backlogs corrected to zero. CGPA unchanged.",
);
check(
  "conditional",
  "eligible",
  "123",
  "Orion drive policy (final): CGPA of at least 7.5 and zero active backlogs.",
  "Official transcript, Riya: CGPA 7.5.",
  "Exam cell record, Riya: active backlog count fell from 1 to 0 after revaluation.",
);
check(
  "policyorder",
  "eligible",
  "12",
  "Orion drive final policy: last year the minimum CGPA was 8.0. This year it is 7.5.",
  "Official transcript, Riya: CGPA 7.5.",
);
check(
  "pending correction withdraws previous grade",
  "insufficient_info",
  "13",
  "Orion final policy: minimum CGPA 7.",
  "Official transcript for Riya: CGPA 8.",
  "Registrar correction for Riya: CGPA pending.",
);
check(
  "marksheet boundary",
  "eligible",
  "123",
  "Orion final policy: minimum 70% in Class X and XII.",
  "Official Class 10 marksheet, Riya: 70%.",
  "Official Class 12 marksheet, Riya: 71%.",
);
check(
  "twopeople",
  "eligible",
  "12",
  "Orion drive policy (final): Minimum CGPA 7.5.",
  "Official transcript register: Priya has CGPA 6.1 and Riya has CGPA 7.8.",
);
check(
  "twopeoplerev",
  "ineligible",
  "12",
  "Orion drive policy (final): Minimum CGPA 7.5.",
  "Official transcript register: Priya has CGPA 7.8 and Riya has CGPA 6.1.",
);
check(
  "register preserves dependent clauses",
  "eligible",
  "12",
  "Orion final policy: minimum CGPA 7.5 and zero active backlogs.",
  "Official register: Riya has CGPA 8 and no active backlogs; Dev has CGPA 6 and one active backlog.",
);
check(
  "another student's grade cannot fill a gap",
  "insufficient_info",
  "1",
  "Orion final policy: minimum CGPA 7.5.",
  "Official register: Priya: CGPA 8; Riya: branch ECE.",
);
check(
  "exception",
  "eligible",
  "123",
  "Orion drive final policy: minimum CGPA 8.0. For ECE students the minimum is 7.5 instead.",
  "Official transcript, Riya: CGPA 7.5.",
  "Registrar record for Riya: branch ECE, graduating in 2027.",
);
check(
  "nonexception",
  "ineligible",
  "123",
  "Orion drive final policy: minimum CGPA 8.0. For ECE students the minimum is 7.5 instead.",
  "Official transcript, Riya: CGPA 7.5.",
  "Registrar record for Riya: branch CSE, graduating in 2027.",
);
const exception =
  "Orion final policy: minimum CGPA 8.0. For ECE students the minimum is 7.5 instead.";
check(
  "branch immaterial above both cutoffs",
  "eligible",
  "12",
  exception,
  "Official transcript, Riya: CGPA 8.2.",
);
check(
  "branch immaterial below both cutoffs",
  "ineligible",
  "12",
  exception,
  "Official transcript, Riya: CGPA 7.2.",
);
check(
  "branch needed between cutoffs",
  "insufficient_info",
  "1",
  exception,
  "Official transcript, Riya: CGPA 7.8.",
);
check(
  "branch conflict between cutoffs",
  "insufficient_info",
  "134",
  exception,
  "Official transcript, Riya: CGPA 7.8.",
  "Registrar, Riya: branch ECE.",
  "Registrar, Riya: branch CSE.",
);
check(
  "combined proof for branch exception",
  "eligible",
  "12",
  exception,
  "Official transcript, Riya: CGPA 7.8, branch ECE.",
);
check(
  "or",
  "eligible",
  "12",
  "Orion drive final policy: either a CGPA of at least 8.0 or a campus test score of at least 85 qualifies.",
  "Official campus test score for Riya: 90.",
);
const routes =
  "Orion final policy: either CGPA >= 8 or placement test score >= 85.";
const low = "Official transcript, Riya: CGPA 7.2.";
check(
  "reject only after both routes fail",
  "ineligible",
  "123",
  routes,
  low,
  "Official placement test score for Riya: 84.",
);
check(
  "missing alternative prevents rejection",
  "insufficient_info",
  "12",
  routes,
  low,
);
check(
  "one route sufficient",
  "eligible",
  "12",
  routes,
  "Official transcript, Riya: CGPA 8.",
);
check(
  "unresolved route cannot defeat verified alternative",
  "eligible",
  "14",
  routes,
  low,
  "Official transcript, Riya: CGPA 8.",
  "Official placement test score for Riya: 85.",
);
check(
  "share a witness across independent requirements",
  "eligible",
  "13",
  `${routes} Zero active backlogs.`,
  "Official transcript, Riya: CGPA 8.",
  "Official record for Riya: placement test score 85 and zero active backlogs.",
);
check(
  "another student's backlog cannot disqualify",
  "insufficient_info",
  "1",
  "Orion final policy: minimum CGPA 7.5 and zero active backlogs.",
  "Exam cell register: Riya has CGPA 7.5 and Priya has one active backlog.",
);
check(
  "explicit current minimum supersedes last year's comparison",
  "eligible",
  "12",
  "Orion drive policy (final): Last year CGPA minimum was 8.0. This year the minimum CGPA is 7.0.",
  "Official transcript, Riya: CGPA 7.5.",
);
check(
  "inline cutoff exception",
  "eligible",
  "12",
  "Orion final policy: minimum CGPA 8.0 except for ECE students, who need 7.0.",
  "Registrar record for Riya: CGPA 7.5 and branch ECE.",
);
check(
  "reversed inclusive cutoff",
  "eligible",
  "12",
  "Orion final policy: 7.50 ≤ CGPA.",
  "Official transcript, Riya: CGPA 7.8.",
);
check(
  "reversed strict cutoff",
  "ineligible",
  "12",
  "Orion final policy: 7.50 < CGPA.",
  "Official transcript, Riya: CGPA 7.5.",
);
check(
  "a branch-only policy keeps its sole threshold",
  "ineligible",
  "12",
  "Orion final policy: for CSE students the minimum CGPA is 8.",
  "Official transcript, Riya: CGPA 7.8 and branch CSE.",
);
