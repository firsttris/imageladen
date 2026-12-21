/**
 * Reading and changing the `[Default Applications]` group of a `mimeapps.list` (the freedesktop.org "Association
 * between MIME types and applications" specification): each line is `type=first.desktop;second.desktop;`, the
 * desktop entries in the order the user prefers them. Pure functions on the file's text.
 */

const GROUP = "[Default Applications]";

const isGroup = (line: string) => line.trimStart().startsWith("[");

/** The lines of the group's body: from after its header to the next group or the end; -1 when it is missing */
function groupRange(lines: string[]): { start: number; end: number } {
  const header = lines.findIndex((line) => line.trim() === GROUP);
  if (header === -1) return { start: -1, end: -1 };
  const next = lines.findIndex((line, index) => index > header && isGroup(line));
  return { start: header + 1, end: next === -1 ? lines.length : next };
}

const keyOf = (line: string) => line.slice(0, line.indexOf("=")).trim();

const entriesOf = (line: string) =>
  line
    .slice(line.indexOf("=") + 1)
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean);

/** The lines with the group at their end when they have none, after a blank line */
function withGroup(lines: string[]): string[] {
  if (groupRange(lines).start !== -1) return lines;
  const blank = lines.length > 0 && lines.at(-1)?.trim() !== "" ? [""] : [];
  return [...lines, ...blank, GROUP];
}

/** The desktop entries preferred for a type, in order; empty when the file names none */
export function defaultsFor(text: string, type: string): string[] {
  const lines = text.split("\n");
  const { start, end } = groupRange(lines);
  if (start === -1) return [];
  const line = lines
    .slice(start, end)
    .find((candidate) => candidate.includes("=") && keyOf(candidate) === type);
  return line ? entriesOf(line) : [];
}

/**
 * The text with each type's entries replaced by `change(entries)`: a type whose list becomes empty loses its line,
 * a type without a line gets one, a file without the group gets it at its end. Everything else stays as it was.
 */
export function changeDefaults(
  text: string,
  types: readonly string[],
  change: (entries: string[]) => string[],
): string {
  const lines = withGroup(text === "" ? [] : text.replace(/\n$/, "").split("\n"));
  const { start, end } = groupRange(lines);
  const body = lines.slice(start, end);
  const kept = body.filter((line) => !(line.includes("=") && types.includes(keyOf(line))));
  // New lines go after the group's last line that is not blank, so a blank line before the next group stays
  const lastFilled = kept.findLastIndex((line) => line.trim() !== "") + 1;
  const changed = types.flatMap((type) => {
    const entries = change(defaultsFor(text, type));
    return entries.length > 0 ? [`${type}=${entries.join(";")};`] : [];
  });
  const group = [...kept.slice(0, lastFilled), ...changed, ...kept.slice(lastFilled)];
  return `${[...lines.slice(0, start), ...group, ...lines.slice(end)].join("\n")}\n`;
}
