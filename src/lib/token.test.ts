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

const atAddress = (href: string) => ({
  location: { href } as Location,
  history: { state: null, replaceState: vi.fn() } as unknown as History,
  storage: memoryStorage(),
});
const never = () => Promise.reject(new Error("no code to redeem"));

describe("takeToken", () => {
  it("exchanges the code of the start URL for the token and removes it there", async () => {
    const { location, history, storage } = atAddress("http://127.0.0.1:1/?code=once&open=installed");
    const redeem = vi.fn(async () => "abc");
    expect(await takeToken(location, history, storage, redeem)).toBe("abc");
    expect(redeem).toHaveBeenCalledWith("once");
    expect(history.replaceState).toHaveBeenCalledWith(null, "", "/?open=installed");
    expect(storage.getItem("imageladen-token")).toBe("abc");
  });

  it("keeps the stored token when the code was used before", async () => {
    const { location, history, storage } = atAddress("http://127.0.0.1:1/?code=once");
    storage.setItem("imageladen-token", "abc");
    expect(await takeToken(location, history, storage, async () => undefined)).toBe("abc");
  });

  it("takes a token from the start URL and removes it there", async () => {
    const { location, history, storage } = atAddress("http://127.0.0.1:1/?token=abc#x");
    expect(await takeToken(location, history, storage, never)).toBe("abc");
    expect(history.replaceState).toHaveBeenCalledWith(null, "", "/#x");
    expect(storage.getItem("imageladen-token")).toBe("abc");
  });

  it("falls back to the stored token after a reload", async () => {
    const { location, history, storage } = atAddress("http://127.0.0.1:1/");
    storage.setItem("imageladen-token", "abc");
    expect(await takeToken(location, history, storage, never)).toBe("abc");
    expect(history.replaceState).not.toHaveBeenCalled();
  });
});
