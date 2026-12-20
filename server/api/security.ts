import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import type { ApiError } from "../../shared/errors.ts";

/**
 * The service listens on 127.0.0.1 only, but any web page in the user's browser can still send requests
 * there. So every API request must carry the token of this start, and a request from a browser must come
 * from the service's own origin (PLAN.md, "Architecture", Security). The Host check stops DNS rebinding.
 */

export const randomToken = (): string =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");

export const allowedHosts = (port: number): string[] => [`127.0.0.1:${port}`, `localhost:${port}`];

const tokenOf = (authorization: string | undefined, query: string | undefined): string | undefined =>
  authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : query;

// timingSafeEqual throws on buffers of different byte length, so compare the bytes, not the string length
const sameToken = (a: string | undefined, b: string): boolean => {
  if (a === undefined) return false;
  const given = Buffer.from(a);
  const expected = Buffer.from(b);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

/** Only the service's own Host; for files that carry no token (icons in <img>) */
export function hostGuard(port: number): MiddlewareHandler {
  const hosts = allowedHosts(port);
  return async (c, next) => {
    const host = c.req.header("host");
    if (!host || !hosts.includes(host)) return c.json({ code: "forbidden_origin" } satisfies ApiError, 403);
    await next();
  };
}

export function guard(token: string, port: number): MiddlewareHandler {
  const hosts = allowedHosts(port);
  const origins = hosts.map((host) => `http://${host}`);
  return async (c, next) => {
    const host = c.req.header("host");
    const origin = c.req.header("origin");
    if (!host || !hosts.includes(host) || (origin !== undefined && !origins.includes(origin))) {
      return c.json({ code: "forbidden_origin" } satisfies ApiError, 403);
    }
    // EventSource cannot set headers, so Server-Sent Events carry the token in the query
    if (!sameToken(tokenOf(c.req.header("authorization"), c.req.query("token")), token)) {
      return c.json({ code: "unauthorized" } satisfies ApiError, 401);
    }
    await next();
  };
}
