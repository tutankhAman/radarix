import type { D1Database } from "@cloudflare/workers-types";

export type DemoEnv = { PUBLIC_DEMO?: string; DB?: D1Database };

// The header selects public access. It is never an operator credential.
export function isDemo(req: Request, env: DemoEnv) {
  return (
    env.PUBLIC_DEMO === "true" &&
    !req.headers.has("authorization") &&
    req.headers.get("x-sprout-access") === "demo"
  );
}

// One shared, nonrenewing allowance across all locations and visitors.
// Fit has its own smaller reservation ledger.
const caps = { radar: 500, discovery: 450, probe: 50 };
export async function reserveDemo(
  db: D1Database | undefined,
  feature: keyof typeof caps,
) {
  if (!db) return false;
  const row = await db
    .prepare(`INSERT INTO demo_usage(feature, used) VALUES (?,1)
 ON CONFLICT(feature) DO UPDATE SET used=used+1 WHERE used<? RETURNING used`)
    .bind(feature, caps[feature])
    .first();
  return !!row;
}
