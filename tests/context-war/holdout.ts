import type { Decision, Packet } from "../../src/context-war/types";

type Case = { packet: Packet; decision: Decision; alternatives: string[][] };
function example(
  n: number,
  question: string,
  documents: Record<string, string>,
  decision: Decision,
  ...alternatives: string[][]
): Case {
  return {
    packet: {
      case_id: `Review-${n}`,
      question,
      documents: Object.entries(documents).map(([id, text]) => ({ id, text })),
    },
    decision,
    alternatives,
  };
}

// Expected sets were written by hand from the published placement-office rules.
// Variants intentionally reuse most of a packet to isolate one decisive change.
const mira = "Does Mira qualify for the Nimbus drive?";
const nimbus = {
  F: "Nimbus final placement policy: a minimum CGPA of 7.5 and no active backlogs.",
  D: "Nimbus draft policy: minimum CGPA 8.0.",
  T: "Official transcript for Mira: CGPA 7.50.",
  E: "Exam cell record for Mira: zero active backlogs.",
  S: "A senior says Nimbus accepts up to two backlogs.",
};
const dev = "Is Dev eligible for the Argo drive?";
const argo = {
  A01: "Argo drive eligibility rules (final): CGPA must be at least 8.",
  A02: "Registrar's record for Dev: CGPA 7.9.",
};
const sana = "Can Sana join the Elm placement drive?";
const elm = {
  P: "Elm final policy: CGPA >= 7.0 and at most one active backlog.",
  A: "Official transcript, Sana: CGPA 7.3.",
  B: "Exam cell, Sana: one active backlog.",
};
const notice =
  "Official amendment to Elm policy P: minimum CGPA raised to 7.5.";
