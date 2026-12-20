import { describe, expect, it } from "vitest";
import { startUrl } from "./open.ts";

describe("laden open", () => {
  it("opens the start page, the installed apps, a fresh check, or the adopt dialog for a file", () => {
    const base = new URL("http://127.0.0.1:47800/?token=t");
    expect(startUrl(base, "start").href).toBe("http://127.0.0.1:47800/?token=t");
    expect(startUrl(base, "installed").href).toBe("http://127.0.0.1:47800/installed?token=t");
    expect(startUrl(base, "updates").href).toBe("http://127.0.0.1:47800/installed?token=t&check=1");
    expect(startUrl(base, "start", "/x.AppImage").href).toBe(
      "http://127.0.0.1:47800/installed?token=t&adopt=1",
    );
  });
});
