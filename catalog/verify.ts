#!/usr/bin/env bun
/**
 * Checks a built catalog against the acceptance of step 1 (PLAN.md, "Acceptance per step"): at least --min
 * entries, each with repository, category and icon, and the icons it names exist. Prints the numbers.
 *
 *   bun catalog/verify.ts catalog/out --min 9000
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { catalogSchema } from "../shared/catalog.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { min: { type: "string", default: "1" } },
});
const dir = positionals[0] ?? "catalog/out";
const catalog = catalogSchema.parse(JSON.parse(readFileSync(join(dir, "catalog.json"), "utf8")));
const complete = catalog.entries.filter((entry) => entry.repo && entry.category && entry.icon);
const missingIcons = catalog.entries.filter(
  (entry) => entry.icon.startsWith("icons/") && !existsSync(join(dir, entry.icon)),
);
const ids = new Set(catalog.entries.map((entry) => entry.id));
const report = {
  entries: catalog.entries.length,
  complete: complete.length,
  missingIcons: missingIcons.length,
  duplicateIds: catalog.entries.length - ids.size,
  other: catalog.entries.filter((entry) => entry.category === "other").length,
};
console.log(JSON.stringify(report, null, 2));
const min = Number(values.min);
// A published catalog carries its license and credits (catalog/notice.ts)
const credited =
  Boolean(catalog.license && catalog.sources?.length) &&
  existsSync(join(dir, "LICENSE")) &&
  existsSync(join(dir, "NOTICE"));
if (complete.length < min || missingIcons.length > 0 || report.duplicateIds > 0 || !credited) {
  console.error(
    `catalog check failed: need ${min} complete entries, no missing icons, no duplicate ids, license, sources, LICENSE and NOTICE`,
  );
  process.exit(1);
}
