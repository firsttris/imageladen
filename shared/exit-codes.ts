/** Fixed exit codes of the command line (PLAN.md, "Rules that make it usable for agents") */
export const EXIT = {
  ok: 0,
  error: 1,
  usage: 2,
  notFound: 3,
  ambiguous: 4,
  network: 5,
} as const;
export type ExitCode = (typeof EXIT)[keyof typeof EXIT];
