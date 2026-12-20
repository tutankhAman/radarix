import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { z } from "zod";
import { session } from "../../archive/api";
import { action, field, primary } from "../../archive/styles";
import type { Discovery } from "../contracts";
import { assess, emptyProfile, names, type Student } from "../fit/match";
import { report } from "../fit/schema";

const index = z.object({
  ready: z.boolean(),
  options: z.record(z.string(), report.nullable()),
});
type Index = z.infer<typeof index>;

function ProfileEditor({
  student,
  update,
}: {
  student: Student;
  update: (value: Student) => void;
}) {
  function change(key: keyof Student, value: string) {
    update({ ...student, [key]: value });
  }
  function text(key: keyof Student, label: string, placeholder: string) {
    return (
      <label>
        {label}
        <input
          className={field}
          autoComplete="off"
          type={key === "years" ? "number" : "text"}
          min={0}
          max={99}
          placeholder={placeholder}
          value={student[key]}
          maxLength={key === "skills" ? 912 : 160}
          onChange={(e) => change(key, e.target.value)}
        />
      </label>
    );
  }
  return (
    <details className="mb-3 border-b border-[#bdd8cd]">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[#006556]">
        Your profile · {Object.values(student).filter(Boolean).length} of 6
        filled
      </summary>
      <p className="mb-3 text-sm">
        Edits here last until you reset or reload. Your saved profile stays
        unchanged. Comparing skills and fields is free.
      </p>
      <div className="grid gap-3 text-sm font-medium sm:grid-cols-2 [&_label]:min-w-0">
        {text("degree", "Degree", "Bachelor’s")}
        {text("field", "Field of study", "Computer science")}
        <label>
          Study stage
          <select
            className={field}
            value={student.stage}
            onChange={(e) => change("stage", e.target.value)}
          >
            <option value="">Unspecified</option>
            <option value="enrolled">Currently enrolled</option>
            <option value="penultimate">Penultimate year</option>
            <option value="final">Final year</option>
            <option value="graduate">Recent graduate</option>
          </select>
        </label>
        {text("years", "Full years of experience", "0")}
        {text("skills", "Skills, separated by commas", "Python, SQL")}
        <label>
          Work authorization in India
          <select
            className={field}
            value={student.permission}
            onChange={(e) => change("permission", e.target.value)}
          >
            <option value="">Unspecified</option>
            <option value="yes">Authorized</option>
            <option value="no">Need sponsorship</option>
          </select>
        </label>
      </div>
      <button
        type="button"
        className={action}
        onClick={() => update(emptyProfile)}
      >
        Clear profile
      </button>
    </details>
  );
}

export type FitHandle = { reveal: (id: string) => void };
export function Fit({
  ref,
  result,
  student,
  update,
  busy,
}: {
  ref: Ref<FitHandle>;
  result: Discovery;
  student: Student;
  update: (value: Student) => void;
  busy: boolean;
}) {
  const [data, setData] = useState<Index | null>(null);
  const [choice, choose] = useState("");
  const [error, fail] = useState("");
  const [waiting, wait] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const panel = useRef<HTMLDetailsElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      reveal(id) {
        const el = panel.current;
        if (!el) return;
        choose(id);
        el.open = true;
        el.querySelector("summary")?.focus({ preventScroll: true });
        el.scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      },
    }),
    [],
  );
  const leads = result.leads.filter(
    (l) =>
      l.source === "jobicy" &&
      ["likely", "confirmed", "review"].includes(l.action),
  );
  if (result.policyVersion !== "discovery-v2" || !leads.length) return null;
  const available = leads.filter((l) => data?.options[l.id] === null);
  const selected = choice
    ? available.find((l) => l.id === choice)
    : available[0];
  const ranked = leads
    .flatMap((lead) => {
      const reading = data?.options[lead.id];
      return reading
        ? [
            {
              lead,
              partial: reading.partial,
              ...assess(lead, reading, student, result.profileId),
            },
          ]
        : [];
    })
    .sort(
      (a, b) => Number(a.blocker) - Number(b.blocker) || b.matches - a.matches,
    );
  async function load(id?: string) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    wait(true);
    fail("");
    try {
      const response = await fetch(`/api/discovery/fit/${result.requestId}`, {
        method: id ? "POST" : "GET",
        redirect: "error",
        cache: "no-store",
        headers: {
          "X-Sprout-Access": "demo",
          "Content-Type": "application/json",
          "X-Sprout-Session": session(),
        },
        body: id ? JSON.stringify({ id }) : null,
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(40000),
        ]),
      });
      if (!response.ok) throw Error();
      const value = await response.json();
      if (id && data) {
        const reading = report.parse(value);
        setData({ ...data, options: { ...data.options, [id]: reading } });
        choose("");
      } else setData(index.parse(value));
    } catch {
      if (!controller.signal.aborted)
        fail(
          id
            ? "We couldn’t verify the response. Reload saved checks before trying again."
            : "Couldn’t load saved checks. Your original results are still available.",
        );
    } finally {
      active.current = null;
      wait(false);
    }
  }
  return (
    <details
      ref={panel}
      className="mt-2 min-w-0 scroll-mt-4 rounded-2xl bg-[#f1efff] px-4 wrap-anywhere open:pb-3"
      onToggle={(e) => {
        if (e.currentTarget.open && !data && !error) void load();
      }}
    >
      <summary className="cursor-pointer py-4 font-semibold text-[#443583]">
        AI profile fit · {leads.length} Jobicy{" "}
        {leads.length === 1 ? "role" : "roles"}
      </summary>
      <p className="text-sm">
        Choose one description for Xpectrum and Meta Muse Ember to read. Each
        new check uses credits. Himalayas stays on standard screening.
      </p>
      <ProfileEditor student={student} update={update} />
      {selected && data?.ready && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-60 text-sm font-medium">
            Jobicy role
            <select
              className={field}
              value={selected.id}
              onChange={(e) => choose(e.target.value)}
              disabled={waiting}
            >
              {available.map((l) => (
                <option value={l.id} key={l.id}>
                  {l.company} · {l.title}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={primary}
            disabled={waiting || busy || !!error}
            onClick={() => void load(selected.id)}
          >
            Check fit with AI
          </button>
        </div>
      )}
      {data && !data.ready && (
        <p className="text-sm">
          New AI checks are paused. Saved checks remain available.
        </p>
      )}
      {data && choice && !selected && (
        <p className="text-sm">
          {data.options[choice]
            ? "This role has a saved check below."
            : "No description is available for this role."}{" "}
          {available.length > 0 && (
            <button type="button" className={action} onClick={() => choose("")}>
              Choose another role
            </button>
          )}
        </p>
      )}
      {data?.ready && !choice && !selected && (
        <p className="text-sm">
          No more descriptions available for this search.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div role="status" className="mt-2 text-sm">
        {waiting
          ? "Checking…"
          : ranked.length
            ? `${ranked.length} checked · Ordered by profile overlap. Verify eligibility and deadlines separately.`
            : ""}
      </div>
      {ranked.map(
        ({ lead, checks, partial, matches, findings, blocker, incomplete }) => (
          <article
            key={lead.id}
            className={`mt-3 rounded-2xl border bg-white p-4 ${lead.id === choice ? "border-[#6749a1]" : "border-[#c9d6d1]"}`}
          >
            <h3 className="font-semibold">{lead.title}</h3>
            <p className="text-sm">
              {lead.company} · {lead.location}
            </p>
            <p className="mt-2 font-semibold text-[#005548]">
              {matches} {matches === 1 ? "overlap" : "overlaps"}
              {blocker ? " · Possible mismatch" : ""}
            </p>
            {partial && (
              <p className="text-sm">
                Selected excerpts only. Read the full listing for additional
                requirements.
              </p>
            )}
            {incomplete && (
              <p className="text-sm">
                {lead.region !== "yes"
                  ? "Confirm the employer accepts applicants in your location. "
                  : null}
                {lead.details?.conflict
                  ? "Ask the employer to clarify conflicting requirements. "
                  : null}
                {checks.length > 0 && (
                  <>Review the quoted requirements for {checks.join(", ")}.</>
                )}
              </p>
            )}
            {!findings.length ? (
              <p>No supported conditions found.</p>
            ) : (
              <details>
                <summary className="cursor-pointer py-3 font-semibold text-[#006556]">
                  AI evidence · {findings.length}
                </summary>
                <ul className="divide-y divide-[#d7ded8] text-sm">
                  {[...new Set(findings.map((f) => f.quote))].map((quote) => (
                    <li key={quote} className="py-3">
                      {findings
                        .filter((f) => f.quote === quote)
                        .map((f) => (
                          <p key={JSON.stringify(f)}>
                            <strong
                              className={
                                f.signal === "Overlap" ? "text-[#006556]" : ""
                              }
                            >
                              {names[f.kind]} · {f.value} · {f.signal}
                            </strong>{" "}
                            · {f.level}
                          </p>
                        ))}
                      <blockquote className="mt-1 border-l-2 border-[#bdd8cd] pl-3">
                        {quote}
                      </blockquote>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <a
              href={lead.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center font-semibold text-[#006556] underline"
            >
              Verify on Jobicy ↗
            </a>
          </article>
        ),
      )}
      <button
        type="button"
        className={action}
        disabled={waiting}
        onClick={() => void load()}
      >
        Reload saved checks
      </button>
    </details>
  );
}
