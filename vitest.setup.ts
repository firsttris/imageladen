/**
 * Tests never reach the network: a request to anything but this machine fails at once, so a test that forgot its
 * mock (or a default such as the published catalog's address) shows up instead of depending on the internet.
 */
const realFetch = globalThis.fetch;
const local = new Set(["127.0.0.1", "localhost", "[::1]"]);

globalThis.fetch = Object.assign((input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.protocol !== "file:" && !local.has(url.hostname))
    return Promise.reject(new Error(`tests do not reach the network: ${url.href}`));
  return realFetch(input, init);
}, realFetch);
