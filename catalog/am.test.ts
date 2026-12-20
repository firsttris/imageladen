import { describe, expect, it } from "vitest";
import { parseAmList, repoFromScript, repoFromSite } from "./am.ts";

describe("parseAmList", () => {
  it("reads one app per line", () => {
    const text = "◆ 0ad : FOSS historical Real Time Strategy.\n◆ bruno : Open-source API client\n\nnoise\n";
    expect(parseAmList(text)).toEqual([
      { id: "0ad", summary: "FOSS historical Real Time Strategy." },
      { id: "bruno", summary: "Open-source API client" },
    ]);
  });

  it("keeps colons inside the description", () => {
    expect(parseAmList("◆ a : b: c")).toEqual([{ id: "a", summary: "b: c" }]);
  });
});

describe("repoFromSite", () => {
  it.each([
    ["usebruno/bruno", "usebruno/bruno"],
    ["https://github.com/usebruno/bruno", "usebruno/bruno"],
    ["https://github.com/usebruno/bruno.git", "usebruno/bruno"],
    ["https://github.com/a/b/releases", "a/b"],
    ["https://play0ad.com", undefined],
    ["https://gitlab.com/a/b", undefined],
  ])("%s", (site, repo) => {
    expect(repoFromSite(site)).toBe(repo);
  });
});

describe("repoFromScript", () => {
  it("reads SITE in double or single quotes", () => {
    expect(repoFromScript('#!/bin/sh\nAPP=bruno\nSITE="usebruno/bruno"\n')).toBe("usebruno/bruno");
    expect(repoFromScript("SITE='0xchat-app/0xchat-app-main'\n")).toBe("0xchat-app/0xchat-app-main");
  });

  it("falls back to the releases the script downloads", () => {
    const script =
      'SITE="https://play0ad.com"\nversion=$(curl -Ls https://api.github.com/repos/0ad/0ad-appimage/releases | grep x)';
    expect(repoFromScript(script)).toBe("0ad/0ad-appimage");
  });

  it("gives nothing for a website without GitHub releases", () => {
    expect(repoFromScript('SITE="https://example.org"\nwget https://example.org/a.AppImage')).toBeUndefined();
  });
});
