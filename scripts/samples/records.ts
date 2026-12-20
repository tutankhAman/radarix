// The register is a case file, not a fixture of expected outcomes. The keys
// stay constant across students so a reviewer can compare the same source.
const policy = [
  "FIELDSTONE COLLEGE     /     CAREERS OFFICE\nMeridian Analytics\nGraduate analyst intake   /   December 2026   /   Fictional campus exercise",
  "Meridian Analytics draft policy: minimum CGPA 7.75 and no active backlogs. Circulated for faculty comment on 28 November 2026.",
  "Meridian Analytics final policy: minimum CGPA 7.50, no active backlogs and graduation year 2027. Approved on 4 December. This version replaces the November draft.",
  "Measurement basis. Use the cumulative score as printed to two decimal places. Do not round an individual result up to the threshold.",
  "Academic standing. A paper passed on revaluation is closed once the examinations team has posted the clearance. A payment receipt alone does not establish clearance.",
  "Role brief. Graduate analysts reconcile merchant settlements and investigate breaks between billing exports and the bank ledger. The team is based in Pune.",
  "Compensation note. The offer includes INR 720,000 fixed annually. A separate relocation allowance is reimbursed against receipts.",
  "Assessment schedule. Shortlisted candidates have 45 minutes to trace discrepancies in a fictional returns ledger. A panel discussion follows the written exercise.",
  "Access arrangements. Candidates can request an accessible workstation or extra setup time through the careers desk before the seating plan is issued.",
  "Document control. Issued under reference FC-MA-26. Keep the original and every signed revision together. The careers desk closes intake at 16:00 IST on 18 December.",
];
type Candidate = {
  name: string;
  original: string;
  revision: string;
  backlogs: string;
  year: number;
  project: string;
  dispute: string;
  resolution: string;
  message: string;
};
const candidates: Candidate[] = [
  {
    name: "Nila Menon",
    original: "7.48",
    revision: "Official correction to R3, Nila Menon: corrected CGPA 7.51.",
    backlogs: "no active backlogs",
    year: 2027,
    project:
      "Matched refund requests to card settlements using invoice references. Flagged split reversals for manual review.",
    dispute:
      "The export counted a two-credit data lab twice after a section transfer. The second line has the same assessment key.",
    resolution:
      "The audit team removed the duplicate attempt. The registrar issued a replacement score on 12 December.",
    message:
      "Nila fell below 7.50 on the first list. I heard the shortlist was locked before the lab credits were fixed.",
  },
  {
    name: "Kabir Das",
    original: "7.54",
    revision: "Registrar correction to R3, Kabir Das: corrected CGPA 7.49.",
    backlogs: "no active backlogs",
    year: 2027,
    project:
      "Rebuilt a daily cash reconciliation from branch deposit slips and located a duplicated deposit batch.",
    dispute:
      "A two-credit seminar was entered as a four-credit course. The department sent the original credit schedule.",
    resolution:
      "The registrar reduced the weight of the seminar and released a corrected aggregate on 11 December.",
    message:
      "Kabir has 7.54 on my copy of the spreadsheet. That copy was sent to everyone on Monday.",
  },
  {
    name: "Leela Sen",
    original: "7.63",
    revision: "Registrar record for Leela Sen: CGPA 7.46.",
    backlogs: "no active backlogs",
    year: 2027,
    project:
      "Designed a checkout funnel report for a campus cooperative and separated failed payments from abandoned baskets.",
    dispute:
      "The student copy and the office extract show different totals for a research elective. Both documents carry valid seals.",
    resolution:
      "The marks office requested the examiner's source sheet. Neither signed record has been withdrawn.",
    message:
      "The higher number is on the printed copy. Surely that makes it the one that counts.",
  },
  {
    name: "Adil Kumar",
    original: "8.21",
    revision: "Registrar record for Adil Kumar: CGPA 8.21.",
    backlogs: "one active backlog",
    year: 2027,
    project:
      "Measured delivery exceptions by route and separated address errors from damaged packages.",
    dispute:
      "An application for revaluation of the signals paper was received with a paid fee receipt.",
    resolution:
      "The script has been sent to a second examiner. No pass entry has been issued as of 16 December.",
    message:
      "Adil paid for the recheck already, so the failed paper should disappear from the list.",
  },
  {
    name: "Sana Paul",
    original: "7.50",
    revision: "Registrar record for Sana Paul: CGPA 7.50.",
    backlogs: "zero active backlogs",
    year: 2027,
    project:
      "Audited subscription renewals and separated bank retries from repeat orders using transaction dates.",
    dispute:
      "The intake spreadsheet displayed one decimal place. The candidate requested a copy showing the full precision.",
    resolution:
      "The registrar supplied an extract showing both decimal places. No marks were altered.",
    message:
      "My mentor thinks students exactly on the cutoff have to appeal before they can attend.",
  },
  {
    name: "Rohan Shah",
    original: "7.92",
    revision: "Registrar record for Rohan Shah: CGPA 7.92.",
    backlogs: "active backlog count pending verification",
    year: 2027,
    project:
      "Checked fabricated claim receipts for overlapping service periods and documented the review process.",
    dispute:
      "The summer term migration omitted the practical examination ledger for one section.",
    resolution:
      "A duplicate marks book has been requested. The examinations team has not yet certified the outstanding paper count.",
    message:
      "Rohan told me all his papers were clear. We could fill the blank in the tracker ourselves.",
  },
  {
    name: "Priya Nair",
    original: "8.43",
    revision: "Registrar record for Priya Nair: CGPA 8.43.",
    backlogs: "no active backlogs",
    year: 2028,
    project:
      "Compared monthly renewal invoices against contract dates for a simulated equipment leasing business.",
    dispute:
      "The candidate transferred into the extended programme. An old society directory still lists the previous cohort.",
    resolution:
      "The degree office confirmed the extended programme schedule. The society has been asked to refresh its directory.",
    message:
      "Priya started college with our group, so she must finish at the same time.",
  },
  {
    name: "Tejas Rao",
    original: "7.44",
    revision: "Official correction to R3, Tejas Rao: corrected CGPA 7.68.",
    backlogs: "no active backlogs",
    year: 2027,
    project:
      "Tested how credit notes issued after month end affect reported revenue in a sample wholesale ledger.",
    dispute:
      "A supervised industry project had been recorded as incomplete even though the supervisor had submitted a mark.",
    resolution:
      "The project mark was posted on 14 December. The replacement aggregate includes all completed credits.",
    message:
      "Tejas missed the project deadline according to the first export. I doubt they will look at another copy.",
  },
];
function register(c: Candidate, index: number) {
  const ref = `MA-26-${241 + index}`;
  return [
    `FIELDSTONE COLLEGE     /     CAREERS OFFICE\nStudent evidence register\n${c.name}    /    ${ref}    /    16 December 2026    /    Fictional campus exercise`,
    `Intake desk. Application ${ref} was received on ${6 + index} December through the campus hiring form. Identity confirmed at the counter.`,
    `Official transcript for ${c.name}: CGPA ${c.original}. Issued on 2 December 2026.`,
    c.revision,
    `Exam cell record for ${c.name}: ${c.backlogs}. Extract dated 16 December 2026.`,
    `Registrar record for ${c.name}: graduation year ${c.year}. Degree audit reference ${ref}.`,
    `Enquiry log. ${c.dispute}`,
    `Desk response. ${c.resolution}`,
    `Group chat, unverified. ${c.message}`,
    `Custody note. The signed pages are held in folder ${ref}. The chat excerpt has no seal and was retained to explain the enquiry.`,
    `FIELDSTONE COLLEGE     /     CAREERS OFFICE\nRecruitment correspondence\n${c.name}    /    ${ref}    /    Supporting material`,
    `Portfolio abstract. ${c.project}`,
    `Interview allocation. A provisional slot is reserved in room ${index % 2 ? "B" : "A"} at ${10 + Math.floor(index / 2)}:15 IST on 21 December, subject to screening.`,
    "Panel note. Each candidate will be asked to explain one disputed line item to a merchant without referring to internal system codes.",
    `Equipment ticket. The desk has assigned workstation WS-${32 + index} with a spreadsheet editor and a read-only copy of the exercise data.`,
    "Candidate briefing. Bring the original campus identity card. A digital copy of the seating slip is sufficient at the entrance.",
    "Student society post. Last year's applicants were all asked to complete a second test. The organisers have not confirmed one this year.",
    `Consent receipt. ${c.name} authorised release of the academic extracts for this application only. No personal contact details accompany the file.`,
    "Escalation route. Refer unresolved differences in signed marks to the examinations desk. Refer cohort discrepancies to the degree office.",
    `File close. The coordinator checked both sections of ${ref} against the intake log on 16 December. Later correspondence must be filed separately.`,
  ];
}
function records(prefix: string, lines: string[]) {
  return lines.map((text, i) => ({ id: `${prefix}${i + 1}`, text }));
}
export const intake = candidates.map((c, i) => ({
  case_id: `MA-26-${241 + i}`,
  question: `Does ${c.name} qualify for the Meridian Analytics drive?`,
  documents: [...records("P", policy), ...records("R", register(c, i))],
}));
