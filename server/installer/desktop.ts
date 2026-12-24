import type { Category } from "../../shared/catalog.ts";

/**
 * Desktop entries (Desktop Entry Specification 1.5, freedesktop.org). The entry inside an AppImage is taken over
 * and pointed at the installed file; without one, a minimal entry is written.
 */

export type DesktopFile = { groups: { name: string; lines: string[] }[] };

/** Splits the file into groups; comments and blank lines stay where they were */
export function parseDesktop(text: string): DesktopFile {
  const groups: DesktopFile["groups"] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const header = /^\[(.+)\]\s*$/.exec(line);
    if (header?.[1]) groups.push({ name: header[1], lines: [] });
    else groups.at(-1)?.lines.push(line);
  }
  return { groups };
}

export const formatDesktop = ({ groups }: DesktopFile) =>
  `${groups.map(({ name, lines }) => [`[${name}]`, ...lines].join("\n").replace(/\n+$/, "")).join("\n\n")}\n`;

const keyOf = (line: string) => /^([A-Za-z0-9-]+(?:\[[^\]]+\])?)\s*=/.exec(line)?.[1];

export const entryValue = (file: DesktopFile, group: string, key: string): string | undefined => {
  const line = file.groups.find((item) => item.name === group)?.lines.find((item) => keyOf(item) === key);
  return line?.slice(line.indexOf("=") + 1).trim();
};

/**
 * A path as an Exec argument: in double quotes, with `"`, `` ` ``, `$` and `\` escaped and `%` written as `%%`
 * (spec, "The Exec key"), and every backslash doubled again because the value itself is a string (spec,
 * "Possible value types").
 */
export const quoteExec = (path: string) =>
  `"${path.replace(/(["`$\\])/g, "\\$1").replace(/%/g, "%%")}"`.replace(/\\/g, "\\\\");

/** Exec without its program: the arguments and field codes the app's entry gives (`%U`, `--incognito`) */
export function execArguments(exec: string): string {
  const trimmed = exec.trim();
  if (trimmed.startsWith('"')) {
    const end = /^"(?:[^"\\]|\\.)*"/.exec(trimmed)?.[0].length ?? trimmed.length;
    return trimmed.slice(end).trim();
  }
  const space = trimmed.search(/\s/);
  return space === -1 ? "" : trimmed.slice(space + 1).trim();
}

/** Stands before the files the user opens in the arguments of a restricted app's script */
export const FILES_FOLLOW = "--imageladen-files";

/**
 * The arguments for the script that restricts an app: it lets the app at the files it is opened with, and must not
 * take a path the app wrote into its own entry (`Exec=AppRun .ssh/id_rsa %U`) for one of them. So the app's own
 * arguments come first, those with odd quoting left out, then the mark, and behind it only what the desktop puts in.
 */
export function restrictedArguments(args: string): string {
  const words = args.match(/"(?:[^"\\]|\\.)*"|\S+/g) ?? [];
  const files = words.find((word) => /^%[uUfF]$/.test(word));
  const own = words.filter((word) => /^(?:"(?:[^"\\%]|\\.|%%)*"|(?:[^\s"'`$\\%]|%%)+)$/.test(word));
  return [...own, FILES_FOLLOW, ...(files ? [files] : [])].join(" ");
}

/** Main categories of the Desktop Menu Specification for the catalog's own categories */
const MENU_CATEGORY: Record<Category, string> = {
  utilities: "Utility;",
  development: "Development;",
  games: "Game;",
  multimedia: "AudioVideo;",
  office: "Office;",
  internet: "Network;",
  graphics: "Graphics;",
  ai: "Utility;",
  "science-education": "Education;Science;",
  system: "System;",
  other: "Utility;",
};

export type EntryFacts = {
  id: string;
  name: string;
  category: Category;
  version: string;
  file: string;
  /** The script that restricts the app, when the entry starts that instead of the file */
  start?: string;
  icon?: string;
};

const DROPPED = new Set([
  "Exec",
  "TryExec",
  "Icon",
  "DBusActivatable",
  "X-AppImage-Version",
  "X-Imageladen-Id",
]);

/** Rewrites one group's lines: Exec points to the file, TryExec too, the icon is ours where there is one */
function rewriteGroup(
  lines: string[],
  facts: EntryFacts,
  main: boolean,
  original: (key: string) => string | undefined,
) {
  const exec = original("Exec");
  const kept = lines.filter((line) => {
    const key = keyOf(line);
    return !(key && DROPPED.has(key.replace(/\[.*\]$/, "")));
  });
  const given = exec === undefined ? (main ? "%U" : "") : execArguments(exec);
  const args = facts.start ? restrictedArguments(given) : given;
  const icon = facts.icon ?? original("Icon");
  return [
    ...kept.filter((line) => line.trim() !== ""),
    `Exec=${[quoteExec(facts.start ?? facts.file), args].filter(Boolean).join(" ")}`,
    ...(main ? [`TryExec=${facts.file.replace(/\\/g, "\\\\")}`] : []),
    ...(icon ? [`Icon=${icon}`] : []),
    ...(main ? [`X-AppImage-Version=${facts.version}`, `X-Imageladen-Id=${facts.id}`] : []),
  ];
}

/**
 * The entry for the start menu: the AppImage's own when it has one, with Exec, TryExec and Icon pointing to the
 * installed files; the actions keep their arguments. DBus activation is dropped, it would start another copy.
 */
export function desktopEntry(appEntry: string | undefined, facts: EntryFacts): string {
  const parsed = appEntry ? parseDesktop(appEntry) : { groups: [] };
  const main = parsed.groups.find((group) => group.name === "Desktop Entry");
  const base: DesktopFile = main
    ? parsed
    : {
        groups: [
          {
            name: "Desktop Entry",
            lines: [
              "Type=Application",
              `Name=${facts.name}`,
              `Categories=${MENU_CATEGORY[facts.category]}`,
              "Terminal=false",
            ],
          },
        ],
      };
  const actions = new Set(
    (entryValue(base, "Desktop Entry", "Actions") ?? "")
      .split(";")
      .filter(Boolean)
      .map((a) => `Desktop Action ${a}`),
  );
  return formatDesktop({
    groups: base.groups
      .filter((group) => group.name === "Desktop Entry" || actions.has(group.name))
      .map((group) => {
        const isMain = group.name === "Desktop Entry";
        const lines =
          isMain && !entryValue(base, "Desktop Entry", "Categories")
            ? [...group.lines, `Categories=${MENU_CATEGORY[facts.category]}`]
            : group.lines;
        return {
          name: group.name,
          lines: rewriteGroup(lines, facts, isMain, (key) => entryValue(base, group.name, key)),
        };
      }),
  });
}
