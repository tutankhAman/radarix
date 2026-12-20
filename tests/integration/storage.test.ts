import { readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, test } from "vitest";
import { type Review, type Snapshot, Store } from "../../src/db/store";

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: "storage",
        script: "export default {fetch(){return new Response()}}",
        modules: true,
        d1Databases: ["DB"],
      },
    ],
  }),
);
const db = await runtime.getD1Database("DB", "storage");
const store = new Store(db);
beforeAll(async () => {
  const migration = ["0001_archive", "0002_leases"]
    .map((name) => readFileSync(`migrations/${name}.sql`, "utf8"))
    .join("\n");
  for (const statement of migration.split(";")) {
    if (statement.trim()) await db.prepare(statement).run();
  }
});
afterAll(() => runtime.dispose());

function sample(
  requestId: string,
  parentRunId: string | null = null,
): Snapshot {
  return {
    requestId,
    runId: `run-${requestId}`,
    parentRunId,
    caseId: "morning-five",
    archiveStatus: "not-configured",
    reviewQueue: [{ key: "B:1" }, { key: "A:2" }],
  };
}
function amendment(parentRunId: string): Review {
  return {
    parentRunId,
    itemId: "B:1",
    revision: 0,
    field: "eligibility",
    value: "2027",
    evidence: "Organizer confirms class of 2027",
    actor: "reviewer",
  };
}
async function seed(id: string) {
  return store.save("owner", id, id, sample(id));
}

test("a manual request is reserved once and only its owner can resume it", async () => {
  const id = "manual";
  expect(
    await Promise.all([
      store.reserve("owner", id, id),
      store.reserve("owner", id, id),
    ]).then((results) => results.sort()),
  ).toEqual(["new", "pending"]);
  expect(await store.reserve("intruder", id, id)).toBe("conflict");
  expect(await store.reserve("owner", id, "different")).toBe("conflict");
  await store.release("intruder", id);
  expect(await store.reserve("owner", id, id)).toBe("pending");
  await store.release("owner", id);
  expect(await store.reserve("owner", id, id)).toBe("new");
  const saved = await seed(id);
  expect(saved).toEqual({ ...sample(id), archiveStatus: "saved" });
  await store.release("owner", id);
  expect(await store.reserve("owner", id, id)).toEqual(saved);
  expect(await store.get("intruder", saved.runId)).toBeNull();
  expect(await store.get("owner", saved.runId)).toEqual(saved);
});

test("concurrent schedule callbacks deduplicate without reserving first", async () => {
  const id = "09:00/2027/morning-five/v1";
  const [first, second] = await Promise.all([seed(id), seed(id)]);
  expect(first).toEqual(second);
  expect(
    await db
      .prepare("SELECT count(*) AS n FROM runs WHERE request_id=?")
      .bind(id)
      .first("n"),
  ).toBe(1);
  const { reviewQueue, ...rest } = sample(id);
  const reordered = { reviewQueue, ...rest };
  expect(await store.save("owner", id, id, reordered)).toEqual(first);
  await expect(
    store.save("owner", id, id, { ...first, caseId: "other" }),
  ).rejects.toThrow("conflict");
  await expect(store.save("owner", id, "changed", first)).rejects.toThrow(
    "conflict",
  );
  await expect(store.save("intruder", id, id, first)).rejects.toThrow(
    "conflict",
  );
  await expect(
    store.save("owner", "new", "new", { ...sample("new"), runId: first.runId }),
  ).rejects.toThrow("conflict");
  expect(await store.reserve("owner", "new", "new")).toBe("new");
});

test("a database error writing the review rows rolls back the run and allows a retry", async () => {
  const id = "partial";
  await store.reserve("owner", id, id);
  await db
    .prepare(
      "CREATE UNIQUE INDEX force_failure ON review_items(run_id) WHERE run_id='run-partial'",
    )
    .run();
  try {
    await expect(seed(id)).rejects.toThrow(/UNIQUE/);
    expect(await store.get("owner", sample(id).runId)).toBeNull();
    expect(await store.reserve("owner", id, id)).toBe("pending");
  } finally {
    await db.prepare("DROP INDEX force_failure").run();
  }
  expect(await seed(id)).toEqual({ ...sample(id), archiveStatus: "saved" });
});

test("amendments require a matching parent, held item, actor, evidence and initial revision", async () => {
  const { runId } = await seed("validation");
  const review = amendment(runId);
  for (const change of [
    { revision: 1 },
    { parentRunId: "missing" },
    { itemId: "missing" },
    { actor: " " },
    { evidence: "   " },
    { value: "" },
  ]) {
    const invalid = { ...review, ...change };
    expect(await store.reserve("owner", "bad", "bad", invalid)).toBe(
      "conflict",
    );
    await expect(
      store.save(
        "owner",
        "bad",
        "bad",
        sample("bad", invalid.parentRunId),
        invalid,
      ),
    ).rejects.toThrow("conflict");
  }
  expect(await store.reserve("intruder", "bad", "bad", review)).toBe(
    "conflict",
  );
  await expect(
    store.save("intruder", "bad", "bad", sample("bad", runId), review),
  ).rejects.toThrow("conflict");
  await expect(
    store.save("owner", "bad", "bad", sample("bad", runId)),
  ).rejects.toThrow("conflict");
  await expect(
    store.save("owner", "bad", "bad", sample("bad"), review),
  ).rejects.toThrow("conflict");
  expect(await store.reserve("owner", "bad", "bad", review)).toBe("new");
});

