import { afterEach, expect, it, vi } from "vitest";
import { EXIT } from "../shared/exit-codes.ts";
import { main } from "./main.ts";

afterEach(() => {
  process.exitCode = 0;
  vi.restoreAllMocks();
});

it("answers an unknown option of laden open with the usage exit code, not a crash", async () => {
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  await expect(main(["open", "--bogus"])).resolves.toBeUndefined();
  expect(process.exitCode).toBe(EXIT.usage);
  err.mockRestore();
});

it("shows the help of laden serve and refuses a wrong option or port without a crash", async () => {
  const out = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  const written = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  await main(["serve", "--help"]);
  expect([...out.mock.calls, ...written.mock.calls].flat().join("")).toContain("usage: laden serve");
  expect(process.exitCode ?? EXIT.ok).toBe(EXIT.ok);
  await main(["serve", "--bogus"]);
  expect(process.exitCode).toBe(EXIT.usage);
  process.exitCode = 0;
  await main(["serve", "--port", "often"]);
  expect(process.exitCode).toBe(EXIT.usage);
});
