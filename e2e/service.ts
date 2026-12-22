import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../server/main.ts";
import { catalog, featured, mockGithub, werkzeugAppImage } from "./fixtures.ts";
import { writeShowcase } from "./showcase/files.ts";

/**
 * The service for the e2e run: the fixture catalog in its HOME, or the showcase for the docs' pictures
 * (DOCS_SCREENSHOTS), GitHub pointed at the mock
 */
const home = process.env.HOME ?? "";
// Every run starts from an empty HOME; only the e2e folder is ever emptied
if (home.endsWith("/test-results/e2e-home")) rmSync(home, { recursive: true, force: true });
const folder = join(home, "fixture-catalog");
mkdirSync(folder, { recursive: true });
if (process.env.DOCS_SCREENSHOTS) writeShowcase(folder);
else {
  writeFileSync(join(folder, "catalog.json"), JSON.stringify(catalog));
  writeFileSync(join(folder, "featured.json"), JSON.stringify(featured));
}
process.env.IMAGELADEN_CATALOG = join(folder, "catalog.json");
// An AppImage downloaded before Imageladen came, for the scan and adopting
mkdirSync(join(home, "Downloads"), { recursive: true });
writeFileSync(join(home, "Downloads", "werkzeug.AppImage"), werkzeugAppImage, { mode: 0o755 });
process.env.IMAGELADEN_GITHUB_RAW = `${mockGithub}/raw`;
process.env.IMAGELADEN_GITHUB_API = `${mockGithub}/api`;
process.env.IMAGELADEN_GITHUB_WEB = `${mockGithub}/web`;

await main(process.argv.slice(2));
