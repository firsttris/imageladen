import { describe, expect, it } from "vitest";
import { buildName, displayVersion, isRolling, releaseTag } from "./tag.ts";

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

describe("rolling releases", () => {
  it("are tags that name no version or date", () => {
    for (const tag of ["continuous", "nightly", "Latest", "continuous-master", "nightly-x64"])
      expect(isRolling(tag), tag).toBe(true);
    for (const tag of ["v1.2.3", "nightly-2026-12-25", "latest-1.0", "unknown", "app-v2", "mainline"])
      expect(isRolling(tag), tag).toBe(false);
  });

  it("have builds named by their digest, which lead back to the tag", () => {
    const build = buildName("continuous", "sha256:3F2A91C0ffff");
    expect(build).toBe("continuous+3f2a91c0");
    expect(releaseTag(build)).toBe("continuous");
    for (const version of ["v1.2.3+3f2a91c0", "continuous", "v1.2.3"])
      expect(releaseTag(version)).toBe(version);
  });
});
