import {
  resolveAssets,
  type SearchQuery,
  searchQuerySchema,
  searchResultSchema,
} from "../../shared/catalog.ts";
import { EXIT } from "../../shared/exit-codes.ts";
import { ensureCatalog, searchCatalog } from "../catalog/index.ts";

import type { Context } from "../context.ts";
import { failure, type Outcome, success, usage } from "./output.ts";

export const searchHelp = `usage: laden search <text> [--category <key>] [--sort trending|popular|new|updated|name] [--established] [--limit n] [--json]

Searches the catalog by name, description and repository. Without --sort the best matches come first.
--established leaves out projects with fewer than 10 stars, without a release in two years, and archived ones.

examples:
  laden search api
  laden search editor --category development --limit 5 --json`;

export type SearchArgs = {
  text: string[];
  category?: string;
  sort?: string;
  established?: boolean;
  limit?: string;
};

const textOf = (result: {
  total: number;
  corrected?: string;
  entries: { id: string; name: string; stars: number; category: string; summary: string }[];
}) =>
  [
    ...(result.corrected ? [`showing results for "${result.corrected}"`] : []),
    ...result.entries.map(
      (entry) =>
        `${entry.id.padEnd(28)} ${String(entry.stars).padStart(7)}★  ${entry.category.padEnd(17)} ${entry.summary}`,
    ),
    `${result.entries.length} of ${result.total} match(es)`,
  ].join("\n");

export async function search(ctx: Context, args: SearchArgs): Promise<Outcome> {
  const parsed = searchQuerySchema.safeParse({
    q: args.text.join(" "),
    category: args.category,
    sort: args.sort,
    established: args.established,
    limit: args.limit ?? 20,
  });
  if (!parsed.success)
    return usage(parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "));
  try {
    const source = await ensureCatalog(ctx.catalog);
    const query: SearchQuery = parsed.data;
    const result = searchCatalog(ctx.db, query);
    const entries = result.entries.map((entry) => resolveAssets(entry, source ?? "file:///"));
    return success(searchResultSchema.parse({ ...result, entries }), textOf(result));
  } catch (error) {
    return failure("catalog_unavailable", EXIT.network, `no catalog available: ${(error as Error).message}`);
  }
}
