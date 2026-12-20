/** GitHub links typed or pasted into the interface (PLAN.md, "Part 4: Interface": Add from GitHub) */

/** `github.com/owner/repo` in any form a browser's address bar gives it */
export const isGithubLink = (text: string) =>
  /^(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/.test(text.trim());

/** More than one character at once that makes a GitHub link: pasted (or dropped), not typed */
export const pastedLink = (before: string, after: string) =>
  isGithubLink(after) && after.length - before.length > 1;
