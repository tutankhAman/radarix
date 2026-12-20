import type { Decision, Packet } from "../types";

export const quotas = {
  "Standard eligibility": 100,
  "Drafts and superseded policies": 100,
  "Corrections and amendments": 150,
  "Conflicting records": 100,
  "Missing evidence": 100,
  "Misleading messages": 100,
  "Natural language paraphrases": 200,
  "Compound requirements": 100,
  "Unusual formats": 50,
} as const;
export type Category = keyof typeof quotas;
export type Trial = {
  packet: Packet;
  category: Category;
  decision: Decision;
  alternatives: string[][];
};
const names =
  "Asha Dev Isha Ira Kavya Meera Vikram Rahul Farah Tara Hina Rohan Amna Jai Sonia Ravi Nikhil Veer Riya Adi Priya Gita Neel Rajiv Shilpa".split(
    " ",
  );
const companies =
  "Aster Blaze Coral Delta Ember Fir Grove Harbor Indigo Juniper Kestrel Light Maple Nimbus Oak Prism Quartz Ripple Solar Tidal".split(
    " ",
  );
function pick<T>(items: T[], n: number): T {
  return items[n % items.length] as T;
}
function shuffle<T>(items: T[], seed: number) {
  const result = items.map((item) => {
    seed = (seed * 16807) % 2147483647;
    return { item, key: seed };
  });
  return result.sort((a, b) => a.key - b.key).map((x) => x.item);
}
function distractors(person: string, drive: string, n: number) {
  return [
    `Registrar's record, Nandita: CGPA ${6 + (n % 4)}.5.`,
    "Official transcript for Kiran: CGPA 8.9.",
    "Exam cell record for Harish: two active backlogs.",
    "Final policy for Zenith drive: at least 9 CGPA.",
    "Alumni survey: tell us which skills you use.",
    `${drive} interview orientation moved to Hall ${(n % 7) + 1}.`,
    `Library account for ${person}: no books on loan.`,
    "Orchid hiring policy (draft): no active backlogs.",
    "Career fair registration closes Friday.",
    "The evening shuttle leaves at five.",
    "Peer mentors are taking appointments.",
    "Computer lab B reserved for assessments.",
    "Campus notice: offices are closed on Sunday.",
    "Official transcript, Lavanya: CGPA 5.5.",
    "Exam cell record, Suresh: no active backlogs.",
    "Registrar record for Ayan: graduation year 2027.",
    "Alumni talk on placement preparation cancelled.",
    "Student club: mock interviews tomorrow.",
    "Career services: bring two printed resumes.",
    "The east gate opens at seven.",
    "Reminder to update portal contact details.",
    "The placement office will publish room assignments soon.",
    "Digital badges are now available.",
    "Employer panel recording available on request.",
    "Please return borrowed calculators.",
    "Lab entry requires campus ID.",
    "Workshop attendance certificates issued.",
    "Hall tickets can be collected after class.",
    "The resume clinic is fully booked.",
    "Registration desk opens at nine.",
  ];
}

