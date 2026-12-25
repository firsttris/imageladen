import { useEffect } from "react";
import { m } from "@/paraglide/messages.js";

/** The title of the window and of the browser's history: the page, then the app */
export function usePageTitle(title: string | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} – ${m.app_name()}` : m.app_name();
  }, [title]);
}
