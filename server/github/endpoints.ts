/**
 * The GitHub hosts. Tests and the e2e run point them at a local mock (PLAN.md, "Part 5: Tests and CI").
 */
export type Endpoints = { api: string; web: string; raw: string };

export const endpointsFrom = (env: Record<string, string | undefined> = process.env): Endpoints => ({
  api: env.IMAGELADEN_GITHUB_API ?? "https://api.github.com",
  web: env.IMAGELADEN_GITHUB_WEB ?? "https://github.com",
  raw: env.IMAGELADEN_GITHUB_RAW ?? "https://raw.githubusercontent.com",
});
