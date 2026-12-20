import { CircleCheck, CircleHelp, CircleX } from "lucide-react";
import intake from "../samples/commercial/meridian-batch.json";
import batch from "../samples/commercial/meridian-batch.json?url";
import kabir from "../samples/commercial/meridian-kabir.docx?url";
import leela from "../samples/commercial/meridian-leela.docx?url";
import policy from "../samples/commercial/meridian-policy.pdf?url";
import transcript from "../samples/commercial/meridian-register.docx?url";

export { batch, policy };
export const sampleJSON = JSON.stringify(intake[0], null, 2);
export const sampleText =
  intake[0]?.documents.map((d) => `[${d.id}] ${d.text}`).join("\n\n") ?? "";
export const samples = {
  nila: {
    name: "Nila Menon",
    outcome: "Eligible",
    icon: CircleCheck,
    url: transcript,
    file: "meridian-register.docx",
  },
  kabir: {
    name: "Kabir Das",
    outcome: "Ineligible",
    icon: CircleX,
    url: kabir,
    file: "meridian-kabir.docx",
  },
  leela: {
    name: "Leela Sen",
    outcome: "Insufficient information",
    icon: CircleHelp,
    url: leela,
    file: "meridian-leela.docx",
  },
};
export type Sample = keyof typeof samples;

export async function loadSample(
  sample: Sample | "batch",
  signal: AbortSignal,
) {
  async function load(url: string, name: string) {
    const response = await fetch(url, { signal });
    if (!response.ok)
      throw Error("Could not open the sample files. Try again.");
    return new File([await response.blob()], name);
  }
  if (sample === "batch") return [await load(batch, "meridian-batch.json")];
  const { url, file } = samples[sample];
  return Promise.all([load(policy, "policy.pdf"), load(url, file)]);
}
