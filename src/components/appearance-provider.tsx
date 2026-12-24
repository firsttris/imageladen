import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode, useLayoutEffect, useState } from "react";
import { type Appearance, applyAppearance } from "@/lib/appearance";
import { settingsQuery } from "@/lib/settings";

/**
 * Keeps language and colours as the settings say. The texts are read while rendering, so a new language draws
 * everything inside anew; `initial` is what the page started with, so nothing is drawn twice when it still holds.
 */
export function AppearanceProvider({ initial, children }: { initial: Appearance; children: ReactNode }) {
  const settings = useQuery(settingsQuery).data;
  const [language, setLanguage] = useState(initial.language);
  const chosen = settings?.ok ? settings.data : undefined;
  const wanted = chosen?.language;
  const theme = chosen?.theme;
  useLayoutEffect(() => {
    if (!wanted || !theme) return;
    applyAppearance({ language: wanted, theme });
    setLanguage(wanted);
  }, [wanted, theme]);
  return <Fragment key={language}>{children}</Fragment>;
}
