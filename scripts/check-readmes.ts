/**
 * Acceptance check of step 2 (PLAN.md, "Acceptance per step"): for a sample of catalog apps the detail page
 * shows the README and its pictures without dead links. It renders each README as the service does and asks
 * every picture and every link that points into the repository. Run after a catalog build:
 *
 *   bun scripts/check-readmes.ts catalog/out/catalog.json [--sample 50] [--seed 1] [--out readme-check.json]
 *
 * Dead links are split by whose they are: `asWritten` are absolute URLs the README itself contains (dead on
 * GitHub as well), `rewritten` are relative ones Imageladen resolved, which are the ones to look at by hand: a
 * file the README links that the repository does not have is dead on GitHub too. Exit code 1 when a README cannot
 * be fetched.
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { openDatabase } from "../server/db/client.ts";
import { cachedBody } from "../server/github/http.ts";
import { createGithubContext, fetchReadme } from "../server/github/index.ts";
import { readmeUrl } from "../server/github/readme.ts";
import { decode } from "../server/github/text.ts";
import { type CatalogEntry, catalogSchema } from "../shared/catalog.ts";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: { sample: { type: "string" }, seed: { type: "string" }, out: { type: "string" } },
});

/** A small seeded generator, so a run can be repeated with the same sample */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const pick = <T>(items: T[], count: number, next: () => number): T[] =>
  items
    .map((item) => ({ item, key: next() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, count)
    .map(({ item }) => item);

const attributes = (html: string, tag: string, name: string) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*\\s${name}="([^"]*)"`, "g"))].map(([, value = ""]) =>
    decode(value),
  );

/** HEAD first; servers that refuse it (405, 403) are asked with GET */
async function status(url: string): Promise<number> {
  const ask = (method: string) =>
    fetch(url, {
      method,
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
      headers: { "user-agent": "imageladen" },
    })
      .then(async (res) => {
        await res.body?.cancel();
        return res.status;
      })
      .catch(() => 0);
  const head = await ask("HEAD");
  return head === 405 || head === 403 || head === 0 ? ask("GET") : head;
}

async function inBatches<T, R>(items: T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += size)
    results.push(...(await Promise.all(items.slice(i, i + size).map(run))));
  return results;
}

type Report = {
  id: string;
  repo: string;
  readme: "ok" | "missing" | string;
  checked: number;
  dead: { url: string; status: number; asWritten: boolean }[];
};

async function check(
  entry: CatalogEntry,
  web: string,
  gh: ReturnType<typeof createGithubContext>,
): Promise<Report> {
  const result = await fetchReadme(gh, entry);
  if (!result.ok) return { id: entry.id, repo: entry.repo, readme: result.code, checked: 0, dead: [] };
  const { html, images } = result.value;
  const text = cachedBody(gh.cache, readmeUrl(gh.endpoints, entry)) ?? "";
  const repoPrefix = `${web}/${entry.repo}/`;
  const urls = [
    ...new Set([
      ...images.map((image) => image.src),
      ...attributes(html, "img", "src"),
      ...attributes(html, "source", "srcset"),
      ...attributes(html, "a", "href").filter((href) => href.startsWith(repoPrefix)),
    ]),
  ].filter((url) => url.startsWith("http"));
  const statuses = await inBatches(urls, 8, async (url) => ({ url, status: await status(url) }));
  return {
    id: entry.id,
    repo: entry.repo,
    readme: html === "" ? "missing" : "ok",
    checked: urls.length,
    dead: statuses
      .filter((item) => item.status === 0 || item.status >= 400)
      .map((item) => ({ ...item, asWritten: text.includes(item.url) })),
  };
}

const file = positionals[0] ?? "catalog/out/catalog.json";
const catalog = catalogSchema.parse(JSON.parse(await Bun.file(file).text()));
const gh = createGithubContext(openDatabase(":memory:"));
const sample = pick(
  catalog.entries.filter((entry) => !entry.archived),
  Number(values.sample ?? 50),
  random(Number(values.seed ?? 1)),
);
const reports = await inBatches(sample, 5, (entry) => check(entry, gh.endpoints.web, gh));
const summary = {
  sample: reports.length,
  readmes: reports.filter((report) => report.readme === "ok").length,
  missing: reports.filter((report) => report.readme === "missing").map((report) => report.id),
  failed: reports.filter((report) => !["ok", "missing"].includes(report.readme)).map((report) => report.id),
  checked: reports.reduce((sum, report) => sum + report.checked, 0),
  rewritten: reports.flatMap((report) =>
    report.dead.filter((dead) => !dead.asWritten).map(({ url, status }) => ({ id: report.id, url, status })),
  ),
  asWritten: reports.flatMap((report) =>
    report.dead.filter((dead) => dead.asWritten).map(({ url, status }) => ({ id: report.id, url, status })),
  ),
};
if (values.out) writeFileSync(values.out, JSON.stringify({ summary, reports }, null, 2));
console.log(JSON.stringify(summary, null, 2));
process.exitCode = summary.failed.length > 0 ? 1 : 0;
