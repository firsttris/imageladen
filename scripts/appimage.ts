/**
 * Builds Imageladen as an AppImage (PLAN.md, "Repository and delivery"): the compiled binary in an AppDir with
 * its desktop entry, AppStream metadata and icon, packed by appimagetool with the update information that names this
 * repository's releases (AppImageSpec, draft.md, "Update information": gh-releases-zsync), and the .zsync file
 * next to it. Expects `bun run build` and scripts/binary-entry.ts to have run.
 *
 *   bun scripts/appimage.ts --arch x86_64|aarch64 [--out dist-appimage]
 *
 * APPIMAGETOOL names the appimagetool to run (an AppImage itself, run unpacked so it needs no FUSE) and
 * APPIMAGE_RUNTIME_DIR the folder with runtime-<arch> (type2-runtime), so the build downloads nothing.
 * An embedded catalog snapshot must be the published one with absolute addresses (scripts/release-snapshot.ts):
 * a local build's relative icons would point into the binary, where they are not.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { relativePaths } from "../catalog/snapshot.ts";
import pkg from "../package.json" with { type: "json" };
import { catalogSchema } from "../shared/catalog.ts";

const TARGET = { x86_64: "bun-linux-x64", aarch64: "bun-linux-arm64" } as const;
type Arch = keyof typeof TARGET;

/**
 * The AppStream metadata, for the AppImage catalog's entry and software centers. Not *.metainfo.xml: the catalog
 * reads summary and description only from *appdata.xml (AppImage/appimage.github.io, code/worker.sh)
 */
const APPDATA = "io.github.firsttris.imageladen.appdata.xml";

const { values } = parseArgs({
  options: { arch: { type: "string", default: "x86_64" }, out: { type: "string", default: "dist-appimage" } },
});
const arch = values.arch as Arch;
if (!(arch in TARGET)) throw new Error(`unknown --arch ${values.arch}: x86_64 or aarch64`);

const entry = ".cache/binary/entry.ts";
if (!existsSync(entry))
  throw new Error(`${entry} is missing: run bun run build && bun scripts/binary-entry.ts`);
const snapshot = readFileSync(entry, "utf8").match(/^import snapshot from "\.\.\/\.\.\/(.+)" with/m)?.[1];
if (snapshot) {
  const relative = relativePaths(catalogSchema.parse(JSON.parse(readFileSync(snapshot, "utf8"))));
  if (relative.length > 0)
    throw new Error(
      `the snapshot ${snapshot} has ${relative.length} relative path(s), such as ${relative[0]}: embed the one from scripts/release-snapshot.ts`,
    );
}

const run = (command: string, args: string[], env: Record<string, string> = {}) => {
  const result = spawnSync(command, args, { stdio: "inherit", env: { ...process.env, ...env } });
  if (result.status !== 0)
    throw new Error(`${command} ${args.join(" ")} failed (${result.status ?? result.error})`);
};

const appDir = join(".cache", `AppDir-${arch}`);
rmSync(appDir, { recursive: true, force: true });
const bin = join(appDir, "usr", "bin", "imageladen");
mkdirSync(join(appDir, "usr", "bin"), { recursive: true });
run("bun", ["build", "--compile", "--minify", `--target=${TARGET[arch]}`, entry, "--outfile", bin]);
chmodSync(bin, 0o755);
symlinkSync("usr/bin/imageladen", join(appDir, "AppRun"));
copyFileSync("packaging/imageladen.desktop", join(appDir, "imageladen.desktop"));
// Also where a system has it: appstreamcli validate-tree, part of the catalog's test, looks for it there
const applications = join(appDir, "usr", "share", "applications");
mkdirSync(applications, { recursive: true });
copyFileSync("packaging/imageladen.desktop", join(applications, "imageladen.desktop"));
const metainfo = join(appDir, "usr", "share", "metainfo");
mkdirSync(metainfo, { recursive: true });
copyFileSync(`packaging/${APPDATA}`, join(metainfo, APPDATA));

const scalable = join(appDir, "usr", "share", "icons", "hicolor", "scalable", "apps");
mkdirSync(scalable, { recursive: true });
copyFileSync("packaging/imageladen.svg", join(scalable, "imageladen.svg"));
const icon = await sharp("packaging/imageladen.svg").resize(256, 256).png().toBuffer();
const themed = join(appDir, "usr", "share", "icons", "hicolor", "256x256", "apps");
mkdirSync(themed, { recursive: true });
await Bun.write(join(themed, "imageladen.png"), icon);
await Bun.write(join(appDir, "imageladen.png"), icon);
symlinkSync("imageladen.png", join(appDir, ".DirIcon"));

mkdirSync(values.out, { recursive: true });
const name = `Imageladen-${pkg.version}-${arch}.AppImage`;
const output = join(values.out, name);
const runtimeDir = process.env.APPIMAGE_RUNTIME_DIR;
run(
  process.env.APPIMAGETOOL ?? "appimagetool",
  [
    "--no-appstream",
    "-u",
    `gh-releases-zsync|firsttris|imageladen|latest|Imageladen-*-${arch}.AppImage.zsync`,
    ...(runtimeDir ? ["--runtime-file", join(runtimeDir, `runtime-${arch}`)] : []),
    appDir,
    output,
  ],
  { ARCH: arch, APPIMAGE_EXTRACT_AND_RUN: "1" },
);
// appimagetool writes the .zsync into the working folder
if (existsSync(`${name}.zsync`)) {
  copyFileSync(`${name}.zsync`, `${output}.zsync`);
  rmSync(`${name}.zsync`);
}
console.error(`${output}${existsSync(`${output}.zsync`) ? " and .zsync" : " (no zsyncmake: no .zsync)"}`);
