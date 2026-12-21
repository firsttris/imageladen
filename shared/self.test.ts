import { describe, expect, it } from "vitest";
import { selfOffer } from "./self.ts";

describe("selfOffer", () => {
  it("offers the update first", () => {
    expect(selfOffer({ running: "v1.0.0", installed: "v1.0.0", update: "v1.1.0" })).toEqual({
      kind: "update",
      version: "v1.1.0",
    });
  });

  it("offers a restart when another version is installed than runs", () => {
    expect(selfOffer({ running: "v1.0.0", installed: "v1.1.0", update: null })).toEqual({
      kind: "restart",
      version: "v1.1.0",
    });
  });

  it("offers nothing when the running version is the installed one, or Imageladen is not set up", () => {
    expect(selfOffer({ running: "v1.0.0", installed: "v1.0.0", update: null })).toBeUndefined();
    expect(selfOffer({ running: "v1.0.0", installed: null, update: null })).toBeUndefined();
  });
});
