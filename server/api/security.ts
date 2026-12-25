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

/**
 * The code in the start URL: whoever hands it in gets the token, once. The start URL is an argument of the browser's
 * process, which every user of the computer can read for as long as the window is open; a used code is worth
 * nothing to them.
 */
export type StartCodes = { issue: () => string; redeem: (given: string) => boolean };

/** One code per window: a second `laden open` gets its own from the running service */
export function createStartCodes(newCode: () => string = randomToken): StartCodes {
  const open = new Set<string>();
  return {
    issue: () => {
      const code = newCode();
      open.add(code);
      return code;
    },
    redeem: (given) => {
      const code = [...open].find((item) => sameToken(given, item));
      return code !== undefined && open.delete(code);
    },
  };
}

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

/** Only the service's own Host, and from a browser only its own origin */
export function originGuard(port: number): MiddlewareHandler {
  const hosts = allowedHosts(port);
  const origins = hosts.map((host) => `http://${host}`);
  return async (c, next) => {
    const host = c.req.header("host");
    const origin = c.req.header("origin");
    if (!host || !hosts.includes(host) || (origin !== undefined && !origins.includes(origin))) {
      return c.json({ code: "forbidden_origin" } satisfies ApiError, 403);
    }
    await next();
  };
}

/** The token of this start; comes after `originGuard` */
export function tokenGuard(token: string): MiddlewareHandler {
  return async (c, next) => {
    // EventSource cannot set headers, so Server-Sent Events carry the token in the query
    if (!sameToken(tokenOf(c.req.header("authorization"), c.req.query("token")), token)) {
      return c.json({ code: "unauthorized" } satisfies ApiError, 401);
    }
    await next();
  };
}
