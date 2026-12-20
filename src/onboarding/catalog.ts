import { campusJobs, campusListings } from "../../fixtures/multiple-match";
import { policy } from "../../workflows/nodes/policy";
import { kinds, modes, type Profile, roles } from "./profile";

type Role = Profile["roles"][number];
type Kind = Profile["kinds"][number];
type Job = {
  id: string;
  source: "Campus" | "Practice";
  title: string;
  host: string;
  role: Role;
  kind: Kind;
  skills: string[];
  deadline: string;
  years: string;
  mode: Profile["modes"][number] | null;
  city: string;
};
type Track = {
  fields: Profile["field"][];
  skills: string[];
  titles: [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
};
const tracks: Record<Role, Track> = {
  "Software engineering": {
    fields: ["Computer science", "Engineering"],
    skills: ["Java", "Python", "SQL", "TypeScript", "Git"],
    titles: [
      "Backend Engineering Intern",
      "Graduate API Engineer",
      "Open Infrastructure Fellow",
      "Systems Programming Scholarship",
      "Build for Transit Hackathon",
      "Distributed Systems Research Assistant",
      "Mobile Engineering Intern",
      "Junior Payments Engineer",
      "Test Automation Intern",
    ],
  },
  Frontend: {
    fields: ["Computer science", "Design"],
    skills: ["React", "TypeScript", "CSS", "JavaScript", "Git"],
    titles: [
      "Design Systems Intern",
      "Junior Web Engineer",
      "Accessible Web Fellow",
      "Web Creators Scholarship",
      "Interface Jam Hackathon",
      "Browser Performance Researcher",
      "React Native Intern",
      "Junior UI Engineer",
      "Web Accessibility Intern",
    ],
  },
  "Data science": {
    fields: ["Mathematics", "Computer science"],
    skills: ["SQL", "Excel", "Python", "Tableau", "Research"],
    titles: [
      "Product Insights Intern",
      "Graduate Data Analyst",
      "Public Data Fellow",
      "Statistics Scholarship",
      "City Data Hackathon",
      "Water Quality Researcher",
      "Risk Analytics Intern",
      "Junior BI Developer",
      "Operations Analytics Intern",
    ],
  },
  "AI & ML": {
    fields: ["Mathematics", "Computer science", "Engineering"],
    skills: ["Python", "PyTorch", "Research", "SQL", "C++"],
    titles: [
      "Language Models Intern",
      "Graduate ML Engineer",
      "Responsible AI Fellow",
      "Machine Learning Scholarship",
      "Robotics Vision Hackathon",
      "Speech Recognition Researcher",
      "Applied NLP Intern",
      "Junior Model Evaluation Engineer",
      "Computer Vision Intern",
    ],
  },
  Design: {
    fields: ["Design"],
    skills: ["Figma", "Research", "Illustration", "CSS", "Writing"],
    titles: [
      "Interaction Design Intern",
      "Junior Visual Designer",
      "Inclusive Design Fellow",
      "Creative Arts Scholarship",
      "Service Design Hackathon",
      "Human Factors Researcher",
      "UX Writing Intern",
      "Junior Product Designer",
      "Information Design Intern",
    ],
  },
  Product: {
    fields: ["Business", "Design"],
    skills: ["Research", "Excel", "SQL", "Figma", "Writing"],
    titles: [
      "Product Operations Intern",
      "Associate Product Manager",
      "Civic Technology Fellow",
      "Innovation Scholarship",
      "Product Sprint Hackathon",
      "Market Research Assistant",
      "Customer Insights Intern",
      "Product Strategy Associate",
      "Growth Product Intern",
    ],
  },
  Marketing: {
    fields: ["Business", "Other"],
    skills: ["Writing", "Excel", "Research", "SEO", "Analytics"],
    titles: [
      "Brand Strategy Intern",
      "Community Associate",
      "Public Media Fellow",
      "Digital Communications Scholarship",
      "Campaign Hackathon",
      "Consumer Behaviour Researcher",
      "Content Marketing Intern",
      "Junior SEO Analyst",
      "Growth Marketing Intern",
    ],
  },
  DevOps: {
    fields: ["Engineering", "Computer science"],
    skills: ["Docker", "Python", "Git", "Linux", "Kubernetes"],
    titles: [
      "Cloud Operations Intern",
      "Junior Reliability Engineer",
      "Open Infrastructure Automation Fellow",
      "Cloud Computing Scholarship",
      "Platform Reliability Hackathon",
      "Computing Efficiency Researcher",
      "Build Systems Intern",
      "Graduate Platform Engineer",
      "Observability Intern",
    ],
  },
};
const cities = [
  "Bengaluru",
  "Hyderabad",
  "Mumbai",
  "Delhi",
  "Pune",
  "Chennai",
  "Kolkata",
  "Ahmedabad",
];
const hosts = [
  "Moss Avenue",
  "Linen Harbour",
  "Cloudberry Trust",
  "Maple Arc",
  "Clover Kite",
  "Iris Commons",
  "Amber Reef",
  "Fig Orchard",
  "Teal Valley",
];
const formats: Kind[] = [...kinds, "Internship", "Full-time", "Internship"];
const practice = roles.flatMap((role, r) =>
  tracks[role].titles.map((title, i): Job => {
    const index = r * 9 + i;
    const mode = modes[(r + i) % 3] ?? "Remote";
    return {
      id: `P-${101 + index}`,
      source: "Practice",
      title,
      role,
      host: hosts[(i + r) % hosts.length] ?? "Moss Avenue",
      kind: formats[i] ?? "Internship",
      mode,
      city:
        mode === "Remote" ? "" : (cities[(i * 3 + r) % cities.length] ?? ""),
      skills: tracks[role].skills.filter((_, j) => (i + j) % 5 < 3),
      years: "2026-2032",
      deadline: new Date(
        Date.parse(policy.referenceTime) + (2 + (index % 21)) * 86400000,
      ).toISOString(),
    };
  }),
);

const campusRoles: Record<Role, string[]> = {
  "Software engineering": [
    "A-104",
    "A-106",
    "A-107",
    "A-111",
    "A-113",
    "A-115",
    "A-125",
    "B-203",
  ],
  Frontend: ["A-109", "A-118", "A-119", "B-204", "B-207", "B-211"],
  "Data science": [
    "A-105",
    "A-108",
    "A-110",
    "A-114",
    "A-117",
    "A-121",
    "A-126",
    "B-205",
    "B-206",
    "B-208",
  ],
  "AI & ML": ["A-116", "A-124", "B-210"],
  Design: ["A-123"],
  Product: ["A-112"],
  Marketing: ["B-209"],
  DevOps: ["A-120", "A-122"],
};
const campus: Job[] = [
  ...campusJobs.map((j) => ({
    id: j.id,
    roleKey: j.id,
    title: j.title,
    host: j.organization,
    kind: j.kind,
    skills: j.skills,
    years: j.years,
    deadline: j.closes,
  })),
  ...campusListings.map((j) => ({
    id: j.key,
    roleKey:
      "posting" in j
        ? (campusJobs.find((a) => "role" in a && a.role === j.posting)?.id ??
          j.key)
        : j.key,
    title: j.name,
    host: j.host,
    kind: j.category,
    skills: j.skills,
    years: j.eligible,
    deadline: j.applyBy,
  })),
].flatMap((j) => {
  const role = roles.find((r) => campusRoles[r].includes(j.roleKey));
  const kind = kinds.find((k) => k.toLowerCase() === j.kind.toLowerCase());
  if (!role || !kind || !j.years || !j.deadline) return [];
  return [
    {
      ...j,
      kind,
      role,
      source: "Campus" as const,
      mode: null,
      city: "",
      years: j.years,
      deadline: j.deadline,
    },
  ];
});
export const catalog: Job[] = [...campus, ...practice];
export function campusIds(result: {
  caseId: string;
  status: string;
  shortlist: { sourceId: string | null }[];
}) {
  if (result.caseId !== "multiple-match" || result.status === "unavailable")
    return [];
  const ids = new Set(result.shortlist.map((row) => row.sourceId));
  return campus.filter((job) => ids.has(job.id)).map((job) => job.id);
}
function accepts(years: string, year: string) {
  const span = /^(20\d\d)-(20\d\d)$/.exec(years);
  if (span)
    return Number(year) >= Number(span[1]) && Number(year) <= Number(span[2]);
  return (
    /^20\d\d(,\s*20\d\d)*$/.test(years) && years.split(/,\s*/).includes(year)
  );
}
export function rank(p: Profile, ids: string[]) {
  return catalog
    .filter(
      (job) =>
        (job.source === "Practice" || ids.includes(job.id)) &&
        accepts(job.years, p.year) &&
        Date.parse(job.deadline) >= Date.parse(policy.referenceTime),
    )
    .map((job) => {
      const reasons: string[] = [],
        missing: string[] = [];
      let points = 0;
      function prefer(
        key: string,
        selected: string[],
        actual: string | null,
        weight: number,
      ) {
        if (!selected.length) return;
        if (actual && selected.includes(actual)) {
          points += weight;
          reasons.push(actual);
        } else missing.push(key);
      }
      prefer("Role", p.roles, job.role, 10);
      prefer("Type", p.kinds, job.kind, 7);
      prefer("Work mode", p.modes, job.mode, 4);
      const skills = job.skills.filter((s) =>
        p.skills.some((t) => s.toLowerCase() === t.toLowerCase()),
      );
      if (p.skills.length && !skills.length) missing.push("Skills");
      reasons.push(...skills);
      points += skills.length * 2;
      if (p.field && tracks[job.role].fields.includes(p.field)) {
        points++;
        reasons.push(p.field);
      }
      if (
        p.city.trim() &&
        job.city &&
        p.city.trim().toLowerCase() === job.city.toLowerCase()
      ) {
        points += 3;
        reasons.push(job.city);
      }
      return { job, reasons, missing, points };
    })
    .sort(
      (a, b) =>
        a.missing.length - b.missing.length ||
        b.points - a.points ||
        Date.parse(a.job.deadline) - Date.parse(b.job.deadline) ||
        a.job.id.localeCompare(b.job.id),
    );
}
