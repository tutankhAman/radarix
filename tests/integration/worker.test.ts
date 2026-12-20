import { expect, test } from "vitest";
import config from "../../wrangler.json";

test("the Worker supports fetch redirect rejection for authenticated POSTs", () => {
  expect(config).toMatchObject({
    compatibility_flags: expect.arrayContaining([
      "fetch_redirect_error",
      "enable_request_signal",
    ]),
  });
});
