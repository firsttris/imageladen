import { describe, expect, it } from "vitest";
import { isGithubLink, pastedLink } from "./links.ts";

describe("links", () => {
  it("opens Add from GitHub for a pasted link, not for one typed key by key", () => {
    expect(pastedLink("", "https://github.com/seefahrt/kapitaen")).toBe(true);
    expect(pastedLink("github.com/seefahrt/", "github.com/seefahrt/k")).toBe(false);
    expect(pastedLink("kap", "kapitaen")).toBe(false);
    expect(isGithubLink("www.github.com/a/b")).toBe(true);
    expect(isGithubLink("gitlab.com/a/b")).toBe(false);
  });
});
