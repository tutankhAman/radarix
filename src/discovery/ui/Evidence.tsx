import type { Lead } from "../contracts";
import { type DescriptionEvidence, type Field, fields } from "../evidence";

const names: Record<Field, string> = {
  cohort: "Graduation year",
  degree: "Degree",
  branch: "Field of study",
  enrollment: "Enrollment",
  skills: "Skills",
  experience: "Experience",
  authorization: "Work authorization",
  deadline: "Application deadline",
};
const strength = {
  required: "Required",
  preferred: "Preferred",
  explicit: "Explicit",
  unclear: "Unclear",
};

export function closingLabel(item: Lead, local: (value: string) => string) {
  const details = item.details;
  if (details?.closing === "date")
    return `Application deadline · ${details.date} · Time unknown`;
  if (details?.closing === "rolling") return "Rolling applications";
  if (details?.closing === "conflict")
    return "Conflicting application deadlines";
  if (item.deadline)
    return (
      (item.action === "expired" ? "Application deadline · " : "Apply by ") +
      local(item.deadline)
    );
  return "Application deadline unknown";
}

function Findings({ findings }: { findings: DescriptionEvidence["findings"] }) {
  const missing = fields.filter((f) => !findings.some((e) => e.field === f));
  return (
    <>
      <dl className="divide-y divide-[#d7ded8]">
        {findings.map((finding) => (
          <div
            key={JSON.stringify(finding)}
            className="grid items-start gap-1.5 py-3 sm:grid-cols-[145px_1fr] sm:gap-x-4"
          >
            <dt className="font-medium text-[#50625c]">
              {names[finding.field]}
            </dt>
            <dd className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                {!finding.quote.startsWith(finding.value) && (
                  <strong className="font-semibold">{finding.value}</strong>
                )}
                <span
                  className={
                    finding.strength === "unclear"
                      ? "text-sm font-medium text-[#804600]"
                      : "text-sm font-medium text-[#006556]"
                  }
                >
                  {strength[finding.strength]}
                </span>
              </div>
              <blockquote className="mt-1 border-l-2 border-[#c9d6d1] pl-3 whitespace-pre-wrap">
                {finding.quote}
              </blockquote>
            </dd>
          </div>
        ))}
      </dl>
      {missing.length > 0 && (
        <p className="border-t border-[#d7ded8] py-3 text-sm text-[#50625c]">
          No excerpt for {missing.map((f) => names[f].toLowerCase()).join(", ")}
          .
        </p>
      )}
    </>
  );
}

export function Evidence({ item }: { item: Lead }) {
  const details = item.details;
  if (!details) return null;
  if (details.state === "missing")
    return (
      <p className="mt-3 text-sm text-[#50625c]">
        Description unavailable. No excerpts to check.
      </p>
    );
  const findings = [
    ...new Map(
      details.findings.map((finding) => [JSON.stringify(finding), finding]),
    ).values(),
  ].sort((a, b) => fields.indexOf(a.field) - fields.indexOf(b.field));
  return (
    <div className="mt-3 text-[15px]">
      {details.conflict && (
        <p className="font-medium text-[#804600]">
          Conflicting evidence. Check the original wording.
        </p>
      )}
      {details.state === "truncated" && (
        <p className="font-medium text-[#804600]">
          Description incomplete. Some requirements may be missing.
        </p>
      )}
      {findings.length === 0 ? (
        <p className="text-sm text-[#50625c]">
          No eligibility or deadline excerpts found.
        </p>
      ) : (
        <details className="rounded-lg open:border open:border-[#d7ded8] open:bg-white open:px-4">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[#006556] hover:underline">
            Source evidence · {findings.length}
            {item.cohorts?.length &&
            details.state === "read" &&
            !details.conflict ? (
              <span className="block text-sm font-medium text-[#50625c]">
                Graduation years listed · {item.cohorts.join(", ")}
              </span>
            ) : null}
            <span className="sr-only"> for {item.title}</span>
          </summary>
          <Findings findings={findings} />
        </details>
      )}
    </div>
  );
}
