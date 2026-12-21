/**
 * Acceptance of step 7 (PLAN.md) with the real AppImage: on a fresh HOME the old build sets itself up, then
 * updates itself to the new build from a release that a local stand-in for GitHub's API serves. Runs in CI
 * after the build (FUSE is not needed: APPIMAGE_EXTRACT_AND_RUN).
 *
 *   bun scripts/appimage-smoke.ts <old.AppImage> <new.AppImage> <new version>
 */
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { apiRelease } from "../server/github/testing.ts";
import { sha256Of } from "../server/installer/testing.ts";

const [oldImage, newImage, newVersion] = process.argv.slice(2);
if (!oldImage || !newImage || !newVersion)
  throw new Error("usage: appimage-smoke.ts <old> <new> <new version>");

const home = mkdtempSync(join(tmpdir(), "imageladen-smoke-"));
const newBytes = readFileSync(newImage);
const tag = `v${newVersion}`;
const server: Bun.Server<undefined> = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: (request): Response => {
    const path = new URL(request.url).pathname;
    if (path === "/api/repos/firsttris/imageladen/releases")
      return Response.json([
        apiRelease(tag, {
          assets: [
            {
              name: basename(newImage),
              size: newBytes.length,
              browser_download_url: `${server.url}web/firsttris/imageladen/releases/download/${tag}/${basename(newImage)}`,
              digest: sha256Of(newBytes),
            },
          ],
        }),
      ]);
    if (path.endsWith(`/download/${tag}/${basename(newImage)}`)) return new Response(newBytes);
    return new Response("not found", { status: 404 });
  },
});

// A stand-in for systemctl: the runner's own user manager cannot see units in this HOME and would refuse them,
// so the timer would be removed again; the check below reads the units Imageladen wrote
const stubs = join(home, "stubs");
mkdirSync(stubs);
writeFileSync(join(stubs, "systemctl"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });

const env = {
  ...process.env,
  PATH: `${stubs}:${process.env.PATH ?? ""}`,
  HOME: home,
  // Runners set XDG_CONFIG_HOME to the real one; the units belong in this HOME
  XDG_CONFIG_HOME: join(home, ".config"),
  APPIMAGE_EXTRACT_AND_RUN: "1",
  IMAGELADEN_GITHUB_API: `${server.url}api`,
  IMAGELADEN_GITHUB_WEB: `${server.url}web`,
  // With a token the update check asks the API at once instead of the releases.atom feed
  IMAGELADEN_GITHUB_TOKEN: "smoke",
};
const laden = join(home, ".local", "bin", "laden");

async function run(file: string, ...args: string[]) {
  return runWith({}, file, ...args);
}

async function runWith(extra: Record<string, string>, file: string, ...args: string[]) {
  // Async: the stand-in for GitHub runs in this process and must keep answering
  const child = Bun.spawn([file, ...args], {
    env: { ...env, ...extra },
    cwd: home,
    stdout: "pipe",
    stderr: "inherit",
  });
  const out = await new Response(child.stdout).text();
  if ((await child.exited) !== 0) throw new Error(`${file} ${args.join(" ")} failed:\n${out}`);
  return out.trim();
}

const check = (what: string, ok: boolean) => {
  console.error(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) process.exitCode = 1;
};

mkdirSync(join(home, "Downloads"));
const downloaded = join(home, "Downloads", basename(oldImage));
copyFileSync(oldImage, downloaded);
const setUp = JSON.parse(await run(downloaded, "setup", "--json"));
check(`the first start sets Imageladen up (${JSON.stringify(setUp)})`, setUp.state === "set_up");
const oldTag = setUp.version as string;
const folder = join(home, "Applications", "imageladen");
check("laden points to the installed version", readlinkSync(laden) === join(folder, `${oldTag}.AppImage`));
const entry = () =>
  readFileSync(join(home, ".local", "share", "applications", "imageladen-imageladen.desktop"), "utf8");
check("the start menu entry opens AppImages", entry().includes("MimeType=application/vnd.appimage;"));
check("a second start changes nothing", JSON.parse(await run(laden, "setup", "--json")).state === "managed");
if (process.env.IMAGELADEN_SMOKE_SNAPSHOT) {
  // The catalog address answers nothing here (port 9, discard), so the hits come from the embedded catalog
  const offline = { IMAGELADEN_CATALOG: "http://127.0.0.1:9/catalog.json" };
  const found = JSON.parse(await runWith(offline, laden, "search", "editor", "--json"));
  check(`the embedded catalog answers without network (${found.total} hits)`, found.total > 0);
  check(
    "its icons point to the published catalog",
    /^https?:\/\//.test(String(found.entries[0]?.icon ?? "")),
  );
}

const updated = JSON.parse(await run(laden, "update", "imageladen", "--json"));
check(`it updates itself to ${tag}`, updated.to === tag);
check("laden follows the update", readlinkSync(laden) === join(folder, `${tag}.AppImage`));
check("the new version runs", (await run(laden, "--version")) === newVersion);
check("the start menu entry starts the new version", entry().includes(`${tag}.AppImage" open %f`));
const unit = readFileSync(join(home, ".config", "systemd", "user", "imageladen-update.service"), "utf8");
check("the timer starts laden, which survives updates", unit.includes(`ExecStart="${laden}"`));
server.stop(true);