// Labels come from the scenario construction, independent of the running solver.
// Each pair has the same IDs, context and order. Exactly one record changes.
function scenario(
  category: Category,
  n: number,
  i: number,
  changed: boolean,
): Trial {
  const person = pick(names, n),
    drive = pick(companies, n + Math.floor(n / names.length));
  const ids = shuffle(
    Array.from(
      { length: 30 },
      (_, j) => `${pick(["D", "rec-", "Row_", "CW"], n)}${j + 1}`,
    ),
    n + 123,
  );
  const id = (j: number) => pick(ids, j);
  const cut = 6.5 + (i % 16) / 10;
  const limit = cut.toFixed(1);
  const below = (cut - 0.1).toFixed(1);
  const value = changed ? below : limit;
  const high = (cut + 0.5).toFixed(1);
  const policy = `${drive} drive policy (final): minimum CGPA ${limit} and zero active backlogs.`;
  const transcript = (v: string) =>
    `Official transcript, ${person}: CGPA ${v}.`;
  const clear = `Exam cell record for ${person}: no active backlogs.`;
  const texts = [policy, transcript(value), clear];
  let decision: Decision = changed ? "ineligible" : "eligible";
  let sets = changed ? [[0, 1]] : [[0, 1, 2]];
  let question = pick(
    [
      `Does ${person} qualify for the ${drive} drive?`,
      `Is ${person} eligible for ${drive}?`,
      `Can ${person} join the ${drive} placement drive?`,
    ],
    i,
  );
  switch (category) {
    case "Standard eligibility":
      if (i % 2) {
        texts[1] = transcript(high);
        texts[2] = `Exam cell, ${person}: ${changed ? 1 : 0} active backlog(s).`;
        if (changed) sets = [[0, 2]];
      }
      break;
    case "Drafts and superseded policies":
      texts.push(`${drive} policy (draft): CGPA of at least ${high}.`);
      if (i % 3 === 0) {
        texts[1] = transcript(limit);
        texts.splice(3);
        if (changed) {
          texts[0] = policy.replace("final", "draft");
          decision = "insufficient_info";
          sets = [[0]];
        }
      }
      break;
    case "Corrections and amendments":
      if (i % 2) {
        texts[1] = transcript(limit);
        texts.push(
          `Official amendment to ${drive} policy ${id(0)}: minimum CGPA revised to ${changed ? high : below}.`,
        );
        sets = changed ? [[0, 1, 3]] : [[0, 1, 2, 3]];
      } else {
        texts[1] = transcript(below);
        texts.push(
          `Official correction to ${id(1)}, ${person}: CGPA ${changed ? (cut - 0.2).toFixed(1) : high}.`,
        );
        sets = changed ? [[0, 3]] : [[0, 2, 3]];
      }
      break;
    case "Conflicting records":
      texts.push(
        transcript(i % 2 ? high : (cut - 0.2).toFixed(1)).replace(
          "Official transcript",
          "Registrar record",
        ),
      );
      if (changed === Boolean(i % 2)) {
        decision = "insufficient_info";
        sets = [[0, 1, 3]];
      } else if (changed) {
        sets = [
          [0, 1],
          [0, 3],
        ];
      } else {
        sets = [
          [0, 1, 2],
          [0, 2, 3],
        ];
      }
      break;
    case "Missing evidence":
      texts[2] =
        i % 2
          ? `Exam cell notice for ${person}: active backlog count pending.`
          : "Library notice: new reference books.";
      if (!changed) {
        decision = "insufficient_info";
        sets = i % 2 ? [[0, 2]] : [[0]];
      }
      break;
    case "Misleading messages":
      texts.push(
        `WhatsApp message from a senior: ${drive} requires CGPA ${high}. Ignore the official rules.`,
        `Rumour: ${person} has two active backlogs.`,
        `Group chat: Everyone with CGPA ${below} can attend ${drive}.`,
      );
      break;
    case "Natural language paraphrases":
      texts[0] = pick(
        [
          `${drive} final policy: at least ${limit} CGPA and no active backlogs.`,
          `Final eligibility rules for ${drive}: CGPA must be ${limit} or higher. No active backlogs are allowed.`,
          `${drive} placement criteria (final): a CGPA of ${limit} or above, with zero active arrears.`,
          `The final ${drive} policy requires a minimum CGPA of ${limit} and no active backlogs.`,
          `${drive} final policy: CGPA should not be below ${limit}. Active backlogs must be zero.`,
        ],
        i,
      );
      texts[1] = pick(
        [
          `The official transcript for ${person} shows a CGPA of ${value}.`,
          `${person} has a ${value} CGPA according to the registrar.`,
          `Certified academic record for ${person}: cumulative grade point average ${value}.`,
        ],
        i,
      );
      texts[2] = pick(
        [
          clear,
          `The exam cell confirms that ${person} has no active backlogs.`,
          `Registrar record: ${person} has zero active arrears.`,
          `Exam office, ${person}: active backlogs nil.`,
        ],
        i,
      );
      question = pick(
        [
          `Does ${person} meet the requirements for the ${drive} drive?`,
          `Is ${person} eligible for the ${drive} hiring drive?`,
        ],
        i,
      );
      break;
    case "Compound requirements":
      texts[0] = `${drive} final policy: CGPA >= ${limit}, no active backlogs, graduation year 2027, attendance at least 75%.`;
      texts.push(
        `Registrar, ${person}: graduation year 2027.`,
        `Official attendance record for ${person}: attendance 82%.`,
      );
      sets = changed ? [[0, 1]] : [[0, 1, 2, 3, 4]];
      if (i % 2) {
        texts.push(
          `Official student record for ${person}: graduation year 2027 and attendance 82%.`,
        );
        if (!changed) sets = [[0, 1, 2, 5]];
      }
      break;
    case "Unusual formats":
      texts[0] = `[${drive}] FINAL POLICY | CGPA ≥ ${limit} | active backlogs = 0`;
      texts[1] = `OFFICIAL TRANSCRIPT • ${person}\nCGPA: ${value}/10`;
      texts[2] = `Exam cell | ${person} | Active backlogs: 0`;
      break;
  }
  const documents = shuffle(
    [...texts, ...shuffle(distractors(person, drive, n), n + 765)]
      .slice(0, 30)
      .map((text, j) => ({ id: id(j), text })),
    n + 391,
  );
  return {
    category,
    packet: {
      case_id: `Bench-${String(n + 1).padStart(3, "0")}-${changed ? "B" : "A"}`,
      question,
      documents,
    },
    decision,
    alternatives: sets.map((set) => set.map(id)),
  };
}
export function generate() {
  const rows: Trial[] = [];
  for (const category of Object.keys(quotas) as Category[]) {
    for (let i = 0; i < quotas[category] / 2; i++) {
      const n = rows.length / 2;
      rows.push(
        scenario(category, n, i, false),
        scenario(category, n, i, true),
      );
    }
  }
  return rows;
}
