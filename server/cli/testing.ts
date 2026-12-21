import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sampleCatalog } from "../catalog/testing.ts";
import { createContext } from "../context.ts";
import { apiRelease, fakeFetcher, type Route } from "../github/testing.ts";
import { fakeAppImage, pngHeader, sha256Of } from "../installer/testing.ts";
import type { Runner, RunResult } from "../system.ts";
import { runCli } from "./index.ts";

/**
 * The command line against a temporary HOME and a fake GitHub serving the catalog app `kapitaen`
 * (seefahrt/kapitaen) with v1.1.0, v1.2.0 and a pre-release. Tests change `routes` to publish more.
 */

export const RELEASES = "https://api.github.com/repos/seefahrt/kapitaen/releases?per_page=20";
export const DOWNLOAD = "https://github.com/seefahrt/kapitaen/releases/download";

export const appImage = fakeAppImage({
  files: {
    "kapitaen.desktop":
      "[Desktop Entry]\nType=Application\nName=Kapitän\nExec=AppRun %U\nIcon=kapitaen\nCategories=Game;\n",
    "usr/share/icons/hicolor/256x256/apps/kapitaen.png": pngHeader(256),
    "kapitaen.png": pngHeader(256),
  },
  links: { ".DirIcon": "kapitaen.png" },
});

/** The same app with other bytes, so no release's digest names it (a build of its own, or one GitHub lists no more) */
export const ownBuild = new Uint8Array([...appImage, ...new TextEncoder().encode("# a build of its own\n")]);

export const release = (tag: string, overrides: Record<string, unknown> = {}) =>
  apiRelease(tag, {
    assets: [
      {
        name: `Kapitaen-${tag}-x86_64.AppImage`,
        size: appImage.length,
        browser_download_url: `${DOWNLOAD}/${tag}/k.AppImage`,
        digest: sha256Of(appImage),
      },
      {
        name: `Kapitaen-${tag}-aarch64.AppImage`,
        size: 1,
        browser_download_url: `${DOWNLOAD}/${tag}/arm.AppImage`,
        digest: null,
      },
      {
        name: `Kapitaen-${tag}-x86_64.AppImage.zsync`,
        size: 1,
        browser_download_url: `${DOWNLOAD}/${tag}/z`,
        digest: null,
      },
    ],
    ...overrides,
  });

export const binary = (body: Uint8Array): Route => ({ body: body as unknown as string });

/** systemctl and notify-send as a test sees them: recorded, answering as `answer` says */
export function fakeRunner(answer: (command: string, args: string[]) => RunResult = () => OK) {
  const commands: string[][] = [];
  const run: Runner = (command, args) => {
    commands.push([command, ...args]);
    return answer(command, args);
  };
  return { run, commands };
}

const OK: RunResult = { ok: true, missing: false, output: "" };

export function setup(routes: Record<string, Route> = {}, runner = fakeRunner()) {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const table: Record<string, Route> = {
    [RELEASES]: {
      body: JSON.stringify([
        release("v1.3.0-rc1", { prerelease: true }),
        release("v1.2.0"),
        release("v1.1.0"),
      ]),
    },
    [`${DOWNLOAD}/v1.2.0/k.AppImage`]: binary(appImage),
    [`${DOWNLOAD}/v1.1.0/k.AppImage`]: binary(appImage),
    ...routes,
  };
  const { fetcher, calls } = fakeFetcher(table);
  const out: string[] = [];
  const err: string[] = [];
  const env = { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") };
  const run = (...argv: string[]) =>
    runCli(argv, {
      io: { out: (text) => out.push(text), err: (text) => err.push(text) },
      context: () => createContext({ env, fetcher: fetcher as typeof fetch, run: runner.run }),
    });
  const json = () => JSON.parse(out.at(-1) ?? "null");
  return { run, out, err, json, home, calls, routes: table, commands: runner.commands };
}
