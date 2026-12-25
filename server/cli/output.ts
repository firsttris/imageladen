import type { ErrorCode } from "../../shared/errors.ts";
import { EXIT, type ExitCode } from "../../shared/exit-codes.ts";

/**
 * Output of the command line: with --json exactly one JSON document on stdout, otherwise text; progress and
 * hints always on stderr. Errors carry the same code as in the interface.
 */
export type Io = { out: (text: string) => void; err: (text: string) => void };

export const processIo: Io = {
  out: (text) => process.stdout.write(`${text}\n`),
  err: (text) => process.stderr.write(`${text}\n`),
};

/** What a command returns: its JSON document and its text form, or an error */
export type Outcome =
  | { ok: true; json: unknown; text: string }
  | {
      ok: false;
      code: ErrorCode | string;
      exit: ExitCode;
      message: string;
      details?: Record<string, unknown>;
    };

export const success = (json: unknown, text: string): Outcome & { ok: true } => ({ ok: true, json, text });

export const failure = (
  code: ErrorCode | string,
  exit: ExitCode,
  message: string,
  details?: Record<string, unknown>,
): Outcome => ({ ok: false, code, exit, message, details });

export const usage = (message: string): Outcome => failure("invalid_input", EXIT.usage, message);

export function print(io: Io, json: boolean, outcome: Outcome): ExitCode {
  if (outcome.ok) {
    io.out(json ? JSON.stringify(outcome.json) : outcome.text);
    return EXIT.ok;
  }
  if (json)
    io.out(JSON.stringify({ error: { code: outcome.code, message: outcome.message, ...outcome.details } }));
  else io.err(`error: ${outcome.message}`);
  return outcome.exit;
}
