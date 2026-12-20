/**
 * Builds Imageladen as an AppImage (PLAN.md, "Repository and delivery"): the compiled binary in an AppDir with
 * its desktop entry and icon, packed by appimagetool with the update information that names this
 * repository's releases (AppImageSpec, draft.md, "Update information": gh-releases-zsync), and the .zsync file
 * next to it. Expects `bun run build` and scripts/binary-entry.ts to have run.
 *
 *   bun scripts/appimage.ts --arch x86_64|aarch64 [--out dist-appimage]
 *
 * APPIMAGETOOL names the appimagetool to run (an AppImage itself, run unpacked so it needs no FUSE) and
 * APPIMAGE_RUNTIME_DIR the folder with runtime-<arch> (type2-runtime), so the build downloads nothing.
 * The release must not carry a catalog: an embedded snapshot is refused (open decision on the AM license).
 */
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import pkg from "../package.json" with { type: "json" };

const TARGET = { x86_64: "bun-linux-x64", aarch64: "bun-linux-arm64" } as const;
type Arch = keyof typeof TARGET;

const { values } = parseArgs({
  options: { arch: { type: "string", default: "x86_64" }, out: { type: "string", default: "dist-appimage" } },
});
const arch = values.arch as Arch;
if (!(arch in TARGET)) throw new Error(`unknown --arch ${values.arch}: x86_64 or aarch64`);

const entry = ".cache/binary/entry.ts";
if (!existsSync(entry))
  throw new Error(`${entry} is missing: run bun run build && bun scripts/binary-entry.ts`);
if (readFileSync(entry, "utf8").includes("import snapshot"))
  throw new Error("the binary would embed a catalog snapshot; a release must not publish the catalog yet");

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
