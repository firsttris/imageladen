const KEY = "imageladen-token";

/** Exchanges the code of the start URL for the token; undefined when it was used before */
export async function redeemCode(code: string): Promise<string | undefined> {
  const res = await fetch("/api/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code }),
  }).catch(() => undefined);
  const answer = res?.ok ? ((await res.json()) as { token: string }) : undefined;
  return answer?.token;
}

/**
 * The service puts a code that works once into the start URL (`/?code=…`), or the token itself where a developer or
 * a test set it (`/?token=…`). The interface keeps the token for the session and removes both from the address bar,
 * so they do not end up in the history or a shared link.
 */
export async function takeToken(
  location: Location,
  history: History,
  storage: Storage,
  redeem: (code: string) => Promise<string | undefined>,
): Promise<string> {
  const url = new URL(location.href);
  const code = url.searchParams.get("code");
  const given = url.searchParams.get("token");
  if (code || given) {
    url.searchParams.delete("code");
    url.searchParams.delete("token");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }
  const token = given ?? (code ? await redeem(code) : undefined);
  if (token) storage.setItem(KEY, token);
  return token ?? storage.getItem(KEY) ?? "";
}
