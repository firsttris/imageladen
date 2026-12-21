import { describe, expect, it } from "vitest";
import { startUrl } from "./open.ts";

describe("laden open", () => {
  it("always opens at / and names the page to go on to, so the window keeps one name", () => {
    const base = new URL("http://127.0.0.1:47800/?token=t");
    expect(startUrl(base, "start").href).toBe("http://127.0.0.1:47800/?token=t");
    expect(startUrl(base, "installed").href).toBe("http://127.0.0.1:47800/?token=t&open=installed");
    expect(startUrl(base, "updates").href).toBe("http://127.0.0.1:47800/?token=t&open=updates");
    expect(startUrl(base, "start", "/x.AppImage").href).toBe("http://127.0.0.1:47800/?token=t&open=adopt");
  });
});
