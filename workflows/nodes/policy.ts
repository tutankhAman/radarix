export const policy = {
  version: "synthetic-v1",
  preferredType: "internship",
  typeWeight: 50,
  skills: ["typescript", "sql", "python"],
  skillWeight: 50,
  referenceTime: "2026-12-18T09:00:00+05:30",
};
export function profile(id: string) {
  if (id !== "class-2027" && id !== "class-2028")
    throw Error("Unknown synthetic profile");
  return { year: id === "class-2027" ? 2027 : 2028 };
}
