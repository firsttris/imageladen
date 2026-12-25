import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Fetcher } from "../github/http.ts";
import { download } from "./download.ts";
import { fetchFile } from "./fetch-file.ts";
import { sha256Of } from "./testing.ts";

const data = new TextEncoder().encode("0123456789".repeat(100));
const file = () => join(mkdtempSync(join(tmpdir(), "imageladen-transfer-")), "a.AppImage");
const rangeOf = (init?: RequestInit) =>
  Number(/bytes=(\d+)-/.exec(new Headers(init?.headers).get("range") ?? "")?.[1] ?? 0);

/** A server whose connection ends after so many bytes each time */
const breaking = (bytes: number) => {
  const asked: number[] = [];
  const fetcher: Fetcher = async (_url, init) => {
    const from = rangeOf(init);
    asked.push(from);
    return new Response(data.slice(from, from + bytes), {
      status: from > 0 ? 206 : 200,
      headers: { "content-length": String(data.length - from) },
    });
  };
  return { asked, fetcher };
};

const release = {
  tag: "v1",
  name: "v1",
  publishedAt: null,
  prerelease: false,
  url: "u",
  notes: "",
  notesHtml: "",
};
const wanted = (target: string, size = data.length) => {
  const asset = { name: "a.AppImage", size, url: "u", digest: sha256Of(data) };
  return { id: "a", asset, release: { ...release, assets: [asset] }, file: target };
};
const quiet = { onProgress: () => {} };

describe("a download", () => {
  it("ends when nothing comes any more, and keeps what came", async () => {
    const target = file();
    const fetcher: Fetcher = async (_url, init) => {
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(data.slice(0, 300));
          init?.signal?.addEventListener("abort", () => controller.error(init.signal?.reason));
        },
      });
      return new Response(body, { headers: { "content-length": "1000" } });
    };
    const result = await download({ url: "u", file: target, digest: null, fetcher, stallMs: 50 });
    expect(result).toMatchObject({ ok: false, code: "download_interrupted", received: 300 });
    expect(readFileSync(`${target}.part`).length).toBe(300);
  });

  it("uses a part that is complete already without asking again", async () => {
    const target = file();
    writeFileSync(`${target}.part`, data);
    writeFileSync(`${target}.part.from`, "u");
    const { asked, fetcher } = breaking(1000);
    const options = { url: "u", file: target, digest: sha256Of(data), size: data.length, fetcher };
    expect(await download(options)).toMatchObject({ ok: true, size: 1000 });
    expect(asked).toEqual([]);
  });
});

describe("a part that vanishes while the answer is awaited", () => {
  it("does not end as a file without its beginning", async () => {
    const target = file();
    writeFileSync(`${target}.part`, data.slice(0, 900));
    writeFileSync(`${target}.part.from`, "u");
    const fetcher: Fetcher = async () => {
      rmSync(`${target}.part`);
      return new Response(data.slice(900), { status: 206, headers: { "content-length": "100" } });
    };
    expect(await download({ url: "u", file: target, digest: null, fetcher })).toMatchObject({ ok: false });
    expect(existsSync(target)).toBe(false);
  });
});

describe("fetchFile", () => {
  it("goes on by itself also when a part of another file lies in its place", async () => {
    const target = file();
    writeFileSync(`${target}.part`, data.slice(0, 800));
    writeFileSync(`${target}.part.from`, "other");
    const { asked, fetcher } = breaking(600);
    expect(await fetchFile(wanted(target), undefined, { ...quiet, fetcher })).toMatchObject({ ok: true });
    expect(asked).toEqual([0, 600]);
  });

  it("goes on by itself where the connection broke off", async () => {
    const target = file();
    const { asked, fetcher } = breaking(600);
    expect(await fetchFile(wanted(target), undefined, { ...quiet, fetcher })).toMatchObject({ ok: true });
    expect(asked).toEqual([0, 600]);
    expect(readFileSync(target)).toEqual(Buffer.from(data));
  });

  it("does not try again when a try brings nothing", async () => {
    const { asked, fetcher } = breaking(0);
    const result = await fetchFile(wanted(file()), undefined, { ...quiet, fetcher });
    expect(result).toMatchObject({ ok: false, code: "download_interrupted" });
    expect(asked).toEqual([0]);
  });

  it("says that the disk is full before it fills it", async () => {
    const target = file();
    const { asked, fetcher } = breaking(1000);
    const result = await fetchFile(wanted(target, 2 ** 60), undefined, { ...quiet, fetcher });
    expect(result).toEqual({ ok: false, code: "disk_full" });
    expect(asked).toEqual([]);
    expect(existsSync(`${target}.part`)).toBe(false);
    expect(readdirSync(join(target, ".."))).toEqual([]);
  });
});
