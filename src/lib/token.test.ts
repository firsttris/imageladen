import { describe, expect, it, vi } from "vitest";
import { takeToken } from "./token.ts";

const memoryStorage = (): Storage => {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
    key: () => null,
    get length() {
      return items.size;
    },
  };
};

describe("takeToken", () => {
  it("takes the token from the start URL and removes it there", () => {
    const history = { state: null, replaceState: vi.fn() } as unknown as History;
    const storage = memoryStorage();
    const token = takeToken({ href: "http://127.0.0.1:1/?token=abc#x" } as Location, history, storage);
    expect(token).toBe("abc");
    expect(history.replaceState).toHaveBeenCalledWith(null, "", "/#x");
    expect(storage.getItem("imageladen-token")).toBe("abc");
  });

  it("falls back to the stored token after a reload", () => {
    const storage = memoryStorage();
    storage.setItem("imageladen-token", "abc");
    const history = { state: null, replaceState: vi.fn() } as unknown as History;
    expect(takeToken({ href: "http://127.0.0.1:1/" } as Location, history, storage)).toBe("abc");
    expect(history.replaceState).not.toHaveBeenCalled();
  });
});
