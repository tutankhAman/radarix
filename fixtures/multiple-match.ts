export const multiple = [
  {
    id: "A-104",
    title: "Tools Internship",
    organization: "Spruce Labs",
    skills: ["SQL", "Python"],
  },
  {
    id: "A-105",
    title: "Analytics Internship",
    organization: "Lake House",
    skills: ["SQL"],
  },
  {
    id: "A-106",
    title: "Platform Internship",
    organization: "Signal Grove",
    skills: ["Python", "TypeScript"],
  },
].map((row) => ({
  ...row,
  kind: "Internship",
  years: "2026-2028",
  closes: "2026-12-24T18:00:00+05:30",
  url: `https://careers.example/jobs/${row.id}`,
}));
