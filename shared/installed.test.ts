import { expect, it } from "vitest";
import { type InstalledApp, versionBefore } from "./installed.ts";

const version = (tag: string, installedAt: string, activatedAt: string | null = installedAt) =>
  ({ version: tag, installedAt, activatedAt }) as InstalledApp["versions"][number];
const app = (activeVersion: string, ...versions: InstalledApp["versions"]) =>
  ({ activeVersion, versions }) as InstalledApp;
const now = Date.parse("2026-12-25T00:00:00Z");

it("offers the version before only while the update is new, and never a newer one", () => {
  const old = version("v1", "2026-11-01T00:00:00.000Z");
  const recent = version("v2", "2026-12-24T00:00:00.000Z");
  expect(versionBefore(app("v2", recent, old), now)).toBe("v1");
  expect(versionBefore(app("v2", recent), now)).toBeUndefined();
  expect(versionBefore(app("v2", version("v2", "2026-12-01T00:00:00.000Z"), old), now)).toBeUndefined();
  // Gone back to v1, which does not start either: v2 is not "before"
  const back = version("v1", "2026-11-01T00:00:00.000Z", "2026-12-24T10:00:00.000Z");
  expect(versionBefore(app("v1", recent, back), now)).toBeUndefined();
});