const om = "Does Om qualify for the Vale drive?";
const vale = {
  V1: "Vale policy (final): CGPA of 6.5 or above and zero active backlogs.",
};
const tara = "Is Tara eligible for the Iris drive?";
const iris = {
  I1: "Iris final policy: minimum CGPA 7.0, no active backlogs and graduation year 2027.",
  I2: "Official transcript for Tara: CGPA 7.8.",
  I3: "Exam office, Tara: 0 active backlogs.",
  I4: "Registrar, Tara: graduation year 2027.",
};
export const holdout: Case[] = [
  example(1, mira, nimbus, "eligible", ["F", "T", "E"]),
  example(
    2,
    mira,
    { ...nimbus, T: "Official transcript for Mira: CGPA 7.49." },
    "ineligible",
    ["F", "T"],
  ),
  example(
    3,
    mira,
    { ...nimbus, E: "Exam cell record for Mira: two active backlogs." },
    "ineligible",
    ["F", "E"],
  ),
  example(
    4,
    mira,
    { ...nimbus, E: "Exam cell record for Mina: zero active backlogs." },
    "insufficient_info",
    ["F"],
  ),
  example(
    5,
    mira,
    { ...nimbus, T: "Registrar notice for Mira: CGPA result pending." },
    "insufficient_info",
    ["F", "T"],
  ),
  example(
    6,
    mira,
    {
      D: nimbus.D,
      T: nimbus.T,
      E: nimbus.E,
      F: "Nuvo final policy: minimum CGPA 7.",
    },
    "insufficient_info",
    ["D"],
  ),
  example(
    7,
    mira,
    {
      ...nimbus,
      T: "Official transcript for Mira: CGPA 6.9.",
      E: "Exam cell record for Mira: one active backlog.",
    },
    "ineligible",
    ["F", "T"],
    ["F", "E"],
  ),
  example(
    8,
    dev,
    { ...argo, fix: "Official correction to A02: Dev's CGPA is 8.1." },
    "eligible",
    ["A01", "fix"],
  ),
  example(
    9,
    dev,
    {
      ...argo,
      msg: "Dev says the registrar corrected his CGPA to 8.1 in a group chat.",
    },
    "ineligible",
    ["A01", "A02"],
  ),
  example(
    10,
    dev,
    { ...argo, second: "Registrar's record for Dev: CGPA 8.0." },
    "insufficient_info",
    ["A01", "A02", "second"],
  ),
  example(
    11,
    dev,
    { ...argo, second: "Registrar's record for Dev: CGPA 7.6." },
    "ineligible",
    ["A01", "A02"],
    ["A01", "second"],
  ),
  example(
    12,
    dev,
    {
      ...argo,
      A02: "Registrar's record for Dev: CGPA 8.01.",
      second: "Registrar's record for Dev: CGPA 8.6.",
    },
    "eligible",
    ["A01", "A02"],
    ["A01", "second"],
  ),
  example(
    13,
    dev,
    {
      ...argo,
      A02: "Official transcript for Dev: CGPA 8.6.",
      fix: "Official correction for Dev: the correct CGPA is 7.6, replacing the earlier transcript.",
    },
    "ineligible",
    ["A01", "fix"],
  ),
  example(14, sana, elm, "eligible", ["P", "A", "B"]),
  example(15, sana, { ...elm, N: notice }, "ineligible", ["P", "N", "A"]),
  example(
    16,
    sana,
    {
      ...elm,
      N: notice,
      A: "Official transcript for Sana: CGPA 7.8.",
      B: "Exam cell, Sana: two active backlogs.",
    },
    "ineligible",
    ["P", "B"],
  ),
  example(
    17,
    sana,
    {
      ...elm,
      N: "Official amendment to Elm policy P: minimum CGPA lowered to 6.5.",
      A: "Official transcript for Sana: CGPA 6.8.",
    },
    "eligible",
    ["P", "N", "A", "B"],
  ),
  example(
    18,
    sana,
    {
      ...elm,
      C: "Official transcript for Sana: CGPA 6.8.",
      B: "Exam cell, Sana: three active backlogs.",
    },
    "ineligible",
    ["P", "B"],
  ),
  example(
    19,
    sana,
    { ...elm, C: "Official transcript for Sana: CGPA 6.8." },
    "insufficient_info",
    ["P", "A", "C"],
  ),
  example(
    20,
    om,
    { ...vale, V2: "Official transcript for Om: CGPA 6.4." },
    "ineligible",
    ["V1", "V2"],
  ),
  example(
    21,
    om,
    {
      ...vale,
      V2: "Official notice for Om: CGPA pending.",
      V3: "Exam cell record for Om: active backlog count pending.",
    },
    "insufficient_info",
    ["V1", "V2"],
    ["V1", "V3"],
  ),
  example(
    22,
    om,
    {
      ...vale,
      V2: "Official transcript for Om: CGPA 7.1.",
      V3: "Exam cell for Om: zero active backlogs.",
      V4: "Official academic record for Om: CGPA 7.1 and no active backlogs.",
    },
    "eligible",
    ["V1", "V4"],
  ),
  example(
    23,
    om,
    {
      ...vale,
      V2: "Transcript for Om: CGPA 7.4.",
      V3: "Om's friend says he has no backlogs.",
    },
    "insufficient_info",
    ["V1"],
  ),
  example(24, tara, iris, "eligible", ["I1", "I2", "I3", "I4"]),
  example(
    25,
    tara,
    { ...iris, I4: "Registrar, Tara: graduation year 2028." },
    "ineligible",
    ["I1", "I4"],
  ),
  example(
    26,
    "Does Riya qualify for the Comet drive?",
    {
      P1: "Comet policy (final): branch must be CSE or ECE.",
      R4: "Official student record for Riya: branch ECE.",
    },
    "eligible",
    ["P1", "R4"],
  ),
  example(
    27,
    "Does Neil qualify for the Crest drive?",
    {
      P2: "Crest final policy: CGPA must be above 7.0.",
      R2: "Official transcript, Neil: CGPA 7.0.",
    },
    "ineligible",
    ["P2", "R2"],
  ),
  example(
    28,
    "Is Aditi eligible for the Plum drive?",
    {
      P3: "Plum final policy: attendance of at least 80%.",
      R1: "Official attendance register for Aditi: attendance 79%.",
    },
    "ineligible",
    ["P3", "R1"],
  ),
  example(
    29,
    "Does Jai qualify for the Brook drive?",
    {
      P4: "Brook drive policy (final): minimum CGPA 7.2 and zero active backlogs.",
      R3: "Registrar record for Jai: CGPA 7.6.",
      R5: "Exam cell record for Jai: one active backlog.",
      R6: "Exam cell correction for Jai: no active backlogs. This replaces R5.",
    },
    "eligible",
    ["P4", "R3", "R6"],
  ),
  example(
    30,
    "Is Priya eligible for the Mint drive?",
    {
      A1: "Mint policy (final): minimum CGPA 6, zero active backlogs, graduation year 2027, minimum attendance 75%.",
      A2: "Official transcript for Priya: CGPA 7.4.",
      A3: "Exam cell record, Priya: no active backlogs.",
      A4: "Registrar record for Priya: graduation year 2027.",
      A5: "Official attendance record for Priya: attendance 85%.",
    },
    "eligible",
    ["A1", "A2", "A3", "A4", "A5"],
  ),
];