test("only one child reserves a parent, persists an immutable revision and can be retried", async () => {
  const parent = await seed("review");
  const review = amendment(parent.runId);
  const other = { ...review, itemId: "A:2" };
  const claims = await Promise.all([
    store.reserve("owner", "r1", "r1", review),
    store.reserve("owner", "r2", "r2", other),
  ]);
  expect([...claims].sort()).toEqual(["conflict", "new"]);
  await store.release("owner", claims[0] === "new" ? "r1" : "r2");
  const child = sample("r3", parent.runId);
  expect(await store.reserve("owner", "r3", "r3", review)).toBe("new");
  expect(await store.reserve("owner", "r3", "r3", other)).toBe("conflict");
  await expect(store.save("owner", "r3", "r3", child, other)).rejects.toThrow(
    "conflict",
  );
  const saved = await store.save("owner", "r3", "r3", child, review);
  expect(await store.save("owner", "r3", "r3", child, review)).toEqual(saved);
  expect(await store.reserve("owner", "r3", "r3", review)).toEqual(saved);
  expect(await store.reserve("owner", "r4", "r4", other)).toBe("conflict");
  await expect(
    store.save("owner", "r4", "r4", sample("r4", parent.runId), review),
  ).rejects.toThrow("conflict");
  expect(await store.get("owner", parent.runId)).toEqual(parent);
  const history = await db
    .prepare("SELECT * FROM review_revisions WHERE parent_run_id=?")
    .bind(parent.runId)
    .all();
  expect(history.results).toMatchObject([
    {
      revision: 1,
      field: review.field,
      value: review.value,
      evidence: review.evidence,
      actor: review.actor,
      item_id: review.itemId,
      child_run_id: saved.runId,
    },
  ]);
  expect(
    await store.reserve(
      "owner",
      "grandchild",
      "grandchild",
      amendment(saved.runId),
    ),
  ).toBe("new");
});

test("unreserved review callbacks race atomically and the loser leaves no claim", async () => {
  const parent = await seed("callback");
  const review = amendment(parent.runId);
  const ids = ["callback-a", "callback-b"];
  const outcomes = await Promise.allSettled(
    ids.map((id) =>
      store.save("owner", id, id, sample(id, parent.runId), review),
    ),
  );
  expect(outcomes.filter((item) => item.status === "fulfilled")).toHaveLength(
    1,
  );
  const loser = outcomes.find((item) => item.status === "rejected");
  expect(loser?.reason).toEqual(Error("conflict"));
  const lostId =
    outcomes[0]?.status === "rejected" ? "callback-a" : "callback-b";
  expect(await store.get("owner", sample(lostId).runId)).toBeNull();
  expect(await store.reserve("owner", lostId, lostId)).toBe("new");
});

test("reject mismatched identities and duplicate queue keys before saving", async () => {
  const id = "invalid";
  const original = sample(id);
  for (const row of [
    { ...original, requestId: "different" },
    { ...original, reviewQueue: [{ key: "fake" }, { key: "fake" }] },
    { ...original, reviewQueue: [{ key: " " }] },
    { ...original, runId: "" },
  ])
    await expect(store.save("owner", id, id, row)).rejects.toThrow("conflict");
  expect(await store.reserve("", id, id)).toBe("conflict");
  expect(await store.reserve("owner", id, id)).toBe("new");
});

test("a retry cannot append held items to an immutable snapshot", async () => {
  const id = "no-queue";
  const saved = await store.save("owner", id, id, {
    ...sample(id),
    reviewQueue: [],
  });
  await expect(seed(id)).rejects.toThrow("conflict");
  expect(await store.get("owner", saved.runId)).toEqual(saved);
  expect(
    await store.reserve(
      "owner",
      "invented",
      "invented",
      amendment(saved.runId),
    ),
  ).toBe("conflict");
});

test("only one retry reclaims an abandoned request and committed runs never expire", async () => {
  const args = ["operator", "abandoned", "five"] as const;
  expect(await store.reserve(...args)).toBe("new");
  const expire = () =>
    db
      .prepare("UPDATE requests SET reserved_at=0 WHERE request_id='abandoned'")
      .run();
  await expire();
  expect(
    (
      await Promise.all([store.reserve(...args), store.reserve(...args)])
    ).sort(),
  ).toEqual(["new", "pending"]);
  const saved = await store.save(...args, {
    caseId: "five",
    requestId: "abandoned",
    runId: "recovered",
    reviewQueue: [],
    parentRunId: null,
  });
  await expire();
  expect(await store.reserve(...args)).toEqual(saved);
});
