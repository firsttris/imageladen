import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../server/main.ts";
import { catalog, featured, mockGithub } from "./fixtures.ts";

/** The service for the e2e run: the fixture catalog in its HOME, GitHub pointed at the mock */
const home = process.env.HOME ?? "";
const folder = join(home, "fixture-catalog");
mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, "catalog.json"), JSON.stringify(catalog));
writeFileSync(join(folder, "featured.json"), JSON.stringify(featured));
process.env.IMAGELADEN_CATALOG = join(folder, "catalog.json");
process.env.IMAGELADEN_GITHUB_RAW = `${mockGithub}/raw`;
process.env.IMAGELADEN_GITHUB_API = `${mockGithub}/api`;
process.env.IMAGELADEN_GITHUB_WEB = `${mockGithub}/web`;

await main(process.argv.slice(2));
