const KEY = "imageladen-token";

/**
 * The service puts its token into the start URL (`/?token=…`). The interface keeps it for the session and
 * removes it from the address bar, so it does not end up in the history or a shared link.
 */
export function takeToken(location: Location, history: History, storage: Storage): string {
  const url = new URL(location.href);
  const fromUrl = url.searchParams.get("token");
  if (fromUrl) {
    storage.setItem(KEY, fromUrl);
    url.searchParams.delete("token");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }
  return fromUrl ?? storage.getItem(KEY) ?? "";
}
