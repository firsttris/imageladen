import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../db/client.ts";
import { installedApps, installedVersions } from "../db/schema.ts";
import { apiRelease } from "../github/testing.ts";
import { fakeAppImage, sha256Of } from "../installer/testing.ts";
import { resolvePaths } from "../paths.ts";
import { binary, setup } from "./testing.ts";

/*
 * Choosing among several AppImages of one release, with the file names of Eglantine-Community/Eglantine
 * (v1.1.0 offers `linux-x86_64` and `linux-x86_64-pgo`, besides aarch64, `.zsync` and a daily pre-release),
 * through the command line with a temporary HOME and GitHub replaced by a fake.
 */

const REPO = "Eglantine-Community/Eglantine";
const RELEASES = `https://api.github.com/repos/${REPO}/releases?per_page=20`;
const DOWNLOAD = `https://github.com/${REPO}/releases/download`;
const PGO = "eglantine_{version}_linux-x86_64-pgo.appimage";
/** A stand-in whose own entry names Eglantine, as the recorded name comes from it */
const appImage = fakeAppImage({
  files: { "eglantine.desktop": "[Desktop Entry]\nType=Application\nName=Eglantine\nExec=AppRun\n" },
});

const eglantine = (tag: string, builds: string[], prerelease = false) =>
  apiRelease(tag, {
    prerelease,
    html_url: `https://github.com/${REPO}/releases/tag/${tag}`,
    assets: builds.flatMap((build) =>
      [".AppImage", ".AppImage.zsync"].map((ending) => ({
        name: `eglantine_${tag}_${build}${ending}`,
        size: appImage.length,
        browser_download_url: `${DOWNLOAD}/${tag}/eglantine_${tag}_${build}${ending}`,
        digest: ending === ".AppImage" ? sha256Of(appImage) : null,
      })),
    ),
  });

const BUILDS = ["linux-aarch64-pgo", "linux-aarch64", "linux-x86_64-pgo", "linux-x86_64"];

function eglantineHome() {
  const context = setup();
  const publish = (releases: ReturnType<typeof eglantine>[]) => {
    context.routes[RELEASES] = {
      body: JSON.stringify([eglantine("daily-20261221", BUILDS, true), ...releases]),
    };
    for (const release of releases)
      for (const asset of release.assets) context.routes[asset.browser_download_url] = binary(appImage);
  };
  publish([eglantine("v1.1.0", BUILDS)]);
  /** The registry as the service sees it, to stage what adopting a Gear Lever file leaves behind */
  const db = () => openDatabase(resolvePaths({ HOME: context.home }).database);
  return { ...context, publish, db };
}

const installedEglantine = async (context: ReturnType<typeof eglantineHome>) => {
  await context.run("list", "--json");
  return context.json().find((app: { id: string }) => app.id === "eglantine");
};

describe("several AppImages for this machine", () => {
  it("lists the files with their size, installs the one named and remembers it", async () => {
    const context = eglantineHome();
    const { run, json, publish } = context;
    expect(await run("install", REPO, "--json")).toBe(4);
    expect(json().error).toMatchObject({
      code: "ambiguous_asset",
      version: "v1.1.0",
      candidates: [
        { name: "eglantine_v1.1.0_linux-x86_64-pgo.AppImage", size: appImage.length },
        { name: "eglantine_v1.1.0_linux-x86_64.AppImage", size: appImage.length },
      ],
    });
    expect(await run("install", REPO, "--asset", "eglantine_v1.1.0_linux-x86_64-pgo.AppImage")).toBe(0);
    expect(await installedEglantine(context)).toMatchObject({ activeVersion: "v1.1.0", assetChoice: PGO });

    publish([eglantine("v1.2.0", BUILDS), eglantine("v1.1.0", BUILDS)]);
    expect(await run("update", "eglantine", "--json")).toBe(0);
    expect(json()).toMatchObject({ from: "v1.1.0", to: "v1.2.0" });
    expect(json().app.versions[0]).toMatchObject({ asset: "eglantine_v1.2.0_linux-x86_64-pgo.AppImage" });
  });

  it("without a remembered choice takes the build of the installed file", async () => {
    const context = eglantineHome();
    const { run, json, publish, db } = context;
    await run("install", REPO, "--asset", "eglantine_v1.1.0_linux-x86_64.AppImage");
    db().update(installedApps).set({ assetChoice: null }).run();
    publish([eglantine("v1.2.0", BUILDS), eglantine("v1.1.0", BUILDS)]);
    expect(await run("update", "eglantine", "--dry-run", "--json")).toBe(0);
    expect(json()).toMatchObject({ version: "v1.2.0", asset: "eglantine_v1.2.0_linux-x86_64.AppImage" });
  });

  it("asks for a file renamed by Gear Lever, and --asset settles it for later updates", async () => {
    const context = eglantineHome();
    const { run, json, publish, db } = context;
    await run("install", REPO, "--asset", "eglantine_v1.1.0_linux-x86_64-pgo.AppImage");
    db().update(installedApps).set({ assetChoice: null }).run();
    db()
      .update(installedVersions)
      .set({ asset: "eglantine.appimage" })
      .where(eq(installedVersions.appId, "eglantine"))
      .run();
    publish([eglantine("v1.2.0", BUILDS), eglantine("v1.1.0", BUILDS)]);

    expect(await run("update", "eglantine", "--json")).toBe(4);
    expect(json().error).toMatchObject({
      code: "ambiguous_asset",
      candidates: [
        { name: "eglantine_v1.2.0_linux-x86_64-pgo.AppImage" },
        { name: "eglantine_v1.2.0_linux-x86_64.AppImage" },
      ],
    });
    expect(await run("update", "eglantine")).toBe(4);
    expect(context.err.at(-1)).toContain("  eglantine_v1.2.0_linux-x86_64.AppImage");

    expect(await run("update", "eglantine", "--asset", "eglantine_v1.2.0_linux-x86_64.AppImage")).toBe(0);
    expect(await installedEglantine(context)).toMatchObject({
      activeVersion: "v1.2.0",
      assetChoice: "eglantine_{version}_linux-x86_64.appimage",
    });
    expect(await run("update", "--asset", "x.AppImage")).toBe(2);
  });

  it("the daily check does not guess when the remembered build is gone, it asks", async () => {
    const context = eglantineHome();
    const { run, json, publish, commands } = context;
    await run("install", REPO, "--asset", "eglantine_v1.1.0_linux-x86_64-pgo.AppImage");
    publish([
      eglantine("v1.2.0", ["linux-x86_64-lto", "linux-x86_64", "linux-aarch64"]),
      eglantine("v1.1.0", BUILDS),
    ]);
    expect(await run("update", "--scheduled", "--json")).toBe(0);
    expect(json()).toMatchObject({
      updated: [],
      failed: [],
      choose: [
        {
          app: "eglantine",
          latest: "v1.2.0",
          candidates: [
            "eglantine_v1.2.0_linux-x86_64-lto.AppImage",
            "eglantine_v1.2.0_linux-x86_64.AppImage",
          ],
        },
      ],
    });
    expect(commands.find((command) => command[0] === "notify-send")?.at(-1)).toBe(
      "Choose the file for the update: Eglantine",
    );
    expect(await installedEglantine(context)).toMatchObject({ activeVersion: "v1.1.0" });
  });
});
