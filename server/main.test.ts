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
