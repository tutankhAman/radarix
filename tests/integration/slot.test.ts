import { expect, test, vi } from "vitest";
import { schedule } from "../../src/routes/api/radar/schedule";
import { main } from "../../workflows/scheduler/slot";

test("daily slot is stable across retries, differs by day, and ignores the host time zone", async () => {
  vi.useFakeTimers();
  try {
    const read = async (now: string) => {
      vi.setSystemTime(new Date(now));
      return schedule(JSON.parse(main({}).payload));
    };
    const start = await read("2026-12-20T03:30:01Z");
    expect(start?.scheduledFor).toBe("2026-12-20T03:30:00.000Z");
    expect(await read("2026-12-21T03:29:59Z")).toEqual(start);
    expect((await read("2026-12-21T03:30:00Z"))?.requestId).not.toBe(
      start?.requestId,
    );
    expect(
      await schedule({
        ...JSON.parse(main({}).payload),
        slot: "2026-12-21T03:29:00Z",
      }),
    ).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
