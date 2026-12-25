import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type InstalledApp, newerVersion } from "../../shared/installed.ts";
import { buildName } from "../../shared/tag.ts";
import { appImageWith } from "../appimage/testing.ts";
import { atomFeed } from "../github/testing.ts";
import { sha256Of } from "../installer/testing.ts";
import { appImage, binary, DOWNLOAD, RELEASES, release, setup } from "./testing.ts";

const build = (number: number) =>
  new Uint8Array([...appImage, ...new TextEncoder().encode(`# build ${number}\n`)]);

/** A computer whose repository publishes every build under the tag `continuous`; `publish` replaces the last one */
function rolling() {
  const computer = setup();
  const publish = (data: Uint8Array, digest: string | null = sha256Of(data)) => {
    const [asset] = release("continuous").assets;
    const assets = [{ ...asset, size: data.length, digest }];
    computer.routes[RELEASES] = {
      body: JSON.stringify([release("continuous", { prerelease: true, assets }), release("v1.2.0")]),
    };
    computer.routes[`${DOWNLOAD}/continuous/k.AppImage`] = binary(data);
  };
  const app = async () => {
    await computer.run("list", "--json");
    return (computer.json() as InstalledApp[])[0];
  };
  return { ...computer, publish, app };
}

describe("a rolling release", () => {
  it("is updated when its file was replaced, and keeps the build before to go back to", async () => {
    const computer = rolling();
    computer.publish(build(1));
    await computer.run("install", "kapitaen", "--version", "continuous");
    expect(await computer.run("update", "--check", "--json")).toBe(0);
    expect(computer.json()).toMatchObject([{ available: false }]);

    computer.publish(build(2));
    const first = buildName("continuous", sha256Of(build(1)));
    const second = buildName("continuous", sha256Of(build(2)));
    await computer.run("update", "--check", "--json");
    expect(computer.json()).toMatchObject([{ available: true, latest: second }]);
    expect(await computer.run("update", "kapitaen", "--json")).toBe(0);
    expect(computer.json()).toMatchObject({ from: first, to: second });
    const updated = await computer.app();
    expect(updated?.activeVersion).toBe("continuous");
    expect(updated?.versions.map((version) => version.version).sort()).toEqual(["continuous", first]);
    expect(updated?.versions.every((version) => existsSync(version.file))).toBe(true);
    await computer.run("update", "--check", "--json");
    expect(computer.json()).toMatchObject([{ available: false }]);

    // Back to the first build, then the update brings the second one again without a download
    expect(await computer.run("version", "kapitaen", first)).toBe(0);
    await computer.run("update", "--check", "--json");
    expect(computer.json()).toMatchObject([{ available: true, latest: second }]);
    const asked = computer.calls.filter((call) => call.url.endsWith("continuous/k.AppImage")).length;
    await computer.run("update", "kapitaen");
    const again = await computer.app();
    expect(again?.activeVersion).toBe("continuous");
    // What the check found before is what runs now
    expect(again && newerVersion(again)).toBeUndefined();
    expect(computer.calls.filter((call) => call.url.endsWith("continuous/k.AppImage"))).toHaveLength(asked);

    computer.publish(build(3));
    await computer.run("update", "kapitaen");
    const third = await computer.app();
    expect(third?.versions.map((version) => version.version).sort()).toEqual(["continuous", second].sort());
  });

  const follow = async () => {
    const computer = rolling();
    computer.publish(build(1));
    await computer.run("install", "kapitaen", "--version", "continuous");
    computer.publish(build(2));
    return computer;
  };
  const second = buildName("continuous", sha256Of(build(2)));

  it("is not called up to date while GitHub's limit is used up", async () => {
    const computer = await follow();
    computer.routes[RELEASES] = { status: 403, headers: { "x-ratelimit-remaining": "0" } };
    computer.routes["https://github.com/seefahrt/kapitaen/releases.atom"] = {
      body: atomFeed("seefahrt/kapitaen", ["continuous", "v1.2.0"]),
    };
    expect(await computer.run("update", "kapitaen", "--json")).toBe(5);
    expect(computer.json().error.code).toBe("rate_limited");
  });

  it("does not go on with the part of an earlier build", async () => {
    const computer = await follow();
    const part = join(computer.home, "Applications", "kapitaen", "continuous_2.AppImage.part");
    writeFileSync(part, "the start of build 2");
    writeFileSync(`${part}.from`, `${DOWNLOAD}/continuous/k.AppImage#${sha256Of(build(2))}`);
    computer.publish(build(3));
    expect(await computer.run("update", "kapitaen", "--json")).toBe(0);
    expect(computer.json()).toMatchObject({ to: buildName("continuous", sha256Of(build(3))) });
  });

  it("is followed although a numbered release stands before it", async () => {
    const computer = await follow();
    await computer.run("update", "kapitaen");
    const listed = JSON.parse(computer.routes[RELEASES]?.body ?? "[]");
    computer.routes[RELEASES] = { body: JSON.stringify(listed.toReversed()) };
    await computer.run("update", "--check", "--json");
    expect(computer.json()).toMatchObject([{ available: false }]);
  });

  it("takes the name a build is shown with", async () => {
    const computer = await follow();
    expect(await computer.run("version", "kapitaen", second)).toBe(0);
    expect(await computer.run("version", "kapitaen", second)).toBe(0);
    expect((await computer.app())?.activeVersion).toBe("continuous");
  });

  it("uses the whole file a killed update left", async () => {
    const computer = await follow();
    const left = join(computer.home, "Applications", "kapitaen", "continuous_2.AppImage");
    writeFileSync(left, build(2));
    expect(await computer.run("update", "kapitaen")).toBe(0);
    const app = await computer.app();
    expect(app?.versions.find((version) => version.version === "continuous")?.file).toBe(left);
  });

  it("stays as it is without a digest to tell the builds apart", async () => {
    const computer = rolling();
    computer.publish(build(1));
    await computer.run("install", "kapitaen", "--version", "continuous");
    computer.publish(build(2), null);
    await computer.run("update", "--check", "--json");
    expect(computer.json()).toMatchObject([{ available: false }]);
  });
});

describe("an AppImage whose end is missing", () => {
  // The start of a SquashFS image that says it is 4096 bytes long
  const image = Buffer.alloc(96);
  image.write("hsqs");
  image.writeBigUInt64LE(4096n, 40);
  const cut = appImageWith(image);

  it("is not installed when the release has no checksum to notice it", async () => {
    const computer = rolling();
    computer.publish(cut, null);
    expect(await computer.run("install", "kapitaen", "--version", "continuous", "--json")).toBe(1);
    expect(computer.json().error.code).toBe("incomplete_file");
    expect(existsSync(join(computer.home, "Applications", "kapitaen", "continuous.AppImage"))).toBe(false);
  });

  it("is marked by the scan and not adopted", async () => {
    const computer = setup();
    const file = join(computer.home, "Applications", "Barkasse.AppImage");
    await computer.run("install", "kapitaen");
    writeFileSync(file, cut);
    await computer.run("scan", "--json");
    expect(computer.json()).toMatchObject([{ path: file, incomplete: true }]);
    expect(await computer.run("adopt", file, "--json")).toBe(1);
    expect(computer.json().error.code).toBe("incomplete_file");
    expect(existsSync(file)).toBe(true);
  });
});
