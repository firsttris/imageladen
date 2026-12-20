import { describe, expect, it } from "vitest";
import { openDatabase } from "../db/client.ts";
import { getInstalled, listInstalled, recordInstall, removeRecord } from "./index.ts";

const item = (version: string) => ({
  id: "kapitaen",
  name: "Kapitän",
  repo: "seefahrt/kapitaen",
  source: "catalog" as const,
  desktopFile: "/home/u/.local/share/applications/imageladen-kapitaen.desktop",
  iconFiles: ["/home/u/.local/share/icons/hicolor/256x256/apps/imageladen-kapitaen.png"],
  version: {
    version,
    file: `/home/u/Applications/kapitaen/${version}.AppImage`,
    asset: "K.AppImage",
    size: 10,
    digest: "sha256:ab",
  },
});

describe("registry", () => {
  it("records installs, keeps versions newest first and makes the last one active", () => {
    const db = openDatabase(":memory:");
    recordInstall(db, item("v1.0.0"), 1000);
    const app = recordInstall(db, item("v1.1.0"), 2000);
    expect(app).toMatchObject({
      activeVersion: "v1.1.0",
      mode: "auto",
      installedAt: new Date(1000).toISOString(),
    });
    expect(app.versions.map((version) => version.version)).toEqual(["v1.1.0", "v1.0.0"]);
    expect(listInstalled(db)).toHaveLength(1);
  });

  it("installing a version again replaces its record", () => {
    const db = openDatabase(":memory:");
    recordInstall(db, item("v1.0.0"), 1000);
    expect(recordInstall(db, item("v1.0.0"), 3000).versions).toHaveLength(1);
  });

  it("removes the app with its versions", () => {
    const db = openDatabase(":memory:");
    recordInstall(db, item("v1.0.0"));
    removeRecord(db, "kapitaen");
    expect(getInstalled(db, "kapitaen")).toBeUndefined();
    expect(listInstalled(db)).toEqual([]);
  });
});
