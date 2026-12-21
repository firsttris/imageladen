import { describe, expect, it } from "vitest";
import { displayVersion } from "./tag.ts";

describe("displayVersion", () => {
  it("drops a prefix before the version", () => {
    expect(displayVersion("windows-v3.3.0")).toBe("v3.3.0");
    expect(displayVersion("windows-v2.4.1")).toBe("v2.4.1");
    expect(displayVersion("windows-v3.2.1-issue1422-test1")).toBe("v3.2.1-issue1422-test1");
    expect(displayVersion("app@1.2.0")).toBe("1.2.0");
    expect(displayVersion("release-2024.01.05")).toBe("2024.01.05");
  });

  it("leaves tags that start with their version as they are", () => {
    for (const tag of ["v0.1.0-rc3", "0.0.40", "3.19.13", "v1.2.3"]) expect(displayVersion(tag)).toBe(tag);
  });

  it("leaves tags without a dotted version as they are", () => {
    for (const tag of ["build-731-0d1788a", "UNKNOWN", "unknown", "nightly", "continuous", "app-v2"])
      expect(displayVersion(tag)).toBe(tag);
  });
});
