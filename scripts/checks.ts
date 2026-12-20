/**
 * Runs `checks` from firsttris/workflows (README there, "Checks") at the tag in CHECKS_REF, from a shallow
 * clone in .cache/workflows. Same locally and in CI. The package is not a dependency in package.json yet,
 * because the session that set up the repository could not download GitHub tarballs; replace this with
 * `bun add -d github:firsttris/workflows#v1` and call `checks` directly once that works.
 */
import { existsSync } from "node:fs";

const CHECKS_REF = "v1";
const dir = ".cache/workflows";

const run = (cmd: string[], cwd = ".") => {
  const result = Bun.spawnSync(cmd, { cwd, stdio: ["inherit", "inherit", "inherit"] });
  if (result.exitCode !== 0) process.exit(result.exitCode ?? 1);
};

if (!existsSync(`${dir}/checks/cli.ts`)) {
  run([
    "git",
    "clone",
    "--quiet",
    "--depth",
    "1",
    "--branch",
    CHECKS_REF,
    "https://github.com/firsttris/workflows",
    dir,
  ]);
  run(["bun", "install", "--frozen-lockfile", "--production"], dir);
}
run(["bun", `${dir}/checks/cli.ts`, ...process.argv.slice(2)]);
