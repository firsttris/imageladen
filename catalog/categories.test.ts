import { describe, expect, it } from "vitest";
import { categorize, categoryFromDesktop, categoryFromTopics } from "./categories.ts";

describe("categories", () => {
  it("takes the first main category of the .desktop file", () => {
    expect(categoryFromDesktop(["Chat", "Network", "Office"])).toBe("internet");
    expect(categoryFromDesktop(["Chat"])).toBeUndefined();
  });

  it("maps topics", () => {
    expect(categoryFromTopics(["Electron", "API-Client"])).toBe("development");
    expect(categoryFromTopics(["nothing"])).toBeUndefined();
  });

  it("prefers AppImageHub, then topics, then other", () => {
    expect(categorize(["Game"], ["music"])).toBe("games");
    expect(categorize([], ["music"])).toBe("multimedia");
    expect(categorize([], [])).toBe("other");
  });

  it("falls back to words in the description", () => {
    expect(categorize([], [], "A lightweight media player")).toBe("multimedia");
    expect(categorize([], [], "Chat with local LLMs")).toBe("ai");
    expect(categorize([], [], "Something else entirely")).toBe("other");
    expect(categorize(["Game"], [], "music")).toBe("games");
  });

  it("takes AI from the topics over AppImageHub", () => {
    expect(categorize(["Development"], ["llm"])).toBe("ai");
  });
});
