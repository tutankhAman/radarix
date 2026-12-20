export type DemoEnv = { PUBLIC_DEMO?: string };

// The header selects public access. It is never an operator credential.
export function isDemo(req: Request, env: DemoEnv) {
  return (
    env.PUBLIC_DEMO === "true" &&
    !req.headers.has("authorization") &&
    req.headers.get("x-sprout-access") === "demo"
  );
}
