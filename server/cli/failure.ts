import { EXIT, type ExitCode } from "../../shared/exit-codes.ts";
import type { Progress } from "../../shared/installed.ts";
import type { Failure } from "../installer/index.ts";
import { failure, type Io, type Outcome } from "./output.ts";

/**
 * The installer's and updater's error codes on the command line: a message and a fixed exit code (PLAN.md,
 * "Rules that make it usable for agents")
 */
export const EXIT_OF: Record<string, ExitCode> = {
  not_found: EXIT.notFound,
  not_installed: EXIT.notFound,
  version_not_on_disk: EXIT.notFound,
  invalid_input: EXIT.usage,
  version_not_found: EXIT.notFound,
  no_release: EXIT.notFound,
  no_matching_asset: EXIT.notFound,
  ambiguous_asset: EXIT.ambiguous,
  rate_limited: EXIT.network,
  github_unavailable: EXIT.network,
  download_interrupted: EXIT.network,
};

export const MESSAGES: Record<string, (params: Record<string, string | number>) => string> = {
  not_found: (p) => `no app with id or repository ${p.app}`,
  not_installed: (p) => `${p.app} is not installed`,
  version_not_found: (p) => `no release ${p.version}`,
  no_release: (p) => `${p.repo} has no release`,
  no_matching_asset: (p) => `release ${p.version} has no AppImage for ${p.arch}`,
  ambiguous_asset: (p) =>
    `release ${p.version} has several AppImages for this machine; choose one with --asset:`,
  rate_limited: (p) =>
    `GitHub rate limit reached${p.reset ? ` until ${p.reset}` : ""}; set IMAGELADEN_GITHUB_TOKEN`,
  github_unavailable: () => "GitHub cannot be reached",
  download_interrupted: (p) =>
    `download interrupted after ${p.received} bytes (${p.reason}); run the command again to resume`,
  checksum_mismatch: (p) =>
    `checksum mismatch: expected ${p.expected}, got ${p.actual}; the file was deleted`,
  disk_full: () => "the disk is full",
  folder_unavailable: (p) => `the folder ${p.folder} cannot be created; choose another install folder`,
  busy: (p) => `${p.app} is being changed by another process`,
  cancelled: (p) => `${p.app}: cancelled`,
  pinned: (p) =>
    `${p.app} is pinned to ${p.version}; unpin it with: laden version ${p.app} ${p.version} --unpin`,
  version_not_on_disk: (p) => `${p.app} ${p.version} is no longer on disk`,
  not_appimage: (p) => `${p.path} is not an AppImage`,
  incomplete_file: (p) => `${p.path ?? p.app} is incomplete: the end of the file is missing`,
  already_installed: (p) => `${p.app} ${p.version} is already installed`,
  sandbox_unavailable: () =>
    "bubblewrap (bwrap) is not installed, or the system does not let it work; nothing was changed",
  duplicate: (p) =>
    `${p.path} is the same file as the installed ${p.app} ${p.version}; it was not adopted and stays where it is`,
  invalid_input: (p) => `not a GitHub repository: ${p.repo ?? p.url}`,
};

const candidateLine = ({ name, size }: { name: string; size: number | null }) =>
  `  ${name}${size === null ? "" : `  ${Math.round(size / 1024 / 1024)} MB`}`;

/** The message of a failure, with the files to choose from when there are some */
export const failureMessage = (result: Failure): string => {
  const message = MESSAGES[result.code]?.(result.params ?? {}) ?? result.code;
  return result.candidates ? `${message}\n${result.candidates.map(candidateLine).join("\n")}` : message;
};

export const fromFailure = (result: Failure): Outcome => {
  const params = result.params ?? {};
  return failure(result.code, EXIT_OF[result.code] ?? EXIT.error, failureMessage(result), {
    ...params,
    ...(result.candidates ? { candidates: result.candidates } : {}),
  });
};

export const isFailure = (value: object): value is Failure => "ok" in value && value.ok === false;

/** Progress on stderr, at most one line per tenth of the download */
export function progressPrinter(io: Io): (progress: Progress) => void {
  const shown = new Set<number>();
  return (progress) => {
    if (progress.phase === "download" && progress.total) {
      const tenth = Math.floor((progress.received / progress.total) * 10);
      if (shown.has(tenth)) return;
      shown.add(tenth);
      io.err(`downloading ${Math.round((progress.received / progress.total) * 100)} %`);
    } else if (progress.phase === "setup") io.err(`setting up: ${progress.step}`);
  };
}
